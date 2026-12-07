import type { BlogPost, BlogPostMeta, BlogTag, CoverStyle } from "@/types/blog";
import { getLoadedPostHtml, loadPostHtml, postMetas } from "@/lib/blogContent";

const COVER_STYLES: CoverStyle[] = ["cyan", "violet", "lime"];

/** "Product launches" → "product-launches", for the ?category= query param. */
export const slugifyTag = (value = "") =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

/**
 * Deterministic fallback cover palette, so a post without a featured image keeps
 * the same gradient across renders and neighbouring cards don't all match.
 */
export const coverStyleFor = (id: string): CoverStyle => {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) % 9973;
  return COVER_STYLES[hash % COVER_STYLES.length];
};

/** One post as the pages use it. `content` is the rendered body, when loaded. */
export const toBlogPost = (meta: BlogPostMeta, content = ""): BlogPost => ({
  id: meta.id,
  slug: meta.slug,
  title: meta.title,
  excerpt: meta.excerpt,
  content,
  author: meta.author || "Fil One Team",
  publishedAt: meta.date,
  featuredImage: meta.image,
  featuredImageAlt: meta.imageAlt || meta.title,
  coverStyle: coverStyleFor(meta.id),
  tags: meta.tags.map((name) => {
    const slug = slugifyTag(name);
    return { id: slug, name, slug };
  }),
});

const byNewestFirst = (a: BlogPost, b: BlogPost) =>
  new Date(b.publishedAt ?? 0).getTime() - new Date(a.publishedAt ?? 0).getTime();

let allPosts: BlogPost[] | undefined;

/**
 * Every published post, newest first, without bodies. Synchronous: the metadata
 * is bundled at build time, so the index renders (and prerenders) with its posts.
 */
export function getBlogPosts(): BlogPost[] {
  allPosts ??= postMetas.map((meta) => toBlogPost(meta)).sort(byNewestFirst);
  return allPosts;
}

/** One post's metadata by slug, without its body; undefined if there is none. */
export function getBlogPost(slug: string): BlogPost | undefined {
  return getBlogPosts().find((post) => post.slug === slug);
}

/** "/blog/egress-fees" → "egress-fees"; undefined for any other path. */
export const articleSlugFromPath = (pathname: string): string | undefined => {
  const match = pathname.match(/^\/blog\/([^/?#]+)\/?$/);
  if (!match) return undefined;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return undefined;
  }
};

/**
 * Load an article's body ahead of rendering. The prerender awaits it so the
 * static HTML carries the full article, and the client awaits it before
 * hydrating so its first render matches that HTML.
 */
export async function preloadBlogPost(slug: string): Promise<void> {
  if (postMetas.some((meta) => meta.slug === slug)) await loadPostHtml(slug);
}

/** An article's body if it has already been loaded, for a synchronous first render. */
export const getLoadedBlogPostContent = (slug: string) => getLoadedPostHtml(slug);

/** One post with its body, loading the body's chunk on demand. */
export async function fetchBlogPostBySlug(slug: string): Promise<BlogPost | undefined> {
  const meta = postMetas.find((item) => item.slug === slug);
  if (!meta) return undefined;
  const html = await loadPostHtml(slug);
  return toBlogPost(meta, html ?? "");
}

/**
 * Post date as displayed on the index and article pages; "" when unusable.
 *
 * Formatted in UTC: a frontmatter date like 2026-12-01 is UTC midnight, which in
 * any time zone west of UTC would otherwise show as the day before. UTC also
 * keeps the prerendered HTML (built in UTC) and the browser's render identical.
 */
export const formatPostDate = (date?: string) => {
  if (!date) return "";
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return "";
  return new Intl.DateTimeFormat("en", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }).format(parsed);
};

/** Category slug meaning "no filter" — the leading tab, as on Linear's blog. */
export const ALL_CATEGORY = "all";

/**
 * The category tabs to show: every tag present on a loaded post, most-used
 * first so the busiest categories lead. Tags nobody has used never appear.
 */
export function buildCategories(posts: BlogPost[]): Array<BlogTag & { count: number }> {
  const counts = new Map<string, BlogTag & { count: number }>();

  for (const post of posts) {
    for (const tag of post.tags) {
      const existing = counts.get(tag.slug);
      if (existing) existing.count += 1;
      else counts.set(tag.slug, { ...tag, count: 1 });
    }
  }

  return [...counts.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

/** Filter by category tab and search text (title, excerpt and category names). */
export function filterPosts(
  posts: BlogPost[],
  { category = ALL_CATEGORY, query = "" }: { category?: string; query?: string } = {}
): BlogPost[] {
  const needle = query.trim().toLowerCase();

  return posts.filter((post) => {
    if (category !== ALL_CATEGORY && !post.tags.some((tag) => tag.slug === category)) return false;
    if (!needle) return true;

    const haystack = [post.title, post.excerpt, ...post.tags.map((tag) => tag.name)]
      .join(" ")
      .toLowerCase();
    return haystack.includes(needle);
  });
}

/**
 * Posts to offer at the end of an article: same category first so the suggestion
 * is relevant, then the most recent of everything else to fill the row. The
 * current post is always excluded.
 */
export function selectRelatedPosts(posts: BlogPost[], current: BlogPost, limit = 3): BlogPost[] {
  const others = posts.filter((post) => post.id !== current.id);
  const categories = new Set(current.tags.map((tag) => tag.slug));

  const sameCategory = others.filter((post) => post.tags.some((tag) => categories.has(tag.slug)));
  const rest = others.filter((post) => !sameCategory.includes(post));

  return [...sameCategory, ...rest].slice(0, limit);
}
