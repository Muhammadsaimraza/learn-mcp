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
  const sharedUrl = process.env.DATABASE_URL;
  const enterpriseUrl = process.env.HYPERDRIVE_ENTERPRISE;

  if (!sharedUrl) throw new Error("DATABASE_URL missing in .dev.vars or env");
  if (!enterpriseUrl) throw new Error("HYPERDRIVE_ENTERPRISE missing in .dev.vars or env");

  const dir = path.resolve(process.cwd(), "db", "migrations");
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
  const migrations = files.map((name) => ({
    name,
    sql: fs.readFileSync(path.join(dir, name), "utf8"),
  }));

  // Apply migrations to shared database
  await runSqlMigrations(sharedUrl, migrations);
  console.log("Applied migrations to shared database");

  // Apply migrations to enterprise database
  await runSqlMigrations(enterpriseUrl, migrations);
  console.log("Applied migrations to enterprise database");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});