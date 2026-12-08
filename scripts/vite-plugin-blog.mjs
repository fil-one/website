/**
 * Vite plugin: blog posts written as Markdown in content/blog/<slug>.md.
 *
 * Each post is imported in two parts, selected by query string, so the index
 * never pulls in article bodies:
 *
 *   content/blog/<slug>.md?blog-meta  → export default { slug, title, … }
 *   content/blog/<slug>.md?blog-html  → export default "<p>…</p>"
 *
 * src/lib/blogContent.ts imports every ?blog-meta eagerly (the index needs them
 * all) and each ?blog-html lazily, so an article's body is its own chunk that
 * loads only when the article is opened.
 *
 * Markdown is rendered here, at build time, so no Markdown parser ships to the
 * browser. Frontmatter is validated strictly: a typo fails the build instead of
 * publishing a post with a missing title or a silently ignored field.
 *
 * Posts with `draft: true` are visible in dev and left out of production builds
 * (their meta becomes null and their body empty), so drafts never ship.
 */

import { readFile } from "node:fs/promises";
import { basename } from "node:path";
import { Marked } from "marked";
import { parse as parseYaml } from "yaml";

const FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/;
const ALLOWED_KEYS = new Set([
  "title",
  "description",
  "date",
  "author",
  "tags",
  "image",
  "imageAlt",
  "draft",
  "hubspotId",
]);
const EXCERPT_MAX = 220;

/** Lower-case letters, digits and single hyphens: "egress-fees-explained". */
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const markdown = new Marked({ gfm: true, async: false });

export class BlogContentError extends Error {}

const stripHtml = (value = "") =>
  String(value)
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();

const stripLeadingHeadings = (html = "") => html.replace(/^(?:\s*<h[1-6][^>]*>[\s\S]*?<\/h[1-6]>)+/i, "");

const truncate = (value, maxLength = EXCERPT_MAX) =>
  value.length <= maxLength ? value : `${value.slice(0, maxLength).replace(/\s+\S*$/, "").trim()}…`;

const optionalString = (data, key, fail) => {
  const value = data[key];
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value !== "string") fail(`"${key}" must be text`);
  return value.trim();
};

/**
 * Parse one post. `filePath` supplies the slug (the file name without .md).
 * Returns { meta, html }; throws BlogContentError with the file name on bad input.
 */
export function parseBlogPost(source, filePath) {
  const fileName = basename(filePath);
  const fail = (message) => {
    throw new BlogContentError(`content/blog/${fileName}: ${message}`);
  };

  const slug = basename(filePath, ".md");
  // Slugs go into hrefs, canonicals, the sitemap and RSS unencoded, so keep them
  // to characters that never need encoding.
  if (!SLUG_PATTERN.test(slug)) {
    fail("the file name is not a usable URL slug (use lower-case letters, digits and hyphens)");
  }

  const match = String(source).match(FRONTMATTER);
  if (!match) fail("missing frontmatter (the --- block at the top)");

  let data;
  try {
    data = parseYaml(match[1]) ?? {};
  } catch (error) {
    fail(`frontmatter is not valid YAML: ${error.message}`);
  }
  if (typeof data !== "object" || Array.isArray(data)) fail("frontmatter must be key: value pairs");

  const unknown = Object.keys(data).filter((key) => !ALLOWED_KEYS.has(key));
  if (unknown.length) {
    fail(`unknown frontmatter field(s): ${unknown.join(", ")}. Allowed: ${[...ALLOWED_KEYS].join(", ")}`);
  }

  const title = optionalString(data, "title", fail);
  if (!title) fail('"title" is required');

  let date;
  if (data.date !== undefined && data.date !== null && data.date !== "") {
    const raw = String(data.date);
    const parsed = data.date instanceof Date ? data.date : new Date(raw);
    if (Number.isNaN(parsed.getTime())) fail(`"date" is not a valid date: ${data.date}`);
    // new Date() rolls impossible days over (2026-02-30 becomes March 2), so
    // check the calendar date written in the file actually exists.
    const ymd = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (ymd) {
      const [year, month, day] = ymd.slice(1).map(Number);
      const check = new Date(Date.UTC(year, month - 1, day));
      if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) {
        fail(`"date" is not a real calendar date: ${data.date}`);
      }
    }
    date = parsed.toISOString();
  }

  let tags = data.tags ?? [];
  if (typeof tags === "string") tags = [tags];
  if (!Array.isArray(tags) || tags.some((tag) => typeof tag !== "string" || !tag.trim())) {
    fail('"tags" must be a list of names, e.g. tags: [Pricing, Guides]');
  }

  const image = optionalString(data, "image", fail);
  if (image && !/^(\/|https:\/\/)/.test(image)) fail('"image" must start with / (a file in public/) or https://');

  if (data.draft !== undefined && typeof data.draft !== "boolean") fail('"draft" must be true or false');

  const hubspotId = data.hubspotId === undefined || data.hubspotId === null ? undefined : String(data.hubspotId);

  const body = String(source).slice(match[0].length);
  const html = markdown.parse(body).trim();

  const description = optionalString(data, "description", fail);

  return {
    meta: {
      slug,
      // The HubSpot id, when there is one, keeps an exported post's generated
      // cover (seeded from the id) the same as it was on the HubSpot blog.
      id: hubspotId || slug,
      title,
      description: description || "",
      excerpt: truncate(stripHtml(description || stripLeadingHeadings(html))),
      ...(date ? { date } : {}),
      ...(optionalString(data, "author", fail) ? { author: optionalString(data, "author", fail) } : {}),
      tags: tags.map((tag) => tag.trim()),
      ...(image ? { image, imageAlt: optionalString(data, "imageAlt", fail) || title } : {}),
      draft: data.draft === true,
    },
    html,
  };
}

/** Which part of a post an import id asks for, or null for anything else. */
export function blogPart(id) {
  const [file, query = ""] = id.split("?");
  if (!file.endsWith(".md")) return null;
  const params = new URLSearchParams(query);
  if (params.has("blog-meta")) return { file, part: "meta" };
  if (params.has("blog-html")) return { file, part: "html" };
  return null;
}

export default function blogMarkdown() {
  let excludeDrafts = false;

  return {
    name: "fil-one-blog-markdown",
    enforce: "pre",
    configResolved(config) {
      excludeDrafts = config.command === "build";
    },
    async load(id) {
      const request = blogPart(id);
      if (!request) return null;

      this.addWatchFile(request.file);
      const source = await readFile(request.file, "utf8");

      let parsed;
      try {
        parsed = parseBlogPost(source, request.file);
      } catch (error) {
        if (error instanceof BlogContentError) this.error(error.message);
        throw error;
      }

      const hidden = excludeDrafts && parsed.meta.draft;
      const value = request.part === "meta" ? (hidden ? null : parsed.meta) : hidden ? "" : parsed.html;
      return `export default ${JSON.stringify(value)};\n`;
    },
  };
}
