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

Type only in **Meta Ad Spending**, **Direct Payments**, **Follow-ups** and **Reviews** (Status and Reply). A row that cannot be saved says why in its Problem column. You can sort any tab and add your own columns to the right.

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
- **Total net profit** = gross revenue − refunds − total ad spend including GST − Razorpay charges, when they are switched on.
- **Total net profit is before some costs.** Partner payouts, tax and other costs are not recorded.
- Payments made on any other page or payment link are not included.

## Update the Sheet script

In the Sheet: **Extensions > Apps Script**, replace all the code with `google-sheets/Code.gs`, save, then choose **Tarana Talks > Update now**. New columns are added after the existing ones. Your rows, your own columns and your connection stay. Version 5 adds **Purchased Language** to Transactions and Digital Deliveries. Until then the language stands after the eBook name.

## Daily use

- **Sales > Latest purchases** shows who to send products to. Whether each one has been emailed is under Transactions.
- **Needs follow-up** lists failed and unfinished payments. Nothing is ever sent automatically.
- Refund Razorpay payments in Razorpay. For direct payments, send the money yourself, then use **Record refund**.

## For developers

| File | Job |
| --- | --- |
| `supabase/crm.sql` | Tables, access rules, payment rules and reports. Run once after `schema.sql` |
| `supabase/upgrade-offers-and-pages.sql`, then `supabase/upgrade-offer-start-and-documents.sql`, then `supabase/upgrade-repeating-offers.sql`, then `supabase/upgrade-offer-breaks.sql` | Only for a database made before offers, editable pages and documents were added |
| `supabase/crm-upgrade-archive-and-ad-gst.sql`, then `supabase/crm-upgrade-charges.sql` | Only for a database made with the first version of `crm.sql` |
| `supabase/functions/shop/index.ts` | The only public entry point. Deployed with JWT checks off, because it checks signatures, keys and limits itself |
| `src/utils/shop.js`, `src/components/CheckoutDialog.jsx` | Visit tracking and checkout |
| `src/admin/crm/` | The dashboard |
| `google-sheets/Code.gs` | The Sheet |

Rules worth keeping: the price always comes from the database; the browser can never mark an order paid; each Razorpay notice is applied once; a payment that succeeded is never undone by an older notice. A scheduled job calls `/shop/check` every 10 minutes to catch missed notices and refunds.

## Delivery and enrolment

Run `supabase/fulfilment.sql` once, after `crm.sql`.

1. A confirmed payment (a verified Razorpay payment, or a direct payment you verify) sets `orders.paid_at`. A database trigger then makes one delivery, or one student enrolment, and queues one email. Repeated payment notices change nothing.
2. The Google Sheet script asks for waiting emails every 5 minutes and sends them from its Google account. Replies go to contact@taranatalks.com.
3. The result comes back to the dashboard and the Sheet. A failed email is tried 3 times. A failure never changes the payment.

| Setting | Where |
| --- | --- |
| Google Drive links, email text | eBook or course page, Digital Delivery Settings |
| Joining details, confirmation text | Batch page, Enrolment & Confirmation Settings |
| Instructor WhatsApp and email | Instructor page (a batch can have its own) |
| Status, history, send again | CRM > Transactions, CRM > Students |

- Links and contact numbers are in `fulfilment_settings`, which only admins can read. Never put them in product fields or in this repository.
- Both email designs are in `private.compose`, `private.m_page` and the small functions beside them. The preview uses the same code.
- Student IDs (`TT-2026-000001`) and enrolment references (`TT-PAY-2026-000001`) use the year of purchase and are never reused. Test orders have their own numbers, starting with `TEST-`. A reference is not proof of payment.
- Sending again: at least 2 minutes apart, at most 5 a day for each order.
- A personal Gmail account can send to about 100 people a day this way. Waiting emails go out when the limit resets.

### Sending from contact@taranatalks.com

The owner gets an email at contact@taranatalks.com for each partner enquiry, each new class student, and each paid order whose email failed or could not be sent. The address is `notice_email` in `private.settings`. Leave its value empty to stop these emails. They go out after customers' emails, inside the same daily limit.

Emails are sent from contact@taranatalks.com by the `mailer` function, through Hostinger (`smtp.hostinger.com`, port 465). It needs one secret in Supabase: `MAIL_PASSWORD`, the password of that mailbox. If it is missing or stops working, the Google Sheet sends the emails instead. The reason is in `mailer_problem` in `private.settings`. After a password change in Hostinger, update the secret.

As the backup, emails come from the Gmail account that owns the Sheet, named Tarana Talks. To send from contact@ itself, use an email service (such as Resend or Brevo) and add the SPF and DKIM records it gives you at your domain host. Changing only the From name does not authenticate the domain.

## Customer reviews

Run `supabase/reviews.sql` once, after `fulfilment.sql`. Deploy the `shop` function, then update the Sheet script (see above). The script needs one new permission, Google Drive, so open **Extensions > Apps Script**, choose **allowGoogle**, press **Run** and tick every box straight away: until you do, Google stops the automatic updates, including customer emails.

```
Customer's phone          makes photos and video small (about 0.3 MB a photo, at most 9 MB a minute)
   -> shop/review         saves the words, gives each file a signed address valid for 2 hours
   -> review-inbox        a private waiting room in Supabase
   -> Sheet script        moves files to Google Drive > Tarana Talks Reviews > product, every 5 minutes
   -> the copy in Supabase is deleted
```

- The Sheet's **Reviews** tab is the full record. Supabase keeps only the text, which is tiny, so product pages open quickly.
- Files stay private in Drive until the review is approved. Hiding a review makes them private again.
- Google Drive is not made for heavy traffic. If a video is watched very often, Google may pause it for a day. For a video you want to promote, upload it to YouTube.
- A free Google account has 15 GB, shared with Gmail and Photos. That is roughly 1,000 reviews with a full-length video, or many thousands with photos.
- If the waiting files pass 600 MB because the Sheet has stopped, new reviews are accepted without files.

| File | Job |
| --- | --- |
| `supabase/reviews.sql` | Tables, rules, and what visitors may read |
| `supabase/partners.sql` | Partner enquiries: table, form checks, dashboard functions. Run once, after `meta-2.sql` |
| `supabase/notices.sql` | Emails to the owner: partner enquiries, new students, paid orders that were not delivered. Run once, after `partners.sql` |
| `supabase/mailer.sql`, `supabase/functions/mailer` | Sending email from contact@taranatalks.com. Run once, after `notices.sql` |
| `supabase/combos.sql` | Combo offers: `combos`, what each order contained (`order_items`), one email with every link, reports. Run once, after `signin-2.sql`. The `shop` function needs no change. The rule for what can be sold is in `private.combo` and, for the pages, in `src/content/combos.js`: change both together |
| `supabase/languages.sql` | English and Hindi eBooks: `language` on orders, order items and deliveries, links per language in `fulfilment_settings.data.languages`. Run once, after `combos.sql`. The browser sends the choice in `from.language`, the database checks it. The `shop` function needs no change. |
| `src/utils/reviewMedia.js` | Makes photos and videos small, in the browser |
| `src/components/reviews/` | The list and the form |
| `src/admin/Reviews.jsx` | The dashboard page |

## Offers

`price` is the regular price. `offer_price` applies while `offer_on` is true, `offer_starts_at` has passed and `offer_ends_at` is ahead. `public.price_at` decides this on the server when an order is made, so a browser cannot choose its own price. The website uses the same rule, and counts down by the server's clock. If a price changes while a checkout is open, the customer is asked before paying.
