import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ComponentType } from "react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FORM_CONSENT_TEXT, FORM_MAX_LENGTHS } from "@/lib/formContract";
import ContactSales from "./ContactSales";
import ContactSalesBcnES from "./ContactSalesBcnES";
import HostApplyPage from "./HostApplyPage";
import PartnerApplyPage from "./PartnerApplyPage";
import Support from "./Support";
import SupportBcnES from "./SupportBcnES";
import TrustRequestPage from "./TrustRequestPage";

/** The options the page's widget passed to Cloudflare, whose callbacks the tests call. */
interface WidgetOptions {
  callback: (token: string) => void;
  "error-callback": () => void;
}

interface LeadFormPage {
  name: string;
  Page: ComponentType;
  lang: "en" | "es";
  /** The label of a choice the form requires, when it has one. */
  choice?: string;
  /** The longest value each free-text field takes, by the start of its label. */
  maxLengths: Record<string, number>;
}

const {
  email,
  firstName,
  lastName,
  company,
  jobTitle,
  companyWebsite,
  gpuLocations,
  longAnswer,
  supportDescription,
} = FORM_MAX_LENGTHS;

const PAGES: LeadFormPage[] = [
  {
    name: "Contact sales",
    Page: ContactSales,
    lang: "en",
    choice: "0–1 TB",
    maxLengths: { "First name": firstName, "Last name": lastName, "Company name": company, "Work email": email },
  },
  {
    name: "Contact sales in Spanish",
    Page: ContactSalesBcnES,
    lang: "es",
    choice: "0–1 TB",
    maxLengths: { Nombre: firstName, Apellido: lastName, Empresa: company, "Correo de trabajo": email },
  },
  {
    name: "Partner apply",
    Page: PartnerApplyPage,
    lang: "en",
    choice: "Channel partner",
    maxLengths: {
      "First name": firstName,
      "Last name": lastName,
      "Work email": email,
      "Company name": company,
      "Job title": jobTitle,
      "Company website": companyWebsite,
      "Tell us about your business": longAnswer,
    },
  },
  {
    name: "Host apply",
    Page: HostApplyPage,
    lang: "en",
    maxLengths: {
      "First name": firstName,
      "Last name": lastName,
      "Work email": email,
      "Company name": company,
      "Job title": jobTitle,
      "Where are your GPUs located": gpuLocations,
      "Tell us about your platform": longAnswer,
    },
  },
  {
    name: "Trust request",
    Page: TrustRequestPage,
    lang: "en",
    choice: "Data processing agreement (DPA)",
    maxLengths: {
      "First name": firstName,
      "Last name": lastName,
      "Company name": company,
      "Work email": email,
      "Anything else we should know": longAnswer,
    },
  },
  {
    name: "Support",
    Page: Support,
    lang: "en",
    choice: "Billing issue",
    maxLengths: {
      "First name": firstName,
      "Last name": lastName,
      Email: email,
      "Company name": company,
      "Ticket description": supportDescription,
    },
  },
  {
    name: "Support in Spanish",
    Page: SupportBcnES,
    lang: "es",
    choice: "Problema de facturación",
    maxLengths: {
      Nombre: firstName,
      Apellido: lastName,
      "Correo electrónico": email,
      Empresa: company,
      "Descripción del ticket": supportDescription,
    },
  },
];

const COPY = {
  en: {
    failed: /The spam check couldn't load.*support@filone\.com/,
    wait: /Wait for the spam check/,
    email: "Enter a valid email address, like name@company.com.",
  },
  es: {
    failed: /No se ha podido cargar la comprobación antispam.*support@filone\.com/,
    wait: /Espera a que termine la comprobación antispam/,
    email: "Introduce un correo electrónico válido, como nombre@empresa.com.",
  },
};

const mockFetch = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();
const turnstile = {
  render: vi.fn<(container: HTMLElement, options: WidgetOptions) => string>(() => "any-widget"),
  reset: vi.fn(),
  remove: vi.fn(),
};

function renderPage({ Page }: LeadFormPage) {
  const { container } = render(
    <MemoryRouter>
      <Page />
    </MemoryRouter>,
  );
  return container.querySelector("form")!;
}

async function getWidgetOptions(): Promise<WidgetOptions> {
  await waitFor(() => expect(turnstile.render).toHaveBeenCalled());
  return turnstile.render.mock.calls[0]![1];
}

const getEmailField = (form: HTMLFormElement) =>
  form.querySelector<HTMLInputElement>('input[type="email"]')!;

/** Fill every required field with values the page accepts. */
function fillIn(form: HTMLFormElement, { choice }: LeadFormPage) {
  for (const field of form.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
    'input[type="text"][required], textarea[required]',
  )) {
    fireEvent.change(field, { target: { value: "any text" } });
  }
  // Invalid for the endpoint only: the page's own check lets the accent through.
  fireEvent.change(getEmailField(form), { target: { value: "josé@example.com" } });
  if (choice) fireEvent.click(screen.getByLabelText(choice, { exact: false }));
}

function answer(status: number, body: unknown) {
  mockFetch.mockImplementation(async () => new Response(JSON.stringify(body), { status }));
}

describe.each(PAGES)("$name form", (page) => {
  beforeEach(() => {
    vi.stubGlobal("fetch", mockFetch);
    // jsdom has none, and the Support pages' FAQ observes its position.
    vi.stubGlobal(
      "IntersectionObserver",
      vi.fn(() => ({ observe: vi.fn(), disconnect: vi.fn() })),
    );
    // The page's widget finds the API here, so no script is added.
    window.turnstile = turnstile as unknown as typeof window.turnstile;
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
    mockFetch.mockReset();
    delete window.turnstile;
  });

  it("keeps HubSpot's form collector away from the form", () => {
    expect(renderPage(page)).toHaveAttribute("data-hs-do-not-collect", "true");
  });

  it("shows the consent text the endpoint records", () => {
    expect(renderPage(page)).toHaveTextContent(FORM_CONSENT_TEXT[page.lang]);
  });

  it("stops each text field at the length the endpoint accepts", () => {
    const form = renderPage(page);
    const fields = form.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
      'input[type="text"]:not([name="extraDetails"]), input[type="email"], input[type="url"], textarea',
    );
    const maxLengths = Object.fromEntries(
      [...fields].map((field) => [field.labels![0].textContent!.replace(/[*?]+$/, ""), field.maxLength]),
    );

    expect(maxLengths).toStrictEqual(page.maxLengths);
  });

  it("asks the visitor to wait when they submit before the spam check finishes", () => {
    const form = renderPage(page);
    fillIn(form, page);
    fireEvent.submit(form);

    expect(screen.getByRole("alert")).toHaveTextContent(COPY[page.lang].wait);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("says the spam check failed, and never asks to wait, when it cannot run", async () => {
    const form = renderPage(page);
    const options = await getWidgetOptions();
    act(() => options["error-callback"]());
    fillIn(form, page);
    fireEvent.submit(form);

    expect(screen.getByRole("alert")).toHaveTextContent(COPY[page.lang].failed);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("clears the spam check failure once Cloudflare recovers and issues a token", async () => {
    renderPage(page);
    const options = await getWidgetOptions();
    act(() => options["error-callback"]());
    act(() => options.callback("any-token"));

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("marks and focuses the email field when the endpoint refuses the address", async () => {
    answer(400, { message: "Invalid request body.", issues: [{ path: ["email"] }] });
    const form = renderPage(page);
    const options = await getWidgetOptions();
    act(() => options.callback("any-token"));
    fillIn(form, page);
    fireEvent.submit(form);

    await waitFor(() => expect(getEmailField(form)).toHaveFocus());
    expect(getEmailField(form)).toHaveAccessibleDescription(COPY[page.lang].email);
    // The token was not spent, so the visitor can submit again at once.
    expect(turnstile.reset).not.toHaveBeenCalled();
  });

  it("confirms the submission once the endpoint accepts it", async () => {
    answer(200, { status: "received" });
    const form = renderPage(page);
    const options = await getWidgetOptions();
    act(() => options.callback("any-token"));
    fillIn(form, page);
    fireEvent.submit(form);

    expect(await screen.findByRole("status")).toBeInTheDocument();
  });
});
