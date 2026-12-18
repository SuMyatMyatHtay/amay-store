# အမေ့ဆိုင် | Amay Shop Inventory

A Burmese-language inventory and sales management application for a small retail shop in Myanmar. The interface and business rules come from the published Amay Shop application; this standalone edition supports local SQLite or hosted PostgreSQL on Supabase.

## Features

- Burmese interface and prices in Myanmar kyat (MMK).
- Main categories and subcategories for brands, product types and sizes.
- Products with codes, opening stock, purchase price, sale price, and reorder level.
- Stock additions, quantity corrections and low-stock alerts.
- Sales, receipts, sales history, cancellation and corrections.
- Automatically updated stock balances; sales cannot exceed available stock.
- Historical sales retain the original selling price when current prices change.
- Download product and sales history CSV files.

## Run on your computer (Windows, macOS or Linux)

**Requirement:** Node.js 24 LTS recommended (Node.js 22.13 or newer is required).

1. Extract the ZIP into a folder.
2. Open the folder in VS Code and open its terminal (or open Command Prompt in the folder).
3. Run:

```bash
npm ci
npm run dev
```

4. Open **http://localhost:3000** in your browser.

The application creates the data directory and database on its first launch. It starts with sample categories and no products or sales. Add real products, stock, and prices through the interface.

To stop it, press Ctrl+C in the terminal. When no source code has changed, use `npm start`. After editing the frontend, run `npm run dev` again to rebuild.

## Upload to GitHub

Create a new, empty repository on GitHub. In the extracted project's folder, run:

```bash
git init
git add .
git commit -m "Initial commit: Amay Shop inventory system"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPOSITORY.git
git push -u origin main
```

Replace the URL with the one GitHub shows for your new repository. The ignore file excludes dependencies, build outputs, environment secrets and database records. Never upload your shop's live database or password.

## Supabase and customer invoices

One computer can keep using SQLite. For shared access, run one Node server with HTTPS and a shop password. Set SUPABASE_DB_URL only on that server. The browser uses /api/shop. All staff using the shared login can read and edit all shop records.

1. Create a Supabase project. In Connect, copy the PostgreSQL session pooler URI (port 5432). Substitute the URL-encoded database password. Use the plain URI without query parameters. See [connection options](https://supabase.com/docs/guides/database/connecting-to-postgres).
2. Set SUPABASE_DB_URL in the hosting secrets or local .env. Never use a VITE_ variable. TLS certificate verification is enabled. If your endpoint needs a private CA, set NODE_EXTRA_CA_CERTS in the host environment to the downloaded CA file before launching Node.
3. To keep local data, stop writes, back up SQLite and run the following from the project folder **before starting the app with the new URL**. Check DATABASE_PATH points to the correct file. The import refuses an initialized target and leaves SQLite available for rollback. There is no ongoing sync.

    node --env-file-if-exists=.env server/import.mjs

4. For a fresh shop skip import. Start with npm run dev or use the deployment commands below. The database user needs schema creation rights at setup. Verify products, stock and sales history before opening for business. Configure backups for the hosted database.

The server creates a private amay schema. The shop table holds invoice/product counters and the revision for concurrent edits. The records table holds one JSONB row per category, product, customer, sale or stock movement. Each sale embeds the buyer snapshot, invoice lines with original codes, units and prices, payment method, amount paid, discount, delivery flag, location, reference, salesperson, note and cancellation state. Stock changes and invoice changes commit together. PDFs are generated on demand. This design reads the whole shop on each request and suits a small shop.

Choose a customer or add one during checkout. Walk-ins must pay in full and cannot request delivery. A blank payment amount means paid in full. COD and Credit start at zero. Discounts are fixed MMK amounts. Filter sales history by customer to print again or edit the cumulative paid amount. There is no separate payment ledger. Older sales without payment data show Recorded and are excluded from outstanding balances.

## Use on another device or deploy online

GitHub stores the application's source code. **GitHub Pages is static hosting and cannot run this inventory's Node server or database.** Use a Node.js hosting service with Supabase or a persistent writable disk, or install it on a shop computer and securely connect to it over your local network.

On a Node.js host, use:

- Install/build command: `npm ci && npm run build`
- Start command: `npm start`
- Node.js version: 24
- Environment variables: `HOST=0.0.0.0`, `SHOP_USER=owner`, and `SHOP_PASSWORD` set to a unique password of at least 12 characters. Set `PORT` to the provider's assigned port (or leave its injected value).
- For SQLite only, set `DATABASE_PATH` to a SQLite file on the host's **persistent disk**, such as `/data/shop.sqlite`.
- Configure HTTPS with the hosting provider. The login uses HTTP Basic authentication; **HTTPS is required for Internet-facing use**. The server refuses to listen on a non-loopback address without a strong password.

For local testing only, no password is required while the server listens on `127.0.0.1`. For network access, set these options in a local `.env` file (copy from `.env.example`) or use environment variables. Do not put passwords in client code or GitHub.

The standalone edition uses one shared shop database and one optional shared login. It does not provide separate user accounts, synchronization with the previous hosted site, automatic cloud backup, or offline multi-device sync. SQLite requires persistent storage. It does not include or import real shop records from the hosted site.

## Data and backup

- Default database file: `data/shop.sqlite`.
- Back up the SQLite database regularly; stop the server before copying the database and any `-wal`/`-shm` files, or use a proper SQLite online backup tool.
- CSV exports are useful for reading and reporting but are not a complete database restore.
- Keep backups somewhere private, outside the repository.

## Project structure

```
amay-shop-inventory/
├── src/               # React interface and styling
│   ├── App.tsx
│   ├── main.tsx
│   └── styles.css
├── lib/shop.ts        # Inventory and sales rules (shared)
├── server/            # Node.js API and SQLite persistence
│   ├── index.mjs
│   ├── store.mjs
│   └── *.sql          # Database table definitions
├── public/            # Locally hosted Burmese fonts and icon
├── tests/             # Inventory and database tests
├── index.html
├── package.json
└── vite.config.ts
```

## Technology

React, TypeScript, Vite, Node.js HTTP server, Node's built-in SQLite database and Lucide icons. No ChatGPT account or API key is needed to run the standalone version. Myanmar fonts are served locally; see their license notice in `public/`.

## Checks

```bash
npm test
npm run check
npm run build
```

The tests cover stock intake, multi-item sales, insufficient-stock validation, historical prices, corrections, cancellation, category validation, duplicate codes, database persistence and stale-write protection.
