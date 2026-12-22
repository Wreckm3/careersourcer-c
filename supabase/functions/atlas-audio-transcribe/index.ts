import { createClient } from 'npm:@supabase/supabase-js@2';
import { mayUseAtlasVisionAccount } from '../_shared/atlas/ageEligibility.ts';
import { ATLAS_AUDIO_MAX_BYTES, readAtlasAudioBytes, atlasAudioDuration, transcribeAtlasAudio } from '../_shared/atlas/audio.ts';

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info, x-atlas-request-id',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {status, headers});
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, {status:204, headers});
  if (req.method !== 'POST') return json({error:'Method not allowed.'},405);
  // Both release switches and an independently keyed pilot are mandatory. Never use the ordinary Atlas key.
  if (Deno.env.get('ATLAS_AUDIO_PILOT_ENABLED') !== 'true' || Deno.env.get('ATLAS_VISION_PILOT_ENABLED') !== 'true')
    return json({error:'Audio intelligence is not enabled.'},503);
  const key = Deno.env.get('ATLAS_AUDIO_OPENAI_API_KEY');
  const url = Deno.env.get('SUPABASE_URL');
  const anon = Deno.env.get('SUPABASE_ANON_KEY');
  const secret = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!key || !url || !anon || !secret) return json({error:'Audio pilot is not configured.'},503);
  const authorization = req.headers.get('Authorization') ?? '';
  if (!/^Bearer \S+$/i.test(authorization)) return json({error:'Sign in again.'},401);
  const requestId = req.headers.get('X-Atlas-Request-Id') ?? '';
  if (!uuid.test(requestId) || req.headers.get('Content-Type') !== 'audio/wav') return json({error:'Invalid audio request.'},400);
  const declared = Number(req.headers.get('Content-Length') ?? '0');
  if (declared > ATLAS_AUDIO_MAX_BYTES) return json({error:'Audio exceeds two minutes.'},413);
  try {
    const db = createClient(url, anon, {global:{headers:{Authorization: authorization}}, auth:{persistSession:false}});
    const {data:auth,error:authError} = await db.auth.getUser();
    if (authError || !auth.user) return json({error:'Sign in again.'},401);
    const [age, access] = await Promise.all([db.rpc('get_age_eligibility'), db.rpc('atlas_can_generate')]);
    if (age.error || access.error || access.data !== true || !mayUseAtlasVisionAccount(age.data))
      return json({error:'Audio analysis is limited to eligible adult learners.'},403);
    const bytes = await readAtlasAudioBytes(req.body, ATLAS_AUDIO_MAX_BYTES);
    if (!bytes || atlasAudioDuration(bytes) === null) return json({error:'Invalid or oversized audio excerpt.'},400);
    const service = createClient(url, secret, {auth:{persistSession:false}});
    let reservationAllowed = false;
    const result = await transcribeAtlasAudio(bytes, async seconds => {
      const saved = await service.rpc('reserve_atlas_audio_pilot', {
        p_user_id: auth.user!.id, p_request_id: requestId, p_seconds: seconds,
      });
      reservationAllowed = !saved.error && saved.data === true;
      return reservationAllowed;
    }, key).catch(() => null);
    if (!result) return reservationAllowed
      ? json({error:'Speech transcription was unavailable; the pilot reservation remains consumed. Review the clip before retrying.'},502)
      : json({error:'Audio pilot is disabled or its budget is exhausted.'},429);
    return json(result);
  } catch {
    return json({error:'Audio intelligence is temporarily unavailable.'},503);
  }
});
