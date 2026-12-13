import { openAtlasOfficeZip, MAX_OFFICE_BYTES } from './officeZip';
import { ATLAS_ATTACHMENT_MAX_CHARS } from '../../../supabase/functions/_shared/atlas/attachments';
const WORD = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const SHEET = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PACKAGE_REL = 'http://schemas.openxmlformats.org/package/2006/relationships';
const all = (element: Document | Element, ns: string, name: string) => Array.from(element.getElementsByTagNameNS(ns, name));
function parse(xml: string): Document {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.getElementsByTagNameNS('*', 'parsererror').length || doc.doctype) throw new Error('The Office document contains invalid XML.');
  return doc;
}
function add(parts: string[], value: string) {
  if (parts.reduce((n, p) => n + p.length + 1, 0) + value.length > ATLAS_ATTACHMENT_MAX_CHARS - 200) throw new Error('Document text is too long. Attach a shorter excerpt or smaller workbook (6,000 characters total).');
  if (value.trim()) parts.push(value);
}
export async function extractAtlasOffice(file: File): Promise<string> {
  if (file.size < 1 || file.size > MAX_OFFICE_BYTES) throw new Error('Choose an Office document up to 10 MB.');
  const zip = openAtlasOfficeZip(await file.arrayBuffer());
  const parts: string[] = [];
  if (file.name.toLowerCase().endsWith('.docx')) {
    const doc = parse(await zip.readXml('word/document.xml'));
    for (const p of all(doc, WORD, 'p')) add(parts, all(p, WORD, 't').map(t => t.textContent ?? '').join(''));
    if (!parts.length) throw new Error('No readable Word body text. Images and embedded objects are not extracted.');
    return '[Local extraction: Word body text; images, headers, footnotes and layout not included.]\n' + parts.join('\n');
  }
  const workbook = parse(await zip.readXml('xl/workbook.xml'));
  const rels = parse(await zip.readXml('xl/_rels/workbook.xml.rels'));
  const sheets = all(workbook, SHEET, 'sheet');
  if (!sheets.length || sheets.length > 5) throw new Error('Choose a workbook with 1–5 sheets. Export a single sheet as CSV for larger workbooks.');
  const strings = zip.has('xl/sharedStrings.xml') ? all(parse(await zip.readXml('xl/sharedStrings.xml')), SHEET, 'si').map(si => all(si, SHEET, 't').map(t => t.textContent ?? '').join('')) : [];
  for (const sheet of sheets) {
    const id = sheet.getAttributeNS(REL, 'id');
    const relation = all(rels, PACKAGE_REL, 'Relationship').find(rel => rel.getAttribute('Id') === id);
    const target = relation?.getAttribute('Target') ?? '';
    // Read only standard internal worksheets, never links, macros, external resources, or paths outside xl/worksheets.
    const normalized = target.startsWith('/') ? target.slice(1) : 'xl/' + target;
    if (!id || relation?.getAttribute('TargetMode') === 'External' || !/^xl\/worksheets\/[^/\\]+\.xml$/.test(normalized) || !relation?.getAttribute('Type')?.endsWith('/worksheet')) throw new Error('Unsupported workbook worksheet relationship. Export as CSV instead.');
    const xml = parse(await zip.readXml(normalized));
    add(parts, `Sheet: ${sheet.getAttribute('name') ?? 'Unnamed'}`);
    for (const row of all(xml, SHEET, 'row')) {
      const values: string[] = [];
      for (const cell of all(row, SHEET, 'c')) {
        const address = cell.getAttribute('r') ?? '?';
        const type = cell.getAttribute('t');
        const raw = all(cell, SHEET, 'v')[0]?.textContent ?? '';
        let value = type === 'inlineStr' ? all(cell, SHEET, 't').map(t => t.textContent ?? '').join('') : raw;
        if (type === 's') {
          const index = Number(raw);
          if (!raw || !Number.isSafeInteger(index) || index < 0 || index >= strings.length) throw new Error('Invalid workbook shared string.');
          value = strings[index];
        }
        if (type === 'b') value = raw === '1' ? 'TRUE' : 'FALSE';
        const formula = all(cell, SHEET, 'f')[0];
        if (formula) value = value ? `${value} [cached formula value]` : '[formula has no saved result]';
        if (value) add(values, `${address}: ${value}`);
      }
      if (values.length) add(parts, values.join(' | '));
    }
  }
  return '[Local extraction: workbook cell values; formulas not executed, dates/number formatting may be raw, charts omitted.]\n' + parts.join('\n');
}
