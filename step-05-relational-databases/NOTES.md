# Step 05: Relational Databases and Normal Forms (1NF -> 2NF -> 3NF)

## Why Move From Cloudflare KV Notes to Neon Postgres?
- Key-value stores fit simple blobs, but they do not enforce relational integrity, foreign keys across tables, rich multi-table joins/aggregations, or strict constraints.
- **Cloudflare D1** handles authentication and organization membership, while **Neon Postgres** stores the relational 3NF sales schema scoped by `org_id`.

## Anomalies in `staging.flat_sales`
1. **Update Anomaly:** `customer_city` is repeated on every order line. If a customer's city is updated inconsistently or across different order lines, conflicting cities appear for the same customer.
2. **Insert Anomaly:** A new customer or new product cannot be recorded independently without order-line values (`order_id`, `order_date`, `quantity`, `line_total` are `NOT NULL`).
3. **Delete Anomaly:** Removing order lines for a customer can wipe out the only record of that customer's details in the flat table.

## Normalization Walkthrough

### First Normal Form (1NF)
- Every column holds an atomic value with no comma-separated lists or repeating groups.
- Multi-item/bundle rows (where multiple SKUs or items are packed into a single row) are split into separate `order_items` lines with `line_no`.

### Second Normal Form (2NF)
- The table is in 1NF and every non-key column depends on the **full** primary key, not only part of a composite key.
- Order-level fields (`order_date`, `customer_id`) stay in `orders`, while line-item quantities and sale prices belong in `order_items`.

### Third Normal Form (3NF)
- Every non-key attribute depends only on the primary key of its own entity, removing transitive dependencies.
- Customer fields (`customer_name`, `customer_email`, `customer_city`) live in `customers`, product catalog fields live in `products`, and category names live in `categories`.
- **Intentional Copy on Purpose:** `order_items.unit_price` intentionally stores the unit price at order time so historical orders stay accurate even if `products.catalog_price` changes later.

### Multi-Tenant Isolation (`org_id`)
- Every business table includes `org_id` in its primary key and foreign keys so rows in one organization cannot reference another organization's rows.

## Entity-Relationship Diagram (Mermaid)

```mermaid
erDiagram
    customers {
        text org_id PK,FK
        text customer_id PK
        text customer_code UK
        text customer_name
        text customer_email
        text customer_city
    }

    categories {
        text org_id PK,FK
        text category_id PK
        text category_name UK
    }

    products {
        text org_id PK,FK
        text product_id PK
        text category_id FK
        text product_sku UK
        text product_name
        numeric catalog_price
    }

    orders {
        text org_id PK,FK
        text order_id PK
        text customer_id FK
        date order_date
    }

    order_items {
        text org_id PK,FK
        text order_id PK,FK
        int line_no PK
        text product_id FK
        numeric unit_price
        int quantity
    }

    customers ||--o{ orders : "places (org_id, customer_id)"
    categories ||--o{ products : "classifies (org_id, category_id)"
    orders ||--|{ order_items : "contains (org_id, order_id)"
    products ||--o{ order_items : "sold_in (org_id, product_id)"