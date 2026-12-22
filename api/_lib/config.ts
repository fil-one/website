/**
 * The settings the form functions read from Vercel's environment variables.
 * Every key is set for the Production environment only, so a preview deploy
 * writes no test people to Attio and sends no email. readFormsConfig holds to
 * that even when a key is set for previews by mistake: while the Turnstile
 * testing secret is in use, it leaves the Attio and SendGrid settings out.
 */

/**
 * Cloudflare's published testing secret: it passes every token and reports no
 * action. Previews and local runs use it so the page's testing widget works
 * without a site key for their hostname. verifyTurnstileToken refuses its
 * answers in production.
 * See https://developers.cloudflare.com/turnstile/troubleshooting/testing/
 */
export const TURNSTILE_TESTING_SECRET = "1x0000000000000000000000000000000AA";

/** The emails the forms send, each from its own SendGrid dynamic template. */
export type SendGridTemplate = "encryptionBetaWaitlist" | "trustRequest" | "partnerApply" | "hostApply";

/** Where the team hears about a submission unless FORMS_TEAM_EMAIL says otherwise. */
export const DEFAULT_TEAM_EMAIL = "support@filone.com";

export interface FormsConfig {
  isProduction: boolean;
  /** Undefined only in production with the variable missing, which refuses every form. */
  turnstileSecretKey: string | undefined;
  /** Without it a preview writes nothing to Attio, and production refuses every form. */
  attioApiKey: string | undefined;
  /** Without it no email is sent and nobody is added to the marketing list. */
  sendGridApiKey: string | undefined;
  /** The SendGrid Marketing list opted-in people join. Without it nobody is added. */
  sendGridMarketingListId: string | undefined;
  /** Each email's template ID. An email whose template is not set is not sent. */
  sendGridTemplateIds: Record<SendGridTemplate, string | undefined>;
  /** The inbox told about each lead form submission. */
  teamEmail: string;
}

export function readFormsConfig(env: NodeJS.ProcessEnv = process.env): FormsConfig {
  const isProduction = env.VERCEL_ENV === "production";
  const teamEmail = present(env.FORMS_TEAM_EMAIL) ?? DEFAULT_TEAM_EMAIL;
  const turnstileSecretKey =
    present(env.TURNSTILE_SECRET_KEY) ?? (isProduction ? undefined : TURNSTILE_TESTING_SECRET);
  // The testing secret passes every token, and preview URLs are public: with
  // these settings anyone could write to Attio and send email unchecked.
  if (turnstileSecretKey === TURNSTILE_TESTING_SECRET) {
    return {
      isProduction,
      turnstileSecretKey,
      attioApiKey: undefined,
      sendGridApiKey: undefined,
      sendGridMarketingListId: undefined,
      sendGridTemplateIds: {
        encryptionBetaWaitlist: undefined,
        trustRequest: undefined,
        partnerApply: undefined,
        hostApply: undefined,
      },
      teamEmail,
    };
  }
  return {
    isProduction,
    turnstileSecretKey,
    attioApiKey: present(env.ATTIO_API_KEY),
    sendGridApiKey: present(env.SENDGRID_API_KEY),
    sendGridMarketingListId: present(env.SENDGRID_MARKETING_LIST_ID),
    sendGridTemplateIds: {
      encryptionBetaWaitlist: present(env.SENDGRID_WAITLIST_TEMPLATE_ID),
      trustRequest: present(env.SENDGRID_TRUST_REQUEST_TEMPLATE_ID),
      partnerApply: present(env.SENDGRID_PARTNER_APPLY_TEMPLATE_ID),
      hostApply: present(env.SENDGRID_HOST_APPLY_TEMPLATE_ID),
    },
    teamEmail,
  };
}

/** An empty variable counts as unset, so clearing one in Vercel turns its feature off. */
function present(value: string | undefined): string | undefined {
  return value ? value : undefined;
}
