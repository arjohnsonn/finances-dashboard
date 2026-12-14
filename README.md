# Finances

A private finance dashboard built on [Plaid](https://plaid.com). Connect your bank accounts once and it keeps your balances and transactions on your computer, or in your own database when you host it on Vercel behind a password. It forecasts the next 90 days, splits every paycheck into taxes, an emergency fund and savings, and tracks the federal tax you'll owe. The spending report covers your cash flow, categories, merchants and subscriptions.

It estimates federal tax for 1099 income with no withholding. If your employer withholds taxes, turn that on and it leaves taxes out.

![Overview with accounts, the 90-day forecast and the next paycheck](docs/screenshots/overview.png)

> The screenshots use generated sample data (`pnpm dev:sample`), not a real account.

## Features

- **Accounts:** checking, savings and credit card balances from every connected bank, with card utilization and net cash (cash minus card debt and pending charges)
- **90-day forecast:** expected checking and savings day by day, built from your pay schedule, recurring bills, your tax bill on April 15 and your recent everyday spending. Each paycheck's set-aside moves to savings and the tax comes out of savings. It includes a likely range for checking based on how much your weekly spending and hours vary, and a table of every upcoming event. Select **Cut back** to plan spending less each month in categories like dining or shopping, and the forecast uses the lower daily spending
- **Next paycheck:** when it lands, how much to set aside for each bucket, and how much is safe to spend until then after the card balance, pending charges and bills due first
- **Hourly pay:** enter your hourly rate, the hours you work a week (one number or a range) and your overtime rules, and the forecast, taxes and plan use that instead of your recent paychecks
- **Paycheck plan:** a percent or a fixed dollar amount of each paycheck for taxes and an emergency fund, plus up to six buckets of your own such as savings, and an emergency fund target in months of spending
- **Recent paychecks:** whether each paycheck's set-aside actually reached your savings account before the next one arrived. You choose which deposits count as pay
- **Taxes:** federal tax on your pay so far for single, married filing jointly or head of household, split into self-employment and income tax, IRS payments found in your transactions with the tax year each counts toward, and what you'll owe on April 15. If your employer withholds taxes, the dashboard skips all of this
- **Savings coverage:** your savings balance split into money held for taxes, the emergency fund and other savings, with progress toward the emergency fund goal
- **Credit:** your FICO 8 score from the Experian app, age of your oldest card, hard inquiries in the last 12 months, Chase 5/24 and the next thing to do. Each card shows its projected balance on the next three statement closing dates against a 1 to 9% utilization target, and warns when the balance two days before closing is over 10%. Planned applications are checked against 5/24, hard inquiries in the 6 months before, a pre-approval or offer condition you tick, whether your usual spending covers the bonus's minimum spend, and that at least one card reports a balance. Marking a card approved adds it, its hard inquiry and its minimum-spend tracker. Reminders can repeat monthly and stop once the application they lead to is ready
- **Copy for AI:** copies a summary of your accounts, forecast, next paycheck, plan, taxes, savings, 12 months of spending, subscriptions and credit, plus your transactions for none, the last 3 months, the last 12 months or all time, so you can paste it into ChatGPT or Claude and ask questions there. It goes only to your clipboard. The app sends it nowhere
- **Spending report:** balances over time for all accounts or the ones you pick, cash flow by month, spending by category and merchant, subscriptions, money in by source, the largest purchases and a searchable transaction ledger, over 1M, 3M, 6M, YTD, 1Y, all time or a single month

![Paycheck plan, recent paychecks, taxes and savings](docs/screenshots/plan.png)

![Spending report with balances and period totals](docs/screenshots/spending.png)

## Setup

Requires Node 20 or newer and pnpm.

### 1. Plaid keys

1. In the [Plaid Dashboard](https://dashboard.plaid.com), get Production access with the Transactions product
2. Fill in the application profile and company information. Some banks need Plaid's security questionnaire completed before they connect in Production. Chase is one, and large banks such as Chase and Capital One can take a few days to enable OAuth access after that
3. Copy your client ID and Production secret into `.env.local` in the project folder:

```
PLAID_CLIENT_ID=your-client-id
PLAID_SECRET=your-production-secret
PLAID_ENV=production
```

Use `PLAID_ENV=sandbox` with your Sandbox secret to try Plaid's test banks instead. `.env.local` is git-ignored.

### 2. Run it

```bash
pnpm install
pnpm dev
```

Open the URL Vite prints and select **Connect a bank**. You log in to the bank inside Plaid's window, so this app never sees your bank password. Connect each bank you use and pick the checking, savings and credit card accounts to include.

Plaid pulls up to 24 months of history. Older transactions can take a few minutes to arrive, so the dashboard shows a banner until history is complete. Select **Sync now** after a few minutes to get the rest.

### 3. Check your pay and plan

1. Under **Recent paychecks**, open **Pay sources** and tick only the deposits that are pay. Plaid's income categories pick them automatically, but check them
2. Under **Taxes**, select **Edit**. If your employer withholds taxes from your pay, tick that box and skip the next step. Otherwise pick your filing status and enter your business expenses and any other deductions, such as a capital loss carryover
3. Under **Paycheck plan**, select **Edit** and set how much of each paycheck to set aside for taxes. Ask a tax professional for your own numbers

### 4. Add it to your phone

Run locally, the dashboard lives on your computer, so your phone reaches it through [Tailscale](https://tailscale.com), which keeps it private to your own devices.

1. In the Tailscale admin console, open **DNS** and turn on **HTTPS Certificates**
2. On your computer, with `pnpm dev` running on port 5173, run `tailscale serve --bg 5173`. It prints your dashboard's address, like `https://your-computer.your-tailnet.ts.net`
3. On your iPhone, turn on Tailscale, open that address in Safari, tap **Share**, then **Add to Home Screen**

The app only works while the computer is awake and `pnpm dev` is running. To stop sharing it, run `tailscale serve --https=443 off`. Never use `tailscale funnel` for this, which would put your finances on the public internet. If you host it on Vercel, skip this and add your Vercel address to the home screen instead.

### 5. Host it on Vercel

Hosted, the API runs as a Vercel Function, your data lives in Postgres with the Plaid access tokens encrypted (AES-256-GCM), and you sign in with Google. Only the Google accounts you list can get in. `vercel.json` already sets the build.

1. Import the GitHub repo in Vercel, or use the project that's already connected to it
2. Under **Storage**, create a Neon Postgres database and connect it to the project, which sets `DATABASE_URL`
3. In the [Google Cloud Console](https://console.cloud.google.com), create a project, then open **Google Auth Platform**:
   - Under **Branding**, fill in the app name and your email. Under **Audience**, choose **External**, then publish the app. Sign-in only asks for your email address, so Google doesn't need to review it
   - Under **Clients**, create a **Web application** client. Add `https://your-app.vercel.app/api/auth/google/callback` under **Authorized redirect URIs**, using your site's address, and copy the client ID and secret
4. Under **Settings → Environment Variables** in Vercel, add these for Production and mark the secrets as Sensitive:

| Variable | Value |
| --- | --- |
| `PLAID_CLIENT_ID`, `PLAID_SECRET`, `PLAID_ENV` | Same as `.env.local` |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | From the Google client you created |
| `ALLOWED_EMAILS` | The Google accounts that may sign in, separated by commas |
| `SESSION_SECRET` | Output of `openssl rand -base64 32` |
| `TOKEN_KEY` | Output of `openssl rand -base64 32`. Keep a copy: changing it makes the stored bank tokens unreadable |
| `PLAID_REDIRECT_URI` | Optional, for bank logins on phones: your site's address, such as `https://your-app.vercel.app/`, also added under **Allowed redirect URIs** in the Plaid Dashboard |

5. Copy your existing data up. Put `DATABASE_URL` (from the database's page in Vercel) and the same `TOKEN_KEY` in `.env.production.local`, run `pnpm db:import`, then delete that file. Add `--replace` to overwrite data that's already there
6. Redeploy, open the site and select **Continue with Google**

If any required variable is missing, the site shows which one and serves no data. Removing an address from `ALLOWED_EMAILS` and redeploying signs that account out everywhere, and changing `SESSION_SECRET` signs everyone out. Your local copy and the hosted one use the same Plaid connections, so removing a bank in either revokes it for both.

## Syncing

The dashboard syncs when you open it if the last sync was over an hour ago, when you select **Sync**, and right after you connect or reconnect a bank. There are no webhooks and nothing runs in the background.

If a bank needs you to log in again, a banner shows which one with a **Reconnect** button. The accounts menu lists every connection with its sync status and lets you remove one, which also revokes its access at Plaid.

## Privacy

- A small server runs inside the Vite dev server and is the only thing that talks to Plaid. It only answers requests from this computer and blocks requests from other sites. With `tailscale serve`, Tailscale forwards your devices' requests from this computer, so every device signed in to your tailnet can open the dashboard, sync and remove banks
- Plaid access tokens and your synced accounts, transactions and plan are stored in `data/finances.json`, readable only by your user (`0600`). The access tokens are not encrypted, so keep the folder private. `data/` is git-ignored
- Access tokens never reach the browser
- Change where the data file lives with `FINANCES_DATA_FILE=/path/to/finances.json` in `.env.local`
- Hosted on Vercel, the API accepts requests from anywhere but answers only with a session cookie (HttpOnly, Secure, SameSite=Strict, 30 days) from signing in with a Google account on `ALLOWED_EMAILS`, and still blocks requests from other sites. Sign-in uses Google's authorization code flow with PKCE and a one-time state, and the site sends a Content Security Policy that only allows its own code and Plaid Link. Access tokens are encrypted in the database with `TOKEN_KEY`

## How it works

- **Signs:** money in is positive and money out is negative, the reverse of Plaid's convention
- **Transfers:** money moving between your own accounts (checking to savings, card payments) is matched by amount and date and left out of spending and income totals
- **Categories:** Plaid's detailed categories are mapped to the dashboard's own, with merchant names and keywords for the ones Plaid leaves as general
- **Balance history:** Plaid only gives current balances, so past balances are rebuilt backward from today using posted transactions. A transfer between two accounts you're viewing is left out, since the two sides often post a day apart
- **Pay schedule:** a pay source with a steady gap, such as weekly, every two weeks or monthly, is projected forward at its typical amount. Irregular pay is averaged per day in the forecast
- **Forecast:** checking starts at your checking balance minus the card balance and pending charges, and savings at your savings balance. Projected pay lands in checking and your paycheck plan's set-aside moves to savings the same day. Checking then pays recurring bills from the subscription detector and your average daily spending over the last 90 days (taxes and subscriptions excluded). The year's tax comes out of savings on April 15, and out of checking for any part savings can't cover. Monthly cuts you set with **Cut back** come off that daily average, each capped at what you actually spend in that category
- **Taxes:** federal tax on 1099 pay for your filing status. Married filing jointly counts only the pay this dashboard sees, so the estimate runs low if your spouse earns too. Self-employment tax is 15.3% of 92.35% of your profit (pay minus business expenses). Income tax applies the IRS brackets after half the self-employment tax, your other deductions, the standard deduction and the 20% qualified business income deduction. State income tax isn't included. The rules cover 2026 and 2027; later years use the latest rules and the panel says so until `src/lib/federal-tax.ts` is updated
- **Tax payments:** the dashboard assumes you pay each year's tax in one payment on April 15 of the next year, so the amount due is the tax on the whole year's pay, including paychecks still expected before December 31, minus IRS payments already made. A payment made January through April counts toward the year before. Switch any payment to the other year in the Taxes panel. Skipping the quarterly estimated payments can add an IRS underpayment penalty, which isn't included
- **Hourly pay:** each week's pay is your rate times your hours, with hours past the overtime limit paid at the overtime rate. A paycheck covers as many weeks as the time between your paychecks. With a range of hours, the forecast uses the average and widens its likely range by how much a paycheck can vary
- **Savings coverage:** your savings balance covers taxes owed first, then the emergency fund up to its target, then other savings
- **Withheld taxes:** with **My employer withholds taxes from my pay** ticked, there's no tax estimate, no April 15 payment in the forecast, no money held for taxes in savings and no Taxes bucket in the paycheck plan. Your Taxes bucket setting is kept for if you turn it back off
- **Credit projections:** a card is matched to a Plaid credit account by its last 4 digits. The limit comes from Plaid, or from the card if Plaid doesn't send one. The next statement balance is today's balance plus pending charges and the card's average daily purchases over the last 90 days, minus the autopay of the last statement on its due date. Each statement after that is paid in full by autopay. Utilization is measured against the total limit of all your cards. Reminders only appear in the dashboard; nothing is sent to your phone or email
- **Subscriptions:** a charge is a subscription once the same merchant charges a similar amount at least three times at a steady interval

## Personal categorization rules

To fix categories for merchants specific to you, copy `src/lib/personal-rules.example.ts` to `src/lib/personal-rules.ts` and add your own brands and keywords. They are checked before the built-in rules, and the file is git-ignored so it stays on your machine.

## Sample data

`pnpm dev:sample` generates 14 months of made-up transactions for a checking account, a credit card and a savings account in `sample/finances.json` and opens the dashboard on them. Sample mode never contacts Plaid: Sync and Connect explain that it's sample data, and removing a connection only deletes it from the sample file.

## Scripts

| Command | What it does |
| --- | --- |
| `pnpm dev` | Start the dashboard with your Plaid data |
| `pnpm dev:sample` | Start the dashboard on generated sample data |
| `pnpm build` | Type-check and build for production |
| `pnpm preview` | Serve the production build, with the same local server |
| `pnpm build:vercel` | Build the site and the API function for Vercel into `.vercel/output` |
| `pnpm db:import` | Copy `data/finances.json` into the hosted database |
| `pnpm lint` | Lint with oxlint |
| `pnpm sample` | Regenerate `sample/finances.json` |

## Built with

React, Vite, Tailwind CSS, [shadcn/ui](https://ui.shadcn.com) on Base UI, liquid glass components from [glasscn](https://glasscn-components.vercel.app), Recharts, the Plaid Node SDK, react-plaid-link and IBM Plex.

Not affiliated with or endorsed by Plaid, JPMorgan Chase & Co. or Capital One. This is not tax or financial advice.
