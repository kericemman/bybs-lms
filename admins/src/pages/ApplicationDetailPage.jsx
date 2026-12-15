import { ArrowLeft, Pencil, Save, X } from "lucide-react";
import { Button, Card, PageHeader } from "@bybs/shared";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { inputClassName, textAreaClassName } from "../components/FormField.jsx";
import { adminApi } from "../services/api.js";
import { ApplicationsNavigation } from "./ApplicationsNavigation.jsx";
import { ApplicationAssessmentPanel } from "./ApplicationAssessmentPanel.jsx";
import { useAuth } from "../auth/AuthContext.jsx";

const growthLabels = {
  "identity-self-awareness": "Identity and self-awareness",
  "vision-direction-financial-planning": "Vision, direction and financial planning",
  "career-workplace-readiness": "Career and workplace readiness",
  "personal-brand-digital-positioning": "Personal brand and digital positioning",
  "leadership-innovation-impact": "Leadership, innovation and impact"
};

function dateTime(value, timezone = "Africa/Juba") {
  if (!value) return "Not recorded";
  try { return new Intl.DateTimeFormat(undefined, { dateStyle: "long", timeStyle: "short", timeZone: timezone }).format(new Date(value)); }
  catch { return new Date(value).toLocaleString(); }
}

function DetailItem({ label, value, wide = false }) {
  return <div className={`min-w-0 border-b border-bybs-border pb-3 ${wide ? "sm:col-span-2" : ""}`}><dt className="text-xs font-bold uppercase text-bybs-muted">{label}</dt><dd className="mt-1 whitespace-pre-wrap break-words text-sm leading-6 text-bybs-navy">{value || "Not provided"}</dd></div>;
}

function DetailSection({ title, children }) {
  return <Card><h2 className="mb-4 text-base font-bold text-bybs-navy">{title}</h2><dl className="grid min-w-0 gap-x-6 gap-y-4 sm:grid-cols-2">{children}</dl></Card>;
}

export function ApplicationDetailPage() {
  const { user } = useAuth();
  const { id = "" } = useParams();
  const [application, setApplication] = useState(null);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [noteText, setNoteText] = useState("");
  const [editingNote, setEditingNote] = useState("");
  const [editText, setEditText] = useState("");
  const [isSavingNote, setIsSavingNote] = useState(false);

  async function loadApplication() {
    setError("");
    const response = await adminApi.getFellowshipApplication(id);
    setApplication(response.data);
  }

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    adminApi.getFellowshipApplication(id)
      .then((response) => { if (active) setApplication(response.data); })
      .catch((requestError) => { if (active) setError(requestError.message || "Could not load this submitted application."); })
      .finally(() => { if (active) setIsLoading(false); });
    return () => { active = false; };
  }, [id]);

  async function addNote(event) {
    event.preventDefault(); setIsSavingNote(true); setError("");
    try { await adminApi.addFellowshipApplicationNote(id, { content: noteText }); setNoteText(""); await loadApplication(); }
    catch (requestError) { setError(requestError.message || "Could not save the internal note."); }
    finally { setIsSavingNote(false); }
  }

  async function saveNote(noteId) {
    setIsSavingNote(true); setError("");
    try { await adminApi.updateFellowshipApplicationNote(id, noteId, { content: editText }); setEditingNote(""); setEditText(""); await loadApplication(); }
    catch (requestError) { setError(requestError.message || "Could not update the internal note."); }
    finally { setIsSavingNote(false); }
  }

  if (isLoading) return <p className="py-8 text-sm text-bybs-muted" role="status">Loading application details…</p>;
  if (!application) return <div className="space-y-4"><ApplicationsNavigation /><PageHeader title="Application unavailable" /><p className="text-sm text-bybs-body" role="alert">{error || "This submitted application could not be found."}</p><Button as={Link} to="/applications/all" variant="secondary"><ArrowLeft aria-hidden="true" className="h-4 w-4" />Back to applications</Button></div>;

  const details = application.personalDetails || {};
  const story = application.story || {};
  const preferences = application.preferences || {};
  const consent = application.consent || {};
  const cycle = application.applicationCycle || {};

  return <div className="space-y-5">
    <ApplicationsNavigation />
    <PageHeader actions={<Button as={Link} icon={ArrowLeft} to="/applications/all" variant="secondary">All applications</Button>} description={`${application.applicationReference} · Submitted ${dateTime(application.submittedAt, cycle.timezone)}`} title={`${details.firstName || "Applicant"} ${details.lastName || ""}`} />
    {error ? <p className="rounded-md border border-bybs-rose bg-bybs-blush px-3 py-2 text-sm text-bybs-navy" role="alert">{error}</p> : null}
    <Card className="bg-bybs-pale">
      <p className="text-xs font-bold uppercase text-bybs-muted">Fellowship cycle</p>
      <p className="mt-1 text-base font-bold text-bybs-navy">{cycle.name || "Cycle unavailable"}</p>
      <p className="mt-1 text-sm text-bybs-body">{application.cohort?.title || "Cohort unavailable"} · Reference {application.applicationReference}</p>
      <p className="mt-1 text-xs text-bybs-muted">Submission times shown in {cycle.timezone || "Africa/Juba"}</p>
    </Card>

    <DetailSection title="1. Personal details">
      <DetailItem label="First name" value={details.firstName} /><DetailItem label="Last name" value={details.lastName} />
      <DetailItem label="Email address" value={details.email} /><DetailItem label="Phone number" value={details.phone} />
      <DetailItem label="Country" value={details.country} /><DetailItem label="City or town" value={details.city} />
      <DetailItem label="Age range" value={details.ageRange === "preferNotToSay" ? "Prefer not to say" : details.ageRange} />
      <DetailItem label="Occupation or current role" value={details.occupation} />
      <DetailItem label="Professional profile" value={details.professionalProfile} wide />
      <DetailItem label="Current stage of life" value={details.currentStageOfLife} wide />
    </DetailSection>

    <DetailSection title="2. Your story">
      <DetailItem label="Why join BYBS?" value={story.whyJoin} wide />
      <DetailItem label="Growth goals" value={story.growthGoals} wide />
      <DetailItem label="Current challenge" value={story.currentChallenge} wide />
      <DetailItem label="Community contribution" value={story.communityContribution} wide />
    </DetailSection>

    <DetailSection title="3. Preferences and commitment">
      <DetailItem label="Session availability" value={preferences.availabilityConfirmed ? "Confirmed" : "Not confirmed"} />
      <DetailItem label="Preferred growth areas" value={(preferences.growthFocusAreas || []).map((value) => growthLabels[value] || value).join(", ")} wide />
      <DetailItem label="Referral source" value={preferences.howHeardAboutBybs === "Other" && preferences.otherReferral ? `Other: ${preferences.otherReferral}` : preferences.howHeardAboutBybs} />
      <DetailItem label="Computer access" value={{ personal: "Personal computer", shared: "Shared computer", noAccess: "No current access" }[preferences.computerAccess]} />
      <DetailItem label="Internet readiness" value={{ reliable: "Usually reliable", limited: "Limited or inconsistent", unavailable: "Not currently available" }[preferences.internetReadiness]} />
      <DetailItem label="Fellowship schedule" value={(cycle.sessionSchedule || []).map((session) => `${session.day}: ${session.startsAt}–${session.endsAt}`).join("\n")} wide />
    </DetailSection>

    <DetailSection title="4. Review and consent">
      <DetailItem label="Application reference" value={application.applicationReference} />
      <DetailItem label="Submitted" value={dateTime(application.submittedAt, cycle.timezone)} />
      <DetailItem label="Accuracy confirmed" value={consent.accuracyConfirmed ? "Yes" : "No"} />
      <DetailItem label="Data processing consent" value={consent.dataProcessingConsent ? "Yes" : "No"} />
      <DetailItem label="Contact consent" value={consent.contactConsent ? "Yes" : "No"} />
      <DetailItem label="Consent version" value={consent.version} />
      <DetailItem label="Consent recorded" value={dateTime(consent.acceptedAt, cycle.timezone)} />
      <DetailItem label="Privacy policy" value={consent.privacyPolicyUrl} wide />
    </DetailSection>

    <ApplicationAssessmentPanel application={application} onChanged={loadApplication} />

    {user?.role !== "adminManager" ? <Card>
      <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-base font-bold text-bybs-navy">Internal notes</h2><p className="mt-1 text-sm text-bybs-muted">Visible only to authorized administrators. Notes are separate from the applicant’s original responses.</p></div></div>
      <div className="mt-4 space-y-3">
        {(application.internalNotes || []).map((note) => <article className="border-t border-bybs-border pt-3" key={note._id}>
          {editingNote === note._id ? <div className="space-y-2"><textarea aria-label="Edit internal note" className={textAreaClassName} maxLength={3000} onChange={(event) => setEditText(event.target.value)} value={editText} /><div className="flex gap-2"><Button disabled={isSavingNote || !editText.trim()} icon={Save} onClick={() => saveNote(note._id)} size="sm" type="button">Save note</Button><Button icon={X} onClick={() => setEditingNote("")} size="sm" type="button" variant="secondary">Cancel</Button></div></div> : <>
            <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs font-semibold text-bybs-navy">{note.author?.name || "Administrator"} · {dateTime(note.createdAt, cycle.timezone)}{note.updatedAt && new Date(note.updatedAt).getTime() > new Date(note.createdAt).getTime() + 1000 ? ` · Edited ${dateTime(note.updatedAt, cycle.timezone)}` : ""}</p><Button aria-label="Edit internal note" icon={Pencil} onClick={() => { setEditingNote(note._id); setEditText(note.content); }} size="sm" type="button" variant="secondary" /></div>
            <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-bybs-body">{note.content}</p>
          </>}
        </article>)}
        {!application.internalNotes?.length ? <p className="text-sm text-bybs-muted">No internal notes yet.</p> : null}
      </div>
      <form className="mt-5 border-t border-bybs-border pt-4" onSubmit={addNote}><label className="block text-sm font-semibold text-bybs-navy" htmlFor="application-note">Add an internal note</label><textarea className={`${textAreaClassName} mt-2`} id="application-note" maxLength={3000} onChange={(event) => setNoteText(event.target.value)} placeholder="Administrative coordination note" required value={noteText} /><div className="mt-3 flex justify-end"><Button disabled={isSavingNote || !noteText.trim()} type="submit">{isSavingNote ? "Saving…" : "Add note"}</Button></div></form>
    </Card> : null}
  </div>;
}
