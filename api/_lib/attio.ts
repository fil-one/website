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
  jobTitle: "job_title",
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

export type PersonAttributes = Partial<Record<AttioPersonAttribute, string | undefined>>;

/** A name as Attio stores it. The last name may be empty. */
export interface PersonName {
  firstName: string;
  lastName: string;
}

export interface PersonFields {
  email: string;
  /**
   * Written on every submission, such as the latest consent. A value left
   * undefined is not sent, so it leaves Attio's alone.
   */
  attributes: PersonAttributes;
  /**
   * Written only where Attio has no value yet: the name, job title and where
   * the visitor first came from. A form anyone can fill in must not change
   * what Attio already knows about a person.
   */
  firstValues: { name?: PersonName | undefined; attributes?: PersonAttributes };
}

/**
 * Create the person with this email address, or update the one that has it.
 * Returns their record id.
 *
 * Attio's upsert has no "only if empty" option, so the upsert sends only the
 * email and `attributes`, and a second write adds the `firstValues` that the
 * record it returns has no value for. A person Attio already knows in full
 * gets one call.
 *
 * `multiselect_values=add` keeps the person's other email addresses: by default
 * the upsert replaces the whole list with the one address sent here.
 */
export async function assertPerson(apiKey: string, fields: PersonFields): Promise<string> {
  const body = await request<{
    data: { id: { record_id: string }; values: Record<string, unknown[] | undefined> };
  }>(apiKey, "assert person", "PUT", "/v2/objects/people/records?matching_attribute=email_addresses&multiselect_values=add", {
    data: {
      values: {
        email_addresses: [{ email_address: fields.email }],
        ...attributeValues(fields.attributes),
      },
    },
  });
  const recordId = body.data.id.record_id;
  const stored = body.data.values;
  const isEmpty = (slug: string) => !stored[slug]?.length;

  const missing: Record<string, unknown> = {};
  const { name } = fields.firstValues;
  if (name && isEmpty("name")) {
    const { firstName, lastName } = name;
    const fullName = `${firstName} ${lastName}`.trim();
    missing.name = [{ first_name: firstName, last_name: lastName, full_name: fullName }];
  }
  for (const [slug, value] of Object.entries(attributeValues(fields.firstValues.attributes ?? {}))) {
    if (isEmpty(slug)) missing[slug] = value;
  }
  if (Object.keys(missing).length > 0) {
    await request(apiKey, "fill person", "PATCH", `/v2/objects/people/records/${recordId}`, {
      data: { values: missing },
    });
  }
  return recordId;
}

/** The attributes under their Attio slugs, leaving out the undefined and empty ones. */
function attributeValues(attributes: PersonAttributes): Record<string, string> {
  const values: Record<string, string> = {};
  for (const [key, value] of Object.entries(attributes)) {
    if (!value) continue;
    // `Object.entries` widens the key to string; `PersonAttributes` admits
    // only the keys of ATTIO_PERSON_ATTRIBUTES.
    values[ATTIO_PERSON_ATTRIBUTES[key as AttioPersonAttribute]] = value;
  }
  return values;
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

/**
 * A value for a list entry attribute: text, a select option's title, or the
 * titles of a multi-select's options. Attio matches a select by its title.
 */
export type ListEntryValue = string | string[];

/**
 * Add a new entry for the person on `list`, even when they already have one:
 * each lead form submission is a request of its own and keeps its own answers.
 * Undefined and empty values are left out.
 */
export async function createListEntry(
  apiKey: string,
  list: string,
  personRecordId: string,
  entryValues: Record<string, ListEntryValue | undefined>,
): Promise<void> {
  const values: Record<string, ListEntryValue> = {};
  for (const [key, value] of Object.entries(entryValues)) {
    if (value !== undefined && value.length > 0) values[key] = value;
  }
  await request(apiKey, "create list entry", "POST", `/v2/lists/${encodeURIComponent(list)}/entries`, {
    data: { parent_record_id: personRecordId, parent_object: "people", entry_values: values },
  });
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
 * Attio stores first and last names apart, so a form that asks for the name in
 * one field splits it here. A single word is a first name; otherwise the first
 * word is the first name and the rest the last name, which suits most names and
 * leaves the full name, written alongside, intact for the rest.
 */
export function splitName(name: string): PersonName {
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
