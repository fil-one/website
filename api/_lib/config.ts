/**
 * The settings the form functions read from Vercel's environment variables.
 * Every key is set in the Vercel project for the Production environment only,
 * so a preview deploy writes no test people to Attio and sends no email.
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
}

export function readFormsConfig(env: NodeJS.ProcessEnv = process.env): FormsConfig {
  const isProduction = env.VERCEL_ENV === "production";
  return {
    isProduction,
    turnstileSecretKey:
      present(env.TURNSTILE_SECRET_KEY) ?? (isProduction ? undefined : TURNSTILE_TESTING_SECRET),
    attioApiKey: present(env.ATTIO_API_KEY),
    sendGridApiKey: present(env.SENDGRID_API_KEY),
    sendGridMarketingListId: present(env.SENDGRID_MARKETING_LIST_ID),
    sendGridTemplateIds: {
      encryptionBetaWaitlist: present(env.SENDGRID_WAITLIST_TEMPLATE_ID),
      trustRequest: present(env.SENDGRID_TRUST_REQUEST_TEMPLATE_ID),
      partnerApply: present(env.SENDGRID_PARTNER_APPLY_TEMPLATE_ID),
      hostApply: present(env.SENDGRID_HOST_APPLY_TEMPLATE_ID),
    },
  };
}

/** An empty variable counts as unset, so clearing one in Vercel turns its feature off. */
function present(value: string | undefined): string | undefined {
  return value ? value : undefined;
}
