# Seller Partner — Bulk Product CSV

The Seller dashboard provides CSV validation/preview and store-scoped product export.

## Columns

`listing_id,title,description,details,category,sku,brand,series,model,year,condition,price,currency,stock,image_1,image_2,image_3,image_4,image_5`

- `title`, `category`, `sku`, `condition`, `price`, `currency`, and `stock` are required.
- Category and brand must match catalog entries.
- Condition accepts `new`, `used`, or `refurbished`; currency accepts `IDR` or `USD`.
- Price and stock are whole numbers. Each CSV is limited to 2 MB and 500 rows.
- The validation endpoint checks the entire file, store membership, catalog references, duplicate SKUs, and public HTTPS image URL syntax. It does not fetch image URLs or write product/image data.
- Export is scoped to a store the authenticated user belongs to and neutralizes spreadsheet formula prefixes.
- This release adds no database migration and does not enable product creation/update or image ingestion.

## Template

The blank template is available at `/templates/exgarasi-products-template.csv`.
