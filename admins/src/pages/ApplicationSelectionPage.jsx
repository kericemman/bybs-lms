import { Check, Mail, UserRoundCog } from "lucide-react";
import { Button, Card, PageHeader, StatusBadge } from "@bybs/shared";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { inputClassName } from "../components/FormField.jsx";
import { adminApi } from "../services/api.js";
import { ApplicationsNavigation } from "./ApplicationsNavigation.jsx";

const initial = { cycle: "", status: "all", reviewStatus: "all", allocation: "all", minScore: "", maxScore: "", page: 1, limit: 50 };
const commForStatus = { shortlisted: "shortlisted", waitlisted: "waitlisted", accepted: "accepted", rejected: "unsuccessful" };
const availableDecisions = { submitted: ["shortlisted", "waitlisted", "accepted", "rejected", "withdrawn"], underReview: ["shortlisted", "waitlisted", "accepted", "rejected", "withdrawn"], shortlisted: ["waitlisted", "accepted", "rejected", "withdrawn"], waitlisted: ["shortlisted", "accepted", "rejected", "withdrawn"], accepted: ["withdrawn"] };

export function ApplicationSelectionPage() {
  const [cycles, setCycles] = useState([]); const [reviewers, setReviewers] = useState([]);
  const [filters, setFilters] = useState(initial); const [rows, setRows] = useState([]); const [selected, setSelected] = useState([]);
  const [reviewerIds, setReviewerIds] = useState([]); const [meta, setMeta] = useState({ total: 0 });
  const [error, setError] = useState(""); const [busy, setBusy] = useState(false); const [preview, setPreview] = useState(null);
  useEffect(() => { adminApi.listApplicationCycles({ limit: 100 }).then((r) => { const available = r.data || []; setCycles(available); if (available[0]) setFilters((current) => ({ ...current, cycle: current.cycle || available[0]._id })); }).catch(() => {}); adminApi.listAdmissionsReviewers().then((r) => setReviewers(r.data || [])).catch(() => {}); }, []);
  async function load() {
    if (!filters.cycle) { setRows([]); setMeta({ total: 0 }); setBusy(false); return; }
    setBusy(true); setError("");
    try { const query = Object.fromEntries(Object.entries(filters).filter(([, v]) => v !== "")); const r = await adminApi.getSelectionApplications(query); setRows(r.data || []); setMeta(r.meta || { total: 0 }); }
    catch (e) { setError(e.message || "Could not load the selection workspace."); } finally { setBusy(false); }
  }
  useEffect(() => { load(); }, [filters]);
  function toggle(id) { setSelected((items) => items.includes(id) ? items.filter((value) => value !== id) : [...items, id]); }
  async function assignSelected() {
    if (!selected.length || !reviewerIds.length || !window.confirm(`Assign ${selected.length} application(s) to the selected reviewers?`)) return;
    setBusy(true); setError("");
    try { await adminApi.bulkAssignApplicationReviewers({ applicationIds: selected, reviewerIds }); setSelected([]); await load(); }
    catch (e) { setError(e.message || "Reviewer allocation failed."); } finally { setBusy(false); }
  }
  async function decide(row, status) {
    const reason = window.prompt(`Reason for changing ${row.applicationReference} to ${status}:`);
    if (!reason?.trim()) return;
    if (!window.confirm(`Confirm ${status} for ${row.personalDetails?.firstName} ${row.personalDetails?.lastName}?`)) return;
    try { await adminApi.decideApplication(row._id, { status, reason }); await load(); }
    catch (e) {
      if (e.status === 409 && e.details?.capacityWarning && window.confirm(`${e.message} Accept beyond the configured capacity?`)) {
        try { await adminApi.decideApplication(row._id, { status, reason, confirmCapacityOverride: true }); await load(); }
        catch (retryError) { setError(retryError.message || "Decision failed."); }
      } else setError(e.message || "Decision failed.");
    }
  }
  async function openEmailPreview(row, type) {
    try { const { data } = await adminApi.previewApplicantCommunication({ applicationId: row._id, type }); setPreview({ row, applicationIds: [row._id], type, ...data }); }
    catch (e) { setError(e.message || "Could not preview email."); }
  }
  async function openBulkPreview(type) {
    const expected = { shortlisted: "shortlisted", waitlisted: "waitlisted", accepted: "accepted", unsuccessful: "rejected" }[type];
    const matches = rows.filter((row) => selected.includes(row._id) && row.status === expected);
    if (!matches.length) { setError(`Select one or more ${expected} applications first.`); return; }
    try { const { data } = await adminApi.previewApplicantCommunication({ applicationId: matches[0]._id, type }); setPreview({ row: matches[0], applicationIds: matches.map((row) => row._id), type, ...data }); }
    catch (e) { setError(e.message || "Could not preview email."); }
  }
  async function sendPreview() {
    if (!preview || !window.confirm(`Send the ${preview.type} email to ${preview.recipient}?`)) return;
    setBusy(true);
    try { const operationKey = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`; await adminApi.sendApplicantCommunications({ applicationIds: preview.applicationIds, type: preview.type, confirm: true, operationKey }); setSelected((items) => items.filter((id) => !preview.applicationIds.includes(id))); setPreview(null); await load(); }
    catch (e) { setError(e.message || "Email send failed."); } finally { setBusy(false); }
  }
  const selectClass = `${inputClassName} min-w-0`;
  return <div className="space-y-5"><ApplicationsNavigation /><PageHeader description="Review evidence and make explicit, human-led selection decisions. Scores inform discussion but never decide admission automatically." title="Selection workspace" />
    <section className="grid gap-3 border-y border-bybs-border py-4 sm:grid-cols-2 xl:grid-cols-6">
      <label className="text-xs font-semibold text-bybs-muted">Cycle<select className={`${selectClass} mt-1`} onChange={(e) => setFilters((f) => ({ ...f, cycle: e.target.value, page: 1 }))} value={filters.cycle}><option value="">Choose cycle</option>{cycles.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}</select></label>
      <label className="text-xs font-semibold text-bybs-muted">Status<select className={`${selectClass} mt-1`} onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value, page: 1 }))} value={filters.status}>{["all", "submitted", "underReview", "shortlisted", "waitlisted", "accepted", "rejected", "withdrawn"].map((s) => <option key={s} value={s}>{s === "all" ? "All" : s.replace(/([A-Z])/g, " $1")}</option>)}</select></label>
      <label className="text-xs font-semibold text-bybs-muted">Review status<select className={`${selectClass} mt-1`} onChange={(e) => setFilters((f) => ({ ...f, reviewStatus: e.target.value, page: 1 }))} value={filters.reviewStatus}>{[["all", "All reviews"], ["notStarted", "Not started"], ["inProgress", "In progress"], ["completed", "Completed"], ["amendmentDraft", "Amendment draft"]].map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <label className="text-xs font-semibold text-bybs-muted">Reviewer allocation<select className={`${selectClass} mt-1`} onChange={(e) => setFilters((f) => ({ ...f, allocation: e.target.value, page: 1 }))} value={filters.allocation}>{[["all", "All applications"], ["awaiting", "Awaiting allocation"], ["assigned", "Assigned"]].map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <label className="text-xs font-semibold text-bybs-muted">Minimum score<input className={`${selectClass} mt-1`} max="100" min="0" onChange={(e) => setFilters((f) => ({ ...f, minScore: e.target.value }))} type="number" value={filters.minScore} /></label>
      <label className="text-xs font-semibold text-bybs-muted">Maximum score<input className={`${selectClass} mt-1`} max="100" min="0" onChange={(e) => setFilters((f) => ({ ...f, maxScore: e.target.value }))} type="number" value={filters.maxScore} /></label>
    </section>
    {error ? <p className="rounded-md border border-bybs-rose bg-bybs-blush p-3 text-sm" role="alert">{error}</p> : null}
    <Card><div className="grid gap-3 lg:grid-cols-[minmax(14rem,1fr)_minmax(14rem,1fr)_auto]"><label className="text-xs font-semibold text-bybs-muted">Assign reviewer(s)<select className={`${selectClass} mt-1 min-h-28`} multiple onChange={(e) => setReviewerIds(Array.from(e.target.selectedOptions, (o) => o.value))} value={reviewerIds}>{reviewers.map((u) => <option key={u._id} value={u._id}>{u.name} ({u.role})</option>)}</select></label><p className="self-center text-sm text-bybs-muted">Select applications below, then assign to one or more active admin accounts. Reassignment history is retained.</p><Button disabled={!selected.length || !reviewerIds.length || busy} icon={UserRoundCog} onClick={assignSelected} type="button">Assign {selected.length || "selected"}</Button></div></Card>
    <p className="text-sm text-bybs-muted">{busy ? "Loading…" : `${meta.total} application${meta.total === 1 ? "" : "s"}`}</p>
    {selected.length ? <div className="flex flex-wrap items-center gap-2 border-y border-bybs-border py-3"><span className="mr-2 text-sm font-semibold text-bybs-navy">Bulk email selected:</span>{["shortlisted", "waitlisted", "accepted", "unsuccessful"].map((type) => <Button key={type} disabled={busy} icon={Mail} onClick={() => openBulkPreview(type)} size="sm" type="button" variant="secondary">Preview {type}</Button>)}</div> : null}
    <div className="overflow-x-auto rounded-md border border-bybs-border bg-white"><table className="w-full min-w-[1250px] text-left text-sm"><thead className="bg-bybs-pale text-xs uppercase text-bybs-muted"><tr><th className="p-3"><span className="sr-only">Select</span></th><th className="p-3">Applicant / reference</th><th className="p-3">Cycle</th><th className="p-3">Status</th><th className="p-3">Allocation / review</th><th className="p-3">Reviews</th><th className="p-3">Avg score</th><th className="p-3">Email delivery</th><th className="p-3">Actions</th></tr></thead><tbody>{rows.map((row) => <tr className="border-t border-bybs-border" key={row._id}><td className="p-3"><input aria-label={`Select ${row.applicationReference}`} checked={selected.includes(row._id)} onChange={() => toggle(row._id)} type="checkbox" /></td><td className="p-3"><Link className="font-semibold text-bybs-blue underline" to={`/applications/${row._id}`}>{row.personalDetails?.firstName} {row.personalDetails?.lastName}</Link><p className="text-xs text-bybs-muted">{row.applicationReference} · {row.personalDetails?.email}</p></td><td className="p-3">{row.applicationCycle?.name}</td><td className="p-3"><StatusBadge status={row.status} /></td><td className="p-3"><p className={row.awaitingAllocation ? "font-semibold text-bybs-rose" : "text-bybs-navy"}>{row.awaitingAllocation ? "Awaiting allocation" : row.activeReviewers.map((person) => person?.name).filter(Boolean).join(", ")}</p><p className="mt-1 text-xs text-bybs-muted">{row.reviewSummary.status}</p></td><td className="p-3">{row.reviewSummary?.reviews || 0}</td><td className="p-3">{row.reviewSummary?.averageScore == null ? "—" : `${row.reviewSummary.averageScore.toFixed(1)}%`}</td><td className="p-3"><div className="space-y-2">{row.communicationHistory?.length ? row.communicationHistory.map((communication) => <div className="border-b border-bybs-border pb-2 last:border-0" key={communication._id}><StatusBadge status={communication.status} /><p className="mt-1 text-xs text-bybs-muted">{communication.type} · {communication.attempts} attempt(s)</p>{["failed", "notConfigured"].includes(communication.status) ? <button className="mt-1 text-xs font-semibold text-bybs-blue underline" onClick={async () => { try { await adminApi.retryApplicantCommunication(communication._id); await load(); } catch (e) { setError(e.message); } }} type="button">Retry</button> : null}</div>) : "Not sent"}</div></td><td className="p-3"><div className="flex flex-wrap gap-1">{(availableDecisions[row.status] || []).map((status) => <button className="min-h-8 px-2 text-xs font-semibold text-bybs-blue hover:underline" key={status} onClick={() => decide(row, status)} type="button">{status}</button>)}{commForStatus[row.status] ? <button aria-label="Preview applicant email" className="inline-flex min-h-8 items-center gap-1 px-2 text-xs font-semibold text-bybs-blue hover:underline" onClick={() => openEmailPreview(row, commForStatus[row.status])} type="button"><Mail className="h-3.5 w-3.5" />Email</button> : null}</div></td></tr>)}</tbody></table></div>
    {!busy && !rows.length ? <p className="py-8 text-center text-sm text-bybs-muted">No applications match these filters.</p> : null}
    {preview ? <div aria-labelledby="email-preview-title" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-3" role="dialog"><div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-md bg-white p-5"><div className="flex items-start justify-between gap-3"><div><h2 className="text-lg font-bold text-bybs-navy" id="email-preview-title">Email preview</h2><p className="text-sm text-bybs-muted">{preview.applicationIds.length > 1 ? `Template preview for ${preview.applicationIds.length} selected applicants · example recipient ${preview.recipient}` : `To: ${preview.recipient}`}</p></div><button aria-label="Close preview" className="px-2 text-bybs-blue" onClick={() => setPreview(null)} type="button">Close</button></div><p className="mt-4 text-sm font-semibold">Subject: {preview.subject}</p><iframe className="mt-3 h-80 w-full border border-bybs-border" sandbox="" srcDoc={preview.html} title="Applicant email preview" /><div className="mt-4 flex justify-end gap-2"><Button onClick={() => setPreview(null)} type="button" variant="secondary">Cancel</Button><Button disabled={busy} icon={Check} onClick={sendPreview} type="button">Confirm and send to {preview.applicationIds.length}</Button></div></div></div> : null}
  </div>;
}
