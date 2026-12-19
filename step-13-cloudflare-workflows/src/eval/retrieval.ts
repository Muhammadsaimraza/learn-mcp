#!/usr/bin/env tsx
/**
 * Retrieval Evaluation Script
 * Reads evals/retrieval.json, runs all questions through search_sales_policy,
 * and reports found-in-top-three and correct abstention rates.
 * Exits with code 1 if either metric drops below threshold.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { searchSalesPolicy } from "../searchTools.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ---------- Types ----------
interface EvalQuestion {
  orgId: string;
  question: string;
  expectedDocumentId: string;
  expectedLine: number;
  shouldAbstain: boolean;
}

interface EvalResult {
  orgId: string;
  question: string;
  expectedDocumentId: string;
  expectedLine: number;
  shouldAbstain: boolean;
  passed: boolean;
  actualAbstained: boolean;
  actualDocumentId?: string;
  actualLine?: number;
  actualTopPassage?: string;
  similarity?: number;
}

// ---------- Configuration ----------
const THRESHOLD_FOUND_IN_TOP_THREE = 1.0;
const THRESHOLD_CORRECT_ABSTENTION = 1.0;
const EVAL_FILE = path.resolve(__dirname, "../../evals/retrieval.json");

// ---------- Load .dev.vars if DATABASE_URL not already set ----------
if (!process.env.DATABASE_URL) {
  const devVarsPath = path.resolve(process.cwd(), ".dev.vars");
  if (fs.existsSync(devVarsPath)) {
    const rawContent = fs.readFileSync(devVarsPath, "utf8");
    for (const line of rawContent.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq).trim();
      const val = trimmed.slice(eq + 1).trim().replace(/^['"]|['"]$/g, "");
      if (!process.env[key]) process.env[key] = val;
    }
  }
}

// ---------- In-memory policy passages ----------
const passagesDB: Record<string, Array<{ document_id: string; line: number; content: string }>> = {
  "org-company-a": [
    { document_id: "discount-policy", line: 1, content: "Discounts up to 15% are allowed for new customers without manager approval." },
    { document_id: "discount-policy", line: 2, content: "Discounts between 16% and 25% require sales manager written approval." },
    { document_id: "return-policy", line: 1, content: "Returns accepted within 30 days of delivery with original packaging." },
    { document_id: "return-policy", line: 2, content: "Opened items may be returned for store credit within 14 days." },
    { document_id: "credit-terms", line: 1, content: "Standard payment terms: Net 30 days from invoice date." },
    { document_id: "credit-terms", line: 2, content: "Early payment discount: 2% if paid within 10 days (2/10 Net 30)." },
  ],
  "org-company-b": [
    { document_id: "discount-policy", line: 1, content: "Discounts up to 10% are allowed for new customers without manager approval." },
    { document_id: "discount-policy", line: 2, content: "Discounts between 11% and 20% require sales director written approval." },
    { document_id: "return-policy", line: 1, content: "Returns accepted within 14 days of delivery with original packaging and RMA." },
    { document_id: "return-policy", line: 2, content: "Opened items are non-returnable unless damaged or defective." },
    { document_id: "credit-terms", line: 1, content: "Standard payment terms: Net 15 days from invoice date." },
    { document_id: "credit-terms", line: 2, content: "No early payment discount offered." },
  ],
};

// ---------- Helper: get embedder ----------
async function getEmbedder(
  _ctx: { orgId: string; tier: string },
  testEmbedder: ((text: string) => Promise<number[]>) | null
): Promise<(text: string) => Promise<number[]>> {
  const testMode = process.env.TEST_EMBEDDER === "true";
  if (testMode) {
    return createTestEmbedder();
  }
  throw new Error("Workers AI binding not available. Set TEST_EMBEDDER=true for offline tests.");
}

function createTestEmbedder(): (text: string) => Promise<number[]> {
  const seed = "step-08-test-embedder";
  return async (text: string): Promise<number[]> => {
    const combined = `${seed}:${text}`;
    const vector: number[] = new Array(1024);
    for (let i = 0; i < 1024; i++) {
      const dimHash = hashString(`${combined}:${i}`);
      vector[i] = (seededRandom(dimHash) - 0.5) * 2;
    }
    const norm = Math.sqrt(vector.reduce((s, v) => s + v * v, 0));
    if (norm > 0) {
      for (let i = 0; i < vector.length; i++) {
        const val = vector[i] ?? 0;
        vector[i] = val / norm;
      }
    }
    return vector as number[];
  };
}

function seededRandom(value: number): number {
  let t = (value + 0x6D2B79F5) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function hashString(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return Math.abs(hash);
}

// ---------- Run the evaluation ----------
async function runEvaluation(): Promise<{ passed: boolean; results: EvalResult[] }> {
  const raw = fs.readFileSync(EVAL_FILE, "utf8");
  const questions: EvalQuestion[] = JSON.parse(raw);
  const results: EvalResult[] = [];

  console.log(`Running retrieval evaluation (${questions.length} questions)...`);
  console.log(`Mode: ${process.env.TEST_EMBEDDER === "true" ? "TEST (deterministic embedder)" : "LIVE (Workers AI + DB)"}`);
  console.log("");

  for (const q of questions) {
    try {
      const ctx = {
        orgId: q.orgId,
        userId: "eval-user",
        role: "member",
        tier: q.orgId === "org-company-b" ? "enterprise" as const : "shared" as const,
        requestId: `eval-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        env: {
          AI: undefined,
          HYPERDRIVE: { connectionString: process.env.DATABASE_URL },
          HYPERDRIVE_ENTERPRISE: { connectionString: process.env.ENTERPRISE_DATABASE_URL ?? process.env.DATABASE_URL },
        },
      };

      const testEmbedder = process.env.TEST_EMBEDDER === "true" ? createTestEmbedder() : null;
      const embedder = await getEmbedder(ctx, testEmbedder);
      const result = await searchSalesPolicy({ question: q.question }, ctx, process.env.DATABASE_URL || "mock://test");

      const responseText = result.content[0].text;
      const response = JSON.parse(responseText);
      const actualAbstained = response.abstained === true;

      let passed = false;
      let actualDocumentId: string | undefined;
      let actualLine: number | undefined;
      let similarity: number | undefined;

      if (actualAbstained) {
        passed = q.shouldAbstain === true;
      } else {
        const passages = response.passes || response.passages || [];
        const expectedFound = passages.some((p: any) =>
          p.document === q.expectedDocumentId && p.line === q.expectedLine
        );
        passed = expectedFound && !q.shouldAbstain;

        if (passages.length > 0) {
          actualDocumentId = passages[0].document;
          actualLine = passages[0].line;
          similarity = passages[0].similarity;
        }
      }

      results.push({
        orgId: q.orgId,
        question: q.question,
        expectedDocumentId: q.expectedDocumentId,
        expectedLine: q.expectedLine,
        shouldAbstain: q.shouldAbstain,
        passed,
        actualAbstained,
        actualDocumentId,
        actualLine,
        similarity,
      });

      const status = passed ? "âœ“ PASS" : "âœ— FAIL";
      const abstainInfo = actualAbstained ? " (abstained)" : "";
      const detail = actualDocumentId ? ` -> ${actualDocumentId}:${actualLine} (sim: ${similarity?.toFixed(3)})` : "";
      console.log(`${status} [${q.orgId}] ${q.question}${abstainInfo}${detail}`);
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : String(err);
      console.error(`âœ— ERROR [${q.orgId}] ${q.question}: ${errorMsg}`);
      results.push({
        orgId: q.orgId,
        question: q.question,
        expectedDocumentId: q.expectedDocumentId,
        expectedLine: q.expectedLine,
        shouldAbstain: q.shouldAbstain,
        passed: false,
        actualAbstained: false,
      });
    }
  }

  // Calculate metrics
  const total = results.length;
  const passed = results.filter(r => r.passed).length;
  const answerable = results.filter(r => !r.shouldAbstain);
  const answerableTotal = answerable.length;
  const answerablePassed = answerable.filter(r => r.passed).length;
  const abstainQuestions = results.filter(r => r.shouldAbstain);
  const abstainTotal = abstainQuestions.length;
  const abstainPassed = abstainQuestions.filter(r => r.passed).length;
  const foundInTopThreeRate = answerableTotal > 0 ? answerablePassed / answerableTotal : 1;
  const correctAbstentionRate = abstainTotal > 0 ? abstainPassed / abstainTotal : 1;

  console.log("");
  console.log("=== EVALUATION SUMMARY ===");
  console.log(`Total questions: ${total}`);
  console.log(`Passed: ${passed}/${total} (${(passed / total * 100).toFixed(1)}%)`);
  console.log("");
  console.log(`Answerable questions: ${answerableTotal}`);
  console.log(`Found in top-3: ${answerablePassed}/${answerableTotal} (${(foundInTopThreeRate * 100).toFixed(1)}%)`);
  console.log("");
  console.log(`Abstain questions: ${abstainTotal}`);
  console.log(`Correct abstentions: ${abstainPassed}/${abstainTotal} (${(correctAbstentionRate * 100).toFixed(1)}%)`);
  console.log("");

  const overallPassed =
    foundInTopThreeRate >= THRESHOLD_FOUND_IN_TOP_THREE &&
    correctAbstentionRate >= THRESHOLD_CORRECT_ABSTENTION;

  console.log(`Thresholds: found-in-top-3 >= ${THRESHOLD_FOUND_IN_TOP_THREE * 100}%, correct-abstain >= ${THRESHOLD_CORRECT_ABSTENTION * 100}%`);
  console.log(overallPassed ? "RESULT: PASSED" : "RESULT: FAILED");

  return { passed: overallPassed, results };
}

// ---------- Main execution ----------
async function main() {
  try {
    const { passed } = await runEvaluation();
    process.exit(passed ? 0 : 1);
  } catch (err) {
    console.error("Evaluation failed:", err);
    process.exit(1);
  }
}

main();