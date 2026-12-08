import type { Plugin } from "vite";

export class BlogContentError extends Error {}

export interface ParsedBlogPost {
  meta: {
    slug: string;
    id: string;
    title: string;
    description: string;
    excerpt: string;
    date?: string;
    author?: string;
    tags: string[];
    image?: string;
    imageAlt?: string;
    draft: boolean;
  };
  html: string;
}

export function parseBlogPost(source: string, filePath: string): ParsedBlogPost;
export function blogPart(id: string): { file: string; part: "meta" | "html" } | null;
export default function blogMarkdown(): Plugin;
