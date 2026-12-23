import { useState } from "react";
import { ArrowUpRight } from "@phosphor-icons/react";
import { trackEvent } from "@/lib/analytics";
import PlatformNavbar from "@/components/PlatformNavbar";
import Footer from "@/components/Footer";
import FaqAccordion from "@/components/FaqAccordion";
import { TurnstileWidget } from "@/components/TurnstileWidget";
import { useSeo } from "@/hooks/useSeo";
import { SectionLabel } from "@/components/LandingPrimitives";
import {
  TextField,
  TextAreaField,
  CheckboxField,
  SubmitButton,
  FormSuccess,
  FormError,
} from "@/components/FormControls";
import { FORM_CONSENT_TEXT, FORM_MAX_LENGTHS } from "@/lib/formContract";
import {
  TURNSTILE_FAILED_MESSAGE,
  TURNSTILE_PENDING_MESSAGE,
  submitForm,
} from "@/lib/formsEndpoint";
import { FORM_PATHS, buildSupportRequest, type SupportCategory } from "@/lib/formRequests";
import { getVisitSource } from "@/lib/visitSource";
import {
  validateFields,
  hasErrors,
  focusFirstInvalid,
  getInvalidEmailMessage,
  type FieldErrors,
} from "@/lib/formValidation";
import { S3_ENDPOINT_HOST } from "@/lib/s3-endpoint";

const CATEGORY_OPTIONS: { label: string; value: SupportCategory }[] = [
  { label: "Product issue", value: "PRODUCT_ISSUE" },
  { label: "Billing issue", value: "BILLING_ISSUE" },
  { label: "General inquiry", value: "GENERAL_INQUIRY" },
  { label: "Feature request", value: "FEATURE_REQUEST" },
];

const QUICK_LINKS = [
  { label: "Documentation", sub: "Guides, API reference & SDKs", href: "https://docs.filone.com" },
  { label: "Status", sub: "Live system & uptime status", href: "https://status.filone.com" },
];

const FAQS = [
  {
    q: "Can I make a bucket public?",
    a: "Public buckets are not currently supported. To share individual files, create a presigned URL in the console (paid plans only) or with the S3 API. This gives time-limited access to a specific object without making the entire bucket public.",
  },
  {
    q: "Are there any hidden fees on top of the storage price?",
    a: "No. Fil One charges a flat rate per TB stored per month with no egress penalties, no API request charges, and no retrieval penalties. What you see is what you pay.",
  },
  {
    q: "How do I migrate from Storacha or another S3-compatible provider?",
    a: `Fil One is S3-compatible, so tools like rclone work out of the box. Point rclone at ${S3_ENDPOINT_HOST} with your Fil One credentials and sync your data across. If you need help with a larger migration, reach out and we'll guide you through it.`,
  },
  {
    q: "Can I pay with FIL tokens?",
    a: "Not currently. Billing is in USD. If paying in FIL is a hard requirement, get in touch and we can explore options depending on your storage volume.",
  },
];

const Support = () => {
  useSeo();

  const [form, setForm] = useState({
    firstname: "",
    lastname: "",
    email: "",
    company: "",
    content: "",
    categories: [] as string[],
    extraDetails: "",
  });
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileFailed, setTurnstileFailed] = useState(false);
  const [turnstileReset, setTurnstileReset] = useState(0);
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<FieldErrors<keyof typeof form>>({});

  const set = (key: keyof Omit<typeof form, "categories">) => (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    setForm((f) => ({ ...f, [key]: e.target.value }));
    setErrors((errs) => ({ ...errs, [key]: undefined }));
  };

  const toggleCategory = (value: string) => {
    setErrors((errs) => ({ ...errs, categories: undefined }));
    setForm((f) => ({
      ...f,
      categories: f.categories.includes(value)
        ? f.categories.filter((c) => c !== value)
        : [...f.categories, value],
    }));
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    // React clears currentTarget once this handler first awaits.
    const formElement = e.currentTarget;
    setError(null);
    const fieldErrors = validateFields<Exclude<keyof typeof form, "extraDetails">>({
      firstname: { value: form.firstname, required: true },
      lastname: { value: form.lastname },
      email: { value: form.email, required: true, email: true },
      company: { value: form.company },
      content: { value: form.content, required: true },
      categories: { value: form.categories, required: true, message: "Please select at least one category." },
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
      FORM_PATHS.support,
      // This form has no "other communications" checkbox, so it never opts in.
      buildSupportRequest({ ...form, marketingOptIn: false }, "en", turnstileToken, getVisitSource()),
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
    trackEvent("Form Submit", { form: "support", page: window.location.pathname });
  };

  const formError = error ?? (turnstileFailed ? TURNSTILE_FAILED_MESSAGE.en : null);

  return (
    <div className="min-h-screen overflow-x-hidden bg-white">
      <PlatformNavbar />

      <main id="main-content" className="flex flex-col items-center px-5 md:px-8 pt-36 pb-24 w-full">
        <div className="flex flex-col gap-10 w-full max-w-[560px]">

          {/* Header */}
          <div className="flex flex-col gap-3">
            <SectionLabel>Support</SectionLabel>
            <h1 className="m-0 font-display font-medium text-[28px] md:text-[36px] leading-[1.15] tracking-[-0.02em] text-zinc-950">
              Get help
            </h1>
            <p className="m-0 font-sans font-normal text-[15px] leading-[1.6] text-zinc-500">
              Browse common questions below or submit a request.
            </p>
          </div>

          {/* Quick links */}
          <div className="grid grid-cols-2 gap-3">
            {QUICK_LINKS.map(({ label, sub, href }) => (
              <a
                key={label}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="flex flex-col gap-1 rounded-xl border border-black/[0.08] p-4 no-underline transition-colors hover:bg-black/[0.02]"
              >
                <div className="flex items-center gap-1">
                  <span className="font-sans font-medium text-[14px] text-zinc-950">
                    {label}
                  </span>
                  <ArrowUpRight size={13} className="text-zinc-600" />
                </div>
                <span className="font-sans text-[12.5px] text-zinc-500">
                  {sub}
                </span>
              </a>
            ))}
          </div>

          {/* FAQ */}
          <div className="flex flex-col">
            <div className="mb-4">
              <SectionLabel>Common questions</SectionLabel>
            </div>
            <FaqAccordion items={FAQS} idPrefix="support-faq" />
          </div>

          {submitted ? (
            <FormSuccess title="Thanks, we'll be in touch">
              Our team will review your request and get back to you shortly.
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
                  type="text"
                  maxLength={FORM_MAX_LENGTHS.lastName}
                  value={form.lastname}
                  onChange={set("lastname")}
                  placeholder="Smith"
                />
              </div>

              {/* Email / Company row */}
              <div className="grid grid-cols-2 gap-4">
                <TextField
                  label="Email"
                  required
                  type="email"
                  maxLength={FORM_MAX_LENGTHS.email}
                  value={form.email}
                  onChange={set("email")}
                  placeholder="jane@acme.com"
                  error={errors.email}
                />
                <TextField
                  label="Company name"
                  type="text"
                  maxLength={FORM_MAX_LENGTHS.company}
                  value={form.company}
                  onChange={set("company")}
                  placeholder="Acme Inc."
                />
              </div>

              <TextAreaField
                label="Ticket description"
                required
                maxLength={FORM_MAX_LENGTHS.supportDescription}
                value={form.content}
                onChange={set("content")}
                placeholder="Describe your issue or question…"
                rows={5}
                error={errors.content}
              />

              <CheckboxField
                legend="Category"
                required
                options={CATEGORY_OPTIONS}
                values={form.categories}
                onToggle={toggleCategory}
                error={errors.categories}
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

              {/* Disclaimer */}
              <p className="font-sans font-normal text-[13px] leading-[1.7] text-zinc-500">
                Fil One needs the contact information you provide to us to contact you about our products and services. You may unsubscribe from these communications at any time. For information on how to unsubscribe, as well as our privacy practices and commitment to protecting your privacy, please review our{" "}
                <a href="/privacy" className="text-zinc-500 underline">Privacy Policy</a>.
                {" "}{FORM_CONSENT_TEXT.en}
              </p>

              {/* Response time */}
              <div className="flex items-center gap-2.5 rounded-xl border border-black/[0.06] bg-zinc-100 px-4 py-3">
                <div className="h-2 w-2 shrink-0 rounded-full bg-success-500" />
                <p className="m-0 font-sans text-[13.5px] text-zinc-600">
                  We typically respond within <span className="font-medium text-zinc-950">1 business day</span>.
                </p>
              </div>

              {/* Submit */}
              <TurnstileWidget
                action={FORM_PATHS.support}
                onToken={(token) => {
                  setTurnstileToken(token);
                  if (token) setTurnstileFailed(false);
                }}
                onFailure={() => setTurnstileFailed(true)}
                resetSignal={turnstileReset}
              />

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

export default Support;
