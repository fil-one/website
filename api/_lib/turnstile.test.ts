// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { verifyTurnstileToken } from "./turnstile.js";

const mockFetch = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();

function answer(body: unknown, status = 200): void {
  mockFetch.mockResolvedValue(new Response(JSON.stringify(body), { status }));
}

/** A check in production of a token for `any-form`; each test overrides what it is about. */
function verify(overrides: { isProduction?: boolean } = {}) {
  return verifyTurnstileToken({
    token: "any-token",
    expectedAction: "any-form",
    secretKey: "any-secret",
    isProduction: true,
    ...overrides,
  });
}

describe("verifyTurnstileToken", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", mockFetch);
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    mockFetch.mockReset();
  });

  it("accepts a token Cloudflare passes for the expected form", async () => {
    answer({ success: true, action: "any-form" });

    await expect(verify()).resolves.toStrictEqual({ valid: true });
  });

  it("sends the secret and the token to siteverify", async () => {
    answer({ success: true, action: "any-form" });

    await verify();

    const [url, init] = mockFetch.mock.calls[0]!;
    expect(url).toBe("https://challenges.cloudflare.com/turnstile/v0/siteverify");
    expect(Object.fromEntries(init!.body as URLSearchParams)).toStrictEqual({
      secret: "any-secret",
      response: "any-token",
    });
  });

  it("refuses a token Cloudflare refuses, with its reasons", async () => {
    answer({ success: false, "error-codes": ["timeout-or-duplicate"] });

    await expect(verify()).resolves.toStrictEqual({
      valid: false,
      reason: "rejected",
      errorCodes: ["timeout-or-duplicate"],
    });
  });

  it("refuses a token solved on another form", async () => {
    answer({ success: true, action: "another-form" });

    await expect(verify()).resolves.toStrictEqual({
      valid: false,
      reason: "rejected",
      errorCodes: ["action-mismatch"],
    });
  });

  it("accepts a testing-key answer, which carries no action, outside production", async () => {
    answer({ success: true, metadata: { result_with_testing_key: true } });

    await expect(verify({ isProduction: false })).resolves.toStrictEqual({ valid: true });
  });

  it("refuses a testing-key answer in production", async () => {
    answer({ success: true, metadata: { result_with_testing_key: true } });

    await expect(verify()).resolves.toStrictEqual({
      valid: false,
      reason: "rejected",
      errorCodes: ["testing-key-in-production"],
    });
  });

  it.each([
    ["the request fails", () => mockFetch.mockRejectedValue(new Error("any network error"))],
    ["Cloudflare answers with a server error", () => answer({}, 500)],
    [
      "the answer is not JSON",
      () => mockFetch.mockResolvedValue(new Response("not json", { status: 200 })),
    ],
  ])("reports Cloudflare unavailable when %s", async (_case, arrange) => {
    arrange();

    await expect(verify()).resolves.toStrictEqual({ valid: false, reason: "unavailable" });
  });
});
