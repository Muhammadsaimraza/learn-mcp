import { describe, expect, it } from "vitest";

describe("Step 21 Stockroom Inventory Widgets", () => {
  it("exports widget registry mapping tools to UI resources", async () => {
    const { WidgetRegistry } = await import("../widgets/index.tsx");
    expect(WidgetRegistry.list_products).toBe("ui://products-table");
    expect(WidgetRegistry.list_suppliers).toBe("ui://suppliers-table");
    expect(WidgetRegistry.list_purchase_orders).toBe("ui://po-table");
    expect(WidgetRegistry.create_purchase_order).toBe("ui://po-form");
  });

  it("exports widget metadata with titles and descriptions", async () => {
    const { WidgetMeta } = await import("../widgets/index.tsx");
    expect(WidgetMeta["ui://products-table"]).toBeDefined();
    expect(WidgetMeta["ui://products-table"].title).toBe("Products Table");
    expect(WidgetMeta["ui://suppliers-table"]).toBeDefined();
    expect(WidgetMeta["ui://suppliers-table"].title).toBe("Suppliers Table");
    expect(WidgetMeta["ui://po-table"]).toBeDefined();
    expect(WidgetMeta["ui://po-table"].title).toBe("Purchase Order Table");
  });
});