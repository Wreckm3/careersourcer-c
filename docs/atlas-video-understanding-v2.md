# Atlas Video Intelligence — staged release (21 December 2026)

## Phase 1: authorized direct-file visual samples (implemented)

An eligible adult with existing Atlas Vision access can paste a public HTTPS URL ending in .mp4 or .webm into the conversation. Clicking Load visual samples downloads the file in the browser, checks MIME type, stops at 25 MiB of actual response bytes and times out after 30 seconds. The existing local decoder enforces the five-minute and pixel limits, then builds the existing four-still JPEG contact sheet. The learner reviews the preview and chooses to send it. Only that bounded sheet goes to the existing server-side Luna vision path. The original video is not uploaded to Atlas or OpenAI. The public URL entered in the chat remains part of the user message.

No new paid model, paid API call, Edge function, database schema, entitlement, storage or spend-limit change. Existing token preflight and server-side vision authorization apply to the submitted JPEG. Browser downloads consume the learner's internet data.

The feature deliberately does not claim to watch continuous motion, listen to audio or verify the video's publisher. There is no server fetch, redirect following, credential forwarding, secret-bearing/signed URL, IP literal, social video site, streaming playlist, or automatic page scraping. Cross-origin hosts must permit browser access in their CORS configuration. DNS is not resolved by Atlas; normal browser network/CORS protections remain in effect. Only import originals the learner is entitled to share. Changing a link while samples are attached blocks sending stale samples until the preview is removed or the matching link is restored.

## Phase 2: genuine native audiovisual analysis (not enabled)

OpenAI's current native video_read tool is documented for GPT-6.3 Astra, using an uploaded video file or client-supplied kinematically sampled frames and audio. It does not directly accept public YouTube page URLs. Use the existing eligible-adult media boundary for the first pilot. Implement native analysis only after verifying actual model access, creating a separate rate and reservation path, bounded input size/duration, output and total tool-call/media budget, per-user and global quotas, cancellation, privacy review, short retention/deletion, idempotent settlement and a disabled-by-default server-side feature flag. No expensive model substitution on standard Atlas chat. Distinguish precisely which intervals were inspected.

An economical alternative to native analysis is automatic speech transcription alongside denser timestamped frames, but label it as sampled visual and speech analysis, not continuous audiovisual understanding. Neither route is live. Before opening either route, run acceptance and metering tests with owned synthetic clips (including silent video, rapid edits, narration and text on screen).

Native Astra rates documented on 21 December 2026: $8 per million uncached input tokens; $40 per million output tokens, for short-context Standard requests, compared with Luna $0.10/$0.50. Video usage varies with the frames and audio read, retries, replay, cached tokens and output. Never use an unverified rate or silently increase Atlas allowances.
- https://developers.openai.com/api/docs/guides/tools-video-understanding
- https://developers.openai.com/api/docs/models/gpt-6.3-astra
- https://developers.openai.com/api/docs/models/gpt-6-luna
- https://developers.openai.com/api/docs/guides/safety-checks/under-18-api-guidance

## Phase 3: public YouTube links (blocked pending permission)

Google documents direct YouTube URL input to Gemini, but the Gemini API additional terms and Google Cloud generative AI service-specific terms restrict use in applications directed toward or likely accessed by under-18s. CareerSourcer deliberately includes teens. Do not assume an adult-only feature toggle or an adult founder resolves this restriction. YouTube API policies also restrict copying audiovisual content and scraping; use neither unofficial downloaders nor cookies, bypasses or third-party scraping services.

Official policy review: https://support.google.com/youtube/contact/yt_api_form
Google Cloud contact: https://cloud.google.com/contact

Request written guidance from the appropriate Google/YouTube team:

CareerSourcer (https://careersourcer.co.ke) is a Kenyan career-learning application with teen and adult learners. We wish to let eligible learners paste public YouTube educational video URLs into Atlas and receive original, timestamp-grounded explanations of visible steps and spoken instruction. We would like to use a documented video-analysis route without scraping, downloading, rehosting or exposing private YouTube videos; retain only necessary learning notes, preserve creator attribution, and enforce age-appropriate safety and usage limits. No Gemini integration has been enabled.

Does Google offer a permitted API route or agreement for this educational use case? Do any age restrictions allow the proposed feature where the broader service includes teen learners, and what exact written terms, approvals and data-handling obligations would apply? Is commercial/freemium use of the YouTube URL feature permitted, and what video content permissions are required? If it is not permitted, please identify any officially supported alternative.

The policy form requires accurate organization, contact, API project, privacy and compliance information. Do not submit invented details, claim approval or use a quota audit as an audiovisual-access grant. If the form is not appropriate for this yet-unimplemented use case, request a referral through Google Cloud's official contact channel.

References checked 21 December 2026:
- https://ai.google.dev/gemini-api/docs/video-understanding
- https://ai.google.dev/gemini-api/terms
- https://cloud.google.com/terms/service-terms
- https://developers.google.com/youtube/terms/developer-policies

## Release checks for Phase 1

- Run the new focused unit tests, existing Atlas vision and YouTube tests, TypeScript, and full Vite build.
- Test pasted direct MP4 and WebM URLs that you own and whose server supports CORS, on desktop and Android. Verify no fetching on typing; reject redirects, non-video responses, large transfers and invalid sources. Cancel a slow import. Preview, send and retry. Verify a single normal metered Atlas operation. Change the URL and confirm stale pixels cannot be sent.
- Verify normal local uploads, text attachments, age gating, YouTube optional transcript fallback and plain conversations.
- The test fixtures mock network responses; they are not evidence that arbitrary media hosts work, that motion/audio was analyzed, or that the frontend is published.

## Phase 1.1: duration-adaptive sampling (22 December 2026)

For both local videos and authorized direct MP4/WebM files, the browser chooses the number of samples from the duration:

| Clip duration | Stills | Sheet before compression |
| --- | ---: | --- |
| 1–15 seconds | 4 | 1280 × 776 |
| Over 15–60 seconds | 6 | 1280 × 1164 |
| Over 60–300 seconds | 8 | 1280 × 1280 |

Four-frame clips retain the old sample positions. Longer clips use evenly spaced samples from 5% to 95% of the clip (not content-adaptive scene detection). All frames are drawn into one timestamped JPEG, arranged in two columns, with a 45-second overall video-seek deadline. The preview reports the actual count before submission; per-frame resolution on the eight-still sheet is lower. Audio and intermediate motion remain unavailable.

The API still accepts the legacy three-field visual payload and four-still clients, plus six and eight sorted, distinct timestamps. The maximum JPEG data URL (240,000 characters), request bytes (512,000), image dimensions (1,400 pixels per side), duration (300 seconds), source-size limits, adult entitlement, metered Luna path, token preflight and existing limits are unchanged. Larger sheets may consume more image input tokens despite using one JPEG; existing metering and request budgets still apply. No new provider, storage, migration or paid endpoint.

Release order: run the four focused test files, typecheck and build the full application; deploy the updated `atlas` Edge Function with its existing JWT verification and import map intact **before** publishing the new frontend. Old frontend clients continue to work against the new function. Do not roll the server back to four-only while a six/eight-frame frontend is live. Test a short, a 30-second and a two-minute clip in an eligible account, then repeat on Android. Check actual sample counts in both the preview and the response, and confirm normal text/image chats still work. For unreadable tutorial text, ask the learner for a closer screenshot or a shorter clip.
