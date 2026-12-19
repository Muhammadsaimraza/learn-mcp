# SECURITY.md

## 1. System Architecture & Trust Boundaries

- **Client**: Web browsers (Claude Desktop, ChatGPT) making requests to `/mcp` endpoint
- **MCP Server**: Cloudflare Worker running the step-16 code
- **Data Stores**: 
  - Neon (business data with row-level security)
  - Workers KV (tenant-scoped caches and notes)
  - D1 (auth data only)
- **Background Services**: 
  - Queues (domain-events-step-16)
  - Workflows (SALES_REPORT_WORKFLOW_STEP_16)
  - Durable Objects (USER_STATE)

Trust boundaries:
- Client → MCP Server (HTTPS)
- MCP Server → Neon (encrypted connection)
- MCP Server → Workers KV (encrypted)
- MCP Server → D1 (encrypted)
- Internal services (queues, workflows) use least-privilege service identities

## 2. Assets, Attackers, and Entry Points

### Assets:
- MCP Server Worker (learn-mcp-step-16)
- Database schemas (Neon, D1)
- KV keys (org:<orgId>:...)
- JWT tokens
- HMAC secrets (REQUEST_STATE_HMAC_SECRET)
- Audit log entries

### Attackers:
- External: Malicious users with stolen tokens
- Insider: Malicious employees with access to source code
- Automated: Bots scanning for vulnerabilities
- Cross-tenant attackers: Guessing IDs, injecting company names

### Entry Points:
- `/mcp` endpoint (all requests)
- Token validation endpoints
- Queue message handlers
- Workflow execution points
- Event handlers
- Background job runners

## 3. Ranked Top Risks (including cross-tenant attacks)

| # | Risk | Test proving control |
|---|------|---------------------|
| 1 | Token Validation Failures - wrong audience/issuer/expired tokens accepted | `Token Validation rejects token with wrong audience (401)`, `rejects token with wrong issuer (401)`, `rejects expired token (401)` |
| 2 | Cross-tenant Data Leakage - guessed order/note ID | `Cross-Tenant Isolation blocks guessed order ID from another org (RLS)` |
| 3 | Cross-tenant Data Leakage - injected company name | `Cross-Tenant Isolation blocks injected company name in tool input` |
| 4 | Cross-tenant Data Leakage - shared cache key | `Cross-Tenant Isolation blocks shared cache key cross-tenant leak` |
| 5 | Insufficient Token Scoping | `Scope Enforcement refuses access when token lacks mcp:read or mcp:write scope (403)` |
| 6 | Prompt Injection in order notes | `Prompt Injection Defense treats order note text as untrusted data`, `escapes dynamic text rendered in widget output` |
| 7 | Stale Authority in Background Jobs | `Stale Authority Mid-Run blocks workflow when user removed/demoted before execution` |
| 8 | Destructive Action Tampering | `Destructive Action Confirmation` tests: missing confirmation, tampered, expired, mismatched-args, cross-company, cross-user |
| 9 | Secret Leakage | `Secrets & Audit Logging: secrets never appear in logs/errors/outputs, connection strings never appear` |
| 10 | Denial of Service via oversized inputs | `Input Validation rejects oversized inputs`, `limits items array to max 100` |

### Test names (from src/tests/security.test.ts):

- **Token Validation suite**: wrong audience → 401, wrong issuer → 401, expired → 401, missing bearer → 401
- **Scope Enforcement suite**: insufficient scope → 403, sufficient scope → allowed
- **Cross-Tenant Isolation suite**: guessed ID blocked, injected company name blocked, shared cache key blocked
- **Destructive Action Confirmation suite**: missing confirmation → elicitation, valid confirmation succeeds, tampered/refused, expired/refused, mismatched-args/refused, cross-company/refused, cross-user/refused
- **Stale Authority Mid-Run suite**: user removed → blocked, user demoted → blocked, scheduled job → service identity
- **Prompt Injection Defense suite**: untrusted data not executed, HTML-escape applied, zero writes
- **Input Validation suite**: oversized inputs rejected, malformed customer code rejected, invalid date rejected, negative quantity rejected, items array limited
- **Secrets & Audit Logging suite**: secrets redacted, connection strings not in errors, audit log records cleanly, no PII in audit log, HMAC secret configured

## 4. Secret Inventory & Rotation Runbook

### Secrets:
- `REQUEST_STATE_HMAC_SECRET`: HMAC key for sealing requestState (Web Crypto)
- Database connection strings (Neon, D1)
- JWT signing keys
- Stripe test credentials

### Rotation Runbook:
1. Generate new secret using `wrangler secret put REQUEST_STATE_HMAC_SECRET`
2. Update code to use new secret
3. Deploy new version
4. Wait for propagation
5. Deprecate old secret
6. Rotate database credentials if compromised