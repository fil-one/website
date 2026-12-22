import { z } from "zod";
import {
  FORM_CONSENT_TEXT,
  FORM_MARKETING_OPT_IN_TEXT,
  FORM_MAX_LENGTHS,
  FORM_PATHS,
} from "../../src/lib/formContract.js";
import type { ListEntryValue } from "./attio.js";
import { addPersonNote, assertPerson, createListEntry } from "./attio.js";
import type { FormsConfig, SendGridTemplate } from "./config.js";
import type { FormSource } from "./formSubmission.js";
import {
  checkSubmission,
  commonFormFields,
  errorResponse,
  getGreetingName,
  sourceAttributes,
} from "./formSubmission.js";
import { addMarketingContact, sendTemplateEmail, sendTextEmail } from "./sendgrid.js";

/**
 * The site's lead forms: Contact sales, Partner apply, Host apply, Trust
 * request and Support, each posted to /api/forms/<path> (FORM_PATHS). Each
 * submission saves the person, a new entry on the form's Attio list and a note
 * with the answers, then emails the team, sends the form's follow-up email, if
 * it has one, and adds a visitor who opted in to the SendGrid Marketing list.
 *
 * The Attio lists and their attributes were created by hand in Attio; a slug
 * or option title here that Attio does not have fails the submission.
 */

/** Where replies to a follow-up email go. */
export const FORM_REPLY_TO = "support@filone.com";

const optionalText = (max: number) => z.string().trim().max(max).optional();

/** The fields every lead form sends, besides its own answers (contactName in formRequests.ts). */
const leadFields = {
  email: z.email().max(FORM_MAX_LENGTHS.email),
  firstName: z.string().trim().min(1).max(FORM_MAX_LENGTHS.firstName),
  // Optional on some pages (Support), so an empty one is accepted.
  lastName: z.string().trim().max(FORM_MAX_LENGTHS.lastName),
  ...commonFormFields,
};

/** The language of the page a form was sent from, as Attio's select titles it. */
const LANGUAGE_TITLES = { en: "English", es: "Spanish" } as const;
const languageSchema = z.enum(["en", "es"]);

const ContactSalesSchema = z
  .object({
    ...leadFields,
    company: z.string().trim().min(1).max(FORM_MAX_LENGTHS.company),
    dataToStore: z.enum(["0-1 TB", "1-10 TB", "10-100 TB", "100-500 TB", "500-1,000 TB", "1+ PB"]),
    language: languageSchema,
  })
  .strict();

const PARTNER_TYPE_TITLES = {
  channel: "Channel partner",
  technology: "Technology partner",
  msp: "Managed service provider (MSP)",
} as const;

const PartnerApplySchema = z
  .object({
    ...leadFields,
    company: z.string().trim().min(1).max(FORM_MAX_LENGTHS.company),
    // Both optional on the page, so they may arrive empty.
    jobTitle: optionalText(FORM_MAX_LENGTHS.jobTitle),
    companyWebsite: optionalText(FORM_MAX_LENGTHS.companyWebsite),
    partnerType: z.enum(["channel", "technology", "msp"]),
    companySize: z
      .enum([
        "1-10 employees",
        "11-50 employees",
        "51-200 employees",
        "201-1,000 employees",
        "1,000+ employees",
      ])
      .optional(),
    about: optionalText(FORM_MAX_LENGTHS.longAnswer),
  })
  .strict();

const HostApplySchema = z
  .object({
    ...leadFields,
    company: z.string().trim().min(1).max(FORM_MAX_LENGTHS.company),
    jobTitle: optionalText(FORM_MAX_LENGTHS.jobTitle),
    gpuLocations: optionalText(FORM_MAX_LENGTHS.gpuLocations),
    gpuFleetSize: z.enum(["Under 500 GPUs", "500 to 5,000 GPUs", "Over 5,000 GPUs"]).optional(),
    startTimeline: z.enum(["Now", "This quarter", "Just exploring"]).optional(),
    aboutPlatform: optionalText(FORM_MAX_LENGTHS.longAnswer),
  })
  .strict();

const TRUST_DOCUMENT_TITLES = {
  dpa: "Data processing agreement (DPA)",
  baa: "Business Associate Agreement (BAA)",
} as const;

const TrustRequestSchema = z
  .object({
    ...leadFields,
    company: z.string().trim().min(1).max(FORM_MAX_LENGTHS.company),
    documents: z.array(z.enum(["dpa", "baa"])).min(1).max(2),
    note: optionalText(FORM_MAX_LENGTHS.longAnswer),
  })
  .strict();

const SUPPORT_CATEGORY_TITLES = {
  PRODUCT_ISSUE: "Product issue",
  BILLING_ISSUE: "Billing issue",
  GENERAL_INQUIRY: "General inquiry",
  FEATURE_REQUEST: "Feature request",
} as const;

const SupportSchema = z
  .object({
    ...leadFields,
    company: optionalText(FORM_MAX_LENGTHS.company),
    categories: z
      .array(z.enum(["PRODUCT_ISSUE", "BILLING_ISSUE", "GENERAL_INQUIRY", "FEATURE_REQUEST"]))
      .min(1)
      .max(4),
    description: z.string().trim().min(1).max(FORM_MAX_LENGTHS.supportDescription),
    language: languageSchema,
  })
  .strict();

/** What every lead form's submission has, whatever else it asks. */
interface LeadSubmission {
  email: string;
  firstName: string;
  lastName: string;
  marketingOptIn: boolean;
  turnstileToken: string;
  extraDetails?: string | undefined;
  source: FormSource;
  jobTitle?: string | undefined;
  /** Sent by the forms that have a Spanish page; the others are English only. */
  language?: z.output<typeof languageSchema> | undefined;
}

/** What one form writes to Attio for a submission, besides the person. */
interface LeadRecord {
  /** The list's own attributes, by slug. Undefined and empty values are left out. */
  entryValues: Record<string, ListEntryValue | undefined>;
  /** The person's answers, one line each, written into the note. */
  noteLines: string[];
}

interface LeadForm<S extends LeadSubmission> {
  path: string;
  schema: z.ZodType<S>;
  /** The Attio list slug. */
  list: string;
  /** Title of the note and subject of the team's email, so the team sees which form it was. */
  noteTitle: string;
  toRecord: (submission: S) => LeadRecord;
  /** The follow-up email, for the forms that send one, and its sender's name. */
  followUp?: { template: SendGridTemplate; fromName: string };
}

type LeadFormHandler = (request: Request, config: FormsConfig, now: Date) => Promise<Response>;

/**
 * Turn a form's definition into its handler. Each form keeps its own
 * submission type this way, which a single map of definitions could not.
 */
function defineLeadForm<S extends LeadSubmission>(form: LeadForm<S>): LeadFormHandler {
  return (request, config, now) => handleLeadForm(form, request, config, now);
}

/** The lead forms by path. The waitlist has its own function (encryption-beta-waitlist.ts). */
export const LEAD_FORMS: Record<string, LeadFormHandler> = {
  [FORM_PATHS.contactSales]: defineLeadForm({
    path: FORM_PATHS.contactSales,
    schema: ContactSalesSchema,
    list: "contact_sales",
    noteTitle: "Contact sales (website)",
    toRecord: (s) => ({
      entryValues: {
        data_to_store: s.dataToStore,
        source: "Website",
        language: LANGUAGE_TITLES[s.language],
      },
      noteLines: [...answer("Company", s.company), ...answer("Data to store", s.dataToStore)],
    }),
  }),
  [FORM_PATHS.partnerApply]: defineLeadForm({
    path: FORM_PATHS.partnerApply,
    schema: PartnerApplySchema,
    list: "partner_apply",
    noteTitle: "Partner Program application",
    toRecord: (s) => ({
      entryValues: {
        partner_type: PARTNER_TYPE_TITLES[s.partnerType],
        company_size: s.companySize,
        company_website: s.companyWebsite,
        about_business: s.about,
      },
      noteLines: [
        ...answer("Company", s.company),
        ...answer("Job title", s.jobTitle),
        ...answer("Company website", s.companyWebsite),
        ...answer("Partner type", PARTNER_TYPE_TITLES[s.partnerType]),
        ...answer("Company size", s.companySize),
        ...answer("About their business", s.about),
      ],
    }),
    followUp: { template: "partnerApply", fromName: "Fil One Partner Program" },
  }),
  [FORM_PATHS.hostApply]: defineLeadForm({
    path: FORM_PATHS.hostApply,
    schema: HostApplySchema,
    list: "host_apply",
    noteTitle: "Neocloud (Host apply) form",
    toRecord: (s) => ({
      entryValues: {
        gpu_locations: s.gpuLocations,
        gpu_fleet_size: s.gpuFleetSize,
        start_timeline: s.startTimeline,
        about_platform: s.aboutPlatform,
      },
      noteLines: [
        ...answer("Company", s.company),
        ...answer("Job title", s.jobTitle),
        ...answer("GPU locations", s.gpuLocations),
        ...answer("GPU fleet size", s.gpuFleetSize),
        ...answer("Start timeline", s.startTimeline),
        ...answer("About their platform", s.aboutPlatform),
      ],
    }),
    followUp: { template: "hostApply", fromName: "Fil One team" },
  }),
  [FORM_PATHS.trustRequest]: defineLeadForm({
    path: FORM_PATHS.trustRequest,
    schema: TrustRequestSchema,
    list: "trust_request",
    noteTitle: "Trust center document request",
    toRecord: (s) => {
      const documents = s.documents.map((d) => TRUST_DOCUMENT_TITLES[d]);
      return {
        entryValues: { documents_requested: documents, note: s.note },
        noteLines: [
          ...answer("Company", s.company),
          ...answer("Documents requested", documents),
          ...answer("Note", s.note),
        ],
      };
    },
    followUp: { template: "trustRequest", fromName: "Fil One" },
  }),
  [FORM_PATHS.support]: defineLeadForm({
    path: FORM_PATHS.support,
    schema: SupportSchema,
    list: "support",
    noteTitle: "Support request (website)",
    toRecord: (s) => {
      const categories = s.categories.map((c) => SUPPORT_CATEGORY_TITLES[c]);
      return {
        entryValues: {
          categories,
          description: s.description,
          source: "Website",
          language: LANGUAGE_TITLES[s.language],
        },
        noteLines: [
          ...answer("Company", s.company),
          ...answer("Categories", categories),
          ...answer("Description", s.description),
        ],
      };
    },
  }),
};

/**
 * The form a request to api/forms/[form].ts is for. Vercel routes
 * /api/forms/<form> there as /api/forms/[form]?form=<form>, so the name is in
 * the query; the path's last segment covers a request that arrives as sent.
 */
export function readFormName(url: string): string {
  const { searchParams, pathname } = new URL(url);
  return searchParams.get("form") ?? pathname.split("/").pop() ?? "";
}

/** Handle a POST to /api/forms/<form>: a form this file does not list is a 404. */
export function submitLeadForm(
  form: string,
  request: Request,
  config: FormsConfig,
  now: Date = new Date(),
): Promise<Response> {
  const handler = Object.hasOwn(LEAD_FORMS, form) ? LEAD_FORMS[form] : undefined;
  if (!handler) return Promise.resolve(errorResponse(404, "Not found."));
  return handler(request, config, now);
}

/**
 * Every accepted request gets the same answer, a dropped bot included. Only
 * the Attio person and list entry can fail the request: once they are saved,
 * a failed note, email or marketing-list add is logged and the visitor still
 * sees success, so a retry cannot add a second entry.
 */
async function handleLeadForm<S extends LeadSubmission>(
  form: LeadForm<S>,
  request: Request,
  config: FormsConfig,
  now: Date,
): Promise<Response> {
  const log = `[${form.path}]`;
  const checked = await checkSubmission({
    request,
    schema: form.schema,
    turnstileAction: form.path,
    config,
    log,
  });
  if (checked.kind === "refused") return checked.response;
  if (checked.kind === "bot") return receivedResponse();
  const { submission } = checked;

  try {
    await recordSubmission(form, submission, config, now, log);
  } catch (err) {
    console.error(`${log} Attio write failed`, { error: err });
    return errorResponse(502, "We couldn't send your form. Try again in a minute.");
  }

  await Promise.all([
    notifyTeam(form, submission, config, log),
    sendFollowUp(form, submission, config, log),
    submission.marketingOptIn ? addToMarketingList(submission, config, log) : undefined,
  ]);
  return receivedResponse();
}

async function recordSubmission<S extends LeadSubmission>(
  form: LeadForm<S>,
  submission: S,
  config: FormsConfig,
  now: Date,
  log: string,
): Promise<void> {
  const apiKey = config.attioApiKey;
  if (!apiKey) {
    console.log(`${log} No Attio key here, nothing written`);
    return;
  }

  const personId = await assertPerson(apiKey, {
    email: submission.email,
    attributes: {
      consentAt: now.toISOString(),
      // Only a tick is written: an unticked box on this form must not clear an
      // opt-in the person gave on another one.
      marketingOptInAt: submission.marketingOptIn ? now.toISOString() : undefined,
    },
    firstValues: {
      name: { firstName: submission.firstName, lastName: submission.lastName },
      attributes: { jobTitle: submission.jobTitle, ...sourceAttributes(submission.source) },
    },
  });
  const language = submission.language ?? "en";
  const record = form.toRecord(submission);
  await createListEntry(apiKey, form.list, personId, record.entryValues);

  try {
    await addPersonNote(
      apiKey,
      personId,
      form.noteTitle,
      [
        ...record.noteLines,
        ...(submission.source.landingPage
          ? [`First page of the visit: ${submission.source.landingPage}`]
          : []),
        `Consent given ${now.toISOString()}: "${FORM_CONSENT_TEXT[language]}"`,
        ...(submission.marketingOptIn
          ? [`Opted in ${now.toISOString()}: "${FORM_MARKETING_OPT_IN_TEXT[language]}"`]
          : []),
      ].join("\n\n"),
    );
  } catch (err) {
    console.error(`${log} Attio note failed; the list entry is saved`, { personId, error: err });
  }
}

/**
 * Tell the team someone wrote in, with the answers. A reply goes to the
 * visitor, so the request can be answered from the inbox.
 */
async function notifyTeam<S extends LeadSubmission>(
  form: LeadForm<S>,
  submission: S,
  config: FormsConfig,
  log: string,
): Promise<void> {
  if (!config.sendGridApiKey) {
    console.log(`${log} No SendGrid key here, team not emailed`);
    return;
  }
  // A line break in the name would split the subject, or open a line of its own in the body.
  const name = `${submission.firstName} ${submission.lastName}`.replace(/\p{Cc}+/gu, " ").trim();
  await sendTextEmail({
    apiKey: config.sendGridApiKey,
    to: config.teamEmail,
    subject: `${form.noteTitle} from ${name}`,
    text: [
      `Reply to this email to answer ${name} (${submission.email}). The submission is saved in Attio.`,
      ...(submission.language ? [`Language: ${LANGUAGE_TITLES[submission.language]}`] : []),
      ...form.toRecord(submission).noteLines,
    ].join("\n\n"),
    fromName: "Fil One forms",
    replyTo: submission.email,
  });
}

async function sendFollowUp<S extends LeadSubmission>(
  form: LeadForm<S>,
  submission: S,
  config: FormsConfig,
  log: string,
): Promise<void> {
  if (!form.followUp) return;
  const templateId = config.sendGridTemplateIds[form.followUp.template];
  if (!config.sendGridApiKey || !templateId) {
    console.log(`${log} No SendGrid key or template here, no follow-up sent`);
    return;
  }
  await sendTemplateEmail({
    apiKey: config.sendGridApiKey,
    templateId,
    to: submission.email,
    data: { firstName: getGreetingName(submission.firstName) },
    fromName: form.followUp.fromName,
    replyTo: FORM_REPLY_TO,
  });
}

async function addToMarketingList(submission: LeadSubmission, config: FormsConfig, log: string) {
  if (!config.sendGridApiKey || !config.sendGridMarketingListId) {
    // Attio keeps the opt-in, so the person can be added once the list exists.
    console.log(`${log} No SendGrid key or Marketing list here`);
    return;
  }
  await addMarketingContact({
    apiKey: config.sendGridApiKey,
    listId: config.sendGridMarketingListId,
    email: submission.email,
  });
}

/** A note line for an answer, or none when the visitor left it empty. */
function answer(label: string, value: string | string[] | undefined): string[] {
  const text = Array.isArray(value) ? value.join(", ") : value;
  return text ? [`${label}: ${text}`] : [];
}

function receivedResponse(): Response {
  return Response.json({ status: "received" }, { status: 200 });
}
