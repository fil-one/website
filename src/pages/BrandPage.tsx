import { useEffect, useState, type MouseEvent, type ReactNode } from "react";
import { ArrowUpRight, Check, Copy, DownloadSimple } from "@phosphor-icons/react";
import PlatformNavbar from "@/components/PlatformNavbar";
import Footer from "@/components/Footer";
import Hero from "@/components/Hero";
import Pill from "@/components/Pill";
import CtaBanner from "@/components/CtaBanner";
import Icon from "@/components/Icon";
import { SectionHeading, SectionLabel, SectionSub } from "@/components/LandingPrimitives";
import { useSeo } from "@/hooks/useSeo";
import { trackCtaClick } from "@/lib/analytics";
import { copyText, fetchText } from "@/lib/clipboard";

const KIT_HREF = "/brand/fil-one-brand-kit.zip";

interface AssetVariant {
  /** File stem in /public/brand; each ships as .svg and .png. */
  file: string;
  name: string;
  use: string;
  /** Preview surface classes; the asset must be legible on it. */
  surface: string;
}

const LOGOS: AssetVariant[] = [
  { file: "fil-one-logo", name: "Full color", use: "The default. Use it on white and light backgrounds.", surface: "bg-white" },
  { file: "fil-one-logo-reversed", name: "Reversed", use: "Full color for dark backgrounds.", surface: "bg-space" },
  { file: "fil-one-logo-black", name: "Black", use: "Single color, for print and light backgrounds.", surface: "bg-zinc-100" },
  { file: "fil-one-logo-white", name: "White", use: "Single color, for Fil One blue and photography.", surface: "bg-brand-500" },
];

const SYMBOLS: AssetVariant[] = [
  { file: "fil-one-symbol", name: "Full color", use: "Avatars, app icons, and favicons.", surface: "bg-white" },
  { file: "fil-one-symbol-black", name: "Black", use: "Single color, for light backgrounds.", surface: "bg-zinc-100" },
  { file: "fil-one-symbol-white", name: "White", use: "Single color, for dark or blue backgrounds.", surface: "bg-space" },
];

const BRAND_COLOR = [
  { format: "HEX", value: "#0090FF" },
  { format: "RGB", value: "0, 144, 255" },
  { format: "OKLCH", value: "oklch(64.93% 0.193 251.78)" },
];

interface BrandFont {
  name: string;
  role: string;
  use: string;
  /** Tailwind family class, so the specimen renders in the real font. */
  family: string;
  /** The CSS font-family stack to copy. */
  css: string;
  weights: { value: number; label: string }[];
  /** Where to get the font; every one is free under the SIL Open Font License 1.1. */
  href: string;
  source: string;
  /** How the shared specimen quote is set in this font, matching its role on the site. */
  sampleClass: string;
}

/** The specimen every card sets: the opening of the Filecoin whitepaper's abstract. */
const SPECIMEN =
  "The internet is in the middle of a revolution: centralized proprietary services are being replaced with decentralized open ones";

const FONTS: BrandFont[] = [
  {
    name: "Aspekta",
    role: "Headings",
    use: "Headlines, section titles, and large numbers. Medium (500) is our heading weight.",
    family: "font-display",
    css: "font-family: 'Aspekta', sans-serif;",
    weights: [
      { value: 400, label: "Regular" },
      { value: 500, label: "Medium" },
      { value: 700, label: "Bold" },
      { value: 800, label: "ExtraBold" },
    ],
    href: "https://github.com/ivodolenc/aspekta",
    source: "GitHub",
    sampleClass: "text-h3 font-medium leading-[1.2] tracking-[-0.01em] text-zinc-950",
  },
  {
    name: "Funnel Sans",
    role: "Body",
    use: "Paragraphs, buttons, navigation, and interface copy.",
    family: "font-sans",
    css: "font-family: 'Funnel Sans', sans-serif;",
    weights: [
      { value: 400, label: "Regular" },
      { value: 500, label: "Medium" },
      { value: 600, label: "SemiBold" },
    ],
    href: "https://fonts.google.com/specimen/Funnel+Sans",
    source: "Google Fonts",
    sampleClass: "text-body-lg leading-[1.55] text-zinc-800",
  },
  {
    name: "DM Mono",
    role: "Labels and code",
    use: "Eyebrow labels, tags, code, and technical values.",
    family: "font-mono",
    css: "font-family: 'DM Mono', monospace;",
    weights: [
      { value: 400, label: "Regular" },
      { value: 500, label: "Medium" },
    ],
    href: "https://fonts.google.com/specimen/DM+Mono",
    source: "Google Fonts",
    sampleClass: "text-body-sm leading-[1.6] text-zinc-800",
  },
];

const CARD = "rounded-2xl border border-black/[0.07] bg-white shadow-elevated-sm overflow-hidden";

/** The page's sections, in order; drives the sticky side nav. */
const SECTIONS: { id: string; nav: string }[] = [
  { id: "logo", nav: "Logo" },
  { id: "symbol", nav: "Symbol" },
  { id: "color", nav: "Brand color" },
  { id: "typography", nav: "Typography" },
];

/** Copies `value` and briefly confirms; the live region announces it to screen readers. */
const CopyButton = ({
  value,
  label,
  text = "Copy",
  iconOnly = false,
  className = "",
}: {
  /** The text to copy, or a loader for text fetched on click (e.g. an SVG file). */
  value: string | (() => Promise<string>);
  label: string;
  text?: string;
  /** Show only the icon; the text stays in the live region for screen readers. */
  iconOnly?: boolean;
  className?: string;
}) => {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await copyText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard can be blocked (insecure context, permissions); the value stays visible to copy by hand.
    }
  };
  return (
    <button
      type="button"
      onClick={copy}
      aria-label={label}
      className={`inline-flex items-center gap-1.5 rounded-full font-sans text-small font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 ${iconOnly ? "h-9 w-9 justify-center" : "px-3 py-1.5"} ${className}`}
    >
      <Icon icon={copied ? Check : Copy} size={iconOnly ? 16 : 14} />
      <span aria-live="polite" className={iconOnly ? "sr-only" : undefined}>{copied ? "Copied" : text}</span>
    </button>
  );
};

const AssetCard = ({ asset, aspect }: { asset: AssetVariant; aspect: string }) => (
  <div className={`${CARD} flex flex-col`}>
    <div className={`group relative flex items-center justify-center ${aspect} ${asset.surface} border-b border-black/[0.07]`}>
      <img src={`/brand/${asset.file}.svg`} alt={`Fil One ${asset.name.toLowerCase()} ${asset.file.includes("symbol") ? "symbol" : "logo"}`} className="max-h-[42%] max-w-[62%]" loading="lazy" />
      {/* Revealed on hover or keyboard focus; always shown on touch screens, which can't hover. */}
      <CopyButton
        value={fetchText(`/brand/${asset.file}.svg`)}
        label={`Copy ${asset.name} ${asset.file.includes("symbol") ? "symbol" : "logo"} SVG code`}
        iconOnly
        className="absolute right-3 top-3 border border-black/[0.08] bg-white text-zinc-700 shadow-elevated-sm opacity-0 transition-opacity hover:bg-zinc-50 focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100"
      />
    </div>
    <div className="flex flex-1 flex-col gap-3 p-5">
      <div className="flex flex-col gap-1">
        <p className="m-0 font-sans font-medium text-body text-zinc-950">{asset.name}</p>
        <p className="m-0 font-sans text-body-sm leading-[1.5] text-zinc-600">{asset.use}</p>
      </div>
      <div className="mt-auto flex gap-2">
        {(["svg", "png"] as const).map((ext) => (
          <a
            key={ext}
            href={`/brand/${asset.file}.${ext}`}
            download
            aria-label={`Download ${asset.name} ${asset.file.includes("symbol") ? "symbol" : "logo"} as ${ext.toUpperCase()}`}
            className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.1] px-3 py-1.5 font-sans text-small font-medium text-zinc-700 no-underline transition-colors hover:border-black/[0.2] hover:bg-zinc-50"
          >
            <Icon icon={DownloadSimple} size={14} />
            {ext.toUpperCase()}
          </a>
        ))}
      </div>
    </div>
  </div>
);

const FontCard = ({ font }: { font: BrandFont }) => (
  <div className={`${CARD} grid grid-cols-1 md:grid-cols-[1.4fr_1fr]`}>
    <div className={`flex flex-col justify-between gap-8 border-b border-black/[0.07] bg-zinc-50 p-6 md:border-b-0 md:border-r md:p-8 ${font.family}`}>
      <span aria-hidden="true" className="text-[88px] font-medium leading-none tracking-[-0.02em] text-zinc-950 md:text-[112px]">
        Aa
      </span>
      <p className={`m-0 max-w-[460px] ${font.sampleClass}`} aria-hidden="true">
        {SPECIMEN}
      </p>
    </div>
    <div className="flex flex-col gap-5 p-6 md:p-8">
      <div className="flex flex-col gap-1">
        <span className="font-mono text-eyebrow font-medium uppercase tracking-[0.08em] text-zinc-500">{font.role}</span>
        <h3 className="m-0 font-display text-h4 font-medium text-zinc-950">{font.name}</h3>
        <p className="m-0 font-sans text-body-sm leading-[1.5] text-zinc-600">{font.use}</p>
      </div>
      <ul className={`m-0 flex list-none flex-col gap-1.5 p-0 ${font.family}`} aria-label={`${font.name} weights`}>
        {font.weights.map((w) => (
          <li key={w.value} className="flex items-baseline justify-between gap-4 text-body text-zinc-950" style={{ fontWeight: w.value }}>
            <span>{w.label}</span>
            <span className="font-mono text-small font-normal text-zinc-500">{w.value}</span>
          </li>
        ))}
      </ul>
      <div className="mt-auto flex flex-wrap gap-2">
        <a
          href={font.href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Get ${font.name} on ${font.source} (opens in a new tab)`}
          className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.1] px-3 py-1.5 font-sans text-small font-medium text-zinc-700 no-underline transition-colors hover:border-black/[0.2] hover:bg-zinc-50"
        >
          <Icon icon={ArrowUpRight} size={14} />
          {font.source}
        </a>
        <CopyButton
          value={font.css}
          label={`Copy ${font.name} CSS font-family`}
          text="Copy CSS"
          className="border border-black/[0.1] text-zinc-700 hover:bg-zinc-50"
        />
      </div>
    </div>
  </div>
);

/** One section beside the side nav; a hairline separates it from the one above, as on /workloads. */
const BrandSection = ({ id, title, sub, first = false, children }: { id: string; title: string; sub: string; first?: boolean; children: ReactNode }) => (
  <section id={id} aria-labelledby={`${id}-heading`} className={`flex scroll-mt-header-md flex-col gap-10 py-14 md:py-20 ${first ? "!pt-14" : "border-t border-black/[0.07]"}`}>
    <div className="flex max-w-[560px] flex-col gap-3">
      <SectionHeading id={`${id}-heading`}>{title}</SectionHeading>
      <SectionSub>{sub}</SectionSub>
    </div>
    {children}
  </section>
);

const BrandPage = () => {
  useSeo();
  const [active, setActive] = useState(SECTIONS[0].id);

  // Side-nav clicks glide to the section instead of jumping, and keep the
  // hash in the URL so the link still copies. Respects reduced-motion.
  const goTo = (id: string) => (e: MouseEvent<HTMLAnchorElement>) => {
    const el = document.getElementById(id);
    if (!el) return;
    e.preventDefault();
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    window.history.replaceState(null, "", `#${id}`);
  };

  // Highlight the side-nav entry for the section in view: the last section
  // whose top has passed the upper 40% of the viewport.
  useEffect(() => {
    const sections = SECTIONS.map((s) => document.getElementById(s.id)).filter((el): el is HTMLElement => !!el);
    if (!sections.length) return;
    let ticking = false;
    const update = () => {
      ticking = false;
      const line = window.innerHeight * 0.4;
      let current = sections[0].id;
      for (const el of sections) if (el.getBoundingClientRect().top <= line) current = el.id;
      setActive(current);
    };
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  return (
    <div className="min-h-screen overflow-x-clip bg-white">
      <PlatformNavbar />
      <main id="main-content">
        <Hero
          glow
          grid
          badge={<Pill>Brand kit</Pill>}
          title={<>Everything you need to <span className="text-brand-500">show Fil One</span></>}
          description="Our logo, symbol, brand color, and fonts for anyone writing about Fil One, building on it, or partnering with us. Download the full kit or grab individual files below."
          titleMaxWidth={640}
          descriptionMaxWidth={580}
          ctas={[
            {
              label: "Download the kit",
              href: KIT_HREF,
              variant: "primary",
              size: "lg",
              onClick: () => trackCtaClick("Download the kit", KIT_HREF, "primary"),
            },
          ]}
          tagline="SVG and PNG · Full color and single color"
          contentClassName="pb-16 md:pb-20"
        />

        {/* Sticky side nav + the sections */}
        <div className="w-full px-5 md:px-8">
          <div className="mx-auto grid w-full max-w-container grid-cols-1 items-start gap-8 lg:grid-cols-[224px_1fr] lg:gap-16">
            <nav aria-label="Brand kit sections" className="z-10 hidden lg:sticky lg:top-[calc(theme(spacing.header)+24px)] lg:mb-20 lg:flex lg:flex-col lg:gap-1 lg:pt-14">
              <span className="px-3 pb-2.5">
                <SectionLabel>Brand kit</SectionLabel>
              </span>
              {SECTIONS.map((s) => (
                <a
                  key={s.id}
                  href={`#${s.id}`}
                  onClick={goTo(s.id)}
                  aria-current={active === s.id ? "location" : undefined}
                  className={`flex items-center gap-2.5 rounded-lg px-3 py-2 font-sans text-[14px] no-underline transition-colors ${
                    active === s.id ? "bg-brand-50 font-medium text-brand-700" : "text-zinc-600 hover:bg-black/[0.03]"
                  }`}
                >
                  {s.nav}
                </a>
              ))}
            </nav>

            <div className="flex min-w-0 flex-col">
              <BrandSection id="logo" title="The logo" sub="The symbol and wordmark together. Use it whenever there's room." first>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {LOGOS.map((asset) => (
                    <AssetCard key={asset.file} asset={asset} aspect="aspect-[2/1]" />
                  ))}
                </div>
              </BrandSection>

              <BrandSection id="symbol" title="The symbol" sub="The mark on its own, for square and small spaces.">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {SYMBOLS.map((asset) => (
                    <AssetCard key={asset.file} asset={asset} aspect="aspect-[4/3]" />
                  ))}
                </div>
              </BrandSection>

              <BrandSection id="color" title="Fil One blue" sub="Our primary color, used for the symbol and key accents.">
                <div className={`${CARD} grid grid-cols-1 md:grid-cols-[1.4fr_1fr]`}>
                  <div className="h-40 md:h-auto md:min-h-[220px] bg-brand-500" aria-hidden="true" />
                  <dl className="m-0 flex flex-col justify-center divide-y divide-black/[0.07] px-6 md:px-8">
                    {BRAND_COLOR.map(({ format, value }) => (
                      <div key={format} className="flex flex-col gap-1 py-5">
                        <dt className="font-mono text-eyebrow font-medium uppercase tracking-[0.08em] text-zinc-500">{format}</dt>
                        <dd className="m-0 flex items-center justify-between gap-4">
                          <span className="font-mono text-body-lg font-medium text-zinc-950">{value}</span>
                          <CopyButton
                            value={value}
                            label={`Copy Fil One blue ${format} value ${value}`}
                            className="border border-black/[0.1] text-zinc-700 hover:bg-zinc-50"
                          />
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>
              </BrandSection>

              <BrandSection id="typography" title="Typography" sub="Three typefaces, all free to use under the SIL Open Font License.">
                <div className="flex flex-col gap-4">
                  {FONTS.map((font) => (
                    <FontCard key={font.name} font={font} />
                  ))}
                </div>
              </BrandSection>
            </div>
          </div>
        </div>

        <CtaBanner
          heading="Need something that isn't here?"
          subhead="Reach out for co-marketing, partner assets, or press requests and we'll get you what you need."
          cta={{
            label: "Support",
            href: "/support",
            onClick: () => trackCtaClick("Support", "/support", "primary"),
          }}
        />
      </main>
      <Footer />
    </div>
  );
};

export default BrandPage;
