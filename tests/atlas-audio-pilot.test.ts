import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {
  ATLAS_AUDIO_RATE, ATLAS_AUDIO_MAX_BYTES, ATLAS_AUDIO_MAX_SECONDS,
  atlasAudioDuration, encodeAtlasAudioWav, readAtlasAudioBytes,
  makeAtlasAudioAttachment, transcribeAtlasAudio,
} from '../supabase/functions/_shared/atlas/audio.ts';
import { validateAtlasAttachments } from '../supabase/functions/_shared/atlas/attachments.ts';
import { extractAtlasVideoSpeech } from '../src/lib/atlas/audioExtract.ts';

test('canonical mono 16kHz WAV only; duration comes from real PCM bytes and is hard capped', () => {
  const wav = encodeAtlasAudioWav(new Float32Array(ATLAS_AUDIO_RATE * 2));
  assert.equal(atlasAudioDuration(wav), 2);
  assert.equal(ATLAS_AUDIO_MAX_BYTES, 3_840_044);
  for (const offset of [0,4,20,22,24,28,32,34,36,40]) {
    const altered = wav.slice();
    altered[offset] ^= 1;
    assert.equal(atlasAudioDuration(altered), null, String(offset));
  }
  assert.equal(atlasAudioDuration(wav.subarray(0,-1)), null);
  assert.equal(atlasAudioDuration(new Uint8Array(ATLAS_AUDIO_MAX_BYTES+2)), null);
  assert.throws(() => encodeAtlasAudioWav(new Float32Array(ATLAS_AUDIO_RATE * (ATLAS_AUDIO_MAX_SECONDS+1))));
});

test('bounded byte reader stops actual overflow even with no declared length', async () => {
  assert.deepEqual(await readAtlasAudioBytes(new Response(new Uint8Array([1,2])).body,2), new Uint8Array([1,2]));
  let cancelled = false;
  const stream = new ReadableStream<Uint8Array>({pull(c) {c.enqueue(new Uint8Array(5));},cancel(){cancelled=true;}});
  assert.equal(await readAtlasAudioBytes(stream,4), null);
  assert.ok(cancelled);
});

test('disallowed, missing key and malformed requests cannot dispatch paid transcription', async () => {
  const wav = encodeAtlasAudioWav(new Float32Array(ATLAS_AUDIO_RATE));
  let calls = 0;
  const fake = (async () => { calls++; throw new Error('unexpected'); }) as typeof fetch;
  await assert.rejects(transcribeAtlasAudio(wav, async () => false, 'test', fake), /budget/);
  await assert.rejects(transcribeAtlasAudio(wav, async () => {throw new Error('DB unavailable');}, 'test', fake));
  await assert.rejects(transcribeAtlasAudio(wav, async () => true, '', fake), /configured/);
  await assert.rejects(transcribeAtlasAudio(new Uint8Array(2), async () => true, 'test', fake), /canonical/);
  assert.equal(calls,0);
});

test('reserve rounded actual duration before one fixed transcription request', async () => {
  const wav = encodeAtlasAudioWav(new Float32Array(ATLAS_AUDIO_RATE + 1));
  const events: string[] = [];
  const fake = (async (url, init) => {
    events.push('dispatch');
    assert.equal(url,'https://api.openai.com/v1/audio/transcriptions');
    assert.equal(init?.redirect,'error');
    const form = init?.body as FormData;
    assert.equal(form.get('model'),'gpt-transcribe');
    const file = form.get('file') as File;
    assert.equal(file.type,'audio/wav');
    assert.equal(file.size,wav.length);
    assert.deepEqual(new Uint8Array(await file.arrayBuffer()),wav);
    return new Response(JSON.stringify({text:'Open the Unity inspector.'}));
  }) as typeof fetch;
  const result = await transcribeAtlasAudio(wav, async seconds => {events.push('reserve'); assert.equal(seconds,2); return true;}, 'fake', fake);
  assert.deepEqual(events,['reserve','dispatch']);
  const attachment = makeAtlasAudioAttachment(result.text,result.seconds);
  assert.ok(validateAtlasAttachments([attachment]));
  assert.match(attachment.text,/no word timestamps/);
  assert.match(attachment.text,/Open the Unity inspector/);
  assert.throws(() => makeAtlasAudioAttachment('x'.repeat(6000),120));
});

test('provider errors do not retry or fabricate transcript', async () => {
  const wav = encodeAtlasAudioWav(new Float32Array(ATLAS_AUDIO_RATE));
  let calls = 0;
  const fake = (async () => { calls++; return new Response('error',{status:429}); }) as typeof fetch;
  await assert.rejects(transcribeAtlasAudio(wav, async () => true,'fake',fake), /unavailable/);
  assert.equal(calls,1);
});

test('local decoder downmixes and exports only first two minutes of validated source', async () => {
  const original = Object.getOwnPropertyDescriptor(globalThis,'OfflineAudioContext');
  const left = new Float32Array(ATLAS_AUDIO_RATE * 130).fill(0.5);
  const right = new Float32Array(left.length).fill(-0.25);
  class FakeContext {
    constructor(channels: number, frames: number, rate: number) { assert.deepEqual([channels,frames,rate],[1,1,ATLAS_AUDIO_RATE]); }
    async decodeAudioData() { return {sampleRate:ATLAS_AUDIO_RATE,duration:130,length:left.length,numberOfChannels:2,getChannelData:(n:number)=>n===0?left:right}; }
  }
  Object.defineProperty(globalThis,'OfflineAudioContext',{configurable:true,value:FakeContext});
  try {
    const wav = await extractAtlasVideoSpeech(new File([new Uint8Array([2])],'clip.mp4',{type:'video/mp4'}));
    assert.equal(atlasAudioDuration(wav),120);
    assert.equal(wav.length,ATLAS_AUDIO_MAX_BYTES);
    const v = new DataView(wav.buffer,wav.byteOffset);
    assert.equal(v.getInt16(44,true),Math.round(0.125*32767));
    await assert.rejects(extractAtlasVideoSpeech({size:26*1024*1024} as File),/25 MB/);
  } finally {
    if (original) Object.defineProperty(globalThis,'OfflineAudioContext',original);
    else Reflect.deleteProperty(globalThis,'OfflineAudioContext');
  }
});

test('client and server gates stay off by default; speech is reviewable and cannot outlive the selected video', () => {
  const composer = readFileSync('src/components/atlas/AtlasConversation.tsx','utf8');
  const page = readFileSync('src/pages/AtlasWorkspace.tsx','utf8');
  const edge = readFileSync('supabase/functions/atlas-audio-transcribe/index.ts','utf8');
  const sql = readFileSync('supabase/migrations/20261221234908_atlas_audio_pilot.sql','utf8');
  assert.match(page,/VITE_ATLAS_AUDIO_PILOT_ENABLED === "true"/);
  assert.match(composer,/retainSpeechSource\(file, prepared\)/);
  assert.match(composer,/clearSpeech\(\);/);
  assert.match(composer,/directVideoMismatch \|\| files.length\) return/);
  assert.match(composer,/Speech excerpt · review before sending/);
  assert.ok(edge.indexOf("ATLAS_AUDIO_PILOT_ENABLED") < edge.indexOf("transcribeAtlasAudio(bytes"));
  assert.match(edge,/mayUseAtlasVisionAccount\(age.data\)/);
  assert.match(edge,/reserve_atlas_audio_pilot/);
  assert.match(sql,/enabled boolean not null default false/);
  assert.match(sql,/global_daily_budget_micro_kes bigint not null default 0/);
  assert.match(sql,/for update;/);
  assert.match(sql,/emergency_shutdown = false/);
  assert.match(sql,/security invoker/);
  assert.match(sql,/revoke all on function public.reserve_atlas_audio_pilot.*from public, anon, authenticated/);
  assert.match(sql,/lifetime_budget_micro_kes/);
});

test('on-device recognition labels transcript segments in original time and refuses empty text', async () => {
  const {speechNotes} = await import('../src/lib/atlas/localSpeech.ts');
  const note = speechNotes([{text:' Click Play ', timestamp:[1.5,2]}],60,10);
  assert.match(note.text,/61\.5s\] Click Play/);
  assert.ok(validateAtlasAttachments([note]));
  assert.throws(()=>speechNotes([],0,10));
  assert.throws(()=>speechNotes([{text:' ',timestamp:[0,1]}],0,10));
});

test('on-device worker is opt-in, separated from cloud transcription and terminated on completion',()=>{
  const source=readFileSync('src/lib/atlas/localSpeech.ts','utf8');
  assert.doesNotMatch(source,/fetch\(|transcribeSelectedAtlasVideo/);
  assert.match(source,/worker\.terminate\(\)/);
  const composer=readFileSync('src/components/atlas/AtlasConversation.tsx','utf8');
  assert.match(composer,/onClick=\{\(\)=>void loadSpeech\(\)\}>Transcribe on device/);
  assert.match(composer,/setVisual\(next\); setClip\(range\); setSpeech\(undefined\)/);
});
