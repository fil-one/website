import { z } from "zod";
import {
  WAITLIST_CONSENT_TEXT,
  WAITLIST_MARKETING_OPT_IN_TEXT,
  WAITLIST_TURNSTILE_ACTION,
} from "../../src/lib/encryptionBetaWaitlist.js";
import { addListEntry, addPersonNote, assertPerson, hasListEntry, splitName } from "./attio.js";
import type { FormsConfig } from "./config.js";
import { addMarketingContact, sendTemplateEmail } from "./sendgrid.js";
import { verifyTurnstileToken } from "./turnstile.js";

/** The Attio list the waitlist fills, by its slug. Created by hand in Attio. */
export const WAITLIST_ATTIO_LIST = "encryption_beta_waitlist";

/**
 * Where the visitor came from, so the lead's Attio record says how they found
 * us. The page reads it from the first page of the visit (src/lib/visitSource.ts).
 */
const FormSourceSchema = z
  .object({
    // Left out when the page cannot know where the visit started.
    landingPage: z.url().max(2048).optional(),
    referrer: z.string().max(2048).optional(),
    utmSource: z.string().max(200).optional(),
    utmMedium: z.string().max(200).optional(),
    utmCampaign: z.string().max(200).optional(),
    utmTerm: z.string().max(200).optional(),
    utmContent: z.string().max(200).optional(),
  })
  .strict();

/**
 * A signup as the page sends it (buildWaitlistRequest).
 *
 * `extraDetails` is the honeypot: a field the page hides from people, so only a bot
 * filling every input sets it. It is accepted here, not refused, so the bot
 * sees the same answer a person does; the handler drops the submission.
 */
export const WaitlistRequestSchema = z
  .object({
    email: z.email().max(254),
    name: z.string().trim().min(1).max(200),
    company: z.string().trim().max(200).optional(),
    // Submitting the page is the consent to store and process the form
    // (WAITLIST_CONSENT_TEXT); the literal keeps a request that skipped the
    // page from being stored without it.
    consent: z.literal(true),
    // The optional "other communications" checkbox (WAITLIST_MARKETING_OPT_IN_TEXT).
    marketingOptIn: z.boolean(),
    turnstileToken: z.string().min(1).max(2048),
    extraDetails: z.string().max(2048).optional(),
    source: FormSourceSchema,
  })
  .strict();

type WaitlistSubmission = z.output<typeof WaitlistRequestSchema>;

/**
 * Adds a filone.com visitor to the client-side encryption beta waitlist: the
 * person and their entry on the waitlist go to Attio, and a first signup gets a
 * confirmation email. A visitor who ticks the communications box is also added
 * to the SendGrid Marketing list; nobody else is, so marketing email reaches
 * only people who opted in.
 *
 * Turnstile and the honeypot are checked before anything is written.
 *
 * Every accepted request gets the same answer, whether the address is new, was
 * already on the list, or filled the honeypot, so the answer does not say who
 * signed up. Only a first signup sends the email, so each
 * address receives it once however often the form is posted.
 */
export async function joinEncryptionBetaWaitlist(
  request: Request,
  config: FormsConfig,
  now: Date = new Date(),
): Promise<Response> {
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(await request.text());
  } catch {
    return Response.json({ message: "Invalid JSON body." }, { status: 400 });
  }
  const parsed = WaitlistRequestSchema.safeParse(parsedJson);
  if (!parsed.success) {
    return Response.json(
      { message: "Invalid request body.", issues: parsed.error.issues },
      { status: 400 },
    );
  }
  const submission = parsed.data;

  if (submission.extraDetails) {
    console.warn("[encryption-beta-waitlist] Honeypot filled, submission dropped");
    return joinedResponse();
  }

  if (!config.turnstileSecretKey) {
    console.error("[encryption-beta-waitlist] TURNSTILE_SECRET_KEY is not set");
    return errorResponse(503, "We couldn't check this form right now. Try again in a minute.");
  }
  const check = await verifyTurnstileToken({
    token: submission.turnstileToken,
    expectedAction: WAITLIST_TURNSTILE_ACTION,
    secretKey: config.turnstileSecretKey,
    isProduction: config.isProduction,
  });
  if (!check.valid) {
    if (check.reason === "unavailable") {
      return errorResponse(503, "We couldn't check this form right now. Try again in a minute.");
    }
    console.warn("[encryption-beta-waitlist] Turnstile refused the token", {
      errorCodes: check.errorCodes,
    });
    return errorResponse(400, "The spam check failed. Reload the page and try again.");
  }

  // Without the key nothing would be saved, so production must not answer
  // "joined". Previews have no key on purpose and carry on.
  if (config.isProduction && !config.attioApiKey) {
    console.error("[encryption-beta-waitlist] ATTIO_API_KEY is not set");
    return errorResponse(503, "We couldn't save your signup. Try again in a minute.");
  }

  let isFirstSignup: boolean;
  try {
    isFirstSignup = await recordSignup(submission, config, now);
  } catch (err) {
    console.error("[encryption-beta-waitlist] Attio write failed", { error: err });
    return errorResponse(502, "We couldn't save your signup. Try again in a minute.");
  }

  // The signup is saved, so neither step below fails the request; each logs
  // its own failure. They run together to stay inside the function's timeout.
  // The opt-in is added on a repeat signup too: it may be new this time.
  await Promise.all([
    isFirstSignup ? sendConfirmation(submission, config) : undefined,
    submission.marketingOptIn ? addToMarketingList(submission, config) : undefined,
  ]);
  return joinedResponse();
}

/**
 * Write the signup to Attio. Returns whether the person was new to the
 * waitlist. A repeat updates the consent and opt-in times, fills in what Attio
 * did not know, and gets a note only when it ticks the communications box.
 */
async function recordSignup(
  submission: WaitlistSubmission,
  config: FormsConfig,
  now: Date,
): Promise<boolean> {
  const apiKey = config.attioApiKey;
  if (!apiKey) {
    console.log("[encryption-beta-waitlist] No Attio key here, nothing written");
    return true;
  }

  const { source } = submission;
  const personId = await assertPerson(apiKey, {
    email: submission.email,
    attributes: {
      consentAt: now.toISOString(),
      // Only a tick is written: an unticked box on this form must not clear an
      // opt-in the person gave on another one.
      marketingOptInAt: submission.marketingOptIn ? now.toISOString() : undefined,
    },
    // Where they first came from: a repeat signup must not erase the campaign
    // that brought them.
    firstValues: {
      name: submission.name,
      attributes: {
        landingPage: source.landingPage,
        referrer: source.referrer,
        utmSource: source.utmSource,
        utmMedium: source.utmMedium,
        utmCampaign: source.utmCampaign,
        utmTerm: source.utmTerm,
        utmContent: source.utmContent,
      },
    },
  });

  const isFirstSignup = !(await hasListEntry(apiKey, WAITLIST_ATTIO_LIST, personId));
  if (isFirstSignup) {
    await addListEntry(apiKey, WAITLIST_ATTIO_LIST, personId);
  } else if (!submission.marketingOptIn) {
    return false;
  }

  // The person is on the list now. A failed note must not fail the request:
  // the visitor would retry, find themselves on the list, and get no email.
  try {
    await addPersonNote(
      apiKey,
      personId,
      isFirstSignup
        ? "Joined the client-side encryption beta waitlist"
        : "Opted in to communications on the client-side encryption beta waitlist",
      [
        ...(submission.company ? [`Company: ${submission.company}`] : []),
        ...(source.landingPage ? [`Signed up from: ${source.landingPage}`] : []),
        `Consent given ${now.toISOString()}: "${WAITLIST_CONSENT_TEXT}"`,
        ...(submission.marketingOptIn
          ? [`Opted in ${now.toISOString()}: "${WAITLIST_MARKETING_OPT_IN_TEXT}"`]
          : []),
      ].join("\n\n"),
    );
  } catch (err) {
    console.error("[encryption-beta-waitlist] Attio note failed; the list entry is saved", {
      personId,
      error: err,
    });
  }
  return isFirstSignup;
}

/** Longer than nearly every first name, and too short to carry a message. */
const MAX_GREETING_NAME_LENGTH = 40;

/**
 * The first name to greet the person by, or an empty string when what they typed
 * could be more than a name. Nobody has confirmed the address yet, so the email
 * may reach a stranger: mail apps turn text such as "evil.example/x" into a link.
 */
export function getGreetingName(name: string): string {
  const { firstName } = splitName(name);
  const isUnsafe =
    /[\r\n\u2028\u2029]/.test(name) ||
    /[/:.@]/.test(firstName) ||
    firstName.length > MAX_GREETING_NAME_LENGTH;
  return isUnsafe ? "" : firstName;
}

async function sendConfirmation(submission: WaitlistSubmission, config: FormsConfig) {
  if (!config.sendGridApiKey || !config.sendGridWaitlistTemplateId) {
    console.log("[encryption-beta-waitlist] No SendGrid key or template here, no email sent");
    return;
  }
  await sendTemplateEmail({
    apiKey: config.sendGridApiKey,
    templateId: config.sendGridWaitlistTemplateId,
    to: submission.email,
    data: { name: getGreetingName(submission.name) },
  });
}

async function addToMarketingList(submission: WaitlistSubmission, config: FormsConfig) {
  if (!config.sendGridApiKey || !config.sendGridMarketingListId) {
    // Attio keeps the opt-in, so the person can be added once the list exists.
    console.log("[encryption-beta-waitlist] No SendGrid key or Marketing list here");
    return;
  }
  await addMarketingContact({
    apiKey: config.sendGridApiKey,
    listId: config.sendGridMarketingListId,
    email: submission.email,
  });
}

function joinedResponse(): Response {
  return Response.json({ status: "joined" }, { status: 200 });
}

function errorResponse(status: number, message: string): Response {
  return Response.json({ message }, { status });
}
