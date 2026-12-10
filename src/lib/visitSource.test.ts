import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { describeVisit, getVisitSource, rememberVisitSource } from "./visitSource";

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

  beforeEach(() => {
    sessionStorage.clear();
  });

  afterEach(() => {
    Object.defineProperty(window, "location", {
      value: realLocation,
      writable: true,
      configurable: true,
    });
    vi.restoreAllMocks();
  });

  it("keeps the first page of the visit, not the page the form is on", () => {
    visit("https://www.filone.com/?utm_campaign=first-page");
    rememberVisitSource();
    visit("https://www.filone.com/waitlist/client-side-encryption");
    rememberVisitSource();

    expect(getVisitSource()).toMatchObject({
      landingPage: "https://www.filone.com/?utm_campaign=first-page",
      utmCampaign: "first-page",
    });
  });

  it("falls back to the current page when storage is blocked", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("any storage error");
    });
    visit("https://www.filone.com/waitlist/client-side-encryption");

    expect(getVisitSource()).toMatchObject({
      landingPage: "https://www.filone.com/waitlist/client-side-encryption",
    });
  });
});
