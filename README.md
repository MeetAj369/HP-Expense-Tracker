# HP Personal Expense Tracker

[![Live App](https://img.shields.io/badge/Live_App-HP_Personal_Expense_Tracker-059669?style=for-the-badge&logo=googlechrome&logoColor=white)](https://meetaj369.github.io/HP-Expense-Tracker/)

**HP Personal Expense Tracker** is a modern, full-stack personal finance web application designed around one principle: **understand your money in seconds**.

> **Live Web App**: [https://meetaj369.github.io/HP-Expense-Tracker/](https://meetaj369.github.io/HP-Expense-Tracker/)

---

## Core Capabilities

- **Instant Transaction Entry & Smart Parsing**: One-line quick entry (`"₹595 fuel UPI Shell pump"`), multi-wallet transfers, custom categories, payment methods, and interactive bill splitting (`Paid / Pending`).
- **Multi-Wallet Accounting**: Unified balance tracking across bank accounts, UPI wallets, cash, and credit cards with atomic balance updates.
- **Fixed Bills & Subscriptions**: Monthly normalized recurring obligations, 30-day upcoming due queue with 1-tap recording, and annual subscription reality check.
- **Budgets, Savings Goals & Analytics**: Category budgets with alert thresholds, milestone goal tracking, What-If spending projections, and annual financial statements with CSV/JSON/PDF export.
- **Adaptive Light & Dark Branding**: Full `System`, `Light`, and `Dark` theme support across the UI and brand identity, plus custom logo studio controls in Settings.

---

## Architecture

- **Frontend**: React 19, Vite 6, Tailwind CSS v4, React Router 7, Chart.js 4, Lucide Icons, Service Worker (`sw.js`) & Web Manifest
- **Backend**: Node.js, Express, Zod validation, JWT Authentication, BCrypt, Helmet, Rate Limiting
- **Database**: MongoDB + Mongoose 8 (supports external `MONGODB_URI` or automatic local embedded MongoDB persistence)
- **Cloud Deploy**: Blueprint included via [`render.yaml`](render.yaml)

---

## Local Development

```bash
# 1. Install dependencies (root, server, client)
npm run install:all

# 2. Configure optional environment variables in server/.env (see server/.env.example)

# 3. Start development servers (API :5000 + Vite :5173)
npm run dev

# Or build & serve production bundle:
npm run build
npm start
```
