# Metic website

Metic's own site, off Shopify. The design mixes Club 1984's clarity (white page, centred wordmark, thin colour line, plain product grid) with Wales Bonner's storytelling (serif type, editorial spreads, each collection told as a story).

## Pages

| Address | What it is |
| --- | --- |
| `#/` | Home: series hero, intro, new in, series story, manifesto banner, all series |
| `#/shop` | All products, filter by series, sort |
| `#/products/<name>` | Product page: photos, sizes, add to bag, details, fit, shipping |
| `#/series` and `#/series/<name>` | Every World Series as a chapter, with its own colour and pieces |
| `#/world` | The manifesto |
| `#/shipping` | Shipping and returns |
| `#/join` | Join the club: get a numbered member card |

The bag slides out from the side and is remembered in the browser.

## Membership cards

Anyone can join the club with a first name and email (`#/join`, the home page, the footer, or the password page while the shop is locked). They get a Metic member card with their name, a member number, the series and the date they joined. The card tilts as you move over it.

**Save card for your story** makes a 1080 × 1920 image in the series colour. On a phone it opens the share sheet, so it can go straight to Instagram or Photos; on a computer it downloads.

For now the member is saved on that device only, and the number comes from their email. With the backend, members go into your admin as a proper email list and get numbers in the order they joined (0001, 0002…).

## The series colour

Each World Series has a colour (`src/series.ts`). The **live** series sets the thin line across the top of the whole site. Series 02 is electric blue. Each series page shows its own colour.

**To launch a new series:** fill in its block in `src/series.ts`, set it to `"live"`, set the old one to `"archived"`, and give its products `series: "03"` in `src/catalogue.ts`.

## Change things

- **Products:** `src/catalogue.ts`. Photos go in `public/img/`. Add a size to `soldOut: ["M"]` to mark it sold out.
- **Series stories:** `src/series.ts`.
- **Password page, shipping and returns wording, Instagram, contact email:** `src/config.ts`.
- **Password page on or off:** once Supabase is connected, use the admin (Settings). Before that, `locked: true` or `false` in `src/config.ts` (demo password: `password`).

## Check before going live

- **Shipping and returns text:** it's a placeholder (`src/config.ts`). Put in your real dispatch times, prices and returns rules.
- **Product descriptions and series stories:** written as a starting point. Edit them in your own voice.
- **Instagram link and contact email:** in `src/config.ts`.
- **Photos:** cut from screenshots of the old site, so they're low resolution. Replace them with your originals using the same file names.

## Run it (PowerShell, one line at a time)

```
npm install
npm run dev
```

## Put it online

1. Make a GitHub repo (e.g. `metic-site`), upload everything except `node_modules`, and push to `main`.
2. In the repo: Settings → Pages → Source: **GitHub Actions**.
3. Custom domain: in Settings → Pages, enter `meticapparel.com`. Then, at the company you bought the domain from, add the DNS records GitHub shows you.

## Checkout

Payments go through Stripe's own checkout page: card, Apple Pay and Google Pay. Prices and stock live in a Supabase database, so nobody can change a price from their browser, and stock is held for 30 minutes while someone pays. Orders are numbered from 1001.

Until it's connected, the site runs in **demo mode**: "Checkout (demo)" shows the thank-you page without taking payment. **To turn it on, follow `CHECKOUT-SETUP.md`.**

| Where | What |
| --- | --- |
| `db/schema.sql`, `db/seed.sql` | The database: products, stock, held stock, orders |
| `supabase/functions/create-checkout` | Holds the stock and opens Stripe's payment page |
| `supabase/functions/stripe-webhook` | Turns a payment into an order, or gives stock back if they didn't pay |
| `supabase/functions/_shared/checkout.ts` | Shipping prices and countries |
| `src/shop-api.ts`, `src/Checkout.tsx` | Live prices and stock, checkout button, thank-you page |

## Drop countdown

Set a drop time in the admin (**Settings → Drop countdown**). The password page then shows a live scoreboard counting down, with **Add to calendar**. At that moment the shop opens by itself: the page walks visitors in, and the server starts accepting orders. You don't need to be online. Members with the shop password can still get in early.

## Admin

Your back office at `#/admin`, made for your phone: **Orders** (pack, ship, tracking, "on its way" email), **Stock** (sizes, prices, hide a product), **Members** (join order, CSV export) and **Settings** (password page switch, its text, the shop password). Only you can sign in. Setup is in `CHECKOUT-SETUP.md`, step 7.

Without Supabase connected, `#/admin` opens a demo with sample orders so you can try it.

## Pop-up till

A till for selling in person at `#/till` (there's a **Pop-up till** link in the admin). Made for an iPad or phone on the table. Sign in with your admin account.

- **Tap to sell:** tap a piece, tap the size. It shows how many are left in each size.
- **Scan to sell:** **Scan** uses the iPad or phone camera. A USB or Bluetooth barcode scanner works too: just scan, no button needed.
- **Pay:** **Card** for your card reader (SumUp, Square or similar: take the money on the reader, then press *Payment approved*). **Cash** has quick amounts and works out the change.
- **Same stock as the website.** Every sale comes off the stock straight away, so you can't sell the same piece twice online and in person. Sales appear in the admin under **Orders → Pop-up**.
- **Today:** takings split into card and cash (count the cash tin against it), every sale, and refunds (which put the stock back).
- It needs a connection. A phone hotspot is fine. If the signal drops mid-sale, press the button again: it's never counted twice.

### Barcode labels

**Labels** (`#/till/labels`) prints a barcode sticker for every piece in every size: name, size, price and barcode. It starts with one label per piece in stock, and you can change the counts. It prints on A4 sheets of 21 labels (63.5 × 38.1 mm, like Avery L7160). Print at 100% (actual size), not "fit to page". On a part-used sheet, skip the labels already used.

The numbers start with 2, which is the range set aside for a shop's own use. They're free, never change, and only mean something to this till. If a shop ever stocks Metic, they'll want official GS1 UK barcodes.

Without Supabase connected, the till runs as a practice till with stock saved in that browser.

Once Supabase is connected:

- **The lock is real.** The server refuses checkout without the password.
- **Members are real.** Numbers go 0001, 0002… in the order people join, and the list lives in your admin.

In demo mode the password only hides the page, and members are saved on the visitor's own device.
