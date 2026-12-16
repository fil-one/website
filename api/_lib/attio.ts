/**
 * The Attio REST API calls the forms make. Attio is the record of every lead:
 * a form submission becomes a person, an entry on the form's list, and a note
 * with what they wrote.
 *
 * Every call throws an {@link AttioRequestError} on failure, carrying Attio's
 * status and message but never the request headers, which hold the key.
 *
 * See https://docs.attio.com/rest-api/overview
 */

const ATTIO_API_URL = "https://api.attio.com";

/** Each call is one step of a form submission someone is waiting on. */
const REQUEST_TIMEOUT_MS = 5_000;

/**
 * The custom attributes on Attio's people object that the forms write. They
 * were created by hand in Attio; a slug here that Attio does not have fails the
 * submission, so a rename there changes this too.
 */
export const ATTIO_PERSON_ATTRIBUTES = {
  consentAt: "form_consent_at",
  marketingOptInAt: "marketing_opt_in_at",
  landingPage: "landing_page",
  referrer: "referrer",
  utmSource: "utm_source",
  utmMedium: "utm_medium",
  utmCampaign: "utm_campaign",
  utmTerm: "utm_term",
  utmContent: "utm_content",
} as const;

export type AttioPersonAttribute = keyof typeof ATTIO_PERSON_ATTRIBUTES;

export class AttioRequestError extends Error {
  readonly operation: string;
  /** Attio's HTTP status, or undefined when the request got no answer. */
  readonly status: number | undefined;
  readonly detail: string;

  constructor(operation: string, status: number | undefined, detail: string) {
    super(`Attio ${operation} failed${status === undefined ? "" : ` (${status})`}: ${detail}`);
    this.name = "AttioRequestError";
    this.operation = operation;
    this.status = status;
    this.detail = detail;
  }
}

export interface PersonFields {
  email: string;
  name: string;
  /** Written only when present, so a form that lacks one leaves Attio's value alone. */
  attributes: Partial<Record<AttioPersonAttribute, string | undefined>>;
}

/**
 * Create the person with this email address, or update the one that has it.
 * Returns their record id.
 *
 * The name is written only when the record has none, so a form submission
 * cannot rename someone Attio already knows. Attio's upsert has no "only if
 * empty" option, so the name goes in a second write once the upsert shows the
 * record has none.
 */
export async function assertPerson(apiKey: string, fields: PersonFields): Promise<string> {
  const values: Record<string, unknown> = {
    email_addresses: [{ email_address: fields.email }],
  };
  for (const [key, value] of Object.entries(fields.attributes)) {
    if (value === undefined) continue;
    // `Object.entries` widens the key to string; `PersonFields` admits only
    // the keys of ATTIO_PERSON_ATTRIBUTES.
    values[ATTIO_PERSON_ATTRIBUTES[key as AttioPersonAttribute]] = value;
  }

  const body = await request<{
    data: { id: { record_id: string }; values: { name?: unknown[] } };
  }>(apiKey, "assert person", "PUT", "/v2/objects/people/records?matching_attribute=email_addresses", {
    data: { values },
  });
  const recordId = body.data.id.record_id;

  if (!body.data.values.name?.length) {
    const { firstName, lastName } = splitName(fields.name);
    await request(apiKey, "name person", "PATCH", `/v2/objects/people/records/${recordId}`, {
      data: {
        values: { name: [{ first_name: firstName, last_name: lastName, full_name: fields.name }] },
      },
    });
  }
  return recordId;
}

/** Whether the person already has an entry on `list` (a list slug or id). */
export async function hasListEntry(
  apiKey: string,
  list: string,
  personRecordId: string,
): Promise<boolean> {
  const body = await request<{ data: unknown[] }>(
    apiKey,
    "find list entry",
    "POST",
    `/v2/lists/${encodeURIComponent(list)}/entries/query`,
    {
      filter: {
        path: [
          [list, "parent_record"],
          ["people", "record_id"],
        ],
        constraints: { value: personRecordId },
      },
      limit: 1,
    },
  );
  return body.data.length > 0;
}

/** Put the person on `list`, or leave their existing entry as it is. */
export async function addListEntry(
  apiKey: string,
  list: string,
  personRecordId: string,
): Promise<void> {
  await request(apiKey, "add list entry", "PUT", `/v2/lists/${encodeURIComponent(list)}/entries`, {
    data: { parent_record_id: personRecordId, parent_object: "people", entry_values: {} },
  });
}

/**
 * Add a note to the person's record. Plain text, not Markdown: the note holds
 * what a visitor typed, and Markdown would turn their text into links in the CRM.
 */
export async function addPersonNote(
  apiKey: string,
  personRecordId: string,
  title: string,
  text: string,
): Promise<void> {
  await request(apiKey, "add note", "POST", "/v2/notes", {
    data: {
      parent_object: "people",
      parent_record_id: personRecordId,
      title,
      format: "plaintext",
      content: text,
    },
  });
}

/**
 * Attio, like SendGrid, stores first and last names apart. A single word is a
 * first name; otherwise the first word is the first name and the rest the last
 * name, which suits most names and leaves the full name, written alongside,
 * intact for the rest.
 */
export function splitName(name: string): { firstName: string; lastName: string } {
  const [firstName = "", ...rest] = name.trim().split(/\s+/);
  return { firstName, lastName: rest.join(" ") };
}

async function request<T>(
  apiKey: string,
  operation: string,
  method: string,
  path: string,
  body: unknown,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${ATTIO_API_URL}${path}`, {
      method,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch (err) {
    throw new AttioRequestError(operation, undefined, String(err));
  }

  if (!response.ok) {
    // Attio's error body says what was wrong (an unknown attribute, a missing
    // list) and never echoes the key.
    throw new AttioRequestError(operation, response.status, await response.text());
  }
  return (await response.json()) as T;
}
