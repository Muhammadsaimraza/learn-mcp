CREATE SCHEMA IF NOT EXISTS staging;
DROP TABLE IF EXISTS staging.flat_sales;

CREATE TABLE staging.flat_sales (
  line_id SERIAL PRIMARY KEY,
  order_id TEXT NOT NULL,
  order_date DATE NOT NULL,
  customer_code TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  customer_email TEXT NOT NULL,
  customer_city TEXT NOT NULL,
  product_sku TEXT NOT NULL,
  product_name TEXT NOT NULL,
  category_name TEXT NOT NULL,
  unit_price NUMERIC(10, 2) NOT NULL,
  quantity INTEGER NOT NULL,
  line_total NUMERIC(12, 2) NOT NULL
);

INSERT INTO staging.flat_sales (
  order_id, order_date, customer_code, customer_name, customer_email,
  customer_city, product_sku, product_name, category_name, unit_price, quantity, line_total
) VALUES
  ('ORD-1001', '2026-01-12', 'CUST-01', 'Acme Logistics', 'ops@acmelogistics.com', 'Chicago', 'SKU-A10', 'Barcode Scanner Pro', 'Hardware', 240.00, 3, 720.00),
  ('ORD-1001', '2026-01-12', 'CUST-01', 'Acme Logistics', 'ops@acmelogistics.com', 'Chicago', 'SKU-S20', 'Inventory Cloud Seat', 'Software', 49.00, 10, 490.00),
  ('ORD-1002', '2026-01-19', 'CUST-02', 'Northwind Retail', 'buyer@northwind.example', 'Seattle', 'SKU-P30', 'Thermal Label Printer', 'Hardware', 180.00, 2, 360.00),
  ('ORD-1003', '2026-02-04', 'CUST-03', 'BrightPath Health', 'procure@brightpath.org', 'Austin', 'SKU-S20', 'Inventory Cloud Seat', 'Software', 49.00, 25, 1225.00),
  ('ORD-1004', '2026-02-15', 'CUST-01', 'Acme Logistics', 'ops@acmelogistics.com', 'Denver', 'SKU-A10', 'Barcode Scanner Pro', 'Hardware', 240.00, 2, 480.00),
  ('ORD-1005', '2026-03-08', 'CUST-04', 'Harbor Goods', 'orders@harborgoods.io', 'Boston', 'SKU-C40', 'Heavy Duty Shelving', 'Warehouse', 320.00, 4, 1280.00),
  ('ORD-1006', '2026-03-22', 'CUST-02', 'Northwind Retail', 'buyer@northwind.example', 'Seattle', 'SKU-S20, SKU-P30', 'Inventory Cloud Seat + Thermal Label Printer', 'Bundle', 229.00, 1, 229.00),
  ('ORD-1007', '2026-04-05', 'CUST-05', 'Summit Foods', 'supply@summitfoods.com', 'Denver', 'SKU-P30', 'Thermal Label Printer', 'Hardware', 180.00, 5, 900.00),
  ('ORD-1008', '2026-04-18', 'CUST-03', 'BrightPath Health', 'procure@brightpath.org', 'Austin', 'SKU-C40', 'Heavy Duty Shelving', 'Warehouse', 320.00, 6, 1920.00),
  ('ORD-1009', '2026-05-03', 'CUST-01', 'Acme Logistics', 'ops@acmelogistics.com', 'Chicago', 'SKU-C40', 'Heavy Duty Shelving', 'Warehouse', 320.00, 3, 960.00),
  ('ORD-1010', '2026-05-19', 'CUST-06', 'Metro Auto Parts', 'ap@metroauto.com', 'Detroit', 'SKU-A10', 'Barcode Scanner Pro', 'Hardware', 240.00, 4, 960.00),
  ('ORD-1011', '2026-06-11', 'CUST-04', 'Harbor Goods', 'orders@harborgoods.io', 'Boston', 'SKU-S20', 'Inventory Cloud Seat', 'Software', 49.00, 15, 735.00),
  ('ORD-1012', '2026-06-27', 'CUST-05', 'Summit Foods', 'supply@summitfoods.com', 'Denver', 'SKU-A10, SKU-C40', 'Barcode Scanner Pro + Heavy Duty Shelving', 'Bundle', 560.00, 2, 1120.00),
  ('ORD-1013', '2026-07-09', 'CUST-06', 'Metro Auto Parts', 'ap@metroauto.com', 'Detroit', 'SKU-P30', 'Thermal Label Printer', 'Hardware', 180.00, 3, 540.00),
  ('ORD-1014', '2026-07-24', 'CUST-02', 'Northwind Retail', 'buyer@northwind.example', 'Portland', 'SKU-C40', 'Heavy Duty Shelving', 'Warehouse', 320.00, 2, 640.00),
  ('ORD-1015', '2026-08-14', 'CUST-03', 'BrightPath Health', 'procure@brightpath.org', 'Austin', 'SKU-A10', 'Barcode Scanner Pro', 'Hardware', 240.00, 5, 1200.00),
  ('ORD-1016', '2026-08-29', 'CUST-07', 'ClearSky Labs', 'labops@clearskylab.io', 'San Diego', 'SKU-S20', 'Inventory Cloud Seat', 'Software', 49.00, 30, 1470.00),
  ('ORD-1017', '2026-09-12', 'CUST-01', 'Acme Logistics', 'ops@acmelogistics.com', 'Chicago', 'SKU-P30', 'Thermal Label Printer', 'Hardware', 180.00, 4, 720.00),
  ('ORD-1018', '2026-09-25', 'CUST-04', 'Harbor Goods', 'orders@harborgoods.io', 'Boston', 'SKU-A10', 'Barcode Scanner Pro', 'Hardware', 240.00, 2, 480.00),
  ('ORD-1019', '2026-10-08', 'CUST-05', 'Summit Foods', 'supply@summitfoods.com', 'Denver', 'SKU-S20', 'Inventory Cloud Seat', 'Software', 49.00, 20, 980.00),
  ('ORD-1020', '2026-10-21', 'CUST-06', 'Metro Auto Parts', 'ap@metroauto.com', 'Detroit', 'SKU-C40', 'Heavy Duty Shelving', 'Warehouse', 320.00, 3, 960.00),
  ('ORD-1021', '2026-11-05', 'CUST-07', 'ClearSky Labs', 'labops@clearskylab.io', 'San Diego', 'SKU-P30', 'Thermal Label Printer', 'Hardware', 180.00, 4, 720.00),
  ('ORD-1022', '2026-11-17', 'CUST-02', 'Northwind Retail', 'buyer@northwind.example', 'Seattle', 'SKU-A10', 'Barcode Scanner Pro', 'Hardware', 240.00, 3, 720.00),
  ('ORD-1023', '2026-12-01', 'CUST-01', 'Acme Logistics', 'ops@acmelogistics.com', 'Chicago', 'SKU-S20', 'Inventory Cloud Seat', 'Software', 49.00, 12, 588.00),
  ('ORD-1024', '2026-12-04', 'CUST-03', 'BrightPath Health', 'procure@brightpath.org', 'Austin', 'SKU-P30', 'Thermal Label Printer', 'Hardware', 180.00, 6, 1080.00);