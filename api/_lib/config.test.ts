// @vitest-environment node
import { describe, expect, it } from "vitest";
import { TURNSTILE_TESTING_SECRET, readFormsConfig } from "./config.js";

describe("readFormsConfig", () => {
  it("reads every key from its variable in production", () => {
    expect(
      readFormsConfig({
        VERCEL_ENV: "production",
        TURNSTILE_SECRET_KEY: "any-turnstile-secret",
        ATTIO_API_KEY: "any-attio-key",
        SENDGRID_API_KEY: "any-sendgrid-key",
        SENDGRID_MARKETING_LIST_ID: "any-list",
        SENDGRID_WAITLIST_TEMPLATE_ID: "any-template",
      }),
    ).toStrictEqual({
      isProduction: true,
      turnstileSecretKey: "any-turnstile-secret",
      attioApiKey: "any-attio-key",
      sendGridApiKey: "any-sendgrid-key",
      sendGridMarketingListId: "any-list",
      sendGridWaitlistTemplateId: "any-template",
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
        SENDGRID_WAITLIST_TEMPLATE_ID: "any-template",
      }),
    ).toStrictEqual({
      isProduction: false,
      turnstileSecretKey: TURNSTILE_TESTING_SECRET,
      attioApiKey: undefined,
      sendGridApiKey: undefined,
      sendGridMarketingListId: undefined,
      sendGridWaitlistTemplateId: undefined,
    });
  });

  it("leaves production without a Turnstile secret when the variable is missing", () => {
    expect(readFormsConfig({ VERCEL_ENV: "production" })).toMatchObject({
      isProduction: true,
      turnstileSecretKey: undefined,
    });
  });

  it("treats an empty variable as unset", () => {
    expect(readFormsConfig({ VERCEL_ENV: "production", ATTIO_API_KEY: "" })).toMatchObject({
      attioApiKey: undefined,
    });
  });
});
