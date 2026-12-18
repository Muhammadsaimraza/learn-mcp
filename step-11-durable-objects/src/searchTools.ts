import { z } from "zod";
import type { TenantContext } from "./tenant.js";
import { withPgClient } from "./db.js";
import { getEmbedder, splitIntoPassages } from "./embed.js";

/**
 * Zod schemas for tool inputs
 */
export const SearchSalesPolicyInputSchema = z.object({
  question: z.string().trim().max(500).optional(),
});
export type SearchSalesPolicyInput = z.infer<typeof SearchSalesPolicyInputSchema>;

export const FindProductsInputSchema = z.object({
  query: z.string().trim().max(500).optional(),
});
export type FindProductsInput = z.infer<typeof FindProductsInputSchema>;

export const AddPolicyDocumentInputSchema = z.object({
  document_id: z.string().trim().max(100),
  title: z.string().trim().max(200),
  content: z.string().trim().max(5000),
});
export type AddPolicyDocumentInput = z.infer<typeof AddPolicyDocumentInputSchema>;

// Cosine distance threshold: > 0.85 => abstain (off-topic / low semantic overlap)
export const ABSTENTION_THRESHOLD = 0.78;

function resolveAiBinding(ctx: TenantContext, env?: any): any {
  return env?.AI ?? (ctx as any).env?.AI;
}

// Helper: query with tenant context
async function queryWithTenant(
  connectionString: string,
  orgId: string,
  sql: string,
  params: unknown[]
): Promise<{ rows: any[] }> {
  return withPgClient(connectionString, async (client) => {
    await client.query("BEGIN");
    try {
      await client.query("SELECT set_config('app.tenant_id', $1, true)", [orgId.trim()]);
      const res = await client.query(sql, params);
      await client.query("COMMIT");
      return { rows: res.rows };
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    }
  });
}

/**
 * Tool: search_sales_policy
 *
 * Reads a company's policy documents for meaning. Returns top 3 passages
 * with document, line, and similarity, or abstains with a clear message
 * when the policies don't cover the question.
 */
export async function searchSalesPolicy(
  input: { question?: string },
  ctx: TenantContext,
  connectionString: string,
  env?: any
): Promise<any> {
  const embedder = getEmbedder(
    resolveAiBinding(ctx, env),
    process.env.TEST_EMBEDDER === "true"
  );

  const questionText = input.question?.trim() ?? "";

  if (!questionText) {
    const result = await queryWithTenant(
      connectionString,
      ctx.orgId,
      "SELECT content, line, document_id FROM policy_passages WHERE org_id = $1 ORDER BY line",
      [ctx.orgId]
    );

    return {
      content: [{ type: "text", text: JSON.stringify({ passages: result.rows }) }],
    };
  }

  const embedding = await embedder(questionText);

  const result = await queryWithTenant(
    connectionString,
    ctx.orgId,
    `
    SELECT document_id, line, content, embedding <=> $1::vector AS similarity
    FROM policy_passages
    WHERE org_id = $2
    ORDER BY similarity
    LIMIT 3
  `,
    [JSON.stringify(embedding), ctx.orgId]
  );

  if (!result.rows.length) {
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({
            abstained: true,
            message:
              "No policy passages found in the database. Ask your admin to load policy documents.",
          }),
        },
      ],
    };
  }

  const bestDistance = Number(result.rows[0].similarity);

  if (Number.isNaN(bestDistance) || bestDistance > ABSTENTION_THRESHOLD) {
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({
            abstained: true,
            message: `The policies don't cover this question: "${input.question ?? ""}". Please ask your manager for clarification.`,
          }),
        },
      ],
    };
  }

  const passages = result.rows.map((r: any) => ({
    document: r.document_id,
    line: r.line,
    content: r.content,
    similarity: Number(Number(r.similarity).toFixed(3)),
  }));

  return {
    content: [
      {
        type: "text",
        text: JSON.stringify({
          passages,
          bestScore: Number(bestDistance.toFixed(3)),
        }),
      },
    ],
  };
}

/**
 * Tool: find_products
 *
 * Reads product descriptions for semantic search.
 * Finds products matching the user's intent (e.g., 'something for keeping vaccines cold').
 * Returns top 3 results with product SKU, name, and similarity.
 */
export async function runFindProducts(
  input: { query?: string },
  ctx: TenantContext,
  connectionString: string,
  env?: any
): Promise<any> {
  const queryText = input.query?.trim() ?? "";

  // SQL fallback: when AI is unavailable or query is empty/wildcard,
  // return all products for the company
  async function sqlFallback(): Promise<any> {
    const result = await queryWithTenant(
      connectionString,
      ctx.orgId,
      `SELECT product_id, product_name, product_sku, 1 AS similarity
       FROM products
       WHERE org_id = $1
       ORDER BY product_name
       LIMIT 3`,
      [ctx.orgId]
    );

    const results = result.rows.map((r: any) => ({
      product_id: r.product_id,
      product_name: r.product_name,
      product_sku: r.product_sku,
      similarity: 1,
    }));

    return {
      content: [{ type: "text", text: JSON.stringify({ results }) }],
    };
  }

  // Try semantic search with AI embedding
  try {
    const embedder = getEmbedder(
      resolveAiBinding(ctx, env),
      process.env.TEST_EMBEDDER === "true"
    );

    if (!queryText) {
      return sqlFallback();
    }

    const embedding = await embedder(queryText);

    const result = await queryWithTenant(
      connectionString,
      ctx.orgId,
      `
      SELECT product_id, product_name, product_sku, description_embedding <=> $1::vector AS similarity
      FROM products
      WHERE org_id = $2 AND description_embedding IS NOT NULL
      ORDER BY similarity
      LIMIT 3
    `,
      [JSON.stringify(embedding), ctx.orgId]
    );

    const results = result.rows.map((r: any) => ({
      product_id: r.product_id,
      product_name: r.product_name,
      product_sku: r.product_sku,
      similarity: Number(Number(r.similarity).toFixed(3)),
    }));

    return {
      content: [{ type: "text", text: JSON.stringify({ results }) }],
    };
  } catch (err) {
    // AI unavailable - fall back to SQL query
    const message = err instanceof Error ? err.message : String(err);
    if (
      message.includes("Workers AI binding") ||
      message.includes("Cloudflare AI REST") ||
      message.includes("not available")
    ) {
      return sqlFallback();
    }
    throw err;
  }
}

/**
 * Tool: add_policy_document
 *
 * Admin-only: splits document content into one passage per rule,
 * embeds via Workers AI, and atomically replaces any previous version
 * of that (org_id, document_id) in a single transaction.
 * Rejects non-admin callers and oversized documents.
 */
export async function runAddPolicyDocument(
  input: { document_id: string; title: string; content: string },
  ctx: TenantContext,
  connectionString: string,
  env?: any
): Promise<any> {
  if (ctx.role !== "admin") {
    throw new Error("Only organization admins can add policy documents.");
  }

  const rules = splitIntoPassages(input.content);

  if (rules.length === 0) {
    throw new Error("Document content must contain at least one numbered rule.");
  }

  const embedder = getEmbedder(
    resolveAiBinding(ctx, env),
    process.env.TEST_EMBEDDER === "true"
  );

  await withPgClient(connectionString, async (client) => {
    await client.query("BEGIN");

    try {
      await client.query("SELECT set_config('app.tenant_id', $1, true)", [ctx.orgId]);

      await client.query(
        "DELETE FROM policy_passages WHERE org_id = $1 AND document_id = $2",
        [ctx.orgId, input.document_id]
      );

      await client.query(
        `
        INSERT INTO policy_documents (org_id, document_id, title, updated_at)
        VALUES ($1, $2, $3, NOW())
        ON CONFLICT (org_id, document_id) DO UPDATE SET
          title = EXCLUDED.title,
          updated_at = NOW()
        `,
        [ctx.orgId, input.document_id, input.title]
      );

      for (let i = 0; i < rules.length; i++) {
        const passage = rules[i] ?? "";
        const passageId = `${input.document_id}-p${i + 1}`;
        const line = i + 1;
        const embedding = await embedder(passage);

        await client.query(
          `
          INSERT INTO policy_passages (org_id, passage_id, document_id, line, content, embedding)
          VALUES ($1, $2, $3, $4, $5, $6)
          ON CONFLICT (org_id, passage_id) DO UPDATE SET
            content = EXCLUDED.content,
            embedding = EXCLUDED.embedding
          `,
          [ctx.orgId, passageId, input.document_id, line, passage, `[${embedding.join(",")}]`]
        );
      }

      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    }
  });

  return {
    content: [
      {
        type: "text",
        text: JSON.stringify({
          status: "success",
          document_id: input.document_id,
          title: input.title,
          passages: rules.length,
        }),
      },
    ],
  };
}

/**
 * Export embedder getter for use in createServer
 */
export function getEmbedderForContext(
  ctx: TenantContext,
  env: any
): (text: string) => Promise<number[]> {
  return getEmbedder(
    resolveAiBinding(ctx, env),
    process.env.TEST_EMBEDDER === "true"
  );
}