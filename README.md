# အမေ့ဆိုင် · Amay Shop Inventory

A Burmese-language inventory and sales app for small retail shops in Myanmar. Enter a sale by product code or name, calculate change in Myanmar kyat (MMK), and print a receipt. Saving the invoice updates stock in the same transaction.

Run locally with SQLite or connect the Node.js server to PostgreSQL on Supabase.

![Burmese sale invoice with three sample products, a 9,500 MMK total and 500 MMK in change](docs/sale-invoice.png)

[Quick start](#quick-start) · [Daily use](#daily-use) · [Spreadsheet imports](#spreadsheet-imports) · [Supabase](#supabase) · [Deployment](#deployment) · [Development](#development)

## Quick start

Use Node.js 24 with npm. The minimum supported Node.js version is 22.13.

From a fresh checkout, open a terminal in the project folder and run

```sh
npm ci
npm run dev
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000). No configuration is needed for local use. The first run creates `data/shop.sqlite` with starter categories and an empty product list.

To try a sale, add a product under **ကုန်ပစ္စည်းများ** with a selling price and opening stock. Open **အရောင်းသွင်းရန်**, type its name, and press **Enter**.

Press **Ctrl+C** to stop the server. Use `npm start` to reopen an existing build. After changing the interface, run `npm run dev` again to rebuild and start the server.

## Daily use

| Screen | What you can do |
| --- | --- |
| ပင်မစာမျက်နှာ · Dashboard | Check today's sales, recent invoices and low-stock items. |
| အရောင်းသွင်းရန် · Sale | Enter products in a spreadsheet-style grid, apply a discount and record payment. |
| ကုန်ပစ္စည်းများ · Products | Search by code or name, edit prices, filter by category and archive zero-stock items. |
| ကုန်ဝင်နှင့် လက်ကျန် · Stock | Receive stock, correct quantities and review stock movements. |
| အရောင်းမှတ်တမ်း · Sales history | Find invoices by date or customer, print or save a PDF, and correct or cancel sales. |
| အမျိုးအစားများ · Categories | Organize products into main categories and optional subcategories. |

### Keyboard shortcuts

| Key | Action |
| --- | --- |
| ↑ / ↓ | Move through product matches |
| Enter | Select a product or confirm the quantity and move to the next blank row |
| Tab | Move from quantity to sale price |
| Esc | Clear the product search |
| Ctrl + Enter | Save the invoice |

### Payments and receipts

For a cash sale, leave **ပေးငွေ** blank for exact payment or enter the cash handed over. The app calculates **ပြန်အမ်းငွေ** (change) and highlights **ကျသင့်ငွေ** (total after discount) on the receipt.

In the example above, the customer hands over 10,000 MMK for a 9,500 MMK sale. The cashier returns 500 MMK, and the shop records 9,500 MMK in sales.

- Choose Cash, Transfer, COD or Credit. Select or create a customer for partial payments or delivery.
- Sales cannot exceed available stock. Cancelling a sale restores the quantities sold.
- Receipts retain the original item details and prices. Updating a product's price leaves previous invoices unchanged.

## Spreadsheet imports

Use **Import** or **Export** on Products and Sales History. Download an Excel template from the import dialog, or match the columns in an existing file and review the preview before confirming.

**Import inventory first, then sales history.** Start with a current stock count. Historical invoices are read-only and do not deduct stock a second time.

| File | Required columns | Notes |
| --- | --- | --- |
| Inventory | `Code`, `Description`, `SalePrice` | Map current quantities to `Stock`. Blank stock, cost and minimum values default to zero. Use `Parent / Child` for a subcategory. |
| Sales | `InvoiceNo`, `Date`, `Qty`, `SalePrice` and either `Code` or a unique product description | Use one row per item. Repeat invoice details, including the discount and amount paid, on every row of the same invoice. |

- Use UTF-8 CSV or the first worksheet of an Excel workbook (`.xlsx`). The limit is 8 MB and 10,000 data rows per file. Keep each invoice in one file.
- Use one header row, whole units, whole MMK amounts and dates in `YYYY-MM-DD` or `DD/MM/YYYY`. Store codes and phone numbers as text to preserve leading zeros.
- The app rejects a batch if it finds invalid rows, existing product codes or previously imported invoice numbers. Check column mappings carefully. Unmapped columns are ignored.
- Exports follow the current filters. Clear filters to export all active products or all sales. Export archived products separately.

## Supabase

The browser calls the Node.js API at `/api/shop`. Only the server needs the PostgreSQL connection string.

1. In Supabase, open **Connect** and copy the **Session pooler** URI on port 5432. This option works on IPv4 networks.
2. Replace the password placeholder with the URL-encoded database password. Set `SUPABASE_DB_URL` in a local `.env` file or your host's secret settings.
3. Choose the setup path below **before starting the server**.

```dotenv
SUPABASE_DB_URL=postgresql://postgres.PROJECT_REF:ENCODED_PASSWORD@POOLER_HOST:5432/postgres
```

### Start a new shop

Run `npm run dev`. The server uses [supabase-setup.sql](supabase-setup.sql) to create the private `amay` schema and its tables. Keep that file in the project root. The database role needs permission to create the schema and manage its objects.

### Move an existing SQLite shop

> **Important:** Run this one-time import before the first server startup against the target database. The importer refuses to overwrite an initialized shop.

Stop the local server, back up SQLite, and check that `DATABASE_PATH` points to the correct file. Set `SUPABASE_DB_URL` and run

```sh
node --env-file-if-exists=.env server/import.mjs
npm run dev
```

Compare product counts, stock balances and invoices with the original database. The SQLite file remains available as a backup. The two databases do not sync.

### Database structure

In the Supabase Table Editor, select the **amay** schema.

| Table | Contents |
| --- | --- |
| `categories` | Main category names and display order |
| `subcategories` | Subcategory names and their parent category IDs |
| `products` | Product codes, names, category links, units, prices, stock, reorder levels and archive status |
| `records` | Customers, invoices with line items, and stock movements stored as JSONB |
| `shop` | Product and invoice counters and the revision used to detect conflicting edits |

The `catalog_items` view combines the three catalog tables for the app. When upgrading an older Supabase shop, back up the database and stop all app servers first. Startup migrates the old catalog rows and checks their contents before removing the redundant copies.

## Deployment

Use a Node.js host with HTTPS. GitHub Pages cannot run the API. Install and build with `npm ci && npm run build`, then start with `npm start`.

| Variable | Default | Purpose |
| --- | --- | --- |
| `HOST` | `127.0.0.1` | Keep the loopback default unless the server is behind a private HTTPS proxy. |
| `PUBLIC_ORIGIN` | Unset | Exact external HTTPS origin without a trailing slash, such as `https://shop.example.com`. |
| `TRUSTED_PROXY_IP` | Unset | IP address of the reverse proxy connecting to Node. Required when setting `PUBLIC_ORIGIN`. |
| `PORT` | `3000` | Use the port assigned by the host. |
| `SHOP_USER` | `owner` | Shared login name. |
| `SHOP_PASSWORD` | Unset | Required for network access. Use a unique password of at least 12 characters. |
| `DATABASE_PATH` | `./data/shop.sqlite` | SQLite file location. Use a persistent disk on a hosted server. |
| `SUPABASE_DB_URL` | Unset | When set, the server uses PostgreSQL instead of SQLite. |

**Access and backups**

- The app uses one shared HTTP Basic login. Everyone with access can view and edit shop records. For remote access, set `SHOP_PASSWORD`, `PUBLIC_ORIGIN` and `TRUSTED_PROXY_IP`. Terminate TLS at the proxy, preserve the public Host, overwrite X-Forwarded-Proto with https, and firewall the Node port from the public network. Prefer a proxy on the same machine with Node listening on 127.0.0.1. Never send Basic credentials over an unencrypted network.
- After 10 failed login attempts, the server blocks that connection address for the rest of the one-minute window. Limits are in memory and shared by users behind a proxy. Configure per-client throttling at the proxy too.
- The Supabase setup requires PostgreSQL 15 or newer. It enables row-level security on all five tables and denies direct browser access. The server connects as the schema owner, which bypasses row policies. Protect its database credentials and restrict database network access.
- Keep `.env`, database files, backups and customer exports out of Git. Never expose the database URL through a `VITE_` variable.
- For SQLite, stop the server before copying the database and any accompanying `-wal` and `-shm` files. For Supabase, configure database backups. Spreadsheet exports cover only part of the shop data.
- Refresh to see changes made on another device. If the app detects a conflicting edit, review the latest data before retrying.

## Development

The interface uses React, TypeScript and Vite. The Node.js server handles validation and persistence. Myanmar fonts are bundled locally under the [font license](public/FONT-LICENSE.txt).

| Path | Responsibility |
| --- | --- |
| [src/](src/) | Screens, invoice printing and spreadsheet controls |
| [lib/shop.ts](lib/shop.ts) | Stock, pricing, payment and invoice rules |
| [lib/transfer.ts](lib/transfer.ts) | Import validation and invoice grouping |
| [server/](server/) | HTTP API, SQLite and PostgreSQL storage, and database migration |
| [tests/](tests/) | Automated checks for shop rules, imports, payments and persistence |

Run the tests, type checker and production build before submitting changes.

```sh
npm test
npm run check
npm run build
```
