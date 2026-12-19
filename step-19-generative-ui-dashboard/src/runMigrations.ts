import fs from "node:fs";
import path from "node:path";
import { runSqlMigrations } from "./db.js";

function loadDevVars(filePath: string) {
  if (!fs.existsSync(filePath)) return;
  for (const raw of fs.readFileSync(filePath, "utf8").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const idx = line.indexOf("=");
    if (idx <= 0) continue;
    const k = line.slice(0, idx).trim();
    const v = line.slice(idx + 1).trim().replace(/^['"]|['"]$/g, "");
    if (!process.env[k]) process.env[k] = v;
  }
}

async function main() {
  loadDevVars(path.resolve(process.cwd(), ".dev.vars"));
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL missing in .dev.vars or env");
  const dir = path.resolve(process.cwd(), "db", "migrations");
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
  const migrations = files.map((name) => ({
    name,
    sql: fs.readFileSync(path.join(dir, name), "utf8"),
  }));
  const applied = await runSqlMigrations(url, migrations);
  console.log("Applied migrations:", applied.length ? applied : "none (up to date)");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
