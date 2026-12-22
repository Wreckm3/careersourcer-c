import {
  ATLAS_AUDIO_RATE, ATLAS_AUDIO_MAX_SECONDS, ATLAS_AUDIO_SOURCE_MAX_BYTES,
  encodeAtlasAudioWav, atlasAudioDuration,
} from '../../../supabase/functions/_shared/atlas/audio';

/** Decode selected, already validated video locally. Never request microphone access or upload originals. */
export async function extractAtlasVideoSpeech(file: File): Promise<Uint8Array> {
  if (file.size < 1 || file.size > ATLAS_AUDIO_SOURCE_MAX_BYTES) throw new Error('Speech extraction supports videos up to 25 MB.');
  if (typeof OfflineAudioContext !== 'function') throw new Error('This browser cannot extract video speech. Try a supported MP4 or WebM on another device.');
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const context = new OfflineAudioContext(1, 1, ATLAS_AUDIO_RATE);
    const decode = context.decodeAudioData(await file.arrayBuffer());
    const decoded = await Promise.race([
      decode,
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('Speech extraction timed out.')), 20000); }),
    ]);
    if (decoded.sampleRate !== ATLAS_AUDIO_RATE || !Number.isFinite(decoded.duration) || decoded.duration > 301 ||
      decoded.numberOfChannels < 1 || decoded.numberOfChannels > 8) throw new Error('Unsupported speech track.');
    const count = Math.min(decoded.length, ATLAS_AUDIO_RATE * ATLAS_AUDIO_MAX_SECONDS);
    if (count < ATLAS_AUDIO_RATE) throw new Error('No usable speech track.');
    const mix = new Float32Array(count);
    for (let c = 0; c < decoded.numberOfChannels; c++) {
      const channel = decoded.getChannelData(c);
      for (let i = 0; i < count; i++) mix[i] += channel[i] / decoded.numberOfChannels;
    }
    const bytes = encodeAtlasAudioWav(mix);
    if (atlasAudioDuration(bytes) === null) throw new Error('Invalid extracted audio.');
    return bytes;
  } catch {
    throw new Error('Could not decode this audio track locally. Try a shorter MP4/AAC or WebM/Opus clip with clear speech.');
  } finally { if (timer !== undefined) clearTimeout(timer); }
}
