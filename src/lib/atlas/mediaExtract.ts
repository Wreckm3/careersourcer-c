import { readAtlasTextAttachment, supportedAtlasAttachmentName, validAtlasAttachmentText, type AtlasTextAttachment } from '../../../supabase/functions/_shared/atlas/attachments';
const assetRoot = () => new URL('/atlas-media/', window.location.origin).href;
const ext = (name: string) => name.slice(name.lastIndexOf('.')).toLowerCase();
export function atlasFileKind(name: string) {
  const suffix = ext(name);
  if (suffix === '.pdf') return 'PDF text';
  if (suffix === '.docx') return 'Word text';
  if (suffix === '.xlsx') return 'Workbook cells';
  if (['.png', '.jpg', '.jpeg', '.webp'].includes(suffix)) return 'Image text (OCR)';
  if (['.srt', '.vtt'].includes(suffix)) return 'Captions';
  return 'Text / code';
}
type PdfPage = { getTextContent(): Promise<{ items: { str?: string; hasEOL?: boolean }[] }>; cleanup(): unknown };
type PdfTask = { promise: Promise<{ numPages: number; getPage(n: number): Promise<PdfPage> }>; destroy(): Promise<void> };
type PdfModule = { GlobalWorkerOptions: { workerSrc: string }; getDocument(options: Record<string, unknown>): PdfTask };
async function extractPdf(file: File) {
  if (file.size < 1 || file.size > 10 * 1024 * 1024) throw new Error('Choose a PDF up to 10 MB.');
  const data = new Uint8Array(await file.arrayBuffer());
  if (new TextDecoder().decode(data.subarray(0, 5)) !== '%PDF-') throw new Error('This file does not have a valid PDF header.');
  const root = assetRoot();
  const moduleUrl = root + 'pdf/pdf.mjs';
  const pdf = await import(/* @vite-ignore */ moduleUrl) as PdfModule;
  pdf.GlobalWorkerOptions.workerSrc = root + 'pdf/pdf.worker.mjs';
  const task = pdf.getDocument({ data, isEvalSupported: false, enableXfa: false, useSystemFonts: false, useWasm: false, cMapUrl: root + 'pdf/cmaps/', cMapPacked: true, standardFontDataUrl: root + 'pdf/standard_fonts/', wasmUrl: root + 'pdf/wasm/' });
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const result = await Promise.race([ (async () => {
      const doc = await task.promise;
      if (doc.numPages < 1 || doc.numPages > 20) throw new Error('Choose a PDF of at most 20 pages. Split long files first.');
      const parts: string[] = [];
      let chars = 0;
      for (let i = 1; i <= doc.numPages; i++) {
        const page = await doc.getPage(i);
        try {
          const { items } = await page.getTextContent();
          const text = items.map(item => typeof item.str === 'string' ? item.str + (item.hasEOL ? '\n' : ' ') : '').join('').trim();
          if (!text) throw new Error(`Page ${i} has no readable text. Scanned PDFs need OCR; attach a screenshot of that page instead.`);
          chars += text.length + 20;
          if (chars > 5750) throw new Error('PDF text is too long. Attach a shorter excerpt (6,000 characters total).');
          parts.push(`Page ${i}\n${text}`);
        } finally { page.cleanup(); }
      }
      return '[Local extraction: PDF text only; layout, images and diagrams not interpreted.]\n' + parts.join('\n\n');
    })(), new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('PDF processing timed out. Try a smaller file.')), 30000); }) ]);
    return result;
  } finally { if (timer) clearTimeout(timer); await task.destroy().catch(() => undefined); }
}
async function imageText(file: File) {
  if (file.size < 1 || file.size > 5 * 1024 * 1024) throw new Error('Choose a PNG, JPEG or WebP image up to 5 MB.');
  const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const suffix = ext(file.name);
  const png = [137,80,78,71,13,10,26,10].every((v,i) => header[i] === v);
  const jpeg = header[0] === 255 && header[1] === 216 && header[2] === 255;
  const webp = String.fromCharCode(...header.subarray(0,4)) === 'RIFF' && String.fromCharCode(...header.subarray(8,12)) === 'WEBP';
  if (!(suffix === '.png' ? png : suffix === '.webp' ? webp : jpeg)) throw new Error('Image contents do not match the supported file format.');
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  try {
    if (!bitmap.width || !bitmap.height || bitmap.width * bitmap.height > 16000000) throw new Error('Image is too large. Resize it below 16 megapixels.');
    const scale = Math.min(1, 1800 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * scale)); canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Image processing is not available in this browser.');
    context.fillStyle = '#fff'; context.fillRect(0, 0, canvas.width, canvas.height); context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  } finally { bitmap.close(); }
  const root = assetRoot() + 'ocr/';
  const { createWorker } = await import('tesseract.js');
  let expired = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let worker: Awaited<ReturnType<typeof createWorker>> | undefined;
  try {
    const data = await Promise.race([ (async () => {
      const loaded = await createWorker('eng', 1, { workerPath: root + 'worker.min.js', corePath: root + 'core/', langPath: root + 'lang/', workerBlobURL: false, cacheMethod: 'none' });
      if (expired) { await loaded.terminate(); throw new Error('Image text extraction timed out.'); }
      worker = loaded;
      const result = await worker.recognize(canvas);
      return result.data;
    })(), new Promise<never>((_, reject) => { timer = setTimeout(() => { expired = true; reject(new Error('Image text extraction timed out. Crop to the relevant text and try again.')); }, 45000); }) ]);
    const text = data.text.trim();
    if (!text || data.confidence < 35) throw new Error('No sufficiently readable English text was detected. Crop a clearer screenshot or paste the text.');
    return `[Local extraction: English OCR, approximately ${Math.round(data.confidence)}% engine confidence; possible errors. Original image and visual design are not available.]\n${text}`;
  } finally { if (timer) clearTimeout(timer); if (worker) await worker.terminate().catch(() => undefined); canvas.width = 0; canvas.height = 0; }
}
/** Files remain local until the existing user explicitly sends extracted text. */
export async function readAtlasReferenceFile(file: File): Promise<AtlasTextAttachment> {
  if (!supportedAtlasAttachmentName(file.name)) throw new Error('Unsupported attachment. Choose text, code, PDF, DOCX, XLSX, captions or a screenshot with English text.');
  const suffix = ext(file.name);
  let text: string;
  if (suffix === '.pdf') text = await extractPdf(file);
  else if (suffix === '.docx' || suffix === '.xlsx') text = await (await import('./officeDocuments')).extractAtlasOffice(file);
  else if (['.png', '.jpg', '.jpeg', '.webp'].includes(suffix)) text = await imageText(file);
  else return readAtlasTextAttachment(file);
  if (!validAtlasAttachmentText(text)) throw new Error('Extracted text is empty, invalid or exceeds the 6,000-character budget. Choose a smaller excerpt.');
  return { name: file.name, text };
}
