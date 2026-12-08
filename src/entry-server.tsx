/**
 * SSR entry point — used only by scripts/prerender.mjs.
 * Renders a route to an HTML string using StaticRouter (no browser APIs needed).
 *
 * Deliberately does not reuse App.tsx's lazy routes: renderToString
 * is fully synchronous and can't wait on a React.lazy() import's promise, so a
 * lazy route would always render its Suspense fallback instead of real content.
 * Every route's module is awaited once up front (warmUp), then rendered as a
 * plain, already-resolved component — full HTML, no fallback risk. The tree is
 * still wrapped in RouteSuspense so the server HTML carries the same Suspense
 * boundary the client hydrates against.
 */
import type { ComponentType } from "react";
import { renderToString } from "react-dom/server";
import { StaticRouter } from "react-router-dom/server";
import { Routes, Route } from "react-router-dom";
import { AppShell, RouteSuspense } from "./App";
import { routeDefs, notFoundLoad } from "./routes";
import { articleSlugFromPath, getBlogPosts, preloadBlogPost } from "./lib/blog";
import { postMetas } from "./lib/blogContent";

// Re-exported so scripts/prerender.mjs can read the route list from the built
// SSR bundle (single source of truth for which routes to prerender).
export { routePaths } from "./routes";

/**
 * One entry per published post, for the prerender to expand /blog/:slug into
 * real pages and to build the sitemap and RSS feed. Read from the same bundled
 * metadata the blog pages use, so the three can't disagree.
 */
export function blogArticles() {
  const bySlug = new Map(postMetas.map((meta) => [meta.slug, meta]));
  return getBlogPosts().map((post) => {
    const meta = bySlug.get(post.slug)!;
    return {
      path: `/blog/${post.slug}`,
      slug: post.slug,
      title: post.title,
      // Same text useSeo sets at runtime (post.excerpt), so both sources agree.
      description: post.excerpt,
      date: post.publishedAt,
      author: meta.author,
      image: post.featuredImage,
      tags: post.tags.map((tag) => tag.name),
    };
  });
}

let resolvedRoutes: { path: string; Component: ComponentType }[] | null = null;
let ResolvedNotFound: ComponentType | null = null;

async function warmUp() {
  if (resolvedRoutes) return;
  resolvedRoutes = await Promise.all(
    routeDefs.map(async ({ path, load }) => ({ path, Component: (await load()).default }))
  );
  ResolvedNotFound = (await notFoundLoad()).default;
}

export async function render(url: string): Promise<string> {
  await warmUp();
  // An article's body is a lazy chunk; load it first so the HTML carries it.
  const slug = articleSlugFromPath(url);
  if (slug) await preloadBlogPost(slug);
  return renderToString(
    <AppShell>
      <StaticRouter location={url}>
        <RouteSuspense>
          <Routes>
            {resolvedRoutes!.map(({ path, Component }) => (
              <Route key={path} path={path} element={<Component />} />
            ))}
            <Route path="*" element={ResolvedNotFound ? <ResolvedNotFound /> : null} />
          </Routes>
        </RouteSuspense>
      </StaticRouter>
    </AppShell>
  );
}
