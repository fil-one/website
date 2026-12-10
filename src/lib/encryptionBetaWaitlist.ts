import type { VisitSource } from "@/lib/visitSource";

/**
 * The client-side encryption beta waitlist form's side of the forms endpoint
 * (POST /api/forms/encryption-beta-waitlist in the fil-one repo). filone.com
 * proxies /api/forms/* to the console's API (vercel.json), so the browser
 * posts to its own origin.
 */

export const WAITLIST_ENDPOINT = "/api/forms/encryption-beta-waitlist";

/**
 * The Turnstile action the endpoint checks, so a token solved on another form
 * is refused there. Must match WAITLIST_TURNSTILE_ACTION in the fil-one repo.
 */
export const WAITLIST_TURNSTILE_ACTION = "encryption-beta-waitlist";

/**
 * The privacy text the site's other forms show (ContactSales, HostApplyPage).
 * The endpoint stores its own copies of the consent and opt-in sentences with
 * each signup (FORM_CONSENT_TEXT and MARKETING_OPT_IN_TEXT in the fil-one
 * repo), so they change together.
 */
export const WAITLIST_CONSENT_TEXT =
  "By clicking submit, you consent to allow Fil One to store and process the information submitted.";
export const WAITLIST_MARKETING_OPT_IN_TEXT =
  "I agree to receive other communications from Fil One.";

export interface WaitlistFields {
  name: string;
  email: string;
  company: string;
  /** The honeypot: hidden from people, so only a bot fills it. */
  website: string;
  /** The optional "other communications" checkbox. */
  marketingOptIn: boolean;
}

/** The body the endpoint accepts. It refuses any key not listed here. */
export interface WaitlistRequest {
  email: string;
  name: string;
  company?: string;
  consent: true;
  marketingOptIn: boolean;
  turnstileToken: string;
  website?: string;
  source: VisitSource;
}

/** Build the request body, leaving out the optional fields left empty. */
export function buildWaitlistRequest(
  fields: WaitlistFields,
  turnstileToken: string,
  source: VisitSource,
): WaitlistRequest {
  const company = fields.company.trim();
  return {
    email: fields.email.trim(),
    name: fields.name.trim(),
    ...(company ? { company } : {}),
    // Submitting the form is the consent to store it (WAITLIST_CONSENT_TEXT).
    consent: true,
    marketingOptIn: fields.marketingOptIn,
    turnstileToken,
    ...(fields.website ? { website: fields.website } : {}),
    source,
  };
}

export type WaitlistResult = { ok: true } | { ok: false; error: string };

const GENERIC_ERROR = "Something went wrong. Try again in a minute.";
const NETWORK_ERROR = "We couldn't reach Fil One. Check your connection and try again.";

/**
 * Post a signup. Never throws: every failure comes back as a message to show
 * under the form.
 */
export async function submitWaitlist(request: WaitlistRequest): Promise<WaitlistResult> {
  let response: Response;
  try {
    response = await fetch(WAITLIST_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
    });
  } catch {
    return { ok: false, error: NETWORK_ERROR };
  }
  if (response.ok) return { ok: true };
  return { ok: false, error: await readErrorMessage(response) };
}

/**
 * The endpoint's own message, for the answers whose message is written for the
 * visitor: a failed spam check (400) and a failed save or check (502, 503).
 * Any other 400 means the page built a body the endpoint refused, which the
 * visitor cannot fix, so they get the generic message.
 */
async function readErrorMessage(response: Response): Promise<string> {
  if (![400, 502, 503].includes(response.status)) return GENERIC_ERROR;
  try {
    const body = (await response.json()) as { message?: unknown; issues?: unknown };
    // A refused body carries the parser's issues; its message is for developers.
    if (body.issues !== undefined || typeof body.message !== "string") return GENERIC_ERROR;
    return body.message;
  } catch {
    return GENERIC_ERROR;
  }
}
