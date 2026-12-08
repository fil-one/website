/**
 * Console URLs that follow the hostname the visitor is actually on.
 *
 * fil.one keeps landing on blocklists and the `.one` TLD itself is flagged, so this
 * site is also served from the unlisted `filone.ai` alias for demos. A hardcoded
 * `https://app.fil.one` CTA would send those visitors straight to the domain the
 * alias exists to avoid, breaking the demo at the first click.
 *
 * Resolved from `window.location` at runtime. Never bake the value in at build time
 * — no env var, no constant folded in by Vite. Every route is pre-rendered by
 * `scripts/prerender.mjs`, which uses `renderToString` under a jsdom whose URL is
 * `http://localhost/`, so the static HTML ships the canonical console URL and the
 * alias URLs only appear once the page renders in the browser.
 *
 * Hydration does not fix that up by itself: React 18 keeps the server's attribute
 * values when they differ from the client render, so a hydrated page on the alias
 * would keep the canonical hrefs. `syncConsoleLinks` (run by `RouteSuspense` in
 * `src/App.tsx` once the page has hydrated) rewrites them in place. Links rendered
 * later, by client-side navigation or a menu opening, already get the alias URL
 * from the functions below.
 */
const CONSOLE_ORIGIN_BY_SITE_HOST: Record<string, string> = {
  // Must match PROD_CONSOLE_ALIAS_HOSTS / PROD_CONSOLE_HOST in fil-one/fil-one,
  // packages/shared/src/constants.ts. Separate repos, so nothing enforces it.
  "filone.ai": "https://app.filone.ai",
  "www.filone.ai": "https://app.filone.ai",
};

/** Console origin for the canonical site and anything unrecognised. */
const DEFAULT_CONSOLE_ORIGIN = "https://app.filone.com";

/** The console origin matching the current site hostname. */
export function consoleOrigin(): string {
  if (typeof window === "undefined") return DEFAULT_CONSOLE_ORIGIN;
  const host = window.location.hostname.toLowerCase();
  return CONSOLE_ORIGIN_BY_SITE_HOST[host] ?? DEFAULT_CONSOLE_ORIGIN;
}

/**
 * Point prerendered console links at the console for the current site hostname.
 *
 * Only does anything on an alias host. Safe to leave to React afterwards: the
 * client render already holds the alias URL in its props, so later renders see
 * no change and never write the canonical href back.
 */
export function syncConsoleLinks(root: ParentNode = document): void {
  const origin = consoleOrigin();
  if (origin === DEFAULT_CONSOLE_ORIGIN) return;
  root.querySelectorAll<HTMLAnchorElement>(`a[href^="${DEFAULT_CONSOLE_ORIGIN}"]`).forEach((link) => {
    const rest = link.getAttribute("href")!.slice(DEFAULT_CONSOLE_ORIGIN.length);
    // Exact origin only: not, say, https://app.filone.com.example.com.
    if (rest === "" || /^[/?#]/.test(rest)) link.setAttribute("href", `${origin}${rest}`);
  });
}

/** A console URL for `path`, on the origin matching the current site hostname. */
export function consoleUrl(path: string): string {
  return `${consoleOrigin()}${path}`;
}

/** The sign-up entry point. `screen_hint=signup` opens Auth0's sign-up tab. */
export function signupUrl(): string {
  return consoleUrl("/login?screen_hint=signup");
}
