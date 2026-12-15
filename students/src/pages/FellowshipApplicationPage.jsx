import { ArrowLeft, ArrowRight, Check, ShieldCheck } from "lucide-react";
import { COUNTRY_CODES, PhoneInput } from "@bybs/shared";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { studentApi } from "../services/api.js";

const focusAreas = [
  ["identity-self-awareness", "Identity and self-awareness"],
  ["vision-direction-financial-planning", "Vision, direction and financial planning"],
  ["career-workplace-readiness", "Career and workplace readiness"],
  ["personal-brand-digital-positioning", "Personal brand and digital positioning"],
  ["leadership-innovation-impact", "Leadership, innovation and impact"]
];
const emptyForm = {
  personalDetails: {
    firstName: "", lastName: "", email: "", phone: "", country: "South Sudan", city: "",
    professionalProfile: "", ageRange: "18-24", occupation: "", currentStageOfLife: ""
  },
  story: { whyJoin: "", growthGoals: "", currentChallenge: "", communityContribution: "" },
  preferences: {
    availabilityConfirmed: false, growthFocusAreas: [], howHeardAboutBybs: "BYBS website",
    otherReferral: "", computerAccess: "personal", internetReadiness: "reliable"
  }
};
const privacyPolicyUrl = "https://buildyourbestself.org/privacy/";

function inputClass(extra = "") {
  return `mt-1 block min-h-11 w-full min-w-0 rounded-md border border-bybs-border bg-white px-3 py-2 text-sm text-bybs-text outline-none focus:border-bybs-blue focus:ring-2 focus:ring-bybs-pale ${extra}`;
}

function Field({ label, required = false, hint, children }) {
  return <label className="block min-w-0 text-sm font-semibold text-bybs-navy">
    {label}{required ? <span aria-hidden="true"> *</span> : null}
    {hint ? <span className="mt-1 block text-xs font-normal leading-5 text-bybs-muted">{hint}</span> : null}
    {children}
  </label>;
}

function ApplicationHeader({ title, subtitle }) {
  return <header className="border-b border-bybs-border bg-white">
    <div className="mx-auto flex max-w-4xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
      <Link aria-label="Return to BYBS LMS home" className="flex min-w-0 items-center gap-3" to="/">
        <img alt="" className="h-10 w-10 shrink-0 object-contain" src="/assets/Logo1.png" />
        <span className="min-w-0"><span className="block truncate text-sm font-extrabold text-bybs-navy">Build Your Best Self</span><span className="block text-xs text-bybs-muted">Fellowship application</span></span>
      </Link>
      <Link className="shrink-0 text-sm font-semibold text-bybs-blue hover:text-bybs-blueHover" to="/">Exit</Link>
    </div>
    <div className="mx-auto max-w-4xl px-4 pb-5 sm:px-6">
      <h1 className="font-display text-2xl font-semibold leading-tight text-bybs-navy sm:text-3xl">{title}</h1>
      <p className="mt-1 text-sm leading-6 text-bybs-body">{subtitle}</p>
    </div>
  </header>;
}

function CycleSummary({ cycle }) {
  if (!cycle) return null;
  const format = (date) => date ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeZone: cycle.timezone }).format(new Date(date)) : "To be confirmed";
  return <section aria-label="Fellowship dates" className="grid gap-3 border-b border-bybs-border bg-bybs-pale px-4 py-4 text-sm sm:grid-cols-2 sm:px-6">
    <p><span className="font-bold text-bybs-navy">{cycle.name}</span><span className="block mt-1 text-bybs-body">{cycle.cohortName}</span></p>
    <p className="sm:text-right"><span className="font-semibold text-bybs-navy">Applications</span><span className="block mt-1 text-bybs-body">{format(cycle.applicationsOpenAt)} – {format(cycle.applicationsCloseAt)} ({cycle.timezone})</span></p>
    {(cycle.fellowshipStartAt || cycle.fellowshipEndAt) ? <p className="sm:col-span-2 text-bybs-body">Fellowship dates: {format(cycle.fellowshipStartAt)} – {format(cycle.fellowshipEndAt)}</p> : null}
    {cycle.sessionSchedule?.length ? <p className="sm:col-span-2 text-bybs-body">Sessions: {cycle.sessionSchedule.map((item) => `${item.day} ${item.startsAt}–${item.endsAt}`).join(" · ")} ({cycle.timezone})</p> : null}
  </section>;
}

function StepIndicator({ step }) {
  const labels = ["About you", "Your story", "Your commitment", "Review"];
  return <nav aria-label="Application progress" className="border-b border-bybs-border bg-white px-4 py-4 sm:px-6">
    <ol className="grid grid-cols-4 gap-2">
      {labels.map((label, index) => {
        const number = index + 1;
        const complete = number < step;
        return <li aria-current={number === step ? "step" : undefined} className="min-w-0" key={label}>
          <div className={`flex items-center gap-2 text-xs font-semibold ${number === step ? "text-bybs-blue" : complete ? "text-bybs-body" : "text-bybs-muted"}`}>
            <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${number === step ? "bg-bybs-blue text-white" : complete ? "bg-bybs-pale text-bybs-blue" : "bg-bybs-page"}`}>{complete ? <Check aria-hidden="true" className="h-4 w-4" /> : number}</span>
            <span className="hidden sm:block">{label}</span>
          </div>
        </li>;
      })}
    </ol>
  </nav>;
}

function Notice({ tone = "info", children }) {
  const color = tone === "error" ? "border-bybs-rose bg-bybs-blush text-bybs-navy" : "border-bybs-blue bg-bybs-pale text-bybs-navy";
  return <p aria-live="polite" className={`rounded-md border-l-4 px-4 py-3 text-sm leading-6 ${color}`} role={tone === "error" ? "alert" : "status"}>{children}</p>;
}

function ApplicationFields({ form, setForm, step }) {
  const update = (section, key, value) => setForm((previous) => ({ ...previous, [section]: { ...previous[section], [key]: value } }));
  const personal = form.personalDetails;
  const story = form.story;
  const prefs = form.preferences;

  if (step === 1) return <div className="grid gap-5 sm:grid-cols-2">
    <Field label="First name" required><input autoComplete="given-name" className={inputClass()} maxLength={80} onChange={(e) => update("personalDetails", "firstName", e.target.value)} required value={personal.firstName} /></Field>
    <Field label="Last name" required><input autoComplete="family-name" className={inputClass()} maxLength={80} onChange={(e) => update("personalDetails", "lastName", e.target.value)} required value={personal.lastName} /></Field>
    <Field label="Email address" required hint="We will use this to verify your application and send updates."><input autoComplete="email" className={inputClass()} maxLength={180} onChange={(e) => update("personalDetails", "email", e.target.value)} required type="email" value={personal.email} /></Field>
    <Field label="Phone number" required><PhoneInput onChange={(phone) => update("personalDetails", "phone", phone)} required value={personal.phone} /></Field>
    <Field label="Country of residence" required><select className={inputClass()} onChange={(e) => update("personalDetails", "country", e.target.value)} required value={personal.country}>
      {!COUNTRY_CODES.some(({ country }) => country === personal.country) ? <option value={personal.country}>{personal.country}</option> : null}
      {COUNTRY_CODES.map(({ country }) => <option key={country} value={country}>{country}</option>)}
    </select></Field>
    <Field label="City or town"><input autoComplete="address-level2" className={inputClass()} maxLength={100} onChange={(e) => update("personalDetails", "city", e.target.value)} value={personal.city} /></Field>
    <Field label="Age range" required><select className={inputClass()} onChange={(e) => update("personalDetails", "ageRange", e.target.value)} value={personal.ageRange}><option value="18-24">18–24</option><option value="25-34">25–34</option><option value="35-44">35–44</option><option value="45+">45+</option><option value="preferNotToSay">Prefer not to say</option></select></Field>
    <Field label="Occupation or current role" required><input autoComplete="organization-title" className={inputClass()} maxLength={120} onChange={(e) => update("personalDetails", "occupation", e.target.value)} required value={personal.occupation} /></Field>
    <Field hint="At least 10 characters." label="Where are you in life right now?" required><textarea className={inputClass("min-h-28 resize-y")} maxLength={500} minLength={10} onChange={(e) => update("personalDetails", "currentStageOfLife", e.target.value)} required value={personal.currentStageOfLife} /></Field>
    <Field hint="Optional" label="Professional profile or portfolio URL"><input autoComplete="url" className={inputClass()} maxLength={2048} onChange={(e) => update("personalDetails", "professionalProfile", e.target.value)} type="url" value={personal.professionalProfile} /></Field>
  </div>;

  if (step === 2) return <div className="grid gap-5">
    <Field hint="What draws you to this fellowship? (20–2,000 characters)" label="Why do you want to join BYBS?" required><textarea className={inputClass("min-h-32 resize-y")} maxLength={2000} minLength={20} onChange={(e) => update("story", "whyJoin", e.target.value)} required value={story.whyJoin} /></Field>
    <Field hint="What would you like to learn, change, or achieve? (20–2,000 characters)" label="What are your growth goals?" required><textarea className={inputClass("min-h-32 resize-y")} maxLength={2000} minLength={20} onChange={(e) => update("story", "growthGoals", e.target.value)} required value={story.growthGoals} /></Field>
    <Field hint="10–1,500 characters" label="What is a challenge you are currently navigating?" required><textarea className={inputClass("min-h-28 resize-y")} maxLength={1500} minLength={10} onChange={(e) => update("story", "currentChallenge", e.target.value)} required value={story.currentChallenge} /></Field>
    <Field hint="10–1,500 characters" label="How would you contribute to a supportive learning community?" required><textarea className={inputClass("min-h-28 resize-y")} maxLength={1500} minLength={10} onChange={(e) => update("story", "communityContribution", e.target.value)} required value={story.communityContribution} /></Field>
  </div>;

  if (step === 3) return <div className="grid gap-6">
    <fieldset><legend className="text-sm font-semibold text-bybs-navy">Which growth areas are you most interested in? Choose at least one.</legend>
      <div className="mt-3 grid gap-2">
        {focusAreas.map(([value, label]) => <label className="flex min-h-11 items-start gap-3 rounded-md border border-bybs-border px-3 py-3 text-sm text-bybs-body" key={value}>
          <input checked={prefs.growthFocusAreas.includes(value)} className="mt-0.5 h-4 w-4 accent-bybs-blue" onChange={(e) => update("preferences", "growthFocusAreas", e.target.checked ? [...prefs.growthFocusAreas, value] : prefs.growthFocusAreas.filter((item) => item !== value))} type="checkbox" />{label}
        </label>)}
      </div>
    </fieldset>
    <Field label="Where did you hear about BYBS?" required><select className={inputClass()} onChange={(e) => update("preferences", "howHeardAboutBybs", e.target.value)} value={prefs.howHeardAboutBybs}>{["BYBS website", "Social media", "BYBS mentor", "Friend or referral", "Community event", "WhatsApp", "Other"].map((item) => <option key={item}>{item}</option>)}</select></Field>
    {prefs.howHeardAboutBybs === "Other" ? <Field label="Please tell us where" required><input className={inputClass()} maxLength={120} onChange={(e) => update("preferences", "otherReferral", e.target.value)} required value={prefs.otherReferral} /></Field> : null}
    <Field label="Computer access" required><select className={inputClass()} onChange={(e) => update("preferences", "computerAccess", e.target.value)} value={prefs.computerAccess}><option value="personal">I have my own computer</option><option value="shared">I can access a shared computer</option><option value="noAccess">I do not currently have computer access</option></select></Field>
    <Field label="Internet access for online sessions" required><select className={inputClass()} onChange={(e) => update("preferences", "internetReadiness", e.target.value)} value={prefs.internetReadiness}><option value="reliable">Usually reliable</option><option value="limited">Limited or inconsistent</option><option value="unavailable">Not currently available</option></select></Field>
    <label className="flex items-start gap-3 rounded-md border border-bybs-border p-4 text-sm leading-6 text-bybs-body"><input checked={prefs.availabilityConfirmed} className="mt-1 h-4 w-4 accent-bybs-blue" onChange={(e) => update("preferences", "availabilityConfirmed", e.target.checked)} required type="checkbox" />I have reviewed the fellowship schedule and can make a reasonable commitment to participate.</label>
  </div>;

  return null;
}

function ReviewSection({ form, consent, setConsent }) {
  const lines = [
    ["Name", `${form.personalDetails.firstName} ${form.personalDetails.lastName}`],
    ["Email", form.personalDetails.email], ["Phone", form.personalDetails.phone],
    ["Country", form.personalDetails.country], ["Occupation", form.personalDetails.occupation],
    ["Why BYBS", form.story.whyJoin], ["Growth goals", form.story.growthGoals],
    ["Growth areas", form.preferences.growthFocusAreas.map((area) => focusAreas.find(([value]) => value === area)?.[1]).join(", ")]
  ];
  return <div className="space-y-5">
    <dl className="grid gap-4 sm:grid-cols-2">{lines.map(([label, value]) => <div className="min-w-0 border-b border-bybs-border pb-3" key={label}><dt className="text-xs font-bold uppercase text-bybs-muted">{label}</dt><dd className="mt-1 whitespace-pre-wrap break-words text-sm leading-6 text-bybs-navy">{value || "Not provided"}</dd></div>)}</dl>
    <p className="text-sm leading-6 text-bybs-body">Submitting sends your application to the BYBS team for consideration. It does not guarantee admission. You can edit each section before submitting.</p>
    <div className="space-y-3">
      {[["accuracyConfirmed", "I confirm the information in this application is accurate to the best of my knowledge."], ["dataProcessingConsent", <>I understand that BYBS will use my information to process this application in line with its <a className="font-semibold text-bybs-blue underline" href={privacyPolicyUrl} rel="noreferrer" target="_blank">Privacy Policy</a>.</>], ["contactConsent", "I agree that BYBS may contact me about this application and related fellowship next steps."]].map(([key, label]) => <label className="flex items-start gap-3 text-sm leading-6 text-bybs-body" key={key}><input checked={consent[key]} className="mt-1 h-4 w-4 accent-bybs-blue" onChange={(e) => setConsent((previous) => ({ ...previous, [key]: e.target.checked }))} required type="checkbox" />{label}</label>)}
    </div>
  </div>;
}

export function FellowshipApplicationPage() {
  const { slug = "" } = useParams();
  const navigate = useNavigate();
  const tokenKey = `bybs-fellowship-application:${slug}`;
  const [cycle, setCycle] = useState(null);
  const [status, setStatus] = useState("loading");
  const [form, setForm] = useState(emptyForm);
  const [step, setStep] = useState(1);
  const [accessToken, setAccessToken] = useState("");
  const [emailVerified, setEmailVerified] = useState(false);
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);
  const [consent, setConsent] = useState({ accuracyConfirmed: false, dataProcessingConsent: false, contactConsent: false });
  const [resumeEmail, setResumeEmail] = useState("");
  const [resumeRequested, setResumeRequested] = useState(false);
  const [receipt, setReceipt] = useState(null);
  const isOpen = cycle?.status === "open";

  useEffect(() => {
    let active = true;
    studentApi.getPublicApplicationCycle(slug).then(async ({ data }) => {
      if (!active) return;
      setCycle(data);
      if (data.status !== "open") { setStatus("closed"); return; }
      const savedToken = sessionStorage.getItem(tokenKey) || "";
      if (!savedToken) { setStatus("ready"); return; }
      try {
        const draft = await studentApi.getFellowshipDraft(savedToken);
        if (!active) return;
        setAccessToken(savedToken);
        setForm({ personalDetails: { ...emptyForm.personalDetails, ...draft.data.personalDetails }, story: { ...emptyForm.story, ...draft.data.story }, preferences: { ...emptyForm.preferences, ...draft.data.preferences } });
        setStep(Math.min(4, Math.max(1, draft.data.currentStep || 1)));
        setEmailVerified(draft.data.emailVerified);
        if (draft.data.status === "submitted") setReceipt(draft.data);
        setStatus("ready");
      } catch {
        sessionStorage.removeItem(tokenKey);
        setStatus("ready");
        setNotice({ tone: "info", text: "Your browser session expired. Enter your application email below to request a secure resume link." });
      }
    }).catch((error) => {
      if (active) { setNotice({ tone: "error", text: error.message || "This fellowship could not be found." }); setStatus("notFound"); }
    });
    return () => { active = false; };
  }, [slug, tokenKey]);

  const canContinue = useMemo(() => step < 4 || Object.values(consent).every(Boolean), [step, consent]);

  async function continueStep(event) {
    event.preventDefault();
    setNotice(null);
    if (step === 3 && !form.preferences.growthFocusAreas.length) {
      setNotice({ tone: "error", text: "Choose at least one growth area to continue." });
      return;
    }
    setBusy(true);
    try {
      if (!accessToken && step === 1) {
        const response = await studentApi.startFellowshipApplication(slug, { personalDetails: form.personalDetails });
        const token = response.data.accessToken;
        sessionStorage.setItem(tokenKey, token);
        setAccessToken(token);
        setNotice({ tone: "info", text: response.data.emailStatus === "sent" ? "We sent a secure email verification and resume link. You can continue here, too." : "Your draft is saved in this browser. Email delivery is not currently available, so use Save and continue later only after email is enabled." });
      } else if (accessToken) {
        const saved = await studentApi.saveFellowshipDraft({ currentStep: Math.min(4, step + 1), personalDetails: form.personalDetails, story: form.story, preferences: form.preferences }, accessToken);
        setEmailVerified(saved.data.emailVerified);
        if (saved.data.verificationEmailStatus) {
          setNotice({ tone: "info", text: saved.data.verificationEmailStatus === "sent" ? "Your email changed. We sent a new verification link to the updated address." : "Your email changed. A new verification link could not be sent right now." });
        }
      }
      if (step === 4) {
        if (!emailVerified) { setNotice({ tone: "error", text: "Verify your email using the secure link we sent before submitting." }); return; }
        const response = await studentApi.submitFellowshipApplication(accessToken, { consent });
        setReceipt(response.data);
        setNotice(null);
        return;
      }
      setStep((previous) => Math.min(4, previous + 1));
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (error) {
      setNotice({ tone: "error", text: error.message || "We could not save this step. Please try again." });
    } finally { setBusy(false); }
  }

  async function previousStep() {
    setNotice(null);
    if (accessToken) {
      setBusy(true);
      try {
        const saved = await studentApi.saveFellowshipDraft({ currentStep: Math.max(1, step - 1), personalDetails: form.personalDetails, story: form.story, preferences: form.preferences }, accessToken);
        setEmailVerified(saved.data.emailVerified);
      }
      catch (error) { setNotice({ tone: "error", text: error.message }); }
      finally { setBusy(false); }
    }
    setStep((previous) => Math.max(1, previous - 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function requestResume(event) {
    event?.preventDefault?.();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(resumeEmail)) {
      setNotice({ tone: "error", text: "Enter a valid email address to request a resume link." });
      return;
    }
    setBusy(true); setNotice(null);
    try {
      const response = await studentApi.requestFellowshipResumeLink(slug, resumeEmail);
      setResumeRequested(true);
      setNotice({ tone: "info", text: response.data.message });
    } catch (error) { setNotice({ tone: "error", text: error.message }); }
    finally { setBusy(false); }
  }

  async function saveAndContinueLater() {
    setBusy(true); setNotice(null);
    try {
      const saved = await studentApi.saveFellowshipDraft({ currentStep: step, personalDetails: form.personalDetails, story: form.story, preferences: form.preferences }, accessToken);
      setEmailVerified(saved.data.emailVerified);
      const link = await studentApi.requestFellowshipResumeLink(slug, form.personalDetails.email);
      setNotice({ tone: "info", text: link.data.message });
    } catch (error) { setNotice({ tone: "error", text: error.message || "We could not save your draft." }); }
    finally { setBusy(false); }
  }

  if (status === "loading") return <div className="grid min-h-screen place-items-center bg-bybs-page p-6"><p aria-live="polite" className="text-sm font-semibold text-bybs-blue" role="status">Loading fellowship details…</p></div>;
  if (status === "notFound") return <main className="mx-auto max-w-2xl p-6"><Notice tone="error">{notice?.text}</Notice><Link className="mt-5 inline-flex text-sm font-semibold text-bybs-blue" to="/">Return home</Link></main>;
  if (receipt) return <div className="min-h-screen bg-bybs-page"><ApplicationHeader subtitle="Your application has been received." title="Thank you for applying" /><main className="mx-auto max-w-3xl px-4 py-8 sm:px-6"><section className="border border-bybs-border bg-white p-5 sm:p-8"><span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-bybs-pale text-bybs-blue"><Check aria-hidden="true" className="h-6 w-6" /></span><h2 className="mt-4 text-xl font-bold text-bybs-navy">Application submitted</h2><p className="mt-2 text-sm leading-6 text-bybs-body">We have received your application for {receipt.fellowshipName || cycle?.name}. Submission does not guarantee admission. The BYBS team will contact you about next steps.</p><p className="mt-5 text-xs font-bold uppercase text-bybs-muted">Reference number</p><p className="mt-1 break-all font-bold text-bybs-blue">{receipt.applicationReference}</p><p className="mt-5 text-sm text-bybs-body">A confirmation email {receipt.confirmationEmailStatus === "sent" ? "has been sent" : "could not be sent at this time"} to {form.personalDetails.email}.</p><Link className="mt-6 inline-flex min-h-11 items-center gap-2 font-semibold text-bybs-blue" to="/">Return to BYBS LMS <ArrowRight aria-hidden="true" className="h-4 w-4" /></Link></section></main></div>;

  return <div className="min-h-screen bg-bybs-page text-bybs-text">
    <ApplicationHeader subtitle="You do not need an LMS account to apply. Your progress is saved as you go." title="Build Your Best Self Fellowship" />
    <main className="mx-auto max-w-4xl px-0 pb-10 sm:px-6 sm:pt-6">
      <section className="overflow-hidden border-b border-bybs-border bg-white sm:border">
        <CycleSummary cycle={cycle} />
        {status === "closed" || !isOpen ? <div className="p-5 sm:p-8"><h2 className="text-lg font-bold text-bybs-navy">Applications are {cycle?.status || "not open"}</h2><p className="mt-2 text-sm leading-6 text-bybs-body">The application form is available only during the published application window. Check the dates above or visit BYBS for future opportunities.</p><Link className="mt-5 inline-flex min-h-11 items-center gap-2 font-semibold text-bybs-blue" to="/">Return home <ArrowRight aria-hidden="true" className="h-4 w-4" /></Link></div> : <>
          <StepIndicator step={step} />
          <form onSubmit={continueStep}>
            <div className="space-y-5 p-4 sm:p-7">
              {notice ? <Notice tone={notice.tone}>{notice.text}</Notice> : null}
              {step === 1 && !accessToken ? <div aria-label="Resume an existing application" className="border-l-4 border-bybs-gold bg-bybs-pale p-4">
                <p className="text-sm font-bold text-bybs-navy">Already started an application?</p>
                <p className="mt-1 text-xs leading-5 text-bybs-body">Request a fresh secure link by email. We will not reveal whether an address matches an application.</p>
                <div className="mt-3 flex flex-col gap-2 sm:flex-row"><input aria-label="Email used for application" className={inputClass("mt-0")} onChange={(e) => setResumeEmail(e.target.value)} placeholder="Email address" type="email" value={resumeEmail} /><button className="min-h-11 shrink-0 rounded-md bg-bybs-blue px-4 text-sm font-bold text-white hover:bg-bybs-blueHover disabled:opacity-60" disabled={busy || resumeRequested} onClick={() => requestResume()} type="button">{resumeRequested ? "Link requested" : "Email resume link"}</button></div>
              </div> : null}
              {step < 4 ? <ApplicationFields form={form} setForm={setForm} step={step} /> : <>
                <ReviewSection consent={consent} form={form} setConsent={setConsent} />
                {!emailVerified ? <Notice tone="info">Email verification is required before submission. Check your inbox for the secure BYBS link. If you need a new one, go back to the first step and request it.</Notice> : <Notice><span className="inline-flex items-center gap-2"><ShieldCheck aria-hidden="true" className="h-4 w-4" />Email verified</span></Notice>}
              </>}
              <div className="flex flex-col-reverse gap-3 border-t border-bybs-border pt-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-col gap-2 sm:flex-row">
                  {step > 1 ? <button className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-bybs-border px-4 text-sm font-bold text-bybs-navy hover:bg-bybs-page disabled:opacity-60" disabled={busy} onClick={previousStep} type="button"><ArrowLeft aria-hidden="true" className="h-4 w-4" />Back</button> : null}
                  {accessToken ? <button className="min-h-11 px-3 text-sm font-semibold text-bybs-blue hover:underline disabled:opacity-60" disabled={busy} onClick={saveAndContinueLater} type="button">Save and continue later</button> : null}
                </div>
                <button className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-bybs-blue px-5 text-sm font-bold text-white hover:bg-bybs-blueHover disabled:cursor-not-allowed disabled:opacity-60" disabled={busy || (step === 4 && (!canContinue || !emailVerified))} type="submit">
                  {busy ? "Saving…" : step === 4 ? "Submit application" : "Save and continue"}{!busy && step < 4 ? <ArrowRight aria-hidden="true" className="h-4 w-4" /> : null}
                </button>
              </div>
              <p className="text-xs leading-5 text-bybs-muted">Your application information is private and is not used to create an LMS account. Read the <a className="font-semibold text-bybs-blue underline" href={privacyPolicyUrl} rel="noreferrer" target="_blank">BYBS Privacy Policy</a>.</p>
            </div>
          </form>
        </>}
      </section>
    </main>
  </div>;
}

export function FellowshipApplicationResumePage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [message, setMessage] = useState("Verifying your secure application link…");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    const token = searchParams.get("token") || "";
    window.history.replaceState({}, document.title, "/apply/resume");
    if (!token) { setMessage("This application link is incomplete. Request a new resume link from the application page."); setFailed(true); return; }
    studentApi.verifyFellowshipApplicationEmail(token).then(({ data }) => {
      if (!active) return;
      sessionStorage.setItem(`bybs-fellowship-application:${data.slug}`, data.accessToken);
      navigate(`/apply/${encodeURIComponent(data.slug)}`, { replace: true });
    }).catch((error) => {
      if (!active) return;
      setMessage(error.message || "This link has expired or already been used. Request a new resume link from the application page.");
      setFailed(true);
    });
    return () => { active = false; };
  }, [navigate, searchParams]);

  return <main className="grid min-h-screen place-items-center bg-bybs-page p-4"><section className="w-full max-w-lg border border-bybs-border bg-white p-6 sm:p-8"><img alt="Build Your Best Self" className="h-12 w-12 object-contain" src="/assets/Logo1.png" /><h1 className="mt-4 text-xl font-bold text-bybs-navy">{failed ? "Application link unavailable" : "One moment"}</h1><p aria-live="polite" className="mt-2 break-words text-sm leading-6 text-bybs-body" role="status">{message}</p>{failed ? <Link className="mt-5 inline-flex min-h-11 items-center gap-2 font-semibold text-bybs-blue" to="/">Return home <ArrowRight aria-hidden="true" className="h-4 w-4" /></Link> : null}</section></main>;
}
