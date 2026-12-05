import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { useLocation } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { supabaseWithLocalTypes as supabase } from "@/integrations/supabase/migrationClient";
import { AGE_ELIGIBILITY_UPDATED, parseAgeEligibility, shouldRequireAgeDeclaration, type AgeEligibilityStatus } from "@/lib/ageEligibility";

/** Covers existing accounts and every auth provider, including OAuth callbacks. */
export function AgeDeclarationGate({ children }: { children: ReactNode }) {
  const { user, loading: authLoading, signOut } = useAuth();
  const currentUserId = user?.id ?? null;
  const location = useLocation();
  const [state, setState] = useState<{ userId: string; status: AgeEligibilityStatus | "loading" | "error" } | null>(null);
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
    if (!currentUserId) { setState(null); return () => { active = false; }; }
    const userId = currentUserId;
    setState({ userId, status: "loading" });
    void Promise.resolve(supabase.rpc("get_age_eligibility")).then(({ data, error }) => {
      if (!active) return;
      const status = error ? null : parseAgeEligibility(data);
      setState({ userId, status: status ?? "error" });
    }).catch(() => { if (active) setState({ userId, status: "error" }); });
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
      const status = error ? null : parseAgeEligibility(data);
      if (!status || status === "unknown") {
        setMessage("We couldn't save that date. Check it and try again. If you already declared your age, contact support for a correction.");
        return;
      }
      setDateOfBirth("");
      setState({ userId, status });
    } catch {
      setMessage("We couldn't save your declaration. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const current = user && state?.userId === user.id ? state.status : "loading";
  const showGate = shouldRequireAgeDeclaration(authLoading, user?.id ?? null, current, location.pathname);

  return <>
    {!authLoading && !showGate && children}
    {authLoading && <main className="min-h-screen grid place-items-center" aria-label="Checking your account"><Loader2 className="h-5 w-5 animate-spin" /></main>}
    {showGate && <main className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-background px-6 py-12" aria-labelledby="age-declaration-title">
      <div className="w-full max-w-md space-y-5">
        {current === "loading" ? <div className="flex items-center gap-3"><Loader2 className="h-5 w-5 animate-spin" /><span>Checking your account…</span></div> : <>
          <h1 id="age-declaration-title" className="text-2xl font-bold">Your date of birth</h1>
          {current === "error" ? <>
            <p>We couldn't check your age declaration. Please try again.</p>
            <button type="button" onClick={refresh} className="rounded-xl bg-accent-blue px-4 py-3 font-semibold text-primary-foreground">Try again</button>
          </> : <>
            <p className="text-sm text-muted-foreground">We use your self-declared age to apply age restrictions.</p>
            <p className="text-xs text-muted-foreground">If you are under 18, we retain the date you turn 18 until the next eligibility check after your birthday; it can reveal your date of birth. For adults, we do not retain a date. Your declaration is not independently verified.</p>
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
