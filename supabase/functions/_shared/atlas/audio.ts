/** Canonical bounded PCM WAV contract, shared by browser and transcription gateway. */
export const ATLAS_AUDIO_RATE = 16_000;
export const ATLAS_AUDIO_MAX_SECONDS = 120;
export const ATLAS_AUDIO_MAX_BYTES = 44 + ATLAS_AUDIO_RATE * 2 * ATLAS_AUDIO_MAX_SECONDS;
export const ATLAS_AUDIO_MODEL = 'gpt-transcribe';
export const ATLAS_AUDIO_ATTACHMENT_NAME = 'video-speech-excerpt.txt';
export const ATLAS_AUDIO_SOURCE_MAX_BYTES = 25 * 1024 * 1024;
const encoder = new TextEncoder();

export function encodeAtlasAudioWav(samples: Float32Array): Uint8Array {
  if (samples.length < ATLAS_AUDIO_RATE || samples.length > ATLAS_AUDIO_RATE * ATLAS_AUDIO_MAX_SECONDS) throw new Error('Choose at least one second of speech, up to two minutes.');
  const bytes = new Uint8Array(44 + samples.length * 2);
  const v = new DataView(bytes.buffer);
  bytes.set(encoder.encode('RIFF'), 0); v.setUint32(4, bytes.length - 8, true);
  bytes.set(encoder.encode('WAVEfmt '), 8); v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, ATLAS_AUDIO_RATE, true); v.setUint32(28, ATLAS_AUDIO_RATE * 2, true);
  v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  bytes.set(encoder.encode('data'), 36); v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const x = Number.isFinite(samples[i]) ? Math.max(-1, Math.min(1, samples[i])) : 0;
    v.setInt16(44 + i * 2, Math.round(x * (x < 0 ? 32768 : 32767)), true);
  }
  return bytes;
}

/** Accept exactly our canonical format. No extra chunks, compressed formats or client duration claims. */
export function atlasAudioDuration(bytes: Uint8Array): number | null {
  if (bytes.length < 44 + ATLAS_AUDIO_RATE * 2 || bytes.length > ATLAS_AUDIO_MAX_BYTES || (bytes.length - 44) % 2) return null;
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (offset: number, value: string) => Array.from(encoder.encode(value)).every((b, i) => bytes[offset+i] === b);
  if (!tag(0,'RIFF') || !tag(8,'WAVEfmt ') || !tag(36,'data') ||
      v.getUint32(4,true) !== bytes.length-8 || v.getUint32(16,true) !== 16 ||
      v.getUint16(20,true) !== 1 || v.getUint16(22,true) !== 1 ||
      v.getUint32(24,true) !== ATLAS_AUDIO_RATE || v.getUint32(28,true) !== ATLAS_AUDIO_RATE*2 ||
      v.getUint16(32,true) !== 2 || v.getUint16(34,true) !== 16 ||
      v.getUint32(40,true) !== bytes.length-44) return null;
  return (bytes.length-44)/(ATLAS_AUDIO_RATE*2);
}

export async function readAtlasAudioBytes(body: ReadableStream<Uint8Array> | null, limit: number): Promise<Uint8Array | null> {
  if (!body) return null;
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > limit) { await reader.cancel().catch(() => {}); return null; }
      chunks.push(value);
    }
    const bytes = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
    return bytes;
  } catch { return null; }
  finally { reader.releaseLock(); }
}

export function makeAtlasAudioAttachment(text: string, seconds: number) {
  // A single segment has only start/end bounds, not word or speaker timestamps.
  if (!Number.isFinite(seconds) || seconds < 1 || seconds > ATLAS_AUDIO_MAX_SECONDS) throw new Error('Invalid speech excerpt duration.');
  const clean = text.trim();
  if (!clean || clean.length > 5500 || /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\ufffd]/.test(clean)) throw new Error('No usable speech transcript. Try a shorter clip with clear speech.');
  return {
    name: ATLAS_AUDIO_ATTACHMENT_NAME,
    text: `Automatically transcribed speech excerpt, clip-relative 0–${seconds.toFixed(1)} seconds. Unverified speech recognition; no word timestamps, speaker identities, music or sound-event analysis. It may contain omissions and errors. Do not infer exact timing from this text.\n\n${clean}`,
  };
}

export type AtlasAudioResult = { text: string; seconds: number };
/** The sole provider call; reservation is durable and made before dispatch, never refunded by this code. */
export async function transcribeAtlasAudio(
  bytes: Uint8Array,
  reserve: (seconds: number) => Promise<boolean>,
  key: string,
  fetcher: typeof fetch = fetch,
): Promise<AtlasAudioResult> {
  const seconds = atlasAudioDuration(bytes);
  if (seconds === null) throw new Error('Invalid canonical WAV.');
  if (!key.trim()) throw new Error('Audio pilot is not configured.');
  if (!(await reserve(Math.ceil(seconds)))) throw new Error('Audio pilot budget or access unavailable.');
  const data = new FormData();
  data.set('model', ATLAS_AUDIO_MODEL);
  data.set('file', new Blob([new Uint8Array(bytes)], { type: 'audio/wav' }), 'speech.wav');
  // No user-provided provider parameters or destinations. No retries.
  const response = await fetcher('https://api.openai.com/v1/audio/transcriptions', {
    method: 'POST', headers: { Authorization: `Bearer ${key}` },
    body: data, redirect: 'error', signal: AbortSignal.timeout(45000),
  });
  if (!response.ok) { await response.body?.cancel().catch(() => {}); throw new Error('Speech transcription is temporarily unavailable.'); }
  const payload = await readAtlasAudioBytes(response.body, 32000);
  if (!payload) throw new Error('Invalid speech transcription response.');
  const result: unknown = JSON.parse(new TextDecoder('utf-8', {fatal:true}).decode(payload));
  const text = (result as {text?: unknown} | null)?.text;
  if (typeof text !== 'string') throw new Error('Invalid speech transcription response.');
  makeAtlasAudioAttachment(text, seconds);
  return {text: text.trim(), seconds};
}
