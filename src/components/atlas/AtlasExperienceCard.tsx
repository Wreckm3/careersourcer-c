import { useState } from "react";
import { ArrowUpRight, CheckCircle2, CircleHelp, GitBranch, Calculator, RotateCcw, Sparkles } from "lucide-react";
import {
  BUSINESS_LIMITS, calculateAtlasBusiness, clampBusinessValue,
  type AtlasExperience, type AtlasQuiz, type AtlasSimulator, type BusinessInputs,
} from "@/lib/atlas/experience";

const control = "min-h-11 rounded-xl border border-atlas-border bg-atlas-surface px-3 py-2 text-left text-sm text-atlas-foreground transition-colors hover:border-atlas-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atlas-accent disabled:cursor-not-allowed disabled:opacity-50";
const money = (value: number) => `${value < 0 ? "−" : ""}KSh ${Math.abs(value).toLocaleString("en-KE")}`;

function Quiz({ card }: { card: AtlasQuiz }) {
  const [answer, setAnswer] = useState<number | null>(null);
  const correct = answer === card.correctIndex;
  return <div className="space-y-3">
    <p className="font-medium text-atlas-foreground">{card.question}</p>
    <div className="grid gap-2" role="group" aria-label="Practice answer choices">
      {card.options.map((option, i) => <button type="button" key={i} disabled={answer !== null} aria-pressed={answer === i}
        onClick={() => setAnswer(i)} className={`${control} flex items-center gap-2 break-words disabled:opacity-100 ${answer === i ? "ring-2 ring-atlas-accent" : ""}`}>
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-atlas-background text-xs">{String.fromCharCode(65+i)}</span>
        <span className="min-w-0 flex-1 break-words">{option}</span>
        {answer !== null && i === card.correctIndex && <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-300" aria-label="Correct answer" />}
      </button>)}
    </div>
    {answer !== null && <div role="status" className="space-y-2 rounded-xl border border-atlas-border bg-atlas-background p-3 text-sm">
      <p className="font-semibold text-atlas-foreground">{correct ? "Correct!" : `Not quite. Correct answer: ${card.options[card.correctIndex]}`}</p>
      <p className="break-words text-atlas-muted">{card.explanation}</p>
      <button type="button" onClick={() => setAnswer(null)} className={`${control} inline-flex items-center gap-2`}><RotateCcw className="h-4 w-4" aria-hidden="true" /> Try again</button>
    </div>}
    <p className="text-xs text-atlas-muted">Practice only. Does not award XP or verified mastery.</p>
  </div>;
}

const fields: { key: keyof BusinessInputs; label: string; base: number }[] = [
  { key: "price", label: "Selling price per unit (KSh)", base: 1000 },
  { key: "unitCost", label: "Variable cost per unit (KSh)", base: 1000 },
  { key: "units", label: "Units sold in the period", base: 100 },
  { key: "fixedCost", label: "Fixed expenses in the same period (KSh)", base: 5000 },
];
function Business({ card }: { card: AtlasSimulator }) {
  const initial: BusinessInputs = { price: card.price, unitCost: card.unitCost, units: card.units, fixedCost: card.fixedCost };
  const [values, setValues] = useState(initial);
  const result = calculateAtlasBusiness(values);
  const update = (key: keyof BusinessInputs, n: number) => setValues(current => ({ ...current, [key]: clampBusinessValue(key, n) }));
  return <div className="space-y-4">
    <p className="break-words font-medium text-atlas-foreground">{card.title}</p>
    <p className="text-xs text-atlas-muted">Illustrative scenario, not a forecast. Change the assumptions to explore the outcome.</p>
    {fields.map(({ key, label, base }) => {
      const max = Math.min(BUSINESS_LIMITS[key], Math.max(base, initial[key]*3, values[key]));
      return <div key={key} className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-medium text-atlas-foreground">{label}</span>
          <input type="number" min={0} max={BUSINESS_LIMITS[key]} step={1} aria-label={label} value={values[key]}
            onChange={e => update(key, Number(e.target.value))} className="w-28 max-w-full rounded-lg border border-atlas-border bg-atlas-background px-2 py-2 text-sm tabular-nums text-atlas-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atlas-accent" />
        </div>
        <input type="range" min={0} max={max} step={1} value={values[key]} aria-label={`Adjust ${label}`} onChange={e => update(key, Number(e.target.value))} className="atlas-experience-slider h-7 w-full cursor-pointer" />
      </div>;
    })}
    <dl aria-live="polite" className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      {[["Revenue", result.revenue], ["Variable costs", result.variableCost], ["Gross profit", result.grossProfit], ["Operating result", result.operatingResult]].map(([label, n]) => <div className="min-w-0 rounded-xl border border-atlas-border bg-atlas-background p-3" key={String(label)}>
        <dt className="text-xs text-atlas-muted">{label}</dt><dd className={`mt-1 break-words font-semibold tabular-nums ${Number(n) < 0 ? "text-rose-300" : "text-atlas-foreground"}`}>{money(Number(n))}</dd>
      </div>)}
    </dl>
    <p className="text-sm text-atlas-muted">{result.breakEvenUnits === null ? "No positive contribution per unit; review selling price and variable cost." : `Break-even: ${result.breakEvenUnits.toLocaleString("en-KE")} units at these assumptions.`} Taxes and omitted expenses are not included.</p>
    <button type="button" className={`${control} inline-flex items-center gap-2`} onClick={() => setValues(initial)}><RotateCcw className="h-4 w-4" aria-hidden="true" /> Reset assumptions</button>
  </div>;
}

export function AtlasExperienceCard({ card, canPreparePrompt, onPreparePrompt }: { card: AtlasExperience; canPreparePrompt: boolean; onPreparePrompt: (prompt: string) => void }) {
  const [selected, setSelected] = useState<number | null>(null);
  const Icon = card.type === "quiz" ? CircleHelp : card.type === "business" ? Calculator : card.type === "mindmap" ? GitBranch : Sparkles;
  const heading = card.type === "quiz" ? "Quick practice" : card.type === "business" ? "Business simulator" : card.type === "mindmap" ? "Explore connections" : "Choose your next step";
  return <section aria-label={heading} className="atlas-experience-card my-4 min-w-0 overflow-hidden rounded-2xl border border-atlas-border bg-atlas-surface/50 p-3 sm:p-4">
    <div className="mb-3 flex items-center gap-2 text-xs font-semibold tracking-wide text-atlas-accent"><Icon className="h-4 w-4 shrink-0" aria-hidden="true" />{heading}<span className="ml-auto text-[10px] font-normal text-atlas-muted">Interactive</span></div>
    {card.type === "quiz" && <Quiz card={card} />}
    {card.type === "business" && <Business card={card} />}
    {card.type === "choices" && <div className="space-y-3">
      <p className="break-words text-sm font-medium text-atlas-foreground">{card.title}</p>
      <div className="grid gap-2 sm:grid-cols-2">{card.options.map((option, i) => <button key={i} type="button" className={`${control} flex min-w-0 items-center justify-between gap-2`} disabled={!canPreparePrompt} onClick={() => onPreparePrompt(option.prompt)}><span className="min-w-0 break-words">{option.label}</span><ArrowUpRight className="h-4 w-4 shrink-0 text-atlas-accent" aria-hidden="true" /></button>)}</div>
      <p className="text-xs text-atlas-muted">{canPreparePrompt ? "A choice fills the message box. Review it and send when ready." : "Finish the current reply or clear your draft to use a suggestion."}</p>
    </div>}
    {card.type === "mindmap" && <div className="space-y-3">
      <div className="mx-auto w-fit max-w-full rounded-xl border border-atlas-accent/60 bg-atlas-background px-4 py-3 text-center text-sm font-semibold break-words text-atlas-foreground">{card.title}</div>
      <div className="mx-auto h-4 w-px bg-atlas-accent/60" aria-hidden="true" />
      <div className="grid gap-2 border-t border-atlas-border pt-3 sm:grid-cols-2" role="group" aria-label="Mind map branches">
        {card.branches.map((branch, i) => <button key={i} type="button" aria-expanded={selected === i} className={`${control} min-w-0 break-words ${selected === i ? "ring-2 ring-atlas-accent" : ""}`} onClick={() => setSelected(current => current === i ? null : i)}>{branch.label}</button>)}
      </div>
      {selected !== null && card.branches[selected] && <div role="status" className="rounded-xl border border-atlas-border bg-atlas-background p-3 text-sm"><p className="mb-1 font-semibold break-words text-atlas-foreground">{card.branches[selected].label}</p><p className="break-words text-atlas-muted">{card.branches[selected].detail}</p></div>}
      <p className="text-xs text-atlas-muted">Select a branch to explore its meaning.</p>
    </div>}
  </section>;
}
