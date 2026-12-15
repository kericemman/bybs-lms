import { Download, Eye, Search } from "lucide-react";
import { Button, DataTable, PageHeader, StatusBadge } from "@bybs/shared";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { inputClassName } from "../components/FormField.jsx";
import { adminApi } from "../services/api.js";
import { ApplicationsNavigation } from "./ApplicationsNavigation.jsx";

const initialFilters = { search: "", cycle: "", status: "all", country: "", ageRange: "", availabilityConfirmed: "", from: "", to: "", sortBy: "submittedAt", sortOrder: "desc", page: 1, limit: 20 };

function applicationDate(application) {
  const value = application.submittedAt || application.createdAt;
  if (!value) return "Not submitted";
  const timezone = application.applicationCycle?.timezone || "Africa/Juba";
  try { return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short", timeZone: timezone }).format(new Date(value)); }
  catch { return new Date(value).toLocaleString(); }
}

function downloadCsv(blob) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `bybs-applications-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ApplicationsListPage() {
  const [cycles, setCycles] = useState([]);
  const [filters, setFilters] = useState(initialFilters);
  const [applications, setApplications] = useState([]);
  const [meta, setMeta] = useState({ total: 0, page: 1, limit: 20, pages: 0 });
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isExporting, setIsExporting] = useState(false);

  useEffect(() => { adminApi.listApplicationCycles({ limit: 100 }).then((response) => setCycles(response.data || [])).catch(() => {}); }, []);

  useEffect(() => {
    let active = true;
    setIsLoading(true); setError("");
    const timer = window.setTimeout(() => {
      const query = Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== ""));
      adminApi.listFellowshipApplications(query)
        .then((response) => { if (active) { setApplications(response.data || []); setMeta(response.meta || meta); } })
        .catch((requestError) => { if (active) setError(requestError.message || "Could not load applications."); })
        .finally(() => { if (active) setIsLoading(false); });
    }, filters.search ? 250 : 0);
    return () => { active = false; window.clearTimeout(timer); };
  }, [filters]);

  function updateFilter(key, value) { setFilters((current) => ({ ...current, [key]: value, page: 1 })); }

  async function exportApplications() {
    setIsExporting(true); setError("");
    const { page, limit, status, sortBy, sortOrder, ...selectedFilters } = filters;
    const query = Object.fromEntries(Object.entries(selectedFilters).filter(([, value]) => value !== ""));
    try { downloadCsv(await adminApi.exportFellowshipApplications(query)); }
    catch (requestError) { setError(requestError.message || "CSV export failed."); }
    finally { setIsExporting(false); }
  }

  const columns = [
    { key: "applicant", header: "Applicant", render: (application) => <div className="min-w-44"><p className="font-semibold text-bybs-navy">{application.personalDetails?.firstName} {application.personalDetails?.lastName}</p><p className="mt-1 break-all text-xs text-bybs-muted">{application.personalDetails?.email}</p></div> },
    { key: "reference", header: "Reference", render: (application) => <span className="font-mono text-xs">{application.applicationReference}</span> },
    { key: "country", header: "Country", render: (application) => application.personalDetails?.country || "Not provided" },
    { key: "occupation", header: "Occupation", render: (application) => application.personalDetails?.occupation || "Not provided", wrap: true },
    { key: "cycle", header: "Fellowship cycle", render: (application) => <span className="min-w-36">{application.applicationCycle?.name || "Cycle unavailable"}</span>, wrap: true },
    { key: "submittedAt", header: "Submitted", render: applicationDate },
    { key: "status", header: "Status", render: (application) => <StatusBadge status={application.status} tone={application.status === "submitted" || application.status === "accepted" ? "success" : "neutral"} /> },
    { key: "action", header: "Action", render: (application) => application.status !== "draft" ? <Button as={Link} aria-label={`View application ${application.applicationReference}`} icon={Eye} size="sm" to={`/applications/${application._id}`} variant="secondary">View</Button> : <span className="text-xs text-bybs-muted">Draft summary</span> }
  ];

  return <div className="space-y-5">
    <ApplicationsNavigation />
    <PageHeader actions={<Button disabled={isExporting || !meta.total} icon={Download} onClick={exportApplications} type="button" variant="secondary">{isExporting ? "Preparing CSV…" : "Export submitted CSV"}</Button>} description="Search and filter application records. Drafts are shown as summaries only; application details are available after submission." title="All applications" />
    {error ? <p className="rounded-md border border-bybs-rose bg-bybs-blush px-3 py-2 text-sm text-bybs-navy" role="alert">{error}</p> : null}
    <section aria-label="Application filters" className="grid gap-3 border-y border-bybs-border bg-white py-4 sm:grid-cols-2 xl:grid-cols-4">
      <label className="relative text-xs font-semibold text-bybs-muted sm:col-span-2">Search applications<span className="sr-only"> by name, email, or reference</span><Search aria-hidden="true" className="absolute left-3 top-9 h-4 w-4 text-bybs-muted" /><input className={`${inputClassName} mt-1 pl-9`} onChange={(event) => updateFilter("search", event.target.value)} placeholder="Name, email, or reference" value={filters.search} /></label>
      <label className="text-xs font-semibold text-bybs-muted">Fellowship cycle<select className={`${inputClassName} mt-1`} onChange={(event) => updateFilter("cycle", event.target.value)} value={filters.cycle}><option value="">All cycles</option>{cycles.map((cycle) => <option key={cycle._id} value={cycle._id}>{cycle.name}</option>)}</select></label>
      <label className="text-xs font-semibold text-bybs-muted">Application status<select className={`${inputClassName} mt-1`} onChange={(event) => updateFilter("status", event.target.value)} value={filters.status}>{[["all", "All statuses"], ["submitted", "Submitted"], ["underReview", "Under review"], ["shortlisted", "Shortlisted"], ["waitlisted", "Waitlisted"], ["accepted", "Accepted"], ["rejected", "Rejected"], ["withdrawn", "Withdrawn"], ["draft", "Draft summaries"]].map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <label className="text-xs font-semibold text-bybs-muted">Country<input className={`${inputClassName} mt-1`} onChange={(event) => updateFilter("country", event.target.value)} placeholder="Exact country name" value={filters.country} /></label>
      <label className="text-xs font-semibold text-bybs-muted">Age range<select className={`${inputClassName} mt-1`} onChange={(event) => updateFilter("ageRange", event.target.value)} value={filters.ageRange}><option value="">All age ranges</option><option value="18-24">18–24</option><option value="25-34">25–34</option><option value="35-44">35–44</option><option value="45+">45+</option><option value="preferNotToSay">Prefer not to say</option></select></label>
      <label className="text-xs font-semibold text-bybs-muted">Session availability<select className={`${inputClassName} mt-1`} onChange={(event) => updateFilter("availabilityConfirmed", event.target.value)} value={filters.availabilityConfirmed}><option value="">All</option><option value="true">Confirmed</option><option value="false">Not confirmed</option></select></label>
      <label className="text-xs font-semibold text-bybs-muted">From date (UTC)<input className={`${inputClassName} mt-1`} onChange={(event) => updateFilter("from", event.target.value)} type="date" value={filters.from} /></label>
      <label className="text-xs font-semibold text-bybs-muted">To date (UTC)<input className={`${inputClassName} mt-1`} onChange={(event) => updateFilter("to", event.target.value)} type="date" value={filters.to} /></label>
      <label className="text-xs font-semibold text-bybs-muted">Sort by<select className={`${inputClassName} mt-1`} onChange={(event) => updateFilter("sortBy", event.target.value)} value={filters.sortBy}><option value="submittedAt">Submission date</option><option value="name">Applicant name</option><option value="email">Email</option><option value="country">Country</option><option value="cycle">Cycle</option></select></label>
      <label className="text-xs font-semibold text-bybs-muted">Order<select className={`${inputClassName} mt-1`} onChange={(event) => updateFilter("sortOrder", event.target.value)} value={filters.sortOrder}><option value="desc">Newest / Z–A</option><option value="asc">Oldest / A–Z</option></select></label>
      <div className="flex items-end"><button className="min-h-10 px-2 text-sm font-semibold text-bybs-blue hover:underline" onClick={() => setFilters(initialFilters)} type="button">Reset filters</button></div>
    </section>
    <div aria-live="polite" className="flex flex-wrap items-center justify-between gap-3 text-sm text-bybs-body"><span>{isLoading ? "Loading applications…" : `${meta.total} application${meta.total === 1 ? "" : "s"}`}</span>{isLoading ? <span className="sr-only" role="status">Loading applications</span> : null}</div>
    {isLoading ? <p className="py-6 text-sm text-bybs-muted" role="status">Loading application records…</p> : <DataTable columns={columns} emptyDescription={filters.status === "submitted" ? "Submitted applications matching these filters will appear here." : "No application summaries match the selected filters."} emptyTitle="No applications found" label="Fellowship applications" rows={applications} />}
    {!isLoading && meta.pages > 1 ? <nav aria-label="Application pages" className="flex items-center justify-between gap-3 border-t border-bybs-border pt-4"><p className="text-sm text-bybs-muted">Page {meta.page} of {meta.pages}</p><div className="flex gap-2"><Button disabled={meta.page <= 1} onClick={() => setFilters((current) => ({ ...current, page: current.page - 1 }))} type="button" variant="secondary">Previous</Button><Button disabled={meta.page >= meta.pages} onClick={() => setFilters((current) => ({ ...current, page: current.page + 1 }))} type="button" variant="secondary">Next</Button></div></nav> : null}
  </div>;
}
