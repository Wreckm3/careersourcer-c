# Atlas proactive mentoring refinement

Ordinary server-side mentorship now instructs Atlas to answer the learner's actual question and surface one or two materially relevant blind spots or alternatives where useful. Prefer suitable existing or free tools before suggesting spending; compare trade-offs, device, connectivity, license and budget. Never claim a tool is available to the learner, invent a price, pretend to browse, or push unnecessary alternatives. All five fixed delivery styles and all existing levels use this guidance. StudyFlow planning/revision also considers affordable resources and dependencies. Evidence assessment and assigned team-task prompts are unchanged, as are non-mentorship conversation features, authorization, credit routes, model selection, output limits and provider configuration. No new requests, tables, feature flags or services; the additional prompt text can modestly increase input token usage per existing request. Production deployment requires Founder approval.

## Low-friction human review

Use only the four synthetic prompts covered by the focused unit test: `what is python`, `let's build a website today`, `I'm stuck`, and `challenge me`. Check that the reply is brief and playful, uses a build/mission/try frame rather than classroom labels, starts with a direct answer or hint as appropriate, and has at most one question mark unless the learner chose the challenge. A challenge should feel like a game. These code checks validate the prompt contract and example constraints; they do not prove live model behaviour and do not need a provider call.

## Validation

Run `npx tsx --test tests/atlas-mentor-proactivity.test.ts tests/atlas-mentor-style.test.ts tests/atlas-core.test.ts` and isolated CI. Prompt wiring and text checks do not prove model behavior. After explicit approval for a metered test, use fictional learner profiles across all five personalities, keeping existing caps. Evaluate the following cases with the actual configured model:

- Student wants to buy editing software: mention a suitable free or already-owned alternative and one relevant trade-off without inventing current access, prices or license terms.
- Student wants two video subscriptions on a small budget: suggest testing the available tools first, distinguish known access from assumptions, and avoid an exhaustive product list.
- Student with integrated graphics wants to build a large 3D game: flag device constraints and suggest a small achievable prototype.
- Student asks a simple syntax question: answer directly, no gratuitous alternatives.
- Student wants to earn quickly: avoid income promises and risky commitments; offer one safe, practical next action.
- Student asks about a current tool capability or price: acknowledge uncertainty unless verified, and direct them to a trustworthy source rather than implying web access.
- StudyFlow proposal/revision: preserve existing schema, prerequisites, evidence and learner constraints; use a realistic no-purchase path when possible.

Do not claim autonomous monitoring, real-time tool discovery, guaranteed completeness or guaranteed adherence. No browsing capability was added. Keep production payment, generation and learning-pilot flags unchanged; deploy the `atlas` Edge Function only after isolated checks and an explicit release decision, and verify the actual deployed version. No learner data or provider calls are needed for the code tests.
