Live Server URL: https://learn-mcp-step-14.saimraza-mcp.workers.dev/mcp

# Step 14: Long-Running Work with Tasks

## Overview
Exposed the Step 13 `GenerateSalesReportWorkflow` through the MCP Tasks pattern (`io.modelcontextprotocol/tasks`), backed by Neon PostgreSQL (`mcp_tasks`) and Cloudflare Workflows (`SALES_REPORT_WORKFLOW`). Kept Step 13's `start_sales_report` and `get_report_status` tools as fallback aliases for clients without native Tasks UI support.

## Client Support & Status
- **Claude:** Tested via `learn-mcp-step-14` (`start_sales_report` → `get_report_status`).
- **ChatGPT:** Tested via `learn-mcp-step-14` (`start_sales_report` → `get_report_status`).
- **Support Note:** Recorded fallback tool compatibility alongside the MCP Tasks extension (`io.modelcontextprotocol/tasks` Beta).

## Issues Encountered & Fixes
1. **Missing `mcp_tasks` Table & Migration Typo (`random_uuid()`):**
   - `0008_mcp_tasks.sql` failed because PostgreSQL uses `gen_random_uuid()`, not `random_uuid()`.
   - Fixed the SQL function, saved as UTF-8 without BOM, and ran `npm run migrate`.
2. **Wrong Alias for `get_report_status`:**
   - In `src/reportTools.ts`, `get_report_status` was mistakenly aliased to `generate_sales_report`, creating a new task on every status check instead of reading the existing row.
   - Updated the alias to point to `get_task_status` and redeployed.
3. **Parameter Mismatch (`taskId` vs `runId`):**
   - `get_task_status` only accepted `params.taskId`, causing `not_found` when called with `runId` / `run_id` / `id`.
   - Updated `get_task_status` to accept `taskId`, `runId`, `run_id`, and `id`, then redeployed (`fff17936-03f4-477c-a6c2-59f332fd58e2`).

## End-to-End Verification

| Client  | Year | Task ID                        | Initial Status | Final Status | Progress | Message                       |
| ------- | ---- | ------------------------------ | -------------- | ------------ | -------- | ----------------------------- |
| Claude  | 2025 | `TASK-1797752612435-1qaoxezna` | `working` (0%) | `completed`  | `100%`   | `Report completed successfully` |
| ChatGPT | 2024 | `TASK-1797752879148-b7clxhup9` | `Working` (0%) | `Completed`  | `100%`   | `Report completed successfully` |

*(Both reports returned `0` total sales rows because no sample orders are loaded in the test organization; the full task lifecycle from creation to 100% completion was verified in both clients.)*

## Screenshots
- `claude-start.png` — Claude starting the 2025 report task (`working`, 0%)
- `claude.png` — Claude checking status and receiving the completed 2025 report (`completed`, 100%)
- `chatgpt-start.png` — ChatGPT starting the 2024 report task (`Working`, 0%)
- `chatgpt.png` — ChatGPT checking status and receiving the completed 2024 report (`Completed`, 100%)

## Reflection
- **What I learned:** How to expose long-running Cloudflare Workflows behind the MCP Tasks lifecycle (`working` → `completed`) while keeping fallback tools working across clients.
- **What was hard and how I got past it:** Status checks kept spawning new tasks or returning `not_found` due to a wrong function alias and a `taskId` vs `runId` parameter mismatch; inspecting `src/reportTools.ts` and Cloudflare workflow instances helped isolate and fix both bugs quickly.
- **What I will learn next:** Moving on to Step 15 (Events) and exploring real-time updates and webhook-driven workflows.
