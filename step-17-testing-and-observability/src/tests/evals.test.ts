import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = fileURLToPath(new URL(".", import.meta.url));
const PROMPTS_PATH = join(__dirname, "../../evals/prompts.json");

describe("Eval Prompts File", () => {
  it("exists and contains exactly 30 valid eval cases", () => {
    const raw = readFileSync(PROMPTS_PATH, "utf8");
    const data = JSON.parse(raw);

    expect(data.prompts).toBeDefined();
    expect(Array.isArray(data.prompts)).toBe(true);
    expect(data.prompts.length).toBe(30);

    for (const p of data.prompts) {
      // Required fields
      expect(p.id).toBeDefined();
      expect(typeof p.id).toBe("string");
      expect(p.category).toBeDefined();
      expect(typeof p.category).toBe("string");
      expect(p.prompt).toBeDefined();
      expect(typeof p.prompt).toBe("string");
      expect(p.prompt.length).toBeGreaterThan(0);

      // expectedTool must be a string or null
      expect(p.expectedTool === null || typeof p.expectedTool === "string").toBe(true);

      // expectedArgs must be an object
      expect(p.expectedArgs).toBeDefined();
      expect(typeof p.expectedArgs).toBe("object");
      expect(!Array.isArray(p.expectedArgs)).toBe(true);

      // expectedWidget must be a string or null
      expect(p.expectedWidget === null || typeof p.expectedWidget === "string").toBe(true);
    }

    // Check no duplicate IDs
    const ids = data.prompts.map((p: { id: string }) => p.id);
    expect(new Set(ids).size).toBe(ids.length);

    // Check categories cover all tool types
    const categories = new Set(data.prompts.map((p: { category: string }) => p.category));
    expect(categories.size).toBeGreaterThan(1);

    console.log(`Eval file has ${data.prompts.length} valid cases across ${categories.size} categories`);
  });

  it("covers all major tool categories", () => {
    const raw = readFileSync(PROMPTS_PATH, "utf8");
    const data = JSON.parse(raw);

    const categories = new Set(data.prompts.map((p: { category: string }) => p.category));
    expect(categories).toContain("orders");
    expect(categories).toContain("summaries");
    expect(categories).toContain("create");
    expect(categories).toContain("thresholds");
    expect(categories).toContain("events");
    expect(categories).toContain("reports");
    expect(categories).toContain("notes");
    expect(categories).toContain("confirmations");
    expect(categories).toContain("settings");
    expect(categories).toContain("playbook");
    expect(categories).toContain("skills");
    expect(categories).toContain("refusal");
  });
});
