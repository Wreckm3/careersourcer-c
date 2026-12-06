import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { useLocation } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { supabaseWithLocalTypes as supabase } from "@/integrations/supabase/migrationClient";
import {
  AGE_ELIGIBILITY_UPDATED,
  parseAccountOnboardingStatus,
  parseAgeEligibility,
  shouldRequireAgeDeclaration,
  type AccountOnboardingStatus,
  type AgeEligibilityStatus,
} from "@/lib/ageEligibility";

type GateStatus = AccountOnboardingStatus | "loading" | "error";
type GateState = { userId: string; age: AgeEligibilityStatus; onboarding: GateStatus };

/** Covers existing accounts and every auth provider, including OAuth callbacks. */
export function AgeDeclarationGate({ children }: { children: ReactNode }) {
  const { user, loading: authLoading, signOut } = useAuth();
  const currentUserId = user?.id ?? null;
  const location = useLocation();
  const [state, setState] = useState<GateState | null>(null);
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision((value) => value + 1), []);

  useEffect(() => {
    window.addEventListener(AGE_ELIGIBILITY_UPDATED, refresh);
    return () => window.removeEventListener(AGE_ELIGIBILITY_UPDATED, refresh);
  }, [refresh]);

  useEffect(() => {
    let active = true;
    setDateOfBirth("");
    setMessage("");
    if (!currentUserId) {
      setState(null);
      return () => { active = false; };
    }
    const userId = currentUserId;
    setState({ userId, age: "unknown", onboarding: "loading" });
    void Promise.resolve(supabase.rpc("get_age_eligibility")).then(({ data, error }) => {
      if (!active) return;
      const age = error ? null : parseAgeEligibility(data);
      const onboarding = error ? null : parseAccountOnboardingStatus(data);
      setState(age && onboarding
        ? { userId, age, onboarding }
        : { userId, age: "unknown", onboarding: "error" });
    }).catch(() => {
      if (active) setState({ userId, age: "unknown", onboarding: "error" });
    });
    return () => { active = false; };
  }, [currentUserId, revision]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user || !dateOfBirth || submitting) return;
    const userId = user.id;
    setSubmitting(true);
    setMessage("");
    try {
      const { data, error } = await supabase.rpc("declare_age_eligibility", { _date_of_birth: dateOfBirth });
      const age = error ? null : parseAgeEligibility(data);
      const onboarding = error ? null : parseAccountOnboardingStatus(data);
      if (!age || !onboarding || age === "unknown") {
        setMessage("We couldn't save that date. Check it and try again. If you already declared your age, contact support for a correction.");
        return;
      }
      setDateOfBirth("");
      setState({ userId, age, onboarding });
    } catch {
      setMessage("We couldn't save your declaration. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const onboarding = user && state?.userId === user.id ? state.onboarding : "loading";
  const showGate = shouldRequireAgeDeclaration(authLoading, user?.id ?? null, onboarding, location.pathname);

  return <>
    {!authLoading && !showGate && children}
    {authLoading && <main className="min-h-screen grid place-items-center" aria-label="Checking your account"><Loader2 className="h-5 w-5 animate-spin" /></main>}
    {showGate && <main className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-background px-6 py-12" aria-labelledby="age-declaration-title">
      <div className="w-full max-w-md space-y-5">
        {onboarding === "loading" ? <div className="flex items-center gap-3"><Loader2 className="h-5 w-5 animate-spin" /><span>Checking your account…</span></div> : <>
          <h1 id="age-declaration-title" className="text-2xl font-bold">
            {onboarding === "minimum_age_not_met"
              ? "CareerSourcer is available from age 13"
              : onboarding === "teen_guardian_consent_required"
              ? "Parent or guardian consent required"
              : onboarding === "additional_verification_required"
              ? "Additional age assurance required"
              : "Your date of birth"}
          </h1>
          {onboarding === "error" ? <>
            <p>We couldn't check your eligibility. Please try again.</p>
            <button type="button" onClick={refresh} className="rounded-xl bg-accent-blue px-4 py-3 font-semibold text-primary-foreground">Try again</button>
          </> : onboarding === "minimum_age_not_met" ? <>
            <p className="text-sm text-muted-foreground">This account cannot continue until the 13+ minimum and any applicable age-safety requirements are met.</p>
            <p className="text-xs text-muted-foreground">A different date cannot be entered to bypass this restriction. If this outcome is incorrect, contact support; do not send identity documents through this page.</p>
            <button type="button" onClick={refresh} className="rounded-xl border border-border px-4 py-3 text-sm font-semibold">Check again</button>
          </> : onboarding === "teen_guardian_consent_required" ? <>
            <p className="text-sm text-muted-foreground">For learners aged 13–17, we need verified parent or guardian authority and consent before account onboarding can continue.</p>
            <p className="text-xs text-muted-foreground">Please contact support for the approved consent process. Do not upload identification documents here.</p>
            <button type="button" onClick={refresh} className="rounded-xl border border-border px-4 py-3 text-sm font-semibold">Check again</button>
          </> : onboarding === "additional_verification_required" ? <>
            <p className="text-sm text-muted-foreground">We need to resolve an age-assurance uncertainty or conflict before account onboarding can continue.</p>
            <p className="text-xs text-muted-foreground">Contact support for the approved process. Do not upload identity documents through this page.</p>
            <button type="button" onClick={refresh} className="rounded-xl border border-border px-4 py-3 text-sm font-semibold">Check again</button>
          </> : <>
            <p className="text-sm text-muted-foreground">We use your self-declared age to apply the 13+ minimum and age-appropriate safeguards.</p>
            <p className="text-xs text-muted-foreground">For under-18s, we retain the date you turn 18 until the next eligibility check after your birthday; it can reveal your date of birth. For adults, we do not retain a date. Your declaration is not independently verified and cannot by itself authorize an adult-only AI provider.</p>
            <form onSubmit={submit} className="space-y-4">
              <label htmlFor="age-date-of-birth" className="block text-sm font-medium">Date of birth</label>
              <input id="age-date-of-birth" type="date" autoComplete="bday" value={dateOfBirth} onChange={(event) => setDateOfBirth(event.target.value)} required className="w-full rounded-xl border border-border bg-input-background px-4 py-3 text-foreground" />
              {message && <p role="alert" className="text-sm text-destructive">{message}</p>}
              <button disabled={submitting} className="w-full rounded-xl bg-accent-blue px-4 py-3 font-semibold text-primary-foreground disabled:opacity-60">{submitting ? "Saving…" : "Continue"}</button>
            </form>
            <p className="text-xs text-muted-foreground">If your declaration is incorrect, contact support to request a correction.</p>
          </>}
          <button type="button" onClick={() => void signOut()} className="text-sm text-muted-foreground underline">Sign out</button>
        </>}
      </div>
    </main>}
  </>;
}
