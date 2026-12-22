import { z } from "zod";
import type { PersonAttributes } from "./attio.js";
import { splitName } from "./attio.js";
import type { FormsConfig } from "./config.js";
import { verifyTurnstileToken } from "./turnstile.js";

/**
 * Where the visitor came from, sent with every form so the lead's Attio record
 * says how they found us. The page reads it from the first page of the visit
 * (src/lib/visitSource.ts).
 */
export const FormSourceSchema = z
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

export type FormSource = z.output<typeof FormSourceSchema>;

/**
 * Where the visitor came from, as the person attributes it fills. A form
 * writes these only where Attio has none yet, so they keep the first visit.
 */
export function sourceAttributes(source: FormSource): PersonAttributes {
  return {
    landingPage: source.landingPage,
    referrer: source.referrer,
    utmSource: source.utmSource,
    utmMedium: source.utmMedium,
    utmCampaign: source.utmCampaign,
    utmTerm: source.utmTerm,
    utmContent: source.utmContent,
  };
}

/**
 * The fields every form sends besides its own answers (buildCommonRequest in
 * src/lib/formsEndpoint.ts).
 *
 * `extraDetails` is the honeypot: a field the page hides from people, so only a bot
 * filling every input sets it. It is accepted, not refused, so the bot sees
 * the same answer a person does; the submission is then dropped.
 */
export const commonFormFields = {
  // Submitting the page is the consent to store and process the form; the
  // literal keeps a request that skipped the page from being stored without it.
  consent: z.literal(true),
  // The optional "other communications" checkbox.
  marketingOptIn: z.boolean(),
  turnstileToken: z.string().min(1).max(2048),
  extraDetails: z.string().max(2048).optional(),
  source: FormSourceSchema,
};

interface CommonSubmission {
  turnstileToken: string;
  extraDetails?: string | undefined;
}

export type CheckedSubmission<S> =
  | { kind: "valid"; submission: S }
  /** A bot filled the honeypot: answer as for a person and write nothing. */
  | { kind: "bot" }
  /** Refused: answer with this response. */
  | { kind: "refused"; response: Response };

/**
 * Read a form's body and check it before anything is written: the schema, the
 * honeypot, then Turnstile with the form's action, so a token solved on
 * another form is refused.
 */
export async function checkSubmission<S extends CommonSubmission>(params: {
  request: Request;
  schema: z.ZodType<S>;
  turnstileAction: string;
  config: FormsConfig;
  log: string;
}): Promise<CheckedSubmission<S>> {
  const { log, config } = params;
  let json: unknown;
  try {
    json = JSON.parse(await params.request.text());
  } catch {
    return refused(400, "Invalid JSON body.");
  }
  const parsed = params.schema.safeParse(json);
  if (!parsed.success) {
    return {
      kind: "refused",
      response: Response.json(
        { message: "Invalid request body.", issues: parsed.error.issues },
        { status: 400 },
      ),
    };
  }
  const submission = parsed.data;

  if (submission.extraDetails) {
    console.warn(`${log} Honeypot filled, submission dropped`);
    return { kind: "bot" };
  }

  if (!config.turnstileSecretKey) {
    console.error(`${log} TURNSTILE_SECRET_KEY is not set`);
    return refused(503, "We couldn't check this form right now. Try again in a minute.");
  }
  const check = await verifyTurnstileToken({
    token: submission.turnstileToken,
    expectedAction: params.turnstileAction,
    secretKey: config.turnstileSecretKey,
    isProduction: config.isProduction,
  });
  if (!check.valid) {
    if (check.reason === "unavailable") {
      return refused(503, "We couldn't check this form right now. Try again in a minute.");
    }
    console.warn(`${log} Turnstile refused the token`, { errorCodes: check.errorCodes });
    return refused(400, "The spam check failed. Reload the page and try again.");
  }
  // Without the key nothing would be saved, so production must not answer that
  // the form was received. Previews have no key on purpose and carry on.
  if (config.isProduction && !config.attioApiKey) {
    console.error(`${log} ATTIO_API_KEY is not set`);
    return refused(503, "We couldn't send your form. Try again in a minute.");
  }
  return { kind: "valid", submission };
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

export function errorResponse(status: number, message: string): Response {
  return Response.json({ message }, { status });
}

function refused(status: number, message: string): CheckedSubmission<never> {
  return { kind: "refused", response: errorResponse(status, message) };
}
