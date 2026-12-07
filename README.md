# HP Personal Expense Tracker — WealthPulse (MERN + Offline PWA)

[![Live Demo](https://img.shields.io/badge/Live_PWA_Demo-HP_Expense_Tracker-059669?style=for-the-badge&logo=googlechrome&logoColor=white)](https://meetaj369.github.io/HP-Expense-Tracker/)

Modern, responsive, offline-capable **MERN Stack Progressive Web App** personal finance platform built at `M:\Projects\HP Expense-Tracker`.

> **Live Web App (GitHub Pages PWA)**: [https://meetaj369.github.io/HP-Expense-Tracker/](https://meetaj369.github.io/HP-Expense-Tracker/)  
> **Full-Stack Cloud Deploy**: Ready for 1-click deployment via [`render.yaml`](render.yaml) + MongoDB Atlas.  
> Legacy PHP/MySQL v1 & v2 source files are preserved safely in `_legacy_php/`.

---

## Tech Stack

- **Frontend / PWA**: React 19, Vite 6, Tailwind CSS v4, React Router 7, Chart.js 4, Lucide Icons, Custom Service Worker (`sw.js`) & Standalone Web Manifest (`manifest.webmanifest`)
- **Backend**: Node.js, Express 4, Zod validation, JWT Authentication, BCrypt, Helmet, Rate Limiting
- **Database**: MongoDB + Mongoose 8 (connects to `MONGODB_URI` Atlas/local `mongod`, OR boots persistent embedded MongoDB in `server/.mongodb-data` zero-config out of the box!)

---

## Standout Features

1. **Zero-Friction Quick Entry + 1-Line Smart Parser**:
   - Auto-focused oversized Amount field, `+100 / +500 / +1000` chips, Category & Payment pills, `Today / Yesterday` quick selectors, **Save & add another**, and 1-line parser (`"₹595 fuel UPI Shell pump"` → Fill).
   - Global **`Ctrl + K` / `⌘ + K` Command Palette** to jump anywhere, switch themes, or quick-log.
2. **Theme-Adaptive Brand Logo Studio (`System` / `Light` / `Dark`)**:
   - Upload separate Light & Dark logos OR a single auto-adaptive logo inside **Settings → Custom Logo & Theme Studio**, or replace `client/public/brand/logo-light.svg` & `client/public/brand/logo-dark.svg`.
   - Follows OS `prefers-color-scheme` automatically (`System`) or lets users manually switch `Light` / `Dark`.
3. **Complete Wealth Workspace**:
   - **Dashboard**: Spent-this-month budget progress, Today & Fixed/month cards, Total Liquid Balance, **WealthPulse Score (0–100)**, **Safe-to-Spend Daily**, 1-tap Upcoming Payments (`Record` → `✓ Recorded`), and Smart Insights.
   - **History**: Date-grouped ledger with daily subtotals, live search, filters, CSV export, and interactive **Split Bill** tracking (`Paid / Pending`).
   - **Fixed Bills & Subscriptions**: Monthly normalized commitment calculator, Next 30 Days due queue, Subscriptions annual reality check, and pause/resume switches.
   - **Stats, Deep Analytics & Reports**: Monthly `< Month Year >` charts, **What-If Month-End Budget Simulator**, weekday spend averages, top merchants, 12-month YTD table, JSON backup/restore, v1 `data.csv` importer, and printable PDF statements.
4. **Offline-First Installable PWA**:
   - Installable on Android, iOS & Desktop (`manifest.webmanifest`), caches app shell via `sw.js`, and queues offline transactions automatically until back online.

---

## Quick Start

```bash
# 1. Install dependencies (root, server, client)
npm run install:all

# 2. Optional: configure server/.env with your MONGODB_URI (or leave blank for embedded persistent MongoDB)

# 3. Seed demo & user accounts (also auto-runs on first server start)
npm run seed

# 4. Run development mode (Express API :5000 + Vite PWA :5173)
npm run dev

# Or run production build & single-server host:
npm run build
npm start
```

### Seeded Accounts
- **Live Demo (1-Click button on Login)**: `hp@demo.com` / `demo123`
- **Primary Account**: `meetaj036900@gmail.com` / `meet123`
