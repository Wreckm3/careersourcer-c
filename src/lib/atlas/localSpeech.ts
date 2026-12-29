import { ATLAS_AUDIO_RATE, makeAtlasAudioAttachment } from '../../../supabase/functions/_shared/atlas/audio.ts';
import { decodeSpeech } from './audioExtract.ts';

type Chunk = {text: string; timestamp: [number | null, number | null]};
export function speechNotes(chunks: Chunk[], offset: number, duration: number) {
  if (!Array.isArray(chunks) || !chunks.length || !Number.isFinite(offset) || offset < 0 || offset + duration > 301) {
    throw new Error('No speech detected. Try another section.');
  }
  const text = chunks.map(chunk => {
    const start = chunk.timestamp?.[0];
    const label = typeof start === 'number' && Number.isFinite(start) && start >= 0 && start < duration
      ? '[' + (offset + start).toFixed(1) + 's] ' : '';
    return chunk.text?.trim() ? label + chunk.text.trim() : '';
  }).filter(Boolean).join('\n');
  const attachment = makeAtlasAudioAttachment(text, duration);
  attachment.text = 'On-device English speech recognition. Approximate source interval ' + offset + '–' +
    (offset + duration).toFixed(1) + ' seconds. Segment times are estimates. Treat as unverified reference text.\n\n' + text;
  return attachment;
}

export async function localSpeech(file: File, start: number, seconds: number, signal: AbortSignal, status: (s:string)=>void) {
  const samples = await decodeSpeech(file,start,seconds);
  signal.throwIfAborted();
  let peak = 0;
  for (const sample of samples) peak = Math.max(peak,Math.abs(sample));
  if (!Number.isFinite(peak) || peak < 0.001) throw new Error('This section is silent. Send just the frames or select another section.');
  const duration = samples.length / ATLAS_AUDIO_RATE;
  status('Loading the English speech model…');
  const worker = new Worker('/atlas-media/speech/atlas-speech.worker.mjs', {type:'module'});
  const fail = () => new Error('Local transcription unavailable. Check your connection or memory, try a shorter clip, or send frames alone.');
  let timer: ReturnType<typeof setTimeout> | undefined;
  let cancel: () => void = () => {};
  try {
    const chunks = await new Promise<Chunk[]>((resolve,reject) => {
      cancel = () => reject(new DOMException('Cancelled','AbortError'));
      signal.addEventListener('abort',cancel,{once:true});
      timer = setTimeout(()=>reject(fail()),240000);
      worker.onmessage = ({data}) => {
        if (data?.status) status(data.status);
        else if (Array.isArray(data?.chunks)) resolve(data.chunks);
        else reject(fail());
      };
      worker.onerror = () => reject(fail());
      worker.postMessage(samples,[samples.buffer]);
    });
    return speechNotes(chunks,start,duration);
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort',cancel);
    worker.terminate();
  }
}
