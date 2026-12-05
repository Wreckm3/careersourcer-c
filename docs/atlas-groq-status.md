# Atlas Groq integration: disabled work in progress

This branch contains a Groq chat-stream adapter, an isolated quota reservation
guard, and a fail-closed context trimming helper. It does not connect Groq to
the Atlas request handler. The handler still accepts only the existing OpenAI
model, and the Groq quota configuration defaults to disabled. Do not activate
this work in any environment that handles learner data.

The adapter expects `ATLAS_PROVIDER=groq`, `ATLAS_MODEL=openai/gpt-oss-120b`
and a server-only `GROQ_API_KEY`; these settings alone cannot activate it.
Existing OpenAI settings and the current request handler remain the rollback
path. No provider rate is seeded by this branch.

Before integrating or enabling generation, the remaining work includes:

- Verify the account's plan, limits, pricing, retention settings and legal
  eligibility for teenage learners with Groq and appropriate counsel.
- Implement and validate a conservative token counter for Groq's actual
  gpt-oss message serialization; the current helper refuses to count without
  an injected verified counter.
- Connect quota reservation, shared retry-after cooldown and settlement to
  the request handler, including reasoning-token accounting and interrupted
  streams, and verify the full path under concurrent load.
- Validate structured learning outputs and assessment integrity. Groq documents
  that strict structured outputs do not support streaming; the adapter's JSON
  object mode is not evidence of equivalent strict schema enforcement.
- Verify and configure provider pricing and limits independently of user
  credits. Test only with synthetic data and eligible operators.

References: [Groq model](https://console.groq.com/docs/model/openai/gpt-oss-120b),
[rate limits](https://console.groq.com/docs/rate-limits),
[structured outputs](https://console.groq.com/docs/structured-outputs),
[data handling](https://console.groq.com/docs/your-data), and
[services agreement](https://console.groq.com/docs/legal/services-agreement).
