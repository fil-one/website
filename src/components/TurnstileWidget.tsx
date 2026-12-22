import { useEffect, useRef } from "react";

/**
 * Cloudflare Turnstile, the check that a form is filled in by a person. The
 * widget issues a token; the forms endpoint verifies it with Cloudflare before
 * it writes anything. Most visitors never see a challenge: the widget shows a
 * small "Verifying" box that turns into a tick.
 *
 * It is strictly necessary for the form to work, so it loads without waiting
 * for the analytics consent banner.
 *
 * See https://developers.cloudflare.com/turnstile/get-started/client-side-rendering/
 */

/**
 * Cloudflare's published testing site key, which always passes. Used when the
 * build sets no key (local dev and Vercel previews); the production endpoint
 * refuses its tokens, so it can never stand in for the real key there.
 */
const TESTING_SITE_KEY = "1x00000000000000000000AA";

const TURNSTILE_SITE_KEY: string =
  import.meta.env.VITE_TURNSTILE_SITE_KEY || TESTING_SITE_KEY;

const SCRIPT_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

interface TurnstileApi {
  render: (container: HTMLElement, options: Record<string, unknown>) => string;
  reset: (widgetId: string) => void;
  remove: (widgetId: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

/**
 * What a form shows when the check cannot run, for example behind a content
 * blocker. A form in another language shows its own text instead.
 */
export const TURNSTILE_FAILED_MESSAGE =
  "The spam check couldn't load. Turn off any content blocker for this page and reload it, or email support@filone.com.";

let scriptPromise: Promise<TurnstileApi> | undefined;

/** Load Cloudflare's script once per page, however many widgets ask for it. */
function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  scriptPromise ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT_SRC;
    script.async = true;
    const fail = () => {
      // Let a later mount try again, e.g. after the visitor's connection returns.
      scriptPromise = undefined;
      reject(new Error("Turnstile did not load"));
    };
    script.onload = () => (window.turnstile ? resolve(window.turnstile) : fail());
    script.onerror = fail;
    document.head.appendChild(script);
  });
  return scriptPromise;
}

export const TurnstileWidget = ({
  action,
  onToken,
  onFailure,
  resetSignal,
}: {
  /** Ties the token to one form; the endpoint refuses a token from another. */
  action: string;
  /** Called with a fresh token, and with null when it expires or is spent. */
  onToken: (token: string | null) => void;
  /**
   * Called when the check cannot load or run, so the form can say so instead of
   * asking the visitor to wait. Cloudflare may still recover and call onToken.
   */
  onFailure: () => void;
  /** Change it to get a new token, e.g. after a submission spent the last one. */
  resetSignal: number;
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | null>(null);
  // The latest callbacks, so a parent re-render does not re-create the widget.
  const onTokenRef = useRef(onToken);
  onTokenRef.current = onToken;
  const onFailureRef = useRef(onFailure);
  onFailureRef.current = onFailure;

  useEffect(() => {
    let cancelled = false;
    loadTurnstile()
      .then((turnstile) => {
        if (cancelled || !containerRef.current) return;
        widgetIdRef.current = turnstile.render(containerRef.current, {
          sitekey: TURNSTILE_SITE_KEY,
          action,
          size: "flexible",
          theme: "light",
          callback: (token: string) => onTokenRef.current(token),
          "expired-callback": () => onTokenRef.current(null),
          "error-callback": () => {
            onTokenRef.current(null);
            onFailureRef.current();
          },
        });
      })
      .catch(() => {
        if (!cancelled) onFailureRef.current();
      });
    return () => {
      cancelled = true;
      if (widgetIdRef.current) window.turnstile?.remove(widgetIdRef.current);
      widgetIdRef.current = null;
    };
  }, [action]);

  useEffect(() => {
    if (resetSignal === 0 || !widgetIdRef.current) return;
    onTokenRef.current(null);
    window.turnstile?.reset(widgetIdRef.current);
  }, [resetSignal]);

  // Reserves the widget's height so the form does not jump when it appears.
  return <div ref={containerRef} className="min-h-[65px] w-full" />;
};
