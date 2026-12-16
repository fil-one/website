import { readFormsConfig } from "../_lib/config.js";
import { joinEncryptionBetaWaitlist } from "../_lib/encryptionBetaWaitlist.js";

/**
 * POST /api/forms/encryption-beta-waitlist, posted by the waitlist page
 * (src/pages/EncryptionBetaWaitlistPage.tsx). Vercel answers other methods
 * with 405. Its code lives in api/_lib, which Vercel does not deploy as
 * functions of their own.
 */
export function POST(request: Request): Promise<Response> {
  return joinEncryptionBetaWaitlist(request, readFormsConfig());
}
