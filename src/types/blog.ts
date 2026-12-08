export type CoverStyle = "cyan" | "violet" | "lime";

/** A blog category, from a post's `tags` frontmatter. */
export interface BlogTag {
  id: string;
  name: string;
  slug: string;
}

export interface BlogPost {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  content: string;
  author: string;
  /** Absent when the post has no `date` in its frontmatter. */
  publishedAt?: string;
  featuredImage?: string;
  featuredImageAlt?: string;
  coverStyle?: CoverStyle;
  tags: BlogTag[];
}

/**
 * One post's frontmatter, as scripts/vite-plugin-blog.mjs emits it for
 * content/blog/<slug>.md?blog-meta. Keep in step with ParsedBlogPost there.
 */
export interface BlogPostMeta {
  slug: string;
  /** The HubSpot id for exported posts, otherwise the slug. Seeds the generated cover. */
  id: string;
  title: string;
  description: string;
  /** Description, or the start of the body when there is none, cut to ~220 characters. */
  excerpt: string;
  /** ISO 8601. */
  date?: string;
  author?: string;
  tags: string[];
  image?: string;
  imageAlt?: string;
  draft: boolean;
}
