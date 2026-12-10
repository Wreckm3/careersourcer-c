import { createClient } from "npm:@supabase/supabase-js@2";
import { handleAtlasRequest } from "../supabase/functions/atlas/index.ts";

const requiredEnv = (key: string) => {
  const value = Deno.env.get(key);
  if (!value) throw new Error(`${key} is required for the local Atlas handler integration test`);
  return value;
};

const quote = (value: string) => `'${value.replaceAll("'", "''")}'`;

async function executeSql(sql: string): Promise<string> {
  const result = await new Deno.Command("psql", {
    args: ["-X", "-q", "-t", "-A", "-v", "ON_ERROR_STOP=1", "--dbname", requiredEnv("ATLAS_LOCAL_DB_URL"), "--command", sql],
    stdout: "piped",
    stderr: "piped",
  }).output();
  const stderr = new TextDecoder().decode(result.stderr);
  if (!result.success) throw new Error(`Local Atlas integration fixture SQL failed: ${stderr}`);
  return new TextDecoder().decode(result.stdout);
}

Deno.test({
  name: "Atlas request handler enforces Groq eligibility, closed pilot, dispatch, and settlement",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    const url = requiredEnv("SUPABASE_URL");
    const apiTarget = new URL(url);
    const databaseTarget = new URL(requiredEnv("ATLAS_LOCAL_DB_URL"));
    if (apiTarget.protocol !== "http:" ||
      !["localhost", "127.0.0.1", "::1"].includes(apiTarget.hostname) ||
      !["postgres:", "postgresql:"].includes(databaseTarget.protocol) ||
      !["localhost", "127.0.0.1", "::1"].includes(databaseTarget.hostname)) {
      throw new Error("Atlas handler integration tests require verified loopback Supabase and PostgreSQL targets");
    }
    const anonKey = requiredEnv("SUPABASE_ANON_KEY");
    const serviceKey = requiredEnv("SUPABASE_SERVICE_ROLE_KEY");
    const envKeys = [
      "SUPABASE_URL",
      "SUPABASE_ANON_KEY",
      "SUPABASE_SERVICE_ROLE_KEY",
      "ATLAS_PROVIDER",
      "ATLAS_MODEL",
      "GROQ_API_KEY",
      "OPENAI_API_KEY",
    ];
    const previousEnv = new Map(envKeys.map((key) => [key, Deno.env.get(key)]));
    const previousFetch = globalThis.fetch;
    const ids: Record<"grantor" | "beta" | "uninvited", string> = {
      grantor: crypto.randomUUID(),
      beta: crypto.randomUUID(),
      uninvited: crypto.randomUUID(),
    };
    const password = `Atlas-test-${crypto.randomUUID()}-only`;
    const emails = {
      grantor: `${ids.grantor}@example.test`,
      beta: `${ids.beta}@example.test`,
      uninvited: `${ids.uninvited}@example.test`,
    };
    const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
    const anon = createClient(url, anonKey, { auth: { persistSession: false } });
    const createdUserIds: string[] = [];
    let providerCalls = 0;
    let openaiCalls = 0;
    let openaiPreflights = 0;
    let openaiReservations = 0;
    let diagnoseReservation = false;
    let providerMode: "success" | "interrupted" | "rate_limit" = "success";
    let structuredMode: "complete" | "truncated" | "malformed_body" = "complete";
    const providerOutputCaps: number[] = [];

    globalThis.fetch = async (input, init) => {
      const requestUrl = input instanceof Request ? input.url : String(input);
      if (requestUrl.includes("/rpc/atlas_reserve_authorized_metered_request")) openaiReservations++;
      if (requestUrl === "https://api.openai.com/v1/responses/input_tokens") {
        openaiPreflights++;
        return Response.json({ object: "response.input_tokens", input_tokens: 32 });
      }
      if (requestUrl === "https://api.openai.com/v1/responses") {
        openaiCalls++;
        const frame = (value: unknown) => `data: ${JSON.stringify(value)}\n\n`;
        return new Response(frame({ type: "response.output_text.delta", delta: "Synthetic OpenAI response" }) +
          frame({ type: "response.completed", response: { id: "resp_synthetic_openai", model: "gpt-6-luna",
            service_tier: "default", instructions: "x".repeat(24_000),
            tool_usage: {
                  image_gen: { input_tokens: 0, output_tokens: 0, total_tokens: 0,
                    input_tokens_details: { image_tokens: 0, text_tokens: 0 },
                    output_tokens_details: { image_tokens: 0, text_tokens: 0 },
                    cached_tokens: 0, cached_tokens_details: { cached_image_tokens: 0, cached_text_tokens: 0 } },
                  web_search: { num_requests: 0 },
                },
            usage: { input_tokens: 32, output_tokens: 8, input_tokens_details: { cached_tokens: 0 } } } }) +
          "data: [DONE]\n\n", { headers: { "content-type": "text/event-stream" } });
      }
      if (requestUrl.startsWith("https://api.groq.com/")) {
        providerCalls++;
        const providerRequest = JSON.parse(String(init?.body)) as Record<string, unknown>;
        if (typeof providerRequest.max_completion_tokens !== "number") {
          throw new Error("Groq request omitted its server completion allowance");
        }
        providerOutputCaps.push(providerRequest.max_completion_tokens);
        if (providerMode === "rate_limit") {
          return new Response('{"error":{"code":"rate_limit"}}', {
            status: 429,
            headers: { "content-type": "application/json", "retry-after": "11" },
          });
        }
        if (providerMode === "interrupted") {
          return new Response(
            'data: {"id":"synthetic-interrupted-handler-id","model":"openai/gpt-oss-120b","choices":[{"index":0,"delta":{"content":"partial"},"finish_reason":null}]}\n\n',
            {
            headers: { "content-type": "text/event-stream" },
            },
          );
        }
        if (providerRequest.response_format) {
            if (structuredMode === "malformed_body") {
              return new Response('{"id":', { headers: { "content-type": "application/json" } });
            }
          const structured = {
            message: "A synthetic roadmap for testing.",
            roadmap: {
              schemaVersion: 1,
              title: "Synthetic learning roadmap",
              direction: "Practice a synthetic topic safely.",
              objectives: [{
                id: "synthetic-objective",
                title: "Learn a synthetic topic",
                description: "Build one small synthetic skill.",
                stages: [{
                  id: "synthetic-stage",
                  title: "Practice",
                  purpose: "Try a short exercise.",
                  milestone: { title: "Complete one exercise", criteria: "Explain the result." },
                  lessons: [{
                    id: "synthetic-lesson",
                    title: "First practice",
                    objective: "Explain the result.",
                    prerequisites: [],
                    resource: null,
                    exercise: "Try a synthetic example.",
                    mission: "Describe what happened.",
                    completionCriteria: "Give a clear explanation.",
                  }],
                }],
              }],
              currentObjectiveId: "synthetic-objective",
              nextAction: { title: "Try the example", description: "Use synthetic data only.", estimatedMinutes: 10 },
              recoveryHint: "Break the example into smaller steps.",
            },
          };
          return new Response(JSON.stringify({
            id: `synthetic-structured-handler-${providerCalls}`,
            model: "openai/gpt-oss-120b",
            choices: [{
              finish_reason: structuredMode === "truncated" ? "length" : "stop",
              message: { content: structuredMode === "truncated"
                ? JSON.stringify(structured).slice(0, -20)
                : JSON.stringify(structured) },
            }],
            usage: {
              prompt_tokens: 40,
              completion_tokens: 20,
              total_tokens: 60,
              prompt_tokens_details: { cached_tokens: 0 },
              completion_tokens_details: { reasoning_tokens: 3 },
            },
          }), { headers: { "content-type": "application/json" } });
        }
        const frame = (value: unknown) => `data: ${JSON.stringify(value)}\n\n`;
        const id = `synthetic-success-handler-${providerCalls}`;
        const body = frame({
          id,
          model: "openai/gpt-oss-120b",
          choices: [{ delta: { content: "Synthetic Atlas response" }, finish_reason: null }],
        }) + frame({
          id,
          model: "openai/gpt-oss-120b",
          choices: [{ delta: {}, finish_reason: "stop" }],
          x_groq: {
            usage: {
              prompt_tokens: 32,
              completion_tokens: 8,
              total_tokens: 40,
              prompt_tokens_details: { cached_tokens: 0 },
              completion_tokens_details: { reasoning_tokens: 3 },
            },
          },
        }) + "data: [DONE]\n\n";
        return new Response(body, { headers: { "content-type": "text/event-stream" } });
      }
      const response = await previousFetch(input, init);
      if (diagnoseReservation && requestUrl.includes("/rpc/atlas_reserve_groq_request")) {
        const result = await response.clone().json().catch(() => null);
        const reason = Array.isArray(result) ? result[0]?.reason : result?.reason;
        console.log("Synthetic Atlas reservation diagnostic:", reason ?? "no rejection reason");
      }
      return response;
    };

    const createUser = async (email: string) => {
      const { data, error } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
      });
      if (error || !data.user) throw error ?? new Error("Supabase did not create an integration user");
      createdUserIds.push(data.user.id);
      return data.user;
    };

    const signIn = async (email: string) => {
      const { data, error } = await anon.auth.signInWithPassword({ email, password });
      if (error || !data.session) throw error ?? new Error("Supabase did not issue an integration session");
      return data.session.access_token;
    };

    const readUsageRequest = async (userId: string, requestId: string) => {
      const row = (await executeSql(`
        SELECT jsonb_build_object(
          'status', request.status,
          'input_tokens', request.input_tokens,
          'output_tokens', request.output_tokens,
          'reasoning_tokens', request.reasoning_tokens,
          'provider_response_id', snapshot.provider_response_id,
          'output_token_ceiling', snapshot.output_token_ceiling,
          'reserved_tokens', (SELECT reserved_tokens FROM public.atlas_groq_rate_reservations
            WHERE request_uuid=request.id)
        )::text
        FROM public.atlas_usage_requests AS request
        JOIN public.atlas_metering_snapshots AS snapshot ON snapshot.request_uuid=request.id
        WHERE request.user_id=${quote(userId)} AND request.request_id=${quote(requestId)};
      `)).trim();
      return row ? JSON.parse(row) as {
        status: string;
        input_tokens: number;
        output_tokens: number;
        reasoning_tokens: number | null;
        provider_response_id: string | null;
        output_token_ceiling: number;
        reserved_tokens: number;
      } : null;
    };

    const readRateUsage = async (userId: string) => Number((await executeSql(`
      SELECT COALESCE(request_count, 0)
      FROM public.atlas_request_windows
      WHERE user_id=${quote(userId)};
    `)).trim() || "0");

    const readStudyFlowState = async () => {
      const row = (await executeSql(`
        SELECT jsonb_build_object(
          'status', status, 'revision', revision, 'proposal_id', proposal_id,
          'proposed_roadmap', proposed_roadmap, 'active_roadmap', active_roadmap
        )::text
        FROM public.atlas_studyflows
        WHERE user_id=${quote(ids.beta)} AND branch_id='synthetic-path';
      `)).trim();
      return row ? JSON.parse(row) as Record<string, unknown> : null;
    };

    const request = (
      accessToken: string,
      requestId: string,
      extraBody: Record<string, unknown> = {},
    ) => handleAtlasRequest(new Request(
      `${url}/functions/v1/atlas`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          requestId,
          messages: [{ role: "user", content: "Explain a synthetic learning topic." }],
          ...extraBody,
        }),
      },
    ));

    try {
      for (const [key, value] of Object.entries({
        SUPABASE_URL: url,
        SUPABASE_ANON_KEY: anonKey,
        SUPABASE_SERVICE_ROLE_KEY: serviceKey,
        ATLAS_PROVIDER: "groq",
        ATLAS_MODEL: "openai/gpt-oss-120b",
        GROQ_API_KEY: "synthetic-not-a-secret",
      })) Deno.env.set(key, value);

      const createdUsers = await Promise.all(Object.values(emails).map(createUser));
      ids.grantor = createdUsers[0].id;
      ids.beta = createdUsers[1].id;
      ids.uninvited = createdUsers[2].id;
      const betaToken = await signIn(emails.beta);
      const uninvitedToken = await signIn(emails.uninvited);
      await executeSql(`
        INSERT INTO public.atlas_beta_access(user_id,granted_by,expires_at,credit_allowance)
          VALUES (${quote(ids.beta)},${quote(ids.grantor)},now()+interval '30 days',1000);
        INSERT INTO eligibility_private.age_declarations(user_id,status)
          VALUES (${quote(ids.beta)},'adult'), (${quote(ids.uninvited)},'adult');
        INSERT INTO eligibility_private.account_reviews(user_id,age_band,decision,reviewed_at,valid_until,evidence_ref)
          VALUES (${quote(ids.beta)},'adult_18_plus','approved',now(),now()+interval '1 day','synthetic-handler-test');
        INSERT INTO public.atlas_verified_metering_rates(model,input_rate,cached_rate,output_rate,input_token_ceiling,verified_until,source)
          VALUES ('openai/gpt-oss-120b',1000000,500000,1000000,131072,now()+interval '1 day','synthetic handler integration fixture')
          ON CONFLICT (model) DO UPDATE SET input_rate=EXCLUDED.input_rate,cached_rate=EXCLUDED.cached_rate,
            output_rate=EXCLUDED.output_rate,input_token_ceiling=EXCLUDED.input_token_ceiling,
            verified_until=EXCLUDED.verified_until,source=EXCLUDED.source;
        INSERT INTO public.atlas_verified_metering_rates(model,input_rate,cached_rate,output_rate,input_token_ceiling,verified_until,source)
          VALUES ('gpt-6-luna',1000000,500000,1000000,16000,now()+interval '1 day','synthetic openai handler fixture')
          ON CONFLICT (model) DO UPDATE SET input_rate=EXCLUDED.input_rate,cached_rate=EXCLUDED.cached_rate,
            output_rate=EXCLUDED.output_rate,input_token_ceiling=EXCLUDED.input_token_ceiling,
            verified_until=EXCLUDED.verified_until,source=EXCLUDED.source;
        UPDATE public.atlas_groq_limit_config SET enabled=true,compliance_enabled=true,
          provider_terms_reviewed_at=now(),provider_terms_evidence_ref='synthetic-handler-terms',
          retention_reviewed_at=now(),retention_evidence_ref='synthetic-handler-retention',
          verified_adult_policy_reviewed_at=now(),verified_adult_policy_evidence_ref='synthetic-handler-adult',
          cooldown_until=NULL,account_requests_per_minute=4,
          account_tokens_per_minute=5500 WHERE id=1;
        UPDATE public.atlas_beta_pilot_settings SET closed_pilot=false WHERE setting_id='atlas';
        UPDATE public.atlas_financial_controls
          SET emergency_shutdown=false,individual_daily_budget_micro_kes=10000000 WHERE id=1;
      `);

      Deno.env.set("ATLAS_PROVIDER", "openai");
      Deno.env.set("ATLAS_MODEL", "gpt-6-luna");
      Deno.env.set("OPENAI_API_KEY", "synthetic-not-a-secret");
      const openaiRequestId = crypto.randomUUID();
      const openaiResponse = await request(betaToken, openaiRequestId);
      const openaiText = await openaiResponse.text();
      const openaiUsage = await readUsageRequest(ids.beta, openaiRequestId);
      if (!openaiResponse.ok || !openaiText.includes("Synthetic OpenAI response") ||
        openaiReservations !== 1 || openaiPreflights !== 1 || openaiCalls !== 1 ||
        openaiUsage?.status !== "settled" || openaiUsage.input_tokens !== 32 || openaiUsage.output_tokens !== 8) {
        throw new Error(`OpenAI request failed its one-reservation-to-dispatch and settlement path: ${openaiResponse.status}`);
      }
      const openaiReplay = await request(betaToken, openaiRequestId);
      if (openaiReplay.status !== 409 || openaiReservations !== 1 || openaiPreflights !== 1 || openaiCalls !== 1) {
        throw new Error("A genuine duplicate OpenAI operation was reserved or dispatched again");
      }
      Deno.env.set("ATLAS_PROVIDER", "groq");
      Deno.env.set("ATLAS_MODEL", "openai/gpt-oss-120b");
      await executeSql(`UPDATE public.atlas_request_windows
        SET window_started_at=clock_timestamp()-interval '2 minutes' WHERE user_id=${quote(ids.beta)};`);

      const successRequestId = crypto.randomUUID();
      const success = await request(betaToken, successRequestId);
      if (!success.ok) throw new Error(`Eligible beta request failed: ${success.status} ${await success.text()}`);
      const normalized = await success.text();
      if (!normalized.includes("Synthetic Atlas response") || !normalized.includes('"reasoning_tokens":3')) {
        throw new Error("The handler did not return normalized Groq output and reasoning usage");
      }
      const settled = await readUsageRequest(ids.beta, successRequestId);
      if (settled?.status !== "settled" || settled.reasoning_tokens !== 3 ||
        settled.output_tokens !== 8 || settled.output_token_ceiling !== 700 ||
        settled.reserved_tokens <= settled.output_token_ceiling ||
        settled.provider_response_id !== "synthetic-success-handler-1" ||
        providerOutputCaps[0] !== 700) {
        throw new Error("The handler did not settle verified Groq usage correctly");
      }
      const callsAfterSuccess = providerCalls;

      const duplicate = await request(betaToken, successRequestId);
      if (duplicate.status !== 409 || providerCalls !== callsAfterSuccess) {
        throw new Error("A repeated request ID reached Groq instead of being rejected");
      }
      const changedPayload = await request(betaToken, successRequestId, {
        messages: [{ role: "user", content: "A different synthetic request." }],
      });
      if (changedPayload.status !== 409 || providerCalls !== callsAfterSuccess ||
        !(await changedPayload.text()).includes("different content")) {
        throw new Error("A request identity was reused for a different payload");
      }
      const ownClient = createClient(url, anonKey, { global: { headers: { Authorization: `Bearer ${betaToken}` } } });
      const ownStatus = await ownClient.rpc("atlas_my_operation", { _operation_id: successRequestId });
      if (ownStatus.error || ownStatus.data?.[0]?.accounting_status !== "settled") {
        throw new Error("The completed request was not visible to its authenticated owner");
      }
      const otherClient = createClient(url, anonKey, { global: { headers: { Authorization: `Bearer ${uninvitedToken}` } } });
      const otherStatus = await otherClient.rpc("atlas_my_operation", { _operation_id: successRequestId });
      if (otherStatus.error || otherStatus.data?.length !== 0) {
        throw new Error("Another account could access a request status");
      }

      // With the first reservation still in the rolling minute, a second
      // request must receive a clear pre-dispatch capacity response.
      await executeSql(`UPDATE public.atlas_groq_limit_config SET requests_per_minute=1 WHERE id=1;`);
      const full = await request(betaToken, crypto.randomUUID());
      const fullText = await full.text();
      if (full.status !== 429 || !fullText.includes("not sent") || providerCalls !== callsAfterSuccess) {
        throw new Error(`Atlas did not explain that a capacity-limited request was not sent: ${full.status}`);
      }
      await executeSql(`UPDATE public.atlas_groq_limit_config SET requests_per_minute=28 WHERE id=1;`);

      await executeSql(`UPDATE public.atlas_groq_rate_reservations
          SET created_at=clock_timestamp()-interval '2 minutes';
        UPDATE public.atlas_request_windows
          SET window_started_at=clock_timestamp()-interval '2 minutes'
          WHERE user_id=${quote(ids.beta)};
        INSERT INTO public.user_progress(user_id,selected_path)
          VALUES (${quote(ids.beta)},'synthetic-path')
          ON CONFLICT (user_id) DO UPDATE SET selected_path=EXCLUDED.selected_path;`);
      const structuredRequestId = crypto.randomUUID();
      const structuredResponse = await request(betaToken, structuredRequestId, {
        studyFlowOperation: "generate",
        studyFlowInstruction: "Create a short roadmap for a synthetic learning topic.",
        messages: [{
          role: "user",
          content: "Create a short roadmap for a synthetic learning topic.",
        }],
      });
      if (!structuredResponse.ok) {
        throw new Error(`Strict StudyFlow handler request failed: ${structuredResponse.status} ${await structuredResponse.text()}`);
      }
      const structuredResult = await structuredResponse.json();
      if (structuredResult.proposal?.title !== "Synthetic learning roadmap") {
        throw new Error("The handler did not validate and persist the strict structured StudyFlow response");
      }
      const structuredUsage = await readUsageRequest(ids.beta, structuredRequestId);
      if (structuredUsage?.status !== "settled" || structuredUsage.output_token_ceiling !== 2000 ||
        structuredUsage.output_tokens !== 20 || structuredUsage.reasoning_tokens !== 3 ||
        structuredUsage.reserved_tokens <= structuredUsage.output_token_ceiling ||
        providerOutputCaps.at(-1) !== 2000) {
        throw new Error("Roadmap generation did not reserve and meter its 2,000-token completion allowance");
      }

      await executeSql(`UPDATE public.atlas_groq_rate_reservations
          SET created_at=clock_timestamp()-interval '2 minutes';
        UPDATE public.atlas_request_windows
          SET window_started_at=clock_timestamp()-interval '2 minutes'
          WHERE user_id=${quote(ids.beta)};`);
      const curriculumRequestId = crypto.randomUUID();
      const curriculum = await request(betaToken, curriculumRequestId, {
        feature: "mentorship",
        lessonContext: {
          skillLevel: "beginner",
          categoryId: "synthetic-category",
          branchId: "synthetic-path",
          lessonId: "synthetic-lesson",
          mission: "Explain a synthetic learning topic.",
          missionCompleted: false,
          toolsLearned: [],
          projectCompleted: null,
          progress: {
            lessonIndex: 0,
            totalLessons: 1,
            completedInBranch: 0,
            percentBranch: 0,
            streakCurrent: 0,
          },
          nextMission: null,
        },
      });
      if (!curriculum.ok) throw new Error(`Curriculum guidance failed: ${curriculum.status} ${await curriculum.text()}`);
      await curriculum.text();
      const curriculumUsage = await readUsageRequest(ids.beta, curriculumRequestId);
      if (curriculumUsage?.status !== "settled" || curriculumUsage.output_token_ceiling !== 1000 ||
        providerOutputCaps.at(-1) !== 1000) {
        throw new Error("Curriculum guidance did not use its 1,000-token completion allowance");
      }

      const savedStudyFlow = await readStudyFlowState();
      await executeSql(`UPDATE public.atlas_groq_rate_reservations
          SET created_at=clock_timestamp()-interval '2 minutes';
        UPDATE public.atlas_request_windows
          SET window_started_at=clock_timestamp()-interval '2 minutes'
          WHERE user_id=${quote(ids.beta)};`);
      structuredMode = "truncated";
      const truncatedRequestId = crypto.randomUUID();
      const callsBeforeTruncated = providerCalls;
      const truncated = await request(betaToken, truncatedRequestId, {
        studyFlowOperation: "generate",
        studyFlowInstruction: "Create a short roadmap for a synthetic learning topic.",
        messages: [{ role: "user", content: "Create a short roadmap for a synthetic learning topic." }],
      });
      const truncatedBody = await truncated.text();
      const truncatedUsage = await readUsageRequest(ids.beta, truncatedRequestId);
      if (truncated.status !== 502 || !truncatedBody.includes("saved learning work is unchanged") ||
        providerCalls !== callsBeforeTruncated + 1 || truncatedUsage?.status !== "settled" ||
        truncatedUsage.output_token_ceiling !== 2000 || truncatedUsage.reasoning_tokens !== 3 ||
        JSON.stringify(await readStudyFlowState()) !== JSON.stringify(savedStudyFlow)) {
        throw new Error("A truncated StudyFlow response was saved, retried, or not metered at its bounded allowance");
      }
      const truncatedReplay = await request(betaToken, truncatedRequestId, {
        studyFlowOperation: "generate",
        studyFlowInstruction: "Create a short roadmap for a synthetic learning topic.",
        messages: [{ role: "user", content: "Create a short roadmap for a synthetic learning topic." }],
      });
      if (truncatedReplay.status !== 409 || providerCalls !== callsBeforeTruncated + 1) {
        throw new Error("The truncated StudyFlow request was automatically or repeatedly dispatched");
      }
      structuredMode = "complete";

      await executeSql(`UPDATE public.atlas_beta_pilot_settings SET closed_pilot=true WHERE setting_id='atlas';`);
      await executeSql(`UPDATE public.atlas_groq_rate_reservations
        SET created_at=clock_timestamp()-interval '2 minutes';`);
      const approvedClosedPilot = await request(betaToken, crypto.randomUUID());
      if (!approvedClosedPilot.ok || !(await approvedClosedPilot.text()).includes("Synthetic Atlas response")) {
        throw new Error("An approved beta tester could not use Atlas during closed-pilot mode");
      }
      const callsBeforeBlocked = providerCalls;
      const blocked = await request(uninvitedToken, crypto.randomUUID());
      if (blocked.status !== 403 || providerCalls !== callsBeforeBlocked || !(await blocked.text()).includes("closed-pilot")) {
        throw new Error("Closed-pilot mode did not block an uninvited free account before provider dispatch");
      }

      await executeSql(`UPDATE public.atlas_beta_pilot_settings SET closed_pilot=false WHERE setting_id='atlas';
        DELETE FROM eligibility_private.account_reviews WHERE user_id=${quote(ids.beta)};
        UPDATE eligibility_private.age_declarations SET status='teen_13_17',
          adult_eligible_on=(now() AT TIME ZONE 'UTC')::date + 30 WHERE user_id=${quote(ids.beta)};`);
      const rateBeforeTeenBlock = await readRateUsage(ids.beta);
      const underage = await request(betaToken, crypto.randomUUID());
      if (underage.status !== 403 || providerCalls !== callsBeforeBlocked ||
        !(await underage.text()).includes("GUARDIAN_CONSENT_REQUIRED") ||
        await readRateUsage(ids.beta) !== rateBeforeTeenBlock) {
        throw new Error("A teen without verified guardian consent bypassed account eligibility");
      }

      await executeSql(`DELETE FROM eligibility_private.age_declarations WHERE user_id=${quote(ids.beta)};`);
      const rateBeforeUnknownBlock = await readRateUsage(ids.beta);
      const unknownAge = await request(betaToken, crypto.randomUUID());
      if (unknownAge.status !== 403 || providerCalls !== callsBeforeBlocked ||
        !(await unknownAge.text()).includes("AGE_DECLARATION_REQUIRED") ||
        await readRateUsage(ids.beta) !== rateBeforeUnknownBlock) {
        throw new Error("An unknown age bypassed provider eligibility");
      }

      await executeSql(`INSERT INTO eligibility_private.age_declarations(user_id,status)
        VALUES (${quote(ids.beta)},'adult');`);
      const rateBeforeAssuranceBlock = await readRateUsage(ids.beta);
      const missingAssurance = await request(betaToken, crypto.randomUUID());
      if (missingAssurance.status !== 403 || providerCalls !== callsBeforeBlocked ||
        !(await missingAssurance.text()).includes("INDEPENDENT_ADULT_ASSURANCE_REQUIRED") ||
        await readRateUsage(ids.beta) !== rateBeforeAssuranceBlock) {
        throw new Error("An adult declaration without independent assurance reached the provider or rate limiter");
      }

      await executeSql(`INSERT INTO eligibility_private.account_reviews(user_id,age_band,decision,reviewed_at,valid_until,evidence_ref)
        VALUES (${quote(ids.beta)},'adult_18_plus','approved',now(),now()+interval '1 day','synthetic-handler-restored');
        UPDATE public.atlas_financial_controls SET emergency_shutdown=true WHERE id=1;`);
      const shutdown = await request(betaToken, crypto.randomUUID());
      if (shutdown.status !== 503 || providerCalls !== callsBeforeBlocked) {
        throw new Error("The emergency shutdown did not block provider dispatch");
      }

      await executeSql(`UPDATE public.atlas_financial_controls SET emergency_shutdown=false WHERE id=1;`);
      await executeSql(`UPDATE public.atlas_groq_rate_reservations
        SET created_at=clock_timestamp()-interval '2 minutes';`);
      providerMode = "interrupted";
      const interruptedId = crypto.randomUUID();
      const interrupted = await request(betaToken, interruptedId);
      try {
        await interrupted.text();
      } catch {
        // The upstream interruption is expected; settlement must still finish.
      }
      const uncertain = await readUsageRequest(ids.beta, interruptedId);
      if (uncertain?.status !== "uncertain" ||
        uncertain.provider_response_id !== "synthetic-interrupted-handler-id") {
        throw new Error("An interrupted stream was not held for response-ID reconciliation");
      }

      // A crashed or interrupted worker leaves the durable circuit held. A
      // second handler must not reach Groq until an operator recovers it.
      const callsAfterInterrupt = providerCalls;
      const whileHeld = await request(betaToken, crypto.randomUUID());
      if (whileHeld.ok || providerCalls !== callsAfterInterrupt) {
        throw new Error("An interrupted worker did not block a second dispatch");
      }
      // Fixture-only recovery in the loopback database. Production recovery
      // requires the guarded operator procedure and fencing stale workers.
      await executeSql(`UPDATE public.atlas_groq_dispatch_latch
        SET request_uuid=NULL, lease=NULL, acquired_at=NULL WHERE id=1;`);

      await executeSql(`UPDATE public.atlas_groq_rate_reservations
        SET created_at=clock_timestamp()-interval '2 minutes';
        UPDATE public.atlas_request_windows SET window_started_at=clock_timestamp()-interval '2 minutes'
        WHERE user_id=${quote(ids.beta)};`);
      providerMode = "rate_limit";
      diagnoseReservation = true;
      const limited = await request(betaToken, crypto.randomUUID());
      diagnoseReservation = false;
      const limitedRetryAfter = limited.headers.get("retry-after");
      const limitedBody = await limited.text();
      if (limited.status !== 429 || limitedRetryAfter !== "11") {
        throw new Error(`The handler did not preserve the provider's shared retry-after cooldown: ${limited.status}, ${limitedRetryAfter}, ${limitedBody}`);
      }
      const callsAfterLimit = providerCalls;
      const cooled = await request(betaToken, crypto.randomUUID());
      const cooledRetryAfter = Number(cooled.headers.get("retry-after"));
      if (cooled.status !== 429 || !Number.isSafeInteger(cooledRetryAfter) ||
        cooledRetryAfter < 1 || cooledRetryAfter > 11 || providerCalls !== callsAfterLimit) {
        throw new Error(`The shared provider cooldown did not prevent the next dispatch: status=${cooled.status}, retry-after=${cooledRetryAfter}, calls=${providerCalls - callsAfterLimit}`);
      }

      // Start a new synthetic limiter window so this independent check reaches
      // provider configuration even after the earlier security scenarios.
      await executeSql(`UPDATE public.atlas_request_windows
        SET window_started_at=clock_timestamp()-interval '2 minutes' WHERE user_id=${quote(ids.beta)};`);
      Deno.env.delete("GROQ_API_KEY");
      const missingSecret = await request(betaToken, crypto.randomUUID());
      if (missingSecret.status !== 503 || providerCalls !== callsAfterLimit) {
        throw new Error(`The handler did not fail closed when the provider secret was missing: ${missingSecret.status}`);
      }

      Deno.env.set("GROQ_API_KEY", "synthetic-not-a-secret");
      providerMode = "success";
      structuredMode = "malformed_body";
      await executeSql(`UPDATE public.atlas_groq_limit_config SET cooldown_until=NULL WHERE id=1;
        UPDATE public.atlas_groq_rate_reservations
          SET created_at=clock_timestamp()-interval '2 minutes';
        UPDATE public.atlas_request_windows
          SET window_started_at=clock_timestamp()-interval '2 minutes'
          WHERE user_id=${quote(ids.beta)};`);
      const stateBeforeMalformed = await readStudyFlowState();
      const malformedRequestId = crypto.randomUUID();
      const callsBeforeMalformed = providerCalls;
      const malformed = await request(betaToken, malformedRequestId, {
        studyFlowOperation: "generate",
        studyFlowInstruction: "Create a short roadmap for a synthetic learning topic.",
        messages: [{ role: "user", content: "Create a short roadmap for a synthetic learning topic." }],
      });
      const malformedText = await malformed.text();
      const malformedUsage = await readUsageRequest(ids.beta, malformedRequestId);
      if (malformed.status !== 502 || !malformedText.includes("saved learning work is unchanged") ||
        providerCalls !== callsBeforeMalformed + 1 || malformedUsage?.status !== "uncertain" ||
        malformedUsage.output_token_ceiling !== 2000 || malformedUsage.provider_response_id !== null ||
        JSON.stringify(await readStudyFlowState()) !== JSON.stringify(stateBeforeMalformed)) {
        throw new Error("An unreadable structured provider response was not held uncertain or changed saved learning work");
      }
      const malformedReplay = await request(betaToken, malformedRequestId, {
        studyFlowOperation: "generate",
        studyFlowInstruction: "Create a short roadmap for a synthetic learning topic.",
        messages: [{ role: "user", content: "Create a short roadmap for a synthetic learning topic." }],
      });
      if (malformedReplay.status !== 409 || providerCalls !== callsBeforeMalformed + 1) {
        throw new Error("An uncertain structured request was automatically or repeatedly dispatched");
      }
    } finally {
      globalThis.fetch = previousFetch;
      for (const [key, value] of previousEnv) {
        if (value === undefined) Deno.env.delete(key);
        else Deno.env.set(key, value);
      }
      await executeSql(`
        UPDATE public.atlas_groq_limit_config SET enabled=false,compliance_enabled=false,
          provider_terms_reviewed_at=NULL,provider_terms_evidence_ref=NULL,
          retention_reviewed_at=NULL,retention_evidence_ref=NULL,
          verified_adult_policy_reviewed_at=NULL,verified_adult_policy_evidence_ref=NULL,
          cooldown_until=NULL,requests_per_minute=28,requests_per_day=950,
          tokens_per_minute=7500,tokens_per_day=190000,account_requests_per_minute=4,
          account_requests_per_day=200,account_tokens_per_minute=2000,account_tokens_per_day=30000
          WHERE id=1;
        UPDATE public.atlas_beta_pilot_settings SET closed_pilot=false,updated_by=NULL WHERE setting_id='atlas';
        UPDATE public.atlas_financial_controls
          SET emergency_shutdown=false,global_daily_budget_micro_kes=2500000000,
          individual_daily_budget_micro_kes=250000 WHERE id=1;
        DELETE FROM public.atlas_verified_metering_rates WHERE model='openai/gpt-oss-120b'
          AND source='synthetic handler integration fixture';
        DELETE FROM public.atlas_verified_metering_rates WHERE model='gpt-6-luna'
          AND source='synthetic openai handler fixture';
        DELETE FROM public.atlas_groq_rate_reservations
          WHERE request_uuid IN (SELECT id FROM public.atlas_usage_requests
            WHERE user_id IN (${createdUserIds.length
              ? createdUserIds.map(quote).join(",")
              : Object.values(ids).map(quote).join(",")}));
        UPDATE public.atlas_groq_dispatch_latch SET request_uuid=NULL,lease=NULL,acquired_at=NULL WHERE id=1;
        DELETE FROM public.atlas_groq_dispatch_attempts WHERE request_uuid IN
          (SELECT id FROM public.atlas_usage_requests WHERE user_id IN (${createdUserIds.length
            ? createdUserIds.map(quote).join(",")
            : Object.values(ids).map(quote).join(",")}));
        DELETE FROM public.atlas_beta_access WHERE user_id IN (${createdUserIds.length
          ? createdUserIds.map(quote).join(",")
          : Object.values(ids).map(quote).join(",")});
        DELETE FROM eligibility_private.account_reviews WHERE user_id IN (${createdUserIds.length
          ? createdUserIds.map(quote).join(",")
          : Object.values(ids).map(quote).join(",")});
        DELETE FROM eligibility_private.age_declarations WHERE user_id IN (${createdUserIds.length
          ? createdUserIds.map(quote).join(",")
          : Object.values(ids).map(quote).join(",")});
        DELETE FROM auth.users WHERE id IN (${createdUserIds.length
          ? createdUserIds.map(quote).join(",")
          : Object.values(ids).map(quote).join(",")});
      `);
      await admin.auth.signOut();
      await anon.auth.signOut();
    }
  },
});
