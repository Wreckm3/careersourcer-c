# Atlas reference attachments and adaptive presentation

This replaces the two earlier unmerged installers. One isolated branch includes the interactive rendering fix, automatic choice of the four existing activities, text/code attachments, and locally extracted document/image text. It does not change the model, subscription, API output cap, request rate, spend ceilings, or database. No direct deployment.

## Supported formats and limitations

- UTF-8 text, source code, CSV, JSON, SRT/VTT captions: exact text, bounded by existing 6,000 characters / 24,000 UTF-8 bytes per message across 3 distinct files.
- PDF (10 MB, 20 pages): readable PDF text via PDF.js. Reject pages with no text; no layout, embedded images, scanned-page OCR or diagrams. Split larger documents into excerpts.
- DOCX (10 MB): Word body paragraphs, including table paragraphs; headers, footnotes, embedded objects and layout omitted. Legacy DOC unsupported.
- XLSX (10 MB, up to 5 sheets): stored cell values with cell addresses, including cached formula results if present. Formulas are never evaluated; numbers/dates may be raw; charts and formatting omitted. Legacy XLS unsupported. Use CSV for larger sheets.
- PNG/JPEG/WebP (5 MB, up to 16 megapixels): local English OCR with Tesseract; not full image understanding. Reject low-confidence/no-text images. OCR may misread code, characters or handwriting. Review extracted text.
- Captions/transcripts can be analyzed, but audio and video binaries are not supported. No audio transcription, video-frame interpretation, visual design critique, YouTube fetching or direct multimodal model calls.

User reviews extracted text in composer; file contents are sent only when explicitly submitted, through the existing text request authorization, identity hash, token preflight and metered settlement. Files are not uploaded to storage; raw attachments aren't directly inserted in saved conversation history; generated responses may be saved normally. Later turns do not resend the attachment automatically. Retry retains exact extracted text transiently, with account guard. No arbitrary code execution or model tool grant.

PDF.js and Tesseract are pinned, lazy loaded, and served from same-origin generated static assets (no CDN worker/language data request). OCR consumes local CPU, memory, and bandwidth for initial assets, but no new provider request. Text analysis still costs normal metered input/output tokens. The asset generation step is mandatory for builds and ignores generated public files in Git. Office ZIP extraction uses browser decompression with compressed/uncompressed and entry-count limits, CRC verification and rejection of unsafe paths, unsupported entries and XML declarations of entities.

## Release gates

1. Run the installer from the original repo. It verifies the exact main revision, creates a sibling worktree, installs pinned dependencies, prepares local assets, checks TypeScript, lint, regression tests and a development build before pushing. Inspect npm audit separately; do not apply force fixes.
2. Merge only after full GitHub CI. Verify the merged Atlas Edge Function and production frontend revisions. Set `VITE_ATLAS_ATTACHMENTS_ENABLED=true` in the Vercel **Production** environment, then trigger a new production build after the backend is deployed; this is a build-time gate, so changing the variable alone does not affect an existing deployment. Verify the deployed build shows the paperclip composer control. Set it to `false` and rebuild for rollback. The flag is intentionally off when absent.
3. Before opening to learners, test TXT/CSV/code, small real PDF, DOCX, XLSX, clear screenshot, caption file, malformed and oversize uploads, duplicate rejection, remove, preview, send without prompt, retry, account switches, mobile, slow network, token/credit settlement, and ordinary/legacy chat plus StudyFlow/team chat. Confirm no external upload or additional model request on selection. Confirm PDF/OCR worker and language assets are fetched from the CareerSourcer origin, and compare extracted text against originals. Actual model-driven presentation choices require live testing.
4. Full vision/audio/video require independently verified provider capability, pricing, usage parsing, input bounds, privacy and fail-closed metering before activation. Do not infer capability from model availability alone.
