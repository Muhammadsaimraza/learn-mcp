import React, { useState } from "react";
import { createApp, useTool, callTool } from "@modelcontextprotocol/ext-apps";

interface OrderItem {
  productSku: string;
  quantity: number;
}

interface CreateOrderResult {
  ok: boolean;
  orderId: string;
  customerCode: string;
  orderDate: string;
  lineCount: number;
  items: Array<{
    productSku: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
  }>;
}

// OrderForm widget component that calls create_order through host messaging
function OrderForm() {
  const [customerCode, setCustomerCode] = useState("");
  const [orderDate, setOrderDate] = useState(new Date().toISOString().split("T")[0]);
  const [items, setItems] = useState<OrderItem[]>([{ productSku: "", quantity: 1 }]);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<CreateOrderResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const addItem = () => {
    setItems([...items, { productSku: "", quantity: 1 }]);
  };

  const removeItem = (index: number) => {
    if (items.length > 1) {
      setItems(items.filter((_, i) => i !== index));
    }
  };

  const updateItem = (index: number, field: keyof OrderItem, value: string | number) => {
    const newItems = [...items];
    newItems[index] = { ...newItems[index], [field]: value };
    setItems(newItems);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      // Call create_order through the host messaging (standard MCP Apps API)
      const orderResult = await callTool<CreateOrderResult>("create_order", {
        customerCode,
        orderDate,
        items: items.filter((i) => i.productSku.trim() !== ""),
      });

      setResult(orderResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create order");
    } finally {
      setSubmitting(false);
    }
  };

  if (result) {
    return (
      <div className="order-result">
        <h3>Order Created Successfully</h3>
        <p><strong>Order ID:</strong> {result.orderId}</p>
        <p><strong>Customer:</strong> {result.customerCode}</p>
        <p><strong>Date:</strong> {result.orderDate}</p>
        <p><strong>Items:</strong> {result.lineCount}</p>
        <table className="result-table">
          <thead>
            <tr>
              <th>Product</th>
              <th>Quantity</th>
              <th>Unit Price</th>
              <th>Line Total</th>
            </tr>
          </thead>
          <tbody>
            {result.items?.map((item, i) => (
              <tr key={i}>
                <td>{item.productSku}</td>
                <td>{item.quantity}</td>
                <td>${Number(item.unitPrice).toFixed(2)}</td>
                <td>${Number(item.lineTotal).toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <button onClick={() => setResult(null)} className="new-order">Create Another Order</button>
        <style>{`
          .order-result { font-family: system-ui, -apple-system, sans-serif; padding: 16px; }
          .result-table { width: 100%; border-collapse: collapse; margin-top: 12px; }
          .result-table th, .result-table td { padding: 6px 8px; text-align: left; border-bottom: 1px solid #e2e8f0; }
          .new-order { margin-top: 16px; padding: 8px 16px; background: #059669; color: white; border: none; border-radius: 4px; cursor: pointer; }
        `}</style>
      </div>
    );
  }

  return (
    <div className="order-form-container">
      <h3>Create New Order</h3>
      {error && <div className="error">{error}</div>}
      <form onSubmit={handleSubmit}>
        <div className="form-group">
          <label>Customer Code</label>
          <input
            type="text"
            value={customerCode}
            onChange={(e) => setCustomerCode(e.target.value)}
            placeholder="e.g. CUST-001"
            required
          />
        </div>
        <div className="form-group">
          <label>Order Date</label>
          <input
            type="date"
            value={orderDate}
            onChange={(e) => setOrderDate(e.target.value)}
            required
          />
        </div>
        <div className="items-section">
          <label>Items</label>
          {items.map((item, index) => (
            <div key={index} className="item-row">
              <input
                type="text"
                value={item.productSku}
                onChange={(e) => updateItem(index, "productSku", e.target.value)}
                placeholder="Product SKU"
                required
              />
              <input
                type="number"
                value={item.quantity}
                onChange={(e) => updateItem(index, "quantity", parseInt(e.target.value) || 1)}
                min="1"
                required
              />
              <button type="button" onClick={() => removeItem(index)} disabled={items.length === 1}>Remove</button>
            </div>
          ))}
          <button type="button" onClick={addItem}>+ Add Item</button>
        </div>
        <button type="submit" disabled={submitting}>
          {submitting ? "Creating..." : "Create Order"}
        </button>
      </form>
      <style>{`
        .order-form-container { font-family: system-ui, -apple-system, sans-serif; padding: 16px; }
        .form-group { margin-bottom: 12px; }
        .form-group label { display: block; margin-bottom: 4px; font-weight: 600; }
        .form-group input { width: 100%; padding: 8px; border: 1px solid #cbd5e1; border-radius: 4px; box-sizing: border-box; }
        .items-section { margin-bottom: 12px; }
        .items-section > label { display: block; margin-bottom: 8px; font-weight: 600; }
        .item-row { display: flex; gap: 8px; margin-bottom: 8px; }
        .item-row input { flex: 1; padding: 8px; border: 1px solid #cbd5e1; border-radius: 4px; }
        .item-row input[type="number"] { flex: 0.3; }
        .error { color: #dc2626; margin-bottom: 12px; }
        button { padding: 8px 16px; border-radius: 4px; cursor: pointer; }
        button[type="submit"] { background: #059669; color: white; border: none; width: 100%; }
        button[type="submit"]:disabled { opacity: 0.6; }
      `}</style>
    </div>
  );
}

// Export the widget as an MCP App
export const OrderFormApp = createApp({
  name: "Order Form",
  description: "Interactive form to create a new order. Submits via create_order tool through host messaging.",
  component: OrderForm,
});

export default OrderFormApp;