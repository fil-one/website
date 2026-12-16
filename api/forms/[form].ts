import { readFormsConfig } from "../_lib/config.js";
import { readFormName, submitLeadForm } from "../_lib/leadForms.js";

/**
 * POST /api/forms/<form>, posted by the lead forms (api/_lib/leadForms.ts
 * lists them). The waitlist's own file, encryption-beta-waitlist.ts, takes
 * precedence over this one for its path. Vercel answers other methods with 405.
 */
export function POST(request: Request): Promise<Response> {
  return submitLeadForm(readFormName(request.url), request, readFormsConfig());
}
