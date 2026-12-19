# Viewer proxy

Most websites in a preview are hosted somewhere you do not control, so they cannot tell the
preview which page is open or how far down it is scrolled. Without that, comment pins only know
where the customer clicked on their screen.

This small Cloudflare Worker fixes that. It loads each preview website from your own subdomain,
for example `la-0rosa-0eternal--vibepreview--app.view.yourdomain.com`, and adds the connect
script (`public/nwp-connect.js`) on the way through. Then every comment saves the exact page and
scroll, and the comment view opens right on it.

It also removes the headers that stop some sites from loading inside a frame, and marks every
page `noindex` so search engines skip the copies. It only serves websites that belong to a
preview in New Website Preview (database function `viewer_site_allowed`).

## One-time setup (about 15 minutes)

1. Make a free account at cloudflare.com and add a domain you own (Websites > Add a site).
   Follow Cloudflare's steps to switch the domain's nameservers. You can use a cheap spare domain.
2. In Cloudflare DNS for that domain, add a record:
   type `AAAA`, name `*.view`, address `100::`, proxied (orange cloud) on.
3. Make an API token: My Profile > API Tokens > Create Token > "Edit Cloudflare Workers" template.
   Under Zone Resources pick your domain. Copy the token.
4. Copy your Account ID from the right side of the domain's Overview page.
5. In GitHub: repository Settings > Secrets and variables > Actions.
   - Secrets: `CLOUDFLARE_API_TOKEN` (step 3) and `CLOUDFLARE_ACCOUNT_ID` (step 4).
   - Variables: `VIEWER_PROXY_HOST` = `view.yourdomain.com`.
6. Actions > "Deploy viewer proxy" > Run workflow. Then Actions > "Deploy to GitHub Pages" > Run workflow.

After that, shared links load websites through the proxy. Comments made from then on land exactly.
To turn it off, delete the `VIEWER_PROXY_HOST` variable and run "Deploy to GitHub Pages" again.

## Limits

- Sites that check where they are loaded from (some logins, payment pages, Google sign-in) may
  not work inside the proxy. Plain marketing sites, Lovable, Webflow and WordPress sites work.
- Cloudflare's free plan allows 100,000 requests a day. Each page view is roughly 10 to 40 requests.

## Local test

```
npm install
npx wrangler dev --local-upstream <code>.view.localhost:8787 --var PROXY_HOST:view.localhost:8787 --var SKIP_SITE_CHECK:1
```
