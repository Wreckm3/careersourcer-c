import test from "node:test";
import assert from "node:assert/strict";
import {plan} from "../supabase/functions/atlas-prospects/planner.ts";

const example = {price:500,variable:200,fixed:700,removable:500,budget:600,deposit:250,capacity:10,demand:7};
const pro = (overrides={}) => {
  const result=plan("elite",{...example,...overrides});
  assert.ok(result.rows);
  return result;
};
test("only Pro receives optimization and Plus gets unit economics",()=>{
  for(const tier of ["free","builder"] as const) assert.deepEqual(plan(tier,example),{error:"forbidden"});
  assert.deepEqual(plan("professional",example),{base:{margin:300,breakEven:3,firstCash:900}});
});
test("budget and demand constrain sales and deposits never inflate profit",()=>{
  const [baseline,lean,prepaid]=pro().rows!;
  assert.equal(baseline.best,null);
  assert.equal(lean.best?.qty,2);
  assert.equal(lean.best?.profit,400);
  assert.deepEqual(prepaid.best,{qty:7,cash:0,profit:1900,costs:1600,revenue:3500});
  assert.equal(prepaid.half?.profit,700);
});
test("enough preorders must exist before recommending zero cash",()=>{
  const row=pro({budget:0}).rows!.at(-1)!;
  assert.equal(row.minimumOrders,4);
  assert.equal(row.half,null);
  assert.equal(pro({budget:0,capacity:3}).winner,null);
});
test("never recommend a loss, empty market or unaffordable batch",()=>{
  assert.equal(pro({variable:501}).winner,null);
  assert.equal(pro({demand:0}).winner,null);
  assert.equal(pro({budget:0,deposit:0}).winner,null);
  assert.equal(pro({variable:500}).base!.breakEven,null);
});
test("invalid assumptions fail closed",()=>{
  for(const changes of [{price:0},{fixed:-1},{variable:Infinity},{deposit:501},{removable:701},{capacity:1.5},{demand:"4"}]){
    assert.deepEqual(plan("elite",{...example,...changes} as typeof example),{error:"invalid"});
  }
});
test("lowest startup cash and highest profit can mean different quantities",()=>{
  const r=pro({budget:5000,deposit:0});
  assert.equal(r.cheapest,"Skip optional costs");
  assert.equal(r.rows![1].lowest?.cash,400);
  assert.equal(r.rows![1].best?.cash,1600);
});
test("optimization matches exhaustive small batches across pricing and cost combinations",()=>{
  for(const fixed of [0,5,10]) for(const variable of [0,3,5,7]) for(const deposit of [0,2,4,5]) for(const budget of [0,2,10,40]) {
    const row=pro({fixed,variable,deposit,budget,price:5,removable:0}).rows!.at(-1)!;
    const orders=Array.from({length:7},(_,i)=>i+1).map(qty=>({
      qty,profit:qty*(5-variable)-fixed,cash:Math.max(0,fixed+qty*(variable-deposit)),
    })).filter(o=>o.cash<=budget);
    const profitable=orders.filter(o=>o.profit>0);
    assert.equal(row.best?.profit,orders.length?Math.max(...orders.map(o=>o.profit)):undefined);
    assert.equal(row.lowest?.cash,profitable.length?Math.min(...profitable.map(o=>o.cash)):undefined);
  }
});
