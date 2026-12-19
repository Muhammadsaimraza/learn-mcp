# Step 18: Deploying and Testing on claude.ai, Claude Desktop and ChatGPT

Live `/mcp` URL: https://learn-mcp-step-18.saimraza-mcp.workers.dev/mcp (after deployment)

## Deployment

- Dev: `npm run deploy:dev` → `https://learn-mcp-step-18-dev.saimraza-mcp.workers.dev/mcp`
- Staging: `npm run deploy:staging` → `https://learn-mcp-step-18-staging.saimraza-mcp.workers.dev/mcp`
- Production: `npm run deploy:production` → `https://learn-mcp-step-18-prod.saimraza-mcp.workers.dev/mcp`

## Tests

Run `npm test -- --run` to verify all tests pass.

## Evals

Run `npm run evals:staging` to run the eval gate against the staging server (requires ANTHROPIC_API_KEY).

## Notes

- Multi-environment wrangler config: dev, staging, production
- Observability enabled: Workers Logs + Traces
- Cross-tenant isolation test suite included
- This step builds on step-17's testing-and-observability codebase