import { useEffect, useRef, useState } from 'react';
import { Youtube } from 'lucide-react';
import { sampledNotes, makeYouTubeTranscript, youtubeTranscriptHeader, youtubeWatchUrl } from '../../../supabase/functions/_shared/atlas/youtube';
import type { AtlasTextAttachment } from '../../../supabase/functions/_shared/atlas/attachments';

export function AtlasYouTubeReference({ videoId, availableChars, disabled, attached, onAttach, analyze }: {
  videoId: string;
  analyze?: (id: string, start: number, signal: AbortSignal) => Promise<string>;
  availableChars: number;
  disabled: boolean;
  attached: boolean;
  onAttach: (attachment: AtlasTextAttachment) => boolean;
}) {
  const [transcript, setTranscript] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [start, setStart] = useState("0");
  const [preview, setPreview] = useState(false);
  const [notes, setNotes] = useState<AtlasTextAttachment | null>(null);
  const [busy, setBusy] = useState(false);
  const request = useRef<AbortController | null>(null);
  const cancel = () => { request.current?.abort(); request.current = null; setBusy(false); };
  const enabled = Boolean(analyze);
  useEffect(() => () => { request.current?.abort(); request.current = null; }, [videoId]);
  useEffect(() => {
    if (disabled || attached || !enabled) cancel();
    if (!enabled || attached) setNotes(null);
  }, [disabled, attached, enabled]);
  const inspect = async () => {
    if (!analyze || disabled || attached || request.current) return;
    if (!/^\d{1,5}$/.test(start) || Number(start)>43200) {
      setError("Use a start time between 0 and 43200 seconds."); return;
    }
    const controller = new AbortController();
    request.current = controller;
    setBusy(true); setNotes(null); setError(null);
    try {
      const value = await analyze(videoId, Number(start), controller.signal);
      if (!controller.signal.aborted) setNotes(sampledNotes(videoId, Number(start), value));
    } catch (reason) {
      if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "Analysis unavailable. Try captions.");
    } finally {
      if (request.current === controller) { request.current = null; setBusy(false); }
    }
  };
  const limit = Math.max(0, availableChars - youtubeTranscriptHeader(videoId).length);
  const attach = () => {
    try {
      if (disabled || attached || transcript.length > limit) return;
      if (onAttach(makeYouTubeTranscript(videoId, transcript))) {
        setTranscript('');
        setError(null);
      }
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Could not import transcript.'); }
  };
  return (
    <details className="max-h-[42vh] overflow-y-auto rounded-lg border border-atlas-border bg-atlas-surface p-3 text-xs text-atlas-foreground">
      <summary className="cursor-pointer font-medium"><Youtube className="mr-1 inline h-4 w-4 text-atlas-accent" aria-hidden="true" /> YouTube link · {attached ? 'Reference attached' : analyze ? 'Analyze a minute or add captions' : 'Preview or add captions'}</summary>
      <div className="mt-2 space-y-2">
        <button type="button" className="font-medium text-atlas-accent" onClick={()=>setPreview(!preview)}>{preview ? 'Close player' : 'Preview on YouTube'}</button>
        {preview && <iframe className="aspect-video w-full rounded" title="YouTube tutorial preview" src={'https://www.youtube-nocookie.com/embed/' + videoId} referrerPolicy="strict-origin-when-cross-origin" allowFullScreen />}
        {!attached && analyze && <div className="space-y-2">
          <p>Analyze a public tutorial you may share. Google Gemini receives the video link and selected interval. Sampled actions and speech may miss quick clicks. Up to three attempts daily, subject to shared capacity.</p>
          <label className="block">Start time in seconds
            <input type="number" min={0} max={43200} step={1} className="ml-2 w-24 rounded bg-atlas-background p-1.5" disabled={busy || disabled} value={start}
              onChange={event=>{setStart(event.target.value);setNotes(null);setError(null);}}/>
          </label>
          {busy ? <button type="button" onClick={cancel}>Analyzing… Cancel</button> :
            <button type="button" disabled={disabled} onClick={()=>void inspect()} className="rounded bg-atlas-accent px-3 py-2 text-atlas-button-foreground disabled:opacity-40">Analyze a minute</button>}
          {notes && <>
            <pre className="max-h-40 overflow-auto whitespace-pre-wrap break-words font-sans">{notes.text}</pre>
            {notes.text.length > availableChars ? <p role="alert">Remove another attachment to fit these notes.</p> :
              <button type="button" disabled={disabled || busy} className="font-medium text-atlas-accent" onClick={()=>{if(onAttach(notes)) setNotes(null);}}>Attach notes for step-by-step guidance</button>}
          </>}
          <p>Attach notes before sending. A link alone gives Atlas no evidence. Canceled attempts can count toward the daily limit.</p>
        </div>}
        <p className="leading-5 text-atlas-muted">For manual captions, <a className="font-medium text-atlas-accent underline" href={youtubeWatchUrl(videoId)} target="_blank" rel="noopener noreferrer">Open video on YouTube</a>, find Show transcript in the description if available, and copy a section with timestamps. Only paste content you are permitted to share.</p>
        {!attached && <>
          <label className="block font-medium" htmlFor={`atlas-youtube-${videoId}`}>Paste transcript excerpt</label>
          <textarea id={`atlas-youtube-${videoId}`} rows={4} value={transcript} disabled={disabled} onChange={event => { setTranscript(event.target.value); setError(null); }} placeholder="0:00 Introduction..." className="max-h-36 w-full resize-y rounded-md border border-atlas-border bg-atlas-background p-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-atlas-accent disabled:opacity-60" />
          <p className="text-atlas-muted" aria-live="polite">{transcript.length.toLocaleString()} / {limit.toLocaleString()} characters available. Longer tutorials need smaller excerpts. Pasting captions is local.</p>
          {transcript.length > limit && <p role="alert">Choose a shorter excerpt; the text has not been truncated.</p>}
          {error && <p role="alert">{error}</p>}
          <button type="button" disabled={disabled || busy || !transcript.trim() || transcript.length > limit} onClick={attach} className="rounded-md bg-atlas-accent px-3 py-2 font-medium text-atlas-button-foreground disabled:opacity-40 focus-visible:ring-2 focus-visible:ring-atlas-accent">Attach transcript</button>
        </>}
        {attached && <p role="status" className="text-atlas-muted">Review the reference below, then ask Atlas to explain, teach, quiz or guide practice. Normal token charges apply when you send.</p>}
      </div>
    </details>
  );
}
