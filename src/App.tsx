import { lazy, Suspense, useEffect } from "react";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import type { ReactNode } from "react";
import { routeDefs, notFoundLoad } from "./routes";
import { syncConsoleLinks } from "./lib/console-url";
import { rememberVisitSource } from "./lib/visitSource";

// Built once at module scope — lazy() must not be re-created on every render,
// or React remounts (and re-fetches) the chunk on each render pass.
const lazyRoutes = routeDefs.map(({ path, load }) => ({ path, Component: lazy(load) }));
const NotFound = lazy(notFoundLoad);

/**
 * App-wide providers wrapper — no router dependency. Currently empty (no page
 * uses a query client, toasts or tooltips); kept as the single place to add
 * one. Used both by the client entry (App) and the SSR entry (entry-server.tsx).
 */
export const AppShell = ({ children }: { children: ReactNode }) => <>{children}</>;

/**
 * Hydration keeps the prerendered console hrefs (always the canonical console),
 * so on the filone.ai alias they are rewritten after hydration. See
 * src/lib/console-url.ts. Renders nothing.
 */
const ConsoleLinkSync = (): null => {
  useEffect(() => {
    syncConsoleLinks();
  }, []);
  return null;
};

/**
 * Records the visit's first page, its referrer and UTM tags, which forms send
 * with each submission (src/lib/visitSource.ts). Client only: the prerender
 * never runs effects. Renders nothing.
 */
const VisitSourceRecorder = (): null => {
  useEffect(() => {
    rememberVisitSource();
  }, []);
  return null;
};

/**
 * The Suspense boundary around the route tree. Shared by the client (AppContent)
 * and the SSR entry (entry-server.tsx) so both render the same tree: hydration
 * expects the server HTML to contain this boundary's <!--$--> marker, and a
 * server tree without it makes React throw a hydration mismatch (#418) and
 * client-render the whole root (#423), discarding the prerendered DOM.
 *
 * ConsoleLinkSync sits inside the boundary so its effect runs once the page in
 * it has hydrated, which for a lazy route is after its chunk has loaded.
 */
export const RouteSuspense = ({ children }: { children: ReactNode }) => (
  <Suspense fallback={<div style={{ minHeight: "100vh", backgroundColor: "#FFFFFF" }} />}>
    {children}
    <ConsoleLinkSync />
    <VisitSourceRecorder />
  </Suspense>
);

/**
 * Client routes — each page is a separate lazy chunk, so a visitor only
 * downloads the JS for the route they're on. Wrapped in a single Suspense so
 * client-side navigation to a route whose chunk hasn't loaded yet shows a
 * neutral fallback instead of an unstyled blank flash; direct/first loads are
 * unaffected since the prerendered HTML for that route is already in the DOM
 * and hydrates in place once its chunk arrives.
 *
 * SSR/prerendering (entry-server.tsx) does not use these lazy routes, since
 * renderToString can't wait on a lazy import's promise. It renders
 * eagerly-resolved routes built from the same routeDefs in ./routes, inside the
 * same RouteSuspense so the two trees match for hydration.
 */
export const AppContent = () => (
  <RouteSuspense>
    <Routes>
      {lazyRoutes.map(({ path, Component }) => (
        <Route key={path} path={path} element={<Component />} />
      ))}
      {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
      <Route path="*" element={<NotFound />} />
    </Routes>
  </RouteSuspense>
);

/** Full client-side app. */
const App = () => (
  <AppShell>
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <AppContent />
    </BrowserRouter>
  </AppShell>
);

export default App;
