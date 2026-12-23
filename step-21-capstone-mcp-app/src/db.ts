import { Client } from "pg";

function isTransientDbError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes("timeout expired") ||
    msg.includes("Connection terminated") ||
    msg.includes("ECONNRESET") ||
    msg.includes("ETIMEDOUT") ||
    msg.includes("terminating connection due to administrator command")
  );
}

export async function createPgClient(connectionString: string) {
  if (!connectionString?.trim()) {
    throw new Error("Missing DATABASE_URL connection string for Neon Postgres.");
  }
  const client = new Client({
    connectionString: connectionString.trim(),
    connectionTimeoutMillis: 30000,
    query_timeout: 25000,
    ssl:
      connectionString.includes("localhost") || connectionString.includes("127.0.0.1")
        ? false
        : { rejectUnauthorized: true },
  });
  client.on("error", (err: Error) => {
    if (err.message?.includes("socket has been closed")) return;
    console.error("[pg client error]", { message: err.message });
  });
  await client.connect();
  return {
    client,
    close: async () => {
      try {
        await client.end();
      } catch (err) {
        console.error("[pg close error]", { message: String(err) });
      }
    },
  };
}

export async function withPgClient<T>(
  connectionString: string,
  fn: (client: Client) => Promise<T>,
  retries = 2,
): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const handle = await createPgClient(connectionString);
    try {
      return await fn(handle.client);
    } catch (err) {
      lastErr = err;
      if (!isTransientDbError(err) || attempt === retries) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
    } finally {
      await handle.close();
    }
  }
  throw lastErr;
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

    const applied = await client.query<{ filename: string }>(
      "SELECT filename FROM schema_migrations ORDER BY filename ASC",
    );
    const done = new Set(applied.rows.map((r) => r.filename));
    const ran: string[] = [];

    for (const m of [...migrations].sort((a, b) => a.name.localeCompare(b.name))) {
      if (done.has(m.name)) continue;
      await client.query("BEGIN");
      try {
        await client.query(m.sql);
        await client.query("INSERT INTO schema_migrations (filename) VALUES ($1)", [m.name]);
        await client.query("COMMIT");
        ran.push(m.name);
      } catch (err) {
        await client.query("ROLLBACK");
        throw new Error(`Migration "${m.name}" failed: ${String(err)}`);
      }
    }
    return ran;
  });
}