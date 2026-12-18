import { neon } from "@neondatabase/serverless";

function splitSqlStatements(sql: string): string[] {
  const statements: string[] = [];
  let current = "";
  let inDollarQuote = false;
  let inSingleQuote = false;

  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    const next = sql[i + 1];

    if (!inSingleQuote && ch === "$" && next === "$") {
      inDollarQuote = !inDollarQuote;
      current += "$$";
      i++;
      continue;
    }

    if (!inDollarQuote && ch === "'") {
      inSingleQuote = !inSingleQuote;
      current += ch;
      continue;
    }

    if (!inDollarQuote && !inSingleQuote && ch === ";") {
      const trimmed = current.trim();
      if (trimmed.length > 0) statements.push(trimmed);
      current = "";
      continue;
    }

    current += ch;
  }

  const trimmed = current.trim();
  if (trimmed.length > 0) statements.push(trimmed);
  return statements;
}

export async function createPgClient(connectionString: string) {
  if (!connectionString?.trim()) {
    throw new Error("Missing DATABASE_URL connection string for Neon Postgres.");
  }
  const sql = neon(connectionString.trim());
  const client = {
    query: async (text: string, params?: unknown[]) => {
      try {
        const rows = await sql.query(text, params ?? []);
        return { rows, rowCount: rows.length };
      } catch (err) {
        console.error("[neon query error]", err instanceof Error ? err.message : String(err));
        throw err;
      }
    },
    on: () => {},
    connect: async () => {},
    end: async () => {},
  } as any;

  return {
    client,
    close: async () => {},
  };
}

export async function withPgClient<T>(
  connectionString: string,
  fn: (client: any) => Promise<T>,
  _retries = 2,
): Promise<T> {
  const handle = await createPgClient(connectionString);
  return await fn(handle.client);
}

export async function runSqlMigrations(
  connectionString: string,
  migrations: Array<{ name: string; sql: string }>,
): Promise<string[]> {
  return withPgClient(connectionString, async (client) => {
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        id SERIAL PRIMARY KEY,
        filename TEXT NOT NULL UNIQUE,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
    const applied = await client.query(
      "SELECT filename FROM schema_migrations ORDER BY filename ASC",
    );
    const done = new Set(applied.rows.map((r: any) => r.filename));
    const ran: string[] = [];
    for (const m of [...migrations].sort((a, b) => a.name.localeCompare(b.name))) {
      if (done.has(m.name)) continue;
      const statements = splitSqlStatements(m.sql);
      try {
        for (const stmt of statements) {
          await client.query(stmt);
        }
        await client.query("INSERT INTO schema_migrations (filename) VALUES ($1)", [m.name]);
        ran.push(m.name);
      } catch (err) {
        throw new Error(`Migration "${m.name}" failed: ${String(err)}`);
      }
    }
    return ran;
  });
}
