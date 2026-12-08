import { useEffect, useMemo, useState } from "react";
import { ArrowLeft } from "@phosphor-icons/react";
import { useParams } from "react-router-dom";
import BlogCover from "@/components/BlogCover";
import BlogPostCard from "@/components/BlogPostCard";
import Footer from "@/components/Footer";
import PlatformNavbar from "@/components/PlatformNavbar";
import { useSeo } from "@/hooks/useSeo";
import type { BlogPost as BlogPostData } from "@/types/blog";
import {
  fetchBlogPostBySlug,
  formatPostDate,
  getBlogPost,
  getBlogPosts,
  getLoadedBlogPostContent,
  selectRelatedPosts,
} from "@/lib/blog";
import { sanitizeHtml } from "@/lib/sanitizeHtml";
import { ROUTE_META } from "../../scripts/routeMeta.mjs";
import NotFound from "./NotFound";

const BlogPost = () => {
  const { slug = "" } = useParams();
  // Metadata is bundled, so the header and related posts render immediately.
  const post = useMemo(() => getBlogPost(slug), [slug]);
  // An unknown slug is the site's 404 page, the same one Vercel serves from
  // dist/404.html, so it hydrates without a mismatch.
  if (!post) return <NotFound />;
  return <Article slug={slug} post={post} />;
};

const Article = ({ slug, post }: { slug: string; post: BlogPostData }) => {
  // The body is its own chunk: already loaded when this page was prerendered or
  // hydrated (see preloadBlogPost), fetched on demand after client navigation.
  // Keyed by slug, so after navigating to another article the previous body is
  // never shown under the new header while the new one loads.
  const [loadedBody, setLoadedBody] = useState<{ slug: string; html: string } | undefined>();
  const [loadError, setLoadError] = useState(false);
  const content = loadedBody?.slug === slug ? loadedBody.html : getLoadedBlogPostContent(slug);

  useEffect(() => {
    let active = true;
    setLoadError(false);
    if (getLoadedBlogPostContent(slug) !== undefined) return;
    fetchBlogPostBySlug(slug)
      .then((full) => {
        if (active) setLoadedBody({ slug, html: full?.content ?? "" });
      })
      .catch(() => {
        if (active) setLoadError(true);
      });
    return () => { active = false; };
  }, [slug]);

  // Two, because the section is the width of the reading column.
  const related = useMemo(() => selectRelatedPosts(getBlogPosts(), post, 2), [post]);

  const safeContent = useMemo(() => sanitizeHtml(content || ""), [content]);

  // Each article is prerendered with the same values by scripts/prerender.mjs
  // (via blogArticles in src/entry-server.tsx); this keeps them right after
  // client-side navigation.
  useSeo({
    title: `${post.title} · Fil One`,
    // Same fallback as the prerender (scripts/blogFeed.mjs).
    description: post.excerpt || ROUTE_META["/blog"].description,
    canonical: `https://www.filone.com/blog/${slug}`,
    // Covers live in public/ as root-relative paths; og:image must be absolute.
    ogImage: post.featuredImage
      ? new URL(post.featuredImage, "https://www.filone.com").href
      : "https://www.filone.com/og-image.png",
  });

  const publishedLabel = formatPostDate(post.publishedAt);

  return (
    <div className="min-h-screen bg-white">
      <PlatformNavbar />
      <main id="main-content" className="pt-header md:pt-header-md">
        <article>
          <header className="px-5 pb-10 pt-10 sm:px-6 md:px-8 md:pb-14 md:pt-16">
            <div className="mx-auto max-w-container-prose">
              <a href="/blog" className="inline-flex items-center gap-2 text-[15px] text-zinc-600 no-underline transition-colors hover:text-zinc-950"><ArrowLeft size={16} /> All articles</a>
              <p className="mt-8 font-mono text-xs uppercase tracking-[0.12em] text-zinc-500 md:mt-10">
                {[publishedLabel, post.author].filter(Boolean).join(" · ")}
              </p>
              <h1 className="mt-4 font-display text-[32px] font-medium leading-[1.1] tracking-[-0.032em] text-zinc-950 sm:text-[38px] md:text-[46px]">{post.title}</h1>
            </div>
          </header>

          <div className="mx-auto aspect-[2/1] max-w-[880px] overflow-hidden sm:rounded-2xl">
            <BlogCover post={post} priority />
          </div>

          <div className="px-5 pb-24 pt-12 sm:px-6 md:px-8 md:pb-section md:pt-16">
            {loadError ? (
              <div className="mx-auto max-w-container-prose">
                <p className="text-zinc-950">Unable to load this article.</p>
                <p className="mt-2 text-zinc-600">Please try again shortly.</p>
              </div>
            ) : content === undefined ? (
              <div className="mx-auto min-h-[40vh] max-w-container-prose text-sm text-zinc-500" aria-live="polite">Loading article…</div>
            ) : (
              <div className="blog-content mx-auto max-w-container-prose" dangerouslySetInnerHTML={{ __html: safeContent }} />
            )}
          </div>
        </article>

        {related.length > 0 && (
          <section aria-labelledby="keep-reading" className="border-t border-black/[0.07] bg-zinc-50 px-5 pb-20 pt-16 sm:px-6 md:px-8 md:pb-section md:pt-24">
            <div className="mx-auto max-w-container-prose">
              <h2 id="keep-reading" className="font-display text-2xl font-medium tracking-[-0.02em] text-zinc-950 md:text-[28px]">Keep reading</h2>
              <div className="mt-8 grid gap-x-7 gap-y-10 sm:grid-cols-2 md:mt-10">
                {related.map((item) => (
                  <BlogPostCard key={item.id} post={item} />
                ))}
              </div>
            </div>
          </section>
        )}
      </main>
      <Footer />
    </div>
  );
};

export default BlogPost;
