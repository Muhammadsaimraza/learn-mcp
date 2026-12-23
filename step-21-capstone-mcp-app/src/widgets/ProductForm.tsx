import { z } from "zod";

export const ProductFormApp = {
  title: "Product Form",
  description: "Interactive form to create or update a product and its stock level.",

  // Input schema for creating a product
  schema: z.object({
    sku: z.string().min(1).max(20).regex(/^[A-Z0-9-]+$/),
    name: z.string().min(1),
    description: z.string().optional(),
    costPrice: z.number().positive(),
    retailPrice: z.number().positive(),
    currentStock: z.number().nonnegative().default(0),
  }),

  // Output schema for product data
  outputSchema: z.object({
    id: z.string(),
    sku: z.string(),
    name: z.string(),
    description: z.string().optional(),
    costPrice: z.number(),
    retailPrice: z.number(),
    currentStock: z.number(),
    createdAt: z.string(),
    updatedAt: z.string(),
  }),

  // Widget description for documentation
  descriptionText: "Interactive form to create or update a product and its stock level."
};
