import { useState } from 'react';
import { Youtube } from 'lucide-react';
import { makeYouTubeTranscript, youtubeTranscriptHeader, youtubeWatchUrl } from '../../../supabase/functions/_shared/atlas/youtube';
import type { AtlasTextAttachment } from '../../../supabase/functions/_shared/atlas/attachments';

export function AtlasYouTubeReference({ videoId, availableChars, disabled, attached, onAttach }: {
  videoId: string;
  availableChars: number;
  disabled: boolean;
  attached: boolean;
  onAttach: (attachment: AtlasTextAttachment) => boolean;
}) {
  const [transcript, setTranscript] = useState('');
  const [error, setError] = useState<string | null>(null);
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
    <details className="rounded-lg border border-atlas-border bg-atlas-surface p-3 text-xs text-atlas-foreground">
      <summary className="cursor-pointer font-medium"><Youtube className="mr-1 inline h-4 w-4 text-atlas-accent" aria-hidden="true" /> YouTube link · {attached ? 'Transcript attached' : 'Transcript optional; visual playback unavailable'}</summary>
      <div className="mt-2 space-y-2">
        <p className="leading-5 text-atlas-muted">Direct YouTube visual and audio analysis is not available yet. If you have permission, upload the original video separately to analyze sampled visuals. Atlas can also teach from a transcript. <a className="font-medium text-atlas-accent underline" href={youtubeWatchUrl(videoId)} target="_blank" rel="noopener noreferrer">Open video on YouTube</a>, find Show transcript in the description if available, and copy a section with timestamps. Only paste content you are permitted to share.</p>
        {!attached && <>
          <label className="block font-medium" htmlFor={`atlas-youtube-${videoId}`}>Paste transcript excerpt</label>
          <textarea id={`atlas-youtube-${videoId}`} rows={4} value={transcript} disabled={disabled} onChange={event => { setTranscript(event.target.value); setError(null); }} placeholder="0:00 Introduction..." className="max-h-36 w-full resize-y rounded-md border border-atlas-border bg-atlas-background p-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-atlas-accent disabled:opacity-60" />
          <p className="text-atlas-muted" aria-live="polite">{transcript.length.toLocaleString()} / {limit.toLocaleString()} characters available. Longer tutorials need smaller excerpts. Importing does not send or charge anything.</p>
          {transcript.length > limit && <p role="alert">Choose a shorter excerpt; the text has not been truncated.</p>}
          {error && <p role="alert">{error}</p>}
          <button type="button" disabled={disabled || !transcript.trim() || transcript.length > limit} onClick={attach} className="rounded-md bg-atlas-accent px-3 py-2 font-medium text-atlas-button-foreground disabled:opacity-40 focus-visible:ring-2 focus-visible:ring-atlas-accent">Attach transcript</button>
        </>}
        {attached && <p role="status" className="text-atlas-muted">Review the extracted text below, then ask Atlas to explain, teach, quiz or guide practice. Normal token charges apply when you send.</p>}
      </div>
    </details>
  );
}
