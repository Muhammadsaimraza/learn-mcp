import { z } from "zod";

export const StockDashboardApp = {
  title: "Stock Dashboard",
  description: "KPI dashboard showing inventory health, pending orders, and stock valuation for the authenticated company.",

  // Dashboard metrics schema
  metricsSchema: z.object({
    totalProducts: z.number().int().nonnegative(),
    lowStockProducts: z.number().int().nonnegative(),
    totalStock: z.number().int().nonnegative(),
    totalValue: z.number().positive(),
    pendingOrders: z.number().int().nonnegative(),
    totalRevenueLastMonth: z.number().positive(),
  }),

  // Dashboard widgets description
  descriptionText: "KPI dashboard showing inventory health, pending orders, and stock valuation for the authenticated company."
};
