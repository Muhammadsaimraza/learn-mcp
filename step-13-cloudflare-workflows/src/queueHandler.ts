import { queue as queueCore } from "./queue.js";

export async function queue(batch: import("@modelcontextprotocol/sdk/types").MessageBatch<any>, env: any, ctx: ExecutionContext) {
  // Import the queue consumer function
  const { queue: queueConsumer } = await import("./queueConsumer.js");
  await queueConsumer(batch, env, ctx);
}