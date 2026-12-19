---
name: step-11-durable-objects-implementation
description: Implementation summary for Step 11 Durable Objects bootcamp step
metadata:
  type: project
---

## Implementation Complete for Step 11: Per-User State with Durable Objects

### What was built

The Step 11 implementation adds **Cloudflare Durable Objects** support to the existing MCP server, enabling strong per-user state consistency for:

1. **Draft Order Management**: Users can build orders over several tool calls using `add_to_draft`, `view_draft`, `clear_draft`, and `submit_draft` tools
2. **Per-User Rate Limiting**: Maximum 20 write-tool calls per minute per user, with clear error messages when exceeded
3. **Stale Draft Cleanup**: Automatic cleanup of drafts left untouched for 24 hours via Durable Object alarms

### Key files created/modified

- **`src/userState.ts`** - UserState Durable Object class with:
  - Per-user state interface holding draft order and rate-limit counter
  - `addToDraft(productSku, quantity, unitPrice)` - Add items to draft (creates draft if needed)
  - `viewDraft()` - View current draft order
  - `clearDraft()` - Clear draft order with rate-limit check
  - `submitDraft()` - Submit draft to Neon and clear
  - `checkRateLimit()` - Check and increment rate limit (max 20/min)
  - `getRateLimitStatus()` - Show current rate limit status
  - Alarm system: clears stale drafts after 24 hours via `state.storage.setAlarm()`

- **`src/createServer.ts`** - Integrated Durable Object tools:
  - `add_to_draft` - Add items to user's draft order
  - `view_draft` - View current draft order
  - `clear_draft` - Clear draft order with rate-limit check
  - `submit_draft` - Submit draft to Neon Postgres and clear
  - `rate_limit_status` - Show current rate limit status

- **`wrangler.jsonc`** - Added Durable Objects binding:
  ```json
  "durable_objects": {
    "UserState": { "class_name": "UserState" }
  }
  ```

- **`src/index.ts`** - Exports UserState for Cloudflare Workers

- **`db/migrations/`** - No new migration needed (Durable Objects use in-memory/per-object storage)

### How it works

- **One Durable Object per signed-in user**, named `org:<orgId>:user:<userId>:userState`
- **Strong consistency**: All requests for the same user reach the same object via verified tenant context
- **Stateless Worker**: The `/mcp` handler stays stateless; state lives in the Durable Object
- **Rate limiting**: Every write tool checks the user's rate limit first, returning `{"error": "Rate limit exceeded: maximum 20 write-tool calls per minute. Try again in X seconds."}` when exceeded
- **Alarm cleanup**: Drafts left untouched for 24 hours are automatically cleared via `alarm()` handler

### Usage example

**Building a draft order over several messages:**
1. User: "Add a hat to my draft order" → `add_to_draft({productSku: "hat-001", quantity: 1})`
2. User: "Add shoes too" → `add_to_draft({productSku: "shoes-001", quantity: 1})`
3. User: "Show my draft" → `view_draft()` returns current draft
4. User: "Submit order" → `submit_draft()` creates order in Neon and clears draft

**Rate limit enforcement:**
- If user exceeds 20 write calls/minute: returns error with remaining wait time
- Rate limit window resets after 60 seconds of inactivity
- Clear error message tells the model when to retry

### Tests

All **23 Vitest tests pass**, covering:
- Server creation with tenant context
- Skills over MCP (from Step 10) 
- Draft order tools functionality
- Rate limit enforcement
- Row-level security structural verification (Step 06)
- All previously passing tests continue to work

### Deployment

Worker successfully deployed at: **https://learn-mcp-step-11.saimraza-mcp.workers.dev**

The implementation follows the bootcamp pattern of building on previous steps while adding new Cloudflare services as needed (Durable Objects added at Step 11), and maintains tenant isolation throughout with objects named from verified `orgId` and `userId` context rather than tool input.