// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PersonFields } from "./attio.js";
import {
  AttioRequestError,
  addListEntry,
  addPersonNote,
  assertPerson,
  createListEntry,
  hasListEntry,
  splitName,
} from "./attio.js";

const mockFetch = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();

function answer(body: unknown, status = 200): void {
  // A new Response per call: a body can be read only once.
  mockFetch.mockImplementation(async () => new Response(JSON.stringify(body), { status }));
}

function sentRequest(call = 0): { url: string; method: string | undefined; body: unknown } {
  const [url, init] = mockFetch.mock.calls[call]!;
  return { url, method: init?.method, body: JSON.parse(init!.body as string) };
}

beforeEach(() => {
  vi.stubGlobal("fetch", mockFetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
  mockFetch.mockReset();
});

describe("splitName", () => {
  it.each([
    ["Ada", { firstName: "Ada", lastName: "" }],
    ["Ada Lovelace", { firstName: "Ada", lastName: "Lovelace" }],
    ["  Ada   King  Lovelace ", { firstName: "Ada", lastName: "King Lovelace" }],
  ])("splits %j into a first name and the rest", (name, expected) => {
    expect(splitName(name)).toStrictEqual(expected);
  });
});

/** Attio's answer to the upsert: the record as stored, by attribute slug. */
function upsertedPerson(values: Record<string, unknown[]>) {
  return { data: { id: { record_id: "any-record" }, values } };
}

const anyStoredValue = [{ value: "any-stored-value" }];

/** A person write with only the fields a test is about. */
function person(overrides: Partial<PersonFields> = {}): PersonFields {
  return { email: "any@example.com", attributes: {}, firstValues: {}, ...overrides };
}

describe("assertPerson", () => {
  it("upserts the person by email address with the always-written attributes, keeps their other addresses, and returns their record id", async () => {
    answer(upsertedPerson({}));

    const recordId = await assertPerson(
      "any-key",
      person({
        attributes: { consentAt: "2026-12-09T12:00:00.000Z", marketingOptInAt: undefined },
        firstValues: { name: { firstName: "Ada", lastName: "Lovelace" }, attributes: { landingPage: "https://filone.com/any" } },
      }),
    );

    expect(recordId).toBe("any-record");
    expect(sentRequest()).toStrictEqual({
      url: "https://api.attio.com/v2/objects/people/records?matching_attribute=email_addresses&multiselect_values=add",
      method: "PUT",
      body: {
        data: {
          values: {
            email_addresses: [{ email_address: "any@example.com" }],
            form_consent_at: "2026-12-09T12:00:00.000Z",
          },
        },
      },
    });
  });

  it("fills in the first values the person has none of, in one write", async () => {
    answer(upsertedPerson({ name: [], job_title: [] }));

    await assertPerson(
      "any-key",
      person({
        firstValues: {
          name: { firstName: "Ada", lastName: "Lovelace" },
          attributes: { jobTitle: "any-title", utmSource: "any-source", referrer: undefined },
        },
      }),
    );

    expect(sentRequest(1)).toStrictEqual({
      url: "https://api.attio.com/v2/objects/people/records/any-record",
      method: "PATCH",
      body: {
        data: {
          values: {
            name: [{ first_name: "Ada", last_name: "Lovelace", full_name: "Ada Lovelace" }],
            job_title: "any-title",
            utm_source: "any-source",
          },
        },
      },
    });
  });

  it("leaves the values the person already has alone", async () => {
    answer(upsertedPerson({ name: anyStoredValue, job_title: anyStoredValue, utm_source: [] }));

    await assertPerson(
      "any-key",
      person({
        firstValues: {
          name: { firstName: "Ada", lastName: "Lovelace" },
          attributes: { jobTitle: "any-title", utmSource: "any-source" },
        },
      }),
    );

    expect(sentRequest(1).body).toStrictEqual({ data: { values: { utm_source: "any-source" } } });
  });

  it("makes one call when the person already has every first value", async () => {
    answer(upsertedPerson({ name: anyStoredValue, landing_page: anyStoredValue }));

    await assertPerson(
      "any-key",
      person({
        firstValues: { name: { firstName: "Ada", lastName: "Lovelace" }, attributes: { landingPage: "https://filone.com/any" } },
      }),
    );

    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("sends the key as a bearer token", async () => {
    answer(upsertedPerson({}));

    await assertPerson("any-key", person());

    expect(mockFetch.mock.calls[0]![1]!.headers).toMatchObject({
      Authorization: "Bearer any-key",
    });
  });

  it("throws Attio's status and message when Attio refuses the write", async () => {
    mockFetch.mockResolvedValue(new Response('{"message":"Unknown attribute"}', { status: 400 }));

    await expect(assertPerson("any-key", person())).rejects.toMatchObject({
      name: "AttioRequestError",
      operation: "assert person",
      status: 400,
      detail: '{"message":"Unknown attribute"}',
    });
  });

  it("throws without a status when Attio never answers", async () => {
    mockFetch.mockRejectedValue(new Error("any network error"));

    const error = await assertPerson("any-key", person()).catch((err: unknown) => err);

    expect(error).toBeInstanceOf(AttioRequestError);
    expect(error).toMatchObject({ status: undefined });
  });
});

describe("createListEntry", () => {
  it("creates a new entry with the given values, leaving out the empty ones", async () => {
    answer({ data: {} });

    await createListEntry("any-key", "any-list", "any-record", {
      any_text: "any-value",
      any_select: ["any-option"],
      any_empty: "",
      any_empty_select: [],
      any_absent: undefined,
    });

    expect(sentRequest()).toStrictEqual({
      url: "https://api.attio.com/v2/lists/any-list/entries",
      method: "POST",
      body: {
        data: {
          parent_record_id: "any-record",
          parent_object: "people",
          entry_values: { any_text: "any-value", any_select: ["any-option"] },
        },
      },
    });
  });
});

describe("hasListEntry", () => {
  it("asks the list for entries whose parent is the person", async () => {
    answer({ data: [] });

    await hasListEntry("any-key", "any-list", "any-record");

    expect(sentRequest()).toStrictEqual({
      url: "https://api.attio.com/v2/lists/any-list/entries/query",
      method: "POST",
      body: {
        filter: {
          path: [
            ["any-list", "parent_record"],
            ["people", "record_id"],
          ],
          constraints: { value: "any-record" },
        },
        limit: 1,
      },
    });
  });

  it.each([
    [true, "finds an entry", [{ id: { entry_id: "any-entry" } }]],
    [false, "finds none", []],
  ])("returns %s when the query %s", async (expected, _case, entries) => {
    answer({ data: entries });

    await expect(hasListEntry("any-key", "any-list", "any-record")).resolves.toBe(expected);
  });
});

describe("addListEntry", () => {
  it("asserts an entry on the list with the person as its parent", async () => {
    answer({ data: {} });

    await addListEntry("any-key", "any-list", "any-record");

    expect(sentRequest()).toStrictEqual({
      url: "https://api.attio.com/v2/lists/any-list/entries",
      method: "PUT",
      body: {
        data: { parent_record_id: "any-record", parent_object: "people", entry_values: {} },
      },
    });
  });
});

describe("addPersonNote", () => {
  it("adds the note as plain text, so a visitor's text cannot become a link", async () => {
    answer({ data: {} });

    await addPersonNote("any-key", "any-record", "any-title", "[any](https://any.example)");

    expect(sentRequest()).toStrictEqual({
      url: "https://api.attio.com/v2/notes",
      method: "POST",
      body: {
        data: {
          parent_object: "people",
          parent_record_id: "any-record",
          title: "any-title",
          format: "plaintext",
          content: "[any](https://any.example)",
        },
      },
    });
  });
});
