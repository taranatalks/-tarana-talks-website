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

## Live classes and batches

A **live class** is the page: what is taught, by whom, and its images.
A **batch** is one group within it: days, time, time zone, price, places and enrolment link.

- *Beginner Flute* on Monday, Wednesday and Friday, plus a second group on Saturday: one class with two batches.
- *One-on-One Flute* and *Weekend Flute Workshop*: separate classes, because the page content differs.

Each batch is published separately and can have its own instructor, level and image.
When a class has more than one published batch, visitors choose between them on its page.
Full batches and waiting lists send visitors to WhatsApp instead of the checkout.

## Prices and offers

Open an eBook, a course, or a batch of a live class.

1. **Original price (MRP)** is your regular price.
2. Under **Offer**, switch on **Enable offer** and type the **Offer price**.
3. **Offer runs for**: 1 hour, 2 hours, Custom (1 to 720 hours) or No time limit.
4. **Loop**: on, and the offer starts again by itself after each round. Off, and it runs once.
5. **Break between rounds**: Never, 1 hour, 2 hours, 1 day or Custom.
6. Save. The countdown starts at that moment. The line above the fields says what customers see and when it changes.

During a break customers see and pay the original price, and the countdown is hidden. With **Never** the offer price stays on all the time, so no countdown is shown: a timer that restarts while the price never changes would mislead customers. Changing a label or description does not restart a running countdown. Changing the length does. **Start it again** begins a new round after an offer has ended.

The percentage is worked out for you, rounded down. The website and the checkout always follow the same price. Use an original price you really charge.

## Settings

- **UPI Payment Settings**: QR code, brand mark, UPI ID, UPI number, instructions, and a switch for each.
- **Business Verification**: the Udyam section, your registration details and the certificate (PDF). Customers see the whole certificate, including any address and phone number on it. Replacing or removing it deletes the old file.

When someone pays by UPI, add it under CRM, Direct payments, and choose **Verify** after you see the money. Only then is the product sent. A screenshot is not proof of payment.

## Pages

Under **Pages** you can edit the founder page and the tribute on the eBooks page.

## Details hidden until you confirm them

Some chapter lists, preview pages, timings and the instructor biography were written as examples. Visitors do not see them. On each product, check the box **Hidden until you confirm** on the right: correct the detail, remove its label, and save.

## What customers receive after paying

- **eBook or course**: open it, find Digital Delivery Settings, paste the Google Drive link, switch it on, save.
- **Batch**: open it, find Enrolment & Confirmation Settings. Add how to join and any instructions.
- **Instructor**: add the WhatsApp number and email once. Every batch they teach uses them.
- Choose Preview email to see exactly what the customer gets.
- To send an email again, open CRM & Analytics, then Transactions or Students.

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
