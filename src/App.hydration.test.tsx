import { describe, it, expect, afterEach } from "vitest";
import { act, lazy } from "react";
import { renderToString } from "react-dom/server";
import { hydrateRoot, type Root } from "react-dom/client";
import { RouteSuspense } from "./App";
import { signupUrl } from "./lib/console-url";

/**
 * The prerender runs under a localhost jsdom, so the static HTML always carries
 * the canonical console URL. On the filone.ai alias, hydration must end with the
 * alias console URL, without a hydration error, including for a lazy route whose
 * chunk loads after hydration starts (as every route does in App.tsx).
 *
 * React logs a dev-only "Prop `href` did not match" warning here: that is the
 * mismatch hydration leaves in place and syncConsoleLinks repairs.
 */
const realLocation = window.location;

// Lets React's act() flush hydration, effects and the lazy import.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function servedFrom(hostname: string) {
  Object.defineProperty(window, "location", {
    value: { ...realLocation, hostname },
    writable: true,
    configurable: true,
  });
}

const SignupLink = () => <a href={signupUrl()}>Start for free</a>;

describe("hydrating a prerendered route", () => {
  let root: Root | undefined;

  afterEach(() => {
    act(() => root?.unmount());
    root = undefined;
    document.body.innerHTML = "";
    Object.defineProperty(window, "location", {
      value: realLocation,
      writable: true,
      configurable: true,
    });
  });

  it("points console links at the alias console once hydrated on the alias", async () => {
    servedFrom("localhost");
    const container = document.createElement("div");
    container.innerHTML = renderToString(
      <RouteSuspense>
        <SignupLink />
      </RouteSuspense>,
    );
    document.body.appendChild(container);
    expect(container.querySelector("a")!.getAttribute("href")).toBe(
      "https://app.filone.com/login?screen_hint=signup",
    );

    servedFrom("filone.ai");
    const LazySignupLink = lazy(async () => ({ default: SignupLink }));
    const errors: unknown[] = [];
    await act(async () => {
      root = hydrateRoot(
        container,
        <RouteSuspense>
          <LazySignupLink />
        </RouteSuspense>,
        { onRecoverableError: (error) => errors.push(error) },
      );
    });

    expect(errors).toEqual([]);
    const link = container.querySelector("a")!;
    expect(link.getAttribute("href")).toBe("https://app.filone.ai/login?screen_hint=signup");
    expect(link.textContent).toBe("Start for free");
  });
});
