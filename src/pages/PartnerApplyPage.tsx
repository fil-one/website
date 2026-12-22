import { useState } from "react";
import { trackEvent } from "@/lib/analytics";
import PlatformNavbar from "@/components/PlatformNavbar";
import Footer from "@/components/Footer";
import { TurnstileWidget } from "@/components/TurnstileWidget";
import { useSeo } from "@/hooks/useSeo";
import { SectionLabel } from "@/components/LandingPrimitives";
import {
  TextField,
  TextAreaField,
  SelectField,
  RadioCardField,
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
import { FORM_PATHS, buildPartnerApplyRequest, type PartnerType } from "@/lib/formRequests";
import { getVisitSource } from "@/lib/visitSource";
import {
  validateFields,
  hasErrors,
  focusFirstInvalid,
  getInvalidEmailMessage,
  type FieldErrors,
} from "@/lib/formValidation";

// Values are the partner types the forms endpoint accepts.
const PARTNER_TYPES: { value: PartnerType; label: string; sub: string }[] = [
  { value: "channel", label: "Channel partner", sub: "You sell technology solutions to customers and want to add cloud storage to your portfolio." },
  { value: "technology", label: "Technology partner", sub: "You build software and want to integrate storage directly into your product." },
  { value: "msp", label: "Managed service provider (MSP)", sub: "You manage infrastructure, backup, or data services on behalf of clients." },
];

type PartnerField = "firstname" | "lastname" | "email" | "company" | "partnerType";

const COMPANY_SIZES = ["1-10 employees", "11-50 employees", "51-200 employees", "201-1,000 employees", "1,000+ employees"];

const PartnerApplyPage = () => {
  useSeo();

  const [form, setForm] = useState({
    firstname: "",
    lastname: "",
    company: "",
    email: "",
    jobtitle: "",
    partnerType: "",
    companySize: "",
    companyWebsite: "",
    message: "",
    extraDetails: "",
    marketingOptIn: false,
  });
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileFailed, setTurnstileFailed] = useState(false);
  const [turnstileReset, setTurnstileReset] = useState(0);
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<FieldErrors<PartnerField>>({});

  const set = (key: keyof typeof form) => (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => {
    setForm((f) => ({ ...f, [key]: e.target.value }));
    setErrors((errs) => ({ ...errs, [key]: undefined }));
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    // React clears currentTarget once this handler first awaits.
    const formElement = e.currentTarget;
    setError(null);
    const fieldErrors = validateFields<PartnerField>({
      firstname: { value: form.firstname, required: true },
      lastname: { value: form.lastname, required: true },
      email: { value: form.email, required: true, email: true },
      company: { value: form.company, required: true },
      partnerType: { value: form.partnerType, required: true, message: "Please select a partner type." },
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
      FORM_PATHS.partnerApply,
      buildPartnerApplyRequest(form, turnstileToken, getVisitSource()),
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
    trackEvent("Form Submit", { form: "partner-apply", page: window.location.pathname });
  };

  const formError = error ?? (turnstileFailed ? TURNSTILE_FAILED_MESSAGE.en : null);

  return (
    <div className="min-h-screen overflow-x-hidden bg-white">
      <PlatformNavbar />

      <main id="main-content" className="flex flex-col items-center px-5 md:px-8 pt-36 pb-24 w-full">
        <div className="flex flex-col gap-10 w-full max-w-[560px]">

          {/* Header */}
          <div className="flex flex-col gap-3">
            <SectionLabel>Partner application</SectionLabel>
            <h1 className="m-0 font-display font-medium text-[28px] md:text-[36px] leading-[1.15] tracking-[-0.02em] text-zinc-950">
              Apply to partner with Fil One
            </h1>
            <p className="m-0 font-sans font-normal text-[15px] leading-[1.6] text-zinc-500">
              Tell us about your business and the role that fits. Our partner team will get back to you shortly.
            </p>
          </div>

          <div className="h-px w-full bg-black/[0.07]" />

          {submitted ? (
            <FormSuccess
              title="Thanks, we'll be in touch"
              align="center"
              action={<a href="/partners" className="btn-secondary">Back to Partners</a>}
            >
              We'll review your application and reach out within 2 business days.
            </FormSuccess>
          ) : (
            <form onSubmit={handleSubmit} data-hs-do-not-collect="true" className="flex flex-col gap-6" noValidate>

              {/* Name row */}
              <div className="grid grid-cols-2 gap-4">
                <TextField label="First name" required type="text" placeholder="Jane" maxLength={FORM_MAX_LENGTHS.firstName} value={form.firstname} onChange={set("firstname")} error={errors.firstname} />
                <TextField label="Last name" required type="text" placeholder="Smith" maxLength={FORM_MAX_LENGTHS.lastName} value={form.lastname} onChange={set("lastname")} error={errors.lastname} />
              </div>

              <TextField label="Work email" required type="email" placeholder="jane@acme.com" maxLength={FORM_MAX_LENGTHS.email} value={form.email} onChange={set("email")} error={errors.email} />

              <div className="grid grid-cols-2 gap-4">
                <TextField label="Company name" required type="text" placeholder="Acme Inc." maxLength={FORM_MAX_LENGTHS.company} value={form.company} onChange={set("company")} error={errors.company} />
                <TextField label="Job title" type="text" placeholder="VP Partnerships" maxLength={FORM_MAX_LENGTHS.jobTitle} value={form.jobtitle} onChange={set("jobtitle")} />
              </div>

              <TextField label="Company website" type="url" placeholder="https://acme.com" maxLength={FORM_MAX_LENGTHS.companyWebsite} value={form.companyWebsite} onChange={set("companyWebsite")} />

              <RadioCardField
                legend="Partner type"
                name="partnerType"
                required
                options={PARTNER_TYPES}
                value={form.partnerType}
                onChange={(value) => {
                  setForm((f) => ({ ...f, partnerType: value }));
                  setErrors((errs) => ({ ...errs, partnerType: undefined }));
                }}
                error={errors.partnerType}
              />

              <SelectField label="Company size" value={form.companySize} onChange={set("companySize")}>
                <option value="">Select…</option>
                {COMPANY_SIZES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </SelectField>

              <TextAreaField
                label="Tell us about your business"
                maxLength={FORM_MAX_LENGTHS.longAnswer}
                value={form.message}
                onChange={set("message")}
                placeholder="What do you do, who are your customers, and what makes this a good fit?"
                className="min-h-[110px]"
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

              <Checkbox checked={form.marketingOptIn} onChange={(checked) => setForm((f) => ({ ...f, marketingOptIn: checked }))}>
                {FORM_MARKETING_OPT_IN_TEXT.en}
              </Checkbox>

              <p className="font-sans font-normal text-[12.5px] leading-[1.7] text-zinc-500">
                You can unsubscribe at any time. For more information, review our{" "}
                <a href="/privacy" className="text-zinc-500 underline">Privacy Policy</a>.
                {" "}{FORM_CONSENT_TEXT.en}
              </p>

              <TurnstileWidget
                action={FORM_PATHS.partnerApply}
                onToken={(token) => {
                  setTurnstileToken(token);
                  if (token) setTurnstileFailed(false);
                }}
                onFailure={() => setTurnstileFailed(true)}
                resetSignal={turnstileReset}
              />

              {formError && <FormError>{formError}</FormError>}

              <SubmitButton loading={loading}>
                {loading ? "Submitting…" : "Submit application"}
              </SubmitButton>
            </form>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
};

export default PartnerApplyPage;
