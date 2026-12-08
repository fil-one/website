import { describe, it, expect } from "vitest";
import { imageSources, isHubSpotAsset, isSafeSlug, planImages, postToMarkdown } from "./convert.mjs";

const COVER = "https://12345.fs1.hubspotusercontent-na1.net/hubfs/12345/Blog/Egress%20Chart%20(Final).PNG";
const INLINE = "https://www.fil.one/hubfs/diagram.svg";
const EXTERNAL = "https://images.example.com/photo.jpg";

const post = (overrides = {}) => ({
  id: "987",
  slug: "blog/egress-fees",
  name: "Why egress fees break AI budgets",
  metaDescription: "How egress pricing changes the cost of training runs.",
  postSummary: "<p>Ignored when there is a meta description.</p>",
  authorName: "Jane Example",
  publishDate: "2026-11-18T09:30:00Z",
  featuredImage: COVER,
  featuredImageAltText: "Egress cost chart",
  tags: [
    { id: "1", name: "AI infrastructure", slug: "ai-infrastructure" },
    { id: "2", name: "Pricing", slug: "pricing" },
  ],
  postBody: `<h2>Intro</h2><p>Egress is <strong>expensive</strong>&nbsp;at scale.</p>
<p>&nbsp;</p><p><img src="${INLINE}" alt="Diagram [v2]"></p>
<ul><li>One</li><li>Two</li></ul>
<table><thead><tr><th>Provider</th><th>Price</th></tr></thead><tbody><tr><td>A</td><td>$1</td></tr></tbody></table>
<p><img src="${EXTERNAL}" alt="Photo"></p>`,
  ...overrides,
});

describe("isHubSpotAsset", () => {
  it("recognises HubSpot file hosts and the /hubfs/ path", () => {
    expect(isHubSpotAsset(COVER)).toBe(true);
    expect(isHubSpotAsset("https://cdn2.hubspot.net/hubfs/1/a.png")).toBe(true);
    expect(isHubSpotAsset(INLINE)).toBe(true);
    expect(isHubSpotAsset(EXTERNAL)).toBe(false);
    expect(isHubSpotAsset("https://evilhubspot.net/a.png")).toBe(false);
    expect(isHubSpotAsset("not a url")).toBe(false);
    expect(isHubSpotAsset("data:image/png;base64,AAAA")).toBe(false);
  });
});

describe("isSafeSlug", () => {
  it("accepts only slugs the blog build accepts", () => {
    expect(isSafeSlug("egress-fees")).toBe(true);
    expect(isSafeSlug("s3-guide-2026")).toBe(true);
    for (const bad of ["..", "a\\b", "", "Capitals", "café", "has space", "a%20b"]) expect(isSafeSlug(bad)).toBe(false);
  });
});

describe("imageSources", () => {
  it("lists each src once, decoding &amp;", () => {
    expect(imageSources(`<img src="a.png?x=1&amp;y=2"><img alt='b' src='b.png'><img src="a.png?x=1&amp;y=2">`)).toEqual([
      "a.png?x=1&y=2",
      "b.png",
    ]);
  });
});

describe("planImages", () => {
  it("names the cover, keeps inline names, and leaves external images alone", () => {
    const { slug, images, external } = planImages(post());
    expect(slug).toBe("egress-fees");
    expect(images.map((image) => image.publicPath)).toEqual([
      "/blog/egress-fees/cover.png",
      "/blog/egress-fees/diagram.svg",
    ]);
    expect(external).toEqual([EXTERNAL]);
  });

  it("de-duplicates file names within a post", () => {
    const { images } = planImages(
      post({
        featuredImage: undefined,
        postBody: `<img src="https://cdn2.hubspot.net/hubfs/1/a/chart.png"><img src="https://cdn2.hubspot.net/hubfs/1/b/chart.png">`,
      })
    );
    expect(images.map((image) => image.fileName)).toEqual(["chart.png", "chart-2.png"]);
  });
});

describe("postToMarkdown", () => {
  const imageMap = new Map([
    [COVER, "/blog/egress-fees/cover.png"],
    [INLINE, "/blog/egress-fees/diagram.svg"],
  ]);

  it("writes frontmatter from the resolved post fields", () => {
    const { fileName, markdown } = postToMarkdown(post(), imageMap);
    expect(fileName).toBe("egress-fees.md");
    expect(markdown.startsWith(`---
title: "Why egress fees break AI budgets"
description: "How egress pricing changes the cost of training runs."
date: "2026-11-18T09:30:00.000Z"
author: "Jane Example"
tags: ["AI infrastructure", "Pricing"]
image: "/blog/egress-fees/cover.png"
imageAlt: "Egress cost chart"
hubspotId: "987"
---
`)).toBe(true);
  });

  it("converts the body to Markdown with local image paths", () => {
    const { markdown } = postToMarkdown(post(), imageMap);
    expect(markdown).toContain("## Intro");
    expect(markdown).toContain("Egress is **expensive** at scale.");
    expect(markdown).toContain("![Diagram v2](/blog/egress-fees/diagram.svg)");
    expect(markdown).toContain(`![Photo](${EXTERNAL})`);
    expect(markdown).toContain("- One");
    expect(markdown).toContain("| Provider | Price |");
    expect(markdown).not.toMatch(/\n{3,}/);
    expect(markdown).not.toContain(" ");
  });

  it("escapes quotes in frontmatter values", () => {
    const { markdown } = postToMarkdown(post({ name: 'The "real" cost' }), imageMap);
    expect(markdown).toContain('title: "The \\"real\\" cost"');
  });

  it("falls back to the summary for the description and says so", () => {
    const { markdown, warnings } = postToMarkdown(
      post({ metaDescription: "", postSummary: `<p>${"word ".repeat(80)}</p>` }),
      imageMap
    );
    const description = markdown.match(/^description: "(.*)"$/m)[1];
    expect(description.length).toBeLessThanOrEqual(201);
    expect(description.endsWith("…")).toBe(true);
    expect(warnings.some((warning) => warning.includes("no meta description"))).toBe(true);
  });

  it("removes HubL, scripts and forms, and flags embeds", () => {
    const { markdown, warnings } = postToMarkdown(
      post({
        postBody: `<p>Hi {{ cta('abc') }}</p><script>alert(1)</script><form><input></form><iframe src="https://www.youtube.com/embed/x"></iframe>`,
      }),
      imageMap
    );
    expect(markdown).not.toContain("{{");
    expect(markdown).not.toContain("alert");
    expect(markdown).toContain('<iframe src="https://www.youtube.com/embed/x"></iframe>');
    expect(warnings.join("\n")).toMatch(/template tag/);
    expect(warnings.join("\n")).toMatch(/form or script/);
    expect(warnings.join("\n")).toMatch(/embed/);
  });

  it("omits the author and cover when HubSpot has none", () => {
    const { markdown, warnings } = postToMarkdown(post({ authorName: undefined, featuredImage: undefined }), imageMap);
    expect(markdown).not.toMatch(/^author:/m);
    expect(markdown).not.toMatch(/^image:/m);
    expect(warnings.some((warning) => warning.includes("Fil One Team"))).toBe(true);
  });

  it("refuses slugs that would escape the output folder", () => {
    expect(() => postToMarkdown(post({ slug: "blog/.." }), imageMap)).toThrow(/unusable slug/);
  });
});

describe("lists", () => {
  it("numbers ordered lists from their start attribute and indents nested items", () => {
    const { markdown } = postToMarkdown(
      post({ postBody: `<ol start="3"><li>Three</li><li>Four<ul><li>Nested</li></ul></li></ol>` })
    );
    expect(markdown).toContain("3. Three\n4. Four\n   - Nested");
  });
});
