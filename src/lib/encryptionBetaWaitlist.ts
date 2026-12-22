import type { VisitSource } from "@/lib/visitSource";

/**
 * The client-side encryption beta waitlist form's side of its endpoint, the
 * Vercel function at api/forms/encryption-beta-waitlist.ts.
 */

export const WAITLIST_ENDPOINT = "/api/forms/encryption-beta-waitlist";

/**
 * The Turnstile action the widget sets and the endpoint checks, so a token
 * solved on another form is refused there.
 */
export const WAITLIST_TURNSTILE_ACTION = "encryption-beta-waitlist";

/**
 * The privacy text the site's other forms show (ContactSales, HostApplyPage).
 * The endpoint stores the consent text with a first signup in Attio, and the
 * opt-in text whenever the box is ticked, so the record says what the person
 * agreed to.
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
  extraDetails: string;
  /** The optional "other communications" checkbox. */
  marketingOptIn: boolean;
}

/**
 * The body the endpoint accepts (WaitlistRequestSchema in
 * api/_lib/encryptionBetaWaitlist.ts). It refuses any key not listed here.
 */
export interface WaitlistRequest {
  email: string;
  name: string;
  company?: string;
  consent: true;
  marketingOptIn: boolean;
  turnstileToken: string;
  extraDetails?: string;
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
    ...(fields.extraDetails ? { extraDetails: fields.extraDetails } : {}),
    source,
  };
}

export type WaitlistResult =
  | { ok: true }
  /** The endpoint refused the address; the page shows its own message on the field. */
  | { ok: false; invalidField: "email" }
  | { ok: false; error: string };

const GENERIC_ERROR = "Something went wrong. Try again in a minute.";
const NETWORK_ERROR = "We couldn't reach Fil One. Check your connection and try again.";

/**
 * Post a signup. Never throws: every failure comes back as a message to show
 * under the form, or as the field the endpoint refused.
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
  return { ok: false, ...(await readFailure(response)) };
}

/**
 * The endpoint's own message, for the answers whose message is written for the
 * visitor: a failed spam check (400) and a failed save or check (502, 503).
 * A 400 with the parser's issues means the endpoint refused the body itself. It
 * is stricter about email addresses than the page's own check, so an issue there
 * is one the visitor can fix; any other gets the generic message.
 */
async function readFailure(
  response: Response,
): Promise<{ invalidField: "email" } | { error: string }> {
  if (![400, 502, 503].includes(response.status)) return { error: GENERIC_ERROR };
  try {
    const body = (await response.json()) as { message?: unknown; issues?: { path?: unknown[] }[] };
    if (body.issues?.some((issue) => issue.path?.[0] === "email")) {
      return { invalidField: "email" };
    }
    // The message beside the parser's issues is for developers.
    if (body.issues !== undefined || typeof body.message !== "string") {
      return { error: GENERIC_ERROR };
    }
    return { error: body.message };
  } catch {
    return { error: GENERIC_ERROR };
  }
}
