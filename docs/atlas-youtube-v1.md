# YouTube in Atlas

Paste one YouTube URL in the Atlas composer. Expand the YouTube row to load the optional privacy-enhanced YouTube player or paste a permitted transcript. Previewing the player contacts YouTube. Preview alone supplies no video evidence to Atlas. Ordinary manual caption imports still work without the new provider.

With the adult Vision pilot, choose a start time in seconds and select Analyze a minute. The server sends a canonical public YouTube URL and clip instructions to Google Gemini. Review the notes, attach them explicitly, then ask Atlas for help. Sending uses normal Atlas credits. Change the offset to study another section. An attached analysis must match the link in the draft. Private and unlisted videos, unsupported regions, blocked content, short videos with invalid offsets and provider failures may need manual captions or a screenshot.

The requested sample rate is two frames per second over one minute. Clicks may be missed. Notes are unverified evidence and timestamps may be approximate. Do not advertise frame-by-frame reconstruction. The Atlas chat provider receives the notes as text only. The URL, question and reply can appear in normal chat history.

## Release

1. Apply the atlas_youtube_pilot migration and deploy atlas-youtube with JWT verification. Deploy atlas with its updated shared YouTube instructions and release the frontend together. No changes to subscriptions, payments or existing provider budgets.
2. Keep the existing VITE_ATLAS_ATTACHMENTS_ENABLED, VITE_ATLAS_VISION_PILOT_ENABLED and server ATLAS_VISION_PILOT_ENABLED controls. Confirm age eligibility and privacy terms before activation. The client can display the action before the server is configured. Disabled servers return a caption fallback.
3. Use only a dedicated unbilled Google API project restricted to Gemini. Set ATLAS_YOUTUBE_GEMINI_KEY and ATLAS_YOUTUBE_MODEL as Supabase secrets. Choose an available model supporting generateContent, public YouTube URLs and videoMetadata. Verify provider terms, quota and availability. Never add a key to Vite, the repository or chat. Enable ATLAS_YOUTUBE_FREE_PILOT=true only on an approved no-billing project. This switch cannot inspect Google billing. Disable it to stop access. Paid usage would require separate approved pricing and metering.
4. Test a permitted public tutorial using an eligible adult account. Check a known timestamp, a fast edit, a blocked link, quota denial, cancel, link changes, account switch and manual captions. Confirm the analyzer receives no profile, learner prompt or signed URLs. Inspect a normal Atlas response for unsupported actions.
5. Only the service role can reserve a request. Three attempts per learner and thirty globally per UTC day. Reservations are consumed before dispatch, including failed attempts. Old rows are pruned on later requests. No clip, link, questions or notes are stored in this table.
