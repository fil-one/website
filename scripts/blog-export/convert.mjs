/**
 * Pure helpers for scripts/export-hubspot-blog.mjs: turn one projected HubSpot
 * post (the shape scripts/blog-export/hubspot.mjs returns, body included) into a Markdown
 * file with frontmatter. No network or filesystem access here, so it can be
 * unit-tested with fixtures.
 */

import TurndownService from "turndown";
import { gfm } from "turndown-plugin-gfm";

const DESCRIPTION_MAX = 200;

/** Hosts HubSpot serves uploaded files from. */
const HUBSPOT_HOSTS = [
  /(^|\.)hubspot\.net$/i,
  /(^|\.)hubspotusercontent[\w-]*\.(net|com)$/i,
  /(^|\.)hs-sites\.com$/i,
  /(^|\.)hubfs\.net$/i,
];

const IMAGE_EXTENSIONS = new Set(["png", "jpg", "jpeg", "gif", "webp", "svg", "avif"]);

/** HubSpot slugs can be nested ("blog/my-post"); the site routes on the last segment. */
export function localSlug(slug = "") {
  const segments = String(slug).split("/").filter(Boolean);
  return segments.at(-1) ?? "";
}

/**
 * A slug the blog build accepts: lower-case letters, digits and single hyphens.
 * Same rule as SLUG_PATTERN in scripts/vite-plugin-blog.mjs, so the export never
 * writes a file the build then rejects. Also rules out path tricks like "..".
 */
export function isSafeSlug(slug) {
  return typeof slug === "string" && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug);
}

/**
 * True for files hosted by HubSpot, including the /hubfs/ file manager path that
 * HubSpot also serves on a portal's custom domain. These would break if the
 * HubSpot account closed, so the export downloads them into the repo.
 */
export function isHubSpotAsset(url) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
  return HUBSPOT_HOSTS.some((pattern) => pattern.test(parsed.hostname)) || parsed.pathname.startsWith("/hubfs/");
}

const stripHtml = (value = "") =>
  String(value)
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const truncate = (value, maxLength = DESCRIPTION_MAX) =>
  value.length <= maxLength ? value : `${value.slice(0, maxLength).replace(/\s+\S*$/, "").trim()}…`;

/** "My Chart (final).PNG" → "my-chart-final.png". Falls back to image.<ext>. */
function fileNameFor(url, fallbackBase) {
  let pathname = "";
  try {
    pathname = new URL(url).pathname;
  } catch {
    // keep the fallback
  }
  let base = "";
  try {
    base = decodeURIComponent(pathname.split("/").filter(Boolean).at(-1) || "");
  } catch {
    base = pathname.split("/").filter(Boolean).at(-1) || "";
  }

  const dot = base.lastIndexOf(".");
  const rawExt = dot > 0 ? base.slice(dot + 1).toLowerCase() : "";
  const ext = IMAGE_EXTENSIONS.has(rawExt) ? (rawExt === "jpeg" ? "jpg" : rawExt) : "";
  const stem = (dot > 0 ? base.slice(0, dot) : base)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);

  return { stem: stem || fallbackBase, ext };
}

/** Every <img src> in an HTML string, in document order, without duplicates. */
export function imageSources(html = "") {
  const sources = [];
  for (const match of String(html).matchAll(/<img\b[^>]*?\bsrc\s*=\s*(["'])(.*?)\1/gi)) {
    const src = match[2].replace(/&amp;/g, "&");
    if (src && !sources.includes(src)) sources.push(src);
  }
  return sources;
}

/**
 * Decide which images to download and where each goes.
 *
 * Returns { slug, images: [{ url, fileName, publicPath }], external: [url] }.
 * The cover is always named cover.<ext>; inline images keep a cleaned-up version
 * of their HubSpot file name, de-duplicated within the post. File extensions
 * that can't be read from the URL are left empty here and filled in from the
 * response Content-Type when the file is downloaded.
 */
export function planImages(post, { publicBase = "/blog" } = {}) {
  const slug = localSlug(post.slug);
  const images = [];
  const external = [];
  const usedStems = new Set();

  const add = (url, preferredStem) => {
    if (!url || images.some((image) => image.url === url)) return;
    if (!isHubSpotAsset(url)) {
      if (!external.includes(url)) external.push(url);
      return;
    }
    const { stem: rawStem, ext } = fileNameFor(url, "image");
    let stem = preferredStem || rawStem;
    for (let n = 2; usedStems.has(stem); n += 1) stem = `${preferredStem || rawStem}-${n}`;
    usedStems.add(stem);
    images.push({ url, stem, ext, slug, publicBase });
  };

  add(post.featuredImage, "cover");
  for (const src of imageSources(post.postBody)) add(src);

  return { slug, images: images.map((image) => withPaths(image)), external };
}

/** Attach fileName and publicPath once the extension is known. */
export function withPaths(image, ext = image.ext) {
  const fileName = ext ? `${image.stem}.${ext}` : image.stem;
  return { ...image, ext, fileName, publicPath: `${image.publicBase}/${image.slug}/${fileName}` };
}

const yamlString = (value) => JSON.stringify(String(value));

const toIsoDate = (value) => {
  if (value === undefined || value === null || value === "") return undefined;
  const date = new Date(typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
};

function buildFrontmatter(fields) {
  const lines = ["---"];
  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined || value === "") continue;
    if (Array.isArray(value)) {
      lines.push(`${key}: [${value.map(yamlString).join(", ")}]`);
    } else {
      lines.push(`${key}: ${yamlString(value)}`);
    }
  }
  lines.push("---");
  return lines.join("\n");
}

function createTurndown(imageMap) {
  const turndown = new TurndownService({
    headingStyle: "atx",
    codeBlockStyle: "fenced",
    bulletListMarker: "-",
    emDelimiter: "_",
    hr: "---",
  });
  turndown.use(gfm);

  // Video and other embeds have no Markdown form; keep them as raw HTML.
  turndown.keep(["iframe", "video", "audio"]);

  // Turndown pads list markers to four columns ("-   item"); use one space.
  turndown.addRule("listItem", {
    filter: "li",
    replacement: (content, node, options) => {
      const parent = node.parentNode;
      let prefix = `${options.bulletListMarker} `;
      if (parent.nodeName === "OL") {
        const start = Number(parent.getAttribute("start")) || 1;
        prefix = `${start + Array.prototype.indexOf.call(parent.children, node)}. `;
      }
      const indent = " ".repeat(prefix.length);
      const body = content
        .replace(/^\n+/, "")
        .replace(/\n+$/, "\n")
        .replace(/\n/gm, `\n${indent}`);
      return prefix + body + (node.nextSibling && !/\n$/.test(body) ? "\n" : "");
    },
  });

  turndown.addRule("hubspotImage", {
    filter: "img",
    replacement: (_content, node) => {
      const src = (node.getAttribute("src") || "").replace(/&amp;/g, "&");
      if (!src) return "";
      const alt = (node.getAttribute("alt") || "").replace(/[[\]]/g, "");
      return `![${alt}](${imageMap.get(src) ?? src})`;
    },
  });

  return turndown;
}

/** Remove HubL template tags ({{ … }} / {% … %}), which only HubSpot can render. */
function stripHubL(html, warnings) {
  let found = 0;
  const cleaned = html.replace(/\{\{[\s\S]*?\}\}|\{%[\s\S]*?%\}/g, () => {
    found += 1;
    return "";
  });
  if (found) warnings.push(`removed ${found} HubSpot template tag(s) ({{ }} / {% %}); check nothing is missing`);
  return cleaned;
}

/**
 * Convert one post. `imageMap` maps original image URLs to the local public
 * paths they were saved to; URLs not in the map are left pointing where they were.
 *
 * Returns { slug, fileName, markdown, warnings }.
 */
export function postToMarkdown(post, imageMap = new Map()) {
  const warnings = [];
  const slug = localSlug(post.slug);
  if (!isSafeSlug(slug)) throw new Error(`unusable slug "${post.slug}" for post ${post.id}`);

  let html = String(post.postBody || "");
  if (!html.trim()) warnings.push("post body is empty");

  html = stripHubL(html, warnings);
  if (/hs-cta|cta_button|hs-cta-wrapper/i.test(html)) {
    warnings.push("contains a HubSpot CTA; it was converted to a plain link or image, check it");
  }
  if (/<(iframe|video|audio)\b/i.test(html)) {
    warnings.push("contains an embed kept as raw HTML; the Markdown renderer must allow it");
  }
  if (/<form\b|<script\b/i.test(html)) {
    warnings.push("contains a form or script, which was dropped");
    html = html.replace(/<script\b[\s\S]*?<\/script>/gi, "").replace(/<form\b[\s\S]*?<\/form>/gi, "");
  }

  const body = createTurndown(imageMap)
    .turndown(html)
    .replace(/ /g, " ")
    .replace(/[ \t]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  let description = stripHtml(post.metaDescription || "");
  if (!description) {
    const fromSummary = truncate(stripHtml(post.postSummary || ""));
    if (fromSummary) warnings.push("no meta description; used the start of the summary, review it");
    else warnings.push("no meta description or summary; add a description");
    description = fromSummary;
  } else if (description.length > 160) {
    warnings.push(`meta description is ${description.length} characters; search results cut off around 160`);
  }

  const date = toIsoDate(post.publishDate) || toIsoDate(post.createdAt);
  if (!date) warnings.push("no publish or create date");

  if (!post.authorName) warnings.push('no blog author; the site will show "Fil One Team"');

  const image = post.featuredImage ? imageMap.get(post.featuredImage) ?? post.featuredImage : undefined;

  const frontmatter = buildFrontmatter({
    title: post.name || slug,
    description,
    date,
    author: post.authorName,
    tags: (post.tags || []).map((tag) => tag.name).filter(Boolean),
    image,
    imageAlt: image ? post.featuredImageAltText || post.name : undefined,
    hubspotId: post.id ? String(post.id) : undefined,
  });

  return { slug, fileName: `${slug}.md`, markdown: `${frontmatter}\n\n${body}\n`, warnings };
}
