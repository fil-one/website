# Fil One website

Marketing site for [Fil One](https://www.filone.com), S3-compatible object storage built on Filecoin.

## Tech stack

- **React 18** + **TypeScript**
- **Vite** (build and dev server), with a custom SSR prerender step (`scripts/prerender.mjs`)
- **Tailwind CSS** with the site's design tokens in `tailwind.config.ts`
- **React Router** (client-side routing, lazy-loaded per route)
- **Phosphor Icons** and **Radix Tabs**
- **Markdown** blog posts in `content/blog/`, rendered at build time (see [Blog](#blog))
- **Vitest** + Testing Library (unit and component tests)

## Project structure

```
content/blog/           # Blog posts as Markdown (format in content/README.md)
scripts/
├── prerender.mjs       # Renders every route, article, 404.html, sitemap and RSS after `vite build`
├── vite-plugin-blog.mjs # Turns content/blog/*.md into post metadata and HTML at build time
└── routeMeta.mjs       # Title + description for every route (single source for SEO)
public/
├── llms.txt            # Summary for AI agents, maintained by hand
└── llms-full.txt       # Full agent/developer reference, maintained by hand
src/
├── routes.tsx          # Route manifest: drives the router, prerender, and sitemap
├── entry-server.tsx    # SSR entry used by the prerender
├── components/         # Shared sections and primitives (Hero, CtaBanner, FaqSection,
│                       #   ComparisonSection, LandingPage shell, FormControls, ...)
├── pages/              # One file per route, including /lp/* campaign pages
├── hooks/              # useSeo, useLang, useInView, useScrollTracking
├── lib/
│   ├── pricing.ts      # Prices and competitor rates (pricing.constants.mjs holds the raw numbers)
│   ├── encryptionBetaWaitlist.ts # The waitlist form's side of its function
│   ├── visitSource.ts  # First page, referrer and UTM tags sent with every form
│   ├── formContract.ts # What the forms' pages and functions share
│   ├── formRequests.ts # Request bodies of the lead forms
│   ├── formsEndpoint.ts # Posts a form to its function, and the error messages
│   ├── console-url.ts  # Host-aware console links (see "Demo-alias domain")
│   ├── s3-endpoint.ts  # S3 endpoint quoted in code samples
│   ├── i18n.ts         # English/Spanish copy for the shared navbar and footer
│   └── analytics.ts    # Event, CTA, and docs-click tracking
└── test/               # Test setup and the route/SEO parity test
api/
├── forms/              # Vercel functions the forms post to
└── _lib/               # Their code and tests, which Vercel does not deploy as functions
```

## Getting started

```sh
git clone https://github.com/fil-one/website.git
cd website

npm install
npm run dev
```

### Available scripts

| Script | Description |
|---|---|
| `npm run dev` | Start Vite dev server |
| `npm run build` | Production build, then prerender every route (`postbuild`) |
| `npm run build:dev` | Development-mode build |
| `npm run preview` | Preview production build locally |
| `npm run lint` | Run ESLint |
| `npm run typecheck` | Type-check app, Node and API configs |
| `npm test` | Run tests once |
| `npm run test:watch` | Run tests in watch mode |

## Routes and SEO

Every route is declared once in `src/routes.tsx`. The router, the prerender list, and `sitemap.xml` all derive from it. Each route's title and description live in `scripts/routeMeta.mjs`, which the prerender bakes into static HTML and `useSeo` reads at runtime. `src/test/route-seo-parity.test.ts` fails CI if a route has no metadata.

Main pages: `/`, `/pricing`, `/workloads`, `/host`, `/partners`, `/about`, `/blog`, `/support`, `/contact-sales`, plus the legal pages. `/lp/*` pages are campaign landing pages: they're `noindex`, left out of the sitemap, and never linked from the main site. Retired URLs are 301'd in `vercel.json`.

When copy changes a claim, also update `public/llms.txt` and `public/llms-full.txt`. They're maintained by hand.

## Forms

Marketing forms post to Vercel functions on this origin, at `/api/forms/<form>`:

- **Contact Sales**: `/contact-sales` and `/lp/es/contacto`
- **Support**: `/support` and `/lp/es/soporte`
- **Partner Apply**: `/partners/apply`
- **Host Apply**: `/host/apply`
- **Trust document request**: `/trust/request`
- **Encryption beta waitlist**: `/waitlist/client-side-encryption`

The shared client is `src/lib/formsEndpoint.ts`; each form's request body is built in `src/lib/formRequests.ts` (the waitlist's in `src/lib/encryptionBetaWaitlist.ts`). The endpoint refuses unknown keys, so a body must match its schema exactly. Every form renders `TurnstileWidget` with its own action (the same string as its path) and a hidden `extraDetails` honeypot input. Every `<form>` also needs `data-hs-do-not-collect="true"` for as long as `index.html` loads the HubSpot tracking script, or HubSpot collects the submission too.

The functions are in `api/forms/`: `[form].ts` serves the lead forms listed in `api/_lib/leadForms.ts`, and `encryption-beta-waitlist.ts` the waitlist. Their code is in `api/_lib/`, which Vercel doesn't deploy as functions, and tests sit beside it. Each submission is saved to Attio, the team gets an email about each lead form submission, the forms that send a follow-up do so from a SendGrid dynamic template, and a visitor who opts in joins the SendGrid Marketing list. `src/lib/formContract.ts` holds what the pages and functions share; it imports nothing, because the functions can't resolve the `@/` alias.

The variables the functions read are listed under [Form functions](#form-functions).

### Blog

Blog posts are Markdown files in `content/blog/`; see [content/README.md](content/README.md) for the format. `scripts/vite-plugin-blog.mjs` renders them at build time and fails the build on malformed frontmatter, so publishing a post means merging a PR.

The prerender (`scripts/prerender.mjs`) writes one static page per post at `/blog/<slug>` (body, title, description, OG tags and `BlogPosting` JSON-LD), lists every post in `sitemap.xml`, and builds `/blog/rss.xml`. `/blog/:slug` stays `prerender: false` in `src/routes.tsx` because it's dynamic; the prerender expands it from `blogArticles()` in `src/entry-server.tsx`.

## Deployment

Deployed on **Vercel**. Pushing to `main` triggers a production deployment automatically. Every route is prerendered to its own file, so `vercel.json` has no SPA fallback: any other path gets `404.html` (the prerendered NotFound page) with a 404 status. A new route must therefore be prerendered, or expanded by the prerender like `/blog/:slug`, or it will 404 on Vercel.

### Form functions

The forms post to Vercel functions in `api/forms/`. Set their variables for the **Production** environment only, in **both** Vercel projects that build this repo (see below): a project without them refuses every form on its own domains.

| Variable | Use |
|---|---|
| `VITE_TURNSTILE_SITE_KEY` | Cloudflare Turnstile site key, read at build time. Its widget must allow every hostname the two projects serve |
| `TURNSTILE_SECRET_KEY` | The matching secret. Without it production refuses every form |
| `ATTIO_API_KEY` | Saves submissions. Without it production refuses every form |
| `SENDGRID_API_KEY` | Sends the emails to the team and the follow-ups, and adds opted-in people to the Marketing list |
| `SENDGRID_WAITLIST_TEMPLATE_ID` | Dynamic template of the waitlist confirmation. `{{name}}` is a first name, and empty when the name typed isn't safe to email |
| `SENDGRID_TRUST_REQUEST_TEMPLATE_ID` | Dynamic template of the trust request follow-up. `{{firstName}}` follows the same rule as the waitlist's `{{name}}` |
| `SENDGRID_PARTNER_APPLY_TEMPLATE_ID` | The same for the partner application |
| `SENDGRID_HOST_APPLY_TEMPLATE_ID` | The same for the host application |
| `FORMS_TEAM_EMAIL` | Optional. The inbox emailed about each lead form submission; `support@filone.com` when unset |
| `SENDGRID_MARKETING_LIST_ID` | Marketing list. Without it nobody is added |

Previews and local runs use Cloudflare's testing keys, which pass every check, so the functions ignore the Attio and SendGrid variables there.

### Demo-alias domain

`fil.one` keeps landing on blocklists, and the `.one` TLD itself is flagged, which breaks live demos. The same deployment is therefore also served from **`filone.ai`** — an alias whose only value is an unflagged reputation. `filone.com` is the canonical, public, indexed domain. `fil.one` still serves the same pages, canonicalised to `filone.com`, until it redirects there too.

Two Vercel projects build this repo from `main`: `filone.com` serves `www.filone.com`, and `fil-one` serves `www.fil.one` and the alias, `www.filone.ai`. Each apex domain is attached to the same project as its `www` host and redirects there. Check which project a domain is on before changing its settings or environment variables. The console is served on `app.filone.ai` from the same CloudFront distribution — see `PROD_CONSOLE_ALIAS_HOSTS` in `fil-one/fil-one`, `packages/shared/src/constants.ts`. DNS for the whole zone lives in `environments/prod/filone-ai.tf` in `fil-one/infrastructure`.

**The alias must stay out of search results.** `vercel.json` sends `X-Robots-Tag: noindex, nofollow` for `(www.)?filone.ai` via a host-conditional `has` rule, placed first so it applies regardless of whether Vercel evaluates `headers` cumulatively or first-match. Canonicals need no special handling: `index.html` and `useSeo` already emit absolute `https://www.filone.com/…` URLs on every host, so the alias points search engines at the canonical domain by itself. **Do not** add a `Disallow` for the alias in `robots.txt` — that would stop crawlers fetching the page at all, so they would never see the `noindex` header, and the two mechanisms would cancel out. The `has.value` pattern is unanchored, so it also matches a host merely containing the alias; that only ever over-applies `noindex`, which is the safe direction.

**Console links must follow the host.** Use `signupUrl()` for sign-up CTAs, or `consoleUrl(path)` / `consoleOrigin()` for any other console destination, all from `src/lib/console-url.ts`. Never hardcode a console origin such as `https://app.filone.com`, or a visitor on the alias leaves the alias's own console, `app.filone.ai`.

Keep the alias unadvertised: no public links, no marketing references, and do not add it to Search Console.

One thing about `filone.ai` worth knowing before you change anything here: it is also the domain every production Auth0 email is sent from, and a HubSpot campaign sender. Reputation damage earned by pages served here lands on the domain that delivers password resets, so treat a phishing report against the alias as a mail-deliverability incident too.
