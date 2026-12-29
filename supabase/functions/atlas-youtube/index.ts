import { createClient } from 'npm:@supabase/supabase-js@2.106.1';
import { mayUseAtlasVisionAccount } from '../_shared/atlas/ageEligibility.ts';
import { analyzeClip, parseClip } from './video.ts';

const headers = {
  'Access-Control-Allow-Origin':'*',
  'Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods':'POST, OPTIONS',
  'Cache-Control':'no-store',
};
const reply = (body: unknown, status = 200) => Response.json(body,{headers,status});
Deno.serve(async req => {
  if (req.method==='OPTIONS') return new Response(null,{headers});
  if (req.method!=='POST') return reply({},405);
  const Authorization = req.headers.get('Authorization') ?? '';
  if (!/^Bearer \S+$/i.test(Authorization)) return reply({},401);
  const key = Deno.env.get('ATLAS_YOUTUBE_GEMINI_KEY');
  const model = Deno.env.get('ATLAS_YOUTUBE_MODEL');
  if (!key || !model || Deno.env.get('ATLAS_YOUTUBE_FREE_PILOT')!=='true' ||
      Deno.env.get('ATLAS_VISION_PILOT_ENABLED')!=='true') return reply({error:'disabled'},503);
  try {
    const url = Deno.env.get('SUPABASE_URL')!;
    const db = createClient(url,Deno.env.get('SUPABASE_ANON_KEY')!,{global:{headers:{Authorization}},auth:{persistSession:false}});
    const {data:{user},error}=await db.auth.getUser();
    if (error || !user || user.is_anonymous) return reply({},401);
    const [age,access] = await Promise.all([db.rpc('get_age_eligibility'),db.rpc('atlas_can_generate')]);
    if (age.error || access.error || access.data !== true || !mayUseAtlasVisionAccount(age.data)) return reply({},403);
    if (!req.body || !req.headers.get('content-type')?.startsWith('application/json')) return reply({},400);
    const reader=req.body.getReader();
    const bytes=new Uint8Array(1024);
    let size=0;
    while (true) {
      const {done,value}=await reader.read();
      if (done) break;
      if (size+value.length>bytes.length) { await reader.cancel(); return reply({},413); }
      bytes.set(value,size);
      size+=value.length;
    }
    const clip=parseClip(JSON.parse(new TextDecoder().decode(bytes.slice(0,size))));
    if (!clip) return reply({},400);
    const service=createClient(url,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false}});
    const result=await analyzeClip(clip,key,model,async()=>{
      const saved=await service.rpc('reserve_atlas_youtube_clip',{p_learner:user.id,p_request:clip.requestId});
      return !saved.error && saved.data===true;
    },AbortSignal.any([req.signal,AbortSignal.timeout(45000)]));
    if ('error' in result) return reply(result,result.error==='limit'?429:result.error==='disabled'?503:502);
    return reply(result);
  } catch (err) { return reply({},err instanceof SyntaxError?400:502); }
});
