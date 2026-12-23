import { z } from "zod";

export const SupplierFormApp = {
  title: "Supplier Form",
  description: "Interactive form to create a new supplier.",

  // Input schema for creating a supplier
  schema: z.object({
    name: z.string().min(1),
    contactEmail: z.string().email(),
    phone: z.string().regex(/^\d{10}$/, "Invalid phone number format"),
    address: z.string().min(5),
  }),

  // Output schema for supplier data
  outputSchema: z.object({
    id: z.string(),
    name: z.string(),
    contactEmail: z.string(),
    phone: z.string(),
    address: z.string(),
    createdAt: z.string(),
    updatedAt: z.string(),
  }),

  // Widget description for documentation
  descriptionText: "Interactive form to create a new supplier."
};