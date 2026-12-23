import { z } from "zod";

export const SuppliersTableApp = {
  title: "Suppliers Table",
  description: "Interactive table of suppliers for the authenticated company.",

  // Input schema for listing suppliers (optional filters)
  schema: z.object({
    name: z.string().optional(),
    active: z.boolean().optional(),
  }),

  // Output schema for supplier data
  outputSchema: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      contactEmail: z.string(),
      phone: z.string(),
      address: z.string(),
      active: z.boolean(),
      createdAt: z.string(),
      updatedAt: z.string(),
    })
  ),

  // Widget description for documentation
  descriptionText: "Interactive table of suppliers for the authenticated company."
};