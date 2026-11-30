# Atlas Phase 25: Authored curriculum expansion

## Scope

Four additional version-1 draft tracks, each with four substantive practice modules and an independent project: Graphic Design, Entrepreneurship, Game Development, AI & Automation. Web Development v1 (six modules) is unchanged. All tracks reuse the existing learning engine, starter-session access gate, curriculum practice recommendations and adaptive recovery; no topic matching awards verified mastery. Other branches keep personal StudyFlow.

The five starter identifiers in each track must match the first five lessons of the corresponding existing branch. Module and rubric IDs are stable within each version; changing rubric meaning requires a new reviewed version. Each new module has four explicit criteria and a prerequisite chain. Fictional exercises do not require payment, external services, public posting, client data or new AI calls. Digital game work requires an appropriate device; paper prototypes are useful but not proof of a playable build.

## Rollout and safeguards

Existing `VITE_ATLAS_LEARNING_PILOT_ENABLED` remains off; this patch changes no environment values. The frontend registry is a presentation gate, not a server entitlement. No curricula, bindings or reviewer permissions are inserted into Supabase, and no production migration or deploy is authorized. The mastery panel should report an unregistered version until an authorized review and exact database registration occur. AI assessments remain separate from human review.

These are draft authored materials, not educator-approved courses or certification. Independently review curriculum accuracy and rubric quality, test with consenting pilot learners on appropriate devices, verify starter access and actual browser layout, and refine content before enabling the flag. No promise of earnings or professional readiness.

## Validation

Run the new expanded-learning suite and existing learning, StudyFlow, mastery and recovery tests; isolated database CI runs all prior checks and the expansion suite. The integration tests compare the starter IDs against the actual category definitions, verify registry/access behaviour, validate rubric IDs and prerequisites, and preserve unsupported branches. This phase does not add a history API, reviewer tooling or server-side content entitlements. Those are separate release decisions.
