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

## What the numbers mean

- **Revenue** counts only money Razorpay confirms as received, and direct payments you verified.
- **Purchases and revenue** use the payment date. **Checkouts** use the date they started. Days follow India time.
- **Customer funnel** counts each browser once, by the furthest stage reached. Someone using two devices counts twice.
- **Abandoned** means no activity for 30 minutes, after checking with Razorpay. This includes people who chose a bank or app but never approved the payment. A later payment changes it to successful.
- **ROAS** = revenue from Meta ads ÷ ad spend. **CPA** = ad spend ÷ purchases from Meta ads. A purchase belongs to an ad when the buyer arrived in that browser through an ad link within 30 days.
- **Net revenue after ad spend is not profit.** Partner payouts, tax and other costs are not recorded.
- Payments made on any other page or payment link are not included.

## Daily use

- **Sales > Latest purchases** shows who to send products to. The site does not deliver files itself.
- **Needs follow-up** lists failed and unfinished payments. Nothing is ever sent automatically.
- Refund Razorpay payments in Razorpay. For direct payments, send the money yourself, then use **Record refund**.

## For developers

| File | Job |
| --- | --- |
| `supabase/crm.sql` | Tables, access rules, payment rules and reports. Run once after `schema.sql` |
| `supabase/functions/shop/index.ts` | The only public entry point. Deployed with JWT checks off, because it checks signatures, keys and limits itself |
| `src/utils/shop.js`, `src/components/CheckoutDialog.jsx` | Visit tracking and checkout |
| `src/admin/crm/` | The dashboard |
| `google-sheets/Code.gs` | The Sheet |

Rules worth keeping: the price always comes from the database; the browser can never mark an order paid; each Razorpay notice is applied once; a payment that succeeded is never undone by an older notice. A scheduled job calls `/shop/check` every 10 minutes to catch missed notices and refunds.
