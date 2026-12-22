// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FormsConfig } from "./config.js";

const attio = vi.hoisted(() => ({
  assertPerson: vi.fn<() => Promise<string>>(),
  createListEntry: vi.fn<() => Promise<void>>(),
  addPersonNote: vi.fn<() => Promise<void>>(),
}));
const verifyTurnstileToken = vi.hoisted(() => vi.fn());
const sendgrid = vi.hoisted(() => ({
  sendTemplateEmail: vi.fn(),
  sendTextEmail: vi.fn(),
  addMarketingContact: vi.fn(),
}));

vi.mock("./attio.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./attio.js")>()),
  ...attio,
}));
vi.mock("./turnstile.js", () => ({ verifyTurnstileToken }));
vi.mock("./sendgrid.js", () => sendgrid);

import { FORM_REPLY_TO, readFormName, submitLeadForm } from "./leadForms.js";

/** Production with every key and template set; each test overrides what it is about. */
function buildConfig(overrides: Partial<FormsConfig> = {}): FormsConfig {
  return {
    isProduction: true,
    turnstileSecretKey: "any-turnstile-secret",
    attioApiKey: "any-attio-key",
    sendGridApiKey: "any-sendgrid-key",
    sendGridMarketingListId: "any-list",
    sendGridTemplateIds: {
      encryptionBetaWaitlist: "any-waitlist-template",
      trustRequest: "any-trust-template",
      partnerApply: "any-partner-template",
      hostApply: "any-host-template",
    },
    teamEmail: "any-team@example.com",
    ...overrides,
  };
}

/** The fields every lead form sends; each test adds the form's own. */
const common = {
  email: "any@example.com",
  firstName: "Ada",
  lastName: "Lovelace",
  consent: true,
  marketingOptIn: false,
  turnstileToken: "any-token",
  source: { landingPage: "https://filone.com/any-page" },
};

/** The smallest body each form accepts, besides the common fields. */
const FORM_ANSWERS = {
  "contact-sales": { company: "any-company", dataToStore: "1-10 TB", language: "es" },
  "partner-apply": { company: "any-company", partnerType: "msp" },
  "host-apply": { company: "any-company" },
  "trust-request": { company: "any-company", documents: ["dpa", "baa"] },
  support: { categories: ["BILLING_ISSUE"], description: "any-description", language: "en" },
} as const;

type FormPath = keyof typeof FORM_ANSWERS;

async function submit(
  form: string,
  body: unknown,
  config = buildConfig(),
  now = new Date("2026-12-09T12:00:00.000Z"),
) {
  const response = await submitLeadForm(
    form,
    new Request(`https://filone.com/api/forms/${form}`, {
      method: "POST",
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
    config,
    now,
  );
  return { status: response.status, body: await response.json() };
}

function bodyFor(form: FormPath, overrides: Record<string, unknown> = {}) {
  return { ...common, ...FORM_ANSWERS[form], ...overrides };
}

const RECEIVED = { status: 200, body: { status: "received" } };

describe("submitLeadForm", () => {
  beforeEach(() => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
    verifyTurnstileToken.mockResolvedValue({ valid: true });
    attio.assertPerson.mockResolvedValue("any-record");
    sendgrid.sendTemplateEmail.mockResolvedValue({ ok: true });
    sendgrid.sendTextEmail.mockResolvedValue({ ok: true });
    sendgrid.addMarketingContact.mockResolvedValue({ ok: true });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  it.each(["any-form", "encryption-beta-waitlist", "constructor"])(
    "answers 404 for %j, which is not a lead form",
    async (form) => {
      await expect(submit(form, bodyFor("support"))).resolves.toStrictEqual({
        status: 404,
        body: { message: "Not found." },
      });
    },
  );

  it("refuses a body the form's schema does not accept, before checking Turnstile", async () => {
    // Invalid: Contact sales has no `about` field.
    await expect(
      submit("contact-sales", bodyFor("contact-sales", { about: "any-text" })),
    ).resolves.toMatchObject({ status: 400, body: { message: "Invalid request body." } });
    expect(verifyTurnstileToken).not.toHaveBeenCalled();
  });

  it.each(Object.keys(FORM_ANSWERS) as FormPath[])(
    "checks the %s token against that form's own action",
    async (form) => {
      await submit(form, bodyFor(form));

      expect(verifyTurnstileToken).toHaveBeenCalledWith(
        expect.objectContaining({ expectedAction: form }),
      );
    },
  );

  it.each([
    [
      "contact-sales",
      "contact_sales",
      { data_to_store: "1-10 TB", source: "Website", language: "Spanish" },
    ],
    [
      "partner-apply",
      "partner_apply",
      {
        partner_type: "Managed service provider (MSP)",
        company_size: undefined,
        company_website: undefined,
        about_business: undefined,
      },
    ],
    [
      "host-apply",
      "host_apply",
      {
        gpu_locations: undefined,
        gpu_fleet_size: undefined,
        start_timeline: undefined,
        about_platform: undefined,
      },
    ],
    [
      "trust-request",
      "trust_request",
      {
        documents_requested: [
          "Data processing agreement (DPA)",
          "Business Associate Agreement (BAA)",
        ],
        note: undefined,
      },
    ],
    [
      "support",
      "support",
      {
        categories: ["Billing issue"],
        description: "any-description",
        source: "Website",
        language: "English",
      },
    ],
  ] as const)("saves a %s submission as a new entry on %s", async (form, list, entryValues) => {
    await expect(submit(form, bodyFor(form))).resolves.toStrictEqual(RECEIVED);

    expect(attio.createListEntry).toHaveBeenCalledWith(
      "any-attio-key",
      list,
      "any-record",
      entryValues,
    );
  });

  it("writes the consent every time, and the name, job title and source only where Attio has none", async () => {
    await submit(
      "partner-apply",
      bodyFor("partner-apply", {
        marketingOptIn: true,
        jobTitle: "any-title",
        source: { landingPage: "https://filone.com/any-page", utmSource: "any-source" },
      }),
    );

    expect(attio.assertPerson).toHaveBeenCalledWith("any-attio-key", {
      email: "any@example.com",
      attributes: {
        consentAt: "2026-12-09T12:00:00.000Z",
        marketingOptInAt: "2026-12-09T12:00:00.000Z",
      },
      firstValues: {
        name: { firstName: "Ada", lastName: "Lovelace" },
        attributes: {
          jobTitle: "any-title",
          landingPage: "https://filone.com/any-page",
          referrer: undefined,
          utmSource: "any-source",
          utmMedium: undefined,
          utmCampaign: undefined,
          utmTerm: undefined,
          utmContent: undefined,
        },
      },
    });
  });

  it("writes the answers, the page and the consent into the note", async () => {
    await submit("trust-request", bodyFor("trust-request", { note: "any-note" }));

    expect(attio.addPersonNote).toHaveBeenCalledWith(
      "any-attio-key",
      "any-record",
      "Trust center document request",
      [
        "Company: any-company",
        "Documents requested: Data processing agreement (DPA), Business Associate Agreement (BAA)",
        "Note: any-note",
        "First page of the visit: https://filone.com/any-page",
        'Consent given 2026-12-09T12:00:00.000Z: "By clicking submit, you consent to allow Fil One to store and process the information submitted."',
      ].join("\n\n"),
    );
  });

  it("keeps a first name of two words whole", async () => {
    await submit(
      "contact-sales",
      bodyFor("contact-sales", { firstName: "María José", lastName: "García López" }),
    );

    expect(attio.assertPerson).toHaveBeenCalledWith(
      "any-attio-key",
      expect.objectContaining({
        firstValues: expect.objectContaining({
          name: { firstName: "María José", lastName: "García López" },
        }),
      }),
    );
  });

  it.each([
    ["contact-sales", "es", "Al hacer clic en enviar, consientes", "Acepto recibir otras"],
    ["support", "es", "Al hacer clic en enviar, consientes", "Acepto recibir otras"],
    ["contact-sales", "en", "By clicking submit, you consent", "I agree to receive other"],
    ["support", "en", "By clicking submit, you consent", "I agree to receive other"],
  ] as const)(
    "records the consent and opt-in text the visitor saw on %s in %s",
    async (form, language, consent, optIn) => {
      await submit(form, bodyFor(form, { language, marketingOptIn: true }));

      expect(attio.addPersonNote).toHaveBeenCalledWith(
        "any-attio-key",
        "any-record",
        expect.any(String),
        expect.stringMatching(new RegExp(`Consent given .*"${consent}[^]*Opted in .*"${optIn}`)),
      );
    },
  );

  it("sends the follow-up without a name when the one typed could be a link", async () => {
    await submit("trust-request", bodyFor("trust-request", { firstName: "evil.example/x" }));

    expect(sendgrid.sendTemplateEmail).toHaveBeenCalledWith(
      expect.objectContaining({ data: { firstName: "" } }),
    );
  });

  it("leaves the visit's first page out of the note when it is unknown", async () => {
    await submit("trust-request", bodyFor("trust-request", { source: {} }));

    expect(attio.addPersonNote).toHaveBeenCalledWith(
      "any-attio-key",
      "any-record",
      expect.any(String),
      expect.not.stringContaining("First page of the visit"),
    );
  });

  it("still answers received and sends the follow-up when only the note fails, since the entry is saved", async () => {
    attio.addPersonNote.mockRejectedValue(new Error("any Attio failure"));

    await expect(submit("trust-request", bodyFor("trust-request"))).resolves.toStrictEqual(
      RECEIVED,
    );
    expect(sendgrid.sendTemplateEmail).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["the person", () => attio.assertPerson.mockRejectedValue(new Error("any Attio failure"))],
    ["the list entry", () => attio.createListEntry.mockRejectedValue(new Error("any Attio failure"))],
  ])("answers 502 and sends nothing when Attio refuses %s", async (_case, arrange) => {
    arrange();

    await expect(submit("trust-request", bodyFor("trust-request"))).resolves.toStrictEqual({
      status: 502,
      body: { message: "We couldn't send your form. Try again in a minute." },
    });
    expect(sendgrid.sendTemplateEmail).not.toHaveBeenCalled();
    expect(sendgrid.sendTextEmail).not.toHaveBeenCalled();
  });

  it.each([
    ["trust-request", "any-trust-template", "Fil One"],
    ["partner-apply", "any-partner-template", "Fil One Partner Program"],
    ["host-apply", "any-host-template", "Fil One team"],
  ] as const)(
    "sends the %s follow-up from its template, with replies going to support",
    async (form, templateId, fromName) => {
      await submit(form, bodyFor(form));

      expect(sendgrid.sendTemplateEmail).toHaveBeenCalledWith({
        apiKey: "any-sendgrid-key",
        templateId,
        to: "any@example.com",
        data: { firstName: "Ada" },
        fromName,
        replyTo: FORM_REPLY_TO,
      });
    },
  );

  it.each(["contact-sales", "support"] as const)("sends no follow-up for %s", async (form) => {
    await submit(form, bodyFor(form));

    expect(sendgrid.sendTemplateEmail).not.toHaveBeenCalled();
  });

  it("sends no follow-up when the form's template is not set", async () => {
    await submit(
      "trust-request",
      bodyFor("trust-request"),
      buildConfig({
        sendGridTemplateIds: {
          encryptionBetaWaitlist: "any-waitlist-template",
          trustRequest: undefined,
          partnerApply: "any-partner-template",
          hostApply: "any-host-template",
        },
      }),
    );

    expect(sendgrid.sendTemplateEmail).not.toHaveBeenCalled();
  });

  it.each([
    ["contact-sales", "Contact sales (website) from Ada Lovelace"],
    ["partner-apply", "Partner Program application from Ada Lovelace"],
    ["host-apply", "Neocloud (Host apply) form from Ada Lovelace"],
    ["trust-request", "Trust center document request from Ada Lovelace"],
    ["support", "Support request (website) from Ada Lovelace"],
  ] as const)(
    "emails the team about a %s submission, with replies going to the visitor",
    async (form, subject) => {
      await submit(form, bodyFor(form));

      expect(sendgrid.sendTextEmail).toHaveBeenCalledWith(
        expect.objectContaining({
          apiKey: "any-sendgrid-key",
          to: "any-team@example.com",
          subject,
          replyTo: "any@example.com",
        }),
      );
    },
  );

  it("gives the team the visitor's address, language and answers", async () => {
    await submit("support", bodyFor("support", { language: "es", description: "No carga" }));

    expect(sendgrid.sendTextEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        text: [
          "Reply to this email to answer Ada Lovelace (any@example.com). The submission is saved in Attio.",
          "Language: Spanish",
          "Categories: Billing issue",
          "Description: No carga",
        ].join("\n\n"),
      }),
    );
  });

  it("keeps a name with a line break on one line of the team's email", async () => {
    await submit("support", bodyFor("support", { firstName: "Ada\r\nany-line" }));

    expect(sendgrid.sendTextEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        subject: "Support request (website) from Ada any-line Lovelace",
        text: expect.stringMatching(/^Reply to this email to answer Ada any-line Lovelace \(/),
      }),
    );
  });

  it("still answers received when the team's email is refused, since the entry is saved", async () => {
    sendgrid.sendTextEmail.mockResolvedValue({ ok: false, reason: "rejected", status: 403 });

    await expect(submit("support", bodyFor("support"))).resolves.toStrictEqual(RECEIVED);
  });

  it("emails no one on the team without a SendGrid key", async () => {
    await expect(
      submit("support", bodyFor("support"), buildConfig({ sendGridApiKey: undefined })),
    ).resolves.toStrictEqual(RECEIVED);

    expect(sendgrid.sendTextEmail).not.toHaveBeenCalled();
  });

  it("adds a visitor who opted in to the marketing list", async () => {
    await submit("support", bodyFor("support", { marketingOptIn: true }));

    expect(sendgrid.addMarketingContact).toHaveBeenCalledWith({
      apiKey: "any-sendgrid-key",
      listId: "any-list",
      email: "any@example.com",
    });
  });

  it("keeps a visitor who did not opt in off the marketing list", async () => {
    await submit("support", bodyFor("support"));

    expect(sendgrid.addMarketingContact).not.toHaveBeenCalled();
  });

  it("answers a filled honeypot as received and writes nothing", async () => {
    await expect(
      submit("trust-request", bodyFor("trust-request", { extraDetails: "any text" })),
    ).resolves.toStrictEqual(RECEIVED);

    expect(verifyTurnstileToken).not.toHaveBeenCalled();
    expect(attio.assertPerson).not.toHaveBeenCalled();
    expect(sendgrid.sendTemplateEmail).not.toHaveBeenCalled();
    expect(sendgrid.sendTextEmail).not.toHaveBeenCalled();
  });

  it("answers 503 and sends no follow-up when production has no Attio key", async () => {
    await expect(
      submit("trust-request", bodyFor("trust-request"), buildConfig({ attioApiKey: undefined })),
    ).resolves.toStrictEqual({
      status: 503,
      body: { message: "We couldn't send your form. Try again in a minute." },
    });
    expect(sendgrid.sendTemplateEmail).not.toHaveBeenCalled();
  });

  it("writes nothing to Attio on a preview without a key, and still answers received", async () => {
    await expect(
      submit(
        "trust-request",
        bodyFor("trust-request"),
        buildConfig({ isProduction: false, attioApiKey: undefined }),
      ),
    ).resolves.toStrictEqual(RECEIVED);

    expect(attio.assertPerson).not.toHaveBeenCalled();
  });
});

describe("readFormName", () => {
  it.each([
    ["the query Vercel's route adds", "https://filone.com/api/forms/[form]?form=support"],
    ["the path, when there is no query", "https://filone.com/api/forms/support"],
  ])("reads the form from %s", (_case, url) => {
    expect(readFormName(url)).toBe("support");
  });
});
