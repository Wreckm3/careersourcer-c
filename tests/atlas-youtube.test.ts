import { analyzeClip, parseClip } from '../supabase/functions/atlas-youtube/video.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { sampledNotes, youtubeVideoId, findYouTubeVideoIds, youtubeWatchUrl, youtubeTranscriptName, makeYouTubeTranscript, mismatchedYouTubeTranscript, ATLAS_YOUTUBE_GUIDANCE } from '../supabase/functions/_shared/atlas/youtube.ts';
import { validateAtlasAttachments } from '../supabase/functions/_shared/atlas/attachments.ts';
const id = 'AbC_dEf-123';
const other = '01234567890';
test('recognizes ordinary, short, mobile, embed, live and Shorts video links', () => {
  for (const url of [`https://www.youtube.com/watch?v=${id}&t=42s`, `https://youtu.be/${id}?si=x`, `https://m.youtube.com/watch?v=${id}`, `https://youtube.com/shorts/${id}`, `https://youtube.com/live/${id}`, `https://youtube.com/embed/${id}`]) assert.equal(youtubeVideoId(url), id);
  assert.equal(youtubeWatchUrl(id), `https://www.youtube.com/watch?v=${id}`);
});
test('rejects hostile hosts, credentials, ports, invalid IDs and ambiguous links', () => {
  for (const url of [`https://youtube.com.evil.test/watch?v=${id}`, `https://youtube.com@evil.test/watch?v=${id}`, `https://evil@youtube.com/watch?v=${id}`, `https://youtube.com:8000/watch?v=${id}`, `ftp://youtube.com/watch?v=${id}`, 'https://youtube.com/watch?v=bad', `https://youtube.com/watch?v=${id}&v=${other}`, `https://youtu.be/${id}/extra`, 'https://youtube.com/playlist?list=abc', `https://evil.test/?v=${id}`]) assert.equal(youtubeVideoId(url), null, url);
  assert.throws(() => youtubeWatchUrl('bad'));
});
test('finds pasted links in ordinary prose and deduplicates videos', () => {
  assert.deepEqual(findYouTubeVideoIds(`Teach me (${youtubeWatchUrl(id)}). Also https://youtu.be/${id} and https://youtu.be/${other}!`), [id, other]);
  assert.deepEqual(findYouTubeVideoIds('Teach me Unity'), []);
});
test('preserves transcript and supplied timestamps exactly in existing attachment format', () => {
  const raw = '0:00 Start\r\n0:42 Example\nDo not invent the next step.';
  const attachment = makeYouTubeTranscript(id, raw);
  assert.equal(attachment.name, youtubeTranscriptName(id));
  assert.ok(attachment.text.endsWith(raw));
  assert.ok(attachment.text.includes(youtubeWatchUrl(id)));
  assert.ok(validateAtlasAttachments([attachment]));
});
test('rejects blank, invalid, oversized, duplicate and aggregate-overflow transcripts', () => {
  for (const raw of ['', '   ', 'bad\u0000text', 'x'.repeat(6000)]) assert.throws(() => makeYouTubeTranscript(id, raw));
  const attachment = makeYouTubeTranscript(id, 'x'.repeat(3500));
  assert.equal(validateAtlasAttachments([attachment, attachment]), false);
  assert.equal(validateAtlasAttachments([attachment, makeYouTubeTranscript(other, 'y'.repeat(3500))]), false);
});
test('detects mismatch between selected transcript and current draft video', () => {
  const file = makeYouTubeTranscript(id, '0:00 Example');
  assert.equal(mismatchedYouTubeTranscript([id], [file]), false);
  assert.equal(mismatchedYouTubeTranscript([other], [file]), true);
  assert.equal(mismatchedYouTubeTranscript([], [file]), false);
});
test('server guidance prohibits fabricated video access and timestamps', () => {
  assert.match(ATLAS_YOUTUBE_GUIDANCE, /not fetched, watched or listened/);
  assert.match(ATLAS_YOUTUBE_GUIDANCE, /only timestamps explicitly present/);
  assert.match(ATLAS_YOUTUBE_GUIDANCE, /unverified user-provided evidence/);
});


const clip = {id:'01234567890',start:120,requestId:'12345678-aaaa-4bbb-cccc-123456789012'};
const signal = new AbortController().signal;
const ok = async()=>true;
const call = (send: typeof fetch) => analyzeClip(clip,'test','gemini-test',ok,signal,send);
test('accepts only one bounded video ID, offset and UUID',()=>{
  assert.deepEqual(parseClip(clip),clip);
  for (const bad of [{id:'https://example.org'},{id:'1234567890/'},{start:-1},{start:1.4},{start:43201},{requestId:'a'}]) {
    assert.equal(parseClip({...clip,...bad}),null);
  }
});
test('no request without key, valid model, reservation and active signal',async()=>{
  let calls=0;
  const send=async()=>{calls++;return Response.json({});};
  await analyzeClip(clip,'','gemini-test',ok,signal,send);
  await analyzeClip(clip,'key','other/path',ok,signal,send);
  await analyzeClip(clip,'key','gemini-test',async()=>false,signal,send);
  await analyzeClip(clip,'key','gemini-test',ok,AbortSignal.abort(),send);
  assert.equal(calls,0);
});
test('provider receives canonical URL and one bounded minute, never chat or arbitrary URLs',async()=>{
  const res=await call(async(url,init)=>{
    assert.equal(url,'https://generativelanguage.googleapis.com/v1beta/models/gemini-test:generateContent');
    const data=JSON.parse(String(init?.body));
    assert.deepEqual(data.contents[0].parts[0],{fileData:{fileUri:'https://www.youtube.com/watch?v=01234567890'},videoMetadata:{startOffset:'120s',endOffset:'180s',fps:2}});
    return Response.json({candidates:[{finishReason:'STOP',content:{parts:[{text:'hidden',thought:true},{text:'02:06 Select Player'}]}}]});
  });
  assert.deepEqual(res,{id:clip.id,start:120,notes:'02:06 Select Player'});
});
test('never attach blocked, truncated, inaccessible or oversized output',async()=>{
  for(const item of [{},{finishReason:'MAX_TOKENS',content:{parts:[{text:'partial'}]}},...['UNAVAILABLE','', 'z'.repeat(4501)].map(text=>({finishReason:'STOP',content:{parts:[{text}]}}))]){
    assert.deepEqual(await call(async()=>Response.json({candidates:[item]})),{error:'unavailable'});
  }
  assert.deepEqual(await call(async()=>new Response(null,{status:429})),{error:'unavailable'});
});
test('block stale notes if learner changes or removes link',()=>{
  const file=sampledNotes(clip.id,120,'02:08 Click Run');
  assert.match(file.text,/unverified/);
  assert.match(file.text,/\nSource:/);
  assert.equal(mismatchedYouTubeTranscript([clip.id],[file]),false);
  for(const ids of [[],['00000000000'],[clip.id,'00000000000']])assert.equal(mismatchedYouTubeTranscript(ids,[file]),true);
});
