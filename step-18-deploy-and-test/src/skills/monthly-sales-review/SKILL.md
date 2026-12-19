# monthly-sales-review

This skill guides the model through preparing a monthly sales review by:

1. Using `list_orders` to get recent orders from the authenticated company
2. Using `get_sales_summary` to get sales totals grouped by month, product, or customer
3. Selecting appropriate React widgets (table, chart, or form) based on the task
4. Writing a concise executive narrative with recommendations

## How to use this skill

When asked to "prepare the monthly sales review", the model should:

1. Call `list_orders` with appropriate filters for recent orders
2. Call `get_sales_summary` with the desired grouping (month, product, or customer)
3. Select widgets based on the data:
   - Use `OrdersTable` widget for detailed order listings
   - Use `SalesChart` widget for aggregated sales data
   - Use `OrderForm` widget for creating new orders as part of the review
4. Write a narrative summary that includes:
   - Total sales revenue for the period
   - Top products or customers
   - Trends and comparisons
   - Actionable recommendations

## Skill approval

This skill is served by the server and requires client approval before loading. The approval process ensures the model understands how to use the server's tools for this specific task.

## Versioning

This skill is versioned through the server's skill management system. When the server updates this skill, clients will be prompted to approve the new version.