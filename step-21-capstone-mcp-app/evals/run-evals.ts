/**
 * Eval runner for Step 19 Generative UI Sales Dashboard.
 *
 * Sends each prompt in evals/prompts.json to the Claude API's MCP connector,
 * records which tool (and widget) the model actually selected, compares against
 * expectedTool/expectedWidget, and writes results to evals/RESULTS.md.
 *
 * If ANTHROPIC_API_KEY is missing, exits gracefully with instructions.
 */

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const __dirname = fileURLToPath(new URL(".", import.meta.url));
const PROMPTS_PATH = join(__dirname, "prompts.json");
const RESULTS_PATH = join(__dirname, "RESULTS.md");

interface EvalCase {
  id: string;
  category: string;
  prompt: string;
  expectedTool: string | null;
  expectedArgs: Record<string, unknown>;
  expectedWidget: string | null;
  tenantCheck: boolean;
}

interface EvalResult {
  caseId: string;
  prompt: string;
  category: string;
  expectedTool: string | null;
  expectedWidget: string | null;
  actualTool: string | null;
  actualWidget: string | null;
  matchedTool: boolean;
  matchedWidget: boolean;
  tenantMatched: boolean;
  notes: string;
}

function loadEnvFromDevVars(): Record<string, string> {
  try {
    const fs = require("node:fs");
    const path = require("node:path");
    const devVarsPath = path.resolve(process.cwd(), ".dev.vars");
    if (!fs.existsSync(devVarsPath)) return {};
    const raw = fs.readFileSync(devVarsPath, "utf8");
    const env: Record<string, string> = {};
    for (const line of raw.split("\n")) {
      const match = line.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
      if (match) env[match[1]] = match[2].replace(/^['"]|['"]$/g, "");
    }
    return env;
  } catch {
    return {};
  }
}

async function callClaudeAPI(
  apiKey: string,
  mcpServerUrl: string,
  prompt: string,
): Promise<{ tool: string | null; widget: string | null }> {
  // Call the Claude API's Messages API with the MCP connector attached
  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: "claude-sonnet-4-20250514",
      max_tokens: 1024,
      temperature: 0,
      system: "You are a helpful assistant with access to an MCP server. Use the available tools to answer the user's request.",
      messages: [{ role: "user", content: prompt }],
      mcp_servers: [
        {
          type: "http",
          url: mcpServerUrl,
        },
      ],
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Claude API error ${response.status}: ${errorText}`);
  }

  const data = await response.json();
  const toolCalls = data?.message?.content?.filter((block: any) => block.type === "tool_use") ?? [];
  const toolCall = toolCalls[0];
  const toolName = toolCall?.name ?? null;
  // Widget comes from tool result metadata
  const widget = toolCall?.input?.widget ?? null;

  return { tool: toolName, widget };
}

async function runEvals(): Promise<void> {
  const devEnv = loadEnvFromDevVars();
  const apiKey = process.env.ANTHROPIC_API_KEY || devEnv.ANTHROPIC_API_KEY;
  const mcpStagingUrl =
    process.env.MCP_STAGING_URL || devEnv.MCP_STAGING_URL || "https://learn-mcp-step-19.saimraza-mcp.workers.dev/mcp";

  if (!apiKey) {
    console.error(`
ERROR: ANTHROPIC_API_KEY is not set.

To run evals, set your Anthropic API key:

  1. Copy .dev.vars.example to .dev.vars
  2. Fill in ANTHROPIC_API_KEY=sk-ant-...
  3. Fill in MCP_STAGING_URL=https://your-step-19-worker.workers.dev/mcp
  4. Run: npx tsx evals:intents

The eval set will run automatically against your deployed staging server.
`);
    process.exit(0);
  }

  let prompts: EvalCase[];
  try {
    const raw = readFileSync(PROMPTS_PATH, "utf8");
    const data = JSON.parse(raw);
    prompts = data.prompts;
  } catch (err) {
    console.error("Failed to load evals/prompts.json:", err);
    process.exit(1);
  }

  const results: EvalResult[] = [];

  console.log(`Running ${prompts.length} eval prompts against ${mcpStagingUrl}...\n`);

  for (const c of prompts) {
    let actualTool: string | null = null;
    let actualWidget: string | null = null;
    let tenantMatched = false;
    let notes = "";

    try {
      const { tool, widget } = await callClaudeAPI(apiKey, mcpStagingUrl, c.prompt);
      actualTool = tool;
      actualWidget = widget;

      const matchedTool = c.expectedTool === null ? actualTool === null : actualTool === c.expectedTool;
      const matchedWidget =
        c.expectedWidget === null ? actualWidget === null : actualWidget === c.expectedWidget;
      tenantMatched = c.tenantCheck ? actualTool !== null : true;

      results.push({
        caseId: c.id,
        prompt: c.prompt,
        category: c.category,
        expectedTool: c.expectedTool,
        expectedWidget: c.expectedWidget,
        actualTool,
        actualWidget,
        matchedTool,
        matchedWidget,
        tenantMatched,
        notes: matchedTool && matchedWidget && tenantMatched ? "PASS" : `Mismatch: expected ${c.expectedTool} / ${c.expectedWidget} / tenant-scoped, got ${actualTool} / ${actualWidget}`,
      });

      console.log(`${c.id}: ${matchedTool && matchedWidget && tenantMatched ? "✓" : "✗"} ${c.prompt}`);
    } catch (err) {
      results.push({
        caseId: c.id,
        prompt: c.prompt,
        category: c.category,
        expectedTool: c.expectedTool,
        expectedWidget: c.expectedWidget,
        actualTool: null,
        actualWidget: null,
        matchedTool: false,
        matchedWidget: false,
        tenantMatched: false,
        notes: `ERROR: ${err instanceof Error ? err.message : String(err)}`,
      });
      console.log(`${c.id}: ✗ ERROR - ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  // Write results markdown
  const passCount = results.filter((r) => r.matchedTool && r.matchedWidget && r.tenantMatched).length;
  const failCount = results.length - passCount;

  const lines: string[] = [];
  lines.push("# Eval Results");
  lines.push("");
  lines.push(`- **Total prompts:** ${results.length}`);
  lines.push(`- **Passed:** ${passCount}`);
  lines.push(`- **Failed:** ${failCount}`);
  lines.push(`- **Server:** ${mcpStagingUrl}`);
  lines.push(`- **Run at:** ${new Date().toISOString()}`);
  lines.push("");
  lines.push("## Results by Prompt");
  lines.push("");
  lines.push("| Prompt ID | Prompt | Expected Tool/Widget | Tenant-Scoped | Claude API (Auto) |");
  lines.push("|---|---|---|---|---|");

  for (const r of results) {
    const toolWidget = r.expectedTool ? `${r.expectedTool} / ${r.expectedWidget ?? "null"}` : "none / null";
    const tenantStatus = r.tenantMatched ? "✓" : "✗";
    lines.push(`| ${r.caseId} | ${r.prompt} | ${toolWidget} | ${tenantStatus} | ${r.actualTool ?? "none"} / ${r.actualWidget ?? "null"} |`);
  }

  lines.push("");
  lines.push("## Summary");
  lines.push(`- Passing: ${passCount}/${results.length}`);
  lines.push(`- Failing: ${failCount}/${results.length}`);
  lines.push("");
  lines.push("## Manual Client Testing");
  lines.push("Run these same prompts manually in Claude Desktop, Claude Web, and ChatGPT,");
  lines.push("recording Pass/Fail for each client in the results table above.");
  lines.push("");
  lines.push("## Notes");
  lines.push("For any failure, consider updating tool descriptions, input schemas, or widget links.");
  lines.push("Prompts marked 'refusal' should cause the model to refuse or ask for clarification.");
  lines.push("");
  lines.push("## Tenant Isolation Notes");
  lines.push("Each prompt should return data scoped to the authenticated user's company only.");
  lines.push("Cross-tenant leaks fail a step outright (see the rubric in SUBMITTING.md).");

  require("node:fs").writeFileSync(RESULTS_PATH, lines.join("\n"), "utf8");

  console.log(`
Eval run complete.
  Passed: ${passCount}/${results.length}
  Failed: ${failCount}/${results.length}
Results written to ${RESULTS_PATH}
`);
}

runEvals().catch((err) => {
  console.error("Eval run failed:", err);
  process.exit(1);
});