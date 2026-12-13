import test from 'node:test';
import assert from 'node:assert/strict';
import { youtubeVideoId, findYouTubeVideoIds, youtubeWatchUrl, youtubeTranscriptName, makeYouTubeTranscript, mismatchedYouTubeTranscript, ATLAS_YOUTUBE_GUIDANCE } from '../supabase/functions/_shared/atlas/youtube.ts';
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
