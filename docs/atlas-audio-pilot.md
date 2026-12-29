# Atlas video speech — on-device and optional cloud paths

## On-device English transcription

In the Atlas composer, eligible adults with existing Vision and attachment access can select an authorized local video. Visuals retain the 250 MiB and 5 minute bounds. For a specific passage set start and length (whole seconds, 1–120 seconds long) and select Focus 8 frames. The focused sheet uses timestamps relative to the original video. Changing the preview clears any previous transcript.

For a file up to 25 MiB with decodable audio select Transcribe on device. The default speech interval is the first two minutes or the focused range, clipped to the end of the track. Audio is downmixed and resampled locally, then passed to a dedicated worker. No microphone, GPU service, additional API key or paid speech request. Cancel terminates the worker. A browser may finish an in-progress decode before cancellation takes effect. If there is no speech track, the visual preview remains usable.

The first use loads roughly 65 MB before compression including the pinned quantized Whisper tiny English model from Hugging Face and the local Transformers.js and WebAssembly runtime. The model host receives normal download metadata, never the learner's media. Browser caching is best effort. Small or offline devices may need a shorter clip or manual captions. Review for incorrect words, timing errors and hallucinations. Only send authorized material. The submitted transcript and JPEG use the normal metered Atlas turn. The original video and audio are not sent by this path.

Release with npm ci and npm run build so prebuild publishes the speech worker and pinned runtime together. Check asset serving, model downloads and browser cache in the deployment. Redeploy the matching Atlas vision guidance for the tutorial instructions. No SQL, new provider activation, billing changes or age gate changes. Verify a narrated clip, focus section, silent clip, cancel, change files, account changes and large-file fallback. Never enable the separate cloud pilot as a fallback for local errors.

## Existing optional paid pilot (disabled)

### Cloud scope

The existing visual reference is unchanged. After selecting a local video or importing an authorized public MP4/WebM, an eligible adult can optionally select **Transcribe speech** if the release is enabled. The browser decodes the audio locally, downmixes to mono and encodes up to the first 120 seconds as 16 kHz/16-bit PCM WAV (max 3,840,044 bytes). Source video must be at most 25 MiB for speech extraction; ordinary visual-only uploads retain their existing limits. Browser codecs vary, and audio extraction is not guaranteed on Android. No microphone, streaming capture, original video upload, server URL fetch or YouTube download is used.

A separately keyed Edge Function receives only canonical WAV, verifies the authenticated adult and generation-access gates, reserves a separate budget atomically, and sends one audio request to OpenAI's `gpt-transcribe` endpoint. The returned text is reviewed, then attached alongside the sampled frames in a normal metered Atlas mentorship turn. The user sees what will be sent. The speech excerpt is tied to the currently selected visual reference, not automatically sent, and removed on selection changes or accepted submit. The excerpt covers approximately 0–120 seconds; it has no word-level timestamps, speaker identities, music or sound-event analysis. Atlas must not claim full audiovisual understanding. No raw audio or transcript is stored in the pilot budget ledger. Normal Atlas conversation/attachment handling and provider retention policies still apply to the conversation; don't attach sensitive recordings or identifiable minors.

### Disabled by design

The founder has explicitly requested **no paid transcription activation**. The following are all necessary before a request can be dispatched; do not configure or enable them in this release:

- Frontend `VITE_ATLAS_AUDIO_PILOT_ENABLED=true`, plus existing vision and attachments release flags and eligible adult access.
- Server `ATLAS_AUDIO_PILOT_ENABLED=true`, existing server vision flag, an independently scoped `ATLAS_AUDIO_OPENAI_API_KEY` (never an existing general-purpose key or client-side secret), and JWT verification.
- An authorized service-role-only database reservation with enabled controls, a current independently verified duration rate, positive per-user/day, global/day and lifetime budgets, and existing emergency shutdown off. Controls default to false/zero and verified rate is absent. The dedicated function uses SECURITY INVOKER and only service_role may invoke it or access its tables. One control row is locked across reservations; duplicate request IDs are denied; reservations are non-refundable even for errors/ambiguous network outcomes. Maximum five per-user/day and 50 global/day, plus money limits. This additional budget is separate from ordinary Luna credit accounting and is not a change to existing rate/credit settings. In-flight reserved requests may complete after a shutdown.
- Explicit user action authorizing that clip's speech to be sent; the preview is reviewed before submitting the normal chat.

Current official duration rate checked 22 December 2026: https://developers.openai.com/api/docs/models/gpt-transcribe reports $0.0045/minute (~KES 0.675/minute at existing conservative KES 150/USD, before FX/taxes; maximum two minutes ~KES 1.35 plus normal Atlas chat). The SQL enforces a minimum conservative reservation of 22,500 micro-KES/second (2× that rate); this is a reservation rather than an invoice or user price. The verified expiry is limited to seven days, and price/source, provider access, privacy, actual currency costs, and separate budgets must be reviewed before activation. Do not use deprecated transcription models. No paid API calls are required to run the tests.

Sources:
- https://developers.openai.com/api/docs/guides/speech-to-text
- https://developers.openai.com/api/docs/models/gpt-transcribe
- https://developers.openai.com/api/docs/guides/your-data
- https://developers.openai.com/api/docs/guides/safety-checks/under-18-api-guidance

## Release checklist

1. Apply patch, run `tests/atlas-audio-pilot.test.ts` plus existing vision, video-link and YouTube tests; typecheck/build complete app. Keep all audio flags unset/off. Do not provision the independent API key, run a paid test, or apply the pilot migration to production at this stage.
2. Before eventual activation, verify pricing, permissions, consent, privacy, provider access and separate cap approval. Test the migration in local/staging Postgres, inspect database advisors, check the new RPC denies regular users and default-disabled service-role reservations, verify concurrency and accounting under load. No production database changes are needed for the disabled frontend.
3. Deploy the reviewed migration and new Edge Function with flags still off; deploy the shared attachment guidance to the existing Atlas Edge Function only from the exact reviewed repository. Verify their source/config and run a no-cost disabled-path smoke test.
4. Following explicit approval only, fund a limited pilot in the separate control row and use a scoped key. Test an authorized adult's short MP4/AAC and WebM/Opus clips containing known speech and known visual events on desktop and Android; compare the transcript and actual provider usage to the reservation. Test no-speech, missing codec, oversized file, permission changes, request cancellation, duplicate/parallel reservations and emergency stop. Stay disabled if any check fails. Confirm audio output is not confused with full video or YouTube access.
5. Reconcile reservations against provider usage, maintain the lifetime cap, and establish deletion/retention policy for accounting metadata before expansion. Roll back by disabling the server flag and control row, then the frontend toggle. Do not remove reservations as a way to reset spending.
