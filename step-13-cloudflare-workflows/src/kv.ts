/**
 * KV helpers for tenant-scoped settings cache.
 * These functions need the KV namespace binding from the Worker's env.
 *
 * @param env - The Worker env with TENANT_KV binding
 * @param key - The KV key (e.g., "org:123:settings")
 * @returns Result from KV operation
 */

export async function kvGet(
  env: any,
  key: string
): Promise<string | null> {
  if (!env?.TENANT_KV) {
    return null;
  }
  return env.TENANT_KV.get(key);
}

export async function kvSet(
  env: any,
  key: string,
  value: string | Record<string, unknown>
): Promise<void> {
  if (!env?.TENANT_KV) {
    return;
  }
  const serialized = typeof value === "string" ? value : JSON.stringify(value);
  await env.TENANT_KV.put(key, serialized);
}

export async function kvDelete(
  env: any,
  key: string
): Promise<void> {
  if (!env?.TENANT_KV) {
    return;
  }
  await env.TENANT_KV.delete(key);
}