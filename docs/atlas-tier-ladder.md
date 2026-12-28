# Atlas tiers: capability ladder and free memory

Four tiers stay in place: Free (Explorer), KSh 99 (Basic), KSh 299 (Plus), KSh 499 (Pro).
Atlas gets deeper as the tier rises. It is never made worse on purpose.

| Tier | Atlas level | What Atlas does |
| --- | --- | --- |
| Free | guide | Short answers. Names the need and why it matters. Gives the first small step. Remembers the learner's project and goals. |
| 99 | lite | Guides step by step and carries on across sessions. Roadmaps and milestones. |
| 299 | smart | Explains the concept and shows how to apply it to the learner's own project, with a worked example. |
| 499 | pro | Shows the fastest responsible route using AI tools, always with a free or existing fallback. |

Example, building a website that needs a backend: every tier is told a backend is needed.
Free and 99 get guidance and do the work themselves. 299 gets the concept explained and applied to their
project. 499 gets the fastest AI-assisted route.

## Rules

- Same accuracy at every level. Essential requirements are never hidden.
- The same rule applies in every branch (technology, business, creative). No per-branch content is needed.
- Memory is stored per learner, not per tier. An upgrade or downgrade never deletes it. Atlas reads the tier on
  every request, so an upgrade changes depth immediately and the project carries on.

## What changed

- `entitlements.ts`: the `memory` feature minimum tier is now `free`.
- `subscriptionCapabilities.ts`: free learners can store project memory. Roadmaps and milestones are unchanged.
- `capabilityLadder.ts` (new) and one wiring line in `atlas/index.ts`: ladder instruction for mentorship requests.
- `tiers.ts`: plan copy matches the above.

## Not changed

Prices, credit allowances, spending limits, payment collection, the closed-pilot access gate, the price record,
the Basic subscriber, the database and all migrations.

## Open decisions before public release

- When to open Free beyond the pilot (the closed-pilot gate), and the age and privacy safeguards required first.
- The global monthly spending cap and a provider-side hard limit.
- How long complimentary Pro access lasts for pilot learners.
- Whether Free should also persist roadmaps and milestones.

## Rollback

All changes are in one commit. `git revert <sha>` restores the previous behavior. No migration or data rollback.
