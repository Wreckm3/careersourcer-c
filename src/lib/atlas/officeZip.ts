/** Bounded, read-only OOXML ZIP extraction. No paths are written to disk. */
export const MAX_OFFICE_BYTES = 10 * 1024 * 1024;
const MAX_XML_BYTES = 2 * 1024 * 1024;
const MAX_TOTAL_XML_BYTES = 6 * 1024 * 1024;
const MAX_ENTRIES = 500;
type Entry = { flags: number; method: number; size: number; compressed: number; offset: number; crc: number };
function invalid(): never { throw new Error('Unsupported, damaged or oversized Office document. Save a fresh DOCX or XLSX and try again.'); }
function crc32(data: Uint8Array) {
  let crc = -1;
  for (const byte of data) { crc ^= byte; for (let k = 0; k < 8; k++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1)); }
  return (crc ^ -1) >>> 0;
}
export function openAtlasOfficeZip(buffer: ArrayBuffer) {
  if (buffer.byteLength < 22 || buffer.byteLength > MAX_OFFICE_BYTES) invalid();
  const data = new Uint8Array(buffer);
  const view = new DataView(buffer);
  const u16 = (offset: number) => { if (offset < 0 || offset + 2 > data.length) invalid(); return view.getUint16(offset, true); };
  const u32 = (offset: number) => { if (offset < 0 || offset + 4 > data.length) invalid(); return view.getUint32(offset, true); };
  const decode = (start: number, length: number) => {
    if (start < 0 || length < 0 || start + length > data.length) invalid();
    return new TextDecoder('utf-8', { fatal: true }).decode(data.subarray(start, start + length));
  };
  let end = -1;
  for (let i = data.length - 22; i >= Math.max(0, data.length - 65557); i--) {
    if (u32(i) === 0x06054b50 && i + 22 + u16(i + 20) === data.length) { end = i; break; }
  }
  if (end < 0 || u16(end + 4) !== 0 || u16(end + 6) !== 0) invalid();
  const count = u16(end + 10), start = u32(end + 16), size = u32(end + 12);
  if (count < 1 || count > MAX_ENTRIES || count !== u16(end + 8) || start + size !== end) invalid();
  const entries = new Map<string, Entry>();
  let pos = start;
  for (let i = 0; i < count; i++) {
    if (pos + 46 > end || u32(pos) !== 0x02014b50) invalid();
    const nameLength = u16(pos + 28), extra = u16(pos + 30), comment = u16(pos + 32);
    const next = pos + 46 + nameLength + extra + comment;
    if (!nameLength || next > end || u16(pos + 34) !== 0) invalid();
    const name = decode(pos + 46, nameLength);
    if (name.startsWith('/') || name.includes('\\') || name.split('/').includes('..') || entries.has(name)) invalid();
    entries.set(name, { flags: u16(pos + 8), method: u16(pos + 10), crc: u32(pos + 16), compressed: u32(pos + 20), size: u32(pos + 24), offset: u32(pos + 42) });
    pos = next;
  }
  if (pos !== end) invalid();
  let total = 0;
  const consumed = new Set<string>();
  return {
    has: (name: string) => entries.has(name),
    async readXml(name: string): Promise<string> {
      const entry = entries.get(name);
      if (!entry || consumed.has(name) || entry.flags & 0x2041 || ![0, 8].includes(entry.method) || entry.size > MAX_XML_BYTES || total + entry.size > MAX_TOTAL_XML_BYTES) invalid();
      consumed.add(name);
      total += entry.size;
      const p = entry.offset;
      if (p + 30 > start || u32(p) !== 0x04034b50 || u16(p + 6) !== entry.flags || u16(p + 8) !== entry.method) invalid();
      const nameSize = u16(p + 26), from = p + 30 + nameSize + u16(p + 28);
      if (from + entry.compressed > start || decode(p + 30, nameSize) !== name) invalid();
      const compressed = data.subarray(from, from + entry.compressed);
      let output: Uint8Array;
      if (entry.method === 0) { if (entry.compressed !== entry.size) invalid(); output = compressed; }
      else {
        if (typeof DecompressionStream === 'undefined') throw new Error('This browser cannot decompress Office files. Update your browser or export as text/CSV.');
        const reader = new Blob([compressed]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
        output = new Uint8Array(entry.size);
        let written = 0;
        try {
          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            if (written + value.length > output.length) invalid();
            output.set(value, written); written += value.length;
          }
          if (written !== output.length) invalid();
        } finally { await reader.cancel().catch(() => undefined); reader.releaseLock(); }
      }
      if (crc32(output) !== entry.crc) invalid();
      const xml = new TextDecoder('utf-8', { fatal: true }).decode(output);
      if (/<!\s*(?:DOCTYPE|ENTITY)\b/i.test(xml)) invalid();
      return xml;
    },
  };
}
