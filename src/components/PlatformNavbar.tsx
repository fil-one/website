import { useEffect, useState } from "react";
import { List, X, ArrowUpRight } from "@phosphor-icons/react";
import { useLocation } from "react-router-dom";
import filOneLogo from "../assets/fil-one-logo.svg";
import { trackDocsClick } from "@/lib/analytics";
import { Button } from "@/components/Button";
import Icon, { type IconProps } from "@/components/Icon";
import FloatingSupportButton from "@/components/FloatingSupportButton";
import LogoContextMenu from "@/components/LogoContextMenu";
import { localize, type Lang, type Localized } from "@/lib/i18n";
import { consoleUrl, signupUrl } from "@/lib/console-url";

/** One entry in a nav or footer link list. */
interface NavLinkItem {
  href: string;
  label: Localized;
  external?: boolean;
}





// The two doors in (bring a workload, host a zone), then pricing, then the
// reading exits. Partners and About live in the footer. Docs is external.
const NAV_LINKS: readonly NavLinkItem[] = [
  { href: "/workloads", label: { en: "Bring a workload", es: "Trae una carga de trabajo" } },
  { href: "/host", label: { en: "Host a zone", es: "Aloja una zona" } },
  { href: "/pricing", label: { en: "Pricing", es: "Precios" } },
  { href: "https://docs.filone.com", external: true, label: "Docs" },
  { href: "/blog", label: "Blog" },
];

/** Top-level nav item (dropdown trigger or plain link) — shared so both match. */
const NAV_ITEM_CLASS =
  "flex items-center gap-1 rounded-md px-2 py-1.5 font-sans text-body-sm font-normal no-underline transition-colors ease-smooth hover:bg-black/[0.04] xl:px-2.5";

/** Current-page treatment: darker text on a faint tint (weight stays fixed so the row never shifts). */
const NAV_ITEM_ACTIVE_CLASS = "bg-black/[0.04] text-zinc-950";

/** Row in the mobile panel. */
const MOBILE_ROW_CLASS =
  "flex items-center rounded-lg px-3 py-2.5 font-sans text-body font-normal text-zinc-950 no-underline transition-colors ease-smooth hover:bg-black/[0.04]";

/** True when `href` is the current page or a section containing it (e.g. /blog for a post). */
const isCurrent = (pathname: string, href: string) =>
  !href.startsWith("http") && (pathname === href || pathname.startsWith(`${href}/`));

const MOBILE_MENU_ID = "mobile-nav-menu";

/** Each language's name in that language, for the switcher's accessible labels. */
const LANGUAGE_NAMES: Record<Lang, string> = { en: "English", es: "Español" };

/**
 * EN/ES toggle linking to the same page in each language. Each option is a
 * plain link, so it works without JavaScript and crawlers can follow it; the
 * current language is marked with aria-current.
 */
const LanguageSwitcher = ({ lang, paths }: { lang: Lang; paths: Record<Lang, string> }) => (
  <div
    role="group"
    aria-label={lang === "es" ? "Idioma" : "Language"}
    className="flex shrink-0 items-center rounded-full border border-black/[0.08] bg-white p-0.5"
  >
    {(Object.keys(paths) as Lang[]).map((option) => {
      const current = option === lang;
      return (
        <a
          key={option}
          href={paths[option]}
          hrefLang={option}
          lang={option}
          aria-label={LANGUAGE_NAMES[option]}
          aria-current={current ? "true" : undefined}
          className={`flex h-7 min-w-[36px] items-center justify-center rounded-full px-2 font-mono text-eyebrow font-medium uppercase tracking-[0.06em] no-underline transition-colors ease-smooth ${
            current ? "bg-zinc-950 text-white" : "text-zinc-600 hover:bg-black/[0.04] hover:text-zinc-950"
          }`}
        >
          {option}
        </a>
      );
    })}
  </div>
);


interface PlatformNavbarProps {
  lang?: Lang;
  /** Override the floating support button's link — defaults to the general /support page. */
  supportHref?: string;
  /** Override the "Talk to sales" CTA — defaults to the general /contact-sales page. */
  contactSalesHref?: string;
  /**
   * The current page's path in each language. When set, the bar shows an
   * EN/ES switcher; pages without a translation leave it out.
   */
  languagePaths?: Record<Lang, string>;
  /**
   * Highlight the link for the current section. Off on the 404 page: it is
   * prerendered once at a placeholder path, so highlighting from the real URL
   * would not match the prerendered HTML when it hydrates.
   */
  markCurrent?: boolean;
}

const PlatformNavbar = ({
  lang = "en",
  supportHref = "/support",
  contactSalesHref = "/contact-sales",
  languagePaths,
  markCurrent = true,
}: PlatformNavbarProps) => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { pathname } = useLocation();
  const current = (href: string) => markCurrent && isCurrent(pathname, href);

  // While the mobile menu is open it covers the page: lock page scroll, close
  // on Escape, and close if the viewport grows past the mobile breakpoint.
  useEffect(() => {
    if (!mobileOpen) return;
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setMobileOpen(false); };
    const desktop = window.matchMedia("(min-width: 1024px)");
    const onBreakpoint = () => { if (desktop.matches) setMobileOpen(false); };
    window.addEventListener("keydown", onKey);
    desktop.addEventListener("change", onBreakpoint);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", onKey);
      desktop.removeEventListener("change", onBreakpoint);
    };
  }, [mobileOpen]);

  /** Resolve a list entry's copy for the active language. */
  const l = (value: Localized) => localize(value, lang);
  const t = lang === "es"
    ? {
        skipToContent: "Saltar al contenido principal",
        signIn: "Iniciar sesión",
        contactSales: "Contactar con ventas",
        startForFree: "Empieza gratis",
        closeMenu: "Cerrar menú",
        openMenu: "Abrir menú",
      }
    : {
        skipToContent: "Skip to main content",
        signIn: "Sign in",
        contactSales: "Talk to sales",
        startForFree: "Start for free",
        closeMenu: "Close menu",
        openMenu: "Open menu",
      };

  return (
    <>

      <a href="#main-content" className="skip-link">{t.skipToContent}</a>

      {/* Fixed header: announcement bar, then the navbar. Page offsets use the `header` spacing token. */}
      <div className="fixed left-0 right-0 top-0 z-50">
      <nav className="px-5 border-b border-black/[0.13] bg-white/85 backdrop-blur-[20px] md:px-8">
        <div className="mx-auto flex h-[58px] w-full max-w-container-wide items-center justify-between gap-4 lg:gap-5 xl:gap-8">
          {/* Left: logo and the page links as one group */}
          <div className="flex items-center gap-8 xl:gap-10">
          <LogoContextMenu lang={lang}>
            <img src={filOneLogo} alt="Fil One" className="block h-5 w-auto" />
          </LogoContextMenu>

          {/* Desktop nav */}
          <div className="hidden lg:flex items-center gap-0.5 xl:gap-2">
            {NAV_LINKS.map(({ label, href, external }) => (
              <a
                key={href}
                href={href}
                {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                aria-current={current(href) ? "page" : undefined}
                onClick={() => { if (href.includes("docs.filone.com")) trackDocsClick(href); }}
                className={`${NAV_ITEM_CLASS} ${current(href) ? NAV_ITEM_ACTIVE_CLASS : "text-zinc-600"}`}
              >
                {l(label)}
                {external && <Icon icon={ArrowUpRight} size={11} className="mt-px text-zinc-600" aria-hidden="true" />}
              </a>
            ))}
          </div>
          </div>

          {/* Right: the language switcher (when the page has a translation),
              then sign in and the CTAs on desktop or the hamburger on mobile */}
          <div className="flex items-center gap-2 lg:gap-2.5 shrink-0">
          {languagePaths && <LanguageSwitcher lang={lang} paths={languagePaths} />}

          {/* Desktop right: sign in, then the two CTAs */}
          <div className="hidden lg:flex items-center gap-2.5 shrink-0">
            <a href={consoleUrl("/login")} className={`${NAV_ITEM_CLASS} text-zinc-600`}>
              {t.signIn}
            </a>
            {/* The longer Spanish labels don't fit beside the links at 1024px, so the
                sales button waits for xl there (it's still in the mobile menu and page CTAs). */}
            <Button href={contactSalesHref} variant="secondary" className={lang === "es" ? "!hidden xl:!inline-flex" : undefined}>
              {t.contactSales}
            </Button>
            <Button href={signupUrl()} variant="primary" size="sm" tone="dark" className="btn-primary-solid">
              {t.startForFree}
            </Button>
          </div>

          {/* Mobile hamburger */}
          <button
            className="-mr-1 flex h-11 w-11 cursor-pointer items-center justify-center rounded-lg border-none bg-transparent text-zinc-950 transition-colors hover:bg-black/[0.04] focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-500 lg:hidden"
            onClick={() => setMobileOpen((o) => !o)}
            aria-label={mobileOpen ? t.closeMenu : t.openMenu}
            aria-expanded={mobileOpen}
            aria-controls={MOBILE_MENU_ID}
          >
            <Icon icon={mobileOpen ? X : List} size={18} />
          </button>
          </div>
        </div>

        {/* Mobile menu */}
        {mobileOpen && (
          // Full-bleed (cancels the nav's side padding) and fills the rest of the viewport, so no page shows around or below it
          <div id={MOBILE_MENU_ID} className="-mx-5 flex h-[calc(100dvh-theme(spacing.header))] flex-col gap-0.5 overflow-y-auto overscroll-contain border-t border-black/[0.06] bg-white px-5 py-3 md:-mx-8 md:px-8 lg:hidden">
            {NAV_LINKS.map(({ label, href, external }) => (
              <a
                key={href}
                href={href}
                {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                aria-current={current(href) ? "page" : undefined}
                onClick={() => { setMobileOpen(false); if (href.includes("docs.filone.com")) trackDocsClick(href); }}
                className={`${MOBILE_ROW_CLASS} -mx-3 gap-1${current(href) ? " bg-black/[0.04] font-medium" : ""}`}
              >
                {l(label)}
                {external && <Icon icon={ArrowUpRight} size={11} className="mt-px text-zinc-600" aria-hidden="true" />}
              </a>
            ))}

            <a href={consoleUrl("/login")} onClick={() => setMobileOpen(false)} className={`${MOBILE_ROW_CLASS} -mx-3`}>
              {t.signIn}
            </a>

            <div className="mt-1 flex flex-col gap-2 border-t border-black/[0.06] pt-3 sm:grid sm:grid-cols-2">
              <Button href={contactSalesHref} variant="secondary" fullWidth onClick={() => setMobileOpen(false)}>
                {t.contactSales}
              </Button>
              <Button
                href={signupUrl()}
                variant="primary"
                fullWidth
                onClick={() => setMobileOpen(false)}
              >
                {t.startForFree}
              </Button>
            </div>
          </div>
        )}
      </nav>
      </div>

      <FloatingSupportButton href={supportHref} label={lang === "es" ? "Soporte" : "Support"} />
    </>
  );
};

export default PlatformNavbar;
