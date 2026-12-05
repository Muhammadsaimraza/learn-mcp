import { describe, expect, it } from "vitest";
import { buildUserNoteKey, buildUserNotePrefix, createServer } from "./createServer";
import { getProtectedResourceMetadata } from "./auth";

describe("Step 04 Auth & Per-User Isolation", () => {
  it("builds tenant and user-scoped KV prefixes", () => {
    expect(buildUserNotePrefix("org_1", "usr_1")).toBe("org:org_1:user:usr_1:note:");
    expect(buildUserNoteKey("org_1", "usr_1", "n_42")).toBe("org:org_1:user:usr_1:note:n_42");
    expect(buildUserNoteKey("org_1", "usr_1", "n_42")).not.toBe(buildUserNoteKey("org_1", "usr_2", "n_42"));
  });

  it("exposes protected resource metadata for /mcp", () => {
    const meta = getProtectedResourceMetadata("https://learn-mcp-step-04.example.workers.dev");
    expect(meta.resource).toBe("https://learn-mcp-step-04.example.workers.dev/mcp");
    expect(meta.authorization_servers).toContain("https://learn-mcp-step-04.example.workers.dev");
  });

  it("creates fresh server instance with user and role context", () => {
    const fakeEnv = {} as Env;
    const s1 = createServer(fakeEnv, {
      userId: "usr_a",
      email: "a@example.com",
      name: "User A",
      orgId: "org_a",
      role: "member",
    });
    const s2 = createServer(fakeEnv, {
      userId: "usr_b",
      email: "b@example.com",
      name: "User B",
      orgId: "org_a",
      role: "admin",
    });
    expect(s1).not.toBe(s2);
  });
});
