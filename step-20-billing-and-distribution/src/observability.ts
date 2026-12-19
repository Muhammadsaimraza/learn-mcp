/**
 * Observability utilities for structured logging, custom spans, and tracing.
 *
 * Provides:
 * - logToolExecution: Structured JSON logger for MCP tool calls
 * - withSpan: Custom span/timing helper for Neon DB, Queue, Workflow, and DO calls
 * - withToolObservability: Wrapper combining logging and spans for tool execution
 */

import type { TenantContext } from "./tenant.js";

export interface LogEntry {
  level: "info" | "warn" | "error" | "debug";
  event: "mcp.tool.call" | "mcp.tool.error" | "db.query" | "queue.publish" | "queue.consume" | "workflow.step" | "do.call";
  traceId: string;
  orgId: string;
  userId: string;
  toolName?: string;
  spanName?: string;
  durationMs: number;
  status: "success" | "failure" | "error" | "started" | "completed";
  errorType?: string;
  errorMessage?: string;
  metadata?: Record<string, unknown>;
  timestamp: string;
}

export interface SpanContext {
  traceId: string;
  spanName: string;
  startTime: number;
  parentSpanId?: string;
}

const LOG_LEVELS = ["debug", "info", "warn", "error"] as const;
let logLevel: "debug" | "info" | "warn" | "error" = "info";

export function setLogLevel(level: "debug" | "info" | "warn" | "error"): void {
  logLevel = level;
}

function shouldLog(level: "debug" | "info" | "warn" | "error"): boolean {
  return LOG_LEVELS.indexOf(level) >= LOG_LEVELS.indexOf(logLevel);
}

function generateTraceId(): string {
  return crypto.randomUUID();
}

function sanitizeForLogging(obj: unknown): unknown {
  if (obj === null || obj === undefined) return obj;
  if (typeof obj !== "object") return obj;

  const sanitized: Record<string, unknown> = {};
  const sensitiveKeys = new Set([
    "password",
    "secret",
    "token",
    "apikey",
    "api_key",
    "authorization",
    "auth",
    "hmac",
    "signature",
    "credential",
    "private",
    "ssn",
    "social_security",
    "credit_card",
    "card_number",
    "cvv",
  ]);

  for (const [key, value] of Object.entries(obj as Record<string, unknown>)) {
    const lowerKey = key.toLowerCase();
    if (sensitiveKeys.has(lowerKey) || Array.from(sensitiveKeys).some((sk) => lowerKey.includes(sk))) {
      sanitized[key] = "[REDACTED]";
    } else if (typeof value === "object" && value !== null) {
      sanitized[key] = sanitizeForLogging(value);
    } else {
      sanitized[key] = value;
    }
  }
  return sanitized;
}

export function logToolExecution(entry: Omit<LogEntry, "timestamp">): void {
  const fullEntry: LogEntry = {
    ...entry,
    timestamp: new Date().toISOString(),
  };

  // Only log if level is enabled
  if (!shouldLog(fullEntry.level)) return;

  // Sanitize metadata
  if (fullEntry.metadata) {
    fullEntry.metadata = sanitizeForLogging(fullEntry.metadata);
  }

  // Structured JSON output
  console.log(JSON.stringify(fullEntry));
}

export function createTraceContext(): { traceId: string; startTime: number } {
  return { traceId: generateTraceId(), startTime: Date.now() };
}

export async function withSpan<T>(
  traceId: string,
  spanName: string,
  fn: () => Promise<T>,
): Promise<T> {
  const startTime = Date.now();
  logToolExecution({
    level: "debug",
    event: "mcp.tool.call",
    traceId,
    orgId: "",
    userId: "",
    spanName,
    durationMs: 0,
    status: "started",
  });

  try {
    const result = await fn();
    const durationMs = Date.now() - startTime;
    logToolExecution({
      level: "debug",
      event: "mcp.tool.call",
      traceId,
      orgId: "",
      userId: "",
      spanName,
      durationMs,
      status: "completed",
    });
    return result;
  } catch (err) {
    const durationMs = Date.now() - startTime;
    const error = err as Error;
    logToolExecution({
      level: "error",
      event: "mcp.tool.error",
      traceId,
      orgId: "",
      userId: "",
      spanName,
      durationMs,
      status: "error",
      errorType: error.name,
      errorMessage: error.message,
    });
    throw err;
  }
}

export function withDbSpan<T>(
  traceId: string,
  queryName: string,
  fn: () => Promise<T>,
): Promise<T> {
  return withSpan(traceId, `db.query.${queryName}`, fn);
}

export function withQueueSpan<T>(
  traceId: string,
  operation: "publish" | "consume",
  queueName: string,
  fn: () => Promise<T>,
): Promise<T> {
  return withSpan(traceId, `queue.${operation}.${queueName}`, fn);
}

export function withWorkflowSpan<T>(
  traceId: string,
  stepName: string,
  workflowName: string,
  fn: () => Promise<T>,
): Promise<T> {
  return withSpan(traceId, `workflow.${workflowName}.${stepName}`, fn);
}

export function withDoSpan<T>(
  traceId: string,
  methodName: string,
  objectName: string,
  fn: () => Promise<T>,
): Promise<T> {
  return withSpan(traceId, `do.${objectName}.${methodName}`, fn);
}

export async function withToolObservability<T>(
  env: any,
  ctx: TenantContext,
  toolName: string,
  fn: () => Promise<T>,
): Promise<T> {
  const traceContext = createTraceContext();
  const { traceId, startTime } = traceContext;

  logToolExecution({
    level: "info",
    event: "mcp.tool.call",
    traceId,
    orgId: ctx.orgId,
    userId: ctx.userId,
    toolName,
    durationMs: 0,
    status: "started",
    metadata: {
      tier: ctx.tier,
      role: ctx.role,
      requestId: ctx.requestId,
    },
  });

  try {
    const result = await fn();
    const durationMs = Date.now() - startTime;
    logToolExecution({
      level: "info",
      event: "mcp.tool.call",
      traceId,
      orgId: ctx.orgId,
      userId: ctx.userId,
      toolName,
      durationMs,
      status: "success",
      metadata: {
        tier: ctx.tier,
        role: ctx.role,
        requestId: ctx.requestId,
      },
    });
    return result;
  } catch (err) {
    const durationMs = Date.now() - startTime;
    const error = err as Error;
    logToolExecution({
      level: "error",
      event: "mcp.tool.error",
      traceId,
      orgId: ctx.orgId,
      userId: ctx.userId,
      toolName,
      durationMs,
      status: "failure",
      errorType: error.name,
      errorMessage: error.message.slice(0, 500),
      metadata: {
        tier: ctx.tier,
        role: ctx.role,
        requestId: ctx.requestId,
      },
    });
    throw err;
  }
}

// Helper to create child spans
export function createChildSpan(parentTraceId: string, spanName: string): { traceId: string; startTime: number } {
  return { traceId: parentTraceId, startTime: Date.now() };
}

// Metrics helpers (can be sent to Cloudflare Metrics)
export interface MetricPoint {
  name: string;
  value: number;
  tags?: Record<string, string>;
  timestamp?: number;
}

export function recordMetric(point: MetricPoint): void {
  // In production, send to Cloudflare Metrics or OpenTelemetry collector
  // For now, log as structured event
  logToolExecution({
    level: "info",
    event: "mcp.tool.call",
    traceId: "metric",
    orgId: point.tags?.orgId || "unknown",
    userId: point.tags?.userId || "unknown",
    toolName: point.name,
    durationMs: point.value,
    status: "success",
    metadata: point.tags,
  });
}

