import { test } from "node:test";
import assert from "node:assert/strict";
import { chatDelivery } from "../supabase/functions/_shared/atlas/chatDelivery.ts";
import { chatLimit, routeAtlasRequest } from "../supabase/functions/_shared/atlas/credits.ts";
import { addChoice, guidanceChoices, resume, partialNotice, followUps } from "../src/lib/atlas/smartGuidance.ts";
import { parseAtlasSseFrame, mergeAtlasText } from "../src/lib/atlas/sse.ts";
import { observeAtlasProviderSseStream } from "../supabase/functions/_shared/atlas/provider.ts";

test("actual SSE observer requires readable output and a successful terminal event", async () => {
  const text = {type:"response.output_text.delta",delta:"Try this"};
  const end = {type:"response.completed"};
  const scenarios: [object[],boolean][] = [
    [[text,end],true], [[end],false], [[text],false],
    [[text,{type:"response.incomplete"}],false],
    [[text,{type:"response.failed"},end],false],
    [[{...text,delta:" "},end],false],
    [[{...end,response:{output:[{content:[{text:"OK"}]}]}}],true],
  ];
  for (const [events,expected] of scenarios) {
    const tracker = chatDelivery();
    const stream = new Response(events.map(e => "data: "+JSON.stringify(e)+"\n\n").join("")+"data: [DONE]\n\n");
    await new Response(observeAtlasProviderSseStream(stream.body!,200,()=>{},undefined,tracker.observe)).text();
    assert.equal(tracker.delivered(),expected);
  }
});
test("interrupted text survives and continuation is a draft", () => {
  const parsed = parseAtlasSseFrame('data: {"type":"response.incomplete","response":{"output_text":"Keep this"}}');
  assert.ok(parsed?.interrupted);
  assert.equal(mergeAtlasText("",parsed),"Keep this");
  assert.equal(guidanceChoices("",partialNotice,false),resume);
  assert.match(addChoice("",resume[0]),/^Continue/);
  assert.equal(guidanceChoices("", "Try one prompt",false),followUps);
  assert.deepEqual(guidanceChoices("Android\nApproach: AI tools\nBudget: Free only","",false),[]);
});
test("tier, intent and wallet cap, with existing credits and roadmap limits", () => {
  assert.deepEqual((["free","builder","professional","elite"] as const).map(t=>chatLimit("Deep research",t)),[700,1200,2500,4000]);
  assert.deepEqual(["Hey","Who are you?","Step by step","Approach: AI tools","Detailed plan"].map(p=>chatLimit(p,"elite")),[300,700,1500,2000,2500]);
  const base = {tier:"elite",availableCredits:800,feature:"mentorship",essentialMode:false,messageCharacters:200,operation:"conversation",chatPrompt:"Siege Wheel\nApproach: AI tools"} as const;
  assert.equal(routeAtlasRequest(base).maxOutputTokens,2000);
  assert.equal(routeAtlasRequest(base).worstCaseCredits,2);
  assert.equal(routeAtlasRequest({...base,essentialMode:true}).maxOutputTokens,700);
  assert.equal(routeAtlasRequest({...base,chatPrompt:undefined,operation:"roadmap_generation"}).maxOutputTokens,2000);
});
