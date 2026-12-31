import { addChoice, guidanceChoices, routes, devices, budgets } from "@/lib/atlas/smartGuidance";
import { isValidElement, type CSSProperties, type ReactNode, useEffect, useRef, useState } from "react";
import { Check, Copy, Loader2, Lock, RotateCcw, Send, Paperclip, X, FileText } from "lucide-react";
import { ATLAS_ATTACHMENT_ACCEPT, ATLAS_ATTACHMENT_MAX_FILES, ATLAS_ATTACHMENT_MAX_CHARS, validateAtlasAttachments, type AtlasTextAttachment } from "../../../supabase/functions/_shared/atlas/attachments";
import { atlasFileKind, readAtlasReferenceFile } from "@/lib/atlas/mediaExtract";
import { findYouTubeVideoIds, mismatchedYouTubeTranscript, youtubeTranscriptName } from "../../../supabase/functions/_shared/atlas/youtube";
import { AtlasYouTubeReference } from "./AtlasYouTubeReference";
import { fetchAtlasDirectVideo, findDirectVideoLinks } from "@/lib/atlas/directVideoLink";
import { ATLAS_VISUAL_ACCEPT, atlasVisualKind, readAtlasVisual, videoSheet } from "@/lib/atlas/visualExtract";
import type { AtlasVisualReference } from "../../../supabase/functions/_shared/atlas/vision";
import { ScanEye } from "lucide-react";
import { ATLAS_AUDIO_SOURCE_MAX_BYTES } from "../../../supabase/functions/_shared/atlas/audio";
import { localSpeech } from "@/lib/atlas/localSpeech";
import { transcribeSelectedAtlasVideo } from "@/lib/atlas/audioTransport";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import ReactMarkdown from "react-markdown";
import { Link } from "react-router-dom";
import type { AtlasConversationMessage } from "@/lib/atlas/types";
import { MENTOR_STYLES, MENTOR_STYLE_LABELS, MENTOR_STYLE_DESCRIPTIONS, isMentorStyle, type MentorStyle } from "@/lib/atlas/mentorStyle";
import { AtlasOrb } from "./AtlasOrb";
import { AtlasExperienceCard } from "./AtlasExperienceCard";
import { atlasExperiencePlainText, splitAtlasExperience, type AtlasExperienceTheme } from "@/lib/atlas/experience";
import type { AtlasOrbState, AtlasResponseMode } from "./workspaceTypes";

export interface AtlasConversationProps {
  messages: AtlasConversationMessage[];
  draft: string;
  streaming: boolean;
  error: string | null;
  errorCanUpgrade?: boolean;
  accessLocked: boolean;
  accessChecking?: boolean;
  mode?: AtlasResponseMode;
  mentorStyle?: MentorStyle;
  onMentorStyleChange?: (style: MentorStyle) => void;
  mentorStylePersisted?: boolean;
  orbState: AtlasOrbState;
  experienceEnabled?: boolean;
  experienceTheme?: AtlasExperienceTheme;
  focusMode?: boolean;
  composerFocusKey?: number;
  onDraftChange: (value: string) => void;
  onSubmit: (files?: AtlasTextAttachment[], vision?: AtlasVisualReference) => boolean;
  visionEnabled?: boolean;
  audioPilotUserId?: string;
  visionUnavailableReason?: string;
  attachmentsEnabled?: boolean;
  onModeChange?: (mode: AtlasResponseMode) => void;
  onPreparePrompt: (prompt: string) => void;
  onRetry?: () => void;
  learningContent?: ReactNode;
}

const starterCards = [
  {
    label: "Continue learning",
    description: "Pick up from your learning plan.",
    prompt: "Continue teaching me from my current learning plan. Help me identify the next step and practise it.",
  },
  {
    label: "Build with me",
    description: "Turn an idea into a practical next step.",
    prompt: "Help me build something practical that fits my current learning path. Start with the best next step.",
  },
  {
    label: "Challenge me",
    description: "Pressure-test what you know.",
    prompt: "Challenge my understanding of my current learning path with one thoughtful question, then wait for my answer.",
  },
  {
    label: "Guide my career",
    description: "Connect today’s work to your direction.",
    prompt: "Guide my next career move based on my current learning progress and projects.",
  },
];

const atlasEase = [0.22, 1, 0.36, 1] as const;

function textFromNode(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textFromNode).join("");
  if (isValidElement<{ children?: ReactNode }>(node)) return textFromNode(node.props.children);
  return "";
}

async function copyToClipboard(value: string): Promise<boolean> {
  if (!value) return false;

  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    // Fall through to the legacy browser-safe path.
  }

  try {
    const textarea = document.createElement("textarea");
    textarea.value = value;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    const copied = document.execCommand("copy");
    textarea.remove();
    return copied;
  } catch {
    return false;
  }
}

function CopyButton({ value, label = "Copy" }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    const success = await copyToClipboard(value);
    if (!success) return;
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  return (
    <button
      type="button"
      onClick={() => void copy()}
      className="inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-[11px] font-medium text-atlas-muted transition-colors hover:bg-atlas-surface hover:text-atlas-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atlas-accent"
      aria-label={`${label} message`}
    >
      {copied ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
      <span>{copied ? "Copied" : label}</span>
    </button>
  );
}

function MarkdownCodeBlock({ children }: { children?: ReactNode }) {
  const [copied, setCopied] = useState(false);
  const code = textFromNode(children).replace(/\n$/, "");

  const copy = async () => {
    const success = await copyToClipboard(code);
    if (!success) return;
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="not-prose my-3 overflow-hidden rounded-lg border border-atlas-border bg-atlas-background">
      <div className="flex items-center justify-end border-b border-atlas-border px-2 py-1">
        <button
          type="button"
          onClick={() => void copy()}
          className="inline-flex h-7 items-center gap-1 rounded px-1.5 text-[11px] text-atlas-muted transition-colors hover:bg-atlas-surface hover:text-atlas-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atlas-accent"
          aria-label="Copy code"
        >
          {copied ? <Check className="h-3 w-3" aria-hidden="true" /> : <Copy className="h-3 w-3" aria-hidden="true" />}
          {copied ? "Copied" : "Copy code"}
        </button>
      </div>
      <pre className="atlas-scrollbar overflow-x-auto p-3 text-xs leading-6 text-atlas-foreground">{children}</pre>
    </div>
  );
}

function MarkdownMessage({ content }: { content: string }) {
  return (
    <div className="prose prose-sm max-w-none break-words text-atlas-foreground prose-headings:text-atlas-foreground prose-p:my-2 prose-p:leading-7 prose-strong:text-atlas-foreground prose-ul:my-2 prose-ol:my-2 prose-li:my-0.5 prose-a:text-atlas-accent prose-a:underline prose-code:rounded prose-code:bg-atlas-surface prose-code:px-1 prose-code:py-0.5 prose-code:text-atlas-foreground prose-code:before:content-none prose-code:after:content-none">
      <ReactMarkdown
        components={{
          pre: ({ children }) => <MarkdownCodeBlock>{children}</MarkdownCodeBlock>,
          code: ({ className, children, ...props }) => (
            <code className={className} {...props}>
              {children}
            </code>
          ),
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}

function AtlasMessageMotion({
  children,
  className,
  shouldEnter,
}: {
  children: ReactNode;
  className: string;
  shouldEnter: boolean;
}) {
  const entersOnMount = useRef(shouldEnter).current;

  return (
    <motion.article
      className={className}
      initial={entersOnMount ? { opacity: 0, y: 8 } : false}
      animate={{ opacity: 1, y: 0 }}
      transition={entersOnMount ? { duration: 0.26, ease: atlasEase } : { duration: 0 }}
    >
      {children}
    </motion.article>
  );
}

export function AtlasConversation({
  messages,
  draft,
  streaming,
  error,
  errorCanUpgrade = false,
  accessLocked,
  accessChecking = false,
  mentorStyle,
  onMentorStyleChange,
  mentorStylePersisted = true,
  orbState,
  experienceEnabled = false,
  experienceTheme = "neutral",
  focusMode = false,
  composerFocusKey = 0,
  onDraftChange,
  onSubmit,
  attachmentsEnabled = false,
  visionEnabled = false,
  audioPilotUserId,
  visionUnavailableReason,
  onPreparePrompt,
  onRetry,
  learningContent,
}: AtlasConversationProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [visual, setVisual] = useState<AtlasVisualReference | undefined>();
  const [visualError, setVisualError] = useState<string | null>(null);
  const [visualSource, setVisualSource] = useState<string | undefined>();
  const linkImport = useRef<AbortController | null>(null);
  const audioImport = useRef<AbortController | null>(null);
  const [speechSource, setSpeechSource] = useState<File>();
  const [speech, setSpeech] = useState<AtlasTextAttachment>();
  const [speechError, setSpeechError] = useState<string | null>(null);
  const audioEnabled = Boolean(visionEnabled && attachmentsEnabled);
  const [clip, setClip] = useState<{start:number; seconds:number}>();
  const [clipStart, setClipStart] = useState("0");
  const [clipLength, setClipLength] = useState("15");
  const [speechStatus, setSpeechStatus] = useState("");
  const clearSpeech = () => {
    audioImport.current?.abort();
    setClip(undefined); setClipStart("0"); setClipLength("15"); setSpeechStatus("");
    setSpeechSource(undefined); setSpeech(undefined); setSpeechError(null);
  };
  const retainSpeechSource = (file: File, prepared: AtlasVisualReference) => {
    clearSpeech();
    if (prepared.kind === "video") setSpeechSource(file);
  };
  const reading = useRef(false);
  const mounted = useRef(false);
  const [files, setFiles] = useState<AtlasTextAttachment[]>([]);
  const [fileBusy, setFileBusy] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const youtubeIds = attachmentsEnabled ? findYouTubeVideoIds(draft) : [];
  const youtubeMismatch = attachmentsEnabled && mismatchedYouTubeTranscript(youtubeIds, files);
  const directVideoLinks = visionEnabled ? findDirectVideoLinks(draft) : [];
  const directVideoMismatch = Boolean(visionEnabled && visual && visualSource && (directVideoLinks.length !== 1 || directVideoLinks[0] !== visualSource));
  const attachTranscript = (attachment: AtlasTextAttachment) => {
    if (!attachmentsEnabled || streaming || reading.current || accessLocked) return false;
    const next = [...files, attachment];
    if (!validateAtlasAttachments(speech ? [...next, speech] : next)) { setFileError("Choose distinct files within the existing three-file and 6,000-character limits."); return false; }
    setFiles(next);
    setFileError(null);
    return true;
  };
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; linkImport.current?.abort(); audioImport.current?.abort(); }; }, []);
  const selectFiles = async (incoming: File[]) => {
    if (!attachmentsEnabled || streaming || reading.current || accessLocked || !incoming.length) return;
    setFileError(null);

    const visuals = incoming.filter(file =>
      atlasVisualKind(file) || /^(image|video)\//i.test(file.type)
    );

    if (visionEnabled && visuals.length) {
      if (incoming.length !== 1) {
        setFileError("Attach one image or video at a time.");
        return;
      }
      await selectVisual(visuals[0]);
      return;
    }

    if (files.length + incoming.length > ATLAS_ATTACHMENT_MAX_FILES) { setFileError("Choose at most three files."); return; }
    reading.current = true;
    setFileBusy(true);
    try {
      const next = [...files];
      for (const file of incoming) {
        if (!mounted.current) return;
        next.push(await readAtlasReferenceFile(file));
        if (!validateAtlasAttachments(speech ? [...next, speech] : next)) throw new Error("Choose distinct files with at most 6,000 extracted characters total.");
      }
      if (!validateAtlasAttachments(speech ? [...next, speech] : next)) throw new Error("Choose distinct files with at most 6,000 characters total.");
      if (mounted.current) setFiles(next);
    } catch (e) { if (mounted.current) setFileError(e instanceof Error ? e.message : "Could not read file."); }
    finally { reading.current = false; if (mounted.current) setFileBusy(false); }
  };
  const selectVisual = async (file: File | undefined) => {
    if (!file || !visionEnabled || streaming || reading.current || accessLocked) return;
    reading.current = true; setFileBusy(true); setVisualError(null); setFileError(null);
    try {
      const prepared = await readAtlasVisual(file);
      if (mounted.current) { setVisual(prepared); setVisualSource(undefined); retainSpeechSource(file, prepared); }
    } catch (caught) { if (mounted.current) setVisualError(caught instanceof Error ? caught.message : "Could not prepare visual reference."); }
    finally { reading.current = false; if (mounted.current) setFileBusy(false); }
  };
  const importDirectVideo = async (url: string) => {
    if (!visionEnabled || streaming || accessChecking || reading.current || accessLocked || directVideoLinks.length !== 1 || directVideoLinks[0] !== url) return;
    const controller = new AbortController();
    linkImport.current = controller;
    reading.current = true; setFileBusy(true); setVisualError(null); setFileError(null);
    try {
      const file = await fetchAtlasDirectVideo(url, controller.signal);
      if (controller.signal.aborted || !mounted.current) return;
      const prepared = await readAtlasVisual(file);
      if (!controller.signal.aborted && mounted.current) { setVisual(prepared); setVisualSource(url); retainSpeechSource(file, prepared); }
    } catch (caught) {
      if (mounted.current && !controller.signal.aborted) setVisualError(caught instanceof Error ? caught.message : "Could not import linked video.");
    } finally {
      if (linkImport.current === controller) {
        linkImport.current = null;
        reading.current = false;
        if (mounted.current) setFileBusy(false);
      }
    }
  };
  const resample = async (range?: {start:number; seconds:number}) => {
    if (!speechSource || !visionEnabled || streaming || accessChecking || accessLocked || reading.current || directVideoMismatch) return;
    reading.current = true; setFileBusy(true); setVisualError(null);
    try {
      const next = await videoSheet(speechSource,range);
      if (mounted.current) {
        setVisual(next); setClip(range); setSpeech(undefined); setSpeechError(null);
      }
    } catch (reason) {
      if (mounted.current) setVisualError(reason instanceof Error ? reason.message : "Cannot sample this section.");
    } finally {
      reading.current = false;
      if (mounted.current) setFileBusy(false);
    }
  };
  const loadSpeech = async (cloud = false) => {
    if ((cloud && (!audioPilotUserId || clip)) || !audioEnabled || !speechSource || speech || !visual || visual.kind !== "video" ||
        streaming || accessChecking || accessLocked || reading.current || directVideoMismatch || files.length) return;
    const controller = new AbortController();
    audioImport.current = controller;
    reading.current = true; setFileBusy(true); setSpeechError(null);
    try {
      setSpeechStatus(cloud ? "Requesting speech transcription…" : "Reading audio locally…");
      const attachment = cloud && audioPilotUserId
        ? await transcribeSelectedAtlasVideo(speechSource, audioPilotUserId, controller.signal)
        : await localSpeech(speechSource, clip?.start ?? 0, clip?.seconds ?? 120, controller.signal, setSpeechStatus);
      if (mounted.current && !controller.signal.aborted) {
        if (!validateAtlasAttachments([...files, attachment])) throw new Error("Remove another text attachment to make room for the speech transcript, then retry.");
        setSpeech(attachment);
      }
    } catch (caught) {
      if (mounted.current && !controller.signal.aborted) setSpeechError(caught instanceof Error ? caught.message : "Could not transcribe speech.");
    } finally {
      if (audioImport.current === controller) {
        audioImport.current = null; reading.current = false;
        if (mounted.current) setSpeechStatus("");
        if (mounted.current) setFileBusy(false);
      }
    }
  };
  const lastComposerFocusKey = useRef(composerFocusKey);
  const renderedMessageKeys = useRef(new Set<string>());
  const previousMessageCount = useRef(messages.length);
  const reducedMotion = useReducedMotion() || (experienceEnabled && focusMode);
  const viewTransition = reducedMotion ? { duration: 0 } : { duration: 0.3, ease: atlasEase };

  const resizeTextarea = () => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.style.height = "auto";
    textarea.style.height = `${Math.min(textarea.scrollHeight, 192)}px`;
  };

  useEffect(() => {
    resizeTextarea();
  }, [draft]);

  useEffect(() => {
    if (composerFocusKey === lastComposerFocusKey.current) return;
    lastComposerFocusKey.current = composerFocusKey;
    window.requestAnimationFrame(() => textareaRef.current?.focus());
  }, [composerFocusKey]);

  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: streaming ? "auto" : "smooth",
    });
  }, [messages, streaming, error]);

  useEffect(() => {
    if (messages.length === 0) {
      renderedMessageKeys.current.clear();
      previousMessageCount.current = 0;
      return;
    }

    if (messages.length < previousMessageCount.current) {
      renderedMessageKeys.current = new Set(
        messages.map((message, index) => `${message.role}-${index}`),
      );
    }

    messages.forEach((message, index) => {
      renderedMessageKeys.current.add(`${message.role}-${index}`);
    });
    previousMessageCount.current = messages.length;
  }, [messages]);

  const latest = messages.at(-1);
  const choices = guidanceChoices(draft, latest?.role === "assistant" ? latest.content : "", Boolean(files.length || visual));

  const preparePrompt = (prompt: string) => {
    onPreparePrompt(prompt);
    window.requestAnimationFrame(() => textareaRef.current?.focus());
  };

  const submit = () => {
    if (accessChecking) return; // Retain the locally selected file until the same account is verified again.
    if ((!draft.trim() && !(attachmentsEnabled && files.length) && !(visionEnabled && visual)) || streaming || reading.current || youtubeMismatch || directVideoMismatch) return;
    if (speech && (!audioEnabled || !visual || visual.kind !== "video")) {
      setSpeechError("Audio access or the selected video changed. Remove the speech transcript before sending.");
      return;
    }
    const sendFiles = speech ? [...files, speech] : files;
    if (sendFiles.length && !validateAtlasAttachments(sendFiles)) { setFileError("Attachments exceed the text limit."); return; }
    const accepted = onSubmit(
      attachmentsEnabled && sendFiles.length ? sendFiles : undefined,
      visionEnabled ? visual : undefined
    );

    if (!accepted) {
      const message = "Atlas is not ready. Your attachments have been kept.";
      if (visionEnabled) setVisualError(message);
      else setFileError(message);
      return;
    }
    setVisual(undefined);
    setVisualSource(undefined);
    clearSpeech();
    setVisualError(null);
    setFiles([]);
    setFileError(null);
  };

  if (accessLocked) {
    return (
      <section className="grid min-h-0 flex-1 place-items-center px-6 py-10 text-center" aria-label="Atlas Workspace access">
        <div className="max-w-sm">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-full border border-atlas-border bg-atlas-surface text-atlas-accent">
            <Lock className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2 className="mt-5 text-lg font-semibold text-atlas-foreground">Atlas Workspace is a Builder feature</h2>
          <p className="mt-2 text-sm leading-6 text-atlas-muted">Upgrade to continue conversations, save your project memory, and build with Atlas.</p>
          <Link to="/pricing" className="mt-5 inline-flex h-10 items-center rounded-md bg-atlas-accent px-4 text-sm font-semibold text-atlas-button-foreground transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atlas-accent focus-visible:ring-offset-2 focus-visible:ring-offset-atlas-background">
            Explore plans
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section className="flex min-h-0 flex-1 flex-col" aria-label="Atlas conversation">
      <div ref={scrollRef} className="atlas-scrollbar relative min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <AnimatePresence initial={false} mode="popLayout">
          {messages.length === 0 ? (
            <motion.div
              key="atlas-welcome"
              className="mx-auto flex min-h-full max-w-3xl flex-col items-center justify-center px-5 py-8 text-center sm:px-8 sm:py-12"
              initial={reducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reducedMotion ? undefined : { opacity: 0, y: -4 }}
              transition={viewTransition}
            >
              <div className="atlas-welcome-orb"><AtlasOrb state={orbState} enhanced={experienceEnabled} theme={experienceTheme} showContextIcons={experienceEnabled && !focusMode} /></div>
              <p className="atlas-welcome-kicker mt-7 text-[11px] font-medium uppercase tracking-[0.28em] text-atlas-muted">Atlas 3.0</p>
              <h1 className="atlas-welcome-heading mt-3 font-display text-3xl font-semibold tracking-tight text-atlas-foreground sm:text-4xl">What&apos;s your next move?</h1>
              <p className="atlas-welcome-subtitle mt-3 text-sm text-atlas-muted sm:text-base">Your mentor. Your partner. Your potential.</p>

              <div className="atlas-welcome-cards mt-8 grid w-full grid-cols-1 gap-2 text-left sm:grid-cols-2">
                {starterCards.map((card) => (
                  <button
                    key={card.label}
                    type="button"
                    onClick={() => preparePrompt(card.prompt)}
                    className="atlas-suggestion-card group rounded-lg border border-atlas-border bg-atlas-surface px-4 py-3 text-left hover:border-atlas-accent/60 hover:bg-atlas-surface/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atlas-accent"
                  >
                    <span className="block text-sm font-medium text-atlas-foreground">{card.label}</span>
                    <span className="mt-1 block text-xs leading-5 text-atlas-muted">{card.description}</span>
                  </button>
                ))}
              </div>

              {learningContent && <div className="mt-5 w-full text-left">{learningContent}</div>}
              {error && <ConversationError error={error} canUpgrade={errorCanUpgrade} onRetry={onRetry} />}
            </motion.div>
          ) : (
            <motion.div
              key="atlas-thread"
              className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-6 sm:px-8 sm:py-8"
              initial={reducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reducedMotion ? undefined : { opacity: 0, y: -4 }}
              transition={viewTransition}
            >
              {messages.map((message, index) => {
                const messageKey = `${message.role}-${index}`;
                const isUser = message.role === "user";
                const isPending = !isUser && !message.content && streaming;
                const experience = !isUser ? splitAtlasExperience(message.content, streaming && index === messages.length - 1) : null;
                const shouldEnter = !reducedMotion && !renderedMessageKeys.current.has(messageKey);

                return (
                  <AtlasMessageMotion
                    key={messageKey}
                    className={isUser ? "ml-auto max-w-[88%] sm:max-w-[76%]" : "max-w-[95%] sm:max-w-[88%]"}
                    shouldEnter={shouldEnter}
                  >
                    {isUser ? (
                      <div className="rounded-2xl rounded-br-sm border border-atlas-border bg-atlas-surface px-4 py-3 text-sm leading-6 text-atlas-foreground">
                        {message.content}
                      </div>
                    ) : (
                      <div className="group">
                        <div className="mb-2 flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.18em] text-atlas-muted">
                          <span>Atlas</span>
                          {isPending && <span className="normal-case tracking-normal">thinking</span>}
                        </div>
                        {isPending ? <TypingIndicator /> : <>
                          <MarkdownMessage content={experience?.text ?? message.content} />
                          {experienceEnabled && experience?.card && <AtlasExperienceCard key={message.content} card={experience.card} canPreparePrompt={!streaming && !draft.trim() && !files.length && !fileBusy && !visual} onPreparePrompt={preparePrompt} />}
                          {!experienceEnabled && experience?.card && <p className="mt-3 whitespace-pre-wrap break-words text-sm text-atlas-muted">{atlasExperiencePlainText(message.content).slice(experience.text.length).trim()}</p>}
                          {experienceEnabled && experience?.state === "pending" && <p className="mt-2 text-xs text-atlas-muted" role="status">Preparing an interactive activity…</p>}
                          {experienceEnabled && experience?.state === "invalid" && <p className="mt-2 text-xs text-atlas-muted">Interactive activity unavailable. The explanation above is still available.</p>}
                        </>}
                        {!isPending && message.content && (
                          <div className="mt-1 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                            <CopyButton value={experience?.state === "pending" ? experience.text : atlasExperiencePlainText(message.content)} />
                          </div>
                        )}
                      </div>
                    )}
                  </AtlasMessageMotion>
                );
              })}
              {learningContent && <div className="w-full max-w-2xl">{learningContent}</div>}
              {error && <ConversationError error={error} canUpgrade={errorCanUpgrade} onRetry={onRetry} />}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="shrink-0 border-t border-atlas-border bg-atlas-background px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 sm:px-5">
        <div className="mx-auto max-w-4xl">
          {mentorStyle !== undefined && onMentorStyleChange && (
            <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-atlas-muted">
              <label className="flex items-center gap-2">
                Mentor style
                <select
                  value={mentorStyle}
                  disabled={streaming || accessLocked}
                  className="rounded-md border border-atlas-border bg-atlas-surface px-2 py-1 text-xs text-atlas-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atlas-accent"
                  onChange={event => { if (isMentorStyle(event.target.value)) onMentorStyleChange(event.target.value); }}
                >
                  {MENTOR_STYLES.map(style => <option key={style} value={style}>{MENTOR_STYLE_LABELS[style]}</option>)}
                </select>
              </label>
              <span>{MENTOR_STYLE_DESCRIPTIONS[mentorStyle]} {!mentorStylePersisted && "Saved for this session only."}</span>
            </div>
          )}
          {visionUnavailableReason && <p className="mb-2 text-xs text-atlas-muted">{visionUnavailableReason}</p>}
          {accessChecking && <p role="status" className="mb-2 text-xs text-atlas-muted">Checking Atlas access… your attachments will be kept.</p>}
          {attachmentsEnabled && <div className="mb-2 space-y-2">
            {youtubeIds.length === 1 && <AtlasYouTubeReference key={youtubeIds[0]} videoId={youtubeIds[0]} availableChars={ATLAS_ATTACHMENT_MAX_CHARS - files.reduce((sum, file) => sum + file.text.length, 0)} disabled={streaming || fileBusy || accessLocked || files.length >= ATLAS_ATTACHMENT_MAX_FILES || youtubeMismatch} attached={files.some(file => file.name === youtubeTranscriptName(youtubeIds[0]))} onAttach={attachTranscript} />}
            {youtubeIds.length > 1 && <p role="status" className="text-xs text-atlas-muted">To import a transcript, use one YouTube video link per draft.</p>}
            {youtubeMismatch && <p role="alert" className="text-xs text-atlas-foreground">The attached YouTube transcript belongs to a different video. Remove it or restore its matching video link before sending.</p>}
            {!!files.length && <div className="flex flex-wrap gap-2">{files.map(file => <div key={file.name} className="flex min-w-0 max-w-full items-center gap-2 rounded-lg border border-atlas-border bg-atlas-surface px-2 py-1.5 text-xs text-atlas-foreground">
              <FileText className="h-4 w-4 shrink-0 text-atlas-accent" aria-hidden="true" />
              <span className="min-w-0 truncate" title={file.name}>{file.name} <span className="text-atlas-muted">· {atlasFileKind(file.name)}</span></span>
              <button type="button" disabled={fileBusy || streaming} onClick={() => { setFiles(prev => prev.filter(item => item.name !== file.name)); setFileError(null); }} aria-label={`Remove ${file.name}`} className="rounded p-1 hover:bg-atlas-background focus-visible:ring-2 focus-visible:ring-atlas-accent disabled:opacity-40"><X className="h-4 w-4" /></button>
            </div>)}</div>}
            {fileError && <p role="alert" className="text-xs text-atlas-foreground">{fileError}</p>}
            {fileBusy && <p role="status" className="text-xs text-atlas-muted">Preparing attachment locally…</p>}
            {!!files.length && <details className="rounded border border-atlas-border p-2 text-xs text-atlas-muted"><summary className="cursor-pointer">Review extracted text before sending</summary>{files.map(file => <div key={file.name} className="mt-2"><p>{file.name}</p><pre className="max-h-40 overflow-auto whitespace-pre-wrap break-words text-atlas-foreground">{file.text}</pre></div>)}</details>}
            {!!files.length && <p className="text-xs text-atlas-muted">{files.reduce((sum, file) => sum + file.text.length, 0).toLocaleString()} / 6,000 characters. Only extracted text is sent to the AI when you send. Image OCR reads English text, not visual design; PDF, Word and Excel extraction omits images/layout. Use captions for video/audio; original media is not sent. Do not attach passwords or private keys. Replies may be saved in your usual history. Saved learning plans are not changed by file review.</p>}
          </div>}
          {visionEnabled && <div className="mb-2 max-h-[42vh] space-y-2 overflow-y-auto text-xs text-atlas-muted">
            {directVideoLinks.length === 1 && visualSource !== directVideoLinks[0] && <div className="rounded-lg border border-atlas-border bg-atlas-surface p-2.5">
              <p className="font-medium text-atlas-foreground">Direct video file detected</p>
              <p className="mt-1 leading-5">Atlas cannot inspect the link until you load samples. Load 4–8 timestamped visual samples (based on clip length) from an MP4 or WebM up to 25 MB and 5 minutes. Your browser contacts the file host and uses your data. Only load media you own or have permission to analyze. Speech can be added separately when available. Motion between samples is unknown.</p>
              <button type="button" disabled={streaming || fileBusy || accessChecking || accessLocked} onClick={() => void importDirectVideo(directVideoLinks[0])} className="mt-2 rounded-md bg-atlas-accent px-3 py-1.5 font-medium text-atlas-button-foreground disabled:opacity-40">Load visual samples</button>
            </div>}
            {directVideoLinks.length > 1 && <p role="status">Use one direct video file link per message.</p>}
            {fileBusy && linkImport.current && <div className="flex items-center gap-2" role="status"><span>Importing linked video…</span><button type="button" onClick={() => linkImport.current?.abort()} className="font-medium text-atlas-accent">Cancel import</button></div>}
            {directVideoMismatch && <p role="alert" className="text-atlas-foreground">The loaded visual samples belong to a different link. Remove the preview or restore the original link before sending.</p>}
            {visualError && <p role="alert">{visualError}</p>}
            {visual && <div className="rounded-lg border border-atlas-border bg-atlas-surface p-3">
              <div className="flex items-center justify-between gap-2"><strong className="text-atlas-foreground">{visual.kind === "video" ? `${visualSource ? "Linked video" : "Video frame"} preview · ${visual.timestampsMs.length} sampled stills` : "Visual reference preview"}</strong><button type="button" disabled={streaming || fileBusy} className="rounded p-1 hover:bg-atlas-background" onClick={() => { setVisual(undefined); setVisualSource(undefined); setVisualError(null); clearSpeech(); }} aria-label="Remove visual reference"><X className="h-4 w-4" /></button></div>
              <img src={visual.dataUrl} alt={visual.kind === "video" ? `${visual.timestampsMs.length} sampled video frames with approximate times` : "Selected visual reference"} className="mt-2 max-h-64 max-w-full rounded object-contain" />
              <p className="mt-2 leading-5">Review before sending. The compressed preview and any reviewed text attachments are sent to Atlas on send. {audioEnabled ? "Intervening motion is unavailable; speech is separate and optional." : "Video audio and intervening motion are unavailable."} Normal metered credits apply. Only share authorized work; avoid identifiable photos of minors, personal data, identification documents, passwords and confidential material.</p>
              {visual.kind === "video" && speechSource && <div className="mt-3 space-y-2">
                <p className="font-medium text-atlas-foreground">{clip ? `Focused from ${clip.start}s for up to ${clip.seconds}s` : "Full clip overview"}</p>
                <fieldset disabled={streaming || fileBusy || accessChecking || accessLocked || directVideoMismatch} className="flex flex-wrap items-end gap-2">
                  <label>Start (s)<input className="block w-20 rounded bg-atlas-background p-2" type="number" min={0} max={299} value={clipStart} onChange={e=>setClipStart(e.target.value)}/></label>
                  <label>Length (s)<input className="block w-20 rounded bg-atlas-background p-2" type="number" min={1} max={120} value={clipLength} onChange={e=>setClipLength(e.target.value)}/></label>
                  <button type="button" disabled={!clipStart || !clipLength} className="rounded border border-atlas-border p-2 text-atlas-accent" onClick={()=>void resample({start:Number(clipStart),seconds:Number(clipLength)})}>Focus 8 frames</button>
                  {clip && <button type="button" className="p-2 underline" onClick={()=>void resample()}>Full overview</button>}
                </fieldset>
                <p>Choose 1–120 seconds for fast steps. Changing the preview clears its transcript.</p>
                {audioEnabled && !speech && (speechSource.size > ATLAS_AUDIO_SOURCE_MAX_BYTES
                  ? <p>Visuals only for files over 25 MB. Trim the file for speech.</p>
                  : <>
                    <p>English speech · {clip ? "focused section" : "first 2 minutes"}. On-device Whisper loads about 65 MB on first use, including model files from Hugging Face. Your audio stays on this device. Only use authorized recordings without sensitive details or identifiable minors.</p>
                    {files.length>0 && <p>Remove text files before transcribing.</p>}
                    {speechStatus ? <p role="status">{speechStatus} <button type="button" className="underline" onClick={()=>audioImport.current?.abort()}>Cancel</button></p> :
                      <button type="button" className="rounded-md bg-atlas-accent px-3 py-2 font-medium text-atlas-button-foreground disabled:opacity-40"
                        disabled={streaming || fileBusy || accessChecking || accessLocked || directVideoMismatch || files.length>0}
                        onClick={()=>void loadSpeech()}>Transcribe on device</button>}
                    {audioPilotUserId && !clip && !speechStatus && <details>
                      <summary>Optional cloud transcription</summary>
                      <p>Send the first two minutes of audio to OpenAI using the separate paid audio budget.</p>
                      <button type="button" disabled={streaming || fileBusy || accessChecking || accessLocked || directVideoMismatch || files.length>0}
                        onClick={()=>void loadSpeech(true)}>Send audio to OpenAI</button>
                    </details>}
                  </>)}
              </div>}
              {speech && <details className="mt-3 rounded-md border border-atlas-border p-2">
                <summary className="cursor-pointer font-medium">Speech excerpt · review before sending</summary>
                <p className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap">{speech.text}</p>
                <button type="button" disabled={fileBusy || streaming} onClick={() => { setSpeech(undefined); setSpeechError(null); }} className="mt-2 underline">Remove speech excerpt</button>
              </details>}
              {speechError && <p className="mt-2" role="alert">{speechError}</p>}
            </div>}
            {fileBusy && !attachmentsEnabled && <p role="status">Preparing reference locally…</p>}
          </div>}
          {!streaming && !fileBusy && !accessChecking && !accessLocked && choices.length > 0 && (
            <div className="mb-2 flex items-center gap-2 overflow-x-auto py-1 text-xs" role="group" aria-label="Optional project preferences">
              <span className="shrink-0 text-atlas-muted">{choices === routes ? "How should we do this?" : choices === budgets ? "Budget?" : choices === devices ? "Device?" : "Next?"}</span>
              {choices.map(choice => {
                const next = addChoice(draft, choice);
                return <button key={choice} type="button" disabled={next.length > 2000}
                  className="shrink-0 rounded-full border border-atlas-border bg-atlas-surface px-3 py-2 text-atlas-foreground hover:border-atlas-accent focus-visible:ring-2 focus-visible:ring-atlas-accent disabled:opacity-40"
                  onClick={() => preparePrompt(next)}>{choice}</button>;
              })}
            </div>
          )}
          <form
            onSubmit={(event) => {
              event.preventDefault();
              submit();
            }}
            className="flex items-end gap-2 rounded-xl border border-atlas-border bg-atlas-surface p-2 shadow-[0_-8px_30px_rgba(0,0,0,0.08)] focus-within:border-atlas-accent/70"
          >
            {attachmentsEnabled && (
              <label className="relative grid h-11 w-11 shrink-0 place-items-center rounded-lg text-atlas-muted hover:bg-atlas-background hover:text-atlas-accent focus-within:ring-2 focus-within:ring-atlas-accent has-[:disabled]:opacity-40" title={visionEnabled ? "Attach files, images or videos" : "Attach documents or extract image text"}>
                <Paperclip className="h-5 w-5" aria-hidden="true" />
                <input type="file" multiple aria-label="Attach reference files" accept={visionEnabled ? ATLAS_ATTACHMENT_ACCEPT + ',' + ATLAS_VISUAL_ACCEPT : ATLAS_ATTACHMENT_ACCEPT} disabled={streaming || fileBusy || files.length >= ATLAS_ATTACHMENT_MAX_FILES} className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed" onChange={event => { const picked = Array.from(event.currentTarget.files ?? []); event.currentTarget.value = ""; void selectFiles(picked); }} />
              </label>
            )}
            {visionEnabled && (
              <label className="relative grid h-11 w-11 shrink-0 place-items-center rounded-lg text-atlas-muted hover:bg-atlas-background hover:text-atlas-accent focus-within:ring-2 focus-within:ring-atlas-accent has-[:disabled]:opacity-40" title="Select a photo or video">
                <ScanEye className="h-5 w-5" aria-hidden="true" />
                <input type="file" aria-label="Upload image or video" accept={ATLAS_VISUAL_ACCEPT} disabled={streaming || fileBusy} className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed" onChange={event => { const picked = event.currentTarget.files?.[0]; event.currentTarget.value = ""; void selectVisual(picked); }} />
              </label>
            )}
            <textarea
              ref={textareaRef}
              value={draft}
              onChange={(event) => onDraftChange(event.target.value)}
              onInput={resizeTextarea}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  submit();
                }
              }}
              rows={1}
              maxLength={2000}
              disabled={streaming}
              placeholder="Ask Atlas anything..."
              className="max-h-48 min-h-11 min-w-0 flex-1 resize-none bg-transparent px-2 py-2 text-sm leading-6 text-atlas-foreground outline-none placeholder:text-atlas-muted disabled:cursor-not-allowed disabled:opacity-60"
              aria-label="Ask Atlas anything"
            />
            <button
              type="submit"
              disabled={accessChecking || streaming || fileBusy || youtubeMismatch || directVideoMismatch || (!draft.trim() && !(attachmentsEnabled && files.length) && !(visionEnabled && visual))}
              className="atlas-send-button grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-atlas-accent text-atlas-button-foreground disabled:cursor-not-allowed disabled:opacity-35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atlas-accent focus-visible:ring-offset-2 focus-visible:ring-offset-atlas-surface"
              aria-label={streaming ? "Atlas is responding" : "Send message"}
            >
              {streaming ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Send className="h-4 w-4" aria-hidden="true" />}
            </button>
          </form>
          <p className="px-1 pt-2 text-[11px] text-atlas-muted"><span className="hidden sm:inline">Enter to send · Shift + Enter for a new line{(attachmentsEnabled || visionEnabled) && " · "}</span>{visionEnabled ? "Photos up to 25 MB · Local videos up to 250 MB / 5 min · Direct MP4/WebM links up to 25 MB" : attachmentsEnabled ? "Text, documents, image OCR or captions · 3 files / 6,000 extracted chars" : null}</p>
        </div>
      </div>
    </section>
  );
}

function TypingIndicator() {
  return (
    <span className="atlas-processing-indicator flex h-8 items-center gap-1" aria-label="Atlas is typing" role="status">
      {[0, 1, 2].map((dot) => (
        <span key={dot} className="atlas-processing-dot h-1.5 w-1.5 rounded-full bg-atlas-muted" style={{ "--atlas-dot-index": dot } as CSSProperties} />
      ))}
    </span>
  );
}

function ConversationError({ error, canUpgrade, onRetry }: { error: string; canUpgrade: boolean; onRetry?: () => void }) {
  return (
    <div className="mt-2 flex max-w-xl items-start justify-between gap-3 rounded-lg border border-atlas-border bg-atlas-surface px-3 py-3 text-left" role="alert">
      <p className="text-sm leading-6 text-atlas-foreground">{error}</p>
      <div className="flex shrink-0 items-center gap-1">
        {canUpgrade && <Link to="/pricing" className="rounded-md px-2 py-1 text-xs font-medium text-atlas-accent hover:bg-atlas-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atlas-accent">Plans</Link>}
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-atlas-accent hover:bg-atlas-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atlas-accent"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Retry
          </button>
        )}
      </div>
    </div>
  );
}
