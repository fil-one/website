export const BASE_URL: string;

export function isNoindexRoute(path: string): boolean;

export const NOINDEX_ROBOTS: string;

export function sitemapPaths(routes: string[]): string[];

export interface RouteMetaEntry {
  title?: string;
  description?: string;
  lang?: string;
  /** Date the page's content last changed (YYYY-MM-DD), for the sitemap. */
  lastmod?: string;
  jsonLd?: unknown[];
}

export const ROUTE_META: Record<string, RouteMetaEntry>;
export const NOT_FOUND_META: { title: string; description: string };
