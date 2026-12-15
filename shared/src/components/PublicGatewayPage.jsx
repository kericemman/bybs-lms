import {
  ArrowDownRight,
  ArrowRight,
  BookOpenCheck,
  Check,
  Download,
  GraduationCap,
  HeartHandshake,
  Menu,
  Share,
  X
} from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "./Button.jsx";
import { PublicPageLoader } from "./PublicPageLoader.jsx";
import { usePwa } from "../hooks/usePwa.js";

const applicationStates = new Set(["loading", "unavailable", "none", "available"]);

function formatCycleDate(value, timeZone) {
  if (!value) return "";
  try {
    return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeZone }).format(new Date(value));
  } catch {
    return new Date(value).toLocaleDateString();
  }
}

function publicCycleStatus(status) {
  return status === "open" ? "Applications open" : status === "upcoming" ? "Opening soon" : "Applications closed";
}

function PublicCycle({ cycle }) {
  const isOpen = cycle.status === "open";
  const dateLabel = cycle.status === "upcoming"
    ? `Opens ${formatCycleDate(cycle.applicationsOpenAt, cycle.timezone)}`
    : isOpen
      ? `Apply by ${formatCycleDate(cycle.applicationsCloseAt, cycle.timezone)}`
      : `Closed ${formatCycleDate(cycle.applicationsCloseAt, cycle.timezone)}`;

  return (
    <article className="border-t border-bybs-border py-5 first:border-0 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase text-bybs-rose">{cycle.cohortName}</p>
          <h3 className="mt-1 break-words text-xl font-bold text-bybs-navy">{cycle.name}</h3>
        </div>
        <span className={`shrink-0 border-l-2 px-2.5 py-1 text-xs font-bold ${isOpen ? "border-bybs-rose bg-bybs-blush text-bybs-rose" : "border-bybs-gold bg-bybs-pale text-bybs-navy"}`}>
          {publicCycleStatus(cycle.status)}
        </span>
      </div>
      {cycle.description ? <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-bybs-body">{cycle.description}</p> : null}
      <p className="mt-3 text-sm font-semibold text-bybs-blue">{dateLabel}</p>
      {cycle.fellowshipStartAt || cycle.fellowshipEndAt ? (
        <p className="mt-1 text-sm text-bybs-body">
          Fellowship dates: {cycle.fellowshipStartAt ? formatCycleDate(cycle.fellowshipStartAt, cycle.timezone) : "To be confirmed"}
          {cycle.fellowshipEndAt ? ` to ${formatCycleDate(cycle.fellowshipEndAt, cycle.timezone)}` : ""}
        </p>
      ) : null}
      {cycle.sessionSchedule?.length ? (
        <p className="mt-2 text-sm leading-6 text-bybs-body">
          {cycle.sessionSchedule.map(({ day, startsAt, endsAt }) => `${day[0].toUpperCase()}${day.slice(1)}, ${startsAt}–${endsAt}`).join(" · ")} ({cycle.timezone})
        </p>
      ) : null}
      <Button as="a" className="mt-4" href={`/eligibility/${encodeURIComponent(cycle.slug)}`} icon={BookOpenCheck} variant="secondary">
        View Eligibility Requirement
      </Button>
      {isOpen ? (
        <Button as="a" className="ml-2 mt-4" href={`/apply/${encodeURIComponent(cycle.slug)}`} icon={ArrowRight}>
          Apply
        </Button>
      ) : null}
    </article>
  );
}

function FellowshipSection({ state, cycles, fellowshipUrl }) {
  const visibleState = applicationStates.has(state) ? state : "unavailable";

  return (
    <section aria-labelledby="fellowship-heading" className="scroll-mt-20 border-y border-bybs-border bg-white" id="fellowship">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 sm:py-16 lg:grid-cols-[0.85fr_1.15fr] lg:gap-16 lg:px-8 lg:py-20">
        <div>
          <p className="text-sm font-extrabold uppercase text-bybs-rose">Our Fellowship</p>
          <h2 className="mt-3 max-w-xl font-display text-3xl font-semibold leading-tight text-bybs-navy sm:text-4xl" id="fellowship-heading">
            A guided season of growth, reflection, and purposeful action.
          </h2>
          <p className="mt-4 max-w-xl text-base leading-7 text-bybs-body">
            We create space to build confidence from the inside out. Learn alongside your cohort, reflect on what matters, and turn growth into intentional next steps with support from mentors and community.
          </p>
          <a className="mt-5 inline-flex min-h-11 items-center gap-2 font-bold text-bybs-blue hover:text-bybs-blueHover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-bybs-blue" href={fellowshipUrl} rel="noreferrer" target="_blank">
            Learn more <ArrowRight aria-hidden="true" className="h-4 w-4" />
          </a>
        </div>

        <div aria-live="polite" className="min-w-0 border-l-2 border-bybs-gold pl-5 sm:pl-7">
          {visibleState === "loading" ? (
            <div className="space-y-3" role="status">
              <span className="block h-4 w-36 animate-pulse bg-bybs-pale" />
              <span className="block h-6 w-3/4 animate-pulse bg-bybs-pale" />
              <span className="block h-4 w-full animate-pulse bg-bybs-pale" />
              <span className="sr-only">Checking fellowship application information</span>
            </div>
          ) : visibleState === "unavailable" ? (
            <div>
              <h3 className="text-lg font-bold text-bybs-navy">We’re getting the cohort information.</h3>
              <p className="mt-2 text-sm leading-6 text-bybs-body">In the meantime, you can learn more about our Fellowship on the BYBS website.</p>
            </div>
          ) : !cycles?.length ? (
            <div>
              <p className="text-xs font-bold uppercase text-bybs-blue">Our Fellowship</p>
              <h3 className="mt-2 text-xl font-bold text-bybs-navy">Applications aren’t open right now.</h3>
              <p className="mt-2 text-sm leading-6 text-bybs-body">We’ll share the next cohort dates and application link here.</p>
              <a className="mt-4 inline-flex min-h-11 items-center gap-2 font-bold text-bybs-blue transition-colors hover:text-bybs-blueHover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-bybs-blue" href={fellowshipUrl} rel="noreferrer" target="_blank">
                Learn more <ArrowRight aria-hidden="true" className="h-4 w-4" />
              </a>
            </div>
          ) : (
            <div className="space-y-0">
              {cycles.map((cycle) => <PublicCycle cycle={cycle} key={cycle.slug} />)}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function PortalOption({ href, icon: Icon, title, description, action, image, imageAlt, accent = "blue" }) {
  return (
    <article className="flex h-full min-w-0 flex-col border border-bybs-border bg-white">
      <img alt={imageAlt} className="aspect-[16/8] w-full object-cover" loading="lazy" src={image} />
      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <Icon aria-hidden="true" className={`h-6 w-6 ${accent === "rose" ? "text-bybs-rose" : "text-bybs-blue"}`} />
        <h3 className="mt-3 text-xl font-bold text-bybs-navy">{title}</h3>
        <p className="mt-2 max-w-md flex-1 text-sm leading-6 text-bybs-body">{description}</p>
        <Button as="a" className="mt-5 w-fit max-w-full" href={href} icon={ArrowRight} variant={accent === "rose" ? "secondary" : "primary"}>
          {action}
        </Button>
      </div>
    </article>
  );
}

function installInstructions() {
  if (typeof navigator === "undefined") return "Open your browser menu and choose Install app or Add to Home Screen.";
  const agent = `${navigator.userAgent} ${navigator.platform || ""}`.toLowerCase();
  if (/iphone|ipad|ipod/.test(agent)) return "In Safari, tap Share, then choose Add to Home Screen.";
  if (/android/.test(agent)) return "Open your browser menu and choose Install app or Add to Home Screen.";
  return "Look for the install icon in your address bar, or choose Install app from your browser menu.";
}

export function PublicGatewayPage({
  brandName = "Build Your Best Self LMS",
  logoSrc = "/assets/Logo1.png",
  mainWebsiteUrl = "https://buildyourbestself.org",
  fellowshipUrl = "https://buildyourbestself.org/programs/fellowship/",
  studentLoginUrl = "/login",
  mentorLoginUrl = "/login",
  applicationState = "unavailable",
  applicationCycles = []
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [installHelpOpen, setInstallHelpOpen] = useState(false);
  const [isPageLoading, setIsPageLoading] = useState(true);
  const { canInstall, install, isInstalling, isInstalled } = usePwa();

  useEffect(() => {
    const loadingTimer = window.setTimeout(() => setIsPageLoading(false), 180);
    return () => window.clearTimeout(loadingTimer);
  }, []);

  useEffect(() => {
    if (!installHelpOpen) return undefined;
    function closeOnEscape(event) { if (event.key === "Escape") setInstallHelpOpen(false); }
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [installHelpOpen]);

  async function handleInstall() {
    if (isInstalled) return;
    if (!canInstall) { setInstallHelpOpen(true); return; }
    const result = await install();
    if (result?.outcome === "unavailable") setInstallHelpOpen(true);
  }

  if (isPageLoading) return <PublicPageLoader brandName={brandName} label="Opening your BYBS learning space..." logoSrc={logoSrc} />;

  return (
    <div className="flex min-h-screen flex-col bg-bybs-page font-sans text-bybs-text">
      <header className="sticky top-0 z-40 border-b border-bybs-border bg-white">
        <div className="mx-auto flex min-h-[4.5rem] max-w-7xl items-center justify-between gap-2 px-3 sm:gap-4 sm:px-6 lg:px-8">
          <a aria-label="Build Your Best Self learning space home" className="flex min-w-0 items-center gap-2 sm:gap-3" href="#top">
            <img alt="" className="h-10 w-10 shrink-0 object-contain sm:h-11 sm:w-11" src={logoSrc} />
            <span className="min-w-0">
              <span className="block truncate text-sm font-extrabold text-bybs-navy sm:text-base">Build Your Best Self</span>
              <span className="block truncate text-[11px] font-semibold text-bybs-rose sm:text-xs">Inspire. Heal. Evolve.</span>
            </span>
          </a>

          <nav aria-label="Main navigation" className="hidden items-center gap-1 xl:flex">
            <a className="min-h-10 rounded-md px-3 py-2 text-sm font-semibold text-bybs-body transition-colors hover:bg-bybs-pale hover:text-bybs-blue focus-visible:outline focus-visible:outline-2 focus-visible:outline-bybs-blue" href="#journey">Our journey</a>
            <a className="min-h-10 rounded-md px-3 py-2 text-sm font-semibold text-bybs-body transition-colors hover:bg-bybs-pale hover:text-bybs-blue focus-visible:outline focus-visible:outline-2 focus-visible:outline-bybs-blue" href="#fellowship">Fellowship</a>
            <a className="min-h-10 rounded-md px-3 py-2 text-sm font-semibold text-bybs-body transition-colors hover:bg-bybs-pale hover:text-bybs-blue focus-visible:outline focus-visible:outline-2 focus-visible:outline-bybs-blue" href="#portals">Sign in</a>
            <a className="min-h-10 rounded-md px-3 py-2 text-sm font-semibold text-bybs-blue transition-colors hover:bg-bybs-pale focus-visible:outline focus-visible:outline-2 focus-visible:outline-bybs-blue" href={mainWebsiteUrl} rel="noreferrer" target="_blank">BYBS website</a>
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            <button aria-label={isInstalled ? "BYBS LMS is installed" : "Install BYBS LMS"} className="inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-md border-b-2 border-bybs-navy bg-bybs-gold px-2.5 text-xs font-extrabold text-bybs-navy transition-colors hover:bg-[#F2C04E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bybs-blue focus-visible:ring-offset-2 disabled:cursor-default sm:gap-2 sm:px-3 sm:text-sm" disabled={isInstalled || isInstalling} onClick={handleInstall} title={isInstalled ? "BYBS LMS is installed" : "Install BYBS LMS on your device"} type="button">
              {isInstalled ? <Check aria-hidden="true" className="h-4 w-4" /> : <Download aria-hidden="true" className="h-4 w-4" />}
              <span className="hidden sm:inline">{isInstalled ? "Installed" : isInstalling ? "Opening…" : "Install"}</span>
              <span className="sm:hidden">{isInstalled ? "Ready" : "Install"}</span>
            </button>
            <button aria-controls="mobile-navigation" aria-expanded={menuOpen} aria-label={menuOpen ? "Close menu" : "Open menu"} className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-bybs-navy transition-colors hover:bg-bybs-pale focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bybs-blue xl:hidden" onClick={() => setMenuOpen((open) => !open)} type="button">
              {menuOpen ? <X aria-hidden="true" className="h-5 w-5" /> : <Menu aria-hidden="true" className="h-5 w-5" />}
            </button>
          </div>
        </div>
        {menuOpen ? (
          <nav aria-label="Mobile navigation" className="border-t border-bybs-border bg-white px-4 py-3 xl:hidden" id="mobile-navigation">
            <div className="mx-auto grid max-w-7xl gap-1">
              {[["#journey", "The journey"], ["#fellowship", "Fellowship"], ["#portals", "Portal sign in"], [mainWebsiteUrl, "BYBS website"]].map(([href, label]) => (
                <a className="flex min-h-11 items-center rounded-md px-3 text-sm font-semibold text-bybs-body hover:bg-bybs-pale hover:text-bybs-blue" href={href} key={label} onClick={() => setMenuOpen(false)} rel={href === mainWebsiteUrl ? "noreferrer" : undefined} target={href === mainWebsiteUrl ? "_blank" : undefined}>{label}<ArrowRight aria-hidden="true" className="ml-auto h-4 w-4" /></a>
              ))}
              <div className="mt-2 grid gap-2 border-t border-bybs-border pt-3 sm:grid-cols-2">
                <Button as="a" className="w-full" href={studentLoginUrl} icon={GraduationCap} onClick={() => setMenuOpen(false)} variant="secondary">Mentee login</Button>
                <Button as="a" className="w-full" href={mentorLoginUrl} icon={HeartHandshake} onClick={() => setMenuOpen(false)} variant="secondary">Mentor login</Button>
              </div>
            </div>
          </nav>
        ) : null}
      </header>

      <main className="flex-1" id="top">
        <section className="scroll-mt-[4.5rem] bg-bybs-navy text-white" aria-labelledby="hero-title">
          <div className="mx-auto max-w-7xl px-4 pb-12 pt-12 sm:px-6 sm:pb-14 sm:pt-16 lg:px-8 lg:pb-16 lg:pt-20">
            <div className="max-w-4xl">
              <p className="inline-flex items-center gap-2 border-l-2 border-bybs-gold pl-3 text-xs font-extrabold uppercase text-bybs-gold sm:text-sm">BYBS Fellowship learning space</p>
              <h1 className="mt-5 max-w-4xl font-display text-4xl font-semibold leading-[1.08] text-white sm:text-5xl lg:text-6xl" id="hero-title">Build Your Best Self</h1>
              <p className="mt-3 text-xl font-semibold text-bybs-gold sm:text-2xl">Inspire. Heal. Evolve.</p>
              <p className="mt-5 max-w-2xl text-base leading-7 text-white/85 sm:text-lg sm:leading-8">
                We created this space to help you learn with intention, grow in confidence, and keep moving with your mentors and Fellowship community.
              </p>
              <div className="mt-7 flex flex-col gap-3 sm:flex-row">
                <Button as="a" className="w-full sm:w-auto" href="#fellowship" icon={ArrowDownRight} variant="secondary">Fellowship</Button>
                <Button as="a" className="w-full border border-white/35 bg-transparent text-white transition-colors hover:bg-white/10 sm:w-auto" href="#portals" icon={BookOpenCheck} variant="ghost">Sign in</Button>
              </div>
            </div>

            <div className="mt-12 grid max-w-4xl grid-cols-3 border-y border-white/20 py-4 sm:mt-14 sm:py-5" id="journey">
              {[["01", "Inspire", "See possibility"], ["02", "Heal", "Build inner strength"], ["03", "Evolve", "Put growth into practice"]].map(([number, title, description]) => (
                <div className="min-w-0 border-r border-white/20 px-2 first:pl-0 last:border-0 sm:px-5" key={title}>
                  <p className="text-xs font-bold text-bybs-gold sm:text-sm">{number}</p>
                  <h2 className="mt-1 text-base font-bold text-white sm:text-lg">{title}</h2>
                  <p className="mt-1 hidden text-xs leading-5 text-white/70 sm:block sm:text-sm">{description}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section aria-labelledby="growth-heading" className="scroll-mt-20 border-b border-bybs-border bg-bybs-pale">
          <div className="mx-auto grid max-w-7xl gap-6 px-4 py-10 sm:px-6 sm:py-12 lg:grid-cols-[0.55fr_1fr] lg:gap-12 lg:px-8">
            <div>
              <p className="text-xs font-extrabold uppercase text-bybs-rose">How we grow</p>
              <h2 className="mt-2 font-display text-2xl font-semibold leading-tight text-bybs-navy sm:text-3xl" id="growth-heading">We help growth start within and reach beyond you.</h2>
            </div>
            <p className="max-w-3xl self-end text-sm leading-7 text-bybs-body sm:text-base">
              We support young people and women to reconnect with who they are, strengthen what helps them thrive, and grow into purpose, leadership, and meaningful action. We bring learning, reflection, assignments, and mentor support together in one place.
            </p>
          </div>
        </section>

        <FellowshipSection cycles={applicationCycles} fellowshipUrl={fellowshipUrl} state={applicationState} />

        <section aria-labelledby="portals-heading" className="scroll-mt-20 bg-bybs-pale" id="portals">
          <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-16 lg:px-8 lg:py-20">
            <div className="max-w-2xl">
              <p className="text-sm font-extrabold uppercase text-bybs-blue">Your learning space</p>
              <h2 className="mt-3 font-display text-3xl font-semibold leading-tight text-bybs-navy sm:text-4xl" id="portals-heading">We grow better, together.</h2>
              <p className="mt-3 text-base leading-7 text-bybs-body">Already part of a cohort? Sign in to continue your Fellowship journey.</p>
            </div>
            <div className="mt-8 grid gap-5 sm:grid-cols-2 sm:gap-6">
              <PortalOption
                action="Mentee login"
                description="We keep your learning, assignments, reflections, and mentor support connected in one place."
                href={studentLoginUrl}
                icon={GraduationCap}
                image="/assets/mentee-learning.jpg"
                imageAlt="A BYBS mentee learning in a supportive fellowship space"
                title="Mentee space"
              />
              <PortalOption
                action="Mentor login"
                accent="rose"
                description="We equip mentors to prepare for sessions, guide learning, and encourage growth across each cohort."
                href={mentorLoginUrl}
                icon={HeartHandshake}
                image="/assets/mentor-guidance.jpg"
                imageAlt="A BYBS mentor guiding a mentee through a conversation"
                title="Mentor space"
              />
            </div>
          </div>
        </section>

        <section aria-labelledby="partnership-heading" className="border-t border-bybs-border bg-white">
          <div className="mx-auto grid max-w-7xl items-center gap-8 px-4 py-12 sm:px-6 sm:py-14 lg:grid-cols-2 lg:gap-14 lg:px-8 lg:py-16">
            <img
              alt="BYBS Fellowship learners sharing ideas and supporting one another in a workshop"
              className="aspect-[4/3] w-full object-cover"
              loading="lazy"
              src="/assets/fellowship-partnership.jpg"
            />
            <div className="max-w-xl">
              <p className="text-sm font-extrabold uppercase text-bybs-rose">Partnership</p>
              <h2 className="mt-3 font-display text-3xl font-semibold leading-tight text-bybs-navy sm:text-4xl" id="partnership-heading">
                Help more people grow into their potential.
              </h2>
              <p className="mt-4 text-base leading-7 text-bybs-body">
                We guide young people and women through self-awareness, resilience, purpose, and leadership. Through learning, mentorship, reflection, and community, our Fellowship turns personal growth into everyday action. Your partnership helps us reach more learners and sustain that journey.
              </p>
              <Button
                as="a"
                className="mt-6"
                href="https://buildyourbestself.org/get-involved"
                icon={HeartHandshake}
                rel="noreferrer"
                target="_blank"
              >
                Support BYBS Fellowship
              </Button>
            </div>
          </div>
        </section>
      </main>

      <footer className="bg-bybs-navy text-white">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-9 sm:px-6 sm:py-10 lg:grid-cols-[1fr_auto] lg:items-end lg:px-8">
          <div className="min-w-0">
              <p className="font-extrabold text-white">Build Your Best Self</p>
              <p className="mt-1 text-sm font-semibold text-bybs-gold">Inspire. Heal. Evolve.</p>
              <p className="mt-3 max-w-lg text-sm leading-6 text-white/75">We are a personal and professional growth community supporting young people and women.</p>
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold">
            <a className="min-h-11 py-3 text-white/85 transition-colors hover:text-bybs-gold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bybs-gold" href={fellowshipUrl} rel="noreferrer" target="_blank">Fellowship</a>
            <a className="min-h-11 py-3 text-white/85 transition-colors hover:text-bybs-gold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bybs-gold" href={mainWebsiteUrl} rel="noreferrer" target="_blank">BYBS website</a>
            <a className="min-h-11 py-3 text-white/85 transition-colors hover:text-bybs-gold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bybs-gold" href="https://buildyourbestself.org/privacy/" rel="noreferrer" target="_blank">Privacy</a>
            <a className="min-h-11 py-3 text-white/85 transition-colors hover:text-bybs-gold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bybs-gold" href="mailto:info@buildyourbestself.org">Contact BYBS</a>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/20 pt-4 text-xs text-white/65 lg:col-span-2">
            <p>© {new Date().getFullYear()} Build Your Best Self</p>
            <p>Designed and maintained by TDAG.</p>
          </div>
        </div>
      </footer>

      {installHelpOpen ? (
        <div className="fixed inset-0 z-[70] flex items-end justify-center bg-bybs-navy/55 p-3 sm:items-center sm:p-6" onMouseDown={(event) => { if (event.target === event.currentTarget) setInstallHelpOpen(false); }}>
          <section aria-labelledby="install-help-title" aria-modal="true" className="max-h-[90vh] w-full max-w-md overflow-y-auto border-t-4 border-bybs-gold bg-white p-5 shadow-xl sm:p-6" role="dialog">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-extrabold uppercase text-bybs-rose">Take BYBS with you</p>
                <h2 className="mt-2 text-xl font-extrabold text-bybs-navy" id="install-help-title">Install the learning space</h2>
              </div>
              <button aria-label="Close install instructions" className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-bybs-navy hover:bg-bybs-pale" onClick={() => setInstallHelpOpen(false)} type="button"><X aria-hidden="true" className="h-5 w-5" /></button>
            </div>
            <p className="mt-3 text-sm leading-6 text-bybs-body">Add BYBS LMS to your device for quick access to your fellowship.</p>
            <div className="mt-4 flex items-start gap-3 border-l-2 border-bybs-gold bg-bybs-pale p-4">
              <Share aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-bybs-blue" />
              <p className="text-sm leading-6 text-bybs-navy">{installInstructions()}</p>
            </div>
            <p className="mt-4 text-xs leading-5 text-bybs-muted">The exact wording may vary by browser. Installation is optional and does not create an account.</p>
            <div className="mt-5 flex justify-end"><Button onClick={() => setInstallHelpOpen(false)} type="button" variant="secondary">Close</Button></div>
          </section>
        </div>
      ) : null}
    </div>
  );
}
