import { describe, it, expect, vi } from "vitest";
import type { BlogPostMeta, BlogTag } from "@/types/blog";

const meta = (overrides: Partial<BlogPostMeta> = {}): BlogPostMeta => ({
  slug: "my-post",
  id: "my-post",
  title: "My post",
  description: "",
  excerpt: "",
  tags: [],
  draft: false,
  ...overrides,
});

// Stand-in for content/blog/*.md, so tests don't depend on real posts.
const content = vi.hoisted(() => ({
  metas: [] as BlogPostMeta[],
  html: new Map<string, string>(),
  loaded: new Map<string, string>(),
}));

vi.mock("@/lib/blogContent", () => ({
  get postMetas() {
    return content.metas;
  },
  loadPostHtml: async (slug: string) => {
    const html = content.html.get(slug);
    if (html !== undefined) content.loaded.set(slug, html);
    return html;
  },
  getLoadedPostHtml: (slug: string) => content.loaded.get(slug),
}));

content.metas.push(
  meta({ slug: "older", id: "older", title: "Older", date: "2025-03-01T00:00:00.000Z" }),
  meta({ slug: "undated", id: "undated", title: "Undated" }),
  meta({ slug: "newer", id: "123", title: "Newer", date: "2026-05-01T00:00:00.000Z", tags: ["AI & data"] })
);
content.html.set("newer", "<p>Body</p>");

import {
  ALL_CATEGORY,
  articleSlugFromPath,
  buildCategories,
  coverStyleFor,
  fetchBlogPostBySlug,
  filterPosts,
  getBlogPost,
  getBlogPosts,
  getLoadedBlogPostContent,
  preloadBlogPost,
  selectRelatedPosts,
  formatPostDate,
  slugifyTag,
  toBlogPost,
} from "./blog";

describe("toBlogPost", () => {
  it("maps frontmatter to the shape the pages use", () => {
    const post = toBlogPost(
      meta({
        id: "987",
        title: "Egress",
        excerpt: "Short",
        date: "2026-01-02T00:00:00.000Z",
        author: "Jane Example",
        tags: ["AI & data", "Storage costs"],
        image: "/blog/my-post/cover.png",
        imageAlt: "Chart",
      }),
      "<p>Hi</p>"
    );
    expect(post).toMatchObject({
      id: "987",
      slug: "my-post",
      title: "Egress",
      excerpt: "Short",
      content: "<p>Hi</p>",
      author: "Jane Example",
      publishedAt: "2026-01-02T00:00:00.000Z",
      featuredImage: "/blog/my-post/cover.png",
      featuredImageAlt: "Chart",
      coverStyle: coverStyleFor("987"),
    });
    // Slugs match the ones HubSpot tags had, so cover palettes and ?category= links keep working.
    expect(post.tags.map((tag) => tag.slug)).toEqual(["ai-data", "storage-costs"]);
  });

  it("falls back to the team byline, the title as alt text, and no date", () => {
    const post = toBlogPost(meta());
    expect(post.author).toBe("Fil One Team");
    expect(post.featuredImageAlt).toBe("My post");
    expect(post.publishedAt).toBeUndefined();
    expect(post.content).toBe("");
  });

  it("assigns a stable cover style per post id", () => {
    expect(coverStyleFor("abc")).toBe(coverStyleFor("abc"));
  });

  it("slugifies tag names", () => {
    expect(slugifyTag("Product launches")).toBe("product-launches");
    expect(slugifyTag("  AI & Data! ")).toBe("ai-data");
  });
});

describe("formatPostDate", () => {
  it("shows the frontmatter date in every time zone", () => {
    expect(formatPostDate("2026-12-01T00:00:00.000Z")).toBe("December 1, 2026");
    expect(formatPostDate("2026-12-01T23:30:00.000Z")).toBe("December 1, 2026");
  });

  it("is empty for missing or unusable dates", () => {
    expect(formatPostDate(undefined)).toBe("");
    expect(formatPostDate("nope")).toBe("");
  });
});

describe("getBlogPosts", () => {
  it("returns every post newest first, undated last, without bodies", () => {
    const posts = getBlogPosts();
    expect(posts.map((post) => post.slug)).toEqual(["newer", "older", "undated"]);
    expect(posts.every((post) => post.content === "")).toBe(true);
  });

  it("looks a post up by slug", () => {
    expect(getBlogPost("older")?.title).toBe("Older");
    expect(getBlogPost("missing")).toBeUndefined();
  });
});

describe("articleSlugFromPath", () => {
  it("finds the slug in an article path only", () => {
    expect(articleSlugFromPath("/blog/egress-fees")).toBe("egress-fees");
    expect(articleSlugFromPath("/blog/egress-fees/")).toBe("egress-fees");
    expect(articleSlugFromPath("/blog/caf%C3%A9")).toBe("café");
    expect(articleSlugFromPath("/blog")).toBeUndefined();
    expect(articleSlugFromPath("/blog/rss.xml/extra")).toBeUndefined();
    expect(articleSlugFromPath("/pricing")).toBeUndefined();
    expect(articleSlugFromPath("/blog/%E0%A4%A")).toBeUndefined();
  });
});

describe("preloadBlogPost", () => {
  it("makes the body available synchronously for the first render", async () => {
    expect(getLoadedBlogPostContent("newer")).toBeUndefined();
    await preloadBlogPost("newer");
    expect(getLoadedBlogPostContent("newer")).toBe("<p>Body</p>");
  });

  it("does nothing for an unknown slug", async () => {
    await expect(preloadBlogPost("missing")).resolves.toBeUndefined();
    expect(getLoadedBlogPostContent("missing")).toBeUndefined();
  });
});

describe("fetchBlogPostBySlug", () => {
  it("loads the body for a known slug", async () => {
    const post = await fetchBlogPostBySlug("newer");
    expect(post?.title).toBe("Newer");
    expect(post?.content).toBe("<p>Body</p>");
  });

  it("returns undefined for an unknown slug", async () => {
    await expect(fetchBlogPostBySlug("missing")).resolves.toBeUndefined();
  });
});

const CHANGELOG = { id: "1", name: "Changelog", slug: "changelog" };
const TEAM = { id: "2", name: "From the team", slug: "from-the-team" };

const mapped = ({ id = "1", name = "My post", postSummary, tags = [] }: { id?: string; name?: string; postSummary?: string; tags?: BlogTag[] } = {}) =>
  ({ ...toBlogPost(meta({ id, title: name, excerpt: postSummary ?? "" })), tags });

describe("buildCategories", () => {
  it("lists tags present on posts, most-used first", () => {
    const posts = [
      mapped({ id: "1", tags: [CHANGELOG] }),
      mapped({ id: "2", tags: [TEAM, CHANGELOG] }),
      mapped({ id: "3", tags: [CHANGELOG] }),
    ];
    expect(buildCategories(posts).map((c) => [c.slug, c.count])).toEqual([
      ["changelog", 3],
      ["from-the-team", 1],
    ]);
  });

  it("is empty when no post carries a tag", () => {
    expect(buildCategories([mapped()])).toEqual([]);
  });
});

describe("filterPosts", () => {
  const posts = [
    mapped({ id: "1", name: "Egress fees explained", tags: [CHANGELOG] }),
    mapped({ id: "2", name: "Hiring an SRE", postSummary: "Team update", tags: [TEAM] }),
  ];

  it("returns everything for the All category and an empty query", () => {
    expect(filterPosts(posts, { category: ALL_CATEGORY, query: "" })).toHaveLength(2);
    expect(filterPosts(posts)).toHaveLength(2);
  });

  it("filters by category slug", () => {
    expect(filterPosts(posts, { category: "from-the-team" }).map((p) => p.id)).toEqual(["2"]);
  });

  it("searches title, excerpt and category name, case-insensitively", () => {
    expect(filterPosts(posts, { query: "EGRESS" }).map((p) => p.id)).toEqual(["1"]);
    expect(filterPosts(posts, { query: "team update" }).map((p) => p.id)).toEqual(["2"]);
    expect(filterPosts(posts, { query: "changelog" }).map((p) => p.id)).toEqual(["1"]);
    expect(filterPosts(posts, { query: "   " })).toHaveLength(2);
  });

  it("combines category and query", () => {
    expect(filterPosts(posts, { category: "changelog", query: "hiring" })).toEqual([]);
  });
});

describe("selectRelatedPosts", () => {
  const p = (id: string, tags: BlogTag[] = []) => mapped({ id, tags });
  const current = p("1", [CHANGELOG]);
  const all = [current, p("2", [TEAM]), p("3", [CHANGELOG]), p("4"), p("5", [CHANGELOG])];

  it("never includes the post being read", () => {
    expect(selectRelatedPosts(all, current).map((x) => x.id)).not.toContain("1");
  });

  it("puts same-category posts first, then fills from the rest", () => {
    expect(selectRelatedPosts(all, current).map((x) => x.id)).toEqual(["3", "5", "2"]);
  });

  it("falls back to recent posts when the current one has no category", () => {
    const untagged = p("9");
    expect(selectRelatedPosts([untagged, ...all], untagged, 2).map((x) => x.id)).toEqual(["1", "2"]);
  });

  it("respects the limit and copes with a thin archive", () => {
    expect(selectRelatedPosts(all, current, 2)).toHaveLength(2);
    expect(selectRelatedPosts([current], current)).toEqual([]);
  });
});
