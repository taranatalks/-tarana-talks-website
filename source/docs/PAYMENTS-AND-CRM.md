# Payments, CRM and the Google Sheet

## How it fits together

```
Website  ->  shop function (Supabase)  ->  Razorpay
                    |      ^------ signed notices (webhook)
                    v
            Supabase database  ->  CRM & Analytics (admins only)
                    ^
                    |  every 5 minutes, started by the Sheet
              Google Sheet (Apps Script)
```

Supabase records every payment first, so a purchase never waits for Google. If the Sheet cannot be reached, records wait and arrive on the next update. The Sheet is the business record you read and share. The script asks for updates itself, so there is no public Google web address to protect.

## Connect Razorpay

Do this in **Test Mode** first. Keys go into Supabase > Edge Functions > Secrets. Never put a secret in a chat, email, this repository or the website.

| Secret name | Where it comes from |
| --- | --- |
| `RAZORPAY_TEST_KEY_ID`, `RAZORPAY_TEST_KEY_SECRET` | Razorpay in Test Mode > Account & Settings > API Keys |
| `RAZORPAY_LIVE_KEY_ID`, `RAZORPAY_LIVE_KEY_SECRET` | The same page in Live Mode |
| `RAZORPAY_WEBHOOK_SECRET` | A long password you make up. Type the same one in Razorpay's webhook form |

Generating a new live key in Razorpay replaces the old one. If another page uses the current live key, use that same key here instead of regenerating it.

Webhook address: `https://agouciguenpntsvtlbfp.supabase.co/functions/v1/shop/webhook`
Events: `payment.authorized`, `payment.captured`, `payment.failed`, `refund.processed`. Test Mode and Live Mode each need their own webhook, with the same secret.

Then, in the dashboard under **CRM & Analytics > Connections**:

1. Wait up to 10 minutes for the ticks to appear.
2. Turn on **Test checkout in this browser** and buy something on the website. No real money moves.
3. Check that the order appears, then refund it in Razorpay (Test Mode) and check that the refund appears.
4. Add the live keys and the live webhook, then choose **Start taking real payments**.

## Connect the Google Sheet

1. Signed in as taranatalkspersonal@gmail.com, create a blank Google Sheet named **Tarana Talks — Master CRM & Business Analytics**.
2. **Extensions > Apps Script**. Delete what is there, paste all of `google-sheets/Code.gs`, and save.
3. Reload the Sheet. A **Tarana Talks** menu appears.
4. In the dashboard: **CRM & Analytics > Connections > Create Sheet key**, then copy it.
5. In the Sheet: **Tarana Talks > Connect**. Google asks for permission the first time. Then choose Connect again and paste the key.

Type only in **Meta Ad Spending**, **Direct Payments** and **Follow-ups**. A row that cannot be saved says why in its Problem column. You can sort any tab and add your own columns to the right.

## Remove and restore transactions

A transaction is one order, with all its payment attempts. Removing one **archives** it. It leaves every figure in the dashboard and the Sheet's totals, but the record stays in Supabase and in the Sheet with **Record Status: Archived**. Nothing is sent to Razorpay, so it is never a refund.

- **One:** CRM & Analytics > Transactions > **Remove from active CRM**, then choose a reason.
- **The latest few:** **Remove Latest Transactions**, type how many, check the list, choose a reason, confirm. The newest are found by creation time and order ID, not by Sheet row.
- **Restore:** open **Archived**, search or tick the ones you want, then **Restore**.

The customer and their other purchases are not touched. Page visits still count, because they really happened. A payment still in progress cannot be archived. If an archived, unpaid order is paid later, it comes back by itself, so real money is never hidden. Real and test transactions are archived separately, whichever you are looking at.

## Meta advertising spend and GST

There is one record of ad spend. You can add to it in three places: a product's own page, CRM & Analytics > Advertising, or the **Meta Ad Spending** tab of the Sheet. They all show the same entries, so nothing is counted twice. Add each amount once.

Choose what you are entering:

- **Total paid, GST included.** Spend = total ÷ 1.18, and GST is the rest. ₹1,000 becomes ₹847.46 + ₹152.54.
- **Ad spend only, without GST.** GST = amount × 18%, added on top. ₹1,000 becomes a total of ₹1,180.

In the Sheet, type in either amount column. Add a new entry for each new amount. Every edit is kept in the entry's History, and removed entries can be restored.

## Razorpay charges

The switch **Subtract Razorpay charges (2.5% + GST)** is at the top of the CRM reports. One click subtracts them, another adds them back. It covers every Razorpay payment in the period, not direct UPI. The charge is 2.5% of the amount plus 18% GST on that, so ₹499 costs ₹14.73. Razorpay keeps its charge on refunded payments, so refunds do not reduce it.

If only some payments were free during an offer, leave the switch on and choose **Mark as free** beside those under Transactions.

## What the numbers mean

- **Revenue** counts only money Razorpay confirms as received, and direct payments you verified.
- **Purchases and revenue** use the payment date. **Checkouts** use the date they started. Days follow India time.
- **Customer funnel** counts each browser once, by the furthest stage reached. Someone using two devices counts twice.
- **Abandoned** means no activity for 30 minutes, after checking with Razorpay. This includes people who chose a bank or app but never approved the payment. A later payment changes it to successful.
- **ROAS** = revenue from Meta ads ÷ total ad spend including GST. A purchase belongs to an ad when the buyer arrived in that browser through an ad link within 30 days. If no ad visit or sale was recorded in the period, it uses all sales instead and says **Blended**.
- **CPA** = total ad spend including GST ÷ purchases from Meta ads.
- **Net revenue after ad spend** = gross revenue − refunds − total ad spend including GST − Razorpay charges, when they are switched on.
- **Net revenue after ad spend is not profit.** Partner payouts, tax and other costs are not recorded.
- Payments made on any other page or payment link are not included.

## Update the Sheet script

In the Sheet: **Extensions > Apps Script**, replace all the code with `google-sheets/Code.gs`, save, then choose **Tarana Talks > Update now**. New columns are added after the existing ones. Your rows, your own columns and your connection stay.

## Daily use

- **Sales > Latest purchases** shows who to send products to. The site does not deliver files itself.
- **Needs follow-up** lists failed and unfinished payments. Nothing is ever sent automatically.
- Refund Razorpay payments in Razorpay. For direct payments, send the money yourself, then use **Record refund**.

## For developers

| File | Job |
| --- | --- |
| `supabase/crm.sql` | Tables, access rules, payment rules and reports. Run once after `schema.sql` |
| `supabase/crm-upgrade-archive-and-ad-gst.sql`, then `supabase/crm-upgrade-charges.sql` | Only for a database made with the first version of `crm.sql` |
| `supabase/functions/shop/index.ts` | The only public entry point. Deployed with JWT checks off, because it checks signatures, keys and limits itself |
| `src/utils/shop.js`, `src/components/CheckoutDialog.jsx` | Visit tracking and checkout |
| `src/admin/crm/` | The dashboard |
| `google-sheets/Code.gs` | The Sheet |

Rules worth keeping: the price always comes from the database; the browser can never mark an order paid; each Razorpay notice is applied once; a payment that succeeded is never undone by an older notice. A scheduled job calls `/shop/check` every 10 minutes to catch missed notices and refunds.
