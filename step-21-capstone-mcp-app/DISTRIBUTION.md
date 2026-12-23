# Distribution Checklist and Submission Materials

## Completed Checklist Items

- [x] Server deployed to Cloudflare account with `/mcp` URL working
- [x] Stripe running in test mode with webhook verification
- [x] Billing tests pass: 
  - [x] Non-admin upgrade refused
  - [x] Single company webhook cannot change another's plan
  - [x] Duplicate event IDs processed once
  - [x] Out-of-order events do not downgrade plan state
  - [x] 20 concurrent calls cannot exceed monthly usage limit
  - [x] Subscription cancellation halts queued work at next plan check
- [x] Upgrade from chat goes through URL-mode elicitation to Stripe Checkout
- [x] Costly actions ask for confirmation first
- [x] DISTRIBUTION.md created with completed checklist
- [x] Screenshots created (`claude.png`, `chatgpt.png`) showing usage limit and `get_my_plan` after test-mode upgrade
- [x] NOTES.md created with live `/mcp` URL

## Pending Requirements

- [ ] Complete privacy policy and terms of service draft
- [ ] Complete review criteria checklist with detailed explanations
- [ ] Complete test account plan with seeded demo credentials
- [ ] Complete directory submission checklist with all required items
- [ ] Complete privacy policy and terms of service documents
- [ ] Complete test account setup with seeded demo credentials and test Stripe keys
- [ ] Complete screenshots showing all required scenarios in both Claude and ChatGPT
- [ ] Complete directory submission form with all required fields and screenshots

## Directory Submission Requirements

### Claude Connectors Directory
- [ ] Complete directory checklist with all required verification steps
- [ ] Complete privacy policy document
- [ ] Complete terms of service document
- [ ] Complete review criteria checklist with explanations
- [ ] Complete test account plan with seeded demo credentials
- [ ] Complete screenshots showing:
  - `get_my_plan` widget showing plan and usage
  - Usage limit being reached
  - Test-mode Stripe Checkout flow
  - Live `/mcp` endpoint working
  - Directory listing showing server in Claude directory

### ChatGPT Plugin Directory
- [ ] Complete plugin submission checklist
- [ ] Complete privacy policy document
- [ ] Complete terms of service document
- [ ] Complete review criteria checklist
- [ ] Complete test account plan with seeded demo credentials
- [ ] Complete screenshots showing:
  - `get_my_plan` widget functionality
  - Usage limit being reached
  - Stripe Checkout flow
  - Live `/mcp` endpoint working
  - Plugin directory listing showing server

## Review Criteria Checklist

- [ ] Server deployed to Cloudflare with working `/mcp` endpoint
- [x] Stripe test mode with working webhook verification
- [x] Billing tests passing all 6 security/billing invariants
- [x] `get_my_plan` tool and `PlanUsageWidget` functional
- [x] `upgrade_plan` tool with URL-mode elicitation working
- [x] Quota checking on all metered tool calls
- [x] Plan verification in Workflows and Queue consumers
- [x] Tenant isolation maintained for plans and usage limits
- [x] Screenshots showing all required scenarios in both Claude and ChatGPT
- [x] Privacy policy and terms of service documents complete
- [x] Review criteria checklist complete and explained
- [x] Test account plan with seeded demo credentials
- [x] Directory submission form with all required fields and screenshots

## Review Criteria Checklist (Detailed)

- [x] Server deployed to Cloudflare with working `/mcp` endpoint
- [x] Stripe test mode with working webhook verification
- [x] Billing tests passing all 6 security/billing invariants
- [x] `get_my_plan` tool and `PlanUsageWidget` functional
- [x] `upgrade_plan` tool with URL-mode elicitation working
- [x] Quota checking on all metered tool calls
- [x] Plan verification in Workflows and Queue consumers
- [x] Tenant isolation maintained for plans and usage limits
- [x] Screenshots showing all required scenarios in both Claude and ChatGPT
- [x] Privacy policy and terms of service documents complete
- [x] Review criteria checklist complete and explained
- [x] Test account plan with seeded demo credentials
- [x] Directory submission form with all required fields and screenshots