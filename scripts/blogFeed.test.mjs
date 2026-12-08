import { describe, it, expect } from "vitest";
import { articleHead, buildRss, jsonLdScript } from "./blogFeed.mjs";

const BASE = "https://www.filone.com";

const article = (overrides = {}) => ({
  path: "/blog/egress-fees",
  slug: "egress-fees",
  title: "Why egress fees break AI budgets",
  description: "How egress pricing changes the cost of training runs.",
  date: "2026-11-18T09:30:00.000Z",
  author: "Jane Example",
  image: "/blog/egress-fees/cover.png",
  tags: ["AI & data", "Pricing"],
  ...overrides,
});

describe("articleHead", () => {
  it("builds the title, canonical, absolute image and BlogPosting data", () => {
    const head = articleHead(article(), BASE);
    expect(head).toMatchObject({
      title: "Why egress fees break AI budgets · Fil One",
      description: "How egress pricing changes the cost of training runs.",
      canonical: "https://www.filone.com/blog/egress-fees",
      image: "https://www.filone.com/blog/egress-fees/cover.png",
    });
    expect(head.jsonLd).toMatchObject({
      "@type": "BlogPosting",
      headline: "Why egress fees break AI budgets",
      datePublished: "2026-11-18T09:30:00.000Z",
      image: "https://www.filone.com/blog/egress-fees/cover.png",
      author: { "@type": "Person", name: "Jane Example" },
    });
  });

  it("falls back to the site image, the blog description and the organisation byline", () => {
    const head = articleHead(article({ image: undefined, description: "", author: undefined, date: undefined }), BASE);
    expect(head.image).toBe("https://www.filone.com/og-image.png");
    expect(head.description).toMatch(/^Ideas and practical guidance/);
    expect(head.jsonLd.author).toEqual({ "@type": "Organization", name: "Fil One" });
    expect(head.jsonLd).not.toHaveProperty("image");
    expect(head.jsonLd).not.toHaveProperty("datePublished");
  });

  it("credits the team byline to the organisation, not a person", () => {
    expect(articleHead(article({ author: "Fil One Team" }), BASE).jsonLd.author).toEqual({
      "@type": "Organization",
      name: "Fil One",
    });
  });
});

describe("jsonLdScript", () => {
  it("can't be closed early by a title containing </script>", () => {
    const tag = jsonLdScript({ headline: "</script><script>alert(1)</script><!--" });
    expect(tag.match(/<\/script>/g)).toHaveLength(1);
    expect(tag).not.toContain("<!--");
    expect(JSON.parse(tag.replace(/^<script[^>]*>|<\/script>$/g, "")).headline).toBe(
      "</script><script>alert(1)</script><!--"
    );
  });
});

describe("buildRss", () => {
  it("lists articles with stable GUIDs on the original origin", () => {
    const xml = buildRss([article(), article({ slug: "older", path: "/blog/older", title: "Older", date: "2026-01-01" })], {
      baseUrl: BASE,
    });
    expect(xml).toContain("<title>Why egress fees break AI budgets</title>");
    expect(xml).toContain("<link>https://www.filone.com/blog/egress-fees</link>");
    expect(xml).toContain('<guid isPermaLink="false">https://www.fil.one/blog/egress-fees</guid>');
    expect(xml).toContain("<pubDate>Wed, 18 Nov 2026 09:30:00 GMT</pubDate>");
    expect(xml).toContain("<category>AI &amp; data</category>");
    expect(xml).toContain("<lastBuildDate>Wed, 18 Nov 2026 09:30:00 GMT</lastBuildDate>");
    expect(xml.indexOf("egress-fees")).toBeLessThan(xml.indexOf("/blog/older"));
  });

  it("escapes markup in titles and omits missing dates", () => {
    const xml = buildRss([article({ title: `Tom's "S3" <guide> & more`, date: undefined })], {
      baseUrl: BASE,
      buildDate: new Date("2026-12-07T00:00:00Z"),
    });
    expect(xml).toContain("<title>Tom&apos;s &quot;S3&quot; &lt;guide&gt; &amp; more</title>");
    expect(xml).not.toContain("<pubDate>");
    expect(xml).toContain("<lastBuildDate>Mon, 07 Dec 2026 00:00:00 GMT</lastBuildDate>");
  });

  it("is a valid empty feed with no posts and caps at 50 items", () => {
    expect(buildRss([], { baseUrl: BASE })).not.toContain("<item>");
    const many = Array.from({ length: 60 }, (_, i) => article({ slug: `p${i}`, path: `/blog/p${i}` }));
    expect(buildRss(many, { baseUrl: BASE }).match(/<item>/g)).toHaveLength(50);
  });
});
