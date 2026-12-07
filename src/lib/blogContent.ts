import type { BlogPostMeta } from "@/types/blog";

/**
 * The blog's posts, read from content/blog/*.md by scripts/vite-plugin-blog.mjs.
 *
 * Kept apart from src/lib/blog.ts so tests can mock this module instead of the
 * files on disk.
 *
 * Every post's metadata is bundled (the index needs all of it for search and
 * category filters). Bodies are lazy: each is its own chunk, loaded when its
 * article is opened. Drafts come through as null in production builds.
 */

const metaModules = import.meta.glob<BlogPostMeta | null>("/content/blog/*.md", {
  query: "?blog-meta",
  import: "default",
  eager: true,
});

const htmlModules = import.meta.glob<string>("/content/blog/*.md", {
  query: "?blog-html",
  import: "default",
});

const slugFromPath = (path: string) =>
  path
    .replace(/\?.*$/, "")
    .split("/")
    .pop()!
    .replace(/\.md$/, "");

export const postMetas: BlogPostMeta[] = Object.values(metaModules).filter(
  (meta): meta is BlogPostMeta => Boolean(meta)
);

const htmlLoaders = new Map(Object.entries(htmlModules).map(([path, load]) => [slugFromPath(path), load]));

/** Bodies already loaded, so a revisit, the prerender and hydration read them synchronously. */
const loadedHtml = new Map<string, string>();

/** The rendered body of one post, or undefined when there is no such file. */
export async function loadPostHtml(slug: string): Promise<string | undefined> {
  const cached = loadedHtml.get(slug);
  if (cached !== undefined) return cached;
  const load = htmlLoaders.get(slug);
  if (!load) return undefined;
  const html = await load();
  loadedHtml.set(slug, html);
  return html;
}

/** A body loadPostHtml has already loaded; undefined if it hasn't been. */
export function getLoadedPostHtml(slug: string): string | undefined {
  return loadedHtml.get(slug);
}
