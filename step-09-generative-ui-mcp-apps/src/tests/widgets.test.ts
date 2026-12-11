import { describe, expect, it } from "vitest";

describe("Step 09 MCP Apps Widgets", () => {
  it("exports widget registry mapping tools to UI resources", async () => {
    const { WidgetRegistry } = await import("../widgets/index.tsx");
    expect(WidgetRegistry.list_orders).toBe("ui://orders-table");
    expect(WidgetRegistry.get_sales_summary).toBe("ui://sales-chart");
    expect(WidgetRegistry.create_order).toBe("ui://order-form");
  });

  it("exports widget metadata with titles and descriptions", async () => {
    const { WidgetMeta } = await import("../widgets/index.tsx");
    expect(WidgetMeta["ui://orders-table"]).toBeDefined();
    expect(WidgetMeta["ui://orders-table"].title).toBe("Orders Table");
    expect(WidgetMeta["ui://sales-chart"]).toBeDefined();
    expect(WidgetMeta["ui://sales-chart"].title).toBe("Sales Chart");
    expect(WidgetMeta["ui://order-form"]).toBeDefined();
    expect(WidgetMeta["ui://order-form"].title).toBe("Order Form");
  });
});