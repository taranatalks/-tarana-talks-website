# Using the dashboard

Open `/admin` on your website, or the small lock beside the copyright line in the footer.
To remove the lock, set `showAdminLink: false` in `src/data/site.js`.

| I want to | Do this |
|---|---|
| Add an eBook, course or class | Choose the section, then **Add**. Only a title and slug are required |
| Put it on the website | **Publish**. **Save draft** keeps it private |
| Take it off the website | **Unpublish**, or use the switch in the list. Nothing is lost |
| See a page before publishing | Save, then **Preview page** |
| Show it on the homepage | Turn on **Featured on the homepage**. The homepage shows the newest four eBooks, four courses and two classes that are featured |
| Change a cover | Open the item, then **Replace** under the image, then save |
| Make a similar product | Use the copy icon in the list. The copy starts as a draft |
| Add a new instrument | **Settings**, then **Add category** |
| Add a teacher | **Instructors**, then **Add instructor** |

## Partner enquiries

Every **Become a Partner** button opens a short form. The answers are saved before WhatsApp is offered, so you have them even if the person never sends the message. Open **Partner Enquiries** in the menu to search, filter, change the status, add notes, open their WhatsApp or download the list as CSV.

- **Continue to WhatsApp** shows whether they pressed that button. It does not prove that a message was sent.
- The same person sending the form again updates one record, as long as its status is New, Contacted or In Discussion. Earlier answers are kept inside it.
- Partners are kept apart from customers. **Also a customer** shows the customer ID when the email or number matches.
- Use **Delete** only when someone asks you to erase their data. Otherwise choose Rejected.

## Free previews

On each eBook, course and live class, open **Free preview**. It appears at the top of the product page.

| Type | What to add |
| --- | --- |
| Images | Sample pages, with captions |
| PDF | Choose a PDF and how many pages are free, up to 20. The PDF never leaves your computer. Only pictures of the free pages are uploaded |
| Video | A YouTube link, Unlisted, with embedding allowed. Add more free videos if you like |
| Text | A sample passage |
| External link | A sample page elsewhere. The link that buyers receive is refused here |

With the switch off, or with nothing added, the page shows no preview at all. A batch with its own intro video shows that one first.

## Banners for courses and live classes

Upload any horizontal image. The whole image is shown in its own shape, with room around it, so there is nothing to resize first. The preview in the form is exactly what the page shows. Under it you can change:

- **How the image fits**: show the whole image (recommended), or fill the frame, which may cut the edges.
- **Image size**: 85% to 100%. New banners start at 88%.
- **Move left or right**, **Move up or down**. With "Fill the frame", these choose which part stays in view.

A batch has its own banner and settings. Without one, it uses the banner of its class.

## Videos from YouTube

- **Course**: open it, find **First free lecture**, paste the YouTube link. It plays at the top of the course page.
- **Batch**: open it, find **Intro video**, paste the YouTube link. Each batch can have its own.

On YouTube set Visibility to **Unlisted**, and keep **Allow embedding** on. Private videos do not play. Anyone who has an unlisted link can share it, so use it for free videos only, never for paid lessons. With no link, the page shows the cover as before.

## Reviews

Customers write reviews on each product page, with up to 4 photos and one video of 90 seconds. Nothing appears until you approve it.

1. Open **Reviews** here, or the **Reviews** tab of the Google Sheet.
2. Choose **Approve** or **Hide**, and add a public reply if you like.
3. Photos and videos of an approved review appear within about 5 minutes, after the Sheet has opened them to visitors.

The customer also chooses the **month they bought it**, which is shown with the review. While you check a review, the dashboard shows that month and the paid order found with the same email, or with the same name when no email was given. After a match by name, press **Give the Verified buyer mark** if you are sure it is the same person. The average stars of approved reviews appear on every card of that product. Older reviews show the month they were written. To stop or start asking for it, use the **Month of purchase** switch at the top of Reviews. It works on the website at once.

**Verified buyer** is worked out for you: the email matches a paid order for that product. Students who paid you before the website existed can also write a review, without the mark. Approve honest critical reviews too. Do not write reviews for customers.

If someone asks to be removed, choose **Delete**. Their words, name and email are erased and their files go to the bin in Google Drive.

## Live classes and batches

A **live class** is the page: what is taught, by whom, and its images.
A **batch** is one group within it: days, time, time zone, price, places and enrolment link.

- *Beginner Flute* on Monday, Wednesday and Friday, plus a second group on Saturday: one class with two batches.
- *One-on-One Flute* and *Weekend Flute Workshop*: separate classes, because the page content differs.

Each batch is published separately and can have its own instructor, level and image.
When a class has more than one published batch, visitors choose between them on its page.
Full batches and waiting lists send visitors to WhatsApp instead of the checkout.

## Combo offers

**Combo Offers** in the menu sells several products together for one price.

1. Press **Create New Combo Offer** and type the name and a short description.
2. Tick two or more products. Today's prices appear by themselves.
3. Type the combo price. The saving and the discount appear below it. The price must be lower than the products cost one by one.
4. The combo picture makes itself from the covers of the products, as floating 3D books and screens. There is nothing to upload. A new cover on a product changes the picture too. A product without a cover shows its name.
5. A repeating countdown is on by itself, for 1 hour, like on the products. Change its length or switch it off under **Countdown and dates**. Dates are optional: with an end date, the countdown runs to that date instead.
6. Press **Activate**. It is on sale at once, on the homepage, in the menu and on its own page.

- **Links.** You never enter links for a combo. The email takes each product's own Google Drive link, as it is at that moment. **What buyers receive** shows whether every product has one. A combo with a missing link is not sold.
- **Prices.** If a product's price or offer changes, the saving on the combo changes too. If the combo stops being cheaper, it goes off sale and the list says why.
- **Changes.** Editing, switching off or deleting a combo never changes past purchases or anyone's access.
- **Deleting.** Deactivate it first. A product inside a combo cannot be deleted until you take it out of the combo.
- **Someone who already has a product.** After they type the email and phone number they bought with, the checkout tells them what they have and what the rest costs. It never lowers a price by itself.
- **Live classes** cannot be part of a combo, because each has its own places, dates and Student IDs.
- **Figures.** CRM & Analytics, then Products, has **Combo performance**. A combo is one purchase there. The products inside count as units, not as revenue.

## Related product

Every eBook, course, live class, batch and combo has a **Related product** box beside its form. Choose one product and save. Only that one appears near the foot of the page, with its own cover, price, offer and buy button.

- **No related product** hides the section. Nothing is ever chosen for you.
- The list holds everything that is published, has a price and can be bought now. A live class needs a published batch with a price and free places.
- If the chosen product goes off sale, the section disappears by itself and returns when it is back on sale. The dashboard tells you.
- A batch shows what you chose on its class, unless you choose something else on the batch.

## Prices and offers

Open an eBook, a course, or a batch of a live class.

1. **Original price (MRP)** is your regular price.
2. Under **Offer**, switch on **Enable offer** and type the **Offer price**.
3. **Offer runs for**: 1 hour, 2 hours, Custom (1 to 720 hours) or No time limit.
4. **Loop**: on, and the countdown starts again with the full time the moment it reaches zero. Off, and the offer runs once.
5. Save. The countdown starts at that moment. The line above the fields says what customers see and when it changes.

A looping offer keeps its price, so customers read "Offer renews in". An offer that runs once reads "Offer ends in", and the original price returns at zero. Changing a label or description does not restart a running countdown, and neither does the loop switch. Changing the length does. **Start it again** runs an offer that has ended once more.

The percentage is worked out for you, rounded down. The website and the checkout always follow the same price. Use an original price you really charge.

## Settings

- **UPI Payment Settings**: QR code, brand mark, UPI ID, UPI number, instructions, and a switch for each.
- **Business Verification**: the Udyam section, your registration details and the certificate (PDF). Customers see the whole certificate, including any address and phone number on it. Replacing or removing it deletes the old file.

When someone pays by UPI, add it under CRM, Direct payments, and choose **Verify** after you see the money. Only then is the product sent. A screenshot is not proof of payment.

## Pages

Under **Pages** you can edit the founder page and the tribute on the eBooks page.

## Details hidden until you confirm them

Some chapter lists, preview pages, timings and the instructor biography were written as examples. Visitors do not see them. On each product, check the box **Hidden until you confirm** on the right: correct the detail, remove its label, and save. The same notice, with a **Show on the page** button, sits above each hidden part of the form. For eBook preview pages the label goes away by itself once every page is your own upload.

## What customers receive after paying

- **eBook**: open it, find **Language & Digital Delivery Settings**, switch on English, Hindi or both, paste a Google Drive link for each, save. See below.
- **Course**: open it, find Digital Delivery Settings, paste the Google Drive link, switch it on, save.
- **Batch**: open it, find Enrolment & Confirmation Settings. Add how to join and any instructions.
- **Instructor**: add the WhatsApp number and email once. Every batch they teach uses them.
- Choose Preview email to see exactly what the customer gets.
- To send an email again, open CRM & Analytics, then Transactions or Students.

## English and Hindi eBooks

**eBooks > the eBook > Language & Digital Delivery Settings.** English and Hindi each have a switch, a **Google Drive delivery link**, optional **delivery instructions**, and its own **free preview**: a switch, a PDF, an optional thumbnail and a Save button.

- Only languages that are On are shown on the product page. With both, the customer has to choose before paying. With one, it is chosen already.
- The chosen language also decides the free preview. A language without one shows "Preview currently unavailable", never the other language's.
- Only pictures of the free pages are uploaded, never the PDF. Choose how many pages are free, up to 20.
- The pages, video or text under **Free preview (English)** are the English preview. An English PDF takes their place.
- A published eBook needs a link for every language that is On. A language that is Off needs none, and its link is kept.
- The buyer is emailed only the link of the version they chose. The language stays on the order and cannot be changed later.
- If you switch a language off while somebody is paying for it, their email waits and you are told. Switch it on again, then use **Transactions > Delivery and email > Send email**.
- In a combo, the customer chooses once. An eBook that exists in one language only is sent in that one, and the page says so.
- For a direct UPI sale you are asked for the language. In the Google Sheet, type it after the name: `Alankaar eBook (Hindi)`.
- Orders from before this change have no language. They were all the English version.

## Photos of people

Choosing a photo under **Instructors**, or on the founder and tribute pages, opens the photo editor.

1. Drag the photo until the face fills the dotted oval. Pinch, scroll or use the slider to zoom.
2. Turn or straighten it if needed. **Reset** goes back to the start.
3. Look at **How it will look**, which uses the website's own frames.
4. Press **Use this photo**, then **Save**. Until you save, the website keeps the old photo.

**Adjust photo** opens the original again, at the position you saved. The original is never changed, so quality is not lost. Instructor and author photos are always circles, because the website shows them that way. The founder photo can be a circle, square, portrait or landscape, and the founder page follows your choice. If two pages use one photo, adjusting it on one does not change the other.

## Images

JPG, PNG or WebP, up to 15 MB. A smaller copy is made for the website and your original is kept.
Images are never stretched. If the shape differs from the frame, the edges are cropped as the
preview shows. Choose **Show the whole image** to avoid cropping.

| Image | Shape | Suggested size |
|---|---|---|
| eBook cover | 3:4 | 1200 x 1600 px |
| Course cover | 16:10 | 1600 x 1000 px |
| Class or batch | 4:3 | 1600 x 1200 px |
| Instructor | 1:1 | 800 x 800 px |

An eBook cover can be shown as a 3D book or exactly as uploaded.
Removing an image from a product leaves it in **Settings > Image library**, where unused images can be deleted.

## Deleting

You are asked to confirm, and told what else is affected. Deleting a class deletes its batches.
An instructor or category that is still in use cannot be deleted until its items use another one.

## Demo mode

Until the backend is connected, `npm run dev` offers a demo dashboard. It has no password, and
everything you change stays in that one browser. **Do not enter real work in it.**

## Policy pages
The refund, delivery, privacy and terms pages are in `src/pages/LegalPage.jsx`. Contact details come from `src/data/site.js`. Fill in `contact.location` there to show a business address in the footer and on the contact page.

## The achievement on the homepage
Open **Pages > Achievement on the homepage** to change the large 3D number, the words below it, or up to three smaller figures. The number takes figures, commas and a plus sign. Add only figures you can prove. The switch at the top hides the section.

## Certificates

**Certificate Management** in the menu. Nothing here happens by itself: you check the student, then you issue.

1. **Issue New Certificate**: fill in the form and press **Generate Certificate**. It is a draft with its own ID. You can still edit or cancel it.
2. Check the preview, then press **Send Certificate** or **Download PDF**. Either one issues it, and its details are locked from then on.
3. **Sent successfully** means the mail server accepted it. **Failed** means the address was refused: press Retry and correct it. **Retry required** means a passing problem: try again later. A retry always uses the same certificate and ID.
4. Open a certificate and use **Certificate status** to make it **Valid**, **Invalid**, **Expired** or **Test** at any time, and back again. Each change is kept in its history. For a wrong detail after issuing, mark it Invalid and issue a new one. To try the system, press **Issue it as a test instead** on a draft: its email subject starts with TEST. **Update to the current design** makes its PDF again with today's design and signature, under the same ID.

**Signature Management** holds the signature, its size and place, who signs, and whether the Udyam number is printed. The number itself is under Settings > Business Verification. The signature picture is kept only in the private database, never in this repository. The words on course and class pages are under **Pages > How to get your certificate**. Anyone can check an ID at /verify-certificate, or by scanning its QR code. It shows Valid, Invalid, Expired, Test or Not Found, with the student's name, the course and the issue date, and never an email or your notes.

Setup: run `supabase/certificates.sql` and then `supabase/certificates-2.sql` once, after `review-month-switch.sql`, and deploy the function `certificates` with JWT checking off (it checks the admin itself). It uses the mailbox secrets of `mailer`.
