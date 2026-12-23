import { z } from "zod";

export const PlanUsageWidget = {
  title: "Plan Usage",
  description: "Shows current plan, monthly usage (used/limit), remaining calls, and upgrade link.",

  schema: z.object({
    planTier: z.enum(["free", "pro", "team"]),
    usagePercentage: z.number().int().min(0).max(100),
  }),

  outputSchema: z.object({
    plan: z.enum(["free", "pro", "team"]),
    usage: z.object({
      callsUsed: z.number(),
      limit: z.number(),
      remaining: z.number(),
    }),
  }),
};