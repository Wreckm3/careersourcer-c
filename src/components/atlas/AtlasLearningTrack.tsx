import { useState } from "react";
import { Link } from "react-router-dom";
import { visibleLearningModules, type LearningTrack, type LearningAccess } from "@/lib/atlas/learningEngine";

export function AtlasLearningTrack({ track, access }: { track: LearningTrack; access: Exclude<LearningAccess, "hidden"> }) {
  const modules = visibleLearningModules(track, access);
  const [selectedId, setSelectedId] = useState(track.modules[0].lesson.id);
  const entry = modules.find(module => module.lesson.id === selectedId) ?? modules[0];
  const lesson = entry.lesson;
  return (
    <section aria-label={`${track.title} learning pilot`} className="space-y-4 rounded-xl border border-atlas-border bg-atlas-surface/50 p-4 sm:p-5">
      <header>
        <p className="text-xs font-medium uppercase tracking-wide text-atlas-accent">Learning engine Â· {track.title} pilot</p>
        <h2 className="mt-1 text-lg font-semibold text-atlas-foreground">From discovery to independent practice</h2>
        <p className="mt-2 text-sm leading-6 text-atlas-muted">Read, build and test at your own pace. These authored practice modules use no Atlas AI credits. They supplement your StudyFlow and do not automatically award mastery or change your roadmap.</p>
        <p className="mt-2 text-xs text-atlas-muted">{track.equipmentGuidance}</p>
      </header>
      <label className="block space-y-1 text-sm font-medium text-atlas-foreground">
        <span>Practice module</span>
        <select value={lesson.id} onChange={event => setSelectedId(event.target.value)} className="w-full rounded-md border border-atlas-border bg-atlas-background p-2 text-atlas-foreground">
          {modules.map(({ lesson: module }, index) => <option key={module.id} value={module.id}>{index + 1}. {module.title}</option>)}
        </select>
      </label>
      <article key={lesson.id} className="min-w-0 space-y-4 text-sm leading-6 text-atlas-muted">
        <div><h3 className="text-base font-semibold text-atlas-foreground">{lesson.title}</h3><p>About {lesson.minutes} minutes Â· estimate, not a deadline</p><p className="mt-1 text-xs">Skills: {entry.skills.map(skill => skill.replace(/-/g, " ")).join(" Â· ")}</p>{entry.prerequisites.length > 0 && <p className="mt-1 text-xs">Recommended prior practice: {entry.prerequisites.map(id => track.modules.find(module => module.lesson.id === id)?.lesson.title ?? id).join("; ")}</p>}</div>
        <div><h4 className="font-semibold text-atlas-foreground">Learning objectives</h4><ul className="list-disc space-y-1 pl-5">{lesson.objectives.map(item => <li key={item}>{item}</li>)}</ul></div>
        <div className="space-y-2"><h4 className="font-semibold text-atlas-foreground">Learn the concept</h4>{lesson.teaching.map(paragraph => <p key={paragraph}>{paragraph}</p>)}</div>
        <div><h4 className="font-semibold text-atlas-foreground">Worked example</h4>{entry.exampleKind === "code" ? <pre className="mt-2 max-w-full overflow-x-auto rounded-md border border-atlas-border bg-atlas-background p-3 text-xs text-atlas-foreground"><code>{lesson.example}</code></pre> : <p className="mt-2 whitespace-pre-wrap break-words rounded-md border border-atlas-border bg-atlas-background p-3">{lesson.example}</p>}</div>
        <div><h4 className="font-semibold text-atlas-foreground">Guided practice</h4><ol className="list-decimal space-y-1 pl-5">{lesson.walkthrough.map(item => <li key={item}>{item}</li>)}</ol></div>
        <div><h4 className="font-semibold text-atlas-foreground">Independent challenge</h4><p>{lesson.practice}</p></div>
        <div><h4 className="font-semibold text-atlas-foreground">Self-check criteria</h4><ul className="list-disc space-y-1 pl-5">{entry.criteria.map(criterion => <li key={criterion.id}>{criterion.description}</li>)}</ul></div>
        <details className="rounded-md border border-atlas-border p-3"><summary className="cursor-pointer font-semibold text-atlas-foreground">Knowledge check: {lesson.question}</summary><p className="mt-2">{lesson.answer}</p></details>
        <div><h4 className="font-semibold text-atlas-foreground">If you get stuck</h4><p>{lesson.recovery}</p></div>
        <div><h4 className="font-semibold text-atlas-foreground">Evidence to keep</h4><p>{lesson.evidence}</p><p className="mt-1 text-xs">Use the existing Learning Lab to submit relevant evidence against an approved roadmap item when available. This pilot does not submit or assess evidence automatically.</p></div>
      </article>
      {access === "preview" && <div className="rounded-md border border-atlas-border p-3 text-sm text-atlas-muted"><p>Preview: the first module is available after the five starter sessions. {track.modules.length > 1 ? "The remaining practice modules are intended for Basic (KSh 99/month) and above during the pilot." : "This track currently has one practice module."}</p><Link to="/pricing" className="mt-2 inline-block font-semibold text-atlas-accent underline">Compare plans</Link></div>}
      <p className="text-xs leading-5 text-atlas-muted">Pilot content awaits educator and learner review. Self-checks are not independent assessment, professional certification or a guarantee of earnings.</p>
    </section>
  );
}

