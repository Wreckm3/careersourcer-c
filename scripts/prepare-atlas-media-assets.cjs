/* Copy pinned, locally installed parser/OCR assets. No network access at build runtime. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const modules = path.join(root, 'node_modules');
const out = path.join(root, 'public', 'atlas-media');
const pdf = path.join(modules, 'pdfjs-dist');
const tess = path.join(modules, 'tesseract.js');
const core = path.join(modules, 'tesseract.js-core');
const lang = path.join(modules, '@tesseract.js-data', 'eng');
const copy = (from, to) => { fs.mkdirSync(path.dirname(to), { recursive: true }); fs.cpSync(from, to, { recursive: true }); };
const licenses = (from, to) => { for (const name of fs.readdirSync(from)) if (/^(license|notice|copying)(\.|$)/i.test(name) && fs.statSync(path.join(from,name)).isFile()) copy(path.join(from,name),path.join(to,name)); };
function findEnglish(dir) {
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...findEnglish(p));
    else if (entry.isFile() && entry.name === 'eng.traineddata.gz') files.push(p);
  }
  return files.sort((a,b) => Number(!a.includes('best_int')) - Number(!b.includes('best_int')) || fs.statSync(a).size - fs.statSync(b).size);
}
// Remove only this dedicated generated directory, not any other public assets.
fs.rmSync(out, { recursive: true, force: true });
const pdfDir = path.join(out,'pdf');
for (const name of ['pdf.mjs','pdf.worker.mjs']) copy(path.join(pdf,'legacy','build',name),path.join(pdfDir,name));
for (const name of ['cmaps','standard_fonts','wasm','iccs']) if (fs.existsSync(path.join(pdf,name))) copy(path.join(pdf,name),path.join(pdfDir,name));
licenses(pdf,pdfDir);
const ocrDir = path.join(out,'ocr');
copy(path.join(tess,'dist','worker.min.js'),path.join(ocrDir,'worker.min.js'));
const cores = fs.readdirSync(core).filter(name => /\.wasm(?:\.js)?$/.test(name));
if (!cores.some(name => name.endsWith('.wasm.js'))) throw new Error('Missing Tesseract core assets');
for (const name of cores) copy(path.join(core,name),path.join(ocrDir,'core',name));
const english = findEnglish(lang)[0];
if (!english) throw new Error('Missing local English OCR language data');
copy(english,path.join(ocrDir,'lang','eng.traineddata.gz'));
licenses(tess,ocrDir); licenses(core,path.join(ocrDir,'core')); licenses(lang,path.join(ocrDir,'lang'));
console.log('Atlas parser/OCR assets prepared locally. They are loaded only on demand.');

// Keep speech code outside the main bundle. Model weights load only on explicit opt-in.
const transformers = path.join(modules, '@huggingface', 'transformers');
const speechDir = path.join(out,'speech');
for (const name of ['transformers.min.js','ort-wasm-simd-threaded.jsep.mjs','ort-wasm-simd-threaded.jsep.wasm']) {
  copy(path.join(transformers,'dist',name),path.join(speechDir,name));
}
copy(path.join(__dirname,'atlas-speech.worker.mjs'),path.join(speechDir,'atlas-speech.worker.mjs'));
licenses(transformers,speechDir);
licenses(path.join(modules,'onnxruntime-web'),path.join(speechDir,'onnx'));
