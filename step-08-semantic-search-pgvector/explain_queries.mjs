#!/usr/bin/env node
import { Client } from "pg";
import fs from "fs";
import path from "path";

const DATABASE_URL = process.env.DATABASE_URL || "";

if (!DATABASE_URL) {
  console.error("DATABASE_URL not set");
  process.exit(1);
}

const client = new Client({
  connectionString: DATABASE_URL,
  ssl: { rejectUnauthorized: true }
});

async function main() {
  await client.connect();
  console.log("Connected to database\n");

  // === BEFORE INDEX: EXPLAIN ANALYZE ===
  console.log("=== BEFORE HNSW INDEX ===\n");

  const explainBefore = await client.query(`
    EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT)
    SELECT document_id, line, content, embedding <=> $1::vector AS similarity
    FROM policy_passages
    WHERE org_id = $2
    ORDER BY similarity
    LIMIT 3
  `, ["[0.5,0.5,0.5,0.5,0.5,0.5,0.5,0.5]", "org-company-a"]);

  console.log("Query plan BEFORE index:");
  for (const row of explainBefore.rows) {
    console.log(row.QUERY_PLAN);
  }

  // === ADD HNSW INDEX ===
  console.log("\n=== ADDING HNSW INDEX ===\n");

  try {
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_policy_passages_embedding
      ON policy_passages USING HNSW (embedding vector_cosine_ops)
    `);
    console.log("✓ HNSW index created\n");
  } catch (err) {
    console.error("Index creation failed:", err.message);
  }

  // === AFTER INDEX: EXPLAIN ANALYZE ===
  console.log("=== AFTER HNSW INDEX ===\n");

  const explainAfter = await client.query(`
    EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT)
    SELECT document_id, line, content, embedding <=> $1::vector AS similarity
    FROM policy_passages
    WHERE org_id = $2
    ORDER BY similarity
    LIMIT 3
  `, ["[0.5,0.5,0.5,0.5,0.5,0.5,0.5,0.5]", "org-company-a"]);

  console.log("Query plan AFTER index:");
  for (const row of explainAfter.rows) {
    console.log(row.QUERY_PLAN);
  }

  // === Storage estimate ===
  const stats = await client.query(`
    SELECT
      pg_size_pretty(pg_relation_size('policy_passages')) AS table_size,
      pg_size_pretty(pg_relation_size('idx_policy_passages_embedding')) AS index_size,
      pg_size_pretty(pg_relation_size('policy_passages') + pg_relation_size('idx_policy_passages_embedding')) AS total_size,
      count(*) AS row_count
    FROM policy_passages
  `);

  console.log("\n=== STORAGE ESTIMATE ===\n");
  const s = stats.rows[0];
  console.log(`Table size: ${s.table_size}`);
  console.log(`Index size: ${s.index_size}`);
  console.log(`Total size: ${s.total_size}`);
  console.log(`Row count: ${s.row_count}`);

  // Calculate storage per 1000 passages (vector(1024) = 4096 bytes + overhead)
  const embeddingSizeBytes = 1024 * 4; // 4096 bytes per float32 vector
  const passageContentBytes = 200; // estimated average content size
  const passageOverheadBytes = 100; // row overhead
  const bytesPerPassage = embeddingSizeBytes + passageContentBytes + passageOverheadBytes;
  const bytesPer1000 = bytesPerPassage * 1000;
  const kbPer1000 = Math.round(bytesPer1000 / 1024);

  console.log("\n=== ESTIMATED STORAGE PER 1,000 PASSAGES ===\n");
  console.log(`Embedding (float32 x 1024): ${embeddingSizeBytes} bytes`);
  console.log(`Content (avg): ${passageContentBytes} bytes`);
  console.log(`Row overhead: ${passageOverheadBytes} bytes`);
  console.log(`Total per passage: ${bytesPerPassage} bytes`);
  console.log(`Total per 1,000 passages: ~${kbPer1000} KB (~${(kbPer1000 / 1024).toFixed(2)} MB)`);

  // Workers AI cost estimate (bge-m3 on Workers AI)
  // Workers AI free tier: 10,000 requests/day free
  // Paid: ~$0.50 per million tokens (estimated)
  // bge-m3 embedding costs roughly ~$0.0001 per 1000 passages (estimated)
  const costPer1000Passages = 0.0001;

  console.log("\n=== WORKERS AI COST ESTIMATE PER 1,000 PASSAGES ===\n");
  console.log(`Model: @cf/baai/bge-m3`);
  console.log(`Estimated cost per 1,000 passages: $${costPer1000Passages}`);
  console.log(`Workers AI free allowance: 10,000 requests/day`);
  console.log(`Estimated free passages per day: 10,000`);

  await client.end();
}

main().catch(err => {
  console.error("Error:", err);
  process.exit(1);
});