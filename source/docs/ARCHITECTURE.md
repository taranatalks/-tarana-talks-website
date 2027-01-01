# How the content system works

```
Dashboard (src/admin)                          Public pages
  forms from schemas.js                          listings, templates, featured, related, filters
        |                                              ^
        v                                              |
  storage interface  ----------------------->  resolve.js  (ids become names, people, images)
   |- demoRepository      this browser only
   |- supabaseRepository  database, sign-in, files
```

## Where things are

| File | Purpose |
|---|---|
| `src/content/model.js` | Collections, how they relate, and which fields are database columns |
| `src/content/resolve.js` | Turns records into what pages show, and leaves out drafts |
| `src/content/ContentProvider.jsx` | Loads the catalogue and shares it with every page |
| `src/content/repositories/` | The two storage versions. Both offer `loadAll`, `save`, `remove`, `uploadImage`, `removeImage` |
| `src/content/seed.json` | Starter catalogue. Used only until a backend is connected |
| `src/admin/schemas.js` | Every dashboard form |
| `src/admin/validate.js` | Rules that stop a save, and the "To finish" suggestions |
| `src/templates/layouts.js` | Section order for each page type |
| `src/templates/sections/index.jsx` | The sections themselves |
| `supabase/schema.sql` | Tables, access rules and storage |

## Data

`categories`, `instructors` and `media` are shared. `ebooks`, `courses` and `liveClasses` point to them by id. `batches` belong to a live class. Every record has a unique id, and slugs are unique within their type.

Fields used for filtering, linking or money are real database columns. Everything else about a product is kept in one flexible `details` column, so new page content does not need a database change.

## Changing the templates (next stage)

**Reorder or remove a section:** edit its list in `layouts.js`. Every page of that type changes.

**Add a field and show it:**

1. Add one line to the form in `schemas.js`.
2. Write a section in `templates/sections/index.jsx` that uses `item.yourField`.
3. Place its key in `layouts.js`.

A section with no content leaves itself out, so older products keep working.

## Status

| | Feature |
|---|---|
| **Working now** | Public pages driven by shared data. Templates, filters, featured, related product. All dashboard screens: add, edit, duplicate, delete, publish, feature, reorder, preview, validation |
| **Demo data only** | Saving and image uploads before a backend is connected. Kept in one browser, with no sign-in |
| **Needs your Supabase project** | Sign-in, permanent saving, permanent images, changes visible to all visitors. The code and database rules are written and tested locally against the real schema, but not yet against a live Supabase project |
| **Not built** | File delivery, learner accounts, seat counting, more than one admin role |

## Known limits

- The public site loads the whole published catalogue at once. That is fine for hundreds of products. With thousands, add server-side paging in `publicApi.js`.
- If two admins edit the same item at once, the last save wins.
- Image links inside eBook previews are checked by the dashboard, not by the database.
- The WhatsApp number, social links and legal text are still in the code (`src/data/site.js`, `src/pages/LegalPage.jsx`).

## Combo offers

A combo (`combos`) stores product ids and a price, nothing about the products. `src/content/combos.js` works out the saving and whether it can be sold; the server does the same at checkout. A purchase is one order, with a fixed copy of its products in `order_items`. Its picture is drawn in the browser from the products' covers: `src/content/comboLayout.js` decides where each one stands, `src/components/ComboCover.jsx` draws it. No image is stored.

## Related product

`relatedId` on a product holds one product id, saved in its `details`. `src/content/related.js` lists what can be bought, across every type in `productTypes`, and finds the chosen one. `src/templates/RelatedProduct.jsx` draws it. A new product type needs only its entry in `productTypes`, with `kind` and `buy`.

## Photos of people

An image field with `person` in `schemas.js` opens `src/admin/PhotoEditor.jsx`. The maths and drawing are in `src/admin/crop.js`, shared by the editor, its previews and the saved file. Each adjustment makes a new `media` row that points to the same original, and `photoCrop` beside the photo holds the position and the id of the picture it belongs to.

## Product pages

- `templates/DetailLayout.jsx` holds the order every product shares: title, video or cover, price, facts, sections, reviews, questions, the related product.
- The bar at the foot of the screen appears only when no element marked `data-buy` is in view.
- `components/VideoPlayer.jsx` shows your cover first. YouTube loads only after a click.
- The standard lines for "Choose something else if you want" and "How it works" are in `data/taxonomy.js`.

## Banners and purchase buttons

- `components/Banner.jsx` is the large picture on course and class pages. `utils/banner.js` holds the defaults (`coverFit`, `coverScale`, `coverX`, `coverY`) and their limits. The dashboard uses the same component as its preview.
- What appears behind it depends on `kind`: the lines of a music staff for courses, rings of sound for live classes. eBooks keep their notes rising from the ground (`Book3D.jsx`).
- `components/CoverImage.jsx` shows the same images on cards and video covers.
- `components/BuyFx.jsx` is the finish on buttons that lead to payment. Use `<Button buy>`. It is decoration only, with no script. Never use it on ordinary links.
- Styles for all of this are in `styles/banner.css`. Only transform and opacity move, only on screen, and nothing moves for visitors who ask for less motion.

## Visual scenes and motion

- `HeroScene`, `PartnerScene` and `Book3D` use pre-rendered images and CSS, not a 3D engine. `hooks/useMotion.js` runs their movement only while they are on screen, and never with reduced motion.
- `src/data/heroScene.json` and `partnerScene.json` place each layer, in percent.
- `pages` holds one record each for `founder`, `payment-help` and `tribute`.
- `content/resolve.js` hides details still marked as examples, and works out the current price.
- The build puts a copy of the published catalogue in each page, so the first screen does not wait for the database.

## Speed: how a page reaches a phone

- **Finished pages.** After `vite build`, `scripts/generate-static-pages.mjs` draws every published page to HTML (through `src/entry-server.jsx`) with the catalogue of that moment inside it. The page can be read before any script arrives; React then takes it over (`src/main.jsx`). A product added later opens through `404.html` until the next build.
- **Always the present price.** Once the page has settled it asks the database for the current catalogue, in one request (`supabase/catalogue.sql`). Prices with an end time stay hidden for the moment until the real clock is known. The amount charged is always worked out by the server.
- **Pictures.** `scripts/make-images.mjs` makes smaller copies at build time, and `pic()` in `src/utils/images.js` lets the phone choose. Give `sizes` the width the picture really has on the page. Uploads need no special size. The copies are AVIF, and the largest has the width of the original, so nothing on a page comes from storage elsewhere. A browser without AVIF falls back to the original through the small script in `index.html`. Two places that show the same picture on one page should ask for the same size, or it is downloaded twice. Copies of unchanged pictures are taken over from the last build (`assets/m/made.json`).
- **Kept on the device.** `public/sw.js` keeps finished pages and the site's own files, because GitHub Pages lets a browser keep them for ten minutes only and its server in India often has to fetch them from abroad (300 ms for each file). A kept page opens at once and is renewed in the background, so an update shows on the opening after next at the latest. Prices always come fresh from the database. The dashboard, the database, payments and other addresses are never kept. To switch it off for everyone, publish a `sw.js` with only `self.registration.unregister()`.
- **Ahead of the tap.** `src/utils/ahead.js` fetches the other pages' small files in a quiet moment, and starts pictures two screens early. Not for visitors who save data.
- **Early taps.** A button tapped before the script has arrived is remembered and pressed as soon as the page is live.
- **One file per page.** `src/routes.jsx` gives each page its own script, asked for together with the main one. Small parts most pages share are named in `src/parts.js`. A new page needs a line in `routes.jsx` and in `pageFile` in `generate-static-pages.mjs`.
- **Styles inside the page.** `scripts/first-styles.mjs` puts the rules a page uses into its HTML, so it shows without waiting for the stylesheet, which follows at the end.
- **Windows** (checkout, partner form) use `lateWindow` in `src/utils/late.jsx`: fetched early, open at once, and say so if they take a moment.
- **Formatters** (`Intl...`) are slow to make on a phone. Make one once, never inside something that draws.
- **Fonts** in `src/fonts` are cut to the letters the site uses. Any other letter comes from the full font, which loads only when it is needed.
- Anything drawn on the server must not depend on the visitor (time, screen size, storage) in its first render. Use `now()` from `src/utils/time.js`, never `Date.now()`, in what a page shows.
- Leaving the editor with unsaved work is guarded by `src/admin/useLeaveGuard.js`.
