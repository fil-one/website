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
 * The longest value each field takes. The endpoints refuse a longer one and the
 * pages stop the visitor at it, so nobody submits something only to be refused.
 */
export const FORM_MAX_LENGTHS = {
  email: 254,
  firstName: 100,
  lastName: 100,
  company: 200,
  jobTitle: 200,
  companyWebsite: 2048,
  gpuLocations: 1000,
  /** "Tell us about your business", "Tell us about your platform" and the trust request's note. */
  longAnswer: 5000,
  supportDescription: 10000,
} as const;

/**
 * The privacy sentences under the forms, in each language a form has. The
 * pages show them and the endpoints store them in Attio, the consent text with
 * a submission and the opt-in text whenever the box is ticked, so the record
 * says what the person agreed to.
 */
export const FORM_CONSENT_TEXT = {
  en: "By clicking submit, you consent to allow Fil One to store and process the information submitted.",
  es: "Al hacer clic en enviar, consientes que Fil One almacene y procese la información enviada.",
} as const;
export const FORM_MARKETING_OPT_IN_TEXT = {
  en: "I agree to receive other communications from Fil One.",
  es: "Acepto recibir otras comunicaciones de Fil One.",
} as const;
