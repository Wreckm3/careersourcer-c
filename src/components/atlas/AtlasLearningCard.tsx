import type { ReactNode } from "react";
import { deriveMastery } from "@/lib/atlas/masteryRecovery";
import type { AtlasStudyFlowRecord, AtlasStudyFlowEvidence, AtlasStudyFlowAssessmentRecord } from "@/lib/atlas/studyFlow";
import { Button } from "@/components/ui/button";

type Props = { flow: AtlasStudyFlowRecord | null; evidence: AtlasStudyFlowEvidence[]; assessments: AtlasStudyFlowAssessmentRecord[]; busy: boolean; error: string | null; onPrompt: (prompt: string) => void; onApprove: () => void; children: ReactNode };
export function AtlasLearningCard({ flow, evidence, assessments, busy, error, onPrompt, onApprove, children }: Props) {
  const active = flow?.active_roadmap;
  const proposal = flow?.proposed_roadmap;
  const lessons = active?.objectives.flatMap(o => o.stages.flatMap(s => s.lessons)) ?? [];
  const mastery = deriveMastery(lessons, flow?.revision ?? 0, evidence, assessments);
  const next = mastery.next;
  return <section aria-label="Your learning plan" className="space-y-3 rounded-2xl border border-atlas-border bg-atlas-surface/40 p-4 text-left">
    <p className="text-[11px] font-medium uppercase tracking-wider text-atlas-muted">Atlas · Your learning journey</p>
    {proposal ? <div className="space-y-2">
      <h3 className="font-semibold text-atlas-foreground">{proposal.title}</h3>
      <p className="text-xs text-atlas-muted">Proposed roadmap. Your approved plan stays unchanged until you approve.</p>
      <p className="text-sm text-atlas-foreground">{proposal.direction}</p>
      <ol className="list-decimal space-y-1 pl-5 text-sm text-atlas-muted">{proposal.objectives.map(o=><li key={o.id}>{o.title}<ul className="list-disc pl-5">{o.stages.map(s=><li key={s.id}>{s.title}<ul className="list-disc pl-5">{s.lessons.map(l=><li key={l.id}>{l.title}</li>)}</ul></li>)}</ul></li>)}</ol>
      <p className="text-xs text-atlas-muted">Review the full lesson criteria in the details below before approving.</p>
      <Button size="sm" disabled={busy || !!error || !flow?.proposal_id} onClick={onApprove}>Approve proposed roadmap</Button>
    </div> : active ? <div className="space-y-2">
      <h3 className="font-semibold text-atlas-foreground">{active.title}</h3>
      <div className="flex justify-between text-xs text-atlas-muted"><span>Saved assessment criteria met</span><span>{mastery.met.size}/{lessons.length}</span></div>
      <progress className="h-2 w-full accent-current" value={mastery.met.size} max={Math.max(1,lessons.length)} aria-label="Lessons with saved criteria-met assessments" />
      {next ? <><p className="text-sm font-medium text-atlas-foreground">{next.lesson.title}</p><p className="text-sm text-atlas-muted">{next.assessment?.nextStep ?? next.lesson.exercise}</p>
        <Button size="sm" variant="outline" disabled={busy} onClick={()=>onPrompt(`Teach me the next part of my approved learning plan: ${next.lesson.title}. Explain it, give me a short practice exercise and check my understanding. Do not mark mastery without a saved assessment.`)}>Continue with Atlas</Button></> : <p className="text-sm text-atlas-muted">{lessons.length && mastery.met.size === lessons.length ? "All saved lesson criteria are met. Review your next direction with Atlas." : "Review the roadmap and prerequisite gaps below."}</p>}
    </div> : <div className="space-y-2"><h3 className="font-semibold text-atlas-foreground">Build a learning plan around your goal</h3><p className="text-sm text-atlas-muted">Tell Atlas what you want to achieve, what you already know and what resources you have.</p><Button size="sm" variant="outline" disabled={busy} onClick={()=>onPrompt("Create my learning roadmap for ")}>Plan with Atlas</Button></div>}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <details className="rounded-lg border border-atlas-border p-3"><summary className="cursor-pointer text-sm font-medium text-atlas-foreground">Roadmap, practice, evidence and learning settings</summary><div className="mt-4 min-w-0 space-y-4">{children}</div></details>
  </section>;
}
