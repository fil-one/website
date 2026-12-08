import { describe, it, expect, vi, afterEach } from "vitest";
import { act, type ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { createRoot, hydrateRoot, type Root } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { StaticRouter } from "react-router-dom/server";

/**
 * Vercel serves dist/404.html, with a 404 status, for any path that has no
 * file in dist/. The prerender renders that file once, at a path no route
 * matches, so it must hydrate cleanly at whatever URL the visitor asked for:
 * an unknown blog slug or any other unknown path.
 */

vi.mock("@/lib/blogContent", () => ({
  postMetas: [],
  loadPostHtml: async (): Promise<string | undefined> => undefined,
  getLoadedPostHtml: (): string | undefined => undefined,
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const { default: BlogPost } = await import("./BlogPost");
const { default: NotFound } = await import("./NotFound");

const routes: ReactNode = (
  <Routes>
    <Route path="/blog/:slug" element={<BlogPost />} />
    <Route path="*" element={<NotFound />} />
  </Routes>
);

describe("hydrating the prerendered 404 page", () => {
  let root: Root | undefined;

  afterEach(() => {
    act(() => root?.unmount());
    root = undefined;
    document.body.innerHTML = "";
    document.head.innerHTML = "";
  });

  it.each([["an unknown blog slug", "/blog/a-renamed-post"], ["an unknown page", "/pricing/old-plan"]])(
    "hydrates at %s, then names the path",
    async (_label, url) => {
      const container = document.createElement("div");
      container.innerHTML = renderToString(<StaticRouter location="/__not-found__">{routes}</StaticRouter>);
      document.body.appendChild(container);
      expect(container.textContent).toContain("Page not found");
      expect(container.textContent).not.toContain("__not-found__");

      const errors: unknown[] = [];
      await act(async () => {
        root = hydrateRoot(container, <MemoryRouter initialEntries={[url]}>{routes}</MemoryRouter>, {
          onRecoverableError: (error) => errors.push(error),
        });
      });
      expect(errors).toEqual([]);

      // React only warns about mismatched attributes (aria-current, class), once
      // per run, and leaves them as the server rendered them. So compare the
      // hydrated page with the same URL rendered from scratch on the client.
      const fresh = document.createElement("div");
      const freshRoot = createRoot(fresh);
      await act(async () => {
        freshRoot.render(<MemoryRouter initialEntries={[url]}>{routes}</MemoryRouter>);
      });
      // Server HTML keeps React's <!-- --> text separators; ignore comments.
      const markup = (el: Element) => el.innerHTML.replace(/<!--[\s\S]*?-->/g, "");
      const expected = markup(fresh);
      act(() => freshRoot.unmount());
      expect(markup(container)).toBe(expected);
      // The prerendered navbar highlights nothing, so neither does the client.
      expect(container.querySelectorAll("[aria-current]")).toHaveLength(0);
      expect(container.querySelector("code")?.textContent).toBe(url);
      expect(document.title).toBe("Page not found · Fil One");
      expect(document.querySelector('meta[name="robots"]')?.getAttribute("content")).toBe("noindex");
    }
  );
});
