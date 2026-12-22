import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import EncryptionBetaWaitlistPage from "./EncryptionBetaWaitlistPage";

/** The options the page's widget passed to Cloudflare, whose callbacks the tests call. */
interface WidgetOptions {
  callback: (token: string) => void;
  "error-callback": () => void;
}

const mockFetch = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();
const turnstile = {
  render: vi.fn<(container: HTMLElement, options: WidgetOptions) => string>(() => "any-widget"),
  reset: vi.fn(),
  remove: vi.fn(),
};

const FAILED = /The spam check couldn't load.*support@filone\.com/;
const WAIT = /Wait for the spam check/;

function renderPage() {
  return render(
    <MemoryRouter>
      <EncryptionBetaWaitlistPage />
    </MemoryRouter>,
  );
}

async function getWidgetOptions(): Promise<WidgetOptions> {
  await waitFor(() => expect(turnstile.render).toHaveBeenCalled());
  return turnstile.render.mock.calls[0]![1];
}

async function issueToken() {
  const options = await getWidgetOptions();
  act(() => options.callback("any-token"));
}

function fillIn(email = "any@example.com") {
  fireEvent.change(screen.getByLabelText(/Full name/), { target: { value: "any-name" } });
  fireEvent.change(screen.getByLabelText(/Work email/), { target: { value: email } });
}

function submit() {
  fireEvent.click(screen.getByRole("button", { name: "Join the waitlist" }));
}

function answer(status: number, body: unknown) {
  mockFetch.mockImplementation(async () => new Response(JSON.stringify(body), { status }));
}

describe("EncryptionBetaWaitlistPage", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", mockFetch);
    // The page's widget finds the API here, so no script is added.
    window.turnstile = turnstile as unknown as typeof window.turnstile;
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
    mockFetch.mockReset();
    delete window.turnstile;
    document.head.innerHTML = "";
  });

  it("keeps HubSpot's form collector away from the form", () => {
    const { container } = renderPage();

    expect(container.querySelector("form")).toHaveAttribute("data-hs-do-not-collect", "true");
  });

  it("asks the visitor to wait when they submit before the spam check finishes", () => {
    renderPage();
    fillIn();
    submit();

    expect(screen.getByRole("alert")).toHaveTextContent(WAIT);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("says the spam check failed, and never asks to wait, when its script is blocked", async () => {
    delete window.turnstile;
    renderPage();
    const script = await waitFor(() => {
      const found = document.head.querySelector('script[src*="challenges.cloudflare.com"]');
      expect(found).not.toBeNull();
      return found!;
    });
    fireEvent.error(script);

    expect(await screen.findByRole("alert")).toHaveTextContent(FAILED);

    fillIn();
    submit();

    expect(screen.getByRole("alert")).toHaveTextContent(FAILED);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("clears the spam check failure once Cloudflare recovers and issues a token", async () => {
    renderPage();
    const options = await getWidgetOptions();
    act(() => options["error-callback"]());
    expect(screen.getByRole("alert")).toHaveTextContent(FAILED);

    act(() => options.callback("any-token"));

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("marks and focuses the email field when the endpoint refuses the address", async () => {
    answer(400, { message: "Invalid request body.", issues: [{ path: ["email"] }] });
    renderPage();
    await issueToken();
    // Invalid for the endpoint only: the page's own check lets a trailing dot through.
    fillIn("any@example.com.");
    submit();

    const email = screen.getByLabelText(/Work email/);
    await waitFor(() => expect(email).toHaveFocus());
    expect(email).toHaveAccessibleDescription(/Enter a valid email address/);
  });

  it("shows the endpoint's message and asks for a new token after a failed save", async () => {
    answer(502, { message: "any failure message" });
    renderPage();
    await issueToken();
    fillIn();
    submit();

    expect(await screen.findByRole("alert")).toHaveTextContent("any failure message");
    expect(turnstile.reset).toHaveBeenCalledWith("any-widget");

    // The spent token is gone, so a second try waits for the new one.
    submit();
    expect(screen.getByRole("alert")).toHaveTextContent(WAIT);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("clears an earlier form error when the next submit has an invalid field", () => {
    renderPage();
    fillIn();
    submit();
    expect(screen.getByRole("alert")).toHaveTextContent(WAIT);

    fillIn("not-an-email");
    submit();

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("confirms the signup once the endpoint accepts it", async () => {
    answer(200, { status: "joined" });
    renderPage();
    await issueToken();
    fillIn();
    submit();

    expect(await screen.findByRole("status")).toHaveTextContent("You're on the waitlist");
  });
});
