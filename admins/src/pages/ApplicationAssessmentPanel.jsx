import { Save, Send, UserRoundCog } from "lucide-react";
import { Button, Card } from "@bybs/shared";
import { useEffect, useState } from "react";
import { useAuth } from "../auth/AuthContext.jsx";
import { adminApi } from "../services/api.js";
import { inputClassName, textAreaClassName } from "../components/FormField.jsx";

const decisionRoles = ["admin", "superAdmin"];

export function ApplicationAssessmentPanel({ application, onChanged }) {
  const { user } = useAuth();
  const [criteria, setCriteria] = useState([]); const [reviews, setReviews] = useState([]);
  const [reviewers, setReviewers] = useState([]); const [assignedIds, setAssignedIds] = useState([]);
  const [scores, setScores] = useState({}); const [recommendation, setRecommendation] = useState("discuss"); const [overallComment, setOverallComment] = useState("");
  const [error, setError] = useState(""); const [message, setMessage] = useState(""); const [saving, setSaving] = useState(false);
  const canAssign = decisionRoles.includes(user?.role); const canAssess = canAssign || user?.role === "adminManager";
  async function load() {
    const [{ data }, reviewerResponse] = await Promise.all([adminApi.getApplicationReviews(application._id), canAssign ? adminApi.listAdmissionsReviewers() : Promise.resolve({ data: [] })]);
    setCriteria(data.criteria || []); setReviews(data.reviews || []); setReviewers(reviewerResponse.data || []);
    setAssignedIds((application.reviewerAssignments || []).filter((item) => item.active).map((item) => String(item.reviewer?._id || item.reviewer)));
    const draft = (data.reviews || []).find((review) => review.status === "draft" && String(review.reviewer?._id || review.reviewer) === String(user?._id));
    const source = draft?.criteriaSnapshot || data.criteria || [];
    setScores(Object.fromEntries(source.map((item) => [item.key, { score: item.score ?? "", comment: item.comment || "" }])));
    setRecommendation(draft?.recommendation || "discuss"); setOverallComment(draft?.overallComment || "");
  }
  useEffect(() => { let active = true; load().catch((e) => { if (active) setError(e.message || "Could not load assessment records."); }); return () => { active = false; }; }, [application._id]);
  async function assign() {
    setSaving(true); setError("");
    try { await adminApi.assignApplicationReviewers(application._id, { reviewerIds: assignedIds }); setMessage("Reviewer allocation saved."); await onChanged?.(); }
    catch (e) { setError(e.message || "Could not update reviewers."); } finally { setSaving(false); }
  }
  async function save(submit = false) {
    setSaving(true); setError(""); setMessage("");
    try {
      await adminApi.saveApplicationReviewDraft(application._id, { scores: criteria.map((item) => ({ key: item.key, ...(scores[item.key]?.score === "" || scores[item.key]?.score == null ? {} : { score: Number(scores[item.key].score) }), comment: scores[item.key]?.comment || "" })), recommendation, overallComment });
      if (submit) await adminApi.submitApplicationReview(application._id);
      setMessage(submit ? "Review submitted and recorded as an immutable revision." : "Draft review saved."); await load();
    } catch (e) { setError(e.message || "Could not save assessment."); } finally { setSaving(false); }
  }
  const latestScore = reviews.filter((r) => r.status === "submitted").sort((a, b) => b.revision - a.revision)[0]?.overallScore;
  return <div className="space-y-4">
    {error ? <p className="rounded-md border border-bybs-rose bg-bybs-blush p-3 text-sm" role="alert">{error}</p> : null}{message ? <p className="text-sm font-semibold text-bybs-blue" role="status">{message}</p> : null}
    {canAssign ? <Card><h2 className="font-bold text-bybs-navy">Reviewer allocation</h2><p className="mt-1 text-sm text-bybs-muted">Only assigned reviewers can assess this application. Changes retain an assignment history.</p><label className="mt-3 block text-sm text-bybs-body">Active reviewer accounts<select aria-label="Assigned reviewers" className={`${inputClassName} mt-1 min-h-28`} multiple onChange={(e) => setAssignedIds(Array.from(e.target.selectedOptions, (o) => o.value))} value={assignedIds}>{reviewers.map((reviewer) => <option key={reviewer._id} value={reviewer._id}>{reviewer.name} ({reviewer.role})</option>)}</select></label><div className="mt-3 flex justify-end"><Button disabled={saving} icon={UserRoundCog} onClick={assign} type="button">Save reviewer allocation</Button></div></Card> : null}
    {canAssess ? <Card><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-bold text-bybs-navy">Structured assessment</h2><p className="mt-1 text-sm text-bybs-muted">Scores support human judgement; they do not make admissions decisions. Do not assess nationality, age, occupation, finances, devices or connectivity.</p></div><p className="text-sm font-semibold text-bybs-blue">{latestScore == null ? "No completed score" : `Latest submitted score ${latestScore.toFixed(1)}%`}</p></div>
      <div className="mt-4 space-y-4">{criteria.map((criterion) => <section className="border-t border-bybs-border pt-4" key={criterion.key}><div className="flex flex-wrap items-baseline justify-between gap-2"><h3 className="font-semibold text-bybs-navy">{criterion.label}</h3><span className="text-xs text-bybs-muted">Weight {criterion.weight}% · Max {criterion.maxScore}</span></div><p className="mt-1 text-sm text-bybs-body">{criterion.description}</p><p className="mt-1 text-xs text-bybs-muted">{criterion.guidance}</p><div className="mt-2 grid gap-2 sm:grid-cols-[10rem_1fr]"><label className="text-xs font-semibold text-bybs-muted">Score<input className={`${inputClassName} mt-1`} max={criterion.maxScore} min="0" onChange={(e) => setScores((state) => ({ ...state, [criterion.key]: { ...state[criterion.key], score: e.target.value } }))} type="number" value={scores[criterion.key]?.score ?? ""} /></label><label className="text-xs font-semibold text-bybs-muted">Criterion comment<textarea className={`${textAreaClassName} mt-1 min-h-16`} maxLength={1500} onChange={(e) => setScores((state) => ({ ...state, [criterion.key]: { ...state[criterion.key], comment: e.target.value } }))} value={scores[criterion.key]?.comment || ""} /></label></div></section>)}</div>
      <label className="mt-4 block text-sm font-semibold text-bybs-navy">Recommendation<select className={`${inputClassName} mt-1`} onChange={(e) => setRecommendation(e.target.value)} value={recommendation}>{[["discuss", "Needs discussion"], ["shortlist", "Recommend shortlist"], ["waitlist", "Recommend waitlist"], ["accept", "Recommend acceptance"], ["reject", "Recommend rejection"]].map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><label className="mt-3 block text-sm font-semibold text-bybs-navy">Overall confidential assessment<textarea className={`${textAreaClassName} mt-1`} maxLength={3000} onChange={(e) => setOverallComment(e.target.value)} value={overallComment} /></label>
      <div className="mt-4 flex flex-wrap justify-end gap-2"><Button disabled={saving} icon={Save} onClick={() => save(false)} type="button" variant="secondary">Save draft</Button><Button disabled={saving || criteria.some((item) => scores[item.key]?.score === "" || scores[item.key]?.score == null)} icon={Send} onClick={() => window.confirm("Submit this completed review? Submission is retained in history; later changes create a new revision.") && save(true)} type="button">Submit completed review</Button></div>
    </Card> : null}
    {reviews.length ? <Card><h2 className="font-bold text-bybs-navy">Review history</h2><div className="mt-3 space-y-3">{reviews.map((review) => <article className="border-t border-bybs-border pt-3" key={review._id}><div className="flex flex-wrap justify-between gap-2"><p className="font-semibold text-bybs-navy">{review.reviewer?.name || "Reviewer"} · Revision {review.revision} · {review.status}</p><p className="text-sm text-bybs-blue">{review.overallScore == null ? "Incomplete" : `${review.overallScore.toFixed(1)}%`} · Criteria v{review.criteriaVersion}</p></div><p className="mt-1 text-sm text-bybs-body">Recommendation: {review.recommendation}</p>{review.status === "submitted" ? <div className="mt-2 space-y-2">{review.criteriaSnapshot.map((item) => <div className="rounded-md bg-bybs-pale p-2" key={item.key}><p className="text-sm font-semibold text-bybs-navy">{item.label}: {item.score}/{item.maxScore}</p>{item.comment ? <p className="mt-1 whitespace-pre-wrap text-sm text-bybs-body">{item.comment}</p> : null}</div>)}</div> : null}{review.status === "submitted" && review.overallComment ? <p className="mt-2 whitespace-pre-wrap text-sm text-bybs-body">{review.overallComment}</p> : null}{review.supersedes ? <p className="mt-1 text-xs text-bybs-muted">Amends a previous submitted review; prior revision remains preserved.</p> : null}</article>)}</div></Card> : null}
    {(application.statusHistory || []).length ? <Card><h2 className="font-bold text-bybs-navy">Status history</h2><ul className="mt-3 space-y-2">{application.statusHistory.map((event) => <li className="border-t border-bybs-border pt-2 text-sm" key={event._id}><strong>{event.from} → {event.to}</strong>{event.reason ? ` · ${event.reason}` : ""}<span className="ml-2 text-xs text-bybs-muted">{new Date(event.createdAt).toLocaleString()}</span></li>)}</ul></Card> : null}
  </div>;
}
