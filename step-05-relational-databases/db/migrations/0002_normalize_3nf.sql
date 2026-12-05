CREATE TABLE IF NOT EXISTS customers (
  org_id TEXT NOT NULL,
  customer_id TEXT NOT NULL,
  customer_code TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  customer_email TEXT NOT NULL,
  customer_city TEXT NOT NULL,
  PRIMARY KEY (org_id, customer_id),
  UNIQUE (org_id, customer_code),
  CONSTRAINT chk_customers_non_empty CHECK (
    length(trim(org_id)) > 0 AND
    length(trim(customer_id)) > 0 AND
    length(trim(customer_name)) > 0 AND
    length(trim(customer_city)) > 0
  )
);

CREATE TABLE IF NOT EXISTS categories (
  org_id TEXT NOT NULL,
  category_id TEXT NOT NULL,
  category_name TEXT NOT NULL,
  PRIMARY KEY (org_id, category_id),
  UNIQUE (org_id, category_name),
  CONSTRAINT chk_categories_non_empty CHECK (
    length(trim(org_id)) > 0 AND
    length(trim(category_id)) > 0 AND
    length(trim(category_name)) > 0
  )
);

CREATE TABLE IF NOT EXISTS products (
  org_id TEXT NOT NULL,
  product_id TEXT NOT NULL,
  category_id TEXT NOT NULL,
  product_sku TEXT NOT NULL,
  product_name TEXT NOT NULL,
  catalog_price NUMERIC(10, 2) NOT NULL,
  PRIMARY KEY (org_id, product_id),
  UNIQUE (org_id, product_sku),
  FOREIGN KEY (org_id, category_id) REFERENCES categories (org_id, category_id),
  CONSTRAINT chk_products_price CHECK (catalog_price >= 0),
  CONSTRAINT chk_products_non_empty CHECK (
    length(trim(product_sku)) > 0 AND length(trim(product_name)) > 0
  )
);

CREATE TABLE IF NOT EXISTS orders (
  org_id TEXT NOT NULL,
  order_id TEXT NOT NULL,
  customer_id TEXT NOT NULL,
  order_date DATE NOT NULL,
  PRIMARY KEY (org_id, order_id),
  FOREIGN KEY (org_id, customer_id) REFERENCES customers (org_id, customer_id),
  CONSTRAINT chk_orders_non_empty CHECK (length(trim(order_id)) > 0)
);

CREATE TABLE IF NOT EXISTS order_items (
  org_id TEXT NOT NULL,
  order_id TEXT NOT NULL,
  line_no INTEGER NOT NULL,
  product_id TEXT NOT NULL,
  unit_price NUMERIC(10, 2) NOT NULL,
  quantity INTEGER NOT NULL,
  PRIMARY KEY (org_id, order_id, line_no),
  UNIQUE (org_id, order_id, product_id),
  FOREIGN KEY (org_id, order_id) REFERENCES orders (org_id, order_id) ON DELETE CASCADE,
  FOREIGN KEY (org_id, product_id) REFERENCES products (org_id, product_id),
  CONSTRAINT chk_order_items_line_no CHECK (line_no >= 1),
  CONSTRAINT chk_order_items_qty CHECK (quantity > 0),
  CONSTRAINT chk_order_items_price CHECK (unit_price >= 0)
);

-- Seed demo organization ('org-demo-stockroom') from staging.flat_sales
WITH demo_org AS (
  SELECT 'org-demo-stockroom'::text AS org_id
)
INSERT INTO customers (org_id, customer_id, customer_code, customer_name, customer_email, customer_city)
SELECT DISTINCT
  d.org_id,
  lower(replace(f.customer_code, '_', '-')),
  f.customer_code,
  f.customer_name,
  f.customer_email,
  FIRST_VALUE(f.customer_city) OVER (
    PARTITION BY f.customer_code ORDER BY f.order_date DESC, f.line_id DESC
  ) AS customer_city
FROM staging.flat_sales f
CROSS JOIN demo_org d
ON CONFLICT (org_id, customer_id) DO NOTHING;

WITH demo_org AS (
  SELECT 'org-demo-stockroom'::text AS org_id
),
atomic_cats AS (
  SELECT d.org_id, 'cat-hardware'::text AS category_id, 'Hardware'::text AS category_name FROM demo_org d
  UNION ALL
  SELECT d.org_id, 'cat-software'::text, 'Software'::text FROM demo_org d
  UNION ALL
  SELECT d.org_id, 'cat-warehouse'::text, 'Warehouse'::text FROM demo_org d
)
INSERT INTO categories (org_id, category_id, category_name)
SELECT org_id, category_id, category_name
FROM atomic_cats
ON CONFLICT (org_id, category_name) DO NOTHING;

WITH demo_org AS (
  SELECT 'org-demo-stockroom'::text AS org_id
),
atomic_products AS (
  SELECT d.org_id, 'prod-sku-a10'::text AS product_id, 'cat-hardware'::text AS category_id, 'SKU-A10'::text AS sku, 'Barcode Scanner Pro'::text AS name, 240.00::numeric(10,2) AS price FROM demo_org d
  UNION ALL
  SELECT d.org_id, 'prod-sku-s20'::text, 'cat-software'::text, 'SKU-S20'::text, 'Inventory Cloud Seat'::text, 49.00::numeric(10,2) FROM demo_org d
  UNION ALL
  SELECT d.org_id, 'prod-sku-p30'::text, 'cat-hardware'::text, 'SKU-P30'::text, 'Thermal Label Printer'::text, 180.00::numeric(10,2) FROM demo_org d
  UNION ALL
  SELECT d.org_id, 'prod-sku-c40'::text, 'cat-warehouse'::text, 'SKU-C40'::text, 'Heavy Duty Shelving'::text, 320.00::numeric(10,2) FROM demo_org d
)
INSERT INTO products (org_id, product_id, category_id, product_sku, product_name, catalog_price)
SELECT org_id, product_id, category_id, sku, name, price
FROM atomic_products
ON CONFLICT (org_id, product_id) DO NOTHING;

WITH demo_org AS (
  SELECT 'org-demo-stockroom'::text AS org_id
)
INSERT INTO orders (org_id, order_id, customer_id, order_date)
SELECT DISTINCT
  d.org_id,
  f.order_id,
  lower(replace(f.customer_code, '_', '-')),
  f.order_date
FROM staging.flat_sales f
CROSS JOIN demo_org d
ON CONFLICT (org_id, order_id) DO NOTHING;

WITH demo_org AS (
  SELECT 'org-demo-stockroom'::text AS org_id
),
expanded_lines AS (
  -- Non-bundle rows
  SELECT
    d.org_id,
    f.order_id,
    'prod-' || lower(replace(trim(f.product_sku), ' ', '-')) AS product_id,
    f.unit_price,
    f.quantity
  FROM staging.flat_sales f
  CROSS JOIN demo_org d
  WHERE f.order_id NOT IN ('ORD-1006', 'ORD-1012')

  UNION ALL

  -- Split bundle ORD-1006 into atomic SKU-S20 and SKU-P30 lines
  SELECT
    d.org_id,
    f.order_id,
    'prod-sku-s20'::text AS product_id,
    49.00::numeric(10,2) AS unit_price,
    f.quantity
  FROM staging.flat_sales f
  CROSS JOIN demo_org d
  WHERE f.order_id = 'ORD-1006'

  UNION ALL

  SELECT
    d.org_id,
    f.order_id,
    'prod-sku-p30'::text AS product_id,
    180.00::numeric(10,2) AS unit_price,
    f.quantity
  FROM staging.flat_sales f
  CROSS JOIN demo_org d
  WHERE f.order_id = 'ORD-1006'

  UNION ALL

  -- Split bundle ORD-1012 into atomic SKU-A10 and SKU-C40 lines
  SELECT
    d.org_id,
    f.order_id,
    'prod-sku-a10'::text AS product_id,
    240.00::numeric(10,2) AS unit_price,
    f.quantity
  FROM staging.flat_sales f
  CROSS JOIN demo_org d
  WHERE f.order_id = 'ORD-1012'

  UNION ALL

  SELECT
    d.org_id,
    f.order_id,
    'prod-sku-c40'::text AS product_id,
    320.00::numeric(10,2) AS unit_price,
    f.quantity
  FROM staging.flat_sales f
  CROSS JOIN demo_org d
  WHERE f.order_id = 'ORD-1012'
),
numbered_lines AS (
  SELECT
    org_id,
    order_id,
    product_id,
    unit_price,
    quantity,
    ROW_NUMBER() OVER (PARTITION BY org_id, order_id ORDER BY product_id) AS line_no
  FROM expanded_lines
)
INSERT INTO order_items (org_id, order_id, line_no, product_id, unit_price, quantity)
SELECT org_id, order_id, line_no, product_id, unit_price, quantity
FROM numbered_lines
ON CONFLICT (org_id, order_id, line_no) DO NOTHING;