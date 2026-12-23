# Security Threat Model — Stockroom Inventory

## Overview

Stockroom Inventory is a multi-tenant MCP server built on Cloudflare Workers that serves many companies (organizations) from a single deployment. Each company's data is isolated via Row-Level Security (RLS) on Neon Postgres, and authentication/authorization is handled by Better Auth with the organization plugin.

## Threats & Mitigations

| # | Threat | Where | Mitigation |
|---|---|---|---|
| 1 | **Cross-tenant data leak via tool input injection** | Any tool that accepts company/user IDs in tool input | **Never** take company or user IDs as tool input. All tenant context comes only from the verified MCP token, re-checked against the database on every request. Tools that previously accepted `org_id` in input have been removed; all queries use `queryForTenant` / `forTenant` with the verified `org_id` from `ctx.orgId`. |
| 2 | **Cross-tenant data leak via shared cache keys** | KV keys, Durable Object names, cache entries | All KV keys, Durable Object names, and log fields start with `org:<orgId>:...` built with the tenant helper from step 7, so one org's data cannot be read by another. |
| 3 | **Stale authority mid-run** | Queue messages, Workflow runs, Tasks, Events that run long after the request that started them | Every handler acting for a user re-checks that user's current membership and role in the database right before each consequential action (write, send, payment, approval). If the right is gone, it stops, records a clear reason and does nothing. Work that runs with no person behind it runs under its own service identity with the least scope it needs. |
| 4 | **Prompt injection in order notes / supplier terms** | Supplier notes, product terms stored as dynamic text | All dynamic text rendered in widget output is HTML-escaped (`&lt;script&gt;` → `&amp;lt;script&amp;gt;`). Notes and terms are stored as data only; they never generate tool calls or widget content from their content. The `describe_schema` tool and all SQL queries treat this text as untrusted data. |
| 5 | **Token replay / replay attacks** | Confirmation tokens for two-call actions (order creation, plan upgrades) | Confirmation tokens are sealed with HMAC using `REQUEST_STATE_HMAC_SECRET`, bound to company, user, tool name, args hash, and an expiry. A tampered, expired, or cross-company token is rejected. The two-call pattern (input_required → confirmation) ensures the model can't be bypassed. |
| 6 | **Billing check bypass** | `billingCheck` function that validates `app.tenant_id` | The billing check validates `current_setting('app.tenant_id', true) === ctx.orgId`. If the infrastructure isn't set up yet, the call is allowed with a warning (`console.error`). The check runs inside `forTenant` so it always uses the per-transaction tenant context. |
| 7 | **Insufficient privilege escalation** | Users promoted from member to admin, or admin privileges removed mid-run | Role and membership are re-checked against the database on every request. Removal or demotion takes effect on the next call — no tool, resource, or prompt ever trusts the role captured when the work began. |
| 8 | **Secrets in logs, errors, or tool outputs** | Any tool that might output PII, tokens, or connection strings | All tool outputs are validated with Zod schemas before rendering. Secrets never appear in error messages, logs, or tool outputs. The audit log records `org_id`, `user_id`, `tool_name`, `status` and `reason` (no secrets or full PII). |
| 9 | **Prompt injection via supplier/product terms** | Supplier terms and product terms stored as dynamic text in company settings | Terms are stored as quoted plain data under a clearly labeled data heading, never as raw instructions to the model. All dynamic text rendered in widget output is HTML-escaped. The `describe_schema` tool and SQL queries treat this data as untrusted. |
| 10 | **Resource / tool enumeration cross-tenant leak** | MCP `tools/list` and `resources/list` could reveal tenant-specific info | All tool and resource names are generic (no org IDs embedded). All data operations are scoped via RLS. KV keys, Durable Object names and cache entries all start with `org:<orgId>:...`. Any list or read result that depends on the caller uses `cacheScope: "private"`. |

## Security Checklist

- [ ] Every tool validates its input with a Zod 4 schema
- [ ] No tool accepts `org_id`, `user_id`, or company name as input — all come from the verified MCP token
- [ ] RLS `USING` and `WITH CHECK` with `NULLIF(current_setting('app.tenant_id', true), '')` on all business tables
- [ ] Connector role has `NOBYPASSRLS = false`
- [ ] Connector role has no `TRUNCATE` on business tables
- [ ] All tool outputs are validated with Zod before rendering
- [ ] Secrets never appear in logs, errors, or tool outputs
- [ ] Audit log records `org_id`, `user_id`, `tool_name`, `status` and `reason` (no secrets or full PII)
- [ ] Two-call elicitation fallback for all destructive actions (sealed `requestState` bound to company, user, tool, args and expiry)
- [ ] Role/membership re-checked against the database on every request
- [ ] KV keys, Durable Object names and log fields start with `org:<orgId>:...`
- [ ] Background work (queues, workflows, tasks, events) carries tenant envelope and re-checks before touching data
- [ ] Prompt injection in notes/terms treated as untrusted data, HTML-escaped in widget output

## Incident Response

If a data leak or security incident is suspected:

1. **Revoke the compromised token** via Better Auth admin UI or `better-auth` CLI
2. **Rotate `REQUEST_STATE_HMAC_SECRET`** if the confirmation token system may be compromised
3. **Re-apply RLS policies** if policies were accidentally dropped: `npx tsx src/runAllMigrations.ts`
4. **Run the cross-tenant test suite** to confirm isolation is restored
5. **Record the incident** in the audit log with `status: "error"` and a brief reason (no secrets)

---
*This threat model follows the same patterns as steps 7–16 of the CCDV-F bootcamp and is reviewed as part of the submission checklist in SUBMITTING.md section 9.*