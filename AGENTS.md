# Project Architecture Rules

- Keep Atlas 3.0 presentation components in `src/components/atlas`, with `AtlasWorkspace` as the state/data orchestrator, so its distinct visual identity stays isolated from shared CareerSourcer UI.
- Keep migration-backed client type supplements separate from generated database files, so regeneration cannot erase app-owned schema definitions.