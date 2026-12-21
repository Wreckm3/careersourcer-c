import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {atlasVisualKind, readAtlasVisual, ATLAS_VISUAL_ACCEPT, ATLAS_VISUAL_IMAGE_MAX_BYTES, ATLAS_VISUAL_VIDEO_MAX_BYTES} from '../src/lib/atlas/visualExtract.ts';
import {atlasVisionInput,boundedJpegDataUrl,validateAtlasVisual,readAtlasBoundedJson,ATLAS_VISION_GUIDANCE,canUseAtlasVisualReference} from '../supabase/functions/_shared/atlas/vision.ts';
import { AtlasVisualReferenceRequest } from '../supabase/functions/_shared/atlas/visionRequest.ts';
import { resolveAtlasEntitlements, authorizeAtlasFeature } from '../supabase/functions/_shared/atlas/entitlements.ts';
import { atlasComposerMode } from '../src/lib/atlas/composerAccess.ts';
import {atlasOperationPayloadHash} from '../supabase/functions/_shared/atlas/operationIdentity.ts';
import {checkAtlasLunaInput} from '../supabase/functions/_shared/atlas/inputPreflight.ts';
const jpeg = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAAwAEADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD2qiiiqPECiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooA//2Q==';
const image = {kind:'image' as const,dataUrl:jpeg,timestampsMs:[]};
const video = {kind:'video' as const,dataUrl:jpeg,timestampsMs:[100,350,600,850]};
test('recognizes mobile gallery filenames, MIME-only selections and larger local source limits',()=>{
  assert.equal(atlasVisualKind({name:'IMG_1234.MOV',type:''}),'video');
  assert.equal(atlasVisualKind({name:'content',type:'video/quicktime'}),'video');
  assert.equal(atlasVisualKind({name:'photo',type:'image/jpeg'}),'image');
  assert.equal(atlasVisualKind({name:'IMG.HEIC',type:'image/heic'}),'image');
  assert.equal(atlasVisualKind({name:'picture.svg',type:'image/svg+xml'}),undefined);
  assert.match(ATLAS_VISUAL_ACCEPT,/image\/\*,video\/\*/);
  assert.equal(ATLAS_VISUAL_IMAGE_MAX_BYTES,25*1024*1024);
  assert.equal(ATLAS_VISUAL_VIDEO_MAX_BYTES,250*1024*1024);
});
test('rejects oversized media before decoding or creating a preview',async()=>{
  await assert.rejects(readAtlasVisual({name:'photo.jpg',type:'image/jpeg',size:ATLAS_VISUAL_IMAGE_MAX_BYTES+1} as File),/25 MB/);
  await assert.rejects(readAtlasVisual({name:'clip.mov',type:'video/quicktime',size:ATLAS_VISUAL_VIDEO_MAX_BYTES+1} as File),/250 MB/);
});
test('uses a single, native, directly tappable visual file input',()=>{
  const component=readFileSync('src/components/atlas/AtlasConversation.tsx','utf8');
  assert.match(component,/<input type="file" aria-label="Upload image or video" accept=\{ATLAS_VISUAL_ACCEPT\}/);
  assert.doesNotMatch(component,/visualInput\.current\?\.click\(\)/);
  assert.match(component,/atlasVisualKind\(file\)/);
});
test('accepts one bounded JPEG or legacy four-frame sheet with ordered timestamps',()=>{
  assert.ok(boundedJpegDataUrl(jpeg)); assert.ok(validateAtlasVisual(image)); assert.ok(validateAtlasVisual(video));
});
test('rejects external URLs, malformed data, extra fields, invalid kind, timestamps and oversize',()=>{
  for(const dataUrl of ['https://example.com/a.jpg','data:image/png;base64,AAAA','data:image/jpeg;base64,AAAA',jpeg.slice(0,-8),jpeg+'A'.repeat(240000)]) assert.equal(validateAtlasVisual({...image,dataUrl}),false);
  for(const ref of [{...image,extra:1},{...image,kind:'audio'},{...image,timestampsMs:[1]},{...video,timestampsMs:[0,0,2,3]},{...video,timestampsMs:[0,1,2,300001]},{...video,timestampsMs:[1,2,3]},{...video,timestampsMs:[0,1,2,2.5]}]) assert.equal(validateAtlasVisual(ref),false);
});
test('accepts timestamps from a five-minute clip while retaining the bounded sample counts',()=>{
  assert.ok(validateAtlasVisual({...video,timestampsMs:[30000,105000,180000,255000]}));
  assert.equal(validateAtlasVisual({...video,timestampsMs:[30000,105000,180000,300001]}),false);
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
  const handler=readFileSync('supabase/functions/atlas/index.ts','utf8');assert.ok(handler.indexOf('if (parsed.data.visualReference) {')<handler.indexOf('db.rpc("consume_atlas_request"'));const gate=handler.slice(handler.indexOf('if (parsed.data.visualReference) {'),handler.indexOf('// Validate the saved message and project'));
  assert.match(gate,/canUseAtlasVisualReference\(Deno\.env\.get\("ATLAS_VISION_PILOT_ENABLED"\) === "true", generationAccessResult\.data, generationAccessResult\.error, accountEligibility\.data\)/);
  assert.doesNotMatch(gate,/founderEntitlementResult/);assert.match(handler,/ATLAS_VISION_PILOT_ENABLED/);assert.match(handler,/atlasVisionInput\(input, parsed.data.visualReference\)/);assert.match(handler,/checkAtlasLunaInput\(provider.apiKey, providerBody, ceiling\)/);
  const workspace=readFileSync('src/pages/AtlasWorkspace.tsx','utf8');assert.match(workspace,/Boolean\(files\?\.length \|\| vision\)/);assert.match(workspace,/visualReference: vision/);assert.match(workspace,/controller.prepareTurn\(controllerContext, priorMessages, prompt\)/);
});

test('the Atlas request field accepts longer video samples without widening its shape', () => {
  const handler = readFileSync('supabase/functions/atlas/index.ts', 'utf8');
  assert.match(handler, /visualReference: AtlasVisualReferenceRequest\.optional\(\)/);

  for (const timestampsMs of [[9000, 31500, 54000, 76500], [30000, 105000, 180000, 255000], [30000, 105000, 180000, 300000]]) {
    const reference = { ...video, timestampsMs };
    const parsed = AtlasVisualReferenceRequest.safeParse(reference);
    assert.ok(parsed.success);
    assert.ok(validateAtlasVisual(parsed.data));
  }

  assert.equal(AtlasVisualReferenceRequest.safeParse({ ...video, timestampsMs: [30000, 105000, 180000, 300001] }).success, false);
  for (const count of [6, 8]) {
    const reference = { ...video, timestampsMs: Array.from({ length: count }, (_, i) => i * 20000) };
    assert.ok(AtlasVisualReferenceRequest.safeParse(reference).success);
    assert.ok(validateAtlasVisual(reference));
  }
  for (const count of [0, 3, 5, 7, 9]) {
    const reference = { ...video, timestampsMs: Array.from({ length: count }, (_, i) => i) };
    assert.equal(AtlasVisualReferenceRequest.safeParse(reference).success, false);
    assert.equal(validateAtlasVisual(reference), false);
  }
  assert.equal(AtlasVisualReferenceRequest.safeParse({ ...video, timestampsMs: [1, 2, 3, 4, 4, 5] }).success, false);
  assert.equal(AtlasVisualReferenceRequest.safeParse({ ...video, extra: true }).success, false);
});

test('eligible non-founder adult mentorship can use vision; teen and access failures remain closed',()=>{
  const adult = { onboarding_status: 'adult_eligible' };
  const teen = { onboarding_status: 'teen_eligible' };
  const freeLearner=resolveAtlasEntitlements(null,new Date(),false,false);
  assert.equal(freeLearner.tier,'free');
  assert.equal(authorizeAtlasFeature(freeLearner,'mentorship').allowed,true);
  assert.equal(canUseAtlasVisualReference(true,true,null,adult),true);
  assert.equal(canUseAtlasVisualReference(true,true,null,teen),false);
  assert.equal(canUseAtlasVisualReference(true,true,null,null),false);
  assert.equal(canUseAtlasVisualReference(true,true,null,{ onboarding_status: 'minimum_age_not_met' }),false);
  assert.equal(canUseAtlasVisualReference(true,true,null,{ onboarding_status: 'additional_verification_required' }),false);
  assert.equal(canUseAtlasVisualReference(false,true,null,adult),false);
  assert.equal(canUseAtlasVisualReference(true,false,null,adult),false);
  assert.equal(canUseAtlasVisualReference(true,null,null,adult),false);
  assert.equal(canUseAtlasVisualReference(true,'true',null,adult),false);
  assert.equal(canUseAtlasVisualReference(true,true,new Error('RPC failure'),adult),false);
});

test('composer stays mounted during same-account rechecks but never across account changes or denied access',()=>{
  assert.equal(atlasComposerMode('learner','learner',true,false),'rechecking');
  assert.equal(atlasComposerMode('learner','another',true,false),'loading');
  assert.equal(atlasComposerMode('learner',null,true,false),'loading');
  assert.equal(atlasComposerMode('learner','learner',false,false),'locked');
  assert.equal(atlasComposerMode(null,'learner',true,false),'locked');
  assert.equal(atlasComposerMode('learner',null,false,true),'ready');
  const workspace=readFileSync('src/pages/AtlasWorkspace.tsx','utf8');
  assert.match(workspace,/const visionReleaseEnabled = import\.meta\.env\.VITE_ATLAS_VISION_PILOT_ENABLED === "true"/);
  assert.match(workspace,/generationAccess\.userId === user\?\.id && generationAccess\.visualAgeAllowed/);
  assert.match(workspace,/mayUseAtlasVisionAccount\(age\.value\.data\)/);
  assert.match(workspace,/previous\.userId === userId && previous\.visualAgeAllowed/);
  assert.match(workspace,/accessChecking=\{composerMode === "rechecking"\}/);
  assert.match(workspace,/accessLocked \|\| workspaceCheckingAccess\) return false/);
  const composer=readFileSync('src/components/atlas/AtlasConversation.tsx','utf8');
  assert.match(composer,/if \(accessChecking\) return;/);
});
