# Tarana Talks website, version 1.1

A React and Vite frontend. Products are managed in a private dashboard that connects to Supabase. Payments are not processed by the site.

## Install and run

You need [Node.js](https://nodejs.org) 22.12 or newer.

```bash
npm install
npm run dev
```

Open the address shown in the terminal, usually http://localhost:5173.

| Command | What it does |
|---|---|
| `npm run dev` | Runs the site while you edit |
| `npm run build` | Creates the finished website in `dist/` |
| `npm run preview` | Shows the finished build on your computer |

On GitHub the live site is built for you: see the README in the main folder. `dist/` also works on any other static host. Every page gets its own HTML file, so direct links work without special server settings.

## Managing products

Products, classes, instructors and images are managed at `/admin`, not in the code.

- [Using the dashboard](docs/ADMIN-GUIDE.md)
- [Connecting the backend](docs/BACKEND-SETUP.md): sign-in, permanent saving and image storage
- [How it is built](docs/ARCHITECTURE.md): data, templates and adding fields

Without a backend, visitors see the starter catalogue in `src/content/seed.json`, and `npm run dev` offers a demo dashboard that saves in your browser only. The sign-in form switches on when the backend is connected.

## Before you launch

1. Connect the backend.
2. In the dashboard, work through **To finish** on the Overview page.
3. Add your WhatsApp number, domain, email and social links in `src/data/site.js`.
4. Replace the draft Privacy Policy and Terms in `src/pages/LegalPage.jsx`.
5. Set `showSampleLabels` to `false` in `src/data/site.js`.

### Update the WhatsApp number

In `src/data/site.js`, with country code and digits only:

```js
whatsapp: { number: '919876543210', ... }
```

Every WhatsApp button uses this. While it is empty, the buttons open WhatsApp with the message filled in and the visitor chooses a chat.

### Show testimonials

Add genuine quotes to `src/data/testimonials.js`. The homepage section appears once there is at least one.

## Project structure

```
public/assets/       Logos, 3D renders and starter images
docs/                Guides
supabase/            Database, access rules and starter data
scripts/             Page files for search engines, and seed.sql
src/
  admin/             The dashboard, loaded only at /admin
  content/           Data model, storage and starter catalogue
  components/        Navbar, footer, buttons, cards, filters and more
  templates/         Page templates, their sections and section order
  pages/             Homepage, listing pages, partner page, legal pages
  data/              Site settings and fixed choices
  styles/            tokens.css holds colours, type, spacing and shape
  utils/             Links, prices, page titles
```

## Design system

Colours, type sizes, spacing and shadows are in `src/styles/tokens.css`. The large curve on one corner of cards and buttons comes from the flag in the logo. The script typeface (WindSong) is used through the `Script` component, for one short word at a time.

The instruments are pre-rendered 3D images. They move in layers with the pointer, so the site has depth without loading a 3D engine.

## Not built yet

Checkout and file delivery, course video hosting, learner accounts and seat counting. Purchase buttons open each product's payment link, or a notice while it is empty.
