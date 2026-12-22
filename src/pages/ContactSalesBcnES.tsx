import { useState } from "react";
import { trackEvent } from "@/lib/analytics";
import PlatformNavbar from "@/components/PlatformNavbar";
import Footer from "@/components/Footer";
import { TurnstileWidget } from "@/components/TurnstileWidget";
import { useSeo } from "@/hooks/useSeo";
import { useLang } from "@/hooks/useLang";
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

// Values are what the forms endpoint accepts (hyphenated); labels use en dashes.
const DATA_OPTIONS: { value: DataToStore; label: string }[] = [
  { value: "0-1 TB", label: "0–1 TB" },
  { value: "1-10 TB", label: "1–10 TB" },
  { value: "10-100 TB", label: "10–100 TB" },
  { value: "100-500 TB", label: "100–500 TB" },
  { value: "500-1,000 TB", label: "500–1.000 TB" },
  { value: "1+ PB", label: "1+ PB" },
];

type ContactField = "firstname" | "lastname" | "company" | "email" | "dataStorage";

const ContactSalesBcnES = () => {
  useLang("es");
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
    const fieldErrors = validateFields<ContactField>(
      {
        firstname: { value: form.firstname, required: true },
        lastname: { value: form.lastname, required: true },
        company: { value: form.company, required: true },
        email: { value: form.email, required: true, email: true },
        dataStorage: { value: form.dataStorage, required: true, message: "Por favor, selecciona una opción." },
      },
      "es",
    );
    setErrors(fieldErrors);
    if (hasErrors(fieldErrors)) {
      focusFirstInvalid(formElement);
      return;
    }
    if (!turnstileToken) {
      // A failed check already shows its own message, and waiting won't help.
      if (!turnstileFailed) setError(TURNSTILE_PENDING_MESSAGE.es);
      return;
    }
    setLoading(true);

    const result = await submitForm(
      FORM_PATHS.contactSales,
      buildContactSalesRequest(form, "es", turnstileToken, getVisitSource()),
      "es",
    );

    setLoading(false);
    if ("invalidField" in result) {
      // Refused before the spam check, so the token is still unspent.
      setErrors({ [result.invalidField]: getInvalidEmailMessage("es") });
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

  const formError = error ?? (turnstileFailed ? TURNSTILE_FAILED_MESSAGE.es : null);

  return (
    <div className="min-h-screen overflow-x-hidden bg-white">
      <PlatformNavbar lang="es" supportHref="/lp/es/soporte" contactSalesHref="/lp/es/contacto" />

      <main id="main-content" className="flex flex-col items-center px-5 md:px-8 pt-36 pb-24 w-full">
        <div className="flex flex-col gap-10 w-full max-w-[560px]">

          {/* Header */}
          <div className="flex flex-col gap-3">
            <SectionLabel>Contactar con ventas</SectionLabel>
            <h1 className="m-0 font-display font-medium text-[28px] md:text-[36px] leading-[1.15] tracking-[-0.02em] text-zinc-950">
              Habla con nuestro equipo
            </h1>
            <p className="m-0 font-sans font-normal text-[15px] leading-[1.6] text-zinc-500">
              Cuéntanos sobre tu caso de uso y nos pondremos en contacto contigo pronto.
            </p>
          </div>

          <div className="h-px w-full bg-black/[0.07]" />

          {submitted ? (
            <FormSuccess title="Gracias, nos pondremos en contacto">
              Nuestro equipo revisará tu mensaje y te responderá en breve.
            </FormSuccess>
          ) : (
            <form onSubmit={handleSubmit} data-hs-do-not-collect="true" className="flex flex-col gap-6" noValidate>

              <div className="grid grid-cols-2 gap-4">
                <TextField
                  label="Nombre"
                  required
                  type="text"
                  maxLength={FORM_MAX_LENGTHS.firstName}
                  value={form.firstname}
                  onChange={set("firstname")}
                  placeholder="Ana"
                  error={errors.firstname}
                />
                <TextField
                  label="Apellido"
                  required
                  type="text"
                  maxLength={FORM_MAX_LENGTHS.lastName}
                  value={form.lastname}
                  onChange={set("lastname")}
                  placeholder="García"
                  error={errors.lastname}
                />
              </div>

              <TextField
                label="Empresa"
                required
                type="text"
                maxLength={FORM_MAX_LENGTHS.company}
                value={form.company}
                onChange={set("company")}
                placeholder="Acme Inc."
                error={errors.company}
              />

              <TextField
                label="Correo de trabajo"
                required
                type="email"
                maxLength={FORM_MAX_LENGTHS.email}
                value={form.email}
                onChange={set("email")}
                placeholder="ana@empresa.com"
                error={errors.email}
              />

              <RadioField
                legend="¿Cuántos datos quieres almacenar?"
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

              <p className="font-sans font-normal text-[13px] leading-[1.7] text-zinc-500">
                Fil One se compromete a proteger tu privacidad. Solo utilizaremos tu información personal para administrar tu cuenta y proporcionarte los productos y servicios que hayas solicitado. De vez en cuando, nos gustaría ponernos en contacto contigo sobre nuestros productos y servicios.
              </p>

              <Checkbox
                checked={form.marketingOptIn}
                onChange={(checked) => setForm((f) => ({ ...f, marketingOptIn: checked }))}
              >
                {FORM_MARKETING_OPT_IN_TEXT.es}
              </Checkbox>

              <p className="font-sans font-normal text-[12.5px] leading-[1.7] text-zinc-500">
                Puedes darte de baja en cualquier momento. Para más información, consulta nuestra{" "}
                <a href="/privacy" className="text-zinc-500 underline">Política de privacidad</a>.
                {" "}{FORM_CONSENT_TEXT.es}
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

              <div className="flex flex-col gap-2 pt-1">
                <SubmitButton loading={loading}>
                  {loading ? "Enviando…" : "Enviar"}
                </SubmitButton>
                {formError && <FormError>{formError}</FormError>}
              </div>

            </form>
          )}

        </div>
      </main>

      <Footer lang="es" supportHref="/lp/es/soporte" contactSalesHref="/lp/es/contacto" />
    </div>
  );
};

export default ContactSalesBcnES;
