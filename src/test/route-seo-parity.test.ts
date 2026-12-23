import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { describe, it, expect } from "vitest";
import { routePaths } from "@/routes";
// Pure data module shared with scripts/prerender.mjs (no side effects on import).
import { ROUTE_META, isNoindexRoute, sitemapPaths } from "../../scripts/routeMeta.mjs";
import { parseBlogPost } from "../../scripts/vite-plugin-blog.mjs";

/**
 * Guards against the recurring "route manifest drift" bug (audit N3): routes.tsx,
 * the prerender ROUTE_META, and the sitemap used to be hand-synced and diverged.
 *
 * The sitemap and the prerendered set are now both generated from routePaths, so
 * they can't drift. The only thing still authored by hand is ROUTE_META, so we
 * assert it stays in exact parity with the route table.
 */
describe("route ↔ SEO metadata parity", () => {
  it("every route in routes.tsx has a ROUTE_META entry", () => {
    const missing = routePaths.filter((p) => !(p in ROUTE_META));
    expect(missing).toEqual([]);
  });

  it("every ROUTE_META entry maps to a real route", () => {
    const paths = new Set(routePaths);
    const extra = Object.keys(ROUTE_META).filter((k) => !paths.has(k));
    expect(extra).toEqual([]);
  });

  it("has no duplicate route paths", () => {
    expect(new Set(routePaths).size).toBe(routePaths.length);
  });
});

describe("ROUTE_META copy conventions", () => {
  const entries = Object.entries(ROUTE_META);

  it("titles fit in search results (<= 60 chars) and use one format", () => {
    const bad = entries
      .filter(([path, m]) => {
        if (m.title.length > 60) return true;
        return path === "/" ? !m.title.startsWith("Fil One · ") : !m.title.endsWith(" · Fil One");
      })
      .map(([path, m]) => `${path}: ${m.title}`);
    expect(bad).toEqual([]);
  });

  it("descriptions are 160 chars or fewer", () => {
    const bad = entries.filter(([, m]) => m.description.length > 160).map(([p]) => p);
    expect(bad).toEqual([]);
  });

  it("has no em dashes, stale prices, or out-of-set competitors", () => {
    const bad = entries
      .filter(([, m]) => /—|\$4\.99|Google Cloud|\bGCP\b|Azure/.test(JSON.stringify(m)))
      .map(([p]) => p);
    expect(bad).toEqual([]);
  });
});

describe("/lp/* campaign pages stay out of search", () => {
  const lpRoutes = routePaths.filter((p) => p.startsWith("/lp/"));

  it("marks every /lp/* route noindex and nothing else", () => {
    expect(lpRoutes.length).toBeGreaterThan(0);
    expect(lpRoutes.filter((p) => !isNoindexRoute(p))).toEqual([]);
    expect(routePaths.filter((p) => !p.startsWith("/lp/") && isNoindexRoute(p))).toEqual([]);
  });

  it("leaves /lp/* routes out of the sitemap but keeps every other route", () => {
    const sitemap = sitemapPaths(routePaths);
    expect(sitemap.filter((p) => p.startsWith("/lp"))).toEqual([]);
    expect(sitemap).toEqual(routePaths.filter((p) => !p.startsWith("/lp/")));
  });
});

describe("sitemap lastmod dates", () => {
  // Dates are entered in local time and read as UTC, so today's date can be up to a
  // day ahead of the clock.
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  // /blog takes its newest article's date at build time instead.
  const dated = sitemapPaths(routePaths).filter((p) => p !== "/blog");

  it.each(dated)("%s has a real lastmod date that is not in the future", (path) => {
    const lastmod = ROUTE_META[path].lastmod ?? "";
    expect(lastmod).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    // Date.parse rolls an impossible day over (2026-02-30) or returns NaN (month 13).
    const time = Date.parse(lastmod);
    expect(Number.isNaN(time) ? "not a date" : new Date(time).toISOString().slice(0, 10)).toBe(lastmod);
    expect(lastmod <= tomorrow, `${lastmod} is in the future`).toBe(true);
  });

  const blogDir = resolve(process.cwd(), "content/blog");
  const publishedPosts = readdirSync(blogDir)
    .filter((file) => file.endsWith(".md"))
    .map((file) => parseBlogPost(readFileSync(resolve(blogDir, file), "utf8"), resolve(blogDir, file)).meta)
    .filter((meta) => !meta.draft);

  it.each(publishedPosts)("blog post $slug has a date that is not in the future", ({ date }) => {
    expect(date).toBeDefined();
    expect(date!.slice(0, 10) <= tomorrow, `${date} is in the future`).toBe(true);
  });
});
