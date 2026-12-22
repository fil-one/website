import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  WAITLIST_ENDPOINT,
  buildWaitlistRequest,
  submitWaitlist,
  type WaitlistFields,
  type WaitlistRequest,
} from "./encryptionBetaWaitlist";

const ANY_SOURCE = { landingPage: "https://www.filone.com/any-page" };

function buildFields(overrides: Partial<WaitlistFields> = {}): WaitlistFields {
  return {
    name: "any-name",
    email: "any@example.com",
    company: "",
    extraDetails: "",
    marketingOptIn: false,
    ...overrides,
  };
}

describe("buildWaitlistRequest", () => {
  it("sends consent, the token and the visit source with the trimmed fields", () => {
    expect(
      buildWaitlistRequest(
        buildFields({
          name: "  Ada Lovelace ",
          email: " ada@example.com ",
          company: " Acme ",
          marketingOptIn: true,
        }),
        "any-token",
        ANY_SOURCE,
      ),
    ).toStrictEqual({
      email: "ada@example.com",
      name: "Ada Lovelace",
      company: "Acme",
      consent: true,
      marketingOptIn: true,
      turnstileToken: "any-token",
      source: ANY_SOURCE,
    });
  });

  it.each([
    ["company", { company: "   " }],
    ["extraDetails", { extraDetails: "" }],
  ])("leaves out %s when it is empty", (key, overrides) => {
    expect(buildWaitlistRequest(buildFields(overrides), "any-token", ANY_SOURCE)).not.toHaveProperty(
      key,
    );
  });

  it("passes a filled honeypot through, so the endpoint can drop the submission", () => {
    expect(
      buildWaitlistRequest(buildFields({ extraDetails: "any text" }), "any-token", ANY_SOURCE),
    ).toMatchObject({ extraDetails: "any text" });
  });
});

describe("submitWaitlist", () => {
  const mockFetch = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();
  const request: WaitlistRequest = buildWaitlistRequest(buildFields(), "any-token", ANY_SOURCE);

  function answer(status: number, body: unknown) {
    mockFetch.mockResolvedValue(new Response(JSON.stringify(body), { status }));
  }

  beforeEach(() => {
    mockFetch.mockReset();
    vi.stubGlobal("fetch", mockFetch);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("posts the request as JSON to the endpoint on this origin", async () => {
    answer(200, { status: "joined" });

    await expect(submitWaitlist(request)).resolves.toStrictEqual({ ok: true });

    const [url, init] = mockFetch.mock.calls[0];
    expect(url).toBe(WAITLIST_ENDPOINT);
    expect(init).toMatchObject({ method: "POST", headers: { "Content-Type": "application/json" } });
    expect(JSON.parse(init!.body as string)).toStrictEqual(request);
  });

  it.each([
    [400, "The spam check failed. Reload the page and try again."],
    [502, "We couldn't save your signup. Try again in a minute."],
    [503, "We couldn't check this form right now. Try again in a minute."],
  ])("shows the endpoint's message on a %i", async (status, message) => {
    answer(status, { message });

    await expect(submitWaitlist(request)).resolves.toStrictEqual({ ok: false, error: message });
  });

  it("shows a generic message when the endpoint refused the body itself", async () => {
    // The parser's issues mean the page sent something malformed; its message is for developers.
    answer(400, { message: "Invalid request body.", issues: [{ path: ["source"] }] });

    await expect(submitWaitlist(request)).resolves.toStrictEqual({
      ok: false,
      error: "Something went wrong. Try again in a minute.",
    });
  });

  it("names the email field when the endpoint refused the address", async () => {
    answer(400, { message: "Invalid request body.", issues: [{ path: ["email"] }] });

    await expect(submitWaitlist(request)).resolves.toStrictEqual({
      ok: false,
      invalidField: "email",
    });
  });

  it("shows a generic message for a status the endpoint does not explain", async () => {
    answer(500, { message: "Internal Server Error" });

    await expect(submitWaitlist(request)).resolves.toStrictEqual({
      ok: false,
      error: "Something went wrong. Try again in a minute.",
    });
  });

  it("tells the visitor to check their connection when the request never arrives", async () => {
    mockFetch.mockRejectedValue(new TypeError("Failed to fetch"));

    await expect(submitWaitlist(request)).resolves.toStrictEqual({
      ok: false,
      error: "We couldn't reach Fil One. Check your connection and try again.",
    });
  });
});
