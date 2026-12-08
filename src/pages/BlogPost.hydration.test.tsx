import { describe, it, expect, vi, afterEach } from "vitest";
import { act } from "react";
import { renderToString } from "react-dom/server";
import { hydrateRoot, type Root } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { StaticRouter } from "react-router-dom/server";

/**
 * Vercel serves dist/404.html for any /blog/<slug> with no prerendered page.
 * The prerender renders that file at /blog/__not-found__, so it must hydrate
 * cleanly at whatever unknown slug the visitor actually asked for.
 */

vi.mock("@/lib/blogContent", () => ({
  postMetas: [],
  loadPostHtml: async (): Promise<string | undefined> => undefined,
  getLoadedPostHtml: (): string | undefined => undefined,
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const { default: BlogPost } = await import("./BlogPost");

const routes = (
  <Routes>
    <Route path="/blog/:slug" element={<BlogPost />} />
  </Routes>
);

describe("hydrating the prerendered 404 page", () => {
  let root: Root | undefined;

  afterEach(() => {
    act(() => root?.unmount());
    root = undefined;
    document.body.innerHTML = "";
  });

  it("matches the article-not-found view for any unknown slug", async () => {
    const container = document.createElement("div");
    container.innerHTML = renderToString(<StaticRouter location="/blog/__not-found__">{routes}</StaticRouter>);
    document.body.appendChild(container);
    expect(container.textContent).toContain("Article not found");

    const errors: unknown[] = [];
    await act(async () => {
      root = hydrateRoot(container, <MemoryRouter initialEntries={["/blog/a-renamed-post"]}>{routes}</MemoryRouter>, {
        onRecoverableError: (error) => errors.push(error),
      });
    });

    expect(errors).toEqual([]);
    expect(container.textContent).toContain("Article not found");
    expect(document.querySelector('meta[name="robots"]')?.getAttribute("content")).toBe("noindex");
  });
});
