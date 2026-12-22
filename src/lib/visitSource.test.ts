import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { describeVisit } from "./visitSource";

describe("describeVisit", () => {
  it("records the landing page and referrer", () => {
    expect(describeVisit("https://www.filone.com/any-page", "https://any-referrer.example/")).toStrictEqual({
      landingPage: "https://www.filone.com/any-page",
      referrer: "https://any-referrer.example/",
    });
  });

  it("leaves the referrer out when the browser reports none", () => {
    expect(describeVisit("https://www.filone.com/any-page", "")).toStrictEqual({
      landingPage: "https://www.filone.com/any-page",
    });
  });

  it("reports no landing page or referrer when the visitor came from another page of the site", () => {
    expect(
      describeVisit("https://www.filone.com/any-form", "https://www.filone.com/any-page"),
    ).toStrictEqual({});
  });

  it("reads every UTM tag from the query string", () => {
    const url =
      "https://www.filone.com/?utm_source=a-source&utm_medium=a-medium&utm_campaign=a-campaign&utm_term=a-term&utm_content=a-content";

    expect(describeVisit(url, "")).toStrictEqual({
      landingPage: url,
      utmSource: "a-source",
      utmMedium: "a-medium",
      utmCampaign: "a-campaign",
      utmTerm: "a-term",
      utmContent: "a-content",
    });
  });

  it("drops the query string from a landing page longer than the endpoint accepts, keeping its UTM tags", () => {
    // Invalid as sent: the endpoint refuses a landing page over 2048 characters.
    const url = `https://www.filone.com/any-page?utm_source=a-source&padding=${"x".repeat(2100)}`;

    expect(describeVisit(url, "")).toStrictEqual({
      landingPage: "https://www.filone.com/any-page",
      utmSource: "a-source",
    });
  });

  it("shortens a UTM tag longer than the endpoint accepts", () => {
    // Invalid as sent: the endpoint refuses a UTM value over 200 characters.
    const source = describeVisit(`https://www.filone.com/?utm_campaign=${"c".repeat(300)}`, "");

    expect(source.utmCampaign).toBe("c".repeat(200));
  });
});

describe("rememberVisitSource and getVisitSource", () => {
  const realLocation = window.location;

  function visit(href: string) {
    Object.defineProperty(window, "location", {
      value: { ...realLocation, href },
      writable: true,
      configurable: true,
    });
  }

  /** A page load: the module starts again, as it does in the browser. */
  async function load(href: string) {
    visit(href);
    vi.resetModules();
    const page = await import("./visitSource");
    page.rememberVisitSource();
    return page;
  }

  function acceptAnalytics() {
    document.cookie = `cookieyes-consent=${encodeURIComponent("consent:yes,analytics:yes,advertisement:no")}`;
  }

  function updateConsent(accepted: string[]) {
    document.dispatchEvent(new CustomEvent("cookieyes_consent_update", { detail: { accepted } }));
  }

  const CAMPAIGN_PAGE = "https://www.filone.com/?utm_campaign=first-page";
  const FORM_PAGE = "https://www.filone.com/waitlist/client-side-encryption";

  beforeEach(() => {
    sessionStorage.clear();
    document.cookie = "cookieyes-consent=; max-age=0";
  });

  afterEach(() => {
    Object.defineProperty(window, "location", {
      value: realLocation,
      writable: true,
      configurable: true,
    });
    vi.restoreAllMocks();
  });

  it("keeps the first page of the visit, not the page the form is on, without any consent", async () => {
    const page = await load(CAMPAIGN_PAGE);
    visit(FORM_PAGE);

    expect(page.getVisitSource()).toMatchObject({
      landingPage: CAMPAIGN_PAGE,
      utmCampaign: "first-page",
    });
  });

  it("stores nothing before the visitor accepts analytics cookies", async () => {
    await load(CAMPAIGN_PAGE);

    expect(sessionStorage).toHaveLength(0);
  });

  it("stores nothing when the visitor accepts only advertisement cookies", async () => {
    await load(CAMPAIGN_PAGE);
    updateConsent(["necessary", "advertisement"]);

    expect(sessionStorage).toHaveLength(0);
  });

  it("keeps the first page across a reload when analytics was accepted on an earlier visit", async () => {
    acceptAnalytics();
    await load(CAMPAIGN_PAGE);
    const page = await load(FORM_PAGE);

    expect(page.getVisitSource()).toMatchObject({ landingPage: CAMPAIGN_PAGE });
  });

  it("keeps the first page across a reload when analytics is accepted in the banner", async () => {
    await load(CAMPAIGN_PAGE);
    updateConsent(["necessary", "analytics"]);
    acceptAnalytics();
    const page = await load(FORM_PAGE);

    expect(page.getVisitSource()).toMatchObject({ landingPage: CAMPAIGN_PAGE });
  });

  it("removes the stored page when the visitor withdraws analytics consent", async () => {
    acceptAnalytics();
    await load(CAMPAIGN_PAGE);
    updateConsent(["necessary"]);

    expect(sessionStorage).toHaveLength(0);
  });

  it("stores nothing when the first page is already gone, so a later campaign link still counts", async () => {
    acceptAnalytics();
    vi.spyOn(document, "referrer", "get").mockReturnValue("https://www.filone.com/any-page");
    await load(FORM_PAGE);

    expect(sessionStorage).toHaveLength(0);
  });

  it("falls back to the current page when storage is blocked", async () => {
    acceptAnalytics();
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("any storage error");
    });
    const page = await load(FORM_PAGE);

    expect(page.getVisitSource()).toMatchObject({ landingPage: FORM_PAGE });
  });
});
