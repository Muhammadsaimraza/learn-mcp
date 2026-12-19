/**
 * Import tools for bulk order imports via Cloudflare Queues.
 *
 * These tools follow the MCP pattern:
 * - bulk_import_orders accepts CSV text, validates it, records the import
 *   in Neon, and sends batched messages to the order-imports queue.
 * - get_import_status reads the imports table strictly scoped to the caller's org.
 *
 * All row writes go through the tenant router so RLS enforces org isolation.
 */

import { z } from "zod";
import { forTenant } from "./tenantContext.js";
import { tenantKey } from "./tenant.js";
import type { TenantContext } from "./tenant.js";
import type { OrderImportBatchMessage } from "./queue.js";
import { wrapWithTenantEnvelope } from "./queue.js";

// ---------------------------------------------------------------------------
// Validation schemas (Zod 4)
// ---------------------------------------------------------------------------

export const BulkImportOrdersSchema = z.object({
  csvText: z.string().min(1).max(100_000), // max 100KB
});

export type BulkImportOrdersInput = z.infer<typeof BulkImportOrdersSchema>;

export const GetImportStatusSchema = z.object({
  importId: z.string().min(1).max(128),
});

export type GetImportStatusInput = z.infer<typeof GetImportStatusSchema>;

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const MAX_ROWS = 500;
const BATCH_SIZE = 50;

const CSV_HEADER = "customer_code,product_sku,quantity,order_date";

// ---------------------------------------------------------------------------
// CSV parsing
// ---------------------------------------------------------------------------

function parseCsv(csvText: string): { header: string[]; rows: string[][] } {
  const lines = csvText.split(/\r?\n/).filter((line) => line.trim().length > 0);
  if (lines.length === 0) {
    throw new Error("CSV text is empty");
  }

  const header = lines[0].split(",").map((cell) => cell.trim());
  const rows: string[][] = [];
  for (let i = 1; i < lines.length; i++) {
    rows.push(lines[i].split(",").map((cell) => cell.trim()));
  }

  return { header, rows };
}

// ---------------------------------------------------------------------------
// bulk_import_orders
// ---------------------------------------------------------------------------

export async function bulkImportOrders(
  env: any,
  ctx: TenantContext,
  input: BulkImportOrdersInput
): Promise<unknown> {
  const cleanOrgId = ctx.orgId.trim();
  if (!cleanOrgId) {
    throw new Error("Authenticated orgId is required.");
  }

  // 1. Parse and validate CSV header
  const { header, rows } = parseCsv(input.csvText);

  const expectedHeader = ["customer_code", "product_sku", "quantity", "order_date"];
  const headerMatches = expectedHeader.every(
    (h, i) => header[i]?.toLowerCase() === h.toLowerCase()
  );
  if (!headerMatches) {
    throw new Error(
      `CSV header must be exactly: ${CSV_HEADER}. Found: ${header.join(",")}`
    );
  }

  // 2. Size limit check
  if (rows.length > MAX_ROWS) {
    throw new Error(
      `CSV has ${rows.length} rows, which exceeds the maximum of ${MAX_ROWS} rows per import.`
    );
  }

  // 3. Create import record in Neon for this org/user
  const importId = `IMP-${crypto.randomUUID().slice(0, 12)}`;

  await forTenant(env, ctx, async (client) => {
    await client.query(
      `INSERT INTO imports (org_id, user_id, status, total_rows, rows_done, rows_failed, import_id, row_number)
       VALUES ($1, $2, 'queued', $3, 0, 0, $4, 0)`,
      [cleanOrgId, ctx.userId, rows.length, importId]
    );
  });

  // 4. Split rows into batches and send to queue
  const batchCount = Math.ceil(rows.length / BATCH_SIZE);
  const messages: { body: string }[] = [];

  for (let i = 0; i < rows.length; i += BATCH_SIZE) {
    const batchRows = rows.slice(i, i + BATCH_SIZE);
    const parsedRows = batchRows.map((rowStrs) => ({
      customer_code: rowStrs[0] ?? "",
      product_sku: rowStrs[1] ?? "",
      quantity: Number(rowStrs[2]),
      order_date: rowStrs[3] ?? "",
    }));

    const message: OrderImportBatchMessage = {
      orgId: cleanOrgId,
      userId: ctx.userId,
      importId,
      startRow: i,
      rows: parsedRows,
    };

    messages.push({
      body: JSON.stringify(wrapWithTenantEnvelope(ctx, message)),
    });
  }

  // Send all messages in one batch
  if (env.ORDER_IMPORTS_QUEUE) {
    await env.ORDER_IMPORTS_QUEUE.sendBatch(messages);
  } else {
    throw new Error(
      "ORDER_IMPORTS_QUEUE binding is missing. Add it to wrangler.jsonc."
    );
  }

  return {
    importId,
    status: "queued",
    totalRows: rows.length,
    batchCount,
  };
}

// ---------------------------------------------------------------------------
// get_import_status
// ---------------------------------------------------------------------------

export async function getImportStatus(
  env: any,
  ctx: TenantContext,
  input: GetImportStatusInput
): Promise<unknown> {
  const cleanOrgId = ctx.orgId.trim();
  if (!cleanOrgId) {
    throw new Error("Authenticated orgId is required.");
  }

  const { rows } = await forTenant(env, ctx, async (client) => {
    const res = await client.query<{
      id: string;
      status: string;
      total_rows: number;
      rows_done: number;
      rows_failed: number;
      failures: unknown[];
      refusal_reason: string | null;
    }>(
      `SELECT id, status, total_rows, rows_done, rows_failed, failures, refusal_reason
       FROM imports
       WHERE org_id = $1 AND import_id = $2`,
      [cleanOrgId, input.importId]
    );
    return { rows: res.rows };
  });

  if (rows.length === 0) {
    throw new Error("Import not found or you don't have access to it.");
  }

  const row = rows[0]!;
  const failures = row.failures ?? [];

  // Cap/summarize failures if there are many
  const MAX_FAILURES_SHOW = 10;
  let summarizedFailures: unknown[];
  let failuresCapped = false;

  if (failures.length > MAX_FAILURES_SHOW) {
    summarizedFailures = failures.slice(0, MAX_FAILURES_SHOW);
    summarizedFailures.push({
      ...summarizedFailures,
      _capped: true,
      note: `... and ${failures.length - MAX_FAILURES_SHOW} more failures`,
    });
    failuresCapped = true;
  } else {
    summarizedFailures = failures;
  }

  return {
    importId: input.importId,
    status: row.status,
    finished: row.status === "completed" || row.status === "refused",
    totalRows: row.total_rows,
    rowsDone: row.rows_done,
    rowsFailed: row.rows_failed,
    refusalReason: row.refusal_reason,
    failures: summarizedFailures,
    failuresCapped,
  };
}

// ---------------------------------------------------------------------------
// KV helpers for signing status
// ---------------------------------------------------------------------------

export function importKvKey(ctx: TenantContext): string {
  return tenantKey(ctx, "imports");
}