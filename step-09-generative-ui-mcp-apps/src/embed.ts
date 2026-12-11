export const EMBEDDING_DIMENSIONS = 1024;

/**
 * Simple tokenizer: lowercases, strips non-alphanumeric, splits on whitespace.
 */
const STOP_WORDS = new Set([
  "a", "an", "the", "is", "are", "was", "were", "be", "been", "being",
  "what", "when", "where", "which", "who", "how", "why",
  "for", "of", "to", "in", "on", "at", "by", "from", "with", "without",
  "and", "or", "if", "our", "your", "their", "this", "that", "it", "may", "be"
]);
export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\w\s]/g, " ")
    .split(/\s+/)
    .map((t) => (t.length > 3 && t.endsWith("s") ? t.slice(0, -1) : t))
    .filter((t) => t.length > 1 && !STOP_WORDS.has(t));
}

// Hash a token to a deterministic dimension index
function tokenHash(token: string): number {
  let h = 0;
  for (let i = 0; i < token.length; i++) {
    h = (h << 5) - h + token.charCodeAt(i);
    h = h & h;
  }
  return Math.abs(h) % EMBEDDING_DIMENSIONS;
}

// Create bag-of-words embedding from tokenized text
function bowEmbedding(tokens: string[]): number[] {
  const vector: number[] = new Array<number>(EMBEDDING_DIMENSIONS).fill(0);
  const freq: Record<string, number> = {};
  for (const token of tokens) {
    freq[token] = (freq[token] || 0) + 1;
  }
  for (const [token, count] of Object.entries(freq)) {
    const dim = tokenHash(token);
    vector[dim] = (vector[dim] ?? 0) + count;
  }
  const norm = Math.sqrt(vector.reduce((s, v) => s + v * v, 0));
  if (norm > 0) {
    for (let i = 0; i < vector.length; i++) {
      vector[i] = (vector[i] ?? 0) / norm;
    }
  }
  return vector;
}

/**
 * Deterministic offline test embedder.
 * Uses bag-of-words token features so questions sharing keywords with
 * policy passages achieve high cosine similarity while off-topic questions
 * stay below threshold.
 */
export function getTestEmbedder(
  _seed: string = "step-08-test-embedder"
): (text: string) => Promise<number[]> {
  return async (text: string): Promise<number[]> => {
    const tokens = tokenize(text);
    return bowEmbedding(tokens);
  };
}

/**
 * Returns the embedder for either offline test mode or Cloudflare Workers AI
 * (@cf/baai/bge-m3, 1024 dimensions).
 */
export function getEmbedder(
  ai?: { run: (model: string, input: { text: string }) => Promise<any> },
  useTestEmbedder: boolean = process.env.TEST_EMBEDDER === "true"
): (text: string) => Promise<number[]> {
  if (useTestEmbedder) {
    return getTestEmbedder();
  }
  return async (text: string): Promise<number[]> => {
    if (!ai || typeof ai.run !== "function") {
      const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
      const apiToken = process.env.CLOUDFLARE_API_TOKEN;
      if (!accountId || !apiToken) {
        throw new Error(
          "Workers AI binding (AI) is not available. Set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN in .dev.vars, or run with TEST_EMBEDDER=true."
        );
      }
      const resp = await fetch(
        `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/@cf/baai/bge-m3`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ text: [text] }),
        }
      );
      if (!resp.ok) {
        throw new Error(`Cloudflare AI REST error (${resp.status}): ${await resp.text()}`);
      }
      const json: any = await resp.json();
      const vec = json?.result?.data?.[0];
      if (!Array.isArray(vec) || vec.length !== EMBEDDING_DIMENSIONS) {
        throw new Error(`Expected ${EMBEDDING_DIMENSIONS}-dim embedding from REST API`);
      }
      return vec.map(Number);
    }
    const res = await ai.run("@cf/baai/bge-m3", { text });
    const rawVec = Array.isArray(res)
      ? Array.isArray(res[0])
        ? res[0]
        : res
      : Array.isArray(res?.data)
        ? Array.isArray(res.data[0])
          ? res.data[0]
          : res.data
        : Array.isArray(res?.result?.data)
          ? res.result.data[0]
          : null;

    if (!Array.isArray(rawVec) || rawVec.length !== EMBEDDING_DIMENSIONS) {
      throw new Error(
        `Expected ${EMBEDDING_DIMENSIONS}-dimension embedding from @cf/baai/bge-m3, got ${
          Array.isArray(rawVec) ? rawVec.length : typeof rawVec
        }`
      );
    }
    return rawVec.map(Number);
  };
}

/**
 * Split document content into one passage per rule.
 * Handles both "1. Rule text" and "- Rule text" formats.
 * Used for policy documents and product descriptions.
 */
export function splitIntoPassages(content: string): string[] {
  const lines = content
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const passages: string[] = [];
  let currentPassage = "";

  for (const line of lines) {
    const isNewRule = /^(\d+[.)]\s*|[-*]\s*)/.test(line);
    if (isNewRule && currentPassage) {
      passages.push(currentPassage.trim());
      currentPassage = line;
    } else {
      currentPassage = currentPassage ? `${currentPassage} ${line}` : line;
    }
  }

  if (currentPassage) {
    passages.push(currentPassage.trim());
  }

  return passages.filter((p) => p.length > 0);
}

/**
 * Policy documents for seeding - Company A (shared tier).
 */
export const COMPANY_A_POLICIES = {
  orgId: "org-company-a",
  documents: [
    {
      document_id: "discount-policy",
      title: "Discount Policy - Company A",
      rules: [
        "Discounts up to 15% are allowed for new customers without manager approval.",
        "Discounts between 16% and 25% require sales manager written approval.",
        "Discounts above 25% require VP of Sales approval and must be documented in CRM.",
        "Volume discounts: 5% for orders over $10,000, 10% for orders over $50,000.",
        "Seasonal promotions may exceed standard limits with marketing director sign-off.",
      ],
    },
    {
      document_id: "return-policy",
      title: "Return Policy - Company A",
      rules: [
        "Returns accepted within 30 days of delivery with original packaging.",
        "Opened items may be returned for store credit within 14 days.",
        "Damaged or defective items: full refund plus return shipping within 30 days.",
        "Custom or personalized items are non-returnable unless defective.",
        "Refunds processed to original payment method within 5-10 business days.",
      ],
    },
    {
      document_id: "credit-terms",
      title: "Credit Terms - Company A",
      rules: [
        "Standard payment terms: Net 30 days from invoice date.",
        "Early payment discount: 2% if paid within 10 days (2/10 Net 30).",
        "New customers: first three orders require payment on delivery or credit card.",
        "Credit limit increases require finance team review and approval.",
        "Late payments incur 1.5% monthly interest after 45 days past due.",
      ],
    },
  ],
};

/**
 * Policy documents for seeding - Company B (enterprise tier).
 */
export const COMPANY_B_POLICIES = {
  orgId: "org-company-b",
  documents: [
    {
      document_id: "discount-policy",
      title: "Discount Policy - Company B",
      rules: [
        "Discounts up to 10% are allowed for new customers without manager approval.",
        "Discounts between 11% and 20% require sales director written approval.",
        "Discounts above 20% require CFO approval and board notification for >$100k deals.",
        "Volume discounts: 3% for orders over $25,000, 7% for orders over $100,000.",
        "Strategic account discounts require quarterly business review approval.",
      ],
    },
    {
      document_id: "return-policy",
      title: "Return Policy - Company B",
      rules: [
        "Returns accepted within 14 days of delivery with original packaging and RMA.",
        "Opened items are non-returnable unless damaged or defective.",
        "Damaged or defective items: full refund plus return shipping within 14 days.",
        "All returns require Return Merchandise Authorization (RMA) number.",
        "Refunds issued as account credit only, not to original payment method.",
      ],
    },
    {
      document_id: "credit-terms",
      title: "Credit Terms - Company B",
      rules: [
        "Standard payment terms: Net 15 days from invoice date.",
        "No early payment discount offered.",
        "New customers: all orders require prepayment or letter of credit.",
        "Credit applications require 3 trade references and bank verification.",
        "Late payments incur 2% monthly interest after 30 days past due.",
      ],
    },
  ],
};

/**
 * Product descriptions for semantic search seeding.
 */
export const PRODUCT_DESCRIPTIONS: Record<string, string> = {
  "prod-sku-a10":
    "High-speed barcode scanner for warehouse inventory management with wireless connectivity and 1D/2D code support.",
  "prod-sku-s20":
    "Cloud-based inventory management seat with real-time stock tracking, automated reordering, and multi-location support.",
  "prod-sku-p30":
    "Industrial thermal label printer for shipping labels, barcode labels, and warehouse bin labels with 300 DPI resolution.",
  "prod-sku-c40":
    "Heavy-duty adjustable warehouse shelving unit, 48-inch wide, 5 shelf levels, 2000 lb capacity per shelf.",
};

/**
 * CLI: Seed policy documents and product embeddings for both companies.
 * Usage: npm run embed
 *
 * In CI (TEST_EMBEDDER=true), uses the deterministic bag-of-words embedder
 * so no network calls are needed and results are repeatable.
 */
export async function seedEmbeddings(
  databaseUrl: string,
  ai: any | undefined,
  testMode = false
): Promise<void> {
  const { withPgClient } = await import("./db.js");
  const embedder = getEmbedder(ai, testMode);

  console.log(`Seeding embeddings (testMode=${testMode})...`);

  for (const company of [COMPANY_A_POLICIES, COMPANY_B_POLICIES]) {
    console.log(`  Processing ${company.orgId}...`);
    await withPgClient(databaseUrl, async (client) => {
      await client.query("BEGIN");
      try {
        await client.query("SELECT set_config('app.tenant_id', $1, true)", [
          company.orgId,
        ]);

        for (const doc of company.documents) {
          console.log(`    Document: ${doc.document_id}`);
          await client.query(
            `
            INSERT INTO policy_documents (org_id, document_id, title, updated_at)
            VALUES ($1, $2, $3, NOW())
            ON CONFLICT (org_id, document_id) DO UPDATE SET
              title = EXCLUDED.title,
              updated_at = NOW()
            `,
            [company.orgId, doc.document_id, doc.title]
          );

          await client.query(
            "DELETE FROM policy_passages WHERE org_id = $1 AND document_id = $2",
            [company.orgId, doc.document_id]
          );

          const passages = doc.rules;
          console.log(`      ${passages.length} passages`);

          for (let i = 0; i < passages.length; i++) {
            const passageText = passages[i] ?? "";
            const passageId = `${doc.document_id}-p${i + 1}`;
            const line = i + 1;
            const embedding = await embedder(passageText);

            await client.query(
              `
              INSERT INTO policy_passages (org_id, passage_id, document_id, line, content, embedding)
              VALUES ($1, $2, $3, $4, $5, $6)
              `,
              [
                company.orgId,
                passageId,
                doc.document_id,
                line,
                passageText,
                `[${embedding.join(",")}]`,
              ]
            );
          }
        }

        await client.query("COMMIT");
        console.log(`    Committed ${company.orgId}`);
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      }
    });
  }

  console.log("  Seeding product embeddings...");
  for (const orgId of ["org-company-a", "org-company-b"]) {
    await withPgClient(databaseUrl, async (client) => {
      await client.query("BEGIN");
      try {
        await client.query("SELECT set_config('app.tenant_id', $1, true)", [
          orgId,
        ]);

        for (const [productId, description] of Object.entries(
          PRODUCT_DESCRIPTIONS
        )) {
          const exists = await client.query(
            "SELECT 1 FROM products WHERE org_id = $1 AND product_id = $2",
            [orgId, productId]
          );
          if (exists.rows.length === 0) continue;

          const descText = description ?? "";
          const embedding = await embedder(descText);

          await client.query(
            "UPDATE products SET description_embedding = $1 WHERE org_id = $2 AND product_id = $3",
            [`[${embedding.join(",")}]`, orgId, productId]
          );
        }

        await client.query("COMMIT");
        console.log(`    Committed product embeddings for ${orgId}`);
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      }
    });
  }

  console.log("Seeding complete.");
}
// CLI entrypoint: `tsx src/embed.ts embed`
if (process.argv[2] === "embed") {
  (async () => {
    const fs = await import("node:fs");
    const path = await import("node:path");
    if (!process.env.DATABASE_URL) {
      const devVarsPath = path.resolve(process.cwd(), ".dev.vars");
      if (fs.existsSync(devVarsPath)) {
        for (const line of fs.readFileSync(devVarsPath, "utf8").split(/\r?\n/)) {
          const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
          if (m && m[1] && !process.env[m[1]]) {
            process.env[m[1]] = m[2]?.replace(/^["']|["']$/g, "") ?? "";
          }
        }
      }
    }
    const dbUrl = process.env.DATABASE_URL;
    if (!dbUrl) {
      throw new Error("DATABASE_URL is not set in environment or .dev.vars");
    }
    const testMode = process.env.TEST_EMBEDDER === "true";
    await seedEmbeddings(dbUrl, undefined, testMode);
  })().catch((err) => {
    console.error("Embedding seed failed:", err);
    process.exit(1);
  });
}
