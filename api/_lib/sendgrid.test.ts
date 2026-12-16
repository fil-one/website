// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addMarketingContact, sendTemplateEmail } from "./sendgrid.js";

const mockFetch = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();

function sentRequest(): { url: string; method: string | undefined; body: unknown } {
  const [url, init] = mockFetch.mock.calls[0]!;
  return { url, method: init?.method, body: JSON.parse(init!.body as string) };
}

beforeEach(() => {
  vi.stubGlobal("fetch", mockFetch);
  vi.spyOn(console, "error").mockImplementation(() => {});
  mockFetch.mockResolvedValue(new Response(null, { status: 202 }));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  mockFetch.mockReset();
});

describe("sendTemplateEmail", () => {
  it("sends the template to the person with its data, from the console's sender", async () => {
    await expect(
      sendTemplateEmail({
        apiKey: "any-key",
        templateId: "any-template",
        to: "any@example.com",
        data: { name: "any-name" },
      }),
    ).resolves.toStrictEqual({ ok: true });

    expect(sentRequest()).toStrictEqual({
      url: "https://api.sendgrid.com/v3/mail/send",
      method: "POST",
      body: {
        from: { email: "no-reply@filone.ai", name: "Fil One" },
        template_id: "any-template",
        personalizations: [
          { to: [{ email: "any@example.com" }], dynamic_template_data: { name: "any-name" } },
        ],
      },
    });
  });
});

describe("sendTemplateEmail with a sender name and a reply-to address", () => {
  it("sends them with the email", async () => {
    await sendTemplateEmail({
      apiKey: "any-key",
      templateId: "any-template",
      to: "any@example.com",
      data: {},
      fromName: "any-sender",
      replyTo: "any-reply@example.com",
    });

    expect(sentRequest().body).toMatchObject({
      from: { email: "no-reply@filone.ai", name: "any-sender" },
      reply_to: { email: "any-reply@example.com" },
    });
  });
});

describe("addMarketingContact", () => {
  it("adds the person to the list with their name split in two", async () => {
    await addMarketingContact({
      apiKey: "any-key",
      listId: "any-list",
      email: "any@example.com",
      name: "Ada Lovelace",
    });

    expect(sentRequest()).toStrictEqual({
      url: "https://api.sendgrid.com/v3/marketing/contacts",
      method: "PUT",
      body: {
        list_ids: ["any-list"],
        contacts: [{ email: "any@example.com", first_name: "Ada", last_name: "Lovelace" }],
      },
    });
  });

  it("reports SendGrid's status when SendGrid refuses", async () => {
    mockFetch.mockResolvedValue(new Response("any reason", { status: 403 }));

    await expect(
      addMarketingContact({ apiKey: "any-key", listId: "any-list", email: "a@example.com", name: "a" }),
    ).resolves.toStrictEqual({ ok: false, reason: "rejected", status: 403 });
  });

  it("reports a failed request instead of throwing", async () => {
    mockFetch.mockRejectedValue(new Error("any network error"));

    await expect(
      addMarketingContact({ apiKey: "any-key", listId: "any-list", email: "a@example.com", name: "a" }),
    ).resolves.toStrictEqual({ ok: false, reason: "request_failed" });
  });
});
