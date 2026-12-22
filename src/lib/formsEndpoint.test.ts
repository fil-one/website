import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildCommonRequest, optionalField, submitForm } from "./formsEndpoint";

const ANY_SOURCE = { landingPage: "https://www.filone.com/any-page" };

describe("buildCommonRequest", () => {
  it("sends consent, the opt-in, the token and the visit source", () => {
    expect(
      buildCommonRequest({ extraDetails: "", marketingOptIn: true }, "any-token", ANY_SOURCE),
    ).toStrictEqual({
      consent: true,
      marketingOptIn: true,
      turnstileToken: "any-token",
      source: ANY_SOURCE,
    });
  });

  it("passes a filled honeypot through, so the endpoint can drop the submission", () => {
    expect(
      buildCommonRequest(
        { extraDetails: "any text", marketingOptIn: false },
        "any-token",
        ANY_SOURCE,
      ),
    ).toMatchObject({ extraDetails: "any text" });
  });
});

describe("optionalField", () => {
  it("trims the value", () => {
    expect(optionalField("note", "  any note ")).toStrictEqual({ note: "any note" });
  });

  it("leaves the key out when the value is blank", () => {
    expect(optionalField("note", "   ")).toStrictEqual({});
  });
});

describe("submitForm", () => {
  const mockFetch = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();
  const body = { email: "any@example.com" };

  function answer(status: number, responseBody: unknown) {
    mockFetch.mockResolvedValue(new Response(JSON.stringify(responseBody), { status }));
  }

  beforeEach(() => {
    mockFetch.mockReset();
    vi.stubGlobal("fetch", mockFetch);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("posts the body as JSON to the form's path on this origin", async () => {
    answer(200, { status: "received" });

    await expect(submitForm("any-form", body)).resolves.toStrictEqual({ ok: true });

    const [url, init] = mockFetch.mock.calls[0];
    expect(url).toBe("/api/forms/any-form");
    expect(init).toMatchObject({ method: "POST", headers: { "Content-Type": "application/json" } });
    expect(JSON.parse(init!.body as string)).toStrictEqual(body);
  });

  it.each(["en", "es"] as const)(
    "names the email field when the endpoint refused the address (%s)",
    async (lang) => {
      answer(400, { message: "Invalid request body.", issues: [{ path: ["email"] }] });

      await expect(submitForm("any-form", body, lang)).resolves.toStrictEqual({
        ok: false,
        invalidField: "email",
      });
    },
  );

  describe("in English", () => {
    it.each([
      [400, "The spam check failed. Reload the page and try again."],
      [502, "We couldn't save your submission. Try again in a minute."],
      [503, "We couldn't check this form right now. Try again in a minute."],
    ])("shows the endpoint's message on a %i", async (status, message) => {
      answer(status, { message });

      await expect(submitForm("any-form", body, "en")).resolves.toStrictEqual({
        ok: false,
        error: message,
      });
    });

    it("shows a generic message when the endpoint refused the body itself", async () => {
      answer(400, { message: "Invalid request body.", issues: [{ path: ["source"] }] });

      await expect(submitForm("any-form", body, "en")).resolves.toStrictEqual({
        ok: false,
        error: "Something went wrong and your message wasn't sent. Please try again in a moment.",
      });
    });

    it("shows a generic message for a status the endpoint does not explain", async () => {
      answer(500, { message: "Internal Server Error" });

      await expect(submitForm("any-form", body, "en")).resolves.toStrictEqual({
        ok: false,
        error: "Something went wrong and your message wasn't sent. Please try again in a moment.",
      });
    });

    it("tells the visitor to check their connection when the request never arrives", async () => {
      mockFetch.mockRejectedValue(new TypeError("Failed to fetch"));

      await expect(submitForm("any-form", body, "en")).resolves.toStrictEqual({
        ok: false,
        error: "We couldn't reach our servers. Please check your connection and try again.",
      });
    });

    it("uses the caller's own generic and network wording when given", async () => {
      const copy = { generic: "any generic", network: "any network" };
      answer(500, {});
      await expect(submitForm("any-form", body, "en", copy)).resolves.toStrictEqual({
        ok: false,
        error: "any generic",
      });

      mockFetch.mockRejectedValue(new TypeError("Failed to fetch"));
      await expect(submitForm("any-form", body, "en", copy)).resolves.toStrictEqual({
        ok: false,
        error: "any network",
      });
    });
  });

  describe("in Spanish", () => {
    const GENERIC_ES =
      "Algo ha fallado y tu mensaje no se ha enviado. Vuelve a intentarlo en unos momentos.";

    it("shows Spanish copy for a failed spam check instead of the English message", async () => {
      answer(400, { message: "The spam check failed. Reload the page and try again." });

      await expect(submitForm("any-form", body, "es")).resolves.toStrictEqual({
        ok: false,
        error:
          "No hemos podido completar la comprobación antispam. Recarga la página y vuelve a intentarlo.",
      });
    });

    it.each([502, 503, 500])("shows the Spanish generic message on a %i", async (status) => {
      answer(status, { message: "any English message" });

      await expect(submitForm("any-form", body, "es")).resolves.toStrictEqual({
        ok: false,
        error: GENERIC_ES,
      });
    });

    it("shows the Spanish generic message when the endpoint refused the body itself", async () => {
      answer(400, { message: "Invalid request body.", issues: [] });

      await expect(submitForm("any-form", body, "es")).resolves.toStrictEqual({
        ok: false,
        error: GENERIC_ES,
      });
    });

    it("shows the Spanish network message when the request never arrives", async () => {
      mockFetch.mockRejectedValue(new TypeError("Failed to fetch"));

      await expect(submitForm("any-form", body, "es")).resolves.toStrictEqual({
        ok: false,
        error:
          "No hemos podido conectar con nuestros servidores. Comprueba tu conexión y vuelve a intentarlo.",
      });
    });
  });
});
