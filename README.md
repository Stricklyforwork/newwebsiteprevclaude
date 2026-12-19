# New Website Preview

A website presentation and sales platform for agencies. Paste a client's website URL, wrap it in an interactive sales experience, and send it.

## What is in this build

### Connect checkout

- Pricing setup has a Checkout box: paste payment links from your own Stripe, PayPal (PayPal.Me), HighLevel Payments or any other checkout. Money goes straight to the agency.
- After the customer accepts, the thank-you screen shows Pay now with the amount due (the deposit when they pay part now) and one button per link. PayPal.Me links get the amount filled in. Other checkouts show the amount to enter.
- Opening a checkout and "I've paid" are recorded. Orders has a From preview links list with Not paid, Opened checkout, Customer says paid and Paid, plus Mark paid and Undo.
- `preview_responses` gains `paid_at`, `paid_amount` and `paid_via`, so a Stripe Connect or payment webhook can mark orders paid later without changing the pages.

### Preview setup

- The Studio's right panel opens on Preview setup with four areas: Pricing setup (packages with base, low and crossed-out prices, add-ons, deposit, discount rules), Next Step button, Toolbar, and Designs and setup options (extra designs and their current website).
- Pricing setup sits with the website, so agencies set prices first and see countdowns, games and pricing widgets add up on the site. The Pricing page panel keeps do-it-yourself costs, agreement and extras, with a link to Pricing setup.

### Widget logic and pricing ranges

- Every package (and the main item) has a base price, an optional low price and an optional crossed-out price. The low price is the floor: countdowns, discount popups and prizes move the price between low and base, never below. The Studio blocks a low price above the base price, and Discount rules shows a range chart per package.
- Packages, Calculator, Service selector and Receipt widgets read the pricing page, so the customer sees one set of numbers. Picks made in a widget carry over to the order. "Use my pricing page" off lets an agency type its own numbers. With nothing priced, the Studio warns that sample prices show.
- Customers can always close a popup, card, drawer or sheet: a sticky X that stays in reach while long popups scroll, Escape, and a click outside. The Next Step panel closes on Escape or a click outside. In Design mode, clicking outside an open popup puts it away.
- Limits: one video on the website (none when the welcome video already shows there), one receipt, chat, approval, packages, calculator and similar. Click an in-use card (or its badge) in Widgets to remove it. Duplicate is off for single widgets and offers. New cards start in a free corner.
- Button actions warn about a missing link, a removed or turned-off target, "See pricing" with nothing priced, and Close on a bar or floating button. Targets only list popups, cards, drawers and sheets.
- What sits inside the Next Step button is managed in Layers (blue Next Step tag). The Next Step settings show the list read-only.
- A "new version is ready, Reload" notice shows inside the app when a newer build is live (`version.json`).

### Discounts, countdowns and checkout

- Discount rules on the pricing page settings: the lowest price you take (the floor), the discount steps you offer, a guaranteed minimum, one or two game prizes per order, and how long a price holds after the customer accepts.
- Countdowns drop the discount three ways: smoothly by the cent, in scheduled steps (with a day-by-day table in the Studio), or held until time runs out. Discounts are percentages of the website price, so they stay right when the customer switches packages.
- Every discount becomes a coupon on the order with a badge: Live, Applied, Bonus, Prize or Locked. Discount popups apply their percent when tapped. Game prizes like "10% off" or "$100 off" come off the website, and "Free logo" adds the matching add-on free with its value crossed out. Coupons add up but never pass the floor.
- Comeback bonus: when a countdown drops below the guaranteed minimum, the customer sees a one-time "We saved your discount" popup and keeps that minimum.
- Accepting holds the price for the set days, with a hold countdown in the top bar, the summary and the countdown widget.
- One calculation for all of it (`src/lib/deal.ts`, tested in `tests/deal.test.ts`). The top bar chip, widgets, receipt and pricing page read the same store (`src/studio/dealStore.ts`).
- Table `preview_offer_clocks` with `offer_clock` and `offer_mark`: the server starts each countdown on the first customer visit (not the agency's own), records the bonus once, and sets hold times, so every device shows the same deadline.

### Live chat

- Chat in the left menu: every customer conversation from every preview link, across all brands, with an unread count. Each brand page has a Chat tab with only that brand's chats.
- Available for chat switch. Customers see the Chat button (top bar, Next Step widget, or a floating button) only while someone on the team is switched on and has the app open. Closing the app takes you offline within about 3 minutes.
- Customers chat without signing in and see only their own conversation (`chat_status`, `chat_send`, `chat_thread`, keyed by the share link and a random id in their browser). Replies show within a few seconds.
- Platform admins can switch the inbox to All agencies and read every chat, read-only.
- A Chat component placed in the Studio becomes the real chat on shared links. Messages left while nobody is online still trigger the email alert.
- Tables `chat_conversations`, `chat_messages`, `chat_agents`. `handler` and the `ai` and `responder` sender kinds are reserved for an AI fallback and Remote Roster on-call people.

### Phase 7

- Next Step widget: one floating button on every preview (on by default) with a main action (approve, open a link, or open a component) and any components placed in it. Each component lives in the widget, on the page, or both.
- Studio left panel has three tabs: Components, Layers, Theme. The right panel lists everything on the preview grouped by when the customer sees it.
- Try it runs any component or the widget right away. Popups have size presets and a height option.
- Compare has a drag line between the current website and the new design, plus side by side.

### Phase 6

- Forms & Embeds and Offers: build a form, embed, spin wheel, countdown or discount once, with a live editor and a Try it mode. Stored in `saved_components`.
- Studio: a Saved section in the left rail adds a copy of any saved item to the preview, and saves the selected component back to the library.
- Screenshot uploads: images a customer attaches are shrunk in the browser and stored in the private `feedback-uploads` bucket through the `upload-feedback-image` edge function (published link required, 3 images, 2 MB each, image bytes checked). Members see them in Feedback through signed links.

### Phase 5

- Products & Services: catalog with price, billing (one time, monthly, yearly), category and hide.
- Proposals: build a quote for a brand from catalog items or custom lines, discount, notes, status from draft to accepted, email or copy as text.
- Orders: every accepted proposal with one-time and recurring totals. Online payments are not connected.

### Phase 4

- Publish & Share: each preview gets a public link (`#/p/<slug>`) customers open without signing in. Turn the link on or off any time.
- Everything a customer does on the link is stored in `preview_responses`: views, comments, form entries, feedback, approvals, change requests, prizes, package picks, quotes and chat messages.
- Preview manager (`#/previews/<id>`): link, stage, views, visitors, responses, activity and the email log.
- Feedback inbox and Analytics pages run on real data. The dashboard shows live activity, counts and sent emails with a Resend button.
- Emails are logged in `preview_emails`. The `send-preview-email` edge function sends through Resend when the secrets `RESEND_API_KEY` and `EMAIL_FROM` are set on the Supabase project. Without them the app opens the user's own mail app with the message filled in.
- Customers write only through two security definer functions, `get_shared_preview` and `record_preview_response`, which accept a published share slug. Tables stay locked to workspace members by row level security.

### Phase 3

- Preview Studio components work. Click or drag any of 25 components (bars, buttons, popups, forms, spin wheel, scratch card, mystery boxes, pricing, calculator, proposals, chat, video, calendar, feedback and more) onto the site.
- Select, drag to move (snaps to anchor spots), edit in the Inspector (Content, Design, Behavior, Advanced), layers, theme, undo and redo, autosave to the preview.
- Browse, Design, Feedback (comment pins), Compare and Test modes all work. Test runs triggers (load, delay, exit intent, button opens another component).
- Preview as Customer opens a full-screen view at `#/preview/<id>`.

### Phase 2

- Dashboard opens with "What website are we presenting today?": paste a URL, click Create Preview, land in the Studio. The brand and project are created for you (`create_preview` database function).
- New Preview form (`#/new`) for choosing a brand and project name, with a live website check
- Preview Studio loads the real site in a browser frame, with desktop, tablet and mobile sizes, collapsible panels, mode bar, inline project rename and a website check that explains how to fix sites that block embedding
- `inspect-url` edge function reads a site's title, icon and embedding rules, and renames auto-created brands to the real business name
- Brands with detail pages, Contacts and Projects on real data

### Phase 1

- React + TypeScript + Vite + Tailwind CSS v4
- Design system from the product spec: Archivo and DM Sans, the Google Workspace-style color tokens, 8px spacing, 8–16px radii, Lucide icons (`src/index.css`)
- Collapsible left navigation (232px / 64px) with workspace selector, New Preview button, grouped sections, Help, notifications and profile (`src/layout`)
- Dashboard layout, Brands (create a brand with only a name), and placeholder pages with empty states for every other section
- Preview Studio shell at `#/studio/:id`, full screen, with collapsible side panels and device switcher (`src/studio`)
- Supabase email and password sign-in, sign-up and password reset (`src/auth`)
- Database: workspaces, members, brands, projects, previews, with Row Level Security so each agency sees only its own data (`supabase/migrations`)

## Run it locally

```bash
cp .env.example .env
npm install
npm run dev
```

Set `VITE_DEMO_MODE=true` in `.env` to run with sample data and no sign-in.

## Deploy

Every push to `main` builds and publishes to GitHub Pages through `.github/workflows/deploy.yml`.

One-time setup:

1. GitHub repo > Settings > Pages > Source: **GitHub Actions**.
2. Supabase dashboard > Authentication > URL Configuration: set **Site URL** to `https://stricklyforwork.github.io/newwebsiteprevclaude/` and add the same URL under **Redirect URLs**.

## Project layout

```
src/
  auth/        sign-in state (Supabase or demo)
  workspace/   current agency workspace
  data/        data access (brands, demo data)
  layout/      app shell, sidebar, nav config, page header
  pages/       routed pages
  studio/      Preview Studio
  components/  shared UI: Button, Field, Dialog, Tooltip, EmptyState, Skeleton
  lib/         Supabase client, env, database types
supabase/migrations/   database schema
supabase/functions/    edge functions (inspect-url)
```
