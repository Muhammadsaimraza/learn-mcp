/**
 * Eval runner for Step 19 intent-based dashboard evaluation.
 * Runs the 20 intent prompts against the deployed server.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";

const PROMPTS_PATH = join(__dirname, "prompts.json");

interface EvalCase {
  id: string;
  category: string;
  prompt: string;
  expectedTool: string | null;
  expectedArgs: Record<string, unknown>;
  expectedWidget: string | null;
  tenantCheck: boolean;
}

async function runEvals(): Promise<void> {
  console.log("Step 19 Intent-Based Dashboard Evaluation");
  console.log("==========================================");
  console.log("Prompts will be run against: https://learn-mcp-step-19.saimraza-mcp.workers.dev/mcp");
  console.log("");

  let prompts: EvalCase[];
  try {
    const raw = readFileSync(PROMPTS_PATH, "utf8");
    const data = JSON.parse(raw);
    prompts = data.prompts;
  } catch (err) {
    console.error("Failed to load evals/prompts.json:", err);
    process.exit(1);
  }

  console.log(`Loaded ${prompts.length} intent-based eval prompts:\n`);

  for (const c of prompts) {
    const toolInfo = c.expectedTool ? `Tool: ${c.expectedTool}` : "Tool: none";
    const widgetInfo = c.expectedWidget ? `Widget: ${c.expectedWidget}` : "Widget: none";
    console.log(`  ${c.id} [${c.category}] ${toolInfo} | ${widgetInfo} | Tenant-scoped: ${c.tenantCheck}`);
    console.log(`    Prompt: "${c.prompt}"`);
    console.log("");
  }

  console.log("=== Intent-based evaluation script ready ===");
  console.log("Run prompts manually against the deployed server in Claude/ChatGPT.");
  console.log("Full automated eval via: npm run evals:intents (requires ANTHROPIC_API_KEY)");
}

runEvals().catch((err) => {
  console.error("Eval run failed:", err);
  process.exit(1);
});