// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AttioRequestError,
  addListEntry,
  addPersonNote,
  assertPerson,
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

/** Attio's answer to the upsert, for a person who has a name or has none. */
function upsertedPerson(name: unknown[]) {
  return { data: { id: { record_id: "any-record" }, values: { name } } };
}

const anyStoredName = [{ first_name: "any-first", last_name: "any-last", full_name: "any-full" }];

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

describe("assertPerson", () => {
  it("upserts the person by email address without a name and returns their record id", async () => {
    answer(upsertedPerson(anyStoredName));

    const recordId = await assertPerson("any-key", {
      email: "any@example.com",
      name: "Ada Lovelace",
      attributes: {},
    });

    expect(recordId).toBe("any-record");
    expect(sentRequest()).toStrictEqual({
      url: "https://api.attio.com/v2/objects/people/records?matching_attribute=email_addresses",
      method: "PUT",
      body: { data: { values: { email_addresses: [{ email_address: "any@example.com" }] } } },
    });
  });

  it("leaves the name alone when the person already has one", async () => {
    answer(upsertedPerson(anyStoredName));

    await assertPerson("any-key", { email: "any@example.com", name: "Ada Lovelace", attributes: {} });

    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("writes the name when the person has none", async () => {
    answer(upsertedPerson([]));

    await assertPerson("any-key", { email: "any@example.com", name: "Ada Lovelace", attributes: {} });

    expect(sentRequest(1)).toStrictEqual({
      url: "https://api.attio.com/v2/objects/people/records/any-record",
      method: "PATCH",
      body: {
        data: {
          values: {
            name: [{ first_name: "Ada", last_name: "Lovelace", full_name: "Ada Lovelace" }],
          },
        },
      },
    });
  });

  it("writes each given attribute under its Attio slug and leaves out the absent ones", async () => {
    answer(upsertedPerson(anyStoredName));

    await assertPerson("any-key", {
      email: "any@example.com",
      name: "any-name",
      attributes: { landingPage: "https://filone.com/any-page", referrer: undefined },
    });

    const { values } = (sentRequest().body as { data: { values: Record<string, unknown> } }).data;
    expect(values).toMatchObject({ landing_page: "https://filone.com/any-page" });
    expect(values).not.toHaveProperty("referrer");
  });

  it("sends the key as a bearer token", async () => {
    answer(upsertedPerson(anyStoredName));

    await assertPerson("any-key", { email: "any@example.com", name: "any-name", attributes: {} });

    expect(mockFetch.mock.calls[0]![1]!.headers).toMatchObject({
      Authorization: "Bearer any-key",
    });
  });

  it("throws Attio's status and message when Attio refuses the write", async () => {
    mockFetch.mockResolvedValue(new Response('{"message":"Unknown attribute"}', { status: 400 }));

    await expect(
      assertPerson("any-key", { email: "any@example.com", name: "any-name", attributes: {} }),
    ).rejects.toMatchObject({
      name: "AttioRequestError",
      operation: "assert person",
      status: 400,
      detail: '{"message":"Unknown attribute"}',
    });
  });

  it("throws without a status when Attio never answers", async () => {
    mockFetch.mockRejectedValue(new Error("any network error"));

    const error = await assertPerson("any-key", {
      email: "any@example.com",
      name: "any-name",
      attributes: {},
    }).catch((err: unknown) => err);

    expect(error).toBeInstanceOf(AttioRequestError);
    expect(error).toMatchObject({ status: undefined });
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
