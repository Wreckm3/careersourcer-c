import { ATLAS_VISION_MAX_DATA_URL, ATLAS_VISION_MAX_DIMENSION, ATLAS_VISION_MAX_SECONDS, validateAtlasVisual, type AtlasVisualReference } from '../../../supabase/functions/_shared/atlas/vision';
export const ATLAS_VISUAL_ACCEPT = '.png,.jpg,.jpeg,.webp,.mp4,.webm';
function canvas2d(w: number,h: number) {
  const canvas = document.createElement('canvas'); canvas.width=w; canvas.height=h;
  const ctx=canvas.getContext('2d'); if(!ctx) throw new Error('Local image processing is unavailable.');
  ctx.fillStyle='#fff'; ctx.fillRect(0,0,w,h); return {canvas,ctx};
}
function jpeg(canvas: HTMLCanvasElement) {
  for (const quality of [0.85,0.72,0.58,0.43,0.32]) {
    const dataUrl = canvas.toDataURL('image/jpeg',quality);
    if (dataUrl.length <= ATLAS_VISION_MAX_DATA_URL) return dataUrl;
  }
  throw new Error('Image is too detailed for the pilot budget. Crop the relevant area or use a smaller clip.');
}
function checked(ref: AtlasVisualReference) {
  if(!validateAtlasVisual(ref)) throw new Error('Could not prepare a bounded JPEG preview.'); return ref;
}
async function image(file: File): Promise<AtlasVisualReference> {
  if (file.size < 1 || file.size > 5*1024*1024) throw new Error('Choose an image up to 5 MB.');
  const bmp=await createImageBitmap(file);
  try {
    if (!bmp.width || !bmp.height || bmp.width*bmp.height>16_000_000) throw new Error('Resize the image below 16 megapixels.');
    const scale=Math.min(1,ATLAS_VISION_MAX_DIMENSION/Math.max(bmp.width,bmp.height));
    const {canvas,ctx}=canvas2d(Math.max(1,Math.round(bmp.width*scale)),Math.max(1,Math.round(bmp.height*scale)));
    try {ctx.drawImage(bmp,0,0,canvas.width,canvas.height);return checked({kind:'image',dataUrl:jpeg(canvas),timestampsMs:[]});}
    finally {canvas.width=0;canvas.height=0;}
  } finally {bmp.close();}
}
function waitForVideo(video: HTMLVideoElement,event: 'loadeddata'|'seeked',start:()=>void):Promise<void> {
  return new Promise((resolve,reject)=>{
    const clear=()=>{clearTimeout(timer);video.removeEventListener(event,success);video.removeEventListener('error',fail);};
    const success=()=>{clear();resolve();};
    const fail=()=>{clear();reject(new Error('This video cannot be decoded by your browser. Try an MP4 (H.264) or WebM clip.'));};
    const timer=setTimeout(fail,8000);
    video.addEventListener(event,success,{once:true});video.addEventListener('error',fail,{once:true});
    try{start();}catch{fail();}
  });
}
async function videoSheet(file:File):Promise<AtlasVisualReference> {
  if(file.size<1||file.size>50*1024*1024) throw new Error('Choose a video up to 50 MB.');
  const video=document.createElement('video'); video.muted=true;video.playsInline=true;video.preload='auto';
  const url=URL.createObjectURL(file);
  const {canvas,ctx}=canvas2d(1280,776);
  try {
    await waitForVideo(video,'loadeddata',()=>{video.src=url;video.load();});
    if (!Number.isFinite(video.duration)||video.duration<1||video.duration>ATLAS_VISION_MAX_SECONDS||!video.videoWidth||!video.videoHeight||video.videoWidth*video.videoHeight>9_000_000) throw new Error('Choose a 1–60 second clip below 9 megapixels per frame.');
    const timestampsMs:number[]=[];
    for(const [i,fraction] of [0.10,0.35,0.60,0.85].entries()) {
      const time=video.duration*fraction;
      await waitForVideo(video,'seeked',()=>{video.currentTime=time;});
      if (video.readyState<2) throw new Error('The sampled frame was unavailable.');
      const ms=Math.round(video.currentTime*1000);timestampsMs.push(ms);
      const x=(i%2)*640,y=Math.floor(i/2)*388;
      const scale=Math.min(640/video.videoWidth,360/video.videoHeight);
      const w=video.videoWidth*scale,h=video.videoHeight*scale;
      ctx.fillStyle='#101014';ctx.fillRect(x,y,640,388);
      ctx.drawImage(video,x+(640-w)/2,y+(360-h)/2,w,h);
      ctx.fillStyle='#fff';ctx.font='16px sans-serif';ctx.fillText(`Frame ${i+1} | approx. ${(ms/1000).toFixed(2)} s`,x+10,y+380);
    }
    return checked({kind:'video',dataUrl:jpeg(canvas),timestampsMs});
  } finally {video.pause();video.removeAttribute('src');video.load();URL.revokeObjectURL(url);canvas.width=0;canvas.height=0;}
}
/** No network access, no provider calls and no original video upload. */
export async function readAtlasVisual(file: File):Promise<AtlasVisualReference> {
  if (/\.(mp4|webm)$/i.test(file.name)) return videoSheet(file);
  if (/\.(png|jpe?g|webp)$/i.test(file.name)) return image(file);
  throw new Error('Choose a PNG, JPEG, WebP, MP4 or WebM file.');
}
