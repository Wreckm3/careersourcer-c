import { useEffect, useRef, useState } from "react";
import { Camera } from "lucide-react";
import { supabaseWithLocalTypes as supabase } from "@/integrations/supabase/migrationClient";
import { useMemberAvatars } from "@/hooks/useMemberAvatars";
import { AVATAR_BUCKET, adultAvatarEligible, avatarPath, makeAvatar, validateAvatarFile } from "@/lib/profile/avatarImage";
import { MemberAvatar } from "./MemberAvatar";

export function ProfileAvatarEditor({ userId, label }: { userId: string; label: string }) {
  const [eligible, setEligible] = useState<boolean | null>(null);
  const [revision, setRevision] = useState(0);
  const avatars = useMemberAvatars(userId, [], "profile", revision);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [zoom, setZoom] = useState(1);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [previewFailed, setPreviewFailed] = useState(false);
  const pending = useRef(false);

  useEffect(() => {
    let active = true;
    void Promise.resolve(supabase.rpc("get_age_eligibility")).then(({ data, error }) => {
      if (active) setEligible(!error && adultAvatarEligible(data));
    }).catch(() => { if (active) setEligible(false); });
    return () => { active = false; };
  }, [userId]);

  useEffect(() => {
    if (!file) { setPreview(""); return; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const select = async (chosen?: File) => {
    if (!chosen || pending.current || !eligible) return;
    pending.current = true;
    setBusy(true);
    setFeedback("");
    try {
      await validateAvatarFile(chosen);
      setFile(chosen);
      setZoom(1);
      setPreviewFailed(false);
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Could not open this photo.");
    } finally { pending.current = false; setBusy(false); }
  };

  const save = async () => {
    if (!eligible || !file || pending.current || previewFailed) return;
    pending.current = true;
    setBusy(true);
    setFeedback("");
    try {
      const blob = await makeAvatar(file, zoom);
      const { error } = await supabase.storage.from(AVATAR_BUCKET).upload(avatarPath(userId), blob, {
        contentType: "image/jpeg", upsert: true, cacheControl: "0",
      });
      if (error) throw error;
      setFile(null);
      setRevision(value => value + 1);
      setFeedback("Profile picture saved.");
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Unable to save your picture. Try again.");
    } finally { pending.current = false; setBusy(false); }
  };

  const remove = async () => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setFeedback("");
    try {
      const { error } = await supabase.storage.from(AVATAR_BUCKET).remove([avatarPath(userId)]);
      if (error) throw error;
      setFile(null);
      setRevision(value => value + 1);
      setFeedback("Profile picture removed.");
    } catch { setFeedback("Unable to remove your picture. Please try again."); }
    finally { pending.current = false; setBusy(false); }
  };

  return <section id="profile-picture" aria-labelledby="profile-picture-heading" className="mb-4 rounded-xl border border-border bg-card p-4">
    <div className="flex flex-wrap items-center gap-4">
      {file && preview && !previewFailed
        ? <span className="h-20 w-20 shrink-0 overflow-hidden rounded-full bg-muted">
            <img src={preview} alt="Profile picture crop preview" className="h-full w-full object-cover" style={{ transform: `scale(${zoom})` }} onError={() => { setPreviewFailed(true); setFeedback("This photo could not be opened."); }} />
          </span>
        : <MemberAvatar label={label} src={avatars[userId]} size="lg" />}
      <div className="min-w-0 flex-1">
        <h2 id="profile-picture-heading" className="text-sm font-semibold">Profile picture</h2>
        <p className="mt-1 text-xs text-muted-foreground">Visible to you and eligible adult teammates. Never sent to Atlas.</p>
        {eligible === true && <label className="mt-2 block cursor-pointer text-sm font-medium">
          <span className="mb-1 flex items-center gap-1.5"><Camera className="h-4 w-4" /> Choose a photo</span>
          <input type="file" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" disabled={busy} onChange={event => { const chosen = event.target.files?.[0]; event.target.value = ""; void select(chosen); }} className="block w-full max-w-full text-xs text-muted-foreground file:mr-2 file:rounded-md file:border-0 file:bg-primary/10 file:px-2 file:py-2 file:font-semibold file:text-primary disabled:opacity-50" />
        </label>}
        {eligible === false && <p className="mt-2 text-xs text-muted-foreground">Photo uploads are currently available to eligible adults. Initials are used otherwise.</p>}
        {eligible === null && <p className="mt-2 text-xs text-muted-foreground">Checking photo access…</p>}
      </div>
    </div>
    {file && eligible && <div className="mt-3 space-y-2">
      <label className="block text-xs font-medium">Crop zoom
        <input type="range" min={1} max={3} step={0.05} value={zoom} disabled={busy} onChange={event => setZoom(Number(event.target.value))} className="mt-1 block w-full accent-primary" />
      </label>
      <p className="text-xs text-muted-foreground">Use a picture you own. Avoid sensitive details, IDs or pictures of minors.</p>
      <div className="flex gap-2">
        <button type="button" disabled={busy || previewFailed} onClick={() => void save()} className="rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50">Save picture</button>
        <button type="button" disabled={busy} onClick={() => { setFile(null); setFeedback(""); }} className="rounded-lg border border-border px-3 py-2 text-sm">Cancel</button>
      </div>
    </div>}
    {avatars[userId] && !file && <button type="button" disabled={busy} onClick={() => void remove()} className="mt-3 text-xs font-medium text-muted-foreground hover:text-foreground disabled:opacity-50">Remove picture</button>}
    {feedback && <p role="status" className="mt-2 text-xs text-foreground">{feedback}</p>}
  </section>;
}
