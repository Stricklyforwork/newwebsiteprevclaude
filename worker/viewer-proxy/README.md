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

## One-time setup (about 10 minutes)

The GitHub workflow does the deploy and the DNS record. You only make the account and the key.

1. Go to dash.cloudflare.com and sign up (free).
2. Websites > Add a domain > type `newwebsitepreview.com` > Free plan. Cloudflare copies the
   domain's current DNS records (website, email). Check that list matches what you have now.
   Then, where you bought the domain, replace its two nameservers with the two Cloudflare shows.
   Nothing else about the domain changes. Cloudflare emails you when it is active (usually under an hour).
3. My Profile > API Tokens > Create Token > "Edit Cloudflare Workers" > Use template.
   Click "+ Add more" under Permissions and add Zone > DNS > Edit.
   Under Zone Resources pick your domain. Continue > Create Token. Copy it.
4. In GitHub: this repository > Settings > Secrets and variables > Actions.
   - Secrets tab > New repository secret: name `CLOUDFLARE_API_TOKEN`, value the token.
   - Variables tab > New repository variable: name `VIEWER_PROXY_HOST`, value `view.newwebsitepreview.com`.
5. Actions > "Deploy viewer proxy" > Run workflow. When it is green, Actions > "Deploy to GitHub Pages" > Run workflow.

After that, shared links load websites through the proxy, and comments made from then on land exactly.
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
