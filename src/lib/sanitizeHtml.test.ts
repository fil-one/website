import { describe, it, expect, vi } from "vitest";
import { isSafeSrcset, isSafeUrl, sanitizeHtml } from "./sanitizeHtml";

describe("sanitizeHtml", () => {
  it("drops script, style and iframe elements with their contents", () => {
    const html = sanitizeHtml(
      '<p>Keep</p><script>alert(1)</script><style>p{color:red}</style><iframe src="https://x"></iframe>'
    );
    expect(html).toBe("<p>Keep</p>");
  });

  it("strips event-handler attributes", () => {
    expect(sanitizeHtml('<p onclick="alert(1)">Hi</p>')).toBe("<p>Hi</p>");
    expect(sanitizeHtml('<img src="https://x/a.png" onerror="alert(1)">')).not.toContain("onerror");
  });

  it("removes javascript: and data: URLs but keeps http and relative ones", () => {
    expect(sanitizeHtml('<a href="javascript:alert(1)">x</a>')).toBe("<a>x</a>");
    expect(sanitizeHtml('<a href="java\tscript:alert(1)">x</a>')).toBe("<a>x</a>");
    expect(sanitizeHtml('<img src="data:text/html,<script>">')).toBe("<img>");
    expect(sanitizeHtml('<a href="https://fil.one">x</a>')).toBe('<a href="https://fil.one">x</a>');
    expect(sanitizeHtml('<a href="/pricing">x</a>')).toBe('<a href="/pricing">x</a>');
  });

  it("unwraps unknown elements but keeps their text", () => {
    expect(sanitizeHtml("<section><p>Body</p></section>")).toBe("<p>Body</p>");
    expect(sanitizeHtml("<marquee>Text</marquee>")).toBe("Text");
  });

  it("keeps only allowlisted attributes", () => {
    expect(sanitizeHtml('<p class="hs-cta" id="x" style="color:red">Hi</p>')).toBe("<p>Hi</p>");
    expect(sanitizeHtml('<img src="/a.png" alt="A" width="10">')).toBe('<img src="/a.png" alt="A" width="10">');
    expect(sanitizeHtml('<table><tr><td colspan="2">A</td></tr></table>')).toContain('colspan="2"');
  });

  it("keeps srcset and sizes, so article images stay responsive", () => {
    const image = '<img src="/a.jpg" srcset="/a-720.jpg 720w, /a-1440.jpg 1440w" sizes="100vw" alt="A">';
    expect(sanitizeHtml(image)).toBe(image);
  });

  it.each([
    ["only", "javascript:alert(1) 1x"],
    ["first", "javascript:alert(1) 1x, /a.jpg 2x"],
    ["last", "/a.jpg 1x, javascript:alert(1) 2x"],
    ["last, after a candidate with no size", "/a.jpg, javascript:alert(1) 2x"],
    ["first, with no size", "javascript:alert(1), /a.jpg 2x"],
    ["last, after a comma in parentheses", "/a (, b)c,javascript:alert(1) 1x"],
    ["last, after a non-breaking space", "\u00a0 /a,javascript:alert(1) 1x"],
  ])("drops a srcset whose %s image has an unsafe URL", (_position, srcset) => {
    expect(sanitizeHtml(`<img src="/a.jpg" srcset="${srcset}">`)).toBe('<img src="/a.jpg">');
  });

  it.each([
    ["a comma inside a URL", "/w_720,q_80/a.jpg 720w, /b.jpg 1440w"],
    ["no size", "/a.jpg, /b.jpg 2x"],
    ["line breaks between images", "/a.jpg 1x,\n  /b.jpg 2x"],
  ])("keeps a safe srcset with %s", (_label, srcset) => {
    expect(sanitizeHtml(`<img srcset="${srcset}">`)).toBe(`<img srcset="${srcset}">`);
  });

  it("checks a long run of commas without slowing down", { timeout: 1000 }, () => {
    expect(isSafeSrcset(`/a.jpg 1x${",".repeat(100_000)}`)).toBe(true);
  });

  it("forces noopener on target=_blank links", () => {
    expect(sanitizeHtml('<a href="https://x" target="_blank">x</a>')).toContain('rel="noopener noreferrer"');
  });

  it("returns an empty string for empty input", () => {
    expect(sanitizeHtml("")).toBe("");
  });
});

describe("isSafeUrl", () => {
  it.each(["https://fil.one", "http://fil.one", "mailto:hi@fil.one", "tel:+1", "/blog", "#anchor", "//cdn.fil.one/a.png"])(
    "allows %s",
    (url) => expect(isSafeUrl(url)).toBe(true)
  );

  it.each(["javascript:alert(1)", " javascript:alert(1)", "JaVaScRiPt:alert(1)", "data:text/html,x", "vbscript:x", ""])(
    "rejects %s",
    (url) => expect(isSafeUrl(url)).toBe(false)
  );
});

describe("rel handling", () => {
  it("keeps existing rel tokens when adding noopener", () => {
    const html = sanitizeHtml('<a href="https://x" target="_blank" rel="nofollow author">x</a>');
    const rel = html.match(/rel="([^"]*)"/)?.[1].split(" ").sort();
    expect(rel).toEqual(["author", "nofollow", "noopener", "noreferrer"]);
  });

  it("does not duplicate tokens already present", () => {
    const html = sanitizeHtml('<a href="https://x" target="_blank" rel="noopener">x</a>');
    expect(html.match(/rel="([^"]*)"/)?.[1]).toBe("noopener noreferrer");
  });

  it("leaves rel alone on same-tab links", () => {
    expect(sanitizeHtml('<a href="https://x" rel="nofollow">x</a>')).toContain('rel="nofollow"');
  });
});

describe("without a DOM", () => {
  it("returns empty content and says why, instead of emitting raw HTML", () => {
    const { DOMParser } = window;
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    // Simulate a server/prerender environment.
    delete window.DOMParser;

    try {
      expect(sanitizeHtml("<p>Body</p><script>alert(1)</script>")).toBe("");
      expect(error).toHaveBeenCalledWith(expect.stringContaining("client-only"));
    } finally {
      window.DOMParser = DOMParser;
      error.mockRestore();
    }
  });
});
