import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { BookOpen, Lock, Plus, Search, ImagePlus, Download, Trash2 } from "lucide-react";
import ReactMarkdown from "react-markdown";
import { z } from "zod";
import { useAuth } from "@/hooks/useAuth";
import { supabaseWithLocalTypes as supabase } from "@/integrations/supabase/migrationClient";
import type { Json } from "@/integrations/supabase/types";
import { Button } from "@/components/ui/button";

const templates = [
  { name: "Blank page", prompt: "Write whatever is on your mind..." },
  { name: "Daily reflection", prompt: "How was today? What went well? What would you change?" },
  { name: "Brain dump", prompt: "Get everything out of your head..." },
  { name: "Vision board", prompt: "Describe your future. Attach images that inspire you." },
  { name: "Goal planner", prompt: "What is your goal? Why does it matter? What is the next step?" },
  { name: "Idea notebook", prompt: "Capture your idea before you forget it." },
];

const entrySchema = z.object({
  id: z.string().uuid(),
  title: z.string().max(120),
  body: z.string().max(20000),
  template: z.string().max(40),
  createdAt: z.string().datetime(),
  images: z.array(
    z.string().max(350000)
      .regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/)
  ).max(4),
});

const notebookSchema = z.object({
  goal: z.number().int().min(0).max(7),
  entries: z.array(entrySchema).max(200),
});

type Entry = z.infer<typeof entrySchema>;
type Notebook = z.infer<typeof notebookSchema>;

function localDay(value: Date) {
  return [
    value.getFullYear(),
    String(value.getMonth() + 1).padStart(2, "0"),
    String(value.getDate()).padStart(2, "0"),
  ].join("-");
}

async function compressImage(file: File): Promise<string> {
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)
      || file.size > 12 * 1024 * 1024) {
    throw new Error("Choose a PNG, JPEG or WebP image under 12 MB.");
  }

  const bitmap = await createImageBitmap(file);

  try {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Image processing is unavailable.");

    let scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));

    for (let i = 0; i < 6; i++) {
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

      const data = canvas.toDataURL("image/jpeg", 0.72);
      if (data.length <= 350000) return data;
      scale *= 0.75;
    }

    throw new Error("This image could not be compressed.");
  } finally {
    bitmap.close();
  }
}

export default function Journal() {
  const { user } = useAuth();
  return user ? <JournalWorkspace key={user.id} userId={user.id} /> : null;
}

function JournalWorkspace({ userId }: { userId: string }) {
  const [book, setBook] = useState<Notebook | null>(null);
  const [saved, setSaved] = useState<Notebook | null>(null);
  const [revision, setRevision] = useState<number | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [imageError, setImageError] = useState("");
  const busyRef = useRef(false);
  const mounted = useRef(false);
  const editor = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    let active = true;

    void (async () => {
      try {
        const result = await supabase
          .from("learner_journals")
          .select("entries,weekly_goal,revision")
          .eq("user_id", userId)
          .maybeSingle();

        if (result.error) throw result.error;

        const parsed = notebookSchema.parse({
          goal: result.data?.weekly_goal ?? 5,
          entries: result.data?.entries ?? [],
        });

        if (!active) return;

        setBook(parsed);
        setSaved(parsed);
        setRevision(result.data?.revision ?? null);
        setSelected(parsed.entries[0]?.id ?? null);
      } catch {
        if (active) setError("Unable to load your journal. Please reload.");
      }
    })();

    return () => { active = false; };
  }, [userId]);

  const dirty = book !== null &&
    JSON.stringify(book) !== JSON.stringify(saved);

  const save = useCallback(async () => {
    if (!book || !dirty || busyRef.current) return;

    if (!notebookSchema.safeParse(book).success) {
      setError("An entry exceeds the allowed limits.");
      return;
    }

    if (new TextEncoder().encode(JSON.stringify(book.entries)).length > 1900000) {
      setError("Your journal is full. Export and remove unused images or entries.");
      return;
    }

    busyRef.current = true;
    setBusy(true);
    setError("");

    try {
      const nextRevision = (revision ?? -1) + 1;
      const values = {
        entries: book.entries as unknown as Json,
        weekly_goal: book.goal,
        revision: nextRevision,
      };

      const result = revision === null
        ? await supabase.from("learner_journals")
            .insert({ user_id: userId, ...values })
            .select("revision").maybeSingle()
        : await supabase.from("learner_journals")
            .update(values)
            .eq("user_id", userId)
            .eq("revision", revision)
            .select("revision").maybeSingle();

      if (result.error || !result.data) {
        throw new Error("Save rejected");
      }

      if (mounted.current) {
        setSaved(book);
        setRevision(result.data.revision);
      }
    } catch {
      if (mounted.current) {
        setError("Could not save. Check your connection. If another device changed this journal, export your draft before reloading.");
      }
    } finally {
      busyRef.current = false;
      if (mounted.current) setBusy(false);
    }
  }, [book, dirty, revision, userId]);

  useEffect(() => {
    if (!dirty || busy || error || uploading) return;

    const timer = window.setTimeout(() => void save(), 900);
    return () => window.clearTimeout(timer);
  }, [dirty, busy, error, uploading, save]);

  useEffect(() => {
    if (!dirty) return;

    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };

    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  const current = book?.entries.find(entry => entry.id === selected);

  function updateEntry(id: string, changes: Partial<Entry>) {
    setBook(previous => previous ? {
      ...previous,
      entries: previous.entries.map(entry =>
        entry.id === id ? { ...entry, ...changes } : entry
      ),
    } : previous);
  }

  function createEntry(template: string) {
    if (!book || book.entries.length >= 200) return;

    const entry: Entry = {
      id: crypto.randomUUID(),
      title: "",
      body: "",
      template,
      createdAt: new Date().toISOString(),
      images: [],
    };

    setBook(previous => previous ? {
      ...previous,
      entries: [entry, ...previous.entries],
    } : previous);

    setSelected(entry.id);
    setPreview(false);
    setQuery("");
  }

  async function addImages(files: File[]) {
    if (!current || uploading || !files.length) return;

    const id = current.id;
    const remaining = 4 - current.images.length;
    setImageError("");

    if (files.length > remaining) {
      setImageError("Each entry supports up to four images.");
      return;
    }

    setUploading(true);

    try {
      const images = await Promise.all(files.map(compressImage));

      if (!mounted.current) return;

      setBook(previous => previous ? {
        ...previous,
        entries: previous.entries.map(entry => entry.id === id
          ? { ...entry, images: [...entry.images, ...images].slice(0, 4) }
          : entry),
      } : previous);
    } catch {
      if (mounted.current) {
        setImageError("Image unavailable. Try a smaller PNG, JPEG or WebP.");
      }
    } finally {
      if (mounted.current) setUploading(false);
    }
  }

  function format(prefix: string, suffix = "") {
    if (!current) return;

    const start = editor.current?.selectionStart ?? current.body.length;
    const end = editor.current?.selectionEnd ?? start;
    const selection = current.body.slice(start, end) || "text";
    const next = current.body.slice(0, start) +
      prefix + selection + suffix + current.body.slice(end);

    if (next.length <= 20000) updateEntry(current.id, { body: next });
  }

  function exportJournal() {
    if (!book) return;

    const file = new Blob([JSON.stringify(book, null, 2)], {
      type: "application/json",
    });

    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = "careersourcer-journal.json";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  if (!book) {
    return <main className="min-h-screen p-8">
      <Link to="/atlas">Back to Atlas</Link>
      <p className="mt-6">{error || "Loading your private journal..."}</p>
      {error && <Button onClick={() => window.location.reload()}>Retry</Button>}
    </main>;
  }

  const monday = new Date();
  monday.setHours(0, 0, 0, 0);
  monday.setDate(monday.getDate() - (monday.getDay() + 6) % 7);

  const writtenDays = new Set(
    (saved?.entries ?? [])
      .filter(entry => entry.body.trim() || entry.images.length)
      .map(entry => localDay(new Date(entry.createdAt)))
  );

  const week = Array.from({ length: 7 }, (_, index) => {
    const day = new Date(monday);
    day.setDate(monday.getDate() + index);
    return { label: ["M", "T", "W", "T", "F", "S", "S"][index],
      written: writtenDays.has(localDay(day)) };
  });

  const completed = week.filter(day => day.written).length;
  const percent = book.goal ? Math.min(100, Math.round(completed / book.goal * 100)) : 0;

  const filtered = book.entries.filter(entry =>
    (entry.title + " " + entry.body).toLowerCase().includes(query.toLowerCase())
  );

  return (
    <main className="mx-auto min-h-screen max-w-7xl px-4 py-6 text-foreground sm:px-8">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link to="/atlas" className="text-sm text-muted-foreground"
            onClick={event => {
              if (dirty && !window.confirm("Leave with unsaved journal changes?")) event.preventDefault();
            }}>Back to Atlas</Link>
          <h1 className="mt-3 flex items-center gap-3 text-3xl font-bold">
            <BookOpen className="text-primary" /> My Journal
          </h1>
          <p className="mt-2 flex items-center gap-2 text-sm text-muted-foreground">
            <Lock className="h-4 w-4" /> Your thoughts. Your space.
          </p>
        </div>
        <Button variant="outline" onClick={exportJournal}>
          <Download className="mr-2 h-4 w-4" /> Export
        </Button>
      </header>

      <div className="grid gap-6 lg:grid-cols-[290px_minmax(0,1fr)]">
        <aside className="space-y-5">
          <section className="rounded-2xl border bg-card p-5">
            <h2 className="font-semibold">Weekly writing goal</h2>
            <div className="mt-4 flex justify-between text-sm">
              <span>{completed} of {book.goal} days</span>
              <span>{book.goal ? percent + "%" : "Goal off"}</span>
            </div>
            {book.goal > 0 && (
              <progress className="mt-2 h-3 w-full accent-primary"
                value={percent} max={100} aria-label="Weekly journal progress" />
            )}
            <div className="mt-4 grid grid-cols-7 gap-1 text-center text-xs">
              {week.map((day, index) => (
                <div key={index}>
                  <div className={"mx-auto grid h-7 w-7 place-items-center rounded-full " +
                    (day.written ? "bg-primary text-primary-foreground" : "bg-muted")}>
                    {day.written ? "✓" : day.label}
                  </div>
                </div>
              ))}
            </div>
            <label className="mt-4 block text-xs text-muted-foreground">
              Writing days per week
              <select className="mt-1 w-full rounded-lg border bg-background p-2"
                value={book.goal}
                onChange={event => setBook(previous => previous
                  ? { ...previous, goal: Number(event.target.value) } : previous)}>
                <option value={0}>No goal</option>
                {[1,2,3,4,5,6,7].map(n =>
                  <option key={n} value={n}>{n} days</option>
                )}
              </select>
            </label>
            <p className="mt-2 text-xs text-muted-foreground">
              Counts days with saved writing or images. Your goal is optional.
            </p>
          </section>

          <section className="rounded-2xl border bg-card p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-semibold">Entries</h2>
              <Button size="icon" variant="ghost" aria-label="New entry"
                onClick={() => createEntry("Blank page")}>
                <Plus className="h-4 w-4" />
              </Button>
            </div>
            <label className="flex items-center gap-2 rounded-lg border px-3">
              <Search className="h-4 w-4 shrink-0" />
              <input value={query} onChange={event => setQuery(event.target.value)}
                placeholder="Search entries" aria-label="Search entries"
                className="min-w-0 w-full bg-transparent py-2 text-sm outline-none" />
            </label>

            <div className="mt-3 max-h-96 space-y-1 overflow-y-auto">
              {filtered.map(entry => (
                <button key={entry.id} onClick={() => {
                  setSelected(entry.id); setPreview(false);
                }} className={"block w-full rounded-lg p-3 text-left " +
                  (selected === entry.id ? "bg-muted" : "hover:bg-muted/50")}>
                  <span className="block truncate text-sm font-medium">
                    {entry.title || "Untitled entry"}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {new Date(entry.createdAt).toLocaleDateString()}
                  </span>
                </button>
              ))}
              {!filtered.length && <p className="p-3 text-sm text-muted-foreground">No entries found.</p>}
            </div>
            <p className="mt-2 text-xs text-muted-foreground">{book.entries.length}/200 entries</p>
          </section>
        </aside>

        <section className="min-w-0 space-y-5">
          <div className="rounded-2xl border bg-card p-5">
            <h2 className="mb-3 font-semibold">Start with a template</h2>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {templates.map(template => (
                <button key={template.name}
                  disabled={book.entries.length >= 200}
                  onClick={() => createEntry(template.name)}
                  className="rounded-xl border p-4 text-left transition-colors hover:border-primary disabled:opacity-50">
                  <span className="text-sm font-semibold">{template.name}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border bg-card p-5 sm:p-8">
            {!current ? (
              <p className="py-16 text-center text-muted-foreground">
                Choose a template to begin writing.
              </p>
            ) : (
              <>
                <div className="flex flex-wrap justify-between gap-2 text-xs text-muted-foreground">
                  <span>{new Date(current.createdAt).toLocaleDateString()}</span>
                  <span role="status">{busy ? "Saving..." : dirty ? "Unsaved changes" : "Saved privately"}</span>
                </div>
                <input value={current.title} maxLength={120}
                  aria-label="Journal title" placeholder="Give your entry a title"
                  onChange={event => updateEntry(current.id, { title: event.target.value })}
                  className="my-5 w-full bg-transparent text-2xl font-bold outline-none" />

                <div className="mb-4 flex flex-wrap gap-2 border-y py-3">
                  <Button size="sm" variant="ghost" onClick={() => format("**", "**")} aria-label="Bold">B</Button>
                  <Button size="sm" variant="ghost" onClick={() => format("*", "*")} aria-label="Italic"><i>I</i></Button>
                  <Button size="sm" variant="ghost" onClick={() => format("\n## ")}>Heading</Button>
                  <Button size="sm" variant="ghost" onClick={() => format("\n- ")}>List</Button>
                  <Button size="sm" variant="outline" onClick={() => setPreview(!preview)}>
                    {preview ? "Edit" : "Preview"}
                  </Button>
                </div>

                {preview ? (
                  <div className="prose prose-sm dark:prose-invert min-h-48 max-w-none break-words">
                    <ReactMarkdown skipHtml
                      disallowedElements={["img", "a"]}
                      unwrapDisallowed>
                      {current.body}
                    </ReactMarkdown>
                  </div>
                ) : (
                  <textarea ref={editor} value={current.body} maxLength={20000}
                    aria-label="Journal entry"
                    placeholder={templates.find(t => t.name === current.template)?.prompt}
                    onChange={event => updateEntry(current.id, { body: event.target.value })}
                    onPaste={event => {
                      const images = Array.from(event.clipboardData.files)
                        .filter(file => file.type.startsWith("image/"));
                      if (images.length) {
                        event.preventDefault();
                        void addImages(images);
                      }
                    }}
                    className="min-h-64 w-full resize-y bg-transparent text-sm leading-7 outline-none"
                  />
                )}

                <div className="grid gap-3 sm:grid-cols-2">
                  {current.images.map((image, index) => (
                    <div key={index} className="overflow-hidden rounded-xl border">
                      <img src={image} alt={"Journal attachment " + (index + 1)}
                        className="max-h-64 w-full object-contain" />
                      <Button size="sm" variant="ghost" onClick={() =>
                        updateEntry(current.id, {
                          images: current.images.filter((_, i) => i !== index),
                        })}>Remove image</Button>
                    </div>
                  ))}
                </div>

                <label className="mt-5 flex cursor-pointer items-center gap-2 rounded-xl border border-dashed p-4 text-sm">
                  <ImagePlus className="h-5 w-5" />
                  {uploading ? "Processing images..." : "Paste a screenshot or upload an image"}
                  <input type="file" multiple accept="image/png,image/jpeg,image/webp"
                    className="sr-only" disabled={uploading || current.images.length >= 4}
                    onChange={event => {
                      void addImages(Array.from(event.target.files ?? []));
                      event.target.value = "";
                    }} />
                </label>

                {imageError && <p role="alert" className="mt-2 text-sm text-destructive">{imageError}</p>}

                <div className="mt-6 flex flex-wrap items-center justify-between gap-2">
                  <Button disabled={!dirty || busy || uploading} onClick={() => void save()}>
                    Save now
                  </Button>
                  <Button variant="ghost" disabled={uploading} onClick={() => {
                    if (!window.confirm("Permanently remove this entry and its images?")) return;
                    setBook(previous => previous ? {
                      ...previous,
                      entries: previous.entries.filter(entry => entry.id !== current.id),
                    } : previous);
                    setSelected(null);
                  }}>
                    <Trash2 className="mr-2 h-4 w-4" /> Delete entry
                  </Button>
                </div>
              </>
            )}

            {error && (
              <div role="alert" className="mt-4 space-y-2 text-sm text-destructive">
                <p>{error}</p>
                <Button variant="outline" disabled={busy || uploading} onClick={() => void save()}>Retry save</Button>
              </div>
            )}
          </div>
        </section>
      </div>

      <footer className="mt-8 text-xs leading-6 text-muted-foreground">
        Journal entries are account-private and are not sent to Atlas.
        They are not end-to-end encrypted.
        Export your journal before deleting content you want to keep.
        Storage limit: approximately 2 MB per account.
      </footer>
    </main>
  );
}
