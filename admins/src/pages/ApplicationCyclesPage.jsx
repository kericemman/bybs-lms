import { Archive, Eye, Plus, Save, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Button, Card, DataTable, PageHeader, RichTextEditor, SafeHtml, StatusBadge } from "@bybs/shared";
import { FilterBar } from "../components/FilterBar.jsx";
import { FormField, inputClassName, textAreaClassName } from "../components/FormField.jsx";
import { adminApi } from "../services/api.js";
import { formatInTimezone, fromDateTimeInput, toDateTimeInput } from "../utils/timezone.js";
import { ApplicationsNavigation } from "./ApplicationsNavigation.jsx";

const initialForm = {
  name: "",
  cohort: "",
  slug: "",
  description: "",
  applicationsOpenAt: "",
  applicationsCloseAt: "",
  fellowshipStartAt: "",
  fellowshipEndAt: "",
  sessionSchedule: [],
  timezone: "Africa/Harare",
  eligibilityInfo: "",
  maximumAdmissions: ""
};

const statusOptions = [
  { value: "draft", label: "Draft" },
  { value: "upcoming", label: "Upcoming" },
  { value: "open", label: "Open" },
  { value: "closed", label: "Closed" },
  { value: "archived", label: "Archived" }
];

const weekdays = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];

function displayDay(day) {
  return day ? `${day[0].toUpperCase()}${day.slice(1)}` : "";
}

function cycleForm(cycle) {
  const timezone = cycle.timezone || "Africa/Harare";
  return {
    name: cycle.name || "",
    cohort: cycle.cohort?._id || cycle.cohort || "",
    slug: cycle.slug || "",
    description: cycle.description || "",
    applicationsOpenAt: toDateTimeInput(cycle.applicationsOpenAt, timezone),
    applicationsCloseAt: toDateTimeInput(cycle.applicationsCloseAt, timezone),
    fellowshipStartAt: toDateTimeInput(cycle.fellowshipStartAt, timezone),
    fellowshipEndAt: toDateTimeInput(cycle.fellowshipEndAt, timezone),
    sessionSchedule: cycle.sessionSchedule || [],
    timezone,
    eligibilityInfo: cycle.eligibilityInfo || "",
    maximumAdmissions: cycle.maximumAdmissions || ""
  };
}

function cyclePayload(form) {
  return {
    ...form,
    applicationsOpenAt: fromDateTimeInput(form.applicationsOpenAt, form.timezone),
    applicationsCloseAt: fromDateTimeInput(form.applicationsCloseAt, form.timezone),
    fellowshipStartAt: fromDateTimeInput(form.fellowshipStartAt, form.timezone),
    fellowshipEndAt: fromDateTimeInput(form.fellowshipEndAt, form.timezone),
    maximumAdmissions: form.maximumAdmissions === "" ? "" : Number(form.maximumAdmissions)
  };
}

function applicationWindow(cycle) {
  const timezone = cycle.timezone || "Africa/Harare";
  return (
    <div className="min-w-52 space-y-1">
      <p>Opens: {formatInTimezone(cycle.applicationsOpenAt, timezone)}</p>
      <p>Closes: {formatInTimezone(cycle.applicationsCloseAt, timezone)}</p>
      <p className="text-xs text-bybs-muted">{timezone}</p>
    </div>
  );
}

export function ApplicationCyclesPage() {
  const [cycles, setCycles] = useState([]);
  const [cohorts, setCohorts] = useState([]);
  const [filters, setFilters] = useState({ search: "", cohort: "", status: "" });
  const [form, setForm] = useState(initialForm);
  const [editingId, setEditingId] = useState(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [previewCycle, setPreviewCycle] = useState(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function loadData(nextFilters = filters) {
    const [cycleResponse, cohortResponse] = await Promise.all([
      adminApi.listApplicationCycles(nextFilters),
      adminApi.listCohorts()
    ]);
    setCycles(cycleResponse.data);
    setCohorts(cohortResponse.data);
  }

  useEffect(() => {
    setIsLoading(true);
    loadData().catch((requestError) => setError(requestError.message)).finally(() => setIsLoading(false));
  }, [filters]);

  function resetForm() {
    setForm(initialForm);
    setEditingId(null);
    setIsFormOpen(false);
  }

  function startEdit(cycle) {
    setEditingId(cycle._id);
    setForm(cycleForm(cycle));
    setIsFormOpen(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function updateSession(index, key, value) {
    setForm((current) => ({
      ...current,
      sessionSchedule: current.sessionSchedule.map((session, itemIndex) => itemIndex === index ? { ...session, [key]: value } : session)
    }));
  }

  async function performAction(cycle, action, label) {
    setError("");
    setSuccess("");
    try {
      await action(cycle._id);
      await loadData();
      setSuccess(`${cycle.name}: ${label}.`);
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setSuccess("");
    setIsSubmitting(true);
    try {
      const payload = cyclePayload(form);
      if (editingId) {
        await adminApi.updateApplicationCycle(editingId, payload);
      } else {
        await adminApi.createApplicationCycle({ ...payload, publicationStatus: "draft", applicationStatus: "automatic" });
      }
      resetForm();
      await loadData();
      setSuccess(editingId ? "Application cycle updated." : "Draft application cycle created.");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setIsSubmitting(false);
    }
  }

  const columns = [
    { key: "name", header: "Fellowship", render: (cycle) => <div className="min-w-48"><p className="font-semibold text-bybs-navy">{cycle.name}</p><p className="mt-1 text-xs text-bybs-muted">{cycle.cohort?.title || "Cohort"} · /{cycle.slug}</p></div> },
    { key: "window", header: "Application window", render: applicationWindow },
    { key: "fellowship", header: "Fellowship dates", render: (cycle) => <div className="min-w-40">{formatInTimezone(cycle.fellowshipStartAt, cycle.timezone)}<br />{formatInTimezone(cycle.fellowshipEndAt, cycle.timezone)}</div> },
    { key: "status", header: "Status", render: (cycle) => (
      <StatusBadge
        status={cycle.effectiveStatus}
        tone={{ open: "success", upcoming: "info", closed: "neutral", draft: "neutral", archived: "neutral" }[cycle.effectiveStatus]}
      />
    ) },
    {
      key: "actions",
      header: "Actions",
      render: (cycle) => (
        <div className="flex min-w-64 flex-wrap gap-2">
          <Button aria-label={`Preview ${cycle.name}`} icon={Eye} onClick={() => setPreviewCycle(cycle)} size="sm" title="Preview public information" type="button" variant="secondary" />
          {cycle.effectiveStatus !== "archived" ? <Button onClick={() => startEdit(cycle)} size="sm" type="button" variant="secondary">Edit</Button> : null}
          {cycle.publicationStatus !== "archived" ? (
            <>
              <Button onClick={() => performAction(cycle, (id) => adminApi.updateApplicationCycle(id, { publicationStatus: cycle.publicationStatus === "published" ? "draft" : "published" }), cycle.publicationStatus === "published" ? "unpublished" : "published")} size="sm" type="button" variant="secondary">
                {cycle.publicationStatus === "published" ? "Unpublish" : "Publish"}
              </Button>
              {cycle.publicationStatus === "published" && (cycle.applicationStatus === "closed" || cycle.effectiveStatus !== "closed") ? (
                <Button onClick={() => performAction(cycle, cycle.applicationStatus === "closed" ? adminApi.reopenApplicationCycle : adminApi.closeApplicationCycle, cycle.applicationStatus === "closed" ? "returned to automatic dates" : "closed early")} size="sm" type="button" variant="secondary">
                  {cycle.applicationStatus === "closed" ? "Reopen" : "Close now"}
                </Button>
              ) : null}
              <Button aria-label={`Archive ${cycle.name}`} icon={Archive} onClick={() => window.confirm(`Archive ${cycle.name}? This keeps the record but removes it from public listings.`) && performAction(cycle, adminApi.archiveApplicationCycle, "archived")} size="sm" title="Archive cycle" type="button" variant="secondary" />
            </>
          ) : null}
        </div>
      )
    }
  ];

  return (
    <div className="space-y-6">
      <ApplicationsNavigation />
      <PageHeader
        actions={<Button icon={isFormOpen ? X : Plus} onClick={() => isFormOpen ? resetForm() : setIsFormOpen(true)} type="button" variant={isFormOpen ? "secondary" : "primary"}>{isFormOpen ? "Close form" : "Create application cycle"}</Button>}
        description="Configure fellowship application windows and the public information shown on the LMS homepage."
        title="Application Cycles"
      />

      {error ? <p className="rounded-md bg-bybs-blush px-3 py-2 text-sm text-bybs-rose" role="alert">{error}</p> : null}
      {success ? <p className="rounded-md bg-bybs-pale px-3 py-2 text-sm font-medium text-bybs-navy" role="status">{success}</p> : null}

      {isFormOpen ? (
        <Card>
          <form className="grid gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(18rem,0.8fr)]" onSubmit={handleSubmit}>
            <div className="grid min-w-0 gap-4 sm:grid-cols-2">
              <FormField label="Fellowship name">
                <input className={inputClassName} maxLength={160} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} required value={form.name} />
              </FormField>
              <FormField label="Associated cohort">
                <select className={inputClassName} onChange={(event) => setForm((current) => ({ ...current, cohort: event.target.value }))} required value={form.cohort}>
                  <option value="">Choose an existing cohort</option>
                  {cohorts.map((cohort) => <option key={cohort._id} value={cohort._id}>{cohort.title}</option>)}
                </select>
              </FormField>
              <FormField label="URL slug" hint="Unique public URL identifier; for example, leadership-fellowship-2027.">
                <input className={inputClassName} onChange={(event) => setForm((current) => ({ ...current, slug: event.target.value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") }))} required value={form.slug} />
              </FormField>
              <FormField label="Timezone" hint="Application dates and session times are interpreted in this timezone.">
                <input className={inputClassName} onChange={(event) => setForm((current) => ({ ...current, timezone: event.target.value }))} required value={form.timezone} />
              </FormField>
              <FormField label="Applications open">
                <input className={inputClassName} onChange={(event) => setForm((current) => ({ ...current, applicationsOpenAt: event.target.value }))} required type="datetime-local" value={form.applicationsOpenAt} />
              </FormField>
              <FormField label="Applications close">
                <input className={inputClassName} onChange={(event) => setForm((current) => ({ ...current, applicationsCloseAt: event.target.value }))} required type="datetime-local" value={form.applicationsCloseAt} />
              </FormField>
              <FormField label="Fellowship starts">
                <input className={inputClassName} onChange={(event) => setForm((current) => ({ ...current, fellowshipStartAt: event.target.value }))} type="datetime-local" value={form.fellowshipStartAt} />
              </FormField>
              <FormField label="Fellowship ends">
                <input className={inputClassName} onChange={(event) => setForm((current) => ({ ...current, fellowshipEndAt: event.target.value }))} type="datetime-local" value={form.fellowshipEndAt} />
              </FormField>
              <FormField label="Maximum admissions (optional)">
                <input className={inputClassName} min="1" onChange={(event) => setForm((current) => ({ ...current, maximumAdmissions: event.target.value }))} type="number" value={form.maximumAdmissions} />
              </FormField>
              <div className="sm:col-span-2">
                <FormField label="Short fellowship description">
                  <textarea className={textAreaClassName} maxLength={1200} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} value={form.description} />
                </FormField>
              </div>
              <div className="sm:col-span-2">
                <FormField hint="These requirements appear on the public eligibility page. Use headings, lists, and links to make them easy to scan." label="Eligibility requirements">
                  <RichTextEditor id="application-cycle-eligibility" minHeightClassName="min-h-40" onChange={(eligibilityInfo) => setForm((current) => ({ ...current, eligibilityInfo }))} placeholder="Describe who can apply and any requirements they should meet." value={form.eligibilityInfo} />
                </FormField>
              </div>
              <div className="sm:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-bybs-navy">Session schedule</h3>
                    <p className="mt-1 text-xs text-bybs-muted">Times use {form.timezone || "the selected timezone"}.</p>
                  </div>
                  <Button disabled={form.sessionSchedule.length >= 7} onClick={() => setForm((current) => ({ ...current, sessionSchedule: [...current.sessionSchedule, { day: weekdays.find((day) => !current.sessionSchedule.some((session) => session.day === day)) || "monday", startsAt: "14:00", endsAt: "16:00" }] }))} size="sm" type="button" variant="secondary">Add day</Button>
                </div>
                <div className="mt-3 space-y-3">
                  {form.sessionSchedule.map((session, index) => (
                    <div className="grid gap-3 sm:grid-cols-[1fr_1fr_1fr_auto]" key={`${session.day}-${index}`}>
                      <select aria-label="Session day" className={inputClassName} onChange={(event) => updateSession(index, "day", event.target.value)} value={session.day}>
                        {weekdays.map((day) => <option disabled={form.sessionSchedule.some((item, itemIndex) => item.day === day && itemIndex !== index)} key={day} value={day}>{displayDay(day)}</option>)}
                      </select>
                      <input aria-label="Session start time" className={inputClassName} onChange={(event) => updateSession(index, "startsAt", event.target.value)} type="time" value={session.startsAt} />
                      <input aria-label="Session end time" className={inputClassName} onChange={(event) => updateSession(index, "endsAt", event.target.value)} type="time" value={session.endsAt} />
                      <Button aria-label={`Remove ${displayDay(session.day)} schedule`} onClick={() => setForm((current) => ({ ...current, sessionSchedule: current.sessionSchedule.filter((_, itemIndex) => itemIndex !== index) }))} size="sm" type="button" variant="secondary">Remove</Button>
                    </div>
                  ))}
                </div>
              </div>
              <div className="flex flex-wrap gap-2 sm:col-span-2">
                <Button disabled={isSubmitting} icon={Save} type="submit">{isSubmitting ? "Saving..." : editingId ? "Save changes" : "Save as draft"}</Button>
                <Button onClick={resetForm} type="button" variant="secondary">Cancel</Button>
              </div>
            </div>

            <aside className="min-w-0 border-t border-bybs-border pt-5 xl:border-l xl:border-t-0 xl:pl-6 xl:pt-0">
              <p className="text-xs font-bold uppercase text-bybs-blue">Public preview</p>
              <h2 className="mt-3 text-xl font-bold text-bybs-navy">{form.name || "Fellowship name"}</h2>
              <p className="mt-1 text-sm text-bybs-muted">{cohorts.find((cohort) => cohort._id === form.cohort)?.title || "Associated cohort"}</p>
              <p className="mt-4 whitespace-pre-wrap text-sm leading-6 text-bybs-body">{form.description || "The short fellowship description will appear here."}</p>
              <p className="mt-4 text-sm font-semibold text-bybs-navy">Application window</p>
              <p className="mt-1 text-sm text-bybs-body">Timezone: {form.timezone || "not set"}</p>
              <p className="text-sm text-bybs-body">Opens {form.applicationsOpenAt || "not set"}</p>
              <p className="text-sm text-bybs-body">Closes {form.applicationsCloseAt || "not set"}</p>
              {form.fellowshipStartAt || form.fellowshipEndAt ? <p className="mt-3 text-sm text-bybs-body">Fellowship dates: {form.fellowshipStartAt || "not set"} – {form.fellowshipEndAt || "not set"}</p> : null}
              {form.sessionSchedule.length ? <p className="mt-3 text-sm text-bybs-body">Sessions: {form.sessionSchedule.map(({ day, startsAt, endsAt }) => `${displayDay(day)} ${startsAt}-${endsAt}`).join(" · ")}</p> : null}
              {form.eligibilityInfo ? <><p className="mt-4 text-sm font-semibold text-bybs-navy">Eligibility</p><SafeHtml className="mt-1 text-sm leading-6 text-bybs-body [&_h2]:mt-3 [&_h2]:font-semibold [&_h2]:text-bybs-navy [&_h3]:mt-3 [&_h3]:font-semibold [&_h3]:text-bybs-blue [&_ol]:ml-5 [&_ol]:list-decimal [&_p]:my-2 [&_ul]:ml-5 [&_ul]:list-disc" html={form.eligibilityInfo} /></> : null}
              <p className="mt-4 text-xs text-bybs-muted">This cycle remains unpublished until you publish it from the list.</p>
            </aside>
          </form>
        </Card>
      ) : null}

      <FilterBar cohorts={cohorts} filters={filters} onChange={setFilters} onReset={() => setFilters({ search: "", cohort: "", status: "" })} statuses={statusOptions} placeholder="Search application cycles" />

      {isLoading ? <p className="py-8 text-center text-sm text-bybs-muted" role="status">Loading application cycles...</p> : (
        <DataTable
          columns={columns}
          emptyDescription="Create an application cycle and keep it as a draft until its public information is ready."
          emptyTitle="No application cycles"
          label="Application cycles"
          rows={cycles}
        />
      )}

      {previewCycle ? (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto overscroll-contain bg-bybs-navy/50 px-3 py-6 sm:items-center" onClick={() => setPreviewCycle(null)}>
          <div aria-labelledby="cycle-preview-title" aria-modal="true" className="my-auto w-full max-w-2xl rounded-md bg-white p-5 shadow-xl sm:p-7" onClick={(event) => event.stopPropagation()} role="dialog">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase text-bybs-blue">Public preview · {previewCycle.cohort?.title || "BYBS Fellowship"}</p>
                <h2 className="mt-2 text-2xl font-semibold text-bybs-navy" id="cycle-preview-title">{previewCycle.name}</h2>
              </div>
              <Button aria-label="Close preview" icon={X} onClick={() => setPreviewCycle(null)} size="icon" type="button" variant="secondary" />
            </div>
            <p className="mt-4 whitespace-pre-wrap text-sm leading-6 text-bybs-body">{previewCycle.description || "No description provided."}</p>
            <p className="mt-4 text-sm font-semibold text-bybs-navy">Application status: {previewCycle.effectiveStatus}</p>
            {applicationWindow(previewCycle)}
            {previewCycle.sessionSchedule?.length ? <p className="mt-3 text-sm text-bybs-body">Sessions: {previewCycle.sessionSchedule.map(({ day, startsAt, endsAt }) => `${displayDay(day)} ${startsAt}-${endsAt}`).join(" · ")} ({previewCycle.timezone})</p> : null}
            {previewCycle.eligibilityInfo ? <SafeHtml className="mt-4 text-sm leading-6 text-bybs-body [&_h2]:mt-3 [&_h2]:font-semibold [&_h2]:text-bybs-navy [&_h3]:mt-3 [&_h3]:font-semibold [&_h3]:text-bybs-blue [&_ol]:ml-5 [&_ol]:list-decimal [&_p]:my-2 [&_ul]:ml-5 [&_ul]:list-disc" html={previewCycle.eligibilityInfo} /> : null}
            <div className="mt-6 flex justify-end"><Button onClick={() => setPreviewCycle(null)} type="button" variant="secondary">Close preview</Button></div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
