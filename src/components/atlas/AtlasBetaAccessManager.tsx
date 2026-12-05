import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabaseWithLocalTypes as supabase } from "@/integrations/supabase/migrationClient";
import { formatMicroKes } from "@/lib/atlas/founderControls";

type BetaCandidate = {
  user_id: string;
  email: string;
  subscription_tier: string | null;
  has_beta_access: boolean;
  is_founder: boolean;
  is_admin: boolean;
};

type BetaAccessRecord = {
  user_id: string;
  email: string;
  access_status: string;
  granted_at: string;
  expires_at: string;
  revoked_at: string | null;
  credit_allowance: number;
  subscription_tier: string | null;
  settled_credits: number;
  settled_cost_micro_kes: string;
  request_count: number;
  last_used_at: string | null;
};

type BetaAuditEvent = {
  action: string;
  actor_email: string | null;
  created_at: string;
  previous_expires_at: string | null;
  expires_at: string | null;
  previous_credit_allowance: number | null;
  credit_allowance: number | null;
  reason: string | null;
};

const date = (value: string | null) => value ? new Date(value).toLocaleString() : "—";

export function AtlasBetaAccessManager() {
  const [records, setRecords] = useState<BetaAccessRecord[]>([]);
  const [statusFilter, setStatusFilter] = useState("all");
  const [revision, setRevision] = useState(0);
  const [emailQuery, setEmailQuery] = useState("");
  const [candidates, setCandidates] = useState<BetaCandidate[]>([]);
  const [selectedUserId, setSelectedUserId] = useState("");
  const [allowance, setAllowance] = useState("");
  const [extensionDays, setExtensionDays] = useState("7");
  const [revokeReason, setRevokeReason] = useState("");
  const [expandedAuditUser, setExpandedAuditUser] = useState<string | null>(null);
  const [auditEvents, setAuditEvents] = useState<BetaAuditEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [closedPilot, setClosedPilot] = useState<boolean | null>(null);
  const [pilotError, setPilotError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void supabase.rpc("atlas_beta_pilot_status").then(({ data, error: resultError }) => {
      if (!active) return;
      if (resultError) {
        setPilotError("Closed-pilot status could not be verified.");
        return;
      }
      setClosedPilot(data);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    void supabase.rpc("atlas_beta_access_list", { _status: statusFilter }).then(({ data, error: resultError }) => {
      if (!active) return;
      if (resultError) {
        setError("Beta access records could not be loaded. Confirm operator access and retry.");
        setRecords([]);
      } else {
        setRecords(data ?? []);
      }
      setLoading(false);
    });
    return () => { active = false; };
  }, [revision, statusFilter]);

  const searchUsers = async () => {
    setError(null);
    setNotice(null);
    setCandidates([]);
    setSelectedUserId("");
    const email = emailQuery.trim();
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+[.][^\s@]+$/.test(email)) {
      setError("Enter the user's complete registered email address.");
      return;
    }
    setWorking(true);
    try {
      const { data, error: resultError } = await supabase.rpc("atlas_beta_access_search", {
        _email_prefix: email,
      });
      if (resultError) throw resultError;
      setCandidates(data ?? []);
      if (!data?.length) setNotice("No matching registered accounts.");
    } catch {
      setError("Account search failed or operator access is unavailable.");
    } finally {
      setWorking(false);
    }
  };

  const grantAccess = async () => {
    const candidate = candidates.find((item) => item.user_id === selectedUserId);
    if (!candidate || candidate.has_beta_access || candidate.is_founder || candidate.is_admin) return;
    const creditAllowance = allowance.trim() ? Number(allowance) : null;
    if (creditAllowance !== null && (!Number.isSafeInteger(creditAllowance) || creditAllowance < 1)) {
      setError("Credit allowance must be a positive whole number. The server enforces the Pro cap.");
      return;
    }
    if (!window.confirm(`Grant complimentary Atlas Pro access to ${candidate.email} for 30 days? No payment method or automatic billing will be added.`)) return;
    await runAction(async () => {
      const { error: resultError } = await supabase.rpc("atlas_beta_access_grant", {
        _user_id: candidate.user_id,
        _credit_allowance: creditAllowance,
      });
      if (resultError) throw resultError;
      setNotice(`Complimentary Pro access granted to ${candidate.email} for 30 days.`);
      setCandidates([]);
      setSelectedUserId("");
      setAllowance("");
    });
  };

  const runAction = async (action: () => Promise<void>) => {
    setWorking(true);
    setError(null);
    setNotice(null);
    try {
      await action();
      setRevision((value) => value + 1);
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : "The beta access change could not be confirmed.");
    } finally {
      setWorking(false);
    }
  };

  const extendAccess = (record: BetaAccessRecord) => {
    const days = Number(extensionDays);
    if (!Number.isSafeInteger(days) || days < 1 || days > 30) {
      setError("Extensions must be 1–30 days and total access cannot exceed 90 days.");
      return;
    }
    if (!window.confirm(`Extend ${record.email}'s beta access by ${days} days? Total access cannot exceed 90 days.`)) return;
    void runAction(async () => {
      const { error: resultError } = await supabase.rpc("atlas_beta_access_extend", {
        _user_id: record.user_id,
        _additional_days: days,
      });
      if (resultError) throw resultError;
      setNotice(`Beta access extended for ${record.email}.`);
    });
  };

  const setCreditAllowance = (record: BetaAccessRecord, value: string) => {
    const creditAllowance = Number(value);
    if (!Number.isSafeInteger(creditAllowance) || creditAllowance < 1) {
      setError("Credit allowance must be a positive whole number.");
      return;
    }
    void runAction(async () => {
      const { error: resultError } = await supabase.rpc("atlas_beta_access_set_allowance", {
        _user_id: record.user_id,
        _credit_allowance: creditAllowance,
      });
      if (resultError) throw resultError;
      setNotice(`Credit allowance updated for ${record.email}.`);
    });
  };

  const revokeAccess = (record: BetaAccessRecord) => {
    if (revokeReason.trim().length < 5) {
      setError("Enter a revocation reason of at least 5 characters.");
      return;
    }
    if (!window.confirm(`Revoke beta access for ${record.email} now? Their existing subscription will remain unchanged.`)) return;
    void runAction(async () => {
      const { error: resultError } = await supabase.rpc("atlas_beta_access_revoke", {
        _user_id: record.user_id,
        _reason: revokeReason.trim(),
      });
      if (resultError) throw resultError;
      setNotice(`Beta access revoked for ${record.email}.`);
      setRevokeReason("");
    });
  };

  const toggleAudit = async (userId: string) => {
    if (expandedAuditUser === userId) {
      setExpandedAuditUser(null);
      return;
    }
    setError(null);
    const { data, error: resultError } = await supabase.rpc("atlas_beta_access_audit", { _user_id: userId });
    if (resultError) {
      setError("Audit history could not be loaded.");
      return;
    }
    setAuditEvents(data ?? []);
    setExpandedAuditUser(userId);
  };

  const toggleClosedPilot = () => {
    if (closedPilot === null) return;
    const nextState = !closedPilot;
    const confirmation = nextState
      ? "Enable closed-pilot mode? Free accounts without active beta access will be blocked from Atlas generation."
      : "Disable closed-pilot mode? Free accounts will again be able to use Atlas generation under the normal access rules.";
    if (!window.confirm(confirmation)) return;
    void runAction(async () => {
      const { data, error: resultError } = await supabase.rpc("atlas_beta_pilot_set_closed", { _closed: nextState });
      if (resultError) throw resultError;
      if (data !== nextState) throw new Error("Closed-pilot status could not be confirmed.");
      setClosedPilot(nextState);
      setPilotError(null);
      setNotice(nextState
        ? "Closed-pilot mode enabled. Uninvited free accounts are blocked from Atlas generation."
        : "Closed-pilot mode disabled.");
    });
  };

  return (
    <section className="space-y-4 rounded-xl border border-border p-4" aria-labelledby="beta-access-title">
      <header className="space-y-1">
        <h2 id="beta-access-title" className="text-lg font-semibold">Complimentary Atlas Pro beta</h2>
        <p className="text-sm text-muted-foreground">
          Access starts with 30 days, has no automatic billing, and can be extended by up to 30 days at a time (90 days total).
          Credit allowances are capped by the active Pro configuration.
        </p>
      </header>

      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {notice && <p role="status" className="text-sm text-emerald-700">{notice}</p>}

      <div className="space-y-2 rounded-lg border border-border p-3" aria-labelledby="beta-pilot-mode-title">
        <h3 id="beta-pilot-mode-title" className="font-medium">Closed-pilot mode</h3>
        <p className="text-sm text-muted-foreground">
          When enabled, free accounts without an active beta grant cannot generate with Atlas. Paid subscribers, Founders,
          and active testers keep their existing access. This setting is off by default.
        </p>
        {pilotError && <p role="alert" className="text-sm text-destructive">{pilotError}</p>}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <p role="status" className="text-sm">
            {closedPilot === null ? "Verifying setting…" : `Currently ${closedPilot ? "enabled" : "disabled"}.`}
          </p>
          <Button type="button" variant={closedPilot ? "destructive" : "outline"} disabled={working || closedPilot === null} onClick={toggleClosedPilot}>
            {closedPilot ? "Disable closed pilot" : "Enable closed pilot"}
          </Button>
        </div>
      </div>

      <div className="space-y-3 rounded-lg border border-border p-3">
        <h3 className="font-medium">Find a registered user</h3>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            type="email"
            autoComplete="off"
            value={emailQuery}
            onChange={(event) => setEmailQuery(event.target.value)}
            onKeyDown={(event) => { if (event.key === "Enter") void searchUsers(); }}
            placeholder="Exact registered email address"
            aria-label="Find registered user by exact email"
          />
          <Button type="button" variant="outline" disabled={working} onClick={() => void searchUsers()}>Search</Button>
        </div>
        {candidates.length > 0 && (
          <div className="space-y-2">
            <label className="block text-sm font-medium" htmlFor="beta-user">Matching account</label>
            <select
              id="beta-user"
              className="w-full rounded-md border border-border bg-background p-2 text-sm"
              value={selectedUserId}
              onChange={(event) => setSelectedUserId(event.target.value)}
            >
              <option value="">Select a user</option>
              {candidates.map((candidate) => (
                <option key={candidate.user_id} value={candidate.user_id}>
                  {candidate.email}{candidate.has_beta_access ? " — beta already used" : candidate.is_founder ? " — Founder" : candidate.is_admin ? " — admin" : ""}
                </option>
              ))}
            </select>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
              <label className="block text-sm">
                Credit allowance (blank uses configured Pro monthly credits)
                <Input type="number" min="1" step="1" value={allowance} onChange={(event) => setAllowance(event.target.value)} />
              </label>
              <Button type="button" disabled={working || !selectedUserId} onClick={() => void grantAccess()}>
                Grant complimentary Pro for 30 days
              </Button>
            </div>
          </div>
        )}
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <h3 className="font-medium">Beta testers and AI consumption</h3>
        <div className="flex gap-2">
          <label className="sr-only" htmlFor="beta-status-filter">Filter beta access status</label>
          <select
            id="beta-status-filter"
            className="rounded-md border border-border bg-background p-2 text-sm"
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
          >
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="expired">Expired</option>
            <option value="revoked">Revoked</option>
          </select>
          <Button type="button" variant="outline" disabled={loading || working} onClick={() => setRevision((value) => value + 1)}>Refresh</Button>
        </div>
      </div>
      {loading ? <p role="status" className="text-sm text-muted-foreground">Loading beta access records…</p> : records.length === 0 ? (
        <p className="text-sm text-muted-foreground">No records match this status.</p>
      ) : (
        <ul className="space-y-3">
          {records.map((record) => (
            <li key={record.user_id} className="space-y-3 rounded-lg border border-border p-3">
              <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <p className="font-medium">{record.email}</p>
                  <p className="text-xs text-muted-foreground">
                    {record.access_status} · underlying subscription: {record.subscription_tier ?? "free"}
                  </p>
                </div>
                <p className="text-sm">Access until {date(record.expires_at)}</p>
              </div>
              <div className="grid gap-2 text-sm sm:grid-cols-4">
                <p>Allowance: {record.credit_allowance.toLocaleString()} credits</p>
                <p>Settled AI use: {record.settled_credits.toLocaleString()} credits</p>
                <p>Estimated cost: {formatMicroKes(record.settled_cost_micro_kes)}</p>
                <p>Requests: {record.request_count} · last use {date(record.last_used_at)}</p>
              </div>
              {record.access_status === "active" && (
                <div className="grid gap-2 border-t border-border pt-3 sm:grid-cols-3">
                  <label className="text-xs">
                    Extend (1–30 days; 90-day lifetime max)
                    <Input type="number" min="1" max="30" step="1" value={extensionDays} onChange={(event) => setExtensionDays(event.target.value)} />
                    <Button type="button" size="sm" variant="outline" className="mt-1" disabled={working} onClick={() => extendAccess(record)}>Extend</Button>
                  </label>
                  <label className="text-xs">
                    Set bounded credit allowance
                    <Input
                      type="number"
                      min="1"
                      step="1"
                      value={String(record.credit_allowance)}
                      onChange={(event) => setRecords((items) => items.map((item) =>
                        item.user_id === record.user_id ? { ...item, credit_allowance: Number(event.target.value) || 0 } : item))}
                    />
                    <Button type="button" size="sm" variant="outline" className="mt-1" disabled={working} onClick={() => setCreditAllowance(record, String(record.credit_allowance))}>Save allowance</Button>
                  </label>
                  <label className="text-xs">
                    Revocation reason
                    <Input value={revokeReason} onChange={(event) => setRevokeReason(event.target.value)} maxLength={500} />
                    <Button type="button" size="sm" variant="destructive" className="mt-1" disabled={working} onClick={() => revokeAccess(record)}>Revoke access</Button>
                  </label>
                </div>
              )}
              <Button type="button" size="sm" variant="ghost" onClick={() => void toggleAudit(record.user_id)}>
                {expandedAuditUser === record.user_id ? "Hide audit history" : "View audit history"}
              </Button>
              {expandedAuditUser === record.user_id && (
                <ol className="space-y-1 border-t border-border pt-2 text-xs text-muted-foreground">
                  {auditEvents.map((event, index) => (
                    <li key={`${event.created_at}-${index}`}>
                      {date(event.created_at)} · {event.action} by {event.actor_email ?? "former operator"}
                      {event.credit_allowance !== null && ` · allowance ${event.credit_allowance}`}
                      {event.expires_at && ` · expires ${date(event.expires_at)}`}
                      {event.reason && ` · ${event.reason}`}
                    </li>
                  ))}
                </ol>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
