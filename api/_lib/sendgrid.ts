/**
 * The SendGrid calls the forms make: a confirmation email from a dynamic
 * template, a plain-text email to the team, and adding an opted-in person to
 * the Marketing list. A template's copy lives in SendGrid, so sending one takes
 * only who it is for.
 *
 * No call throws: the caller has already saved the submission in Attio, and a
 * failure here is logged for someone to follow up by hand.
 */

const SENDGRID_API_URL = "https://api.sendgrid.com";

/** The address the console's mailer sends from, already authenticated in SendGrid. */
export const SENDER = { email: "no-reply@filone.ai", name: "Fil One" };

/** A hung request must not hold the form open. */
const REQUEST_TIMEOUT_MS = 5_000;

export type SendGridResult =
  | { ok: true }
  /** SendGrid answered and refused. */
  | { ok: false; reason: "rejected"; status: number }
  /** The request never got an answer: a network error, or the timeout. */
  | { ok: false; reason: "request_failed" };

/**
 * Send the dynamic template `templateId` to one person, filling it with
 * `data`. `fromName` replaces the sender's display name, and `replyTo` is where
 * replies go for an email a person may answer; without it a reply goes to the
 * no-reply sender.
 */
export async function sendTemplateEmail(params: {
  apiKey: string;
  templateId: string;
  to: string;
  data: Record<string, string>;
  fromName?: string;
  replyTo?: string;
}): Promise<SendGridResult> {
  return send(params.apiKey, "send email", "POST", "/v3/mail/send", {
    from: { ...SENDER, ...(params.fromName ? { name: params.fromName } : {}) },
    ...(params.replyTo ? { reply_to: { email: params.replyTo } } : {}),
    template_id: params.templateId,
    personalizations: [{ to: [{ email: params.to }], dynamic_template_data: params.data }],
  });
}

/**
 * Send an email written here rather than in a SendGrid template. Plain text
 * only: what visitors typed goes in as it is, with no markup to escape.
 */
export async function sendTextEmail(params: {
  apiKey: string;
  to: string;
  subject: string;
  text: string;
  fromName: string;
  replyTo: string;
}): Promise<SendGridResult> {
  return send(params.apiKey, "send team email", "POST", "/v3/mail/send", {
    from: { ...SENDER, name: params.fromName },
    reply_to: { email: params.replyTo },
    personalizations: [{ to: [{ email: params.to }] }],
    subject: params.subject,
    content: [{ type: "text/plain", value: params.text }],
  });
}

/**
 * Add a person to the Marketing list. Being on it is the only way a form signup
 * gets marketing email, so the caller adds only people who ticked the opt-in.
 * SendGrid puts an unsubscribe link in every marketing send and keeps an
 * address that unsubscribed suppressed, even when it is added again.
 *
 * Only the address is sent. SendGrid would write a name over the one it has, and
 * a form anyone can fill in must not rename an existing contact.
 */
export async function addMarketingContact(params: {
  apiKey: string;
  listId: string;
  email: string;
}): Promise<SendGridResult> {
  return send(params.apiKey, "add marketing contact", "PUT", "/v3/marketing/contacts", {
    list_ids: [params.listId],
    contacts: [{ email: params.email }],
  });
}

async function send(
  apiKey: string,
  operation: string,
  method: string,
  path: string,
  body: unknown,
): Promise<SendGridResult> {
  try {
    const response = await fetch(`${SENDGRID_API_URL}${path}`, {
      method,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!response.ok) {
      // SendGrid's reason, such as a key without the right scope. Never the
      // Authorization header, and not the address.
      console.error(`[sendgrid] ${operation} refused`, {
        status: response.status,
        body: await response.text(),
      });
      return { ok: false, reason: "rejected", status: response.status };
    }
    return { ok: true };
  } catch (err) {
    console.error(`[sendgrid] ${operation} failed`, { error: err });
    return { ok: false, reason: "request_failed" };
  }
}
