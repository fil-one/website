import { useState } from "react";
import { trackCtaClick, trackEvent } from "@/lib/analytics";
import TextLink from "@/components/TextLink";
import PlatformNavbar from "@/components/PlatformNavbar";
import Footer from "@/components/Footer";
import { TurnstileWidget } from "@/components/TurnstileWidget";
import { useSeo } from "@/hooks/useSeo";
import { SectionLabel } from "@/components/LandingPrimitives";
import {
  TextField,
  RadioField,
  Checkbox,
  SubmitButton,
  FormSuccess,
  FormError,
} from "@/components/FormControls";
import {
  FORM_CONSENT_TEXT,
  FORM_MARKETING_OPT_IN_TEXT,
  FORM_MAX_LENGTHS,
} from "@/lib/formContract";
import {
  TURNSTILE_FAILED_MESSAGE,
  TURNSTILE_PENDING_MESSAGE,
  submitForm,
} from "@/lib/formsEndpoint";
import { FORM_PATHS, buildContactSalesRequest, type DataToStore } from "@/lib/formRequests";
import { getVisitSource } from "@/lib/visitSource";
import {
  validateFields,
  hasErrors,
  focusFirstInvalid,
  getInvalidEmailMessage,
  type FieldErrors,
} from "@/lib/formValidation";

/** Partners have their own application; point them there before the sales form. */
const PARTNER_APPLY_HREF = "/partners/apply";

// Values are what the forms endpoint accepts (hyphenated); labels use en dashes.
const DATA_OPTIONS: { value: DataToStore; label: string }[] = [
  { value: "0-1 TB", label: "0–1 TB" },
  { value: "1-10 TB", label: "1–10 TB" },
  { value: "10-100 TB", label: "10–100 TB" },
  { value: "100-500 TB", label: "100–500 TB" },
  { value: "500-1,000 TB", label: "500–1,000 TB" },
  { value: "1+ PB", label: "1+ PB" },
];

type ContactField = "firstname" | "lastname" | "company" | "email" | "dataStorage";

const ContactSales = () => {
  useSeo();

  const [form, setForm] = useState({
    firstname: "",
    lastname: "",
    company: "",
    email: "",
    dataStorage: "",
    extraDetails: "",
    marketingOptIn: false,
  });
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileFailed, setTurnstileFailed] = useState(false);
  const [turnstileReset, setTurnstileReset] = useState(0);
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<FieldErrors<ContactField>>({});

  const set = (key: ContactField | "extraDetails") => (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    setForm((f) => ({ ...f, [key]: e.target.value }));
    setErrors((errs) => ({ ...errs, [key]: undefined }));
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    // React clears currentTarget once this handler first awaits.
    const formElement = e.currentTarget;
    setError(null);
    const fieldErrors = validateFields<ContactField>({
      firstname: { value: form.firstname, required: true },
      lastname: { value: form.lastname, required: true },
      company: { value: form.company, required: true },
      email: { value: form.email, required: true, email: true },
      dataStorage: { value: form.dataStorage, required: true, message: "Please select an option." },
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

    const result = await submitForm(
      FORM_PATHS.contactSales,
      buildContactSalesRequest(form, "en", turnstileToken, getVisitSource()),
      "en",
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
    trackEvent("Form Submit", { form: "contact-sales", page: window.location.pathname });
  };

  const formError = error ?? (turnstileFailed ? TURNSTILE_FAILED_MESSAGE.en : null);

  return (
    <div className="min-h-screen overflow-x-hidden bg-white">
      <PlatformNavbar />

      <main id="main-content" className="flex flex-col items-center px-5 md:px-8 pt-36 pb-24 w-full">
        <div className="flex flex-col gap-10 w-full max-w-[560px]">

          {/* Header */}
          <div className="flex flex-col gap-3">
            <SectionLabel>Contact sales</SectionLabel>
            <h1 className="m-0 font-display font-medium text-[28px] md:text-[36px] leading-[1.15] tracking-[-0.02em] text-zinc-950">
              Talk to our team
            </h1>
            <p className="m-0 font-sans font-normal text-[15px] leading-[1.6] text-zinc-500">
              Tell us about your use case and we'll get back to you shortly.
            </p>
            <TextLink
              href={PARTNER_APPLY_HREF}
              tone="brand"
              arrow
              className="mt-1 self-start"
              onClick={() => trackCtaClick("Apply to the partner program", PARTNER_APPLY_HREF, "secondary")}
            >
              Want to partner with Fil One? Apply here
            </TextLink>
          </div>

          <div className="h-px w-full bg-black/[0.07]" />

          {submitted ? (
            <FormSuccess title="Thanks, we'll be in touch">
              Our team will review your message and get back to you shortly.
            </FormSuccess>
          ) : (
            <form onSubmit={handleSubmit} data-hs-do-not-collect="true" className="flex flex-col gap-6" noValidate>

              {/* First / Last name row */}
              <div className="grid grid-cols-2 gap-4">
                <TextField
                  label="First name"
                  required
                  type="text"
                  maxLength={FORM_MAX_LENGTHS.firstName}
                  value={form.firstname}
                  onChange={set("firstname")}
                  placeholder="Jane"
                  error={errors.firstname}
                />
                <TextField
                  label="Last name"
                  required
                  type="text"
                  maxLength={FORM_MAX_LENGTHS.lastName}
                  value={form.lastname}
                  onChange={set("lastname")}
                  placeholder="Smith"
                  error={errors.lastname}
                />
              </div>

              <TextField
                label="Company name"
                required
                type="text"
                maxLength={FORM_MAX_LENGTHS.company}
                value={form.company}
                onChange={set("company")}
                placeholder="Acme Inc."
                error={errors.company}
              />

              <TextField
                label="Work email"
                required
                type="email"
                maxLength={FORM_MAX_LENGTHS.email}
                value={form.email}
                onChange={set("email")}
                placeholder="jane@acme.com"
                error={errors.email}
              />

              <RadioField
                legend="How much data are you looking to store?"
                name="dataStorage"
                required
                options={DATA_OPTIONS}
                value={form.dataStorage}
                onChange={(value) => {
                  setForm((f) => ({ ...f, dataStorage: value }));
                  setErrors((errs) => ({ ...errs, dataStorage: undefined }));
                }}
                error={errors.dataStorage}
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

              {/* Consent text */}
              <p className="font-sans font-normal text-[13px] leading-[1.7] text-zinc-500">
                Fil One is committed to protecting your privacy. We'll only use your personal information to administer your account and provide the products and services you requested. From time to time we'd like to contact you about our products and services.
              </p>

              <Checkbox
                checked={form.marketingOptIn}
                onChange={(checked) => setForm((f) => ({ ...f, marketingOptIn: checked }))}
              >
                {FORM_MARKETING_OPT_IN_TEXT.en}
              </Checkbox>

              <p className="font-sans font-normal text-[12.5px] leading-[1.7] text-zinc-500">
                You can unsubscribe at any time. For more information, review our{" "}
                <a href="/privacy" className="text-zinc-500 underline">Privacy Policy</a>.
                {" "}{FORM_CONSENT_TEXT.en}
              </p>

              <TurnstileWidget
                action={FORM_PATHS.contactSales}
                onToken={(token) => {
                  setTurnstileToken(token);
                  if (token) setTurnstileFailed(false);
                }}
                onFailure={() => setTurnstileFailed(true)}
                resetSignal={turnstileReset}
              />

              {/* Submit */}
              <div className="flex flex-col gap-2 pt-1">
                <SubmitButton loading={loading}>
                  {loading ? "Submitting…" : "Submit"}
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

export default ContactSales;
