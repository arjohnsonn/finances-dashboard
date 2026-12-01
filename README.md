# Chase CSV Dashboard

A private, local dashboard for Chase account activity. Drop in the CSV files you download from Chase and get a full report of your account: balance over time, cash flow, spending by category and merchant, detected subscriptions, and a searchable transaction ledger. Everything runs in your browser and nothing is uploaded.

![Overview with balance over time and period totals](docs/screenshots/overview.png)

> The screenshots use generated sample data from [`sample/chase-checking-sample.csv`](sample/chase-checking-sample.csv), not a real account.

## Features

- **Balance over time** built from Chase's running balance, with the low and high points and any pending charges
- **Period totals** for money in, money out, net and average spending per day, compared with the previous period
- **Cash flow by month**, with money in above the line and money out below it
- **Subscription detector** that finds charges repeating at a steady interval and shows monthly and yearly cost, the next expected charge, a 12-month charge history, price increases, possible yearly plans and subscriptions that have ended
- **Spending by category and merchant**, where selecting a category filters the transaction list
- **Money in by source**, spending by day of the week (using the purchase date, not the posting date) and the largest purchases
- **Transaction ledger** with search, category and direction filters, sorting and paging
- **Overlapping exports are merged**, so importing several files never counts a transaction twice, and pending charges are replaced once they post
- **Date ranges** of 1M, 3M, 6M, YTD, 1Y and all time, or a single statement month
- **Liquid glass interface** with refractive glass on the floating controls and frosted glass panels

### Subscriptions

![Subscription detector with active, possible and ended subscriptions](docs/screenshots/subscriptions.png)

### Cash flow and highlights

![Monthly cash flow chart and written highlights](docs/screenshots/cash-flow.png)

### Spending

![Spending by category and top merchants](docs/screenshots/spending.png)

### Transactions

![Transaction ledger with filters](docs/screenshots/transactions.png)

### Import

![Import screen](docs/screenshots/import.png)

## Getting started

Requires Node 20 or newer and pnpm.

```bash
pnpm install
pnpm dev
```

Open the URL Vite prints, then drop your Chase CSV files onto the page. To try it without your own data, import `sample/chase-checking-sample.csv`.

## Exporting from Chase

1. On chase.com, open the account and use the download icon above your transactions
2. Pick the spreadsheet (CSV) file type and the dates you want
3. Add older exports too. Overlapping dates are merged, so nothing counts twice

Supported formats:

| Account | Columns |
| --- | --- |
| Checking | `Details, Posting Date, Description, Amount, Type, Balance, Check or Slip #` |
| Credit card | `Transaction Date, Post Date, Description, Category, Type, Amount, Memo` |

Checking exports are the most tested. Credit card exports follow Chase's column layout but have had less real-world testing.

## Privacy

- Files are parsed in the browser. There is no server and your data is never sent anywhere
- Imported files are kept in the browser's local storage until you remove them from the files menu
- `.gitignore` excludes every `*.csv` outside `sample/`, so exports in the project folder are never committed

## How it works

- **Merging:** transactions are matched on date, amount, running balance and description. Identical rows count as many times as they appear in any single file, never more
- **Categories:** assigned from merchant names and Chase's transaction types. Transfers between your own accounts and investment deposits are left out of the totals. Payments to a Chase credit card count as money out, unless that card's CSV is imported too, in which case the card's purchases are counted instead
- **Subscriptions:** a charge is a subscription once the same merchant charges a similar amount at least three times at a steady weekly, monthly, quarterly or yearly interval. Subscription and software services charged twice at a steady interval are listed as possible, which catches yearly plans
- **Weekdays:** Chase only posts on business days, so the day-of-week breakdown uses the purchase date printed in card descriptions

## Personal categorization rules

To fix categories for merchants specific to you, copy `src/lib/personal-rules.example.ts` to `src/lib/personal-rules.ts` and add your own brands and keywords. They are checked before the built-in rules, and the file is git-ignored so it stays on your machine.

## Scripts

| Command | What it does |
| --- | --- |
| `pnpm dev` | Start the development server |
| `pnpm build` | Type-check and build for production |
| `pnpm lint` | Lint with oxlint |
| `pnpm sample` | Regenerate the sample CSV in `sample/` |

## Built with

React, Vite, Tailwind CSS, [shadcn/ui](https://ui.shadcn.com) on Base UI, liquid glass components from [glasscn](https://glasscn-components.vercel.app), Recharts, PapaParse and IBM Plex.

Not affiliated with or endorsed by JPMorgan Chase & Co.
