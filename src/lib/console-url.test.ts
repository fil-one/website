import { describe, it, expect, afterEach } from "vitest";
import { consoleOrigin, consoleUrl, signupUrl, syncConsoleLinks } from "./console-url";

/**
 * jsdom's window.location.hostname is read-only, so each case swaps in a stub and
 * the afterEach puts the real one back.
 */
const realLocation = window.location;

function servedFrom(hostname: string) {
  Object.defineProperty(window, "location", {
    value: { ...realLocation, hostname },
    writable: true,
    configurable: true,
  });
}

describe("console-url", () => {
  afterEach(() => {
    Object.defineProperty(window, "location", {
      value: realLocation,
      writable: true,
      configurable: true,
    });
  });

  it("uses the canonical console on the canonical site", () => {
    servedFrom("www.filone.com");
    expect(consoleOrigin()).toBe("https://app.filone.com");
  });

  // The point of the alias: a visitor on it stays on the alias's own console, and is
  // never sent to a console on another domain.
  it.for([["filone.ai"], ["www.filone.ai"], ["FILONE.AI"]])(
    "keeps visitors on the alias console when served from %s",
    ([hostname]) => {
      servedFrom(hostname);
      expect(consoleOrigin()).toBe("https://app.filone.ai");
    },
  );

  it.for([
    ["an unrelated host", "example.com"],
    ["a suffix attack", "filone.ai.example.com"],
    ["a host merely containing the alias", "notfilone.ai"],
    ["the previous canonical site", "www.fil.one"],
    ["local development", "localhost"],
  ])("falls back to the canonical console for %s", ([, hostname]) => {
    servedFrom(hostname);
    expect(consoleOrigin()).toBe("https://app.filone.com");
  });

  it("appends the requested path", () => {
    servedFrom("filone.ai");
    expect(consoleUrl("/login")).toBe("https://app.filone.ai/login");
  });

  it("returns the bare origin when given no path", () => {
    servedFrom("www.filone.com");
    expect(consoleOrigin()).toBe("https://app.filone.com");
  });

  it("builds the sign-up URL on the current host's console", () => {
    servedFrom("filone.ai");
    expect(signupUrl()).toBe("https://app.filone.ai/login?screen_hint=signup");
    servedFrom("www.filone.com");
    expect(signupUrl()).toBe("https://app.filone.com/login?screen_hint=signup");
  });

  describe("syncConsoleLinks", () => {
    const linksIn = (html: string) => {
      const root = document.createElement("div");
      root.innerHTML = html;
      syncConsoleLinks(root);
      return [...root.querySelectorAll("a")].map((a) => a.getAttribute("href"));
    };
    const PRERENDERED = `
      <a href="https://app.filone.com">app</a>
      <a href="https://app.filone.com/login">log in</a>
      <a href="https://app.filone.com/login?screen_hint=signup">sign up</a>
      <a href="https://app.filone.com.example.com/x">lookalike</a>
      <a href="https://docs.filone.com">docs</a>
      <a href="/pricing">pricing</a>`;

    it("moves prerendered console links to the alias console on the alias", () => {
      servedFrom("filone.ai");
      expect(linksIn(PRERENDERED)).toEqual([
        "https://app.filone.ai",
        "https://app.filone.ai/login",
        "https://app.filone.ai/login?screen_hint=signup",
        "https://app.filone.com.example.com/x",
        "https://docs.filone.com",
        "/pricing",
      ]);
    });

    it("leaves every link alone on the canonical site", () => {
      servedFrom("www.filone.com");
      expect(linksIn(PRERENDERED)).toEqual([
        "https://app.filone.com",
        "https://app.filone.com/login",
        "https://app.filone.com/login?screen_hint=signup",
        "https://app.filone.com.example.com/x",
        "https://docs.filone.com",
        "/pricing",
      ]);
    });
  });
});
