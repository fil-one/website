import type { FormLang } from "@/lib/formValidation";
import type { VisitSource } from "@/lib/visitSource";

/**
 * The site's side of the forms endpoints, the Vercel functions at
 * POST /api/forms/<form> (api/forms/). Each form builds its body in
 * src/lib/formRequests.ts (or encryptionBetaWaitlist.ts) and posts it here.
 */

export const FORMS_ENDPOINT_BASE = "/api/forms";

/**
 * The keys every form sends. The endpoint refuses any key its schema does not
 * list, so a form sends these plus its own fields and nothing else.
 */
export interface CommonFormRequest {
  /** Submitting the form is the consent to store it (the text under each form). */
  consent: true;
  /** The optional "I agree to receive other communications" checkbox. */
  marketingOptIn: boolean;
  turnstileToken: string;
  /** The honeypot, sent only when a bot filled it, so the endpoint can drop it. */
  extraDetails?: string;
  source: VisitSource;
}

/** The page state the common keys come from. */
export interface CommonFormFields {
  /** The honeypot: hidden from people, so only a bot fills it. */
  extraDetails: string;
  marketingOptIn: boolean;
}

export function buildCommonRequest(
  fields: CommonFormFields,
  turnstileToken: string,
  source: VisitSource,
): CommonFormRequest {
  return {
    consent: true,
    marketingOptIn: fields.marketingOptIn,
    turnstileToken,
    ...(fields.extraDetails ? { extraDetails: fields.extraDetails } : {}),
    source,
  };
}

/** `{ [key]: value }` with the value trimmed, or nothing when it is empty. */
export function optionalField<K extends string>(
  key: K,
  value: string,
): Partial<Record<K, string>> {
  const trimmed = value.trim();
  return trimmed ? ({ [key]: trimmed } as Record<K, string>) : {};
}

export type FormResult =
  | { ok: true }
  /** The endpoint refused the address; the page shows its own message on the field. */
  | { ok: false; invalidField: "email" }
  | { ok: false; error: string };

interface FailureCopy {
  /** A failed spam check (a 400 without parser issues). */
  spamCheck?: string;
  generic: string;
  network: string;
}

/**
 * Visitor-facing failure copy. In English the endpoint's own message is shown
 * for a failed spam check (400) and a failed save or check (502, 503), since
 * it is written for the visitor. Its messages are English only, so the Spanish
 * pages map the status to the copy below instead.
 */
const FAILURE_COPY: Record<FormLang, FailureCopy> = {
  en: {
    generic: "Something went wrong and your message wasn't sent. Please try again in a moment.",
    network: "We couldn't reach our servers. Please check your connection and try again.",
  },
  es: {
    spamCheck:
      "No hemos podido completar la comprobación antispam. Recarga la página y vuelve a intentarlo.",
    generic: "Algo ha fallado y tu mensaje no se ha enviado. Vuelve a intentarlo en unos momentos.",
    network:
      "No hemos podido conectar con nuestros servidores. Comprueba tu conexión y vuelve a intentarlo.",
  },
};

/** Shown when the visitor submits before the Turnstile widget has issued a token. */
export const TURNSTILE_PENDING_MESSAGE: Record<FormLang, string> = {
  en: "Wait for the spam check above to finish, then try again.",
  es: "Espera a que termine la comprobación antispam de arriba y vuelve a intentarlo.",
};

/**
 * What a form shows when the check cannot run, for example behind a content
 * blocker.
 */
export const TURNSTILE_FAILED_MESSAGE: Record<FormLang, string> = {
  en: "The spam check couldn't load. Turn off any content blocker for this page and reload it, or email support@filone.com.",
  es: "No se ha podido cargar la comprobación antispam. Desactiva cualquier bloqueador de contenido en esta página y recárgala, o escribe a support@filone.com.",
};

/**
 * Post a form body to /api/forms/<path>. Never throws: every failure comes
 * back as a message to show under the form, or as the field the endpoint
 * refused. `copy` overrides the English
 * generic and network messages (the waitlist keeps its own wording).
 */
export async function submitForm(
  path: string,
  body: object,
  lang: FormLang = "en",
  copy?: Pick<FailureCopy, "generic" | "network">,
): Promise<FormResult> {
  const messages = { ...FAILURE_COPY[lang], ...copy };
  let response: Response;
  try {
    response = await fetch(`${FORMS_ENDPOINT_BASE}/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    return { ok: false, error: messages.network };
  }
  if (response.ok) return { ok: true };
  return { ok: false, ...(await readFailure(response, lang, messages)) };
}

/**
 * Why a submission was refused. A 400 with the parser's issues means the
 * endpoint refused the body itself. It is stricter about email addresses than
 * the page's own check, so an issue there is one the visitor can fix; any other
 * gets the generic message, and so does any status the endpoint does not explain.
 */
async function readFailure(
  response: Response,
  lang: FormLang,
  messages: FailureCopy,
): Promise<{ invalidField: "email" } | { error: string }> {
  if (![400, 502, 503].includes(response.status)) return { error: messages.generic };
  try {
    const body = (await response.json()) as { message?: unknown; issues?: { path?: unknown[] }[] };
    if (body.issues?.some((issue) => issue.path?.[0] === "email")) {
      return { invalidField: "email" };
    }
    // The message beside the parser's issues is for developers.
    if (body.issues !== undefined || typeof body.message !== "string") {
      return { error: messages.generic };
    }
    if (lang === "en") return { error: body.message };
    return { error: (response.status === 400 && messages.spamCheck) || messages.generic };
  } catch {
    return { error: messages.generic };
  }
}
