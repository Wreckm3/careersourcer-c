import assert from "node:assert/strict";
import { test } from "node:test";
import { validateAtlasExperience, splitAtlasExperience, atlasExperiencePlainText, calculateAtlasBusiness, clampBusinessValue, resolveAtlasExperienceTheme } from "../src/lib/atlas/experience.ts";
const quiz = { v:1, type:"quiz", question:"What is 2+2?", options:["3","4"], correctIndex:1, explanation:"Two plus two is four." };
const choices = {v:1,type:"choices",title:"Next steps",options:[{label:"Build",prompt:"Show a small prototype"},{label:"Learn",prompt:"Explain the prerequisites"}]};
const business = {v:1,type:"business",title:"Hoodie scenario",price:1500,unitCost:800,units:20,fixedCost:2000};
const map = {v:1,type:"mindmap",title:"Web development",branches:[{label:"HTML",detail:"Structure"},{label:"CSS",detail:"Style"}]};
const frame = (payload: unknown) => `Here is an explanation.\n\n\`\`\`atlas-experience\n${JSON.stringify(payload)}\n\`\`\``;
test("all four bounded schemas are accepted",()=>{ for(const card of [quiz,choices,business,map]) assert.deepEqual(validateAtlasExperience(card),card); });
test("invalid schema, extra fields, unsafe numeric inputs and oversized text fail closed",()=>{for(const card of [{...quiz,v:2},{...quiz,correctIndex:2},{...quiz,options:["a"," A "]},{...quiz,options:["1","2","3","4","5"]},{...quiz,question:"a".repeat(241)},{...quiz,script:"alert(1)"},{...business,price:Infinity},{...business,units:-1},{...business,price:1.1},{...business,fixedCost:100000001},{...choices,options:[{label:"x",prompt:"y",url:"https://example.com"},choices.options[1]]},{...map,branches:[{label:"x",detail:"y"}]}]) assert.equal(validateAtlasExperience(card),null);});
test("completed terminal card preserves preceding prose",()=>{assert.deepEqual(splitAtlasExperience(frame(quiz)),{text:"Here is an explanation.",card:quiz,state:"ready"});});
test("streaming, even with a complete fence, never activates",()=>{for(const content of [frame(quiz),frame(quiz).slice(0,-3)]) {const r=splitAtlasExperience(content,true); assert.equal(r.state,"pending");assert.equal(r.card,null);}});
test("malformed or oversized terminal cards retain fallback",()=>{for(const content of [frame({foo:1}),"Explanation.\n```atlas-experience\n{invalid\n```","Explanation.\n```atlas-experience\n"+" ".repeat(1201)+"\n```",frame(quiz).slice(0,-3)]){const r=splitAtlasExperience(content);assert.equal(r.state,"invalid");assert.equal(r.card,null);assert.ok(r.text.length>0);}});
test("normal code, nested fences, duplicate or standalone cards remain plain",()=>{for(const content of ["Example:\n```js\nconsole.log(42)\n```", "````markdown\n"+frame(quiz)+"\n````",frame(quiz)+"\n"+frame(map),frame(quiz).split("\n\n")[1]]) {assert.equal(splitAtlasExperience(content).card,null);assert.equal(splitAtlasExperience(content).text,content);}});
test("completed cards tolerate trailing next action without displaying protocol", () => {
  for (const card of [quiz, choices, business, map]) {
    const suffix = "**Next action:** Practise for five minutes.";
    const content = frame(card) + "\n\n" + suffix;
    assert.deepEqual(splitAtlasExperience(content), { text: "Here is an explanation.\n\n" + suffix, card, state: "ready" });
    assert.match(atlasExperiencePlainText(content), /Next action:/);
    assert.doesNotMatch(atlasExperiencePlainText(content), /atlas-experience/);
  }
});
test("nonterminal cards never activate until the response completes", () => {
  const content = frame(map) + "\n\nNext action: Choose one branch.";
  assert.deepEqual(splitAtlasExperience(content, true), { text: "Here is an explanation.\n\nNext action: Choose one branch.", card: null, state: "pending" });
});
test("malformed nonterminal cards retain both prose sections and fail closed", () => {
  for (const content of [frame({foo:1}), "Explanation.\n```atlas-experience\n{invalid\n```", "Explanation.\n```atlas-experience\n"+" ".repeat(1201)+"\n```"]){
    const r = splitAtlasExperience(content + "\n\nNext action: Continue.");
    assert.equal(r.state, "invalid"); assert.equal(r.card, null);
    assert.match(r.text, /Next action: Continue/); assert.doesNotMatch(r.text, /atlas-experience/);
  }
});
test("ordinary code and prose surrounding a valid activity remain readable", () => {
  const code = "```js\nconsole.log(42)\n```";
  const content = frame(map) + "\n\n" + code + "\n\nNext action: Try it.";
  const r = splitAtlasExperience(content);
  assert.deepEqual(r.card, map); assert.ok(r.text.includes(code)); assert.match(r.text, /Next action: Try it/);
});
test("readable history preserves choices and explanation without raw protocol",()=>{for(const card of [quiz,choices,business,map]) {const s=atlasExperiencePlainText(frame(card));assert.match(s,/Here is an explanation/);assert.doesNotMatch(s,/```atlas-experience/);}assert.match(atlasExperiencePlainText(frame(quiz)),/Answer: 4/);});
test("business simulator computes profits and break-even correctly",()=>{assert.deepEqual(calculateAtlasBusiness(business),{revenue:30000,variableCost:16000,grossProfit:14000,operatingResult:12000,breakEvenUnits:3});assert.equal(calculateAtlasBusiness({...business,price:500}).operatingResult,-8000);assert.equal(calculateAtlasBusiness({...business,price:500}).breakEvenUnits,null);assert.equal(calculateAtlasBusiness({...business,units:0}).operatingResult,-2000);});
test("business bounds protect all local calculation paths",()=>{assert.equal(clampBusinessValue("price",Infinity),0);assert.equal(clampBusinessValue("units",1e99),10000);assert.equal(clampBusinessValue("fixedCost",-1),0);assert.equal(clampBusinessValue("price",0.6),1);});
test("theme uses current context, detects ambiguity and falls back to selected branch",()=>{assert.equal(resolveAtlasExperienceTheme("creative","Teach Python"),"technology");assert.equal(resolveAtlasExperienceTheme("technology","Calculate profit"),"business");assert.equal(resolveAtlasExperienceTheme("business","Blender basics"),"creative");assert.equal(resolveAtlasExperienceTheme("creative","Python business"),"neutral");assert.equal(resolveAtlasExperienceTheme("creative","hello"),"creative");assert.equal(resolveAtlasExperienceTheme(null),"neutral");});
