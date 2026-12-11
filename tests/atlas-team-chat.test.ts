import assert from "node:assert/strict";
import { test } from "node:test";
import { completedTeamAtlasAnswer, isTeamAtlasMention, teamAtlasInstructions } from "../supabase/functions/_shared/atlas/teamChat.ts";
const frame = (x: unknown) => `data: ${JSON.stringify(x)}\n\n`;
const delta = (text: string) => frame({type:"response.output_text.delta",delta:text});
const end = (text: string) => frame({type:"response.completed",response:{status:"completed",output:[{content:[{type:"output_text",text}]}]}});
test("mentions are explicit, bounded and start the message",()=>{
  assert.ok(isTeamAtlasMention("@Atlas plan our sprint"));
  assert.ok(isTeamAtlasMention("  @ATLAS\nWhat next?"));
  for(const invalid of ["@Atlas","@Atlas   ","hi @Atlas help","@Atlasbot help","@Atlas "+"x".repeat(2000)]) assert.equal(isTeamAtlasMention(invalid),false);
});
test("completed text is authoritative; duplicate deltas are not appended",()=>{
  assert.equal(completedTeamAtlasAnswer(delta("partial")+end("A completed plan")+"data: [DONE]\n\n"),"A completed plan");
});
test("terminal event with deltas only preserves whitespace",()=>{
  assert.equal(completedTeamAtlasAnswer(delta("Plan")+delta(" ")+delta("now")+frame({type:"response.completed",response:{status:"completed"}})),"Plan now");
});
test("truncation, provider errors and incomplete events cannot publish",()=>{
  for(const body of [delta("partial"),delta("partial")+"data: [DONE]\n\n",delta("partial")+frame({type:"response.incomplete"}),end("ok")+frame({type:"error"}),end("ok")+end("ok"),end(""),end("x".repeat(4001)),"data: invalid\n\n"]) assert.throws(()=>completedTeamAtlasAnswer(body));
});
test("refusal parts are not published as a completed team plan",()=>{
  assert.throws(()=>completedTeamAtlasAnswer(frame({type:"response.completed",response:{output:[{content:[{type:"refusal",refusal:"No"}]}]}})));
});
test("team prompt preserves private-context boundary and advisory-only role",()=>{
  const prompt=teamAtlasInstructions({project:{name:"Fixture"}});
  assert.match(prompt,/private personal mentorship/);assert.match(prompt,/untrusted data/);assert.match(prompt,/Make recommendations, not assignments/);assert.match(prompt,/Fixture/);
});
