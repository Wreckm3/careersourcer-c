import type { AtlasTier } from "../_shared/atlas/entitlements.ts";

export type Costs = {
  price: number; variable: number; fixed: number;
  budget?: number; removable?: number; deposit?: number; capacity?: number; demand?: number;
};

function valid(value: unknown, max = 10_000_000, min = 0): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max;
}

function economics(price: number, variable: number, fixed: number) {
  const margin = price - variable;
  return { margin, firstCash: fixed + variable,
    breakEven: margin > 0 ? Math.ceil(fixed / margin) : margin === 0 && fixed === 0 ? 0 : null };
}

// One batch of confirmed orders. All setup and production costs precede final payments.
// Deposits are available only against those orders, never counted as extra revenue.
function compare(price: number, variable: number, fixed: number, budget: number,
  limit: number, deposit: number, label: string) {
  const base = economics(price, variable, fixed);
  const gap = variable - deposit;
  const cash = (units: number) => Math.max(0, fixed + units * gap);
  const units = gap > 0 ? Math.max(0, Math.min(limit, Math.floor((budget - fixed) / gap))) : limit;
  const feasible = units > 0 && cash(units) <= budget;
  const minimumOrders = gap < 0 ? Math.max(1, Math.ceil((fixed - budget) / -gap)) : 1;
  const minimumCash = limit === 0 ? null : cash(gap < 0 ? limit : 1);
  const forecast = (qty: number) => ({
    qty, revenue: price * qty, costs: fixed + variable * qty,
    profit: base.margin * qty - fixed, cash: cash(qty),
  });
  // With a nonpositive margin, producing more cannot increase profit.
  const best = feasible ? forecast(base.margin > 0 ? units : minimumOrders) : null;
  const firstProfit = base.margin > 0 ? Math.max(minimumOrders, Math.floor(fixed/base.margin)+1) : Infinity;
  const lowest = feasible && firstProfit <= units
    ? forecast(gap < 0 ? Math.min(units,Math.max(firstProfit,Math.ceil(fixed / -gap))) : firstProfit)
    : null;
  return { label, lowest, ...base, firstCash: cash(1), minimumCash, deposit,
    minimumOrders: feasible ? minimumOrders : null,
    half: feasible && Math.floor(units/2) >= minimumOrders ? forecast(Math.floor(units/2)) : null,
    best, noSalesLoss: fixed };
}

export function plan(tier: AtlasTier, input: Costs) {
  if (tier !== "professional" && tier !== "elite") return { error: "forbidden" } as const;
  if (!input || !valid(input.price, 10_000_000, 1) || !valid(input.variable) || !valid(input.fixed)) {
    return { error: "invalid" } as const;
  }
  const { price, variable, fixed, removable, budget, capacity, demand, deposit } = input;
  const base = economics(price, variable, fixed);
  if (tier === "professional") return { base };
  if (!valid(removable, fixed) || !valid(budget) || !valid(capacity, 100_000) ||
      !valid(demand, 100_000) || !valid(deposit, price)) return { error: "invalid" } as const;
  const limit = Math.min(capacity, demand);
  const lean = fixed - removable;
  const rows = [compare(price, variable, fixed, budget, limit, 0, "Original plan")];
  if (removable > 0) rows.push(compare(price, variable, lean, budget, limit, 0, "Skip optional costs"));
  if (deposit > 0) rows.push(compare(price, variable, lean, budget, limit, deposit, "Lean with agreed deposits"));
  const winner = rows.filter(row => row.best && row.best.profit > 0)
    .sort((a,b) => b.best!.profit - a.best!.profit || a.best!.cash - b.best!.cash)[0];
  const cheapest = rows.filter(row => row.lowest)
    .sort((a,b) => a.lowest!.cash - b.lowest!.cash || a.lowest!.qty - b.lowest!.qty)[0];
  return { base, rows, cheapest: cheapest?.label ?? null, winner: winner?.label ?? null, limit };
}
export type PlanResult = ReturnType<typeof plan>;
