import { useEffect, useState } from "react";
import { supabaseWithLocalTypes as supabase } from "@/integrations/supabase/migrationClient";
import { toast } from "sonner";

const actions = [
  { kind: "access_export", label: "Request a copy of my data" },
  { kind: "account_deletion", label: "Request account deletion" },
  { kind: "atlas_memory_removal", label: "Request Atlas memory removal" },
  { kind: "correction", label: "Request a correction" },
  { kind: "restriction_objection", label: "Request restriction or object to processing" },
] as const;

type RequestRow = { id: string; kind: string; status: string; created_at: string };
type Kind = (typeof actions)[number]["kind"];

// Mount with the current user ID as key, to discard data on account switches.
export function PrivacyRequests({ userId }: { userId: string }) {
  const [enabled, setEnabled] = useState(false);
  const [rows, setRows] = useState<RequestRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [selected, setSelected] = useState<Kind>("access_export");
  const [confirmed, setConfirmed] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    void Promise.all([
      supabase.from("privacy_request_settings").select("enabled").eq("id", true).single(),
      supabase.from("privacy_requests").select("id,kind,status,created_at").eq("user_id", userId).order("created_at", { ascending: false }).limit(50),
    ]).then(([settings, requests]) => {
      if (!active) return;
      setFailed(Boolean(settings.error || requests.error));
      setEnabled(settings.data?.enabled === true && !settings.error && !requests.error);
      setRows(requests.data ?? []);
      setLoading(false);
    }).catch(() => {
      if (active) { setFailed(true); setEnabled(false); setLoading(false); }
    });
    return () => { active = false; };
  }, [userId, revision]);

  const duplicate = rows.some(row => row.kind === selected && (row.status === "requested" || row.status === "processing"));
  const submit = async () => {
    if (!enabled || loading || submitting || duplicate || !confirmed) return;
    setSubmitting(true);
    try {
      const { data: auth, error: authError } = await supabase.auth.getUser();
      if (authError || auth.user?.id !== userId) throw new Error("Account changed");
      const { error } = await supabase.from("privacy_requests").insert({ kind: selected });
      if (error) {
        toast.error(error.code === "23505" ? "You already have an open request of this type." : "Couldn't submit the request. Please try again later.");
      } else {
        toast.success("Request recorded. It still needs to be reviewed.");
      }
      setConfirmed(false);
      setLoading(true);
      setRevision(value => value + 1);
    } catch {
      toast.error("Couldn't verify your account or submit the request.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section aria-labelledby="privacy-heading" className="mt-8 rounded-2xl border border-border bg-card p-5 space-y-4">
      <h2 id="privacy-heading" className="text-lg font-bold">Your data and privacy</h2>
      <p className="text-sm text-muted-foreground">Requests are reviewed by an authorised operator. Submitting one does not immediately delete or export any data, revoke a subscription, or erase shared team work.</p>
      {loading ? <p role="status" className="text-sm">Checking request availability…</p> : failed ? (
        <p role="status" className="text-sm">Privacy requests are temporarily unavailable.</p>
      ) : !enabled ? (
        <p role="status" className="text-sm">Request intake is not open yet.</p>
      ) : (
        <div className="space-y-3">
          <label className="block text-sm font-medium">Request type
            <select value={selected} disabled={submitting} onChange={e => { setSelected(e.target.value as Kind); setConfirmed(false); }} className="mt-2 block w-full rounded-lg border border-border bg-background p-2">
              {actions.map(action => <option key={action.kind} value={action.kind}>{action.label}</option>)}
            </select>
          </label>
          <label className="flex gap-2 items-start text-sm"><input type="checkbox" checked={confirmed} disabled={submitting} onChange={e => setConfirmed(e.target.checked)} />I want to submit this request for review. I understand this is not an immediate action.</label>
          {duplicate && <p className="text-sm">You already have an open request of this type.</p>}
          <button type="button" disabled={!confirmed || submitting || duplicate} onClick={() => void submit()} className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50">{submitting ? "Submitting…" : "Submit request"}</button>
        </div>
      )}
      {!failed && rows.length > 0 && <div><h3 className="mb-2 text-sm font-semibold">Recent requests</h3><ul className="space-y-2 text-sm">{rows.map(row => <li key={row.id} className="rounded-lg border border-border p-3"><p>{actions.find(action => action.kind === row.kind)?.label ?? row.kind}</p><p className="text-muted-foreground capitalize">{row.status} · {new Date(row.created_at).toLocaleDateString()}</p><p className="break-all text-xs text-muted-foreground">Reference: {row.id}</p></li>)}</ul></div>}
    </section>
  );
}
