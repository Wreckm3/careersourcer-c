import { useState } from "react";
import type { Costs, PlanResult } from "../../../supabase/functions/atlas-prospects/planner";
import type { Tier } from "@/lib/tiers";

type Props = {
  tier: Tier;
  branch: string;
  project?: string;
  calculate: (costs: Costs) => Promise<PlanResult>;
  onPrompt: (text: string) => void;
};
const money = (value: number) => "KSh " + value.toLocaleString("en-KE");
const field = "w-full min-w-0 rounded-lg border border-atlas-border bg-atlas-sidebar p-2";
const button = "rounded-lg border border-atlas-border px-3 py-2 font-medium text-atlas-accent disabled:opacity-50";
const inputs = [
  ["price","Selling price per order",1],
  ["variable","Cost per order, including labour and fees",0],
  ["fixed","Setup and fixed costs for this batch",0],
  ["removable","Fixed costs you can skip without changing output",0],
  ["budget","Cash available",0],
  ["demand","Upper estimate of paying orders",0],
  ["capacity","Orders you can deliver",0],
  ["deposit","Agreed advance per order available before spending",0],
] as const;

export function AtlasCapitalPlan({tier, branch, project, calculate, onPrompt}: Props) {
  const pro = tier === "elite";
  const paid = pro || tier === "professional";
  const [product,setProduct] = useState(project ?? "");
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [snapshot,setSnapshot] = useState<{costs:Costs; result:PlanResult} | null>(null);
  const result = snapshot?.result;
  const prompt = () => {
    const context = [branch.slice(0,80),product.trim().slice(0,100) || "my current project"].join(" / ");
    const task = !snapshot ? "Give me a way to test demand without buying anything, using tools I already own. Ask what I have if unclear."
      : "Use these KSh estimates for one batch. Separate assumptions from facts. Suggest a specific free substitute and a way to verify costs. " +
        (pro ? "Explain the cheapest feasible profitable route and compare it with the highest profit shown. Identify what could invalidate each. Give me a first-customer experiment. Do not assume deposits or sales are guaranteed. "
             : "Explain break-even and how I can reduce my cost per order. ") + JSON.stringify({
          inputs:snapshot.costs, base:snapshot.result.base,
          options:snapshot.result.rows?.map(row=>({label:row.label,lowest:row.lowest,best:row.best})),
        });
    onPrompt("Help me launch this offer with minimal cash. Project data: " + context + "\n" + task);
  };
  return <details className="rounded-xl border border-atlas-border p-3 text-sm">
    <summary className="cursor-pointer font-semibold">Start with less · {pro ? "Pro profit planner" : paid ? "Plus break-even" : "Test an idea"}</summary>
    <div className="mt-3 space-y-3">
      <label className="block">Product or service
        <input className={field} maxLength={100} placeholder={branch} value={product} disabled={busy}
          onChange={e=>{setProduct(e.target.value);setSnapshot(null);}}/>
      </label>
      <p>Use what you own. Show a small sample to a potential buyer and check willingness to pay before buying supplies.</p>
      {paid && <form onSubmit={async e=>{
        e.preventDefault();
        if(busy) return;
        const form = new FormData(e.currentTarget);
        const costs = Object.fromEntries(inputs.slice(0,pro?8:3).map(([name])=>[name,Number(form.get(name))])) as Costs;
        setError(""); setSnapshot(null);
        if((costs.removable ?? 0)>costs.fixed || (costs.deposit ?? 0)>costs.price) {
          setError("Skipped costs cannot exceed fixed costs. Advances cannot exceed the selling price."); return;
        }
        setBusy(true);
        try {
          const data=await calculate(costs);
          if(!data?.base || (pro && !data.rows)) throw new Error();
          setSnapshot({costs,result:data});
        } catch {setError("Could not calculate. Check your plan and connection, then retry.");}
        finally {setBusy(false);}
      }}>
        <fieldset className="min-w-0 space-y-2" disabled={busy} onChange={()=>{setSnapshot(null);setError("");}}>
          <p className="text-atlas-muted">Use whole KSh for one batch. Include all costs before tax. Enter 0 for anything you can do for free.</p>
          {inputs.slice(0,pro?8:3).map(([key,label,min])=><label key={key} className="block">{label}
            <input type="number" required min={min} step={1} max={key==="capacity"||key==="demand"?100000:10000000} className={field} name={key}
              defaultValue={key==="deposit"||key==="removable"?0:undefined}/>
          </label>)}
          <button className={button} type="submit">{busy?"Calculating…":pro?"Compare launch options":"Calculate break-even"}</button>
        </fieldset>
      </form>}
      {error && <p role="alert">{error}</p>}
      {result?.base && <div role="status" className="space-y-3">
        <p>Original plan · {money(result.base.firstCash)} to start one order. Each sale contributes {money(result.base.margin)} toward fixed costs and profit.</p>
        <p>{result.base.breakEven===null?"No break-even at this price.": "Break-even · "+result.base.breakEven+" orders"}</p>
        {result.rows && <>
          <p className="font-semibold">{result.winner ? "Highest modeled profit · "+result.winner : "No profitable batch fits these assumptions. Test demand or revise costs before spending."}</p>
          <p>Up to {result.limit} orders based on demand and capacity. Assumes confirmed orders, costs paid before delivery and no reinvestment. Advances reduce cash needed and must be available upfront.</p>
          {result.rows.map(row=><section key={row.label} className="space-y-1 rounded-lg border border-atlas-border p-2">
            <h4 className="font-semibold">{row.label}</h4>
            {row.lowest && result.cheapest===row.label && <p className="font-semibold">Lowest cash for a profit · {money(row.lowest.cash)} upfront for {row.lowest.qty} orders. Estimated profit {money(row.lowest.profit)}.</p>}
            {row.best ? <>
              <p>Best case · {money(row.best.profit)} profit at {row.best.qty} orders</p>
              <p>{money(row.best.revenue)} sales − {money(row.best.costs)} costs</p>
              <p>Cash needed for this batch · {money(row.best.cash)}</p>
              {row.minimumOrders !== null && row.minimumOrders>1 && <p>Secure at least {row.minimumOrders} advances before spending.</p>}
              {row.half && <p>Lower volume · {money(row.half.profit)} profit at {row.half.qty} orders</p>}
            </> : <p>{row.minimumCash===null?"No demand or capacity entered.":"Minimum cash required · "+money(row.minimumCash)}</p>}
            <p>Fixed costs at risk if no orders come in · {money(row.noSalesLoss)}</p>
          </section>)}
          <p>These are estimates before tax. Confirm supplier quotes, sales and advance terms first.</p>
        </>}
      </div>}
      <button type="button" className={button} onClick={prompt} disabled={busy}>{snapshot?"Prepare a launch plan prompt":"Prepare a no-spend test prompt"}</button>
      <p className="text-xs text-atlas-muted">Review in chat before sending. Only sending to Atlas uses AI credits.</p>
    </div>
  </details>;
}
