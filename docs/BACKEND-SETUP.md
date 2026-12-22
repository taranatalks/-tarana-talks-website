# Connecting the backend

The dashboard needs a server for sign-in, saving and images. The website is ready for
[Supabase](https://supabase.com), which provides a database, sign-in and file storage.
Your website files can stay on the host they are on now.

## Set it up

1. **Create a project** at supabase.com. Choose the region nearest your visitors.
2. **Create the tables.** In the SQL editor, run `supabase/schema.sql`, then `supabase/seed.sql` for the starter catalogue.
3. **Close public sign-up.** In the Authentication settings, turn off new user sign-ups.
4. **Create your admin account.** Under Authentication > Users, add a user with your email and a long, unique password. Then run this in the SQL editor with your email:

   ```sql
   insert into public.admins (user_id)
   select id from auth.users where email = 'you@example.com';
   ```

5. **Connect the website.** Copy `.env.example` to `.env.local` and fill in the project URL and the *publishable* key from the project's API key settings. On your host or in GitHub Actions, set the same two values as build variables.
6. **Build and publish** with `npm run build`.

Sign in at `/admin`, change one description, and check it in a private window.

To change your password later, use Authentication > Users in Supabase. To remove an admin, delete their row from `public.admins`.

## What keeps it secure

- Your password is checked by Supabase. It is not in the website's code or settings.
- The publishable key is visible in the browser by design. It only identifies the project.
- Database rules decide access. Visitors can read published items only. Every change requires an account listed in `admins`, which nobody can edit through the website.
- Hiding `/admin` is a convenience. Someone who finds it still cannot see drafts or change anything.
- **Never** put a key that starts with `sb_secret_`, or the `service_role` key, in the website. The build stops if it finds an `sb_secret_` key.
- Instructor profiles, categories and image files can be seen by anyone with their link as soon as they are saved, because the public pages use them. Drafts of products stay private, but do not upload confidential images.

## Hosting

GitHub Pages only serves files. It cannot check a password, write to a database or store uploads. With Supabase connected, those jobs run on Supabase and GitHub Pages only delivers the website, so it works technically.

Two limits remain:

- GitHub's [published limits](https://docs.github.com/pages/getting-started-with-github-pages/github-pages-limits) say Pages is not intended or allowed as free hosting for an online business or e-commerce site. For selling, plan a move to a static host that permits commercial use. The same `dist/` folder works on any of them. Check each plan's terms.
- A product added after the last build opens normally for visitors, but its first load is served through `404.html`. Search engines may skip it and shared links show no title or picture until the next build. Build again after adding products. `docs/examples/deploy-github-pages.yml` does this daily.

## Costs to expect

Check [Supabase pricing](https://supabase.com/pricing) before you decide. When this was written (December 2026), the free plan included 500 MB of database and 1 GB of files, but paused projects after a week without activity. A paused project means empty listings on your website, so use a paid plan (from $25 a month) once you sell through it.

## Backups

**Settings > Download catalogue backup** saves the catalogue as a file. It does not include the images. Paid Supabase plans add automatic database backups.
