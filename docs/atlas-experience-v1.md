# Atlas Experience Engine V1

Adds an adaptive accent system, enhanced existing orb, bounded contextual icons, finite motion, and four local activity renderers in personal Atlas chat. Existing tier gates, model, request/credit limits, metering, team operations, StudyFlow, mastery, and database schema are unchanged.

- Client advertises optional experienceV1: true. Older clients and non-personal operations get the old prompt; API validates the scope. New cards are optional, not another model request. The existing provider token limits apply, so cards can use part of an answer's budget. Local interactions generate no API requests. No new dependencies.
- A single atlas-experience fenced JSON block (version 1, <=1200 chars) follows readable prose. Atlas is instructed to place the activity last; the renderer also tolerates a completed activity followed by ordinary prose, preserving both prose sections and displaying the validated card below them. Four exact data schemas are validated before rendering. Incomplete or invalid blocks do not activate; readable fallback remains. Ordinary code fences are preserved. Choice actions prepare a draft only, and do not overwrite a nonempty draft. No eval, remote HTML, generated code execution, or external action links. Existing personal message history stores completed reply text as before; outgoing card history is converted to bounded readable text. Local answer/slider/branch selection state resets when the card unmounts; no XP or verified mastery is awarded.
- Theme is a presentation-only local hint from current prompt/selected category. Ambiguous topic uses neutral. Focus mode and reduced-motion preferences disable new decorative animation; mobile orb motion is static. Colors retain the existing dark workspace base. No new screen or dashboard.

## Release gate

1. Run branch TypeScript checks, Atlas regression and V1 tests; require GitHub CI including Deno and database-validation checks to pass.
2. Deploy the updated Atlas Edge Function from the merged commit using the existing deployment workflow. Old frontend works with new backend; new frontend with old backend gets text only. Confirm exact deployed function and frontend revision. No schema migration required.
3. In a real eligible account test normal text, code blocks, a quiz, a business scenario, a mind map, and a choice card. Confirm no second request while selecting answers, adjusting sliders, or expanding nodes; confirm draft review before send. Check on a narrow mobile viewport and with reduced motion enabled. Confirm existing team chat and StudyFlow still work. Test invalid and interrupted output, payment/credit status, and per-account spend via existing controls.
4. Kill switch: build frontend with VITE_ATLAS_EXPERIENCE_ENABLED=false (visuals off, no capability sent; previously valid cards are shown as readable text). Roll back the Edge Function from the last known-good merged revision if necessary. No database changes to reverse.

V1 is educational presentation, not arbitrary app generation, formal assessment, persistent learner interaction analytics, live pricing research or a new subscription tier.
