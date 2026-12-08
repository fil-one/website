/**
 * Build-time blog output for scripts/prerender.mjs: per-article head values,
 * BlogPosting JSON-LD, and the RSS feed.
 *
 * Pure (no filesystem, no globals) so it can be unit-tested. Articles come from
 * blogArticles() in src/entry-server.tsx:
 *   { path, slug, title, description, date?, author?, image?, tags: string[] }
 */

import { ROUTE_META } from "./routeMeta.mjs";

export const FEED_TITLE = "Fil One Blog";
/** The blog's own description; also the fallback for posts without one (as in BlogPost.tsx). */
export const FEED_DESCRIPTION = ROUTE_META["/blog"].description;

/** The house byline. Credited to the organisation in structured data, not a person. */
const TEAM_BYLINE = "Fil One Team";
const FEED_ITEM_LIMIT = 50;

/**
 * Feed readers identify items by GUID, so a GUID must never change once
 * published or subscribers see every post again. GUIDs keep the origin the feed
 * launched on, whatever host the site is canonical on now.
 */
const GUID_ORIGIN = "https://www.fil.one";

/** Escape for an HTML attribute value or text node. */
export const escapeHtml = (value = "") =>
  String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

export const escapeXml = (value = "") => escapeHtml(value).replace(/'/g, "&apos;");

/** Covers live in public/ as root-relative paths; og:image and feeds need absolute URLs. */
export const absoluteUrl = (value, baseUrl) => new URL(value, baseUrl).href;

/**
 * Serialise JSON-LD for a <script> tag. Post titles are author-written, so every
 * "<" becomes \u003c (valid inside a JSON string): that covers "</script" and
 * the "<!--" sequence that flips the HTML parser into script-data-escaped state.
 */
export const jsonLdScript = (data) =>
  `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>`;

/** Head values for one article, matching what useSeo sets at runtime in BlogPost.tsx. */
export function articleHead(article, baseUrl) {
  const canonical = `${baseUrl}${article.path}`;
  const image = article.image ? absoluteUrl(article.image, baseUrl) : `${baseUrl}/og-image.png`;
  return {
    title: `${article.title} · Fil One`,
    description: article.description || FEED_DESCRIPTION,
    canonical,
    image,
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "BlogPosting",
      headline: article.title,
      description: article.description || FEED_DESCRIPTION,
      url: canonical,
      mainEntityOfPage: canonical,
      ...(article.image ? { image } : {}),
      ...(article.date ? { datePublished: article.date } : {}),
      author:
        article.author && article.author !== TEAM_BYLINE
          ? { "@type": "Person", name: article.author }
          : { "@type": "Organization", name: "Fil One" },
      publisher: {
        "@type": "Organization",
        name: "Fil One",
        logo: { "@type": "ImageObject", url: `${baseUrl}/fil-one-logo.svg` },
      },
    },
  };
}

const rfc822 = (value) => {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date.toUTCString();
};

/** RSS 2.0 for the newest articles. `articles` must already be newest first. */
export function buildRss(articles, { baseUrl, buildDate = new Date() }) {
  const items = articles.slice(0, FEED_ITEM_LIMIT).map((article) => {
    const published = rfc822(article.date);
    return [
      "    <item>",
      `      <title>${escapeXml(article.title)}</title>`,
      `      <link>${escapeXml(`${baseUrl}${article.path}`)}</link>`,
      `      <guid isPermaLink="false">${escapeXml(`${GUID_ORIGIN}/blog/${article.slug}`)}</guid>`,
      article.description ? `      <description>${escapeXml(article.description)}</description>` : "",
      published ? `      <pubDate>${published}</pubDate>` : "",
      ...(article.tags || []).map((tag) => `      <category>${escapeXml(tag)}</category>`),
      "    </item>",
    ]
      .filter(Boolean)
      .join("\n");
  });

  const feedUrl = `${baseUrl}/blog/rss.xml`;
  const lastBuild = rfc822(articles[0]?.date) || buildDate.toUTCString();

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    "  <channel>",
    `    <title>${escapeXml(FEED_TITLE)}</title>`,
    `    <link>${baseUrl}/blog</link>`,
    `    <description>${escapeXml(FEED_DESCRIPTION)}</description>`,
    "    <language>en</language>",
    `    <lastBuildDate>${lastBuild}</lastBuildDate>`,
    `    <atom:link href="${feedUrl}" rel="self" type="application/rss+xml" />`,
    ...items,
    "  </channel>",
    "</rss>",
    "",
  ].join("\n");
}
