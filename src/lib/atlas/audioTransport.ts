import { supabase } from '@/integrations/supabase/client';
import { extractAtlasVideoSpeech } from './audioExtract';
import { makeAtlasAudioAttachment, atlasAudioDuration, type AtlasAudioResult } from '../../../supabase/functions/_shared/atlas/audio';

export async function transcribeSelectedAtlasVideo(file: File, expectedUserId: string, signal: AbortSignal) {
  const assertAccount = async () => {
    const {data} = await supabase.auth.getSession();
    if (signal.aborted || !expectedUserId || data.session?.user.id !== expectedUserId) throw new Error('Account or selection changed. Reattach the video.');
    return data.session.access_token;
  };
  await assertAccount();
  const wav = await extractAtlasVideoSpeech(file);
  const token = await assertAccount();
  const result = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/atlas-audio-transcribe`, {
    method: 'POST', redirect: 'error', signal,
    headers: {
      'Content-Type': 'audio/wav', Authorization: `Bearer ${token}`,
      apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
      'X-Atlas-Request-Id': crypto.randomUUID(),
    },
    body: new Uint8Array(wav),
  });
  await assertAccount();
  if (!result.ok) {
    const payload = await result.json().catch(() => ({}));
    throw new Error(typeof payload.error === 'string' ? payload.error : 'Speech transcription is unavailable.');
  }
  const payload = await result.json() as AtlasAudioResult;
  const duration = atlasAudioDuration(wav);
  if (typeof payload.text !== 'string' || duration === null || payload.seconds !== duration) throw new Error('Invalid speech transcript response.');
  return makeAtlasAudioAttachment(payload.text, payload.seconds);
}
