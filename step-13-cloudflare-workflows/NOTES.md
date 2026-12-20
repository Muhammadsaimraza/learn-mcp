# Step 13: Cloudflare Workflows — Durable Sales Report Generation

## Overview
Implemented and verified a durable, multi-step Cloudflare Workflow (`GenerateSalesReportWorkflow`) integrated with an MCP server (`learn-mcp-step-13`). The workflow supports asynchronous report generation, a durable pause for manager approval (`step.waitForEvent`), authority re-verification, and final publishing backed by Neon PostgreSQL.

- **Worker URL:** `https://learn-mcp-step-13.saimraza-mcp.workers.dev`
- **Workflow Binding:** `SALES_REPORT_WORKFLOW`
- **Workflow Name:** `SALES_REPORT_WORKFLOW_STEP_13`
- **Database:** Neon PostgreSQL (`reports`, `organization_members`)

## Issues Encountered & Fixes

1. **Migration Typo (`random_uuid() does not exist`)**
   - **Cause:** `0007_sales_reports.sql` used `random_uuid()` instead of PostgreSQL's built-in `gen_random_uuid()`.
   - **Fix:** Replaced `random_uuid()` with `gen_random_uuid()`, saved file as UTF-8 **without BOM** (to prevent `syntax error at or near "﻿"`), and ran `npm run migrate`.

2. **Workflow Name Collision**
   - **Cause:** `wrangler.jsonc` used `"name": "SALES_REPORT_WORKFLOW"`, which was already registered to `learn-mcp-step-14`. New runs remained stuck in `running` with `current_step: null`.
   - **Fix:** Renamed the workflow in `wrangler.jsonc` to `"SALES_REPORT_WORKFLOW_STEP_13"` (keeping binding `SALES_REPORT_WORKFLOW`) and redeployed with `npx wrangler deploy`.

3. **Missing `organization_members` Table**
   - **Cause:** `approve_report` and the publish step checked `organization_members` for `admin` / `member` authority, throwing `relation "organization_members" does not exist`.
   - **Fix:** Created `0008_organization_members.sql` defining `organization_members (org_id, user_id, role)` and seeded existing `(org_id, user_id)` pairs from `reports` with role `'admin'`, then ran `npm run migrate`.

4. **Incorrect Cloudflare Workflows API Method (`.getInstance()`)**
   - **Cause:** `approve_report` called `env.SALES_REPORT_WORKFLOW.getInstance(...)`, causing `is not a function`.
   - **Fix:** Replaced `.getInstance(` with `.get(` across `src/` and redeployed with `npx wrangler deploy`.

## End-to-End Verification

Both **Claude** and **ChatGPT** successfully completed the full workflow lifecycle:
`running` → `waiting_approval` (`compute-and-save-summary`) → `published` (`verify-authority-and-publish`).

| Client  | Year | Run ID                         | Final Status | Approved By          | Error |
| ------- | ---- | ------------------------------ | ------------ | -------------------- | ----- |
| Claude  | 2025 | `REPORT-1797749166603-j3bse23je` | `published`  | `usr_d2aa6221431c4189` | none  |
| ChatGPT | 2024 | `REPORT-1797750318261-t00sfhy61` | `published`  | `usr_d2aa6221431c4189` | none  |

*(Note: Both reports returned `0` total sales rows because the test organization had no sales orders recorded for 2024 or 2025; the workflow execution, durable pause, RBAC approval check, and publishing flow were fully verified.)*
