import {
  FORMS_ENDPOINT_BASE,
  buildCommonRequest,
  optionalField,
  submitForm,
  type CommonFormRequest,
  type FormResult,
} from "@/lib/formsEndpoint";
import type { VisitSource } from "@/lib/visitSource";

/**
 * The client-side encryption beta waitlist form's side of the forms endpoint
 * (POST /api/forms/encryption-beta-waitlist in the fil-one repo). filone.com
 * proxies /api/forms/* to the console's API (vercel.json), so the browser
 * posts to its own origin.
 */

const WAITLIST_PATH = "encryption-beta-waitlist";
export const WAITLIST_ENDPOINT = `${FORMS_ENDPOINT_BASE}/${WAITLIST_PATH}`;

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
export interface WaitlistRequest extends CommonFormRequest {
  email: string;
  name: string;
  company?: string;
}

/** Build the request body, leaving out the optional fields left empty. */
export function buildWaitlistRequest(
  fields: WaitlistFields,
  turnstileToken: string,
  source: VisitSource,
): WaitlistRequest {
  return {
    email: fields.email.trim(),
    name: fields.name.trim(),
    ...optionalField("company", fields.company),
    // Submitting the form is the consent to store it (WAITLIST_CONSENT_TEXT).
    ...buildCommonRequest(fields, turnstileToken, source),
  };
}

export type WaitlistResult = FormResult;

/** The waitlist's own wording, kept from before the shared client existed. */
const WAITLIST_FAILURE_COPY = {
  generic: "Something went wrong. Try again in a minute.",
  network: "We couldn't reach Fil One. Check your connection and try again.",
};

/**
 * Post a signup. Never throws: every failure comes back as a message to show
 * under the form (see submitForm).
 */
export function submitWaitlist(request: WaitlistRequest): Promise<WaitlistResult> {
  return submitForm(WAITLIST_PATH, request, "en", WAITLIST_FAILURE_COPY);
}
