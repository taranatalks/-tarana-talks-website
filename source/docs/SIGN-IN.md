# Signing in to the dashboard

Everyone who may use the dashboard signs in on the same page, `/admin`, with their own email and password. Whoever is in `public.admins` has full access. There are no lesser roles.

| | Without the PIN | With the Permanent Login PIN |
|---|---|---|
| Lasts | Until the browser is closed, 12 hours at most | Until Logout |
| The browser holds | A random key in the memory of the open tabs | A random key in a cookie no script can read (`HttpOnly`, `Secure`) |
| After a reload | Continues. The key is handed over inside the same tab, and is refused if time has passed | Continues |
| In a private window, or with cookies blocked | The same | Becomes a visit, and the dashboard says so |

- **Code:** `supabase/functions/signin` (deploy with JWT checking off), `supabase/signin.sql`, then `supabase/signin-2.sql`, and `src/content/repositories/session.js`.
- **The server decides.** `public.is_admin()` guards every private read and change. It needs an open row in `private.logins`, so Logout works at once, everywhere that key was used. A database trigger stops a visit from being turned into a permanent sign-in.
- **SameSite.** The website and Supabase have different addresses, so the cookie needs `SameSite=None`. The function refuses requests from any other website instead. A server under `taranatalks.com` would allow `SameSite=Strict`.
- **Guessing.** Five wrong PINs lock the PIN for that person for up to 15 minutes. Fifteen sign-in attempts from one address do the same for that address.
- A cookie lasts 400 days at most, which is the browsers' own limit. Every use starts it again.

## Change the PIN

Only a bcrypt hash is stored. Never put the PIN in a file. In Supabase, SQL Editor, run this with the new PIN, then clear the editor:

```sql
insert into private.login_pin (hash) values (extensions.crypt('NEW PIN', extensions.gen_salt('bf', 12)))
on conflict (one) do update set hash = excluded.hash, changed_at = now();
```

Devices already signed in stay signed in. To sign everyone out, for example after losing a phone:

```sql
update private.logins set ended_at = now(), refresh_token = null, access_token = null where ended_at is null;
```
