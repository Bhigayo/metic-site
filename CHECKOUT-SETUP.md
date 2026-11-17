# Turning on checkout and the admin

About 30 minutes, once. Everything here is in **test mode**: fake cards, no real money. When you're happy, switch Stripe to live mode (step 7).

You need: a Stripe account, a free Supabase account, and this project on your laptop.

**Keep these private:** the Stripe secret key (`sk_...`), the webhook secret (`whsec_...`) and the Supabase secret/service_role key. They never go in the code, on GitHub, or in a chat. You only type them into the terminal commands below. The Supabase **publishable** (or anon) key and the project address are fine to be public.

---

## 1. Make the database (Supabase)

1. supabase.com → **New project**, call it `metic`. Region: London.
2. Open **SQL Editor** → New query → paste all of `db/schema.sql` → **Run**.
3. New query → paste `db/seed.sql` → **Run**.
4. **Table Editor → stock**: put in your real numbers for each size. The seed puts 5 of everything as a placeholder.
5. **Project Settings → API keys**. Note the **Project URL** and the **publishable key** (or the older "anon" key).

## 2. Get Stripe test keys

Stripe Dashboard → turn on **Test mode** (top right) → **Developers → API keys**. Note the **Secret key** (`sk_test_...`).

## 3. Put the server functions online

In PowerShell, inside the project folder, one line at a time. Replace the parts in `<>`.

```
npx supabase login
npx supabase link --project-ref <your project ref, the part before .supabase.co>
npx supabase functions deploy create-checkout --no-verify-jwt
npx supabase functions deploy stripe-webhook --no-verify-jwt
npx supabase secrets set SITE_URL=https://meticapparel.com
npx supabase secrets set STRIPE_SECRET_KEY=<sk_test_...>
```

For testing on your laptop first, use `SITE_URL=http://localhost:5173` instead, and change it back before going live.

## 4. Tell Stripe where to send payments news

Stripe → **Developers → Webhooks → Add endpoint**:

- **URL:** `https://<your project ref>.supabase.co/functions/v1/stripe-webhook`
- **Events:** `checkout.session.completed`, `checkout.session.expired`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`

Save, then copy its **Signing secret** (`whsec_...`) and run:

```
npx supabase secrets set STRIPE_WEBHOOK_SECRET=<whsec_...>
```

Also in Stripe: **Settings → Customer emails → Successful payments: on**, so customers get a receipt.

## 5. Connect the website

**On your laptop:** make a file called `.env.local` in the project folder (it's ignored by git, so it never gets uploaded):

```
VITE_SUPABASE_URL=https://<your project ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<your publishable key>
```

Then `npm run dev`. The bag button now says **Checkout · £…** instead of "Checkout (demo)".

**On GitHub:** repo → **Settings → Secrets and variables → Actions → Variables tab** → add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` with the same values. Use **Variables**, not Secrets: these two are public anyway. Push to `main` to redeploy.

## 6. Test it

1. Add something to the bag → **Checkout**.
2. On Stripe's page use card `4242 4242 4242 4242`, any future date, any CVC, any UK postcode.
3. You land on the thank-you page with an order number (starting at 1001).
4. Check Supabase → **Table Editor → orders**: the order is there, and **stock** went down.
5. Start a checkout and close the tab without paying: after 30 minutes the stock comes back by itself.

## 7. Set up your admin

The admin lives at **meticapparel.com/#/admin** (or `localhost:5173/#/admin` on your laptop). Only accounts on the admins list can get in.

1. Supabase → **Authentication → Users → Add user → Create new user**: your email and a strong password, tick **Auto Confirm User**.
2. **SQL Editor** → run this with your email:

   ```
   insert into public.admins (user_id) select id from auth.users where email = 'you@example.com';
   ```

3. **Authentication → Sign In / Providers → turn off "Allow new users to sign up"**. Nobody else can make an account, so nobody else can even try to become an admin.
4. Open `#/admin` and sign in. On your phone, use **Add to Home Screen** so it opens like an app.

In the admin:

- **Orders:** to pack → mark packed → add a tracking number → mark shipped → tap **Email "it's on its way"** to send the customer a ready-written email from your own mail app. Refunds are done in Stripe first, then you mark the order refunded under **More**.
- **Stock:** + and − per size (saves by itself), change a price, or hide a product.
- **Members:** everyone who joined the club, numbered in join order. **Export CSV** for email campaigns.
- **Settings:** the drop countdown, the password page switch, its headline and message, and the shop password you share with members before a drop. While the shop is locked, nobody can buy without the password; the server checks it, not just the page.

## Updates to an existing database

If you set up Supabase before a new feature arrived, run its file from `db/migrations/` once in **SQL Editor**. Each one is safe to run twice.

- `002-countdown.sql`: the drop countdown
- `003-popup-till.sql`: the pop-up till (in-person sales from the same stock)

## 8. Go live

1. Stripe: switch off Test mode, finish account activation, and get the live secret key (`sk_live_...`).
2. Run `npx supabase secrets set STRIPE_SECRET_KEY=<sk_live_...>`.
3. Make a new webhook endpoint in live mode (same URL and events) and set its `whsec_` with `npx supabase secrets set STRIPE_WEBHOOK_SECRET=<...>`.
4. Make sure `SITE_URL` is `https://meticapparel.com`.

## Good to know

- **Shipping prices:** set in `supabase/functions/_shared/checkout.ts`. They're placeholders (Tracked 48 £3.95, Tracked 24 £5.50, UK only). After changing them, run the `create-checkout` deploy line again.
- **Discount codes:** make them in Stripe → **Product catalogue → Coupons**. Customers type them on the payment page.
- **Prices:** come from the `products` table, in pence (3000 = £30). The site shows the database price, so keep `catalogue.ts` in step for the demo mode.
- **Orders:** for now you see them in Supabase (orders and order_items tables) and in Stripe → Payments. The admin page with your orders list comes next.
- **An order with `needs_attention` ticked** means someone paid after their 30-minute hold ran out. The stock was taken anyway, but check you actually have the piece before shipping.
