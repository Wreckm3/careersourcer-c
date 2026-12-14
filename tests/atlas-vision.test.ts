import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {atlasVisionInput,boundedJpegDataUrl,validateAtlasVisual,readAtlasBoundedJson,ATLAS_VISION_GUIDANCE} from '../supabase/functions/_shared/atlas/vision.ts';
import {atlasOperationPayloadHash} from '../supabase/functions/_shared/atlas/operationIdentity.ts';
import {checkAtlasLunaInput} from '../supabase/functions/_shared/atlas/inputPreflight.ts';
const jpeg = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAAwAEADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD2qiiiqPECiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooA//2Q==';
const image = {kind:'image' as const,dataUrl:jpeg,timestampsMs:[]};
const video = {kind:'video' as const,dataUrl:jpeg,timestampsMs:[100,350,600,850]};
test('accepts one bounded JPEG or a four-frame sheet with ordered timestamps',()=>{
  assert.ok(boundedJpegDataUrl(jpeg)); assert.ok(validateAtlasVisual(image)); assert.ok(validateAtlasVisual(video));
});
test('rejects external URLs, malformed data, extra fields, invalid kind, timestamps and oversize',()=>{
  for(const dataUrl of ['https://example.com/a.jpg','data:image/png;base64,AAAA','data:image/jpeg;base64,AAAA',jpeg.slice(0,-8),jpeg+'A'.repeat(240000)]) assert.equal(validateAtlasVisual({...image,dataUrl}),false);
  for(const ref of [{...image,extra:1},{...image,kind:'audio'},{...image,timestampsMs:[1]},{...video,timestampsMs:[0,0,2,3]},{...video,timestampsMs:[0,1,2,60001]},{...video,timestampsMs:[1,2,3]},{...video,timestampsMs:[0,1,2,2.5]}]) assert.equal(validateAtlasVisual(ref),false);
});
test('rejects image headers with excessive dimensions',()=>{
  const bytes=Buffer.from(jpeg.split(',')[1],'base64'); const marker=bytes.indexOf(Buffer.from([255,192])); assert.ok(marker>0); bytes.writeUInt16BE(9000,marker+5);
  assert.equal(boundedJpegDataUrl('data:image/jpeg;base64,'+bytes.toString('base64')),false);
});
test('keeps pixels in the final user message with explicit detail and times',()=>{
  const before={role:'assistant' as const,content:'Prior reply'};const latest={role:'user' as const,content:'Explain these steps'};
  const result=atlasVisionInput([before,latest],video); assert.deepEqual(result[0],before); const parts=result[1].content; assert.ok(Array.isArray(parts));
  assert.deepEqual(parts[1],{type:'input_image',image_url:jpeg,detail:'high'}); assert.match(JSON.stringify(parts[0]),/100, 350, 600, 850/); assert.match(JSON.stringify(parts[0]),/No audio/); assert.throws(()=>atlasVisionInput([before],video));
  assert.match(ATLAS_VISION_GUIDANCE,/never claim to have watched or heard/);
});
test('identity hash includes the visual payload and timestamps',async()=>{
  const a={requestId:'a',visualReference:video};const h=await atlasOperationPayloadHash(a);assert.equal(h,await atlasOperationPayloadHash({...a,requestId:'b'}));assert.notEqual(h,await atlasOperationPayloadHash({...a,visualReference:{...video,timestampsMs:[1,2,3,4]}}));
});
test('bounded body reader rejects actual overflow and malformed JSON even without Content-Length',async()=>{
  assert.deepEqual(await readAtlasBoundedJson(new Request('https://example.test',{method:'POST',body:'{"a":1}'}),7),{body:{a:1},bytes:7});
  assert.equal(await readAtlasBoundedJson(new Request('https://example.test',{method:'POST',body:'{"a":1}'}),6),null);
  assert.equal(await readAtlasBoundedJson(new Request('https://example.test',{method:'POST',body:'broken'}),32),null);
});
test('image-aware preflight sends the exact multimodal input and rejects an excessive count',async()=>{
  const input=atlasVisionInput([{role:'user',content:'Describe'}],image); const body={instructions:'Teach',input,reasoning:{effort:'none'},text:{verbosity:'low'}};
  const mock=async (_url:RequestInfo|URL,init?:RequestInit)=>{assert.deepEqual(JSON.parse(String(init?.body)).input,input);return new Response(JSON.stringify({object:'response.input_tokens',input_tokens:1000}));};
  assert.equal(await checkAtlasLunaInput('test',body,2000,mock as typeof fetch),'allowed');assert.equal(await checkAtlasLunaInput('test',body,1100,mock as typeof fetch),'too_large');
  assert.equal(await checkAtlasLunaInput('test',body,2000,(async()=>new Response('{}',{status:400})) as typeof fetch),'unavailable');
});
test('server pilot gates precede quota use and the existing metered path is preserved',()=>{
  const handler=readFileSync('supabase/functions/atlas/index.ts','utf8');assert.ok(handler.indexOf('if (parsed.data.visualReference) {')<handler.indexOf('db.rpc("consume_atlas_request"'));assert.match(handler,/founderEntitlementResult\.data !== true/);assert.match(handler,/ATLAS_VISION_PILOT_ENABLED/);assert.match(handler,/atlasVisionInput\(input, parsed.data.visualReference\)/);assert.match(handler,/checkAtlasLunaInput\(provider.apiKey, providerBody, ceiling\)/);
  const workspace=readFileSync('src/pages/AtlasWorkspace.tsx','utf8');assert.match(workspace,/Boolean\(files\?\.length \|\| vision\)/);assert.match(workspace,/visualReference: vision/);assert.match(workspace,/controller.prepareTurn\(controllerContext, priorMessages, prompt\)/);
});
