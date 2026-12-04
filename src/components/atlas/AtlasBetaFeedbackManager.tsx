import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { supabaseWithLocalTypes as supabase } from "@/integrations/supabase/migrationClient";
import { BETA_FEEDBACK_CATEGORIES, BETA_FEEDBACK_STATUSES, type BetaFeedbackCategory, type BetaFeedbackStatus } from "@/lib/atlas/betaFeedback";

type FeedbackRecord = {
  id: string;
  category: BetaFeedbackCategory;
  description: string;
  rating: number | null;
  status: BetaFeedbackStatus;
  created_at: string;
};

const PAGE_SIZE = 50;

export function AtlasBetaFeedbackManager() {
  const [category, setCategory] = useState<BetaFeedbackCategory | "">("");
  const [offset, setOffset] = useState(0);
  const [records, setRecords] = useState<FeedbackRecord[]>([]);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [workingId, setWorkingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setRecords([]);
    void (async () => {
      try {
        const { data, error: resultError } = await supabase.rpc("list_beta_feedback", { _category: category || null, _offset: offset });
        if (resultError) throw resultError;
        if (active) setRecords((data ?? []) as FeedbackRecord[]);
      } catch {
        if (active) setError("Feedback could not be loaded. Confirm operator access and retry.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [category, offset, revision]);

  const updateStatus = async (record: FeedbackRecord, status: BetaFeedbackStatus) => {
    if (workingId || status === record.status) return;
    setWorkingId(record.id);
    setError(null);
    setNotice(null);
    try {
      const { data, error: resultError } = await supabase.rpc("set_beta_feedback_status", { _id: record.id, _status: status });
      if (resultError || data !== true) throw resultError ?? new Error("Status update was not confirmed");
      setRecords((current) => current.map((item) => item.id === record.id ? { ...item, status } : item));
      setNotice("Feedback status updated.");
    } catch {
      setError("Status could not be updated. Refresh and try again.");
    } finally {
      setWorkingId(null);
    }
  };

  return (
    <section className="space-y-4 rounded-xl border border-border p-4" aria-labelledby="beta-feedback-title">
      <header className="space-y-1">
        <h2 id="beta-feedback-title" className="text-lg font-semibold">Beta feedback</h2>
        <p className="text-sm text-muted-foreground">Review feedback submitted by beta testers.</p>
      </header>
      <div className="flex flex-wrap items-end gap-2">
        <label className="space-y-1 text-sm" htmlFor="beta-feedback-category-filter">
          <span className="block">Filter by category</span>
          <select id="beta-feedback-category-filter" className="rounded-md border border-border bg-background p-2 text-sm" value={category} onChange={(event) => { setNotice(null); setOffset(0); setCategory(event.target.value as BetaFeedbackCategory | ""); }}>
            <option value="">All categories</option>
            {BETA_FEEDBACK_CATEGORIES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
          </select>
        </label>
        <Button type="button" variant="outline" disabled={loading || Boolean(workingId)} onClick={() => { setNotice(null); setRevision((value) => value + 1); }}>Refresh</Button>
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {notice && <p role="status" className="text-sm text-emerald-700">{notice}</p>}
      {loading ? <p role="status" className="text-sm text-muted-foreground">Loading feedback…</p> : error && records.length === 0 ? null : records.length === 0 ? (
        <p className="text-sm text-muted-foreground">No feedback matches this category.</p>
      ) : (
        <ul className="space-y-3">
          {records.map((record) => (
            <li key={record.id} className="space-y-3 rounded-lg border border-border p-3">
              <div className="flex flex-wrap items-start justify-between gap-2 text-sm">
                <p className="font-medium">{BETA_FEEDBACK_CATEGORIES.find((item) => item.value === record.category)?.label ?? record.category}</p>
                <time className="text-xs text-muted-foreground" dateTime={record.created_at}>{new Date(record.created_at).toLocaleString()}</time>
              </div>
              <p className="whitespace-pre-wrap break-words text-sm">{record.description}</p>
              <p className="text-xs text-muted-foreground">Usefulness rating: {record.rating === null ? "Not provided" : `${record.rating} / 5`}</p>
              <label className="block text-sm">
                <span className="mr-2">Status</span>
                <select className="rounded-md border border-border bg-background p-2 text-sm" value={record.status} disabled={Boolean(workingId)} onChange={(event) => void updateStatus(record, event.target.value as BetaFeedbackStatus)} aria-label={`Status for feedback submitted ${new Date(record.created_at).toLocaleString()}`}>
                  {BETA_FEEDBACK_STATUSES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
                </select>
              </label>
            </li>
          ))}
        </ul>
      )}
      {!loading && !error && (offset > 0 || records.length === PAGE_SIZE) && (
        <nav className="flex flex-wrap items-center gap-2" aria-label="Feedback pages">
          <Button type="button" variant="outline" size="sm" disabled={offset === 0 || Boolean(workingId)} onClick={() => { setNotice(null); setOffset((value) => Math.max(0, value - PAGE_SIZE)); }}>Previous</Button>
          <span className="text-sm text-muted-foreground">Page {Math.floor(offset / PAGE_SIZE) + 1}</span>
          <Button type="button" variant="outline" size="sm" disabled={records.length < PAGE_SIZE || Boolean(workingId)} onClick={() => { setNotice(null); setOffset((value) => value + PAGE_SIZE); }}>Next</Button>
        </nav>
      )}
    </section>
  );
}
