import { useState } from "react";
import { trackEvent } from "@/lib/analytics";
import PlatformNavbar from "@/components/PlatformNavbar";
import Footer from "@/components/Footer";
import { TurnstileWidget } from "@/components/TurnstileWidget";
import { useSeo } from "@/hooks/useSeo";
import {
  TextField,
  Checkbox,
  SubmitButton,
  FormSuccess,
  FormError,
} from "@/components/FormControls";
import {
  WAITLIST_CONSENT_TEXT,
  WAITLIST_MARKETING_OPT_IN_TEXT,
  WAITLIST_TURNSTILE_ACTION,
  buildWaitlistRequest,
  submitWaitlist,
  type WaitlistFields,
} from "@/lib/encryptionBetaWaitlist";
import { TURNSTILE_FAILED_MESSAGE, TURNSTILE_PENDING_MESSAGE } from "@/lib/formsEndpoint";
import { getVisitSource } from "@/lib/visitSource";
import {
  validateFields,
  hasErrors,
  focusFirstInvalid,
  getInvalidEmailMessage,
  type FieldErrors,
} from "@/lib/formValidation";

type WaitlistField = "name" | "email";

/**
 * The waitlist for the client-side encryption beta, linked from the
 * post-quantum blog post. Submissions go to the forms endpoint, which writes
 * them to Attio and emails a confirmation (src/lib/encryptionBetaWaitlist.ts).
 *
 * The copy makes no promise of dates, pricing or perks: those are still being
 * decided, and the blog post is where they will be stated.
 */
const EncryptionBetaWaitlistPage = () => {
  useSeo();

  const [form, setForm] = useState<WaitlistFields>({
    name: "",
    email: "",
    company: "",
    extraDetails: "",
    marketingOptIn: false,
  });
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileFailed, setTurnstileFailed] = useState(false);
  const [turnstileReset, setTurnstileReset] = useState(0);
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<FieldErrors<WaitlistField>>({});

  const set = (key: keyof WaitlistFields) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm((f) => ({ ...f, [key]: e.target.value }));
    setErrors((errs) => ({ ...errs, [key]: undefined }));
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    // React clears currentTarget once this handler first awaits.
    const formElement = e.currentTarget;
    setError(null);
    const fieldErrors = validateFields<WaitlistField>({
      name: { value: form.name, required: true },
      email: { value: form.email, required: true, email: true },
    });
    setErrors(fieldErrors);
    if (hasErrors(fieldErrors)) {
      focusFirstInvalid(formElement);
      return;
    }
    if (!turnstileToken) {
      // A failed check already shows its own message, and waiting won't help.
      if (!turnstileFailed) setError(TURNSTILE_PENDING_MESSAGE.en);
      return;
    }

    setLoading(true);
    const result = await submitWaitlist(
      buildWaitlistRequest(form, turnstileToken, getVisitSource()),
    );
    setLoading(false);

    if ("invalidField" in result) {
      // Refused before the spam check, so the token is still unspent.
      setErrors({ [result.invalidField]: getInvalidEmailMessage() });
      focusFirstInvalid(formElement);
      return;
    }
    if ("error" in result) {
      setError(result.error);
      // A token works once, so a retry needs a new one.
      setTurnstileReset((n) => n + 1);
      return;
    }
    setSubmitted(true);
    trackEvent("Form Submit", {
      form: "encryption-beta-waitlist",
      page: window.location.pathname,
    });
  };

  const formError = error ?? (turnstileFailed ? TURNSTILE_FAILED_MESSAGE.en : null);

  return (
    <div className="min-h-screen overflow-x-hidden bg-white">
      <PlatformNavbar />

      <main id="main-content" className="flex flex-col items-center px-5 md:px-8 pt-36 pb-24 w-full">
        <div className="flex flex-col gap-10 w-full max-w-[560px]">

          {/* Header */}
          <div className="flex flex-col gap-3">
            <h1 className="m-0 text-balance font-display font-medium text-[28px] md:text-[36px] leading-[1.15] tracking-[-0.02em] text-zinc-950">
              Join the client-side encryption beta waitlist
            </h1>
            <p className="m-0 font-sans font-normal text-[15px] leading-[1.6] text-zinc-500">
              We'll email you when the beta opens.
            </p>
          </div>

          <div className="h-px w-full bg-black/[0.07]" />

          {submitted ? (
            <FormSuccess title="You're on the waitlist">
              We'll email {form.email} when the beta opens.
            </FormSuccess>
          ) : (
            <form onSubmit={handleSubmit} data-hs-do-not-collect="true" className="flex flex-col gap-6" noValidate>

              <TextField
                label="Full name"
                required
                type="text"
                autoComplete="name"
                maxLength={200}
                value={form.name}
                onChange={set("name")}
                placeholder="Jane Smith"
                error={errors.name}
              />

              <TextField
                label="Work email"
                required
                type="email"
                autoComplete="email"
                maxLength={254}
                value={form.email}
                onChange={set("email")}
                placeholder="jane@acme.com"
                error={errors.email}
              />

              <TextField
                label="Company name"
                type="text"
                autoComplete="organization"
                maxLength={200}
                value={form.company}
                onChange={set("company")}
                placeholder="Acme Inc."
              />

              {/* Honeypot: kept off screen and out of the tab order, so only a
                  bot that fills every input sets it. Its name matches nothing a
                  browser or password manager fills in for a person. */}
              <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
                <label>
                  Extra details
                  <input
                    type="text"
                    name="extraDetails"
                    tabIndex={-1}
                    autoComplete="off"
                    value={form.extraDetails}
                    onChange={set("extraDetails")}
                  />
                </label>
              </div>

              <div className="h-px w-full bg-black/[0.07]" />

              <p className="font-sans font-normal text-[13px] leading-[1.7] text-zinc-500">
                Fil One is committed to protecting your privacy. We'll only use your personal information to administer your account and provide the products and services you requested. From time to time we'd like to contact you about our products and services.
              </p>

              <Checkbox
                checked={form.marketingOptIn}
                onChange={(checked) => setForm((f) => ({ ...f, marketingOptIn: checked }))}
              >
                {WAITLIST_MARKETING_OPT_IN_TEXT}
              </Checkbox>

              <p className="font-sans font-normal text-[12.5px] leading-[1.7] text-zinc-500">
                You can unsubscribe at any time. For more information, review our{" "}
                <a href="/privacy" className="text-zinc-500 underline">Privacy Policy</a>.
                {" "}{WAITLIST_CONSENT_TEXT}
              </p>

              <TurnstileWidget
                action={WAITLIST_TURNSTILE_ACTION}
                onToken={(token) => {
                  setTurnstileToken(token);
                  if (token) setTurnstileFailed(false);
                }}
                onFailure={() => setTurnstileFailed(true)}
                resetSignal={turnstileReset}
              />

              <div className="flex flex-col gap-2">
                <SubmitButton loading={loading}>
                  {loading ? "Joining…" : "Join the waitlist"}
                </SubmitButton>
                {formError && <FormError>{formError}</FormError>}
              </div>

            </form>
          )}

        </div>
      </main>

      <Footer />
    </div>
  );
};

export default EncryptionBetaWaitlistPage;
