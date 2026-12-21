import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { directVideoLink, findDirectVideoLinks, fetchAtlasDirectVideo, ATLAS_DIRECT_VIDEO_MAX_BYTES } from '../src/lib/atlas/directVideoLink.ts';

const mp4 = 'https://media.creator.co.ke/tutorial.mp4';
const webm = 'https://cdn.creator.co.ke/tutorial.WEBM';
const fake = (response: Response) => (async () => response) as typeof fetch;
const response = (type: string, body: BodyInit = new Uint8Array([0, 0, 0, 20, 102, 116, 121, 112]), extra: Record<string,string> = {}) =>
  new Response(body, {headers: {'content-type': type, ...extra}});

test('accepts public direct MP4/WebM only and deduplicates pasted links', () => {
  assert.equal(directVideoLink(mp4), mp4);
  assert.equal(directVideoLink(webm), webm);
  assert.deepEqual(findDirectVideoLinks(`Review (${mp4}), then ${mp4}.`), [mp4]);
  assert.deepEqual(findDirectVideoLinks(`${mp4} ${webm}`), [mp4, webm]);
  assert.equal(directVideoLink(mp4 + '?token=secret'), null);
  assert.deepEqual(findDirectVideoLinks(mp4 + '?token=secret'), []);
  for (const url of [
    'http://media.creator.co.ke/video.mp4',
    'https://www.youtube.com/video.mp4', 'https://youtu.be/video.mp4',
    'https://r1.googlevideo.com/video.mp4', 'https://player.vimeo.com/video.mp4',
    'https://localhost/video.mp4', 'https://127.0.0.1/video.mp4',
    'https://2130706433/video.mp4', 'https://[::1]/video.mp4',
    'https://media.internal/video.mp4', 'https://foo.local/video.mp4',
    'https://media.creator.co.ke:8080/video.mp4', 'https://x:y@media.creator.co.ke/video.mp4',
    'https://media.creator.co.ke/watch', 'https://media.creator.co.ke/live.m3u8',
    'https://media.creator.co.ke/video.mp4#fragment',
    'https://media.creator.co.ke\\video.mp4',
  ]) assert.equal(directVideoLink(url), null, url);
});

test('only imports on explicit call, no cookies, referer, redirect or server proxy', async () => {
  let calls = 0;
  const fetcher = (async (url: RequestInfo | URL, init?: RequestInit) => {
    calls++;
    assert.equal(url, mp4);
    assert.equal(init?.credentials, 'omit');
    assert.equal(init?.redirect, 'error');
    assert.equal(init?.referrerPolicy, 'no-referrer');
    assert.equal(init?.mode, 'cors');
    assert.equal(init?.cache, 'no-store');
    assert.ok(init?.signal);
    return response('video/mp4');
  }) as typeof fetch;
  findDirectVideoLinks(mp4);
  assert.equal(calls, 0);
  const file = await fetchAtlasDirectVideo(mp4, undefined, fetcher);
  assert.equal(calls, 1);
  assert.equal(file.type, 'video/mp4');
  assert.equal(file.name, 'linked-video.mp4');
  assert.equal(file.size, 8);
  assert.equal((await fetchAtlasDirectVideo(webm, undefined, fake(response('video/webm')))).type, 'video/webm');
  await assert.rejects(fetchAtlasDirectVideo('https://www.youtube.com/clip.mp4', undefined, fetcher), /public HTTPS/);
  assert.equal(calls, 1);
});

test('rejects webpages, redirects, MIME confusion and oversized declarations', async () => {
  await assert.rejects(fetchAtlasDirectVideo(mp4, undefined, fake(response('text/html'))), /not a webpage/);
  await assert.rejects(fetchAtlasDirectVideo(mp4, undefined, fake(response('video/webm'))), /MP4 or WebM/);
  await assert.rejects(fetchAtlasDirectVideo(mp4, undefined, fake(response('video/mp4', 'a', {'content-length': String(ATLAS_DIRECT_VIDEO_MAX_BYTES + 1)}))), /25 MB/);
  const redirected = response('video/mp4');
  Object.defineProperty(redirected, 'redirected', { value: true });
  await assert.rejects(fetchAtlasDirectVideo(mp4, undefined, fake(redirected)), /requested file/);
  await assert.rejects(fetchAtlasDirectVideo(mp4, undefined, fake(new Response('', {status: 404}))), /requested file/);
});

test('caps actual stream bytes even when host omits or lies about content length', async () => {
  let cancelled = false;
  let pulls = 0;
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      pulls++;
      controller.enqueue(new Uint8Array(13 * 1024 * 1024));
    },
    cancel() { cancelled = true; },
  });
  await assert.rejects(fetchAtlasDirectVideo(mp4, undefined, fake(response('video/mp4', stream, {'content-length': '1'}))), /25 MB/);
  assert.ok(cancelled);
  assert.ok(pulls <= 3);
});

test('blocked CORS and cancellation fail safely without silently falling back', async () => {
  await assert.rejects(fetchAtlasDirectVideo(mp4, undefined, (async () => { throw new TypeError('network'); }) as typeof fetch), /does not allow direct browser imports/);
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(fetchAtlasDirectVideo(mp4, controller.signal, (async () => { throw new Error('unexpected'); }) as typeof fetch), /cancelled/);
});

test('composer uses existing vision access; changed links cannot silently reuse stale pixels', () => {
  const composer = readFileSync(new URL('../src/components/atlas/AtlasConversation.tsx', import.meta.url), 'utf8');
  assert.match(composer, /visionEnabled \? findDirectVideoLinks\(draft\)/);
  assert.match(composer, /onClick=\{\(\) => void importDirectVideo\(directVideoLinks\[0\]\)\}/);
  assert.match(composer, /const file = await fetchAtlasDirectVideo\(url, controller.signal\)/);
  assert.match(composer, /const prepared = await readAtlasVisual\(file\)/);
  assert.match(composer, /directVideoMismatch\) return/);
  assert.match(composer, /directVideoMismatch \|\|/);
  assert.match(composer, /linkImport.current\?\.abort\(\)/);
  const youtube = readFileSync(new URL('../src/components/atlas/AtlasYouTubeReference.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(youtube, /<details open/);
  assert.match(youtube, /Direct YouTube visual and audio analysis is not available yet/);
});
