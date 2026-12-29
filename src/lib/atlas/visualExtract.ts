import { ATLAS_VISION_MAX_DATA_URL, ATLAS_VISION_MAX_DIMENSION, ATLAS_VISION_MAX_SECONDS, ATLAS_VISION_VIDEO_SAMPLE_COUNTS, validateAtlasVisual, type AtlasVisualReference } from '../../../supabase/functions/_shared/atlas/vision';

export const ATLAS_VISUAL_ACCEPT = 'image/*,video/*,.png,.jpg,.jpeg,.webp,.heic,.heif,.avif,.gif,.mp4,.webm,.mov,.m4v,.3gp';
export const ATLAS_VISUAL_IMAGE_MAX_BYTES = 25 * 1024 * 1024;
export const ATLAS_VISUAL_VIDEO_MAX_BYTES = 250 * 1024 * 1024;
const MAX_IMAGE_PIXELS = 50_000_000;
const MAX_VIDEO_PIXELS = 16_000_000;

// Mobile providers sometimes omit the MIME type or return an unfamiliar/extensionless name.
export function atlasVisualKind(file: Pick<File, 'name' | 'type'>): 'image' | 'video' | undefined {
  const type = file.type.toLowerCase().split(';')[0].trim();
  if (/\.(png|jpe?g|webp|heic|heif|avif|gif)$/i.test(file.name) ||
      /^image\/(png|jpe?g|webp|heic|heif|avif|gif)$/.test(type)) return 'image';
  if (/\.(mp4|webm|mov|m4v|3gp)$/i.test(file.name) ||
      /^video\/(mp4|webm|quicktime|x-m4v|3gpp)$/.test(type)) return 'video';
  return undefined;
}

function canvas2d(w: number, h: number) {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Local image processing is unavailable.');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
  return { canvas, ctx };
}

function jpeg(canvas: HTMLCanvasElement) {
  let current = canvas;
  try {
    for (let attempt = 0; attempt < 3; attempt++) {
      for (const quality of [0.85, 0.72, 0.58, 0.43, 0.32]) {
        const dataUrl = current.toDataURL('image/jpeg', quality);
        if (dataUrl.startsWith('data:image/jpeg;base64,') && dataUrl.length <= ATLAS_VISION_MAX_DATA_URL) return dataUrl;
      }
      if (attempt === 2) break;
      const { canvas: smaller, ctx } = canvas2d(Math.max(1, Math.round(current.width * 0.8)), Math.max(1, Math.round(current.height * 0.8)));
      ctx.drawImage(current, 0, 0, smaller.width, smaller.height);
      if (current !== canvas) { current.width = 0; current.height = 0; }
      current = smaller;
    }
    throw new Error('The image could not be compressed. Crop to the relevant area and try again.');
  } finally {
    if (current !== canvas) { current.width = 0; current.height = 0; }
  }
}

function checked(ref: AtlasVisualReference) {
  if (!validateAtlasVisual(ref)) throw new Error('Could not prepare a bounded JPEG preview.');
  return ref;
}

type DecodedImage = { source: CanvasImageSource; width: number; height: number; release: () => void };
async function decodeImage(file: File): Promise<DecodedImage> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      return { source: bitmap, width: bitmap.width, height: bitmap.height, release: () => bitmap.close() };
    } catch {
      // Some mobile browsers decode a photo in an image element but not via createImageBitmap.
    }
  }
  const url = URL.createObjectURL(file);
  const element = new Image();
  try {
    await new Promise<void>((resolve, reject) => {
      const finish = (error?: Error) => {
        clearTimeout(timer);
        element.onload = null; element.onerror = null;
        if (error) reject(error); else resolve();
      };
      const timer = setTimeout(() => finish(new Error('Photo loading timed out. Try again with a smaller image.')), 20000);
      element.onload = () => finish();
      element.onerror = () => finish(new Error('Your browser cannot decode this photo. Save or share it as JPEG or PNG and try again.'));
      element.src = url;
    });
    return { source: element, width: element.naturalWidth, height: element.naturalHeight, release: () => { element.removeAttribute('src'); URL.revokeObjectURL(url); } };
  } catch (error) {
    element.removeAttribute('src'); URL.revokeObjectURL(url);
    throw error;
  }
}

async function image(file: File): Promise<AtlasVisualReference> {
  if (file.size < 1 || file.size > ATLAS_VISUAL_IMAGE_MAX_BYTES) throw new Error('Choose a non-empty image up to 25 MB.');
  const decoded = await decodeImage(file);
  try {
    if (!decoded.width || !decoded.height || decoded.width * decoded.height > MAX_IMAGE_PIXELS) throw new Error('Choose an image below 50 megapixels.');
    const scale = Math.min(1, ATLAS_VISION_MAX_DIMENSION / Math.max(decoded.width, decoded.height));
    const { canvas, ctx } = canvas2d(Math.max(1, Math.round(decoded.width * scale)), Math.max(1, Math.round(decoded.height * scale)));
    try {
      ctx.drawImage(decoded.source, 0, 0, canvas.width, canvas.height);
      return checked({ kind: 'image', dataUrl: jpeg(canvas), timestampsMs: [] });
    } finally { canvas.width = 0; canvas.height = 0; }
  } finally { decoded.release(); }
}

function waitForVideo(video: HTMLVideoElement, events: string[], ready: () => boolean, start: () => void, timeoutMs = 20000): Promise<void> {
  return new Promise((resolve, reject) => {
    const clear = () => {
      clearTimeout(timer);
      events.forEach(event => video.removeEventListener(event, check));
      video.removeEventListener('error', fail);
    };
    const check = () => { if (ready()) { clear(); resolve(); } };
    const fail = () => {
      clear();
      reject(new Error('This browser could not load or seek the video. Try exporting it as MP4 (H.264) or WebM, or choose a smaller clip.'));
    };
    const timer = setTimeout(fail, timeoutMs);
    events.forEach(event => video.addEventListener(event, check));
    video.addEventListener('error', fail, { once: true });
    try { start(); check(); } catch { fail(); }
  });
}

/** Duration-adaptive coverage, not scene detection. Keep one JPEG and a fixed canvas ceiling. */
export function planAtlasVideoSamples(duration: number) {
  if (!Number.isFinite(duration) || duration < 1 || duration > ATLAS_VISION_MAX_SECONDS) {
    throw new Error('Choose a video between 1 second and 5 minutes.');
  }
  const count = duration <= 15 ? ATLAS_VISION_VIDEO_SAMPLE_COUNTS[0]
    : duration <= 60 ? ATLAS_VISION_VIDEO_SAMPLE_COUNTS[1] : ATLAS_VISION_VIDEO_SAMPLE_COUNTS[2];
  const rows = count / 2;
  const tileWidth = 640;
  const labelHeight = 28;
  const tileHeight = Math.min(388, Math.floor(1280 / rows));
  const fractions = count === 4 ? [0.10, 0.35, 0.60, 0.85]
    : Array.from({ length: count }, (_, i) => 0.05 + 0.90 * i / (count - 1));
  return {
    timesSeconds: fractions.map(fraction => duration * fraction),
    columns: 2,
    tileWidth,
    tileHeight,
    imageHeight: tileHeight - labelHeight,
    width: 2 * tileWidth,
    height: rows * tileHeight,
  };
}

export function focusSamples(duration: number, start: number, seconds: number) {
  planAtlasVideoSamples(duration);
  if (!Number.isInteger(start) || start < 0 || !Number.isInteger(seconds) || seconds < 1 || seconds > 120 || duration - start < 1) {
    throw new Error('Select a start time at least one second before the end and a length of 1–120 seconds.');
  }
  const length = Math.min(seconds,duration-start);
  const plan = planAtlasVideoSamples(120);
  return { ...plan, timesSeconds: plan.timesSeconds.map(time => start + time * length / 120) };
}

export async function videoSheet(file: File, range?: {start: number; seconds: number}): Promise<AtlasVisualReference> {
  if (file.size < 1 || file.size > ATLAS_VISUAL_VIDEO_MAX_BYTES) throw new Error('Choose a non-empty video up to 250 MB.');
  const video = document.createElement('video');
  video.muted = true; video.playsInline = true; video.preload = 'auto';
  video.setAttribute('playsinline', '');
  // Keep the decoder attached on mobile without showing or playing the original video.
  Object.assign(video.style, { position: 'fixed', left: '-10000px', top: '0', width: '1px', height: '1px', opacity: '0', pointerEvents: 'none' });
  video.setAttribute('aria-hidden', 'true');
  const url = URL.createObjectURL(file);
  let canvas: HTMLCanvasElement | undefined;
  const deadline = Date.now() + 45000;
  try {
    document.body.appendChild(video);
    await waitForVideo(video, ['loadedmetadata', 'loadeddata'], () => video.readyState >= 1, () => { video.src = url; video.load(); });
    const plan = range ? focusSamples(video.duration,range.start,range.seconds) : planAtlasVideoSamples(video.duration);
    if (!video.videoWidth || !video.videoHeight || video.videoWidth * video.videoHeight > MAX_VIDEO_PIXELS) {
      throw new Error('Choose a video below 16 megapixels per frame (4K is supported).');
    }
    const sheet = canvas2d(plan.width, plan.height);
    canvas = sheet.canvas;
    const { ctx } = sheet;
    const timestampsMs: number[] = [];
    for (const [i, time] of plan.timesSeconds.entries()) {
      const remaining = deadline - Date.now();
      if (remaining <= 0) throw new Error('Video sampling timed out. Try a shorter clip.');
      await waitForVideo(video, ['seeked', 'loadeddata', 'canplay'], () => !video.seeking && video.readyState >= 2 && Math.abs(video.currentTime - time) < 0.1, () => { video.currentTime = time; }, Math.min(20000, remaining));
      const ms = Math.round(video.currentTime * 1000);
      if (timestampsMs.length && ms <= timestampsMs[timestampsMs.length - 1]) throw new Error('Could not read distinct video frames. Try exporting a shorter clip.');
      timestampsMs.push(ms);
      const x = (i % plan.columns) * plan.tileWidth, y = Math.floor(i / plan.columns) * plan.tileHeight;
      const scale = Math.min(plan.tileWidth / video.videoWidth, plan.imageHeight / video.videoHeight);
      const w = video.videoWidth * scale, h = video.videoHeight * scale;
      ctx.fillStyle = '#101014'; ctx.fillRect(x, y, plan.tileWidth, plan.tileHeight);
      ctx.drawImage(video, x + (plan.tileWidth - w) / 2, y + (plan.imageHeight - h) / 2, w, h);
      ctx.fillStyle = '#fff'; ctx.font = '16px sans-serif';
      ctx.fillText(`Frame ${i+1} | approx. ${(ms/1000).toFixed(2)} s`, x + 10, y + plan.tileHeight - 8);
    }
    return checked({ kind: 'video', dataUrl: jpeg(sheet.canvas), timestampsMs });
  } finally {
    video.pause(); video.removeAttribute('src'); video.load(); video.remove();
    URL.revokeObjectURL(url); if (canvas) { canvas.width = 0; canvas.height = 0; }
  }
}

/** No network access, no provider calls and no original video upload. */
export async function readAtlasVisual(file: File): Promise<AtlasVisualReference> {
  const kind = atlasVisualKind(file);
  if (kind === 'video') return videoSheet(file);
  if (kind === 'image') return image(file);
  throw new Error('Choose a supported photo or video (JPEG, PNG, WebP, HEIC, HEIF, AVIF, GIF, MP4, WebM or MOV). Browser decoding support varies.');
}
