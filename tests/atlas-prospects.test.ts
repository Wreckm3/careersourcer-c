import assert from "node:assert/strict";
import test from "node:test";
import { authorized, discover, fromSearch, validate } from "../supabase/functions/atlas-prospects/core.ts";

const query = { city: "Nairobi", sector: "Restaurants", service: "design" };
test("server access follows Pro and complimentary grants, eligibility and expiry", () => {
  const sub = {tier:"elite",status:"active",current_period_end:"2030-01-01"};
  const now = new Date("2026-12-29");
  for (const tier of ["free","builder","professional","invalid"]) {
    assert.equal(authorized({...sub,tier},false,false,true,true,now),false);
  }
  assert.equal(authorized(sub,false,false,true,true,now),true);
  assert.equal(authorized({...sub,status:"canceled"},false,false,true,true,now),false);
  assert.equal(authorized(sub,false,false,true,true,new Date("2031-01-01")),false);
  assert.equal(authorized(null,true,false,true,true),true);
  assert.equal(authorized(null,false,true,true,true),true);
  assert.equal(authorized(null,"true",false,true,true),false);
  assert.equal(authorized(null,true,false,true,false),false);
  assert.equal(authorized(null,true,false,false,true),false);
});
test("reject unrecognized service and unsafe links", () => {
  assert.equal(validate({...query,service:"constructor"}),null);
  assert.equal(validate({...query,manual:{name:"x",detail:"y",url:"javascript:alert(1)"}}),null);
});
test("directory fallback is explicit and scoped to Nairobi restaurants", async () => {
  const q = validate(query)!;
  const directory = await discover(q);
  assert.equal(directory.mode,"directory");
  assert.equal(directory.results.length,4);
  assert.equal((await discover({...q,city:"Eldoret"})).results.length,0);
  assert.equal((await discover(q,async()=>{throw Error()})).mode,"unavailable");
  assert.equal((await discover(q,async()=>[])).mode,"empty");
});
test("live candidates are sanitized, deduplicated and ranked by service relevance", async () => {
  const hit = {title:"Cafe",url:"https://cafe.example",description:"<b>Menu</b> info@cafe.example"};
  const result = await discover(validate(query)!,async () => fromSearch({web:{results:[
    {...hit,url:"https://other.example",description:"Lunch"},hit,hit,{...hit,url:"data:text/plain,bad"}
  ]}}));
  assert.equal(result.mode,"live");
  assert.equal(result.results.length,2);
  assert.equal(result.results[0].priority,3);
  assert.equal(result.results[0].detail,"Menu info@cafe.example");
});
test("manual review never invokes search provider",async()=>{
  const result = await discover(validate({...query,manual:{name:"Bakery",detail:"New menu",url:"https://bakery.example"}})!,async()=>{throw Error()});
  assert.equal(result.mode,"manual");
  assert.equal(result.results[0].name,"Bakery");
});
