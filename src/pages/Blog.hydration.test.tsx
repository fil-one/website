import { describe, it, expect, vi, afterEach } from "vitest";
import { act } from "react";
import { renderToString } from "react-dom/server";
import { hydrateRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { StaticRouter } from "react-router-dom/server";
import type { BlogPostMeta } from "@/types/blog";

/**
 * /blog is prerendered with no query string. A shared filtered link
 * (/blog?q=…) must hydrate that HTML without a mismatch, then apply the filter.
 */

vi.mock("@/lib/blogContent", () => {
  const meta = (slug: string, title: string, date: string, tags: string[]): BlogPostMeta => ({
    slug,
    id: slug,
    title,
    description: `${title} description`,
    excerpt: `${title} description`,
    date,
    tags,
    draft: false,
  });
  return {
    postMetas: [
      meta("egress-fees", "Egress fees explained", "2026-11-01T00:00:00.000Z", ["Pricing"]),
      meta("neoclouds", "Storage for neoclouds", "2026-10-01T00:00:00.000Z", ["Company"]),
      meta("backups", "Backups that restore", "2026-09-01T00:00:00.000Z", ["Company"]),
    ],
    loadPostHtml: async (): Promise<string | undefined> => undefined,
    getLoadedPostHtml: (): string | undefined => undefined,
  };
});

// Lets React's act() flush hydration and effects.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const { default: Blog } = await import("./Blog");

describe("hydrating the prerendered blog index", () => {
  let root: Root | undefined;

  afterEach(() => {
    act(() => root?.unmount());
    root = undefined;
    document.body.innerHTML = "";
  });

  it.each([
    ["a search", "/blog?q=neocloud", ["Storage for neoclouds"]],
    ["a category", "/blog?category=company", ["Storage for neoclouds", "Backups that restore"]],
  ])("hydrates a shared link with %s, then applies it", async (_label, url, expected) => {
    const container = document.createElement("div");
    container.innerHTML = renderToString(
      <StaticRouter location="/blog">
        <Blog />
      </StaticRouter>
    );
    document.body.appendChild(container);
    // The prerendered HTML lists every post.
    expect(container.textContent).toContain("Egress fees explained");

    const errors: unknown[] = [];
    await act(async () => {
      root = hydrateRoot(
        container,
        <MemoryRouter initialEntries={[url]}>
          <Blog />
        </MemoryRouter>,
        { onRecoverableError: (error) => errors.push(error) }
      );
    });

    expect(errors).toEqual([]);
    for (const title of expected) expect(container.textContent).toContain(title);
    expect(container.textContent).not.toContain("Egress fees explained");
  });
});
