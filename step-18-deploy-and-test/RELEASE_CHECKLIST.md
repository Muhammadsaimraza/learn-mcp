# Release & Rollback Checklist (step-18-deploy-and-test)

## 1. Pre-Release Gate
- [x] Unit, security, and cross-tenant isolation tests pass (82/82 passing).
- [x] Dedicated queues (domain-events-step-18, domain-events-step-18-dlq) and secrets configured per environment.
- [x] No secrets committed (.dev.vars gitignored).

## 2. Gradual Rollout & Release Commands
1. Deploy Staging: npm run deploy:staging
2. Upload Version: npx wrangler versions upload
3. Promote Production: npm run deploy / npm run deploy:production

## 3. Post-Release Observability Watch
- Filter event == "mcp.tool.call" in Cloudflare Workers Logs.
- Verify p95 CPU time < 50ms and 0 Worker exceptions.

## 4. One-Step Rollback Runbook
npx wrangler versions list
npx wrangler rollback --yes
