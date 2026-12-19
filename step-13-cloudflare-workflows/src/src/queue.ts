export type MessageBatch = {
  messages: { body: string }[];
  envelope: {
    orgId: string;
    userId: string;
    requestId: string;
  };
};

// Tenant envelope that wraps queue messages - contains verified tenant context
export type TenantEnvelope = {
  orgId: string;
  userId: string;
  requestId: string;
};

// Batch message for order imports - each message contains a small batch of rows
export type OrderImportBatchMessage = {
  orgId: string;
  userId: string;
  importId: string;
  startRow: number;
  rows: {
    customer_code: string;
    product_sku: string;
    quantity: number;
    order_date: string;
  }[];
};

// Import types for queue consumer
export type QueueConsumerEnv = {
  ORDER_IMPORTS_QUEUE: import("wrangler").Queue;
  HYPERDRIVE: import("wrangler").Hyperdrive;
};

// Helper to wrap payload with tenant envelope
export function wrapWithTenantEnvelope(ctx: any, payload: any): any {
  return {
    ...payload,
    orgId: ctx.orgId,
    userId: ctx.userId,
    requestId: ctx.requestId,
  };
}

// Helper to verify tenant envelope matches current context
export function verifyTenantEnvelope(ctx: any, envelope: TenantEnvelope): boolean {
  return (
    envelope.orgId === ctx.orgId &&
    envelope.userId === ctx.userId &&
    envelope.requestId === ctx.requestId
  );
}