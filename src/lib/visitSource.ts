/**
 * Where a visitor came from, sent with every form so the lead's Attio record
 * says how they found Fil One. This replaces what the HubSpot tracking script
 * recorded for form submissions.
 *
 * It describes the first page of the visit, not the page the form is on: a
 * visitor who arrives from a campaign link and then clicks through to a form
 * still counts as that campaign. Kept in sessionStorage, so a new visit (a new
 * tab or a later day) records its own first page.
 */

export interface VisitSource {
  landingPage: string;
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
 * The lengths the forms endpoint accepts (FormSourceSchema in the fil-one
 * repo). A longer value would fail the whole submission, so it is shortened
 * here instead.
 */
const MAX_URL_LENGTH = 2048;
const MAX_UTM_LENGTH = 200;

/** Describe a page view from its URL and the referrer the browser reports. */
export function describeVisit(url: string, referrer: string): VisitSource {
  const parsed = new URL(url);
  // Past the limit the query string goes, since cutting a URL mid-parameter
  // records nothing useful; the UTM tags are still read from it below.
  const source: VisitSource = {
    landingPage: url.length <= MAX_URL_LENGTH ? url : `${parsed.origin}${parsed.pathname}`,
  };
  if (referrer) source.referrer = referrer.slice(0, MAX_URL_LENGTH);
  for (const [param, field] of Object.entries(UTM_PARAMS)) {
    const value = parsed.searchParams.get(param);
    if (value) source[field] = value.slice(0, MAX_UTM_LENGTH);
  }
  return source;
}

/**
 * Record this page as the visit's first, unless an earlier page already was.
 * Called once per page load from App.
 */
export function rememberVisitSource(): void {
  try {
    if (sessionStorage.getItem(STORAGE_KEY)) return;
    sessionStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(describeVisit(window.location.href, document.referrer)),
    );
  } catch {
    // Storage can be blocked (private modes, strict settings); the form then
    // falls back to the current page in getVisitSource.
  }
}

/**
 * The visit's first page, or the current page when none was recorded. A form
 * always sends a source, even when storage is unavailable.
 */
export function getVisitSource(): VisitSource {
  try {
    const stored = sessionStorage.getItem(STORAGE_KEY);
    // Written only by rememberVisitSource above, from describeVisit.
    if (stored) return JSON.parse(stored) as VisitSource;
  } catch {
    // Unreadable or blocked: fall through to the current page.
  }
  return describeVisit(window.location.href, document.referrer);
}
