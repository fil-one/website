/**
 * What the forms' pages and their Vercel functions (api/) agree on. This file
 * imports nothing: the functions import it, and Vercel's runtime does not
 * resolve the `@/` alias the rest of src/ uses.
 */

/**
 * Each form's path under /api/forms. It is also the form's Turnstile action,
 * so a token solved on one form is refused by another's endpoint.
 */
export const FORM_PATHS = {
  contactSales: "contact-sales",
  partnerApply: "partner-apply",
  hostApply: "host-apply",
  trustRequest: "trust-request",
  support: "support",
  encryptionBetaWaitlist: "encryption-beta-waitlist",
} as const;

/**
 * The privacy sentences under the forms. The endpoints store the consent text
 * with a submission in Attio, and the opt-in text whenever the box is ticked,
 * so the record says what the person agreed to.
 */
export const FORM_CONSENT_TEXT =
  "By clicking submit, you consent to allow Fil One to store and process the information submitted.";
export const FORM_MARKETING_OPT_IN_TEXT = "I agree to receive other communications from Fil One.";
