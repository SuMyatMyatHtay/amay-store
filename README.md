# အမေ့ဆိုင် · Amay Shop Inventory

A Burmese-language point-of-sale and inventory app for **အမေ့ဆိုင်** and **ငွေပဒေသာ**. Each store has its own catalog, stock, customers, invoices and offline sales queue. The owner can switch stores in the sidebar. Workers sign in to one store.

Built with React, TypeScript, Vite and Node.js. Use SQLite for local development or Supabase PostgreSQL for shared access from Windows and iPad.

![Burmese sale invoice with three sample products, a 9,500 MMK total and 500 MMK in change](docs/sale-invoice.png)

[Try the demo](#try-the-demo) · [Quick start](#quick-start) · [Accounts](#accounts) · [Offline sales](#offline-sales) · [Install the app](#install-the-app) · [Daily use](#daily-use) · [Spreadsheet imports](#spreadsheet-imports) · [Supabase](#supabase) · [Deployment](#deployment) · [Development](#development)

## Try the demo

On the separate public demo site, choose **Try demo**. No credentials are required. Switch between the two sample stores, edit stock or enter a sale using product code **S01** in အမေ့ဆိုင်. The receipt is marked **DEMO**.

Each visit runs in memory in the current tab. Demo records never reach the shop API, Supabase or the offline sales queue. **Exit demo** or reload to reset both stores. Use fictional data only. Any files you export remain on your device.

For a local preview, run `npm ci`, `npm run build:demo` and `npx vite preview --config demo/vite.config.mjs`. Open the URL printed by Vite. The production app has its own sign-in screen.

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

## Accounts

| Login | Access | Credential storage |
| --- | --- | --- |
| `SHOP_USER` | အမေ့ဆိုင် workers | Server environment, paired with `SHOP_PASSWORD` |
| `ngwepadaythar` | ငွေပဒေသာ workers | Salted scrypt hash in `amay_second.shop_login` |
| `shopowner` | Both stores | Salted scrypt hash in `amay.shop_login` |

Each store has one shared worker account. The default first-store username `owner` only opens အမေ့ဆိုင်. Use `shopowner` for access to both. The API checks the session on every shop request. Supabase Auth accounts and browser API keys are unnecessary.

### Configure both stores

1. Copy `.env.example` to `.env` if you have no local configuration yet. Set `SHOP_USER` to a distinct worker username and `SHOP_PASSWORD` to a unique secret of at least 12 characters.
2. Leave `SUPABASE_DB_URL` blank for SQLite. For shared hosting, follow [Supabase setup](#supabase) first. **Import existing SQLite data before running either setup command against a new Supabase project.**
3. Run these commands privately from the repository root. Each prompts twice for a hidden password of 12–256 characters.

```sh
npm run setup:second
npm run setup:owner
npm run dev
```

Use different passwords for all three logins. Repeat a setup command only to reset that account's password and revoke its online sessions. Changing `SHOP_USER` or `SHOP_PASSWORD` invalidates all online sessions after restart or redeployment. Keep the first-store username stable because it also identifies that worker's offline cache.

### Switch stores

On a personal device, sign in as `shopowner` and choose **Remember me** for up to 30 days. Otherwise, a browser session cookie has a 12-hour server limit. Both store buttons appear above the connection status. The active store has a green background and a check mark. The app remembers the last selection. Sync pending sales before switching or signing out.

Keep the owner's browser profile separate from workers. An offline device can retain cached access until the session expires or the device reconnects.

## Install the app

Amay Shop can open in its own window with a taskbar or Home Screen icon. Use a regular browser window for installation.

- **Windows** — Open the shop in Microsoft Edge and select **Install app** in the top bar. If prompted, confirm the installation and pin it to the taskbar.
- **iPad** — Open the shop's HTTPS address in Safari, tap **Share → Add to Home Screen**, enable **Open as Web App** if shown, then tap **Add**. Use the menu at the top left to switch screens in portrait mode.

The address `127.0.0.1` always refers to the device you're holding. It only works on a computer running the Node server. To use a laptop and iPad together, first [deploy the server over HTTPS](#deployment) and install from the same HTTPS address on both devices. Keep the database URL on the server.

## Offline sales

Open the installed app online on each device and let the shop load. Choose **Remember me** on a trusted device to reopen offline while the session is valid. Use HTTPS or localhost and a current browser with site storage enabled.

During an outage you can browse cached stock, record new sales, calculate change and view temporary OFF- receipts. Stock reflects this device's pending sales. Keep the app open or reopen it when online for automatic sync and final invoice numbers. If prompted, sign back into the same shop. Review flagged sales under **Pending sales**. Correct stock or product details before retrying. A price override keeps the original sale price. Discard only after reconciling the payment.

Inventory changes, imports and changes to existing sales require a connection. Unsynced sales exist only in that browser profile. Do not clear site data, uninstall or switch site addresses before syncing. Browser storage can be evicted. The app stores an encrypted local copy and its access key on the device while signed in, so use a device passcode.

Open **each store** online once on each device. The service worker caches application assets. IndexedDB holds the encrypted shop snapshot and pending sales for each account and store. If two devices sell the same stock offline, the server checks availability during sync. A unique sale ID prevents duplicate deductions when a request is retried.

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

The browser calls the Node.js API at `/api/shop`. Only the server needs the PostgreSQL connection string. Set `SHOP_USER` and a unique `SHOP_PASSWORD` of at least 12 characters before using Supabase.

1. In Supabase, open **Connect** and copy the **Session pooler** URI on port 5432. This option works on IPv4 networks.
2. Replace the password placeholder with the URL-encoded database password. Set `SUPABASE_DB_URL` in a local `.env` file or your host's secret settings.
3. Choose the setup path below **before starting the server**.

```dotenv
SUPABASE_DB_URL=postgresql://postgres.PROJECT_REF:ENCODED_PASSWORD@POOLER_HOST:5432/postgres
```

### Start a new shop

Run `npm run dev` with the connection string set. The standalone server applies [the schema](supabase-setup.sql) to both `amay` and `amay_second` using the configured database role. The role needs permission to create schemas and manage their objects. Stop the server and [configure the accounts](#configure-both-stores).

Running the SQL file directly initializes only `amay`. Hosted functions expect both schemas to exist.

### Move an existing SQLite shop

> **Important:** Run this one-time import before the first server startup against the target database. The importer refuses to overwrite an initialized shop.

Stop the local server, back up SQLite, and check that `DATABASE_PATH` points to the correct file. Set `SUPABASE_DB_URL` and run

```sh
node --env-file-if-exists=.env --experimental-strip-types server/import.mjs
npm run dev
```

The importer copies the first store’s business data only. It omits login credentials, local sessions and the second SQLite database. Back up both files and plan the second store transfer separately. Spreadsheet imports cover inventory and historical sales only.

Compare product counts, stock balances and invoices with the original database. The SQLite file remains available as a backup. The two databases do not sync.

### Database structure

Select `amay` for အမေ့ဆိုင် or `amay_second` for ငွေပဒေသာ. With SQLite the corresponding files are `DATABASE_PATH` and `DATABASE_PATH` with `.second.sqlite` appended.

| Table | Contents |
| --- | --- |
| `categories` | Main category names and display order |
| `subcategories` | Subcategory names and their parent category IDs |
| `products` | Product codes, names, category links, units, prices, stock, reorder levels and archive status |
| `records` | Customers, invoices with line items, and stock movements stored as JSONB |
| `shop` | Product and invoice counters and the revision used to detect conflicting edits |
| `shop_login` | Salted password verifier for the account listed under [Accounts](#accounts) |
| `web_sessions` | Hashed session identifiers and expiration times |
| `login_limits` | Sign-in attempt counts by hashed network address |

The `catalog_items` view combines the three catalog tables for the app. When upgrading an older Supabase shop, back up the database and stop all app servers first. Startup migrates the old catalog rows and checks their contents before removing the redundant copies.

## Deployment

### Separate the public demo from the shop

Use two Vercel projects connected to the same GitHub repository and production branch (`master`). Keep the existing project and its domain for the live shop. Changing the live address can leave offline sales behind on the original origin.

| Setting | Existing shop | New public demo |
| --- | --- | --- |
| Root Directory | Repository root | `demo` |
| Framework | Vite | Other |
| Environment variables | Production credentials only | None, including shared team secrets |
| Build command | `npm run build` | `cd .. && npm run build:demo` |
| Output Directory | `dist` | `dist` inside the demo root |
| API | Shop and session functions | None |

1. Push the updated source to GitHub when ready. A push to `master` can also redeploy the live shop.
2. In [Vercel New Project](https://vercel.com/new), import the same repository again under a new name such as `amay-store-demo`. Select `demo` as the Root Directory and leave **Include files outside the root directory in the Build Step** enabled for the shared UI and lockfile.
3. Leave command overrides off. [demo/vercel.json](demo/vercel.json) sets the install command (`cd .. && npm ci`), build command, output directory and security headers. Check the new project has no inherited shop secrets before deploying.
4. Verify the demo opens with **Try demo**, has no functions and returns 404 for `/api/session` and `/api/shop`. Publish only the demo address in your portfolio. Check the original shop still requires sign-in.

Separate projects isolate the demo. The live login page remains internet-accessible unless you configure additional [production access protection](https://vercel.com/docs/deployment-protection). Verify the protection covers the production domain and test staff access before enforcing it.

### Vercel via GitHub

1. Back up existing data and run the updated standalone server locally against the intended Supabase project once. Complete [account setup](#configure-both-stores) for any missing logins. Vercel skips schema initialization.
2. Push the project including `api/`, `server/`, `lib/`, `public/`, `supabase-setup.sql` and `vercel.json`. Keep `.env` and `data/` private.
3. [Import the GitHub repository into Vercel](https://vercel.com/new). Use the repository root, the Vite preset and Node.js 24.x. The build command is `npm run build` and the output directory is `dist`.
4. Add `SUPABASE_DB_URL`, `SHOP_USER` and `SHOP_PASSWORD` as **Production** environment variables. Keep production secrets out of previews. Leave `HOST`, `PORT`, `PUBLIC_ORIGIN` and `TRUSTED_PROXY_IP` unset on Vercel.
5. Deploy and open the production HTTPS address in a private browser window. Check that the login page appears and that `/api/shop` returns 401 before sign-in. Sign in on both devices, verify the inventory and install from that same URL.

Vercel runs two API functions with shared PostgreSQL storage. [Function size limits](https://vercel.com/docs/functions/limitations) apply to imports and shop snapshots. Use small import batches and monitor the full shop response size as sales history grows.

### Standalone Node.js hosting

Use a Node.js host with HTTPS. GitHub Pages cannot run the API. Install and build with `npm ci && npm run build`, then start with `npm start`.

| Variable | Default | Purpose |
| --- | --- | --- |
| `HOST` | `127.0.0.1` | Keep the loopback default unless the server is behind a private HTTPS proxy. |
| `PUBLIC_ORIGIN` | Unset | Exact external HTTPS origin without a trailing slash, such as `https://shop.example.com`. |
| `TRUSTED_PROXY_IP` | Unset | IP address of the reverse proxy connecting to Node. Required when setting `PUBLIC_ORIGIN`. |
| `PORT` | `3000` | Use the port assigned by the host. |
| `SHOP_USER` | `owner` | First-store worker username. |
| `SHOP_PASSWORD` | Unset | Required for network access. Use a unique password of at least 12 characters. |
| `DATABASE_PATH` | `./data/shop.sqlite` | SQLite file location. Use a persistent disk on a hosted server. |
| `SUPABASE_DB_URL` | Unset | When set, the server uses PostgreSQL instead of SQLite. |

**Access and backups**

- For a self-hosted HTTPS reverse proxy, set `SHOP_PASSWORD`, `PUBLIC_ORIGIN` and `TRUSTED_PROXY_IP`. Preserve the public Host, overwrite X-Forwarded-Proto with https, and firewall the Node port from the public network.
- The PostgreSQL store limits sign-in attempts to 10 per network address per minute. Configure per-client throttling at your reverse proxy too.
- The Supabase setup requires PostgreSQL 15 or newer. It enables row-level security on the shop tables and denies direct browser access. The server connects as the schema owner, which bypasses row policies. Protect its database credentials and restrict database network access.
- Keep `.env`, database files, backups and customer exports out of Git. Never expose the database URL through a `VITE_` variable.
- For SQLite, stop the server before copying both database files and any accompanying `-wal` and `-shm` files. For Supabase, configure database backups. Spreadsheet exports cover only part of the shop data.
- Active screens check for changes every 30 seconds and on focus. An open form or sale draft pauses automatic replacement. Review any conflicting edits before retrying.

## Development

The interface uses React, TypeScript and Vite. The Node.js server handles validation and persistence. Myanmar fonts are bundled locally under the [font license](public/FONT-LICENSE.txt).

| Path | Responsibility |
| --- | --- |
| [src/](src/) | Screens, invoice printing and spreadsheet controls |
| [src/offline.ts](src/offline.ts) | Device storage, pending receipts and synchronization |
| [server/api.mjs](server/api.mjs) | Session checks, store authorization and shop requests |
| [server/postgres.mjs](server/postgres.mjs) | Schema initialization and transactional PostgreSQL updates |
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

### Manual checks before release

Use a disposable SQLite database with test accounts. Keep production credentials out of the test environment.

- Sign in as each worker. Confirm that the other store is inaccessible and the store buttons are hidden.
- Sign in as the owner, switch stores and reload. Check the sidebar, receipt heading and last selected store.
- Create a test product, disconnect, record a sale and reload. Reconnect and verify that stock decreases once and the temporary receipt receives a final invoice number.
- Sell the same limited stock on another device before reconnecting. Confirm that the conflicting sale remains available for review.
