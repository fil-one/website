import { useEffect, useState, isValidElement, type ReactNode } from "react";
import { CaretDown } from "@phosphor-icons/react";
import { useInView } from "@/hooks/useInView";
import JsonLd from "@/components/JsonLd";
import SectionHeader from "@/components/SectionHeader";
import TextLink from "@/components/TextLink";
import { SectionHeading, SectionLabel } from "@/components/LandingPrimitives";
import { trackEvent, trackDocsClick } from "@/lib/analytics";
import { PRICE_DISPLAY, MONTHLY_MINIMUM_DISPLAY } from "@/lib/pricing";
import { consoleOrigin } from "@/lib/console-url";
import { S3_ENDPOINT_HOST } from "@/lib/s3-endpoint";

export interface FaqItem {
  question: string;
  answer: ReactNode;
  /** Anchor id, so a link elsewhere on the site can open this question. */
  id?: string;
}

const faqs: FaqItem[] = [
  {
    question: "Is Fil One compatible with my existing tools?",
    answer: (
      <div className="flex flex-col gap-3 pb-5" style={{ fontFamily: "'Funnel Sans', 'Funnel Sans Fallback', sans-serif", fontWeight: 400, fontSize: 14, lineHeight: "1.65", color: "#71717A" }}>
        <p>Fil One speaks the S3 API, so you keep the SDK and CLI you already use. Point it at your region's endpoint, switch on path-style addressing, and authenticate with a Fil One access key. Everyday object work behaves the way your code expects: put, get, head, list, delete, presigned URLs, and multipart upload from your own SDK.</p>
        <p>Buckets are private by default. For the operation-by-operation detail, including the calls that differ between regions, see the S3 compatibility reference in the docs.</p>
        <p>Read <a href="https://docs.filone.com" target="_blank" rel="noopener noreferrer" className="faq-link" onClick={() => trackDocsClick("https://docs.filone.com")}>Fil One docs</a>, <a href={consoleOrigin()} target="_blank" rel="noopener noreferrer" className="faq-link">access the app</a> to get started with no code required, or <a href="/contact-sales" className="faq-link">talk to someone on our team</a> to get started.</p>
      </div>
    ),
  },
  {
    question: "How does Fil One approach security and compliance?",
    answer: (
      <div className="flex flex-col gap-3 pb-5" style={{ fontFamily: "'Funnel Sans', 'Funnel Sans Fallback', sans-serif", fontWeight: 400, fontSize: 14, lineHeight: "1.65", color: "#71717A" }}>
        <p>Objects are encrypted at rest by the storage gateway using AES256 (SSE-S3), and every request runs over TLS. It is on by default with nothing to configure. Keys are held by the regional storage operator that fulfills your bucket's region, so if your policy requires you to hold the keys yourself, encrypt client-side before upload with the standard S3 tooling and Fil One stores the ciphertext. Our services are delivered through top-tier data centers that are certified to ISO 27001, SOC 2, and PCI DSS standards. Reach out to <a href="mailto:security@filone.com" className="faq-link">security@filone.com</a> for compliance documentation or any other security questions.</p>
      </div>
    ),
  },
  {
    question: "How do I migrate from AWS S3?",
    answer: (
      <div className="flex flex-col gap-3 pb-5" style={{ fontFamily: "'Funnel Sans', 'Funnel Sans Fallback', sans-serif", fontWeight: 400, fontSize: 14, lineHeight: "1.65", color: "#71717A" }}>
        <p>After you create an account and provision your first bucket, migrating to Fil One is straightforward with our S3-compatible interface. Integrate directly into your codebase with any S3-compatible SDK, or migrate your data with a single AWS CLI command.</p>
        <p>Enterprise teams who want more hands-on support can work directly with our team through every step of migration. Reach out at <a href="mailto:sales@filone.com" className="faq-link">sales@filone.com</a> to get started.</p>
      </div>
    ),
  },
  {
    question: "What counts as egress?",
    answer:
      "Egress is any data transferred out of your bucket: to the internet, to another cloud, or to your own servers. On a paid plan there is no egress charge, subject to reasonable use, and there are no per-request charges either. The 30-day trial includes 2 TB of egress. Upgrade to a paid plan to keep downloading after that.",
  },
  {
    id: "reasonable-use",
    question: "What does reasonable use mean?",
    answer:
      "Training reads, restores, full scans and rehydration are what the storage is for, and they fall well within reasonable use. The reasonable-use policy covers cases object storage is not designed for: CDN-like use cases, where egress runs at many times the amount stored, month after month. For those, the standard setup is to put a CDN in front of the Fil One bucket, using Fil One as the CDN origin. If a workload is heading toward that pattern, we will contact you first. Storage on a cross-connect in your own facility never touches the internet, so the policy does not apply there.",
  },
  {
    question: "How is my bill calculated, and is there a minimum charge?",
    answer:
      `Billing is ${PRICE_DISPLAY} per TB stored per month, with no fees for egress or API operations, subject to a ${MONTHLY_MINIMUM_DISPLAY} monthly minimum. Store under 1 TB and you pay the minimum; store more and you pay per TB for what you use.`,
  },
  {
    question: "Do you offer annual or reserved capacity plans?",
    answer: (
      <div className="flex flex-col gap-3 pb-5" style={{ fontFamily: "'Funnel Sans', 'Funnel Sans Fallback', sans-serif", fontWeight: 400, fontSize: 14, lineHeight: "1.65", color: "#71717A" }}>
        <p>Yes. Teams with predictable storage needs can talk to us about multi-year committed capacity. <a href="/contact-sales" className="faq-link">Talk to sales</a> and we will put a quote together.</p>
      </div>
    ),
  },
  {
    question: "Where is my data stored?",
    answer: (
      <div className="flex flex-col gap-3 pb-5" style={{ fontFamily: "'Funnel Sans', 'Funnel Sans Fallback', sans-serif", fontWeight: 400, fontSize: 14, lineHeight: "1.65", color: "#71717A" }}>
        <p>You choose when you create the bucket: Europe (France) or US East (Michigan), with more regions on the way. A bucket's region is fixed at creation, so data written there stays there. Each region has its own endpoint, and an access key is scoped to a single region.</p>
        <p>Running a GPU cloud? We can also install storage directly inside your own data center. <a href="/host" className="faq-link">Host a zone</a>.</p>
      </div>
    ),
  },
  {
    question: "Can I make a bucket public?",
    answer:
      "Public buckets are not currently supported. To share individual files, create a presigned URL in the console (paid plans only) or with the S3 API. This gives time-limited access to a specific object without making the entire bucket public.",
  },
  {
    question: "How do I migrate from Storacha or another S3-compatible provider?",
    answer:
      `Fil One is S3-compatible, so tools like rclone work out of the box. Point rclone at ${S3_ENDPOINT_HOST} with your Fil One credentials and sync your data across. If you need help with a larger migration, reach out and we'll guide you through it.`,
  },
  {
    question: "Can I pay with FIL tokens?",
    answer: (
      <div className="flex flex-col gap-3 pb-5" style={{ fontFamily: "'Funnel Sans', 'Funnel Sans Fallback', sans-serif", fontWeight: 400, fontSize: 14, lineHeight: "1.65", color: "#71717A" }}>
        <p>Not currently. Billing is in USD. If paying in FIL is a hard requirement, <a href="/contact-sales" className="faq-link">get in touch</a> and we can explore options depending on your storage volume.</p>
      </div>
    ),
  },
];

/**
 * Flatten a string | ReactNode answer to plain text for the JSON-LD
 * acceptedAnswer. Previously ReactNode answers fell back to the *question*,
 * so those FAQPage entries emitted the question as its own answer.
 */
function answerToText(node: ReactNode): string {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(answerToText).join(" ");
  if (isValidElement(node)) return answerToText((node.props as { children?: ReactNode }).children);
  return "";
}

const buildFaqSchema = (items: FaqItem[]) => ({
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: items.map((faq) => ({
    "@type": "Question",
    name: faq.question,
    acceptedAnswer: {
      "@type": "Answer",
      text: (typeof faq.answer === "string" ? faq.answer : answerToText(faq.answer))
        .replace(/\s+/g, " ")
        .trim(),
    },
  })),
});

interface FaqSectionProps {
  include?: string[]; // if provided, only show FAQs whose question is in this list
  /** A page-specific list instead of the shared site FAQs (e.g. billing questions). */
  items?: FaqItem[];
  /** Eyebrow above the heading. */
  label?: string;
  /** Section heading. */
  title?: string;
  /**
   * "stack" (default): centred heading above the list. "side": heading in a
   * left column beside the list on desktop, with an optional link under it.
   */
  layout?: "stack" | "side";
  /** Link under the heading in the side layout, e.g. to the docs. */
  sideLink?: { label: string; href: string; external?: boolean; onClick?: () => void };
}

const FaqSection = ({ include, items, label = "FAQ", title = "Frequently asked questions", layout = "stack", sideLink }: FaqSectionProps = {}) => {
  const source = items ?? faqs;
  const visibleFaqs = include ? source.filter((f) => include.includes(f.question)) : source;
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  // A link to #<item id> opens that question and scrolls to it.
  useEffect(() => {
    const openFromHash = () => {
      const hash = window.location.hash.slice(1);
      if (!hash) return;
      const i = visibleFaqs.findIndex((f) => f.id === hash);
      if (i < 0) return;
      setOpenIndex(i);
      // Re-align once the panel has opened, since opening shifts the layout.
      requestAnimationFrame(() => document.getElementById(hash)?.scrollIntoView({ block: "start" }));
    };
    openFromHash();
    window.addEventListener("hashchange", openFromHash);
    return () => window.removeEventListener("hashchange", openFromHash);
  }, [visibleFaqs]);
  const { ref: headingRef, inView: headingInView } = useInView();
  const { ref: listRef, inView: listInView } = useInView({ threshold: 0.04 });

  const faqSchema = buildFaqSchema(visibleFaqs);
  const side = layout === "side";

  return (
    <>
    <JsonLd data={faqSchema} />
    <section
      id="faq"
      className={`flex w-full flex-col items-center px-5 py-24 md:px-8 md:py-32${side ? "" : " gap-12"}`}
      style={{ backgroundColor: "#FFFFFF" }}
    >
    <div className={side ? "grid w-full max-w-container grid-cols-1 gap-10 lg:grid-cols-[320px_1fr] lg:items-start lg:gap-16" : "contents"}>
      {/* Heading */}
      {side ? (
        <div ref={headingRef} className={`flex flex-col gap-3.5 reveal${headingInView ? " in-view" : ""}`}>
          <SectionLabel>{label}</SectionLabel>
          <SectionHeading>{title}</SectionHeading>
          {sideLink && (
            <TextLink href={sideLink.href} tone="brand" external={sideLink.external} onClick={sideLink.onClick} className="mt-1">
              {sideLink.label}
            </TextLink>
          )}
        </div>
      ) : (
        <SectionHeader
          ref={headingRef}
          className={`w-full max-w-[560px] reveal${headingInView ? " in-view" : ""}`}
          label={label}
          title={title}
        />
      )}

      {/* FAQ list */}
      <div
        ref={listRef}
        className={`w-full reveal${side ? "" : " max-w-container-prose"}${listInView ? " in-view" : ""}`}
      >
        {visibleFaqs.map((faq, i) => {
          const isOpen = openIndex === i;
          const panelId = `faq-panel-${i}`;
          const buttonId = `faq-btn-${i}`;
          return (
            <div
              key={faq.question}
              id={faq.id}
              style={{ borderTop: "1px solid rgba(0,0,0,0.07)" }}
            >
              <button
                id={buttonId}
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => {
                  const opening = !isOpen;
                  setOpenIndex(opening ? i : null);
                  if (opening) trackEvent("FAQ Expand", { question: faq.question.slice(0, 80), page: window.location.pathname });
                }}
                className="flex items-center justify-between w-full gap-4 py-5 text-left group transition-colors"
              >
                <span
                  className={`transition-colors group-hover:text-[#0070CC] ${isOpen ? "text-[#0070CC]" : "text-[#09090B]"}`}
                  style={{
                    fontFamily: "'Funnel Sans', 'Funnel Sans Fallback', sans-serif",
                    fontWeight: 500,
                    fontSize: 15,
                    lineHeight: "1.4",
                  }}
                >
                  {faq.question}
                </span>
                <CaretDown
                  size={17}
                  className={`shrink-0 transition-all duration-200 group-hover:text-[#0070CC] ${isOpen ? "text-[#0070CC]" : "text-[#71717A]"}`}
                  style={{
                    transform: isOpen ? "rotate(180deg)" : "rotate(0deg)",
                  }}
                />
              </button>
              {/* Answer is always in the DOM so crawlers can index it;
                  overflow-hidden + maxHeight handles the visual collapse. */}
              <div
                id={panelId}
                role="region"
                aria-labelledby={buttonId}
                className="overflow-hidden transition-all duration-200"
                style={{ maxHeight: isOpen ? 1200 : 0 }}
                // Keep the answer in the DOM (for crawlers) but, while collapsed,
                // remove it from the tab order and a11y tree via `inert` so
                // keyboard/AT users can't land on hidden links. (`inert` isn't in
                // the React 18 prop types, hence the cast.)
                {...(isOpen ? {} : ({ inert: "" } as Record<string, string>))}
              >
                {typeof faq.answer === "string" ? (
                  <p
                    className="pb-5"
                    style={{
                      fontFamily: "'Funnel Sans', 'Funnel Sans Fallback', sans-serif",
                      fontWeight: 400,
                      fontSize: 14,
                      lineHeight: "1.65",
                      color: "#71717A",
                    }}
                  >
                    {faq.answer}
                  </p>
                ) : (
                  faq.answer
                )}
              </div>
            </div>
          );
        })}
        {/* Bottom border */}
        <div style={{ borderTop: "1px solid rgba(0,0,0,0.07)" }} />
      </div>
    </div>
    </section>
    </>
  );
};

export default FaqSection;
