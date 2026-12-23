/**
 * Sanitiser for blog article bodies before they go through
 * dangerouslySetInnerHTML.
 *
 * Allowlist, not blocklist: anything not named here is either dropped (dangerous
 * elements) or unwrapped to its text (unknown formatting). A blocklist has to
 * anticipate every vector — `xlink:href`, `srcdoc`, `<base>`, CSS `url()` — and
 * silently passes whatever it forgot.
 */

const ALLOWED_TAGS = new Set([
  "a", "b", "blockquote", "br", "caption", "code", "del", "em", "figcaption",
  "figure", "h1", "h2", "h3", "h4", "h5", "h6", "hr", "i", "img", "ins", "li",
  "ol", "p", "pre", "s", "small", "span", "strong", "sub", "sup", "table",
  "tbody", "td", "tfoot", "th", "thead", "tr", "u", "ul",
]);

/** Removed with their contents — their text is markup, not prose. */
const DROPPED_TAGS = new Set([
  "base", "embed", "form", "iframe", "input", "link", "math", "meta", "noscript",
  "object", "script", "select", "style", "svg", "template", "textarea", "title",
]);

const ALLOWED_ATTRIBUTES: Record<string, Set<string>> = {
  a: new Set(["href", "title", "target", "rel"]),
  img: new Set(["src", "srcset", "sizes", "alt", "title", "width", "height", "loading"]),
  td: new Set(["colspan", "rowspan"]),
  th: new Set(["colspan", "rowspan", "scope"]),
};

/** True for http(s)/mailto/tel and relative URLs; false for javascript:, data:, etc. */
export const isSafeUrl = (value: string) => {
  // Drop whitespace and control characters first — they can hide "java\nscript:".
  const url = Array.from(value)
    .filter((character) => character.charCodeAt(0) > 0x20)
    .join("");
  if (!url) return false;

  const scheme = url.match(/^([a-z][a-z0-9+.-]*):/i);
  if (!scheme) return true; // relative path, fragment, or protocol-relative URL
  return /^(https?|mailto|tel)$/i.test(scheme[1]);
};

/**
 * The URLs a browser would read from a srcset, following the HTML spec's parser.
 * Candidates look like "/a-800.jpg 800w, /a-1600.jpg 1600w". A comma inside a URL is
 * part of it, and a comma inside parentheses does not end a candidate. Whitespace is
 * only the five ASCII characters: any other space belongs to the URL.
 */
const getSrcsetUrls = (value: string) => {
  const isSpace = (character: string) => "\t\n\f\r ".includes(character);
  const urls: string[] = [];
  let position = 0;

  while (position < value.length) {
    if (isSpace(value[position]) || value[position] === ",") {
      position += 1;
      continue;
    }

    const start = position;
    while (position < value.length && !isSpace(value[position])) position += 1;
    let end = position;
    while (value[end - 1] === ",") end -= 1;
    urls.push(value.slice(start, end));
    // A trailing comma ends the candidate, so no size follows.
    if (end < position) continue;

    let isInParentheses = false;
    while (position < value.length && (isInParentheses || value[position] !== ",")) {
      if (value[position] === "(") isInParentheses = true;
      if (value[position] === ")") isInParentheses = false;
      position += 1;
    }
  }

  return urls;
};

/** True when a srcset lists at least one image and all of them have a safe URL. */
export const isSafeSrcset = (value: string) => {
  const urls = getSrcsetUrls(value);
  return urls.length > 0 && urls.every(isSafeUrl);
};

const sanitizeElement = (element: Element) => {
  const tag = element.tagName.toLowerCase();
  const allowed = ALLOWED_ATTRIBUTES[tag] ?? new Set<string>();

  for (const attribute of Array.from(element.attributes)) {
    const name = attribute.name.toLowerCase();
    if (!allowed.has(name)) {
      element.removeAttribute(attribute.name);
      continue;
    }
    if ((name === "href" || name === "src") && !isSafeUrl(attribute.value)) {
      element.removeAttribute(attribute.name);
    }
    if (name === "srcset" && !isSafeSrcset(attribute.value)) {
      element.removeAttribute(attribute.name);
    }
  }

  if (tag === "a" && element.getAttribute("target") === "_blank") {
    // Merge, don't overwrite — an author's rel="nofollow author" must survive.
    const tokens = new Set((element.getAttribute("rel") || "").split(/\s+/).filter(Boolean));
    tokens.add("noopener");
    tokens.add("noreferrer");
    element.setAttribute("rel", [...tokens].join(" "));
  }
};

/** Replace an element with its children, keeping the prose inside it. */
const unwrap = (element: Element) => {
  const parent = element.parentNode;
  if (!parent) {
    element.remove();
    return;
  }
  while (element.firstChild) parent.insertBefore(element.firstChild, element);
  parent.removeChild(element);
};

/**
 * Sanitise an article body for rendering.
 *
 * Needs a DOM: the browser's, or the jsdom window scripts/prerender.mjs installs
 * before rendering, which is how prerendered articles get their bodies. Without
 * one it returns "" rather than unsanitised HTML, and logs, so a new caller
 * without a DOM sees why its content vanished instead of shipping a silently
 * empty article.
 */
export function sanitizeHtml(html: string): string {
  if (!html) return "";

  if (typeof window === "undefined" || typeof window.DOMParser === "undefined") {
    // console.error, not warn: this branch is unreachable in normal operation,
    // so if it ever fires an article shipped with an empty body — a user-visible
    // defect worth alerting on, not routine noise.
    console.error(
      "sanitizeHtml: no DOM available, returning empty content. This is client-only — " +
        "render article bodies in the browser, or add a server-side DOM parser before calling it here."
    );
    return "";
  }

  const parsed = new window.DOMParser().parseFromString(html, "text/html");

  // Snapshot first: unwrapping mutates the tree while we walk it.
  for (const element of Array.from(parsed.body.querySelectorAll("*"))) {
    if (!element.isConnected) continue;
    const tag = element.tagName.toLowerCase();

    if (DROPPED_TAGS.has(tag)) {
      element.remove();
      continue;
    }
    if (!ALLOWED_TAGS.has(tag)) {
      unwrap(element);
      continue;
    }
    sanitizeElement(element);
  }

  return parsed.body.innerHTML;
}
