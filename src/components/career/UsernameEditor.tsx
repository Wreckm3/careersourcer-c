import { useEffect, useState, type FormEvent } from "react";
import { supabaseWithLocalTypes as supabase } from "@/integrations/supabase/migrationClient";
import { toast } from "sonner";

const reserved = new Set(["atlas", "admin", "administrator", "support", "careersourcer", "moderator", "system", "official", "staff"]);
export function UsernameEditor({ userId, onSaved }: { userId: string; onSaved?: () => void }) {
  const [current, setCurrent] = useState("");
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    setLoading(true); setCurrent(""); setDraft(""); setEditing(false); setError("");
    void supabase.from("collaboration_usernames").select("username").eq("user_id", userId).maybeSingle().then(({data, error}) => {
      if (!active) return;
      setLoading(false);
      if (error) { setError("Could not load username. Refresh to try again."); return; }
      setCurrent(data?.username ?? ""); setDraft(data?.username ?? "");
    });
    return () => { active = false; };
  }, [userId]);
  const normalized = draft.trim().toLowerCase();
  const valid = /^[a-z0-9_]{3,20}$/.test(normalized) && !reserved.has(normalized);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!valid || saving || loading) return;
    setSaving(true); setError("");
    try {
      const { error } = await supabase.from("collaboration_usernames").upsert({user_id: userId, username: normalized}, {onConflict: "user_id"});
      if (error) { setError(error.code === "23505" ? "Username is already taken." : "Could not save username. Please try again."); return; }
      setCurrent(normalized); setDraft(normalized); setEditing(false);
      toast.success("Username saved"); onSaved?.();
    } catch { setError("Could not save username. Please try again."); }
    finally { setSaving(false); }
  }
  if (loading) return <p className="text-xs text-muted-foreground">Loading username…</p>;
  return <div className="rounded-xl border border-border bg-card p-3">
    {!editing && <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-medium">{current ? `@${current}` : "Choose your username"}</p><button type="button" className="rounded-lg bg-muted px-3 py-1.5 text-xs font-semibold" onClick={() => {setEditing(true); setError("");}}>{current ? "Edit" : "Create"}</button></div>}
    {editing && <form onSubmit={save} className="space-y-2">
      <label className="block text-xs font-medium" htmlFor="cs-handle">Username</label>
      <div className="flex items-center gap-2 rounded-lg border border-border bg-background px-3"><span className="text-muted-foreground">@</span><input id="cs-handle" className="min-w-0 flex-1 bg-transparent py-2 text-sm outline-none" value={draft} onChange={e => {setDraft(e.target.value.toLowerCase()); setError("");}} maxLength={20} autoComplete="off" autoCapitalize="none" spellCheck={false} disabled={saving} required /></div>
      <p className="text-xs text-muted-foreground">3–20 letters, numbers or underscores. Visible to your teammates.</p>
      {draft && !valid && <p className="text-xs text-destructive">Use a valid, non-reserved username.</p>}
      <div className="flex gap-2"><button type="submit" disabled={!valid || saving} className="rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground disabled:opacity-50">{saving ? "Saving…" : "Save username"}</button><button type="button" disabled={saving} className="px-2 text-xs text-muted-foreground" onClick={() => {setEditing(false);setDraft(current);setError("");}}>Cancel</button></div>
    </form>}
    {error && <p role="alert" className="mt-2 text-xs text-destructive">{error}</p>}
  </div>;
}
