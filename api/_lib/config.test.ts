// @vitest-environment node
import { describe, expect, it } from "vitest";
import { DEFAULT_TEAM_EMAIL, TURNSTILE_TESTING_SECRET, readFormsConfig } from "./config.js";

describe("readFormsConfig", () => {
  it("reads every key from its variable in production", () => {
    expect(
      readFormsConfig({
        VERCEL_ENV: "production",
        TURNSTILE_SECRET_KEY: "any-turnstile-secret",
        ATTIO_API_KEY: "any-attio-key",
        SENDGRID_API_KEY: "any-sendgrid-key",
        SENDGRID_MARKETING_LIST_ID: "any-list",
        SENDGRID_WAITLIST_TEMPLATE_ID: "any-waitlist-template",
        SENDGRID_TRUST_REQUEST_TEMPLATE_ID: "any-trust-template",
        SENDGRID_PARTNER_APPLY_TEMPLATE_ID: "any-partner-template",
        SENDGRID_HOST_APPLY_TEMPLATE_ID: "any-host-template",
        FORMS_TEAM_EMAIL: "any-team@example.com",
      }),
    ).toStrictEqual({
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
    });
  });

  it("uses Cloudflare's testing secret on a preview without its own", () => {
    expect(readFormsConfig({ VERCEL_ENV: "preview" })).toMatchObject({
      isProduction: false,
      turnstileSecretKey: TURNSTILE_TESTING_SECRET,
    });
  });

  it("leaves out the Attio and SendGrid settings while the testing secret is in use", () => {
    expect(
      readFormsConfig({
        VERCEL_ENV: "preview",
        // Set for previews by mistake.
        ATTIO_API_KEY: "any-attio-key",
        SENDGRID_API_KEY: "any-sendgrid-key",
        SENDGRID_MARKETING_LIST_ID: "any-list",
        SENDGRID_WAITLIST_TEMPLATE_ID: "any-waitlist-template",
        SENDGRID_TRUST_REQUEST_TEMPLATE_ID: "any-trust-template",
        SENDGRID_PARTNER_APPLY_TEMPLATE_ID: "any-partner-template",
        SENDGRID_HOST_APPLY_TEMPLATE_ID: "any-host-template",
      }),
    ).toStrictEqual({
      isProduction: false,
      turnstileSecretKey: TURNSTILE_TESTING_SECRET,
      attioApiKey: undefined,
      sendGridApiKey: undefined,
      sendGridMarketingListId: undefined,
      sendGridTemplateIds: {
        encryptionBetaWaitlist: undefined,
        trustRequest: undefined,
        partnerApply: undefined,
        hostApply: undefined,
      },
      teamEmail: DEFAULT_TEAM_EMAIL,
    });
  });

  it("leaves production without a Turnstile secret when the variable is missing", () => {
    expect(readFormsConfig({ VERCEL_ENV: "production" })).toMatchObject({
      isProduction: true,
      turnstileSecretKey: undefined,
    });
  });

  it("emails the support inbox when no team address is set", () => {
    expect(readFormsConfig({ VERCEL_ENV: "production" })).toMatchObject({
      teamEmail: "support@filone.com",
    });
  });

  it("treats an empty variable as unset", () => {
    expect(readFormsConfig({ VERCEL_ENV: "production", ATTIO_API_KEY: "" })).toMatchObject({
      attioApiKey: undefined,
    });
  });
});
