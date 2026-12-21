/** Public direct-file links only. Never proxy or scrape websites, social video platforms or streams.
 * Downloads require an explicit user action and run in the browser, not the Supabase function.
 */
export const ATLAS_DIRECT_VIDEO_MAX_BYTES = 25 * 1024 * 1024;
const ATLAS_DIRECT_VIDEO_TIMEOUT_MS = 30_000;
const blockedDomains = [
  'youtube.com', 'youtu.be', 'youtube-nocookie.com', 'googlevideo.com', 'ytimg.com',
  'tiktok.com', 'tiktokcdn.com', 'instagram.com', 'facebook.com', 'fbcdn.net',
  'vimeo.com', 'vimeocdn.com', 'dailymotion.com', 'dmcdn.net',
  'localhost', 'local', 'internal', 'lan', 'corp', 'intranet', 'test', 'invalid', 'example', 'home.arpa', 'onion',
];

export function directVideoLink(raw: string): string | null {
  if (!raw || raw.length > 2048 || /[?#\\\s]/.test(raw)) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
    // URL normalizes alternate numeric IP representations. Do not allow any IP literal,
    // single-label hostname, special-use domain or known social/video platform.
    const host = url.hostname.toLowerCase();
    if (!/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/.test(host)) return null;
    if (blockedDomains.some(domain => host === domain || host.endsWith('.' + domain))) return null;
    if (!/\.(mp4|webm)$/i.test(url.pathname)) return null;
    return url.href;
  } catch { return null; }
}

export function findDirectVideoLinks(text: string): string[] {
  const candidates = text.match(/https?:\/\/[^\s<>"']+/gi) ?? [];
  return [...new Set(candidates.flatMap(value => {
    const link = directVideoLink(value.replace(/[),.;!?]+$/, ''));
    return link ? [link] : [];
  }))];
}

export async function fetchAtlasDirectVideo(link: string, signal?: AbortSignal, fetcher: typeof fetch = fetch): Promise<File> {
  const url = directVideoLink(link);
  if (!url) throw new Error('Use a public HTTPS link to a permitted MP4 or WebM file, without query parameters.');
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal?.aborted) throw new Error('Video import cancelled.');
  signal?.addEventListener('abort', abort, { once: true });
  const timer = setTimeout(abort, ATLAS_DIRECT_VIDEO_TIMEOUT_MS);
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
  let complete = false;
  try {
    const response = await fetcher(url, {
      method: 'GET', credentials: 'omit', referrerPolicy: 'no-referrer',
      redirect: 'error', mode: 'cors', cache: 'no-store', signal: controller.signal,
    });
    if (response.redirected || (response.url && response.url !== url) || !response.ok) {
      throw new Error('The video host did not return the requested file.');
    }
    const type = (response.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
    const expected = new URL(url).pathname.toLowerCase().endsWith('.webm') ? 'video/webm' : 'video/mp4';
    if (type !== expected || !response.body) throw new Error('The link must return an MP4 or WebM video file, not a webpage or streaming playlist.');
    const declared = response.headers.get('content-length');
    if (declared && Number(declared) > ATLAS_DIRECT_VIDEO_MAX_BYTES) throw new Error('Linked videos must be 25 MB or smaller.');
    reader = response.body.getReader();
    const chunks: ArrayBuffer[] = [];
    let total = 0;
    while (true) {
      if (controller.signal.aborted) throw new Error('Video import was cancelled or timed out.');
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > ATLAS_DIRECT_VIDEO_MAX_BYTES) throw new Error('Linked videos must be 25 MB or smaller.');
      // Give Blob an owned ArrayBuffer, even on runtimes that type chunks as ArrayBufferLike.
      chunks.push(new Uint8Array(value).buffer);
    }
    if (!total || controller.signal.aborted) throw new Error('The video file is empty or the import timed out.');
    complete = true;
    return new File(chunks, expected === 'video/webm' ? 'linked-video.webm' : 'linked-video.mp4', { type: expected });
  } catch (error) {
    if (controller.signal.aborted) throw new Error('Video import cancelled or timed out. Try a smaller file.');
    if (error instanceof TypeError) throw new Error('This host does not allow direct browser imports. Upload an authorized original file instead.');
    throw error;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
    // Abort even for early rejection (oversized headers, wrong type) before releasing resources.
    if (!complete) controller.abort();
    if (reader) {
      if (!complete) await reader.cancel().catch(() => undefined);
      reader.releaseLock();
    }
  }
}
