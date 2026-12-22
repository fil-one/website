/**
 * Where a visitor came from, sent with every form so the lead's Attio record
 * says how they found Fil One. This replaces what the HubSpot tracking script
 * recorded for form submissions.
 *
 * It describes the first page of the visit, not the page the form is on: a
 * visitor who arrives from a campaign link and then clicks through to a form
 * still counts as that campaign.
 *
 * It is held in memory, and kept in sessionStorage only once the visitor accepts
 * analytics cookies in CookieYes, the same consent HubSpot's tracking waits for
 * (index.html). Links between the site's pages load a new page, so without that
 * consent the first page is forgotten at the first click. The page after it can
 * tell from its referrer, and reports no landing page or referrer: Attio keeps
 * the first value it gets, so a wrong one would stay. With consent, a new tab or
 * a later day starts over.
 */

export interface VisitSource {
  /** Left out when this page was reached from another page of the site. */
  landingPage?: string;
  referrer?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmTerm?: string;
  utmContent?: string;
}

const STORAGE_KEY = "filone.visitSource";

/** The UTM query parameters, and the field each one fills. */
const UTM_PARAMS = {
  utm_source: "utmSource",
  utm_medium: "utmMedium",
  utm_campaign: "utmCampaign",
  utm_term: "utmTerm",
  utm_content: "utmContent",
} as const;

/**
 * The lengths the forms endpoint accepts (FormSourceSchema in
 * api/_lib/encryptionBetaWaitlist.ts). A longer value would fail the whole
 * submission, so it is shortened here instead.
 */
const MAX_URL_LENGTH = 2048;
const MAX_UTM_LENGTH = 200;

/** Describe a page view from its URL and the referrer the browser reports. */
export function describeVisit(url: string, referrer: string): VisitSource {
  const parsed = new URL(url);
  const source: VisitSource = {};
  if (!isSameOrigin(referrer, parsed.origin)) {
    // Past the limit the query string goes, since cutting a URL mid-parameter
    // records nothing useful; the UTM tags are still read from it below.
    source.landingPage =
      url.length <= MAX_URL_LENGTH ? url : `${parsed.origin}${parsed.pathname}`;
    if (referrer) source.referrer = referrer.slice(0, MAX_URL_LENGTH);
  }
  for (const [param, field] of Object.entries(UTM_PARAMS)) {
    const value = parsed.searchParams.get(param);
    if (value) source[field] = value.slice(0, MAX_UTM_LENGTH);
  }
  return source;
}

function isSameOrigin(referrer: string, origin: string): boolean {
  try {
    return new URL(referrer).origin === origin;
  } catch {
    // No referrer, or not a URL.
    return false;
  }
}

/** The visit's first page, once {@link rememberVisitSource} has run. */
let firstPage: VisitSource | undefined;

/**
 * Record this page as the visit's first, unless an earlier page already was.
 * Called once per page load from App.
 */
export function rememberVisitSource(): void {
  if (firstPage) return;
  const mayStore = hasAnalyticsConsent();
  firstPage =
    (mayStore ? readStored() : undefined) ??
    describeVisit(window.location.href, document.referrer);
  if (mayStore) store(firstPage);
  document.addEventListener("cookieyes_consent_update", handleConsentUpdate);
}

/**
 * The visit's first page, or the current page when none was recorded. A form
 * always sends a source, even when storage is unavailable.
 */
export function getVisitSource(): VisitSource {
  return firstPage ?? describeVisit(window.location.href, document.referrer);
}

/** The visitor used the cookie banner: keep the first page, or forget it. */
function handleConsentUpdate(event: Event): void {
  // CookieYes dispatches a CustomEvent whose detail lists the accepted categories.
  const accepted = (event as CustomEvent<{ accepted?: string[] } | null>).detail?.accepted ?? [];
  if (accepted.includes("analytics")) {
    if (firstPage) store(firstPage);
    return;
  }
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Blocked storage holds nothing to remove.
  }
}

/**
 * Whether the visitor has accepted analytics cookies, from the cookie CookieYes
 * keeps the choice in: "consentid:…,consent:yes,…,analytics:yes,…".
 */
function hasAnalyticsConsent(): boolean {
  const match = /(?:^|;\s*)cookieyes-consent=([^;]*)/.exec(document.cookie);
  if (!match) return false;
  try {
    return decodeURIComponent(match[1]).split(",").includes("analytics:yes");
  } catch {
    // Not a value CookieYes wrote.
    return false;
  }
}

function readStored(): VisitSource | undefined {
  try {
    const stored = sessionStorage.getItem(STORAGE_KEY);
    // Written only by store below, from describeVisit.
    return stored ? (JSON.parse(stored) as VisitSource) : undefined;
  } catch {
    // Unreadable or blocked: this page counts as the first.
    return undefined;
  }
}

function store(source: VisitSource): void {
  // Not the first page: storing it would hide a campaign link followed later.
  if (!source.landingPage) return;
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(source));
  } catch {
    // Storage can be blocked (private modes, strict settings); the page in
    // memory still serves this page load.
  }
}
