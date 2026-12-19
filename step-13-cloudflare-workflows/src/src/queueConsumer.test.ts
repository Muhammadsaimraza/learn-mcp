import { describe, expect, it } from "vitest";
import { queue } from "./queueConsumer.js";

// Simple test to verify the queue function exists and is callable
describe("Queue Consumer", () => {
  it("should be defined", () => {
    expect(queue).toBeDefined();
  });
});