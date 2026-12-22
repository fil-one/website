// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { WaitlistRequest } from "../../src/lib/encryptionBetaWaitlist.js";
import type { FormsConfig } from "./config.js";

const attio = vi.hoisted(() => ({
  assertPerson: vi.fn<() => Promise<string>>(),
  hasListEntry: vi.fn<() => Promise<boolean>>(),
  addListEntry: vi.fn<() => Promise<void>>(),
  addPersonNote: vi.fn<() => Promise<void>>(),
}));
const verifyTurnstileToken = vi.hoisted(() => vi.fn());
const sendgrid = vi.hoisted(() => ({ sendTemplateEmail: vi.fn(), addMarketingContact: vi.fn() }));

vi.mock("./attio.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./attio.js")>()),
  ...attio,
}));
vi.mock("./turnstile.js", () => ({ verifyTurnstileToken }));
vi.mock("./sendgrid.js", () => sendgrid);

import {
  WAITLIST_ATTIO_LIST,
  getGreetingName,
  joinEncryptionBetaWaitlist,
} from "./encryptionBetaWaitlist.js";

/** Production with every key set; each test overrides what it is about. */
function buildConfig(overrides: Partial<FormsConfig> = {}): FormsConfig {
  return {
    isProduction: true,
    turnstileSecretKey: "any-turnstile-secret",
    attioApiKey: "any-attio-key",
    sendGridApiKey: "any-sendgrid-key",
    sendGridMarketingListId: "any-list",
    sendGridTemplateIds: {
      encryptionBetaWaitlist: "any-template",
      trustRequest: undefined,
      partnerApply: undefined,
      hostApply: undefined,
    },
    ...overrides,
  };
}

/** A submission the page would send; each test overrides what it is about. */
function buildSubmission(overrides: Partial<WaitlistRequest> = {}): WaitlistRequest {
  return {
    email: "any@example.com",
    name: "any-name",
    consent: true,
    marketingOptIn: false,
    turnstileToken: "any-token",
    source: { landingPage: "https://filone.com/any-page" },
    ...overrides,
  };
}

async function submit(body: unknown, config = buildConfig(), now?: Date) {
  const response = await joinEncryptionBetaWaitlist(
    new Request("https://filone.com/api/forms/encryption-beta-waitlist", {
      method: "POST",
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
    config,
    now,
  );
  return { status: response.status, body: await response.json() };
}

const JOINED = { status: 200, body: { status: "joined" } };

describe("joinEncryptionBetaWaitlist", () => {
  beforeEach(() => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
    verifyTurnstileToken.mockResolvedValue({ valid: true });
    attio.assertPerson.mockResolvedValue("any-record");
    attio.hasListEntry.mockResolvedValue(false);
    sendgrid.sendTemplateEmail.mockResolvedValue({ ok: true });
    sendgrid.addMarketingContact.mockResolvedValue({ ok: true });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  it("refuses a body that is not JSON", async () => {
    await expect(submit("{not json")).resolves.toStrictEqual({
      status: 400,
      body: { message: "Invalid JSON body." },
    });
  });

  it("refuses a signup without consent, before checking Turnstile", async () => {
    // Invalid: consent must be the literal `true`.
    await expect(submit({ ...buildSubmission(), consent: false })).resolves.toMatchObject({
      status: 400,
      body: { message: "Invalid request body.", issues: [{ path: ["consent"] }] },
    });
    expect(verifyTurnstileToken).not.toHaveBeenCalled();
  });

  it("answers a filled honeypot as a signup and writes nothing", async () => {
    await expect(submit(buildSubmission({ extraDetails: "any text" }))).resolves.toStrictEqual(
      JOINED,
    );

    expect(verifyTurnstileToken).not.toHaveBeenCalled();
    expect(attio.assertPerson).not.toHaveBeenCalled();
    expect(sendgrid.sendTemplateEmail).not.toHaveBeenCalled();
  });

  it("checks the token against the waitlist form's action with the configured secret", async () => {
    await submit(buildSubmission({ turnstileToken: "a-token" }), buildConfig({ isProduction: false }));

    expect(verifyTurnstileToken).toHaveBeenCalledWith({
      token: "a-token",
      expectedAction: "encryption-beta-waitlist",
      secretKey: "any-turnstile-secret",
      isProduction: false,
    });
  });

  it("answers 503 and writes nothing when production has no Turnstile secret", async () => {
    await expect(
      submit(buildSubmission(), buildConfig({ turnstileSecretKey: undefined })),
    ).resolves.toMatchObject({ status: 503 });
    expect(verifyTurnstileToken).not.toHaveBeenCalled();
    expect(attio.assertPerson).not.toHaveBeenCalled();
  });

  it("refuses a token Turnstile rejects and writes nothing", async () => {
    verifyTurnstileToken.mockResolvedValue({ valid: false, reason: "rejected", errorCodes: [] });

    await expect(submit(buildSubmission())).resolves.toStrictEqual({
      status: 400,
      body: { message: "The spam check failed. Reload the page and try again." },
    });
    expect(attio.assertPerson).not.toHaveBeenCalled();
  });

  it("answers 503 and writes nothing when Turnstile is unavailable", async () => {
    verifyTurnstileToken.mockResolvedValue({ valid: false, reason: "unavailable" });

    await expect(submit(buildSubmission())).resolves.toMatchObject({ status: 503 });
    expect(attio.assertPerson).not.toHaveBeenCalled();
  });

  it("saves a first signup to Attio and emails a confirmation", async () => {
    await expect(
      submit(buildSubmission({ email: "ada@example.com", name: "Ada Lovelace" })),
    ).resolves.toStrictEqual(JOINED);

    expect(attio.assertPerson).toHaveBeenCalledWith(
      "any-attio-key",
      expect.objectContaining({
        email: "ada@example.com",
        firstValues: expect.objectContaining({ name: "Ada Lovelace" }),
      }),
    );
    expect(attio.addListEntry).toHaveBeenCalledWith("any-attio-key", WAITLIST_ATTIO_LIST, "any-record");
    expect(attio.addPersonNote).toHaveBeenCalledWith(
      "any-attio-key",
      "any-record",
      "Joined the client-side encryption beta waitlist",
      expect.any(String),
    );
    expect(sendgrid.sendTemplateEmail).toHaveBeenCalledWith({
      apiKey: "any-sendgrid-key",
      templateId: "any-template",
      to: "ada@example.com",
      data: { name: "Ada" },
    });
  });

  it("records the consent time on the person, and where the visitor came from only where Attio has none", async () => {
    await submit(
      buildSubmission({
        source: {
          landingPage: "https://filone.com/any-page",
          referrer: "https://any-referrer.example/",
          utmCampaign: "any-campaign",
        },
      }),
      buildConfig(),
      new Date("2026-12-09T12:00:00.000Z"),
    );

    expect(attio.assertPerson).toHaveBeenCalledWith(
      "any-attio-key",
      expect.objectContaining({
        attributes: expect.objectContaining({ consentAt: "2026-12-09T12:00:00.000Z" }),
        firstValues: expect.objectContaining({
          attributes: expect.objectContaining({
            landingPage: "https://filone.com/any-page",
            referrer: "https://any-referrer.example/",
            utmCampaign: "any-campaign",
          }),
        }),
      }),
    );
  });

  it("records the opt-in time and text when the visitor ticks the communications box", async () => {
    await submit(
      buildSubmission({ marketingOptIn: true }),
      buildConfig(),
      new Date("2026-12-09T12:00:00.000Z"),
    );

    expect(attio.assertPerson).toHaveBeenCalledWith(
      "any-attio-key",
      expect.objectContaining({
        attributes: expect.objectContaining({ marketingOptInAt: "2026-12-09T12:00:00.000Z" }),
      }),
    );
    expect(attio.addPersonNote).toHaveBeenCalledWith(
      "any-attio-key",
      "any-record",
      expect.any(String),
      expect.stringContaining(
        'Opted in 2026-12-09T12:00:00.000Z: "I agree to receive other communications from Fil One."',
      ),
    );
  });

  it("leaves an earlier opt-in alone when the visitor leaves the communications box unticked", async () => {
    await submit(buildSubmission({ marketingOptIn: false }));

    expect(attio.assertPerson).toHaveBeenCalledWith(
      "any-attio-key",
      expect.objectContaining({
        attributes: expect.objectContaining({ marketingOptInAt: undefined }),
      }),
    );
    expect(attio.addPersonNote).toHaveBeenCalledWith(
      "any-attio-key",
      "any-record",
      expect.any(String),
      expect.not.stringContaining("Opted in"),
    );
  });

  it("adds a visitor who ticks the communications box to the marketing list", async () => {
    await submit(buildSubmission({ email: "ada@example.com", name: "Ada Lovelace", marketingOptIn: true }));

    expect(sendgrid.addMarketingContact).toHaveBeenCalledWith({
      apiKey: "any-sendgrid-key",
      listId: "any-list",
      email: "ada@example.com",
    });
  });

  it("keeps a visitor who leaves the communications box unticked off the marketing list", async () => {
    await submit(buildSubmission({ marketingOptIn: false }));

    expect(sendgrid.addMarketingContact).not.toHaveBeenCalled();
  });

  it("adds a repeat signup that now ticks the communications box to the marketing list", async () => {
    attio.hasListEntry.mockResolvedValue(true);

    await submit(buildSubmission({ marketingOptIn: true }));

    expect(sendgrid.addMarketingContact).toHaveBeenCalledTimes(1);
  });

  it("keeps a filled honeypot off the marketing list", async () => {
    await submit(buildSubmission({ extraDetails: "any text", marketingOptIn: true }));

    expect(sendgrid.addMarketingContact).not.toHaveBeenCalled();
  });

  it("answers a repeat signup the same way, without a second entry or email", async () => {
    attio.hasListEntry.mockResolvedValue(true);

    await expect(submit(buildSubmission())).resolves.toStrictEqual(JOINED);

    expect(attio.addListEntry).not.toHaveBeenCalled();
    expect(attio.addPersonNote).not.toHaveBeenCalled();
    expect(sendgrid.sendTemplateEmail).not.toHaveBeenCalled();
  });

  it("notes the opt-in text on a repeat signup that ticks the communications box", async () => {
    attio.hasListEntry.mockResolvedValue(true);

    await submit(
      buildSubmission({ marketingOptIn: true }),
      buildConfig(),
      new Date("2026-12-09T12:00:00.000Z"),
    );

    expect(attio.addPersonNote).toHaveBeenCalledWith(
      "any-attio-key",
      "any-record",
      "Opted in to communications on the client-side encryption beta waitlist",
      expect.stringContaining(
        'Opted in 2026-12-09T12:00:00.000Z: "I agree to receive other communications from Fil One."',
      ),
    );
    expect(attio.addListEntry).not.toHaveBeenCalled();
    expect(sendgrid.sendTemplateEmail).not.toHaveBeenCalled();
  });

  it("saves a signup whose landing page is unknown, and leaves it out of the note", async () => {
    await expect(submit(buildSubmission({ source: {} }))).resolves.toStrictEqual(JOINED);

    expect(attio.addPersonNote).toHaveBeenCalledWith(
      "any-attio-key",
      "any-record",
      expect.any(String),
      expect.not.stringContaining("Signed up from"),
    );
  });

  it("answers 502 and sends no email when Attio fails", async () => {
    attio.assertPerson.mockRejectedValue(new Error("any Attio failure"));

    await expect(submit(buildSubmission())).resolves.toStrictEqual({
      status: 502,
      body: { message: "We couldn't save your signup. Try again in a minute." },
    });
    expect(sendgrid.sendTemplateEmail).not.toHaveBeenCalled();
  });

  it("still answers joined and emails when only the note fails, since the entry is saved", async () => {
    attio.addPersonNote.mockRejectedValue(new Error("any Attio failure"));

    await expect(submit(buildSubmission())).resolves.toStrictEqual(JOINED);
    expect(sendgrid.sendTemplateEmail).toHaveBeenCalledTimes(1);
  });

  it("still answers joined when the confirmation email fails, since the signup is saved", async () => {
    sendgrid.sendTemplateEmail.mockResolvedValue({ ok: false, reason: "request_failed" });

    await expect(submit(buildSubmission())).resolves.toStrictEqual(JOINED);
  });

  it("answers 503 and sends no email when production has no Attio key", async () => {
    await expect(
      submit(buildSubmission(), buildConfig({ attioApiKey: undefined })),
    ).resolves.toMatchObject({ status: 503 });
    expect(sendgrid.sendTemplateEmail).not.toHaveBeenCalled();
  });

  it("writes nothing to Attio on a preview without a key, and still answers joined", async () => {
    await expect(
      submit(buildSubmission(), buildConfig({ isProduction: false, attioApiKey: undefined })),
    ).resolves.toStrictEqual(JOINED);

    expect(attio.assertPerson).not.toHaveBeenCalled();
  });

  it.each([
    ["no SendGrid key", { sendGridApiKey: undefined }],
    [
      "no template",
      {
        sendGridTemplateIds: {
          encryptionBetaWaitlist: undefined,
          trustRequest: undefined,
          partnerApply: undefined,
          hostApply: undefined,
        },
      },
    ],
  ])("sends no email with %s", async (_case, overrides) => {
    await submit(buildSubmission(), buildConfig(overrides));

    expect(sendgrid.sendTemplateEmail).not.toHaveBeenCalled();
  });

  it("adds nobody to the marketing list without a list id", async () => {
    await submit(
      buildSubmission({ marketingOptIn: true }),
      buildConfig({ sendGridMarketingListId: undefined }),
    );

    expect(sendgrid.addMarketingContact).not.toHaveBeenCalled();
  });
});

describe("getGreetingName", () => {
  it.each([
    ["Ada Lovelace", "Ada"],
    ["José", "José"],
    ["Ada K. Lovelace", "Ada"],
  ])("greets %j by first name", (name, expected) => {
    expect(getGreetingName(name)).toBe(expected);
  });

  it.each([
    ["a slash", "evil/x now"],
    ["a colon", "https:evil now"],
    ["a dot", "evil.example now"],
    ["an at sign", "any@evil now"],
    ["a line break", "Ada\nLovelace"],
    ["more than 40 characters", "a".repeat(41)],
  ])("greets nobody by name when the name has %s", (_case, name) => {
    expect(getGreetingName(name)).toBe("");
  });
});
