import { useState } from "react";
import { ArrowUpRight } from "@phosphor-icons/react";
import { trackEvent } from "@/lib/analytics";
import PlatformNavbar from "@/components/PlatformNavbar";
import Footer from "@/components/Footer";
import FaqAccordion from "@/components/FaqAccordion";
import { TurnstileWidget } from "@/components/TurnstileWidget";
import { useSeo } from "@/hooks/useSeo";
import { useLang } from "@/hooks/useLang";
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
  { label: "Problema con el producto", value: "PRODUCT_ISSUE" },
  { label: "Problema de facturación", value: "BILLING_ISSUE" },
  { label: "Consulta general", value: "GENERAL_INQUIRY" },
  { label: "Solicitud de funcionalidad", value: "FEATURE_REQUEST" },
];

const QUICK_LINKS = [
  { label: "Documentación", sub: "Guías, referencia de API y SDKs", href: "https://docs.filone.com" },
  { label: "Estado", sub: "Estado del sistema y disponibilidad en tiempo real", href: "https://status.filone.com" },
];

const FAQS = [
  {
    q: "¿Puedo hacer público un bucket?",
    a: "Actualmente no se admiten buckets públicos. Para compartir archivos concretos, crea una URL prefirmada en la consola (solo en planes de pago) o con la API de S3. Esto da acceso por tiempo limitado a un objeto específico sin hacer público todo el bucket.",
  },
  {
    q: "¿Hay costes ocultos además del precio de almacenamiento?",
    a: "No. Fil One cobra una tarifa plana por TB almacenado al mes, sin cargos de salida (egress), sin cargos por solicitudes de API y sin penalizaciones por recuperación. Lo que ves es lo que pagas.",
  },
  {
    q: "¿Cómo migro desde Storacha u otro proveedor compatible con S3?",
    a: `Fil One es compatible con S3, así que herramientas como rclone funcionan sin configuración adicional. Apunta rclone a ${S3_ENDPOINT_HOST} con tus credenciales de Fil One y sincroniza tus datos. Si necesitas ayuda con una migración más grande, escríbenos y te guiaremos.`,
  },
  {
    q: "¿Puedo pagar con tokens FIL?",
    a: "Por ahora no. La facturación es en USD. Si pagar en FIL es un requisito imprescindible, ponte en contacto y podemos explorar opciones según tu volumen de almacenamiento.",
  },
];

const SupportBcnES = () => {
  useLang("es");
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
    const fieldErrors = validateFields<Exclude<keyof typeof form, "extraDetails">>(
      {
        firstname: { value: form.firstname, required: true },
        lastname: { value: form.lastname },
        email: { value: form.email, required: true, email: true },
        company: { value: form.company },
        content: { value: form.content, required: true },
        categories: { value: form.categories, required: true, message: "Por favor, selecciona al menos una categoría." },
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
      FORM_PATHS.support,
      // This form has no "other communications" checkbox, so it never opts in.
      buildSupportRequest({ ...form, marketingOptIn: false }, "es", turnstileToken, getVisitSource()),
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
    trackEvent("Form Submit", { form: "support", page: window.location.pathname });
  };

  const formError = error ?? (turnstileFailed ? TURNSTILE_FAILED_MESSAGE.es : null);

  return (
    <div className="min-h-screen overflow-x-hidden bg-white">
      <PlatformNavbar lang="es" supportHref="/lp/es/soporte" contactSalesHref="/lp/es/contacto" />

      <main id="main-content" className="flex flex-col items-center px-5 md:px-8 pt-36 pb-24 w-full">
        <div className="flex flex-col gap-10 w-full max-w-[560px]">

          {/* Header */}
          <div className="flex flex-col gap-3">
            <SectionLabel>Soporte</SectionLabel>
            <h1 className="m-0 font-display font-medium text-[28px] md:text-[36px] leading-[1.15] tracking-[-0.02em] text-zinc-950">
              Obtén ayuda
            </h1>
            <p className="m-0 font-sans font-normal text-[15px] leading-[1.6] text-zinc-500">
              Consulta las preguntas frecuentes o envía una solicitud.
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
              <SectionLabel>Preguntas frecuentes</SectionLabel>
            </div>
            <FaqAccordion items={FAQS} idPrefix="soporte-faq" />
          </div>

          {submitted ? (
            <FormSuccess title="Gracias, nos pondremos en contacto">
              Nuestro equipo revisará tu solicitud y te responderá en breve.
            </FormSuccess>
          ) : (
            <form onSubmit={handleSubmit} data-hs-do-not-collect="true" className="flex flex-col gap-6" noValidate>

              {/* Nombre / Apellido */}
              <div className="grid grid-cols-2 gap-4">
                <TextField label="Nombre" required type="text" maxLength={FORM_MAX_LENGTHS.firstName} value={form.firstname} onChange={set("firstname")} placeholder="Ana" error={errors.firstname} />
                <TextField label="Apellido" type="text" maxLength={FORM_MAX_LENGTHS.lastName} value={form.lastname} onChange={set("lastname")} placeholder="García" />
              </div>

              {/* Correo / Empresa */}
              <div className="grid grid-cols-2 gap-4">
                <TextField label="Correo electrónico" required type="email" maxLength={FORM_MAX_LENGTHS.email} value={form.email} onChange={set("email")} placeholder="ana@empresa.com" error={errors.email} />
                <TextField label="Empresa" type="text" maxLength={FORM_MAX_LENGTHS.company} value={form.company} onChange={set("company")} placeholder="Acme Inc." />
              </div>

              <TextAreaField
                label="Descripción del ticket"
                required
                maxLength={FORM_MAX_LENGTHS.supportDescription}
                value={form.content}
                onChange={set("content")}
                placeholder="Describe tu problema o pregunta…"
                rows={5}
                error={errors.content}
              />

              <CheckboxField
                legend="Categoría"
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

              {/* Aviso de privacidad */}
              <p className="font-sans font-normal text-[13px] leading-[1.7] text-zinc-500">
                Fil One necesita la información de contacto que nos proporcionas para ponerse en contacto contigo sobre nuestros productos y servicios. Puedes darte de baja de estas comunicaciones en cualquier momento. Para más información sobre cómo darte de baja, así como sobre nuestras prácticas de privacidad y nuestro compromiso de proteger tu privacidad, consulta nuestra{" "}
                <a href="/privacy" className="text-zinc-500 underline">Política de privacidad</a>.
                {" "}{FORM_CONSENT_TEXT.es}
              </p>

              {/* Tiempo de respuesta */}
              <div className="flex items-center gap-2.5 rounded-xl border border-black/[0.06] bg-zinc-100 px-4 py-3">
                <div className="h-2 w-2 shrink-0 rounded-full bg-success-500" />
                <p className="m-0 font-sans text-[13.5px] text-zinc-600">
                  Normalmente respondemos en <span className="font-medium text-zinc-950">1 día laborable</span>.
                </p>
              </div>

              {/* Enviar */}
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

export default SupportBcnES;
