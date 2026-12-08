import { createRoot, hydrateRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";

const rootElement = document.getElementById("root")!;

// When scripts/prerender.mjs has rendered the page into the HTML, hydrate it
// rather than mounting fresh, which keeps the prerendered DOM in place.
if (rootElement.hasChildNodes()) {
  hydrateRoot(rootElement, <App />);
} else {
  createRoot(rootElement).render(<App />);
}
