import { describe, expect, it } from "vitest";
import {
  buildContactSalesRequest,
  buildHostApplyRequest,
  buildPartnerApplyRequest,
  buildSupportRequest,
  buildTrustRequestRequest,
  type ContactSalesFields,
  type HostApplyFields,
  type PartnerApplyFields,
  type SupportFields,
  type TrustRequestFields,
} from "./formRequests";

const ANY_SOURCE = { landingPage: "https://www.filone.com/any-page" };

const COMMON = {
  consent: true,
  marketingOptIn: true,
  turnstileToken: "any-token",
  source: ANY_SOURCE,
};

const NAME_FIELDS = {
  firstname: "  Ada ",
  lastname: " Lovelace  ",
  email: " ada@example.com ",
  extraDetails: "",
  marketingOptIn: true,
};

const NAME_REQUEST = {
  email: "ada@example.com",
  firstName: "Ada",
  lastName: "Lovelace",
};

describe("buildContactSalesRequest", () => {
  const fields: ContactSalesFields = { ...NAME_FIELDS, company: " Acme ", dataStorage: "10-100 TB" };

  it("sends the trimmed fields, the data size, the language and the common keys", () => {
    expect(buildContactSalesRequest(fields, "es", "any-token", ANY_SOURCE)).toStrictEqual({
      ...NAME_REQUEST,
      company: "Acme",
      dataToStore: "10-100 TB",
      language: "es",
      ...COMMON,
    });
  });

  it("passes a filled honeypot through", () => {
    expect(
      buildContactSalesRequest({ ...fields, extraDetails: "x" }, "en", "any-token", ANY_SOURCE),
    ).toMatchObject({ extraDetails: "x" });
  });
});

describe("buildPartnerApplyRequest", () => {
  const fields: PartnerApplyFields = {
    ...NAME_FIELDS,
    company: " Acme ",
    jobtitle: " VP Partnerships ",
    companyWebsite: " https://acme.example ",
    partnerType: "msp",
    companySize: "11-50 employees",
    message: " We resell storage. ",
  };

  it("sends the trimmed fields and the common keys", () => {
    expect(buildPartnerApplyRequest(fields, "any-token", ANY_SOURCE)).toStrictEqual({
      ...NAME_REQUEST,
      company: "Acme",
      jobTitle: "VP Partnerships",
      companyWebsite: "https://acme.example",
      partnerType: "msp",
      companySize: "11-50 employees",
      about: "We resell storage.",
      ...COMMON,
    });
  });

  it.each(["companySize", "about"])("leaves out %s when it is empty", (key) => {
    expect(
      buildPartnerApplyRequest({ ...fields, companySize: "", message: "  " }, "any-token", ANY_SOURCE),
    ).not.toHaveProperty(key);
  });

  it("keeps the company's own website apart from the honeypot", () => {
    const request = buildPartnerApplyRequest(fields, "any-token", ANY_SOURCE);
    expect(request.companyWebsite).toBe("https://acme.example");
    expect(request).not.toHaveProperty("extraDetails");
  });
});

describe("buildHostApplyRequest", () => {
  const fields: HostApplyFields = {
    ...NAME_FIELDS,
    company: " Acme GPU Cloud ",
    jobtitle: " Head of Infrastructure ",
    gpuLocations: " Frankfurt ",
    fleetSize: "500 to 5,000 GPUs",
    timeline: "This quarter",
    message: " Training data. ",
  };

  it("sends the trimmed fields and the common keys", () => {
    expect(buildHostApplyRequest(fields, "any-token", ANY_SOURCE)).toStrictEqual({
      ...NAME_REQUEST,
      company: "Acme GPU Cloud",
      jobTitle: "Head of Infrastructure",
      gpuLocations: "Frankfurt",
      gpuFleetSize: "500 to 5,000 GPUs",
      startTimeline: "This quarter",
      aboutPlatform: "Training data.",
      ...COMMON,
    });
  });

  it.each(["jobTitle", "gpuLocations", "gpuFleetSize", "startTimeline", "aboutPlatform"])(
    "leaves out %s when it is empty",
    (key) => {
      const empty = { jobtitle: "", gpuLocations: " ", fleetSize: "", timeline: "", message: "" };
      expect(
        buildHostApplyRequest({ ...fields, ...empty }, "any-token", ANY_SOURCE),
      ).not.toHaveProperty(key);
    },
  );
});

describe("buildTrustRequestRequest", () => {
  const fields: TrustRequestFields = {
    ...NAME_FIELDS,
    company: " Acme ",
    documents: ["dpa", "baa"],
    note: " Acme Ltd. ",
  };

  it("sends the trimmed fields, the documents and the common keys", () => {
    expect(buildTrustRequestRequest(fields, "any-token", ANY_SOURCE)).toStrictEqual({
      ...NAME_REQUEST,
      company: "Acme",
      documents: ["dpa", "baa"],
      note: "Acme Ltd.",
      ...COMMON,
    });
  });

  it("leaves out the note when it is empty", () => {
    expect(
      buildTrustRequestRequest({ ...fields, note: "  " }, "any-token", ANY_SOURCE),
    ).not.toHaveProperty("note");
  });
});

describe("buildSupportRequest", () => {
  const fields: SupportFields = {
    ...NAME_FIELDS,
    marketingOptIn: false,
    company: " Acme ",
    content: " My upload fails. ",
    categories: ["PRODUCT_ISSUE", "BILLING_ISSUE"],
  };

  it("sends the trimmed fields, the categories, the language and the common keys", () => {
    expect(buildSupportRequest(fields, "en", "any-token", ANY_SOURCE)).toStrictEqual({
      ...NAME_REQUEST,
      company: "Acme",
      categories: ["PRODUCT_ISSUE", "BILLING_ISSUE"],
      description: "My upload fails.",
      language: "en",
      ...COMMON,
      marketingOptIn: false,
    });
  });

  it("leaves out the company when it is empty", () => {
    expect(
      buildSupportRequest({ ...fields, company: " " }, "es", "any-token", ANY_SOURCE),
    ).not.toHaveProperty("company");
  });
});
