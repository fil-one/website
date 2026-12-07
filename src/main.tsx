import { createRoot, hydrateRoot } from "react-dom/client";
import App from "./App.tsx";
import { articleSlugFromPath, preloadBlogPost } from "./lib/blog";
import "./index.css";

const rootElement = document.getElementById("root")!;

const start = () => {
  // When the prerender has put content into the HTML, hydrate it rather than
  // mounting fresh, which preserves the prerendered DOM for crawlers.
  if (rootElement.hasChildNodes()) {
    hydrateRoot(rootElement, <App />);
  } else {
    createRoot(rootElement).render(<App />);
  }
};

// A prerendered article's HTML includes its body, which on the client is a lazy
// chunk. Load it before hydrating so the first render matches the HTML instead
// of replacing the article with "Loading article…". The page is already visible
// meanwhile; this only delays interactivity by one small request.
const articleSlug = articleSlugFromPath(window.location.pathname);
if (articleSlug) {
  preloadBlogPost(articleSlug).catch(() => {}).finally(start);
} else {
  start();
}
