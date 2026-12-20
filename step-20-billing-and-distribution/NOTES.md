# Step 20 — Billing and Distribution Notes

## Overview
Implemented and verified Stripe test-mode billing integration for the Stockroom MCP server (`learn-mcp-step-20`) backed by Cloudflare Workers and remote D1 (`learn_mcp_step_07_auth`).

## Changes & Fixes Applied
1. **Cloudflare D1 Billing Schema (`learn_mcp_step_07_auth`)**
   - Initialized `company_plans`, `stripe_checkout_sessions`, and `stripe_processed_events`.
   - Recreated `stripe_checkout_sessions` with the columns expected by `src/createServer.ts`: `session_id`, `org_id`, `target_plan`, `created_by_user_id`, and `created_at`.

2. **Stripe Client & Worker Code (`src/createServer.ts`)**
   - Initialized `new Stripe(stripeKey)` using `env?.STRIPE_SECRET_KEY || process.env.STRIPE_SECRET_KEY` inside the `upgrade_plan` tool handler.
   - Mapped price IDs to Cloudflare Worker secrets (`env?.STRIPE_PRO_PRICE_ID` and `env?.STRIPE_TEAM_PRICE_ID`).
   - Replaced PostgreSQL `NOW()` with SQLite-compatible `CURRENT_TIMESTAMP` and updated D1 query binding to `.bind(...).run()`.

3. **Stripe Sandbox Secrets**
   - Created a restricted/sandbox test-mode secret key (`mcp-step-20`) with full non-sensitive permissions (142 permissions: 35 read, 107 write).
   - Synced `STRIPE_SECRET_KEY` and `STRIPE_PRO_PRICE_ID` in Cloudflare Worker secrets using the matching sandbox product/price (`Pro Plan`, `$29.00/mo`).
   - Redeployed the Worker with `npx wrangler deploy`.

## Verification Results

### Claude
- **`get_my_plan`**: Verified active **Free** plan (`0 / 50` monthly calls used, `50` remaining) and returned an external Stripe test-mode upgrade link.
- **`upgrade_plan` (`pro`)**: Verified live Stripe Checkout test-mode session creation (`cs_test_...`) returning an external payment URL outside the chat with no card details collected in chat.

### ChatGPT
- **`get_my_plan`**: Rendered subscription card showing **Free** plan (`Active`), `0 / 50` monthly API usage (`0` used, `50` remaining), and **Upgrade to Pro** button opening Stripe Checkout outside ChatGPT.
- **`upgrade_plan` (`pro`)**: Rendered **Stockroom Pro — $29/month** card (`Payment pending`, `Awaiting payment`) with **Complete Pro payment** button opening Stripe Checkout outside ChatGPT.

### Usage Limit Note
- Free plan monthly limit is configured to **50 calls**, tracked and exposed via `get_my_plan`.
- Plan upgrades remain pending until confirmed by the Stripe webhook (`checkout.session.completed` / subscription events).

## Screenshots Saved
- `claude-plan-free.png` — Claude `get_my_plan`
- `claude-upgrade.png` — Claude `upgrade_plan`
- `chatgpt-plan.png` — ChatGPT `get_my_plan`
- `chatgpt-upgrade.png` — ChatGPT `upgrade_plan`
# Step 20 — Billing and Distribution Notes

## Overview
Implemented and verified Stripe test-mode billing integration for the Stockroom MCP server (`learn-mcp-step-20`) backed by Cloudflare Workers and remote D1 (`learn_mcp_step_07_auth`).

## Changes & Fixes Applied
1. **Cloudflare D1 Billing Schema (`learn_mcp_step_07_auth`)**
   - Initialized `company_plans`, `stripe_checkout_sessions`, and `stripe_processed_events`.
   - Recreated `stripe_checkout_sessions` with the columns expected by `src/createServer.ts`: `session_id`, `org_id`, `target_plan`, `created_by_user_id`, and `created_at`.

2. **Stripe Client & Worker Code (`src/createServer.ts`)**
   - Initialized `new Stripe(stripeKey)` using `env?.STRIPE_SECRET_KEY || process.env.STRIPE_SECRET_KEY` inside the `upgrade_plan` tool handler.
   - Mapped price IDs to Cloudflare Worker secrets (`env?.STRIPE_PRO_PRICE_ID` and `env?.STRIPE_TEAM_PRICE_ID`).
   - Replaced PostgreSQL `NOW()` with SQLite-compatible `CURRENT_TIMESTAMP` and updated D1 query binding to `.bind(...).run()`.

3. **Stripe Sandbox Secrets**
   - Created a restricted/sandbox test-mode secret key (`mcp-step-20`) with full non-sensitive permissions (142 permissions: 35 read, 107 write).
   - Synced `STRIPE_SECRET_KEY` and `STRIPE_PRO_PRICE_ID` in Cloudflare Worker secrets using the matching sandbox product/price (`Pro Plan`, `$29.00/mo`).
   - Redeployed the Worker with `npx wrangler deploy`.

## Verification Results

### Claude
- **`get_my_plan`**: Verified active **Free** plan (`0 / 50` monthly calls used, `50` remaining) and returned an external Stripe test-mode upgrade link.
- **`upgrade_plan` (`pro`)**: Verified live Stripe Checkout test-mode session creation (`cs_test_...`) returning an external payment URL outside the chat with no card details collected in chat.

### ChatGPT
- **`get_my_plan`**: Rendered subscription card showing **Free** plan (`Active`), `0 / 50` monthly API usage (`0` used, `50` remaining), and **Upgrade to Pro** button opening Stripe Checkout outside ChatGPT.
- **`upgrade_plan` (`pro`)**: Rendered **Stockroom Pro — $29/month** card (`Payment pending`, `Awaiting payment`) with **Complete Pro payment** button opening Stripe Checkout outside ChatGPT.

### Usage Limit Note
- Free plan monthly limit is configured to **50 calls**, tracked and exposed via `get_my_plan`.
- Plan upgrades remain pending until confirmed by the Stripe webhook (`checkout.session.completed` / subscription events).

## Screenshots Saved
- `claude-plan-free.png` — Claude `get_my_plan`
- `claude-upgrade.png` — Claude `upgrade_plan`
- `chatgpt-plan.png` — ChatGPT `get_my_plan`
- `chatgpt-upgrade.png` — ChatGPT `upgrade_plan`
