import { describe, it, expect } from "vitest";
import { blogPart, parseBlogPost } from "./vite-plugin-blog.mjs";

const FILE = "/repo/content/blog/egress-fees.md";

const post = (frontmatter, body = "## Intro\n\nEgress is **expensive**.\n") => `---\n${frontmatter}\n---\n\n${body}`;

describe("parseBlogPost", () => {
  it("reads quoted frontmatter as the exporter writes it", () => {
    const { meta, html } = parseBlogPost(
      post(`title: "Why egress fees break AI budgets"
description: "How egress pricing changes the cost of training runs."
date: "2026-11-18T09:30:00.000Z"
author: "Jane Example"
tags: ["AI infrastructure", "Pricing"]
image: "/blog/egress-fees/cover.png"
imageAlt: "Egress cost chart"
hubspotId: "987"`),
      FILE
    );
    expect(meta).toEqual({
      slug: "egress-fees",
      id: "987",
      title: "Why egress fees break AI budgets",
      description: "How egress pricing changes the cost of training runs.",
      excerpt: "How egress pricing changes the cost of training runs.",
      date: "2026-11-18T09:30:00.000Z",
      author: "Jane Example",
      tags: ["AI infrastructure", "Pricing"],
      image: "/blog/egress-fees/cover.png",
      imageAlt: "Egress cost chart",
      draft: false,
    });
    expect(html).toBe('<h2>Intro</h2>\n<p>Egress is <strong>expensive</strong>.</p>');
  });

  it("reads plain hand-written YAML too", () => {
    const { meta } = parseBlogPost(
      post(`title: Hello world
date: 2026-12-01
tags:
  - Guides
draft: true`),
      FILE
    );
    expect(meta).toMatchObject({
      id: "egress-fees",
      title: "Hello world",
      date: "2026-12-01T00:00:00.000Z",
      tags: ["Guides"],
      draft: true,
    });
    expect(meta.author).toBeUndefined();
    expect(meta.image).toBeUndefined();
  });

  it("builds the excerpt from the body, skipping a leading heading, when there is no description", () => {
    const { meta } = parseBlogPost(post("title: T", `## Intro\n\n${"word ".repeat(80)}`), FILE);
    expect(meta.excerpt.startsWith("word word")).toBe(true);
    expect(meta.excerpt.endsWith("…")).toBe(true);
    expect(meta.excerpt.length).toBeLessThanOrEqual(221);
  });

  it("renders GitHub-flavoured tables and keeps raw HTML for the client sanitizer", () => {
    const { html } = parseBlogPost(post("title: T", "| A | B |\n| - | - |\n| 1 | 2 |\n\n<iframe src=\"https://x\"></iframe>\n"), FILE);
    expect(html).toContain("<table>");
    expect(html).toContain('<iframe src="https://x"></iframe>');
  });

  it.each([
    ["no frontmatter", "Just text", /missing frontmatter/],
    ["no title", post("description: x"), /"title" is required/],
    ["a typo'd field", post("title: T\ntag: [A]"), /unknown frontmatter field\(s\): tag/],
    ["a bad date", post("title: T\ndate: next tuesday"), /not a valid date/],
    ["tags that aren't names", post("title: T\ntags: [1, 2]"), /"tags" must be a list/],
    ["a relative image", post("title: T\nimage: cover.png"), /"image" must start with/],
    ["a non-boolean draft", post('title: T\ndraft: "yes"'), /"draft" must be true or false/],
    ["broken YAML", post('title: "unclosed'), /not valid YAML/],
  ])("fails the build on %s, naming the file", (_label, source, message) => {
    expect(() => parseBlogPost(source, FILE)).toThrow(message);
    expect(() => parseBlogPost(source, FILE)).toThrow("content/blog/egress-fees.md");
  });

  it("rejects file names that aren't usable slugs", () => {
    expect(() => parseBlogPost(post("title: T"), "/repo/content/blog/.hidden.md")).toThrow(/URL slug/);
    expect(() => parseBlogPost(post("title: T"), "/repo/content/blog/has space.md")).toThrow(/URL slug/);
  });
});

describe("blogPart", () => {
  it("recognises the two query-selected parts and nothing else", () => {
    expect(blogPart("/repo/content/blog/a.md?blog-meta")).toEqual({ file: "/repo/content/blog/a.md", part: "meta" });
    expect(blogPart("/repo/content/blog/a.md?blog-html&import")).toEqual({ file: "/repo/content/blog/a.md", part: "html" });
    expect(blogPart("/repo/content/blog/a.md")).toBeNull();
    expect(blogPart("/repo/src/a.ts?blog-meta")).toBeNull();
  });
});
