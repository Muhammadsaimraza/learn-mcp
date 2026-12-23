import { z } from "zod";

export const PurchaseOrderFormApp = {
  title: "Purchase Order Form",
  description: "Interactive form to create a new purchase order with line items.",

  schema: z.object({
    supplierId: z.string().min(1),
    items: z.array(
      z.object({
        productId: z.string().min(1),
        quantity: z.number().positive(),
        unitPrice: z.number().positive(),
      })
    ),
    totalAmount: z.number().positive(),
  }),

  outputSchema: z.object({
    id: z.string(),
    orgId: z.string(),
    supplierId: z.string(),
    status: z.enum(["draft", "pending", "approved", "delivered", "canceled"]).default("draft"),
    totalAmount: z.number().positive(),
    createdByUserId: z.string(),
    createdAt: z.string(),
    approvedAt: z.string().optional(),
    deliveredAt: z.string().optional(),
  }),

  descriptionText: "Interactive form to create a new purchase order with line items.",
};