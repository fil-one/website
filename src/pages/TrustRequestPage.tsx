import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ArrowLeft } from "@phosphor-icons/react";
import { trackEvent } from "@/lib/analytics";
import PlatformNavbar from "@/components/PlatformNavbar";
import Footer from "@/components/Footer";
import Icon from "@/components/Icon";
import TextLink from "@/components/TextLink";
import { TurnstileWidget } from "@/components/TurnstileWidget";
import { useSeo } from "@/hooks/useSeo";
import {
  TextField,
  TextAreaField,
  CheckboxField,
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
import { FORM_PATHS, buildTrustRequestRequest } from "@/lib/formRequests";
import { getVisitSource } from "@/lib/visitSource";
import {
  validateFields,
  hasErrors,
  focusFirstInvalid,
  getInvalidEmailMessage,
  type FieldErrors,
} from "@/lib/formValidation";
import { TRUST_DOCUMENTS } from "@/lib/trustDocuments";

type RequestField = "firstname" | "lastname" | "company" | "email" | "documents";

const TrustRequestPage = () => {
  useSeo();
  const [params] = useSearchParams();

  const [form, setForm] = useState(() => {
    const preselected = params.get("doc");
    return {
      firstname: "",
      lastname: "",
      company: "",
      email: "",
      documents: TRUST_DOCUMENTS.some((d) => d.value === preselected) ? [preselected as string] : [],
      note: "",
      extraDetails: "",
      marketingOptIn: false,
    };
  });
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileFailed, setTurnstileFailed] = useState(false);
  const [turnstileReset, setTurnstileReset] = useState(0);
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<FieldErrors<RequestField>>({});

  const set = (key: Exclude<RequestField, "documents"> | "note" | "extraDetails") => (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    setForm((f) => ({ ...f, [key]: e.target.value }));
    setErrors((errs) => ({ ...errs, [key]: undefined }));
  };

  const toggleDocument = (value: string) => {
    setForm((f) => ({
      ...f,
      documents: f.documents.includes(value) ? f.documents.filter((d) => d !== value) : [...f.documents, value],
    }));
    setErrors((errs) => ({ ...errs, documents: undefined }));
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    // React clears currentTarget once this handler first awaits.
    const formElement = e.currentTarget;
    setError(null);
    const fieldErrors = validateFields<RequestField>({
      firstname: { value: form.firstname, required: true },
      lastname: { value: form.lastname, required: true },
      company: { value: form.company, required: true },
      email: { value: form.email, required: true, email: true },
      documents: {
        value: form.documents.join(";"),
        required: true,
        message: "Select at least one document.",
      },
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
      FORM_PATHS.trustRequest,
      buildTrustRequestRequest(form, turnstileToken, getVisitSource()),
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
    trackEvent("Form Submit", { form: "trust-request", page: window.location.pathname });
  };

  const formError = error ?? (turnstileFailed ? TURNSTILE_FAILED_MESSAGE.en : null);

  return (
    <div className="min-h-screen overflow-x-hidden bg-white">
      <PlatformNavbar />

      <main id="main-content" className="flex flex-col items-center px-5 md:px-8 pt-36 pb-24 w-full">
        <div className="flex flex-col gap-10 w-full max-w-[560px]">

          {/* Header */}
          <div className="flex flex-col gap-3">
            <a
              href="/trust"
              className="mb-3 inline-flex w-fit items-center gap-1.5 font-sans text-body-sm text-zinc-500 no-underline transition-colors hover:text-zinc-950"
            >
              <Icon icon={ArrowLeft} size={14} />
              Trust center
            </a>
            <h1 className="m-0 font-display font-medium text-[28px] md:text-[36px] leading-[1.15] tracking-[-0.02em] text-zinc-950">
              Request security documents
            </h1>
            <p className="m-0 font-sans font-normal text-[15px] leading-[1.6] text-zinc-500">
              Tell us what your review needs and we'll send it to your work email.
            </p>
          </div>

          <div className="h-px w-full bg-black/[0.07]" />

          {submitted ? (
            <FormSuccess
              title="Thanks, we've got your request"
              action={<TextLink href="/trust" tone="brand" arrow>Back to the trust center</TextLink>}
            >
              {/* TODO(confirm before publishing): the response window with whoever owns these requests. */}
              We'll send your documents to {form.email} within a few business days.
            </FormSuccess>
          ) : (
            <form onSubmit={handleSubmit} data-hs-do-not-collect="true" className="flex flex-col gap-6" noValidate>

              <CheckboxField
                legend="Which documents do you need?"
                required
                options={TRUST_DOCUMENTS}
                values={form.documents}
                onToggle={toggleDocument}
                error={errors.documents}
              />

              <div className="h-px w-full bg-black/[0.07]" />

              <div className="grid grid-cols-2 gap-4">
                <TextField
                  label="First name"
                  required
                  type="text"
                  autoComplete="given-name"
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
                  autoComplete="family-name"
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
                autoComplete="organization"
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
                autoComplete="email"
                maxLength={FORM_MAX_LENGTHS.email}
                value={form.email}
                onChange={set("email")}
                placeholder="jane@acme.com"
                error={errors.email}
              />

              <TextAreaField
                label="Anything else we should know?"
                rows={4}
                maxLength={FORM_MAX_LENGTHS.longAnswer}
                value={form.note}
                onChange={set("note")}
                placeholder="For example, your company's legal entity name"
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
                action={FORM_PATHS.trustRequest}
                onToken={(token) => {
                  setTurnstileToken(token);
                  if (token) setTurnstileFailed(false);
                }}
                onFailure={() => setTurnstileFailed(true)}
                resetSignal={turnstileReset}
              />

              <div className="flex flex-col gap-2 pt-1">
                <SubmitButton loading={loading}>
                  {loading ? "Submitting…" : "Request documents"}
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

export default TrustRequestPage;
