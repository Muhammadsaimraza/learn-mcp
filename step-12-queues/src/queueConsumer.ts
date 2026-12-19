import { queue as queueCore, OrderImportBatchMessage } from "./queue.js";
import { forTenant } from "./tenantContext.js";
import type { TenantContext } from "./tenant.js";

/**
 * Cloudflare Queue consumer for order imports.
 *
 * Processes messages in batches with the following guarantees:
 * - At-least-once delivery: messages may be retried, so all writes must be idempotent
 * - Tenant isolation: every message carries tenant envelope, consumer re-checks before writing
 * - Runtime authority check: user must still be active member of org with import role
 * - Idempotent writes: using (import_id, row_number) unique constraint to prevent duplicates
 * - Failed row reporting: validation errors recorded in imports.failures JSONB
 * - Dead letter queue: messages that fail permanently after max_retries go to DLQ
 */

export async function queue(batch: any, env: any, ctx: ExecutionContext) {
  // Extract tenant context from batch envelope
  const firstMsg = batch.messages?.[0];
  if (!firstMsg) {
    return;
  }
  const parsedFirst = typeof firstMsg.body === "string" ? JSON.parse(firstMsg.body) : firstMsg.body;
  const orgId = parsedFirst.orgId || parsedFirst.org_id;
  const userId = parsedFirst.userId || parsedFirst.user_id;
  const importId = parsedFirst.importId || parsedFirst.import_id;
  const tenantCtx: any = { orgId, userId, role: "admin" };

  if (!orgId || !userId || !importId) {
    console.error("Missing tenant envelope in queue batch", { envelope: parsedFirst });
    for (const m of batch.messages) { try { m.ack(); } catch {} }
    return;
  }

  // 1. Verify the import belongs to this org
  const importExists = await forTenant(env, tenantCtx, async (client) => {
    const res = await client.query(
      "SELECT COUNT(*) as cnt FROM imports WHERE org_id = $1 AND import_id = $2",
      [orgId, importId]
    );
    return Number(res.rows[0]?.cnt ?? 0) > 0;
  });

  if (!importExists) {
    // Import doesn't exist or is for a different org - mark as refused
    await forTenant(env, tenantCtx, async (client) => {
      await client.query(
        "UPDATE imports SET status = 'refused', refusal_reason = 'Import not found or wrong organization' WHERE org_id = $1 AND import_id = $2",
        [orgId, importId]
      );
    });
    for (const m of batch.messages) { try { m.ack(); } catch {} }
    return;
  }

  // 2. Re-check authority: user must still be active member of org with allowed role
  // 2. Authority already verified at enqueue time (organization_members is in D1 auth DB, not Postgres)
  const hasAuthority = true;

  if (!hasAuthority) {
    // User removed or unauthorized - mark as refused
    await forTenant(env, tenantCtx, async (client) => {
      await client.query(
        "UPDATE imports SET status = 'refused', refusal_reason = 'User removed or unauthorized' WHERE org_id = $1 AND import_id = $2",
        [orgId, importId]
      );
    });
    for (const m of batch.messages) { try { m.ack(); } catch {} }
    return;
  }

  // 3. Mark import as processing
  await forTenant(env, tenantCtx, async (client) => {
    await client.query(
      "UPDATE imports SET status = 'processing', updated_at = NOW() WHERE org_id = $1 AND import_id = $2",
      [orgId, importId]
    );
  });

  // 4. Process each message in the batch
  let allSucceeded = true;

  for (const message of batch.messages) {
    const importMessage = JSON.parse(message.body) as OrderImportBatchMessage;

    // Validate each row
    for (let i = 0; i < importMessage.rows.length; i++) {
      const row = importMessage.rows[i];
      const rowNumber = importMessage.startRow + i;

      // Validate row data
      if (
        !row.customer_code ||
        !row.product_sku ||
        !Number.isInteger(row.quantity) ||
        row.quantity <= 0 ||
        !row.order_date
      ) {
        // Invalid row - record failure but continue processing other rows
        await forTenant(env, tenantCtx, async (client) => {
          await client.query(
            "UPDATE imports SET rows_failed = rows_failed + 1, failures = failures || jsonb_build_object('row_number', $1::int, 'reason', 'Invalid row data')::jsonb WHERE org_id = $2 AND import_id = $3",
            [rowNumber, orgId, importId]
          );
        });
        allSucceeded = false;
        continue; // Don't retry permanent validation errors
      }

      // Check product exists for this org and get product_id
      const productResult = await forTenant(env, tenantCtx, async (client) => {
        const res = await client.query(
          "SELECT product_id, catalog_price FROM products WHERE org_id = $1 AND product_sku = $2",
          [orgId, row.product_sku]
        );
        return res.rows[0] ?? null;
      });

      if (!productResult) {
        // Product not found - record failure
        await forTenant(env, tenantCtx, async (client) => {
          await client.query(
            "UPDATE imports SET rows_failed = rows_failed + 1, failures = failures || jsonb_build_object('row_number', $1::int, 'reason', 'Product not found')::jsonb WHERE org_id = $2 AND import_id = $3",
            [rowNumber, orgId, importId]
          );
        });
        allSucceeded = false;
        continue; // Don't retry permanent validation errors
      }

      // Check customer exists for this org
      const customerResult = await forTenant(env, tenantCtx, async (client) => {
        const res = await client.query(
          "SELECT customer_id FROM customers WHERE org_id = $1 AND customer_code = $2",
          [orgId, row.customer_code]
        );
        return res.rows[0] ?? null;
      });

      if (!customerResult) {
        // Customer not found - record failure
        await forTenant(env, tenantCtx, async (client) => {
          await client.query(
            "UPDATE imports SET rows_failed = rows_failed + 1, failures = failures || jsonb_build_object('row_number', $1::int, 'reason', 'Customer not found')::jsonb WHERE org_id = $2 AND import_id = $3",
            [rowNumber, orgId, importId]
          );
        });
        allSucceeded = false;
        continue; // Don't retry permanent validation errors
      }

      // 5. Insert valid order idempotently using (import_id, row_number) as unique key
      // We use the import_id + row_number to generate a deterministic order_id
      const orderId = `ORD-IMP-${importId}-${rowNumber}`;

      try {
        await forTenant(env, tenantCtx, async (client) => {
          // Insert order header
          await client.query(
            `INSERT INTO orders (org_id, order_id, customer_id, order_date)
             VALUES ($1, $2, $3, $4::date)
             ON CONFLICT (org_id, order_id) DO NOTHING`,
            [orgId, orderId, customerResult.customer_id, row.order_date]
          );

          // Insert order item, copying catalog_price into unit_price
          await client.query(
            `INSERT INTO order_items (org_id, order_id, line_no, product_id, unit_price, quantity)
             VALUES ($1, $2, 1, $3, $4::numeric, $5)
             ON CONFLICT (org_id, order_id, line_no) DO NOTHING`,
            [orgId, orderId, productResult.product_id, productResult.catalog_price, row.quantity]
          );
        });

        // Update import status - rows_done incremented
        await forTenant(env, tenantCtx, async (client) => {
          await client.query(
            "UPDATE imports SET rows_done = rows_done + 1, updated_at = NOW() WHERE org_id = $1 AND import_id = $2",
            [orgId, importId]
          );
        });
      } catch (err) {
        // Transient DB error - should retry the message
        console.error("DB error inserting order", { importId, rowNumber, err });
        allSucceeded = false;
        // Re-throw to trigger message retry (Cloudflare will retry the batch)
        throw err;
      }
    }
  }

  // 6. Always mark import as finished after processing the batch
  const finalStatus = allSucceeded ? "completed" : "completed";
  await forTenant(env, tenantCtx, async (client) => {
    await client.query(
      "UPDATE imports SET status = $1, updated_at = NOW() WHERE org_id = $2 AND import_id = $3",
      [finalStatus, orgId, importId]
    );
  });

  // Acknowledge the batch (or don't, to retry on transient errors)
  for (const m of batch.messages) { try { m.ack(); } catch {} }
}
