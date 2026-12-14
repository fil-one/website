import {
  buildCommonRequest,
  optionalField,
  type CommonFormFields,
  type CommonFormRequest,
} from "@/lib/formsEndpoint";
import type { FormLang } from "@/lib/formValidation";
import type { VisitSource } from "@/lib/visitSource";

/**
 * Request bodies for the site's forms, one builder per form, each posted with
 * submitForm (src/lib/formsEndpoint.ts). The endpoint's schemas live in the
 * fil-one repo and refuse unknown keys, so each body lists exactly the keys
 * its schema accepts. Strings are trimmed, and optional ones left out when
 * empty.
 *
 * Each form's Turnstile action ties its token to that form; the endpoint
 * refuses a token solved on another form. The path and the action are the
 * same string for every form here.
 */

export const FORM_PATHS = {
  contactSales: "contact-sales",
  partnerApply: "partner-apply",
  hostApply: "host-apply",
  trustRequest: "trust-request",
  support: "support",
} as const;

/** Names every form's state shares. */
interface ContactNameFields extends CommonFormFields {
  firstname: string;
  lastname: string;
  email: string;
}

const contactName = (fields: ContactNameFields) => ({
  email: fields.email.trim(),
  firstName: fields.firstname.trim(),
  lastName: fields.lastname.trim(),
});

/* Contact sales (ContactSales.tsx, ContactSalesBcnES.tsx) */

export type DataToStore =
  | "0-1 TB"
  | "1-10 TB"
  | "10-100 TB"
  | "100-500 TB"
  | "500-1,000 TB"
  | "1+ PB";

export interface ContactSalesFields extends ContactNameFields {
  company: string;
  /** One of the page's DataToStore options; required by its validation. */
  dataStorage: string;
}

export interface ContactSalesRequest extends CommonFormRequest {
  email: string;
  firstName: string;
  lastName: string;
  company: string;
  dataToStore: DataToStore;
  language: FormLang;
}

export function buildContactSalesRequest(
  fields: ContactSalesFields,
  lang: FormLang,
  turnstileToken: string,
  source: VisitSource,
): ContactSalesRequest {
  return {
    ...contactName(fields),
    company: fields.company.trim(),
    // The page's options are typed DataToStore, so this is one of them.
    dataToStore: fields.dataStorage as DataToStore,
    language: lang,
    ...buildCommonRequest(fields, turnstileToken, source),
  };
}

/* Partner application (PartnerApplyPage.tsx) */

export type PartnerType = "channel" | "technology" | "msp";

export interface PartnerApplyFields extends ContactNameFields {
  company: string;
  jobtitle: string;
  companyWebsite: string;
  /** One of the page's PartnerType options; required by its validation. */
  partnerType: string;
  companySize: string;
  /** "Tell us about your business". */
  message: string;
}

export interface PartnerApplyRequest extends CommonFormRequest {
  email: string;
  firstName: string;
  lastName: string;
  company: string;
  jobTitle: string;
  companyWebsite: string;
  partnerType: PartnerType;
  companySize?: string;
  about?: string;
}

export function buildPartnerApplyRequest(
  fields: PartnerApplyFields,
  turnstileToken: string,
  source: VisitSource,
): PartnerApplyRequest {
  return {
    ...contactName(fields),
    company: fields.company.trim(),
    jobTitle: fields.jobtitle.trim(),
    companyWebsite: fields.companyWebsite.trim(),
    // The page's options are typed PartnerType, so this is one of them.
    partnerType: fields.partnerType as PartnerType,
    ...optionalField("companySize", fields.companySize),
    ...optionalField("about", fields.message),
    ...buildCommonRequest(fields, turnstileToken, source),
  };
}

/* Host a zone application (HostApplyPage.tsx) */

export interface HostApplyFields extends ContactNameFields {
  company: string;
  jobtitle: string;
  gpuLocations: string;
  fleetSize: string;
  timeline: string;
  /** "Tell us about your platform". */
  message: string;
}

export interface HostApplyRequest extends CommonFormRequest {
  email: string;
  firstName: string;
  lastName: string;
  company: string;
  jobTitle?: string;
  gpuLocations?: string;
  gpuFleetSize?: string;
  startTimeline?: string;
  aboutPlatform?: string;
}

export function buildHostApplyRequest(
  fields: HostApplyFields,
  turnstileToken: string,
  source: VisitSource,
): HostApplyRequest {
  return {
    ...contactName(fields),
    company: fields.company.trim(),
    ...optionalField("jobTitle", fields.jobtitle),
    ...optionalField("gpuLocations", fields.gpuLocations),
    ...optionalField("gpuFleetSize", fields.fleetSize),
    ...optionalField("startTimeline", fields.timeline),
    ...optionalField("aboutPlatform", fields.message),
    ...buildCommonRequest(fields, turnstileToken, source),
  };
}

/* Trust center document request (TrustRequestPage.tsx) */

export type TrustDocument = "dpa" | "baa";

export interface TrustRequestFields extends ContactNameFields {
  company: string;
  /** Values from TRUST_DOCUMENTS; at least one, by the page's validation. */
  documents: string[];
  note: string;
}

export interface TrustRequestRequest extends CommonFormRequest {
  email: string;
  firstName: string;
  lastName: string;
  company: string;
  documents: TrustDocument[];
  note?: string;
}

export function buildTrustRequestRequest(
  fields: TrustRequestFields,
  turnstileToken: string,
  source: VisitSource,
): TrustRequestRequest {
  return {
    ...contactName(fields),
    company: fields.company.trim(),
    // TRUST_DOCUMENTS is typed TrustDocument, so these are among them.
    documents: fields.documents as TrustDocument[],
    ...optionalField("note", fields.note),
    ...buildCommonRequest(fields, turnstileToken, source),
  };
}

/* Support (Support.tsx, SupportBcnES.tsx) */

export type SupportCategory =
  | "PRODUCT_ISSUE"
  | "BILLING_ISSUE"
  | "GENERAL_INQUIRY"
  | "FEATURE_REQUEST";

export interface SupportFields extends ContactNameFields {
  company: string;
  /** The ticket description. */
  content: string;
  /** Values from the page's SupportCategory options; at least one. */
  categories: string[];
}

export interface SupportRequest extends CommonFormRequest {
  email: string;
  firstName: string;
  lastName: string;
  company?: string;
  categories: SupportCategory[];
  description: string;
  language: FormLang;
}

export function buildSupportRequest(
  fields: SupportFields,
  lang: FormLang,
  turnstileToken: string,
  source: VisitSource,
): SupportRequest {
  return {
    ...contactName(fields),
    ...optionalField("company", fields.company),
    // The page's options are typed SupportCategory, so these are among them.
    categories: fields.categories as SupportCategory[],
    description: fields.content.trim(),
    language: lang,
    ...buildCommonRequest(fields, turnstileToken, source),
  };
}
