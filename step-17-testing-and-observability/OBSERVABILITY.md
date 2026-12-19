# Observability in MCP Server (Step 17)

This step focuses on implementing structured observability for the MCP server to help with debugging, monitoring, and understanding server behavior.

## 1. Structured Logging

### Log Format
All tool executions log as structured JSON with the following schema:

```json
{
  "level": "info",
  "event": "mcp.tool.call",
  "traceId": "unique-trace-id",
  "orgId": "org-acme",
  "userId": "user-alice",
  "toolName": "list_orders",
  "durationMs": 123,
  "status": "success",
  "errorType": "null",
  "errorMessage": null,
  "metadata": {
    "tier": "shared",
    "role": "member",
    "requestId": "req-123",
    "version": "1.0"
  },
  "timestamp": "2026-12-15T12:34:56.789Z"
}
```

### Privacy & Redaction
- **Secrets never logged**: HMAC secrets, API keys, tokens, passwords are always redacted
- **PII never logged**: Full names, emails, phone numbers, credit card numbers are redacted
- **Full PII never logged**: Only minimal context (org/user IDs) is included
- **Full error messages are sanitized**: Stack traces are not logged; only top-level error messages

### Log Levels
- `info`: Standard tool execution (success/failure)
- `debug`: Detailed execution traces during development
- `warn`: Non-critical issues (rate limits, retries)
- `error`: Critical failures requiring attention

## 2. Custom Spans & Tracing

### Span Context
Custom spans allow tracing a request across multiple services:

```typescript
// Example: Tracing a tool call with custom span
const { traceId } = createTraceContext();
withSpan(traceId, "db.query.get_sales_summary", async () => {
  await getSalesSummary(env, ctx, input);
});
```

### Span Types
- **mcp.tool.call**: Tool execution (orders, sales, create, etc.)
- **db.query**: Database queries (orders, customers, products)
- **queue.publish**: Queue message publishing
- **queue.consume**: Queue message consumption
- **workflow.step**: Workflow step execution
- **do.call**: Durable Object method call

### Span Information
Each span includes:
- `traceId`: Unique request ID spanning across all services
- `spanName`: Human-readable operation name
- `startTime`: Timestamp when span started
- `durationMs`: Execution duration in milliseconds
- `status`: "started", "completed", "error"

## 3. Integration Points

### MCP Tool Execution
All MCP tool handlers should be wrapped with `withToolObservability`:

```typescript
return withToolObservability(env, ctx, "list_orders", async () => {
  const result = await listOrders(env, ctx, input);
  return {
    content: [/* ... */]
  };
});
```

### Database Queries
Use `withDbSpan` for database queries:

```typescript
await withDbSpan(traceId, "get_sales_summary", async () => {
  const res = await client.query(sql, params);
  return res.rows;
});
```

### Queue Operations
Use `withQueueSpan` for queue operations:

```typescript
await withQueueSpan(traceId, "publish", "domain-events-step-17", async () => {
  await env.DOMAIN_EVENTS_QUEUE.send({ /* ... */ });
});
```

### Workflow Steps
Use `withWorkflowSpan` for workflow steps:

```typescript
await withWorkflowSpan(traceId, "init-report-record", "SALES_REPORT_WORKFLOW", async () => {
  await step.do("init-report-record", async () => { /* ... */ });
});
```

### Durable Object Calls
Use `withDoSpan` for Durable Object method calls:

```typescript
await withDoSpan(traceId, "addToDraft", "UserState", async () => {
  await userState.addToDraft(...);
});
```

## 4. Metrics & Monitoring

### Metrics to Collect
- Request latency (per tool type)
- Error rates (success/failure rates)
- Queue depth and processing rates
- DB query latency
- Workflow execution times
- Durable Object state changes

### Metrics Collection
All metrics should be sent to Cloudflare Metrics or an OpenTelemetry collector:

```typescript
recordMetric({
  name: "tool_latency_ms",
  value: 123,
  tags: { orgId: ctx.orgId, tool: "list_orders" },
  timestamp: Date.now()
});
```

## 5. Observability in Action

### Example: Tracing a Full Order Flow
1. **User request** → MCP initialize (span: "mcp.initialize")
2. **Token validation** → logToolExecution (event: "mcp.token.validate")
3. **list_orders tool** → withToolObservability (event: "mcp.tool.call", span: "db.query.orders")
4. **DB query** → withDbSpan (event: "db.query.orders")
5. **Response sent** → logToolExecution (event: "mcp.tool.response", status: "success")

This creates a complete trace from user request to response, with all intermediate steps visible.

## 5. Troubleshooting Guide

### When latency spikes occur:
1. Check Cloudflare Logs for `mcp.tool.error` entries
2. Look for `db.query` spans with high `durationMs`
3. Check queue consumer logs for backlog
4. Verify trace IDs in traces section

### When auth fails:
1. Check `mcp.tool.error` logs with `errorType: "token_invalid"`
2. Verify `withToolObservability` is wrapping all auth-related calls
3. Check HMAC secret rotation status

### For cross-tenant issues:
1. Verify `forTenant` wrapper is used in all data access
2. Check `tenantKey` and `tenantObjectName` usage
3. Verify RLS policies are active in database

## 5. Implementation Checklist

- [ ] All MCP tool handlers wrapped with `withToolObservability`
- [ ] Database queries use `withDbSpan`
- [ ] Queue operations use `withQueueSpan`
- [ ] Workflow steps use `withWorkflowSpan`
- [ ] Durable Object calls use `withDoSpan`
- [ ] All logs are structured JSON with redaction
- [ ] Custom spans trace across service boundaries
- [ ] Metrics are collected and reported
- [ ] OBSERVABILITY.md explains where to look when issues occur
- [ ] Test coverage includes observability verification

## 6. Where to Look When Something Breaks

### Cloudflare Dashboard
- **Logs**: For structured log entries and error traces
- **Traces**: For distributed tracing of requests across services
- **Metrics**: For performance metrics and alerting
- **Workers**: For Worker-level metrics and logs

### Local Development
- Use `npx vitest run` to see logs during tests
- Check `node_modules/.vite` for detailed logs
- Enable debug logging in `observability.ts` by changing logLevel

### Common Issues
- **Missing traceId**: Ensure all entry points have trace context
- **Redaction errors**: Verify sanitizeForLogging is working
- **Span loss**: Verify traceId is passed through all async boundaries
- **Performance degradation**: Check withDbSpan and withToolObservability usage

## 6. References

- [Cloudflare Workers Observability Docs](https://developers.cloudflare.com/workers/observability/)
- [OpenTelemetry Concepts](https://opentelemetry.io/docs/concepts/)
- [Vitest Logging Guide](https://vitest.dev/guide/logging.html)
- [OpenTelemetry Logging](https://opentelemetry.io/docs/instrumentation/logging/)
- [Cloudflare Tracing Docs](https://developers.cloudflare.com/workers/observability/traces/)