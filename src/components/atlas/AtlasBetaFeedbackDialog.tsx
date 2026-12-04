import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { BETA_FEEDBACK_CATEGORIES, submitBetaFeedback, type BetaFeedbackCategory } from "@/lib/atlas/betaFeedback";

export function AtlasBetaFeedbackDialog({ onClose, accessToken }: { onClose: () => void; accessToken: string }) {
  const [category, setCategory] = useState<BetaFeedbackCategory | "">("");
  const [rating, setRating] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!category || !description.trim() || busy) return;
    setError(null);
    setBusy(true);
    try {
      await submitBetaFeedback(category, description, rating ? Number(rating) : null, accessToken);
      setSubmitted(true);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Feedback could not be submitted.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
      <DialogContent className="atlas-workspace max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto border-atlas-border bg-atlas-background text-atlas-foreground sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Give feedback</DialogTitle>
          <DialogDescription className="text-atlas-muted">Your feedback is private to the CareerSourcer team. Please avoid including personal information or private conversation text.</DialogDescription>
        </DialogHeader>
        {submitted ? (
          <div className="space-y-4"><p role="status" className="text-sm">Thank you for helping improve Atlas.</p><Button type="button" onClick={onClose}>Done</Button></div>
        ) : (
          <form onSubmit={(event) => void submit(event)} className="space-y-4">
            <label className="block space-y-1 text-sm">Category
              <select required value={category} onChange={(event) => setCategory(event.target.value as BetaFeedbackCategory | "")} className="block w-full rounded-md border border-atlas-border bg-atlas-background p-2 text-sm">
                <option value="">Choose a category</option>
                {BETA_FEEDBACK_CATEGORIES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
              </select>
            </label>
            <label className="block space-y-1 text-sm">Usefulness rating (optional)
              <select value={rating} onChange={(event) => setRating(event.target.value)} className="block w-full rounded-md border border-atlas-border bg-atlas-background p-2 text-sm">
                <option value="">No rating</option>
                {[1, 2, 3, 4, 5].map((value) => <option key={value} value={value}>{value} / 5</option>)}
              </select>
            </label>
            <label className="block space-y-1 text-sm">Description
              <Textarea required maxLength={2000} value={description} onChange={(event) => setDescription(event.target.value)} className="border-atlas-border bg-atlas-background text-atlas-foreground" rows={5} />
            </label>
            <p className="text-xs text-atlas-muted">No conversation is attached automatically. Sending feedback does not use AI credits.</p>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <DialogFooter><Button type="submit" disabled={busy || !category || !description.trim()}>{busy ? "Sending…" : "Send feedback"}</Button></DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
