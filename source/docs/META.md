# Meta Pixel and Conversions API

Dashboard: **Settings > Marketing Integrations**. No code or file needs editing to connect, change or remove it.

## Setting it up

1. **Create a Pixel.** Meta Events Manager > Connect data > Web. Name it "Tarana Talks". Use a new one, not a Pixel from another website.
2. **Copy its ID** (Settings, "Dataset ID" or "Pixel ID") into step 1.
3. **Create the token.** Same Pixel > Settings > Conversions API > Set up manually > Generate access token. Paste it into step 2. Never send it to anyone.
4. **Test.** Pixel > Test events > copy the server code. Paste it into step 3 and press **Connect and test**. "ConnectionTest" should appear in Events Manager.
5. **Full test, before going live.** Under Test mode, add a second, test-only Pixel and its token. Take the test code from that Pixel. Turn on both test switches, buy a product with Razorpay test mode, and compare Events Manager with the delivery log. Then turn both off.
6. **Go live.** Step 4: turn on the Pixel and the Conversions API.

To replace a token choose Replace. To revoke one, choose Disconnect here and remove it in Meta as well.

## When each event is sent

| Event | Trigger | Browser | Server | Event ID |
| --- | --- | --- | --- | --- |
| PageView | Any public page opens | Yes | Yes | random, made in the browser |
| ViewContent | A product page opens | Yes | Yes | random, made in the browser |
| Search | 1.5 seconds after typing stops on a listing page | Yes | Yes | random, made in the browser |
| Lead | Contact details sent, and no online payment was possible | Yes | Yes | `lead_<enquiry id>` |
| InitiateCheckout | The Razorpay window opens (not the Buy click) | Yes | Yes | `checkout_<order id>` |
| Purchase | The order becomes paid, confirmed by Razorpay | Yes, after the server has confirmed it, if the buyer is still on the page | Yes, always first | `purchase_<order id>` |

AddPaymentInfo is not sent. Razorpay's window does not tell the website reliably when payment details are entered.
Not sent to Meta: Buy clicks, closed or abandoned checkouts, failed payments, refunds, direct UPI payments confirmed by hand, your own visits while signed in, and everything else in the CRM.

## Permission and purchases

**Settings, Meta, Visitor choice** decides what visitors see. With **Show a notice**, one line at the foot of the page says that visits are shared with Meta. It asks nothing, tracking is on, and the cross only closes the line. Visitors can refuse under **Ad choices**. With **Ask first**, nothing is sent before the visitor allows it, in the question or with the optional tick in the checkout form. Purchases of people who refused, or were asked and did not answer, are listed as Skipped. In Meta's **Test events**, look for the event under both Browser and Server.

## How it works

- `src/utils/meta.js` is the only place in the browser that talks to Meta. It loads nothing until Meta is connected and the visitor has allowed it.
- `public.meta_events` holds one row for each event. Its unique key (name, event_id, test) makes repeats harmless.
- The trigger `meta` on `orders` writes the Purchase row when `paid_at` is first set. Only a verified payment sets it. The trigger catches its own errors, so it cannot undo a payment.
- The `shop` function sends waiting rows after it has answered the customer. The 10-minute check sends what is left. Temporary problems and wrong tokens are retried with growing gaps for up to 7 days, which is Meta's limit. An event Meta calls faulty is marked Failed.
- Tokens are in Supabase Vault. Only `shop_meta_keys` reads them, and only the server role may call it. The dashboard gets the last four characters.
- `private.meta_context` keeps the IP address, browser type, `_fbp` and `_fbc` of a visit, apart from the log, for 30 days.

## What Meta receives about a person

Email, phone, first name and last name (hashed on the server, once), a hashed visitor and customer number, `_fbp`, `_fbc`, IP address and browser type. City, state, postcode and country are not collected, so they are not sent. Nothing is made up.

## Product IDs

Set on each product under **Meta advertising > Product ID for Meta**: `alankaar-ebook`, `raag-ebook`, `basic-flute-course`, `advanced-flute-course`, `live-flute-batch`. A new product without one uses its page address, so set it before advertising the product. A catalogue in Meta must use the same IDs.

## If something looks wrong

- **Error, code 190:** the token was revoked or has expired. Paste a new one. Waiting events then go out by themselves.
- **Few events:** visitors who choose "Do not allow" are not sent. They show under "Not allowed".
- **Sent, but not in Ads Manager:** sent means Meta received it. Meta decides whether it belongs to an ad.

Meta removes copies for 48 hours only. A server event that the Pixel has already reported is therefore never sent later than that.

Database: `supabase/meta.sql`, run once after `reviews.sql`, then `supabase/meta-2.sql`. The Graph API version is one constant, `META`, in `supabase/functions/shop/index.ts`. Meta retires versions after about two years.
