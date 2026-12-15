import { Save } from "lucide-react";
import { Button, Card, PageHeader } from "@bybs/shared";
import { useEffect, useState } from "react";
import { inputClassName, textAreaClassName } from "../components/FormField.jsx";
import { adminApi } from "../services/api.js";
import { ApplicationsNavigation } from "./ApplicationsNavigation.jsx";

const defaults = [
  ["motivation", "Motivation for joining"], ["growthGoals", "Growth goals"], ["alignment", "Fellowship alignment"],
  ["commitment", "Commitment and availability"], ["communityContribution", "Community contribution"]
];

export function AssessmentCriteriaPage() {
  const [cycles, setCycles] = useState([]);
  const [cycleId, setCycleId] = useState("");
  const [criteria, setCriteria] = useState([]);
  const [locked, setLocked] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => { adminApi.listApplicationCycles({ limit: 100 }).then((response) => { setCycles(response.data || []); if (response.data?.[0]) setCycleId(response.data[0]._id); }).catch((e) => setError(e.message)); }, []);
  useEffect(() => {
    if (!cycleId) return;
    let active = true;
    adminApi.getApplicationCycle(cycleId).then(({ data }) => {
      if (!active) return;
      setCriteria((data.assessmentCriteria || []).map((item) => ({ ...item })));
      setLocked(Boolean(data.criteriaLocked));
    }).catch((e) => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [cycleId]);
  async function save(event) {
    event.preventDefault(); setSaving(true); setError(""); setMessage("");
    try { const { data } = await adminApi.updateApplicationCycleCriteria(cycleId, { criteria: criteria.map((item) => ({ ...item, maxScore: Number(item.maxScore), weight: Number(item.weight) })) }); setCriteria(data.criteria); setMessage(`Criteria saved as version ${data.criteriaVersion}.`); }
    catch (e) { setError(e.message || "Could not save assessment criteria."); }
    finally { setSaving(false); }
  }
  const totalWeight = criteria.reduce((sum, item) => sum + Number(item.weight || 0), 0);
  return <div className="space-y-5"><ApplicationsNavigation /><PageHeader description="Set the rubric for a cycle before reviewers begin. Scoring is limited to fellowship-related criteria." title="Assessment criteria" />
    <label className="block max-w-xl text-sm font-semibold text-bybs-navy">Application cycle<select className={`${inputClassName} mt-1`} onChange={(e) => setCycleId(e.target.value)} value={cycleId}><option value="">Choose cycle</option>{cycles.map((cycle) => <option key={cycle._id} value={cycle._id}>{cycle.name}</option>)}</select></label>
    <p className="text-sm text-bybs-muted">Weights total: <strong className={totalWeight === 100 ? "text-bybs-blue" : "text-bybs-rose"}>{totalWeight}%</strong>. Nationality, age, occupation, financial circumstances, device access and internet connectivity are not assessment factors.</p>
    {error ? <p role="alert" className="rounded-md border border-bybs-rose bg-bybs-blush p-3 text-sm">{error}</p> : null}{message ? <p role="status" className="text-sm font-semibold text-bybs-blue">{message}</p> : null}
    {cycleId ? <form className="space-y-4" onSubmit={save}>{criteria.map((item, index) => <Card key={item.key}>
      <h2 className="font-semibold text-bybs-navy">{defaults.find(([key]) => key === item.key)?.[1] || item.label}</h2>
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <label className="text-sm text-bybs-body">Description<textarea className={`${textAreaClassName} mt-1`} disabled={locked} maxLength={500} onChange={(e) => setCriteria((rows) => rows.map((row, i) => i === index ? { ...row, description: e.target.value } : row))} required value={item.description} /></label>
        <label className="text-sm text-bybs-body">Reviewer guidance<textarea className={`${textAreaClassName} mt-1`} disabled={locked} maxLength={1000} onChange={(e) => setCriteria((rows) => rows.map((row, i) => i === index ? { ...row, guidance: e.target.value } : row))} required value={item.guidance} /></label>
        <label className="text-sm text-bybs-body">Maximum score<input className={`${inputClassName} mt-1`} disabled={locked} max="100" min="1" onChange={(e) => setCriteria((rows) => rows.map((row, i) => i === index ? { ...row, maxScore: e.target.value } : row))} type="number" value={item.maxScore} /></label>
        <label className="text-sm text-bybs-body">Weight (%)<input className={`${inputClassName} mt-1`} disabled={locked} max="100" min="1" onChange={(e) => setCriteria((rows) => rows.map((row, i) => i === index ? { ...row, weight: e.target.value } : row))} type="number" value={item.weight} /></label>
      </div>
    </Card>)}<div className="flex justify-end"><Button disabled={locked || saving || totalWeight !== 100 || criteria.length !== 5} icon={Save} type="submit">{saving ? "Saving…" : "Save criteria"}</Button></div>{locked ? <p className="text-sm text-bybs-muted">This rubric is locked because review work has started. Existing reviews retain their recorded criteria version.</p> : null}</form> : null}
  </div>;
}
