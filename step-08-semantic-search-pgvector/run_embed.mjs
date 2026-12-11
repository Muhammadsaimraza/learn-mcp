#!/usr/bin/env node
import { seedEmbeddings } from "./src/embed.js";

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  console.error("DATABASE_URL not set");
  process.exit(1);
}

// Use test embedder for now (no Workers AI binding locally)
process.env.TEST_EMBEDDER = "true";

console.log("Running embedding pipeline with test embedder...");

await seedEmbeddings(databaseUrl, undefined, true);

console.log("Embedding complete!");