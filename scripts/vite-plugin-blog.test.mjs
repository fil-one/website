import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import blogMarkdown, { blogPart, parseBlogPost } from "./vite-plugin-blog.mjs";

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
    ["an impossible day", post("title: T\ndate: 2026-02-30"), /not a real calendar date/],
    ["an impossible day in a timestamp", post('title: T\ndate: "2026-04-31T10:00:00Z"'), /not a real calendar date/],
    ["tags that aren't names", post("title: T\ntags: [1, 2]"), /"tags" must be a list/],
    ["a relative image", post("title: T\nimage: cover.png"), /"image" must start with/],
    ["a non-boolean draft", post('title: T\ndraft: "yes"'), /"draft" must be true or false/],
    ["broken YAML", post('title: "unclosed'), /not valid YAML/],
  ])("fails the build on %s, naming the file", (_label, source, message) => {
    expect(() => parseBlogPost(source, FILE)).toThrow(message);
    expect(() => parseBlogPost(source, FILE)).toThrow("content/blog/egress-fees.md");
  });

  it.each([".hidden", "has space", "Capitals", "Foo%20Bar&<x>", "café", "double--hyphen", "-leading", "trailing-"])(
    "rejects the file name %s, which isn't a clean URL slug",
    (name) => {
      expect(() => parseBlogPost(post("title: T"), `/repo/content/blog/${name}.md`)).toThrow(/URL slug/);
    }
  );

  it("accepts lower-case slugs with digits and hyphens", () => {
    expect(parseBlogPost(post("title: T"), "/repo/content/blog/s3-guide-2026.md").meta.slug).toBe("s3-guide-2026");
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

describe("plugin load()", () => {
  let dir;
  const DRAFT = post("title: Secret draft\ndraft: true", "DRAFT BODY\n");
  const PUBLISHED = post("title: Public post", "PUBLIC BODY\n");

  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "blog-plugin-"));
    writeFileSync(join(dir, "secret-draft.md"), DRAFT);
    writeFileSync(join(dir, "public-post.md"), PUBLISHED);
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  const loader = (command) => {
    const plugin = blogMarkdown();
    plugin.configResolved({ command });
    const context = { addWatchFile() {}, error(message) { throw new Error(message); } };
    return async (id) => {
      const code = await plugin.load.call(context, id);
      return code === null ? null : JSON.parse(code.replace(/^export default /, "").replace(/;\s*$/, ""));
    };
  };

  it("leaves drafts out of production builds", async () => {
    const load = loader("build");
    expect(await load(`${dir}/secret-draft.md?blog-meta`)).toBeNull();
    expect(await load(`${dir}/secret-draft.md?blog-html`)).toBe("");
    expect((await load(`${dir}/public-post.md?blog-meta`)).title).toBe("Public post");
    expect(await load(`${dir}/public-post.md?blog-html`)).toContain("PUBLIC BODY");
  });

  it("serves drafts in dev", async () => {
    const load = loader("serve");
    expect((await load(`${dir}/secret-draft.md?blog-meta`)).draft).toBe(true);
    expect(await load(`${dir}/secret-draft.md?blog-html`)).toContain("DRAFT BODY");
  });

  it("ignores Markdown imported without a blog query", async () => {
    expect(await loader("build")(`${dir}/public-post.md`)).toBeNull();
  });

  it("fails the build with the file name on bad frontmatter", async () => {
    writeFileSync(join(dir, "broken.md"), post("tag: [x]"));
    await expect(loader("build")(`${dir}/broken.md?blog-meta`)).rejects.toThrow("content/blog/broken.md");
  });
});
