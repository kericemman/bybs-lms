import { CalendarDays, ClipboardCheck, FileClock, FileText, RefreshCw } from "lucide-react";
import { Card, PageHeader, StatCard } from "@bybs/shared";
import { useEffect, useState } from "react";
import { adminApi } from "../services/api.js";
import { inputClassName } from "../components/FormField.jsx";
import { ApplicationsNavigation } from "./ApplicationsNavigation.jsx";

function Breakdown({ title, rows = [], empty = "No submitted applications in this selection." }) {
  const max = Math.max(1, ...rows.map((row) => row.count));
  return <Card>
    <h2 className="text-base font-bold text-bybs-navy">{title}</h2>
    {rows.length ? <ul className="mt-4 space-y-3">{rows.map((row) => <li className="min-w-0" key={row.label}>
      <div className="flex min-w-0 items-baseline justify-between gap-3 text-sm"><span className="min-w-0 break-words text-bybs-body">{row.label}</span><span className="shrink-0 font-bold tabular-nums text-bybs-navy">{row.count}</span></div>
      <div aria-hidden="true" className="mt-1.5 h-2 overflow-hidden rounded bg-bybs-pale"><div className="h-full rounded bg-bybs-blue" style={{ width: `${Math.max(3, (row.count / max) * 100)}%` }} /></div>
    </li>)}</ul> : <p className="mt-4 text-sm text-bybs-muted">{empty}</p>}
  </Card>;
}

export function ApplicationsOverviewPage() {
  const [cycles, setCycles] = useState([]);
  const [filters, setFilters] = useState({ cycle: "", from: "", to: "" });
  const [overview, setOverview] = useState(null);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    adminApi.listApplicationCycles({ limit: 100 }).then((response) => setCycles(response.data || [])).catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;
    const query = Object.fromEntries(Object.entries(filters).filter(([, value]) => value));
    setIsLoading(true);
    setError("");
    adminApi.getApplicationOverview(query)
      .then((response) => { if (active) setOverview(response.data); })
      .catch((requestError) => { if (active) setError(requestError.message || "Could not load application statistics."); })
      .finally(() => { if (active) setIsLoading(false); });
    return () => { active = false; };
  }, [filters]);

  const counts = overview?.totals || { submitted: 0, today: 0, thisWeek: 0, incomplete: 0 };
  return <div className="space-y-5">
    <ApplicationsNavigation />
    <PageHeader description="A current view of fellowship interest, applicant readiness and incoming submissions." title="Applications overview" />
    <section aria-label="Filter overview" className="grid gap-3 border-y border-bybs-border bg-white py-4 sm:grid-cols-2 lg:grid-cols-[minmax(14rem,1fr)_minmax(12rem,0.7fr)_minmax(12rem,0.7fr)_auto]">
      <label className="text-xs font-semibold text-bybs-muted">Fellowship cycle<select className={`${inputClassName} mt-1`} onChange={(event) => setFilters((value) => ({ ...value, cycle: event.target.value }))} value={filters.cycle}><option value="">All cycles</option>{cycles.map((cycle) => <option key={cycle._id} value={cycle._id}>{cycle.name}</option>)}</select></label>
      <label className="text-xs font-semibold text-bybs-muted">From date (UTC)<input className={`${inputClassName} mt-1`} onChange={(event) => setFilters((value) => ({ ...value, from: event.target.value }))} type="date" value={filters.from} /></label>
      <label className="text-xs font-semibold text-bybs-muted">To date (UTC)<input className={`${inputClassName} mt-1`} onChange={(event) => setFilters((value) => ({ ...value, to: event.target.value }))} type="date" value={filters.to} /></label>
      <button aria-label="Reset overview filters" className="min-h-10 self-end px-3 text-sm font-semibold text-bybs-blue hover:underline" onClick={() => setFilters({ cycle: "", from: "", to: "" })} type="button">Reset filters</button>
    </section>
    <p className="-mt-3 text-xs text-bybs-muted">Date filters and received-today/week totals use UTC.</p>
    {error ? <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-bybs-rose bg-bybs-blush p-3 text-sm text-bybs-navy" role="alert"><span>{error}</span><button className="inline-flex min-h-9 items-center gap-2 font-semibold text-bybs-blue" onClick={() => setFilters((value) => ({ ...value }))} type="button"><RefreshCw aria-hidden="true" className="h-4 w-4" />Retry</button></div> : null}
    {isLoading ? <p className="py-6 text-sm text-bybs-muted" role="status">Loading application statistics…</p> : <>
      <section aria-label="Application totals" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard hint="Within the selected cycle and date range" icon={FileText} label="Submitted" value={counts.submitted} />
        <StatCard hint="UTC calendar day" icon={CalendarDays} label="Received today" tone="gold" value={counts.today} />
        <StatCard hint="Since Monday, UTC" icon={ClipboardCheck} label="Received this week" tone="blue" value={counts.thisWeek} />
        <StatCard hint="Count only; draft responses stay private here" icon={FileClock} label="Incomplete drafts" tone="rose" value={counts.incomplete} />
      </section>
      <section aria-label="Admissions status" className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
        {[["Awaiting review", "awaitingReview"], ["Under review", "underReview"], ["Completed reviews", "completedReviews"], ["Shortlisted", "shortlisted"], ["Waitlisted", "waitlisted"], ["Accepted", "accepted"], ["Rejected", "rejected"]].map(([label, key]) => <StatCard key={key} label={label} value={overview?.admissions?.counts?.[key] || 0} />)}
        {overview?.admissions?.capacity ? <StatCard hint={`${overview.admissions.capacity.accepted} of ${overview.admissions.capacity.maximum} places accepted`} label="Places remaining" value={overview.admissions.capacity.remaining} /> : null}
      </section>
      {overview?.admissions?.reviewerWorkload?.length ? <Card><h2 className="text-base font-bold text-bybs-navy">Reviewer workload</h2><div className="mt-3 overflow-x-auto"><table className="w-full min-w-[480px] text-left text-sm"><thead className="text-xs uppercase text-bybs-muted"><tr><th className="py-2">Reviewer</th><th className="py-2">Assigned</th><th className="py-2">Completed</th><th className="py-2">Pending</th></tr></thead><tbody>{overview.admissions.reviewerWorkload.map((reviewer) => <tr className="border-t border-bybs-border" key={reviewer.reviewerId}><td className="py-2 font-semibold text-bybs-navy">{reviewer.name}</td><td className="py-2">{reviewer.assigned}</td><td className="py-2">{reviewer.completed}</td><td className="py-2">{Math.max(0, reviewer.assigned - reviewer.completed)}</td></tr>)}</tbody></table></div></Card> : null}
      <section aria-label="Applicant profile and readiness" className="grid gap-4 lg:grid-cols-2">
        <Breakdown rows={overview?.byCycle} title="Applications by cycle" />
        <Breakdown rows={overview?.byCountry} title="Applicants by country" />
        <Breakdown rows={overview?.byAgeRange} title="Age range" />
        <Breakdown rows={overview?.byGrowthFocus} title="Preferred growth areas" />
        <Breakdown rows={overview?.byReferralSource} title="Referral sources" />
        <Breakdown rows={overview?.byAvailability} title="Session availability" />
        <Breakdown rows={overview?.byDeviceAccess} title="Computer access" />
        <Breakdown rows={overview?.byInternetReadiness} title="Internet readiness" />
      </section>
    </>}
  </div>;
}
