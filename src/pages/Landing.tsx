import { Link, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowRight, Compass, BookOpen, BarChart3, Target, Zap, User, LogIn, Users, Play, Pause } from "lucide-react";
import { useProgress } from "@/hooks/useProgress";
import { useAuth } from "@/hooks/useAuth";
import { AtlasIcon } from "@/components/career/AtlasIcon";
import { useState, useEffect, useRef } from "react";

const rotatingPhrases = [
  "Find your path.",
  "Learn by doing.",
  "Build your skills.",
  "Make something.",
  "Start where you are.",
];

function useRotatingText(phrases: string[], interval = 3000) {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setIndex((i) => (i + 1) % phrases.length), interval);
    return () => clearInterval(timer);
  }, [phrases.length, interval]);
  return phrases[index];
}

const fadeUp = (delay = 0) => ({
  initial: { opacity: 0, y: 20 },
  animate: { opacity: 1, y: 0 },
  transition: { delay, duration: 0.5, ease: [0.25, 0.46, 0.45, 0.94] as [number, number, number, number] },
});

const sectionFade = (delay = 0) => ({
  initial: { opacity: 0, y: 24 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: "-80px" as const },
  transition: { delay, duration: 0.5 },
});

function FloatingParticles() {
  const ref = useRef<HTMLCanvasElement>(null);
  const toggle = useRef<(() => void) | null>(null);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    const canvas = ref.current;
    const page = canvas?.parentElement;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !page || !ctx) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let animate = !reduced.matches;
    setRunning(animate);
    const dots = Array.from({ length: 240 }, () => ({
      x: Math.random(), y: Math.random(), speed: 16 + Math.random() * 16,
      radius: 1.1 + Math.random() * 0.95, phase: Math.random() * Math.PI * 2,
      dx: 0, dy: 0, opacity: 0.5 + Math.random() * 0.32,
    }));
    let width = 0, height = 0, frame = 0, last = 0, elapsed = 0;
    let pointer: { x: number; y: number } | null = null;

    const draw = (now: number) => {
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      elapsed += dt;
      ctx.clearRect(0, 0, width, height);
      const count = Math.min(dots.length, Math.ceil(width * height / 4050));
      const ease = 1 - Math.exp(-9 * dt);
      for (let i = 0; i < count; i++) {
        const dot = dots[i];
        dot.y -= dt * dot.speed / (height + 16);
        if (dot.y < 0) dot.y += 1;
        const x = dot.x * width + 9 * Math.sin(elapsed * 0.4 + dot.phase);
        const y = dot.y * (height + 16) - 8;
        const vx = pointer ? x - pointer.x : 0;
        const vy = pointer ? y - pointer.y : 0;
        const distance = Math.max(1, Math.hypot(vx, vy));
        const influence = pointer ? Math.max(0, 1 - distance / 185) : 0;
        const push = 68 * influence * influence / distance;
        if (!animate) dot.dx = dot.dy = 0;
        dot.dx += (vx * push - dot.dx) * ease;
        dot.dy += (vy * push - dot.dy) * ease;
        ctx.fillStyle = i % 3 ? "#70adff" : "#daeaff";
        const radius = dot.radius + influence * 0.9;
        ctx.globalAlpha = 0.08 + influence * 0.12;
        ctx.beginPath();
        ctx.arc(x + dot.dx, y + dot.dy, radius * 2.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = Math.min(1, dot.opacity + influence * 0.32);
        ctx.beginPath();
        ctx.arc(x + dot.dx, y + dot.dy, radius, 0, Math.PI * 2);
        ctx.fill();
      }
      if (animate) frame = requestAnimationFrame(draw);
    };

    const sync = () => {
      cancelAnimationFrame(frame);
      last = 0;
      pointer = null;
      if (!document.hidden) {
        frame = requestAnimationFrame(draw);
      } else {
        ctx.clearRect(0, 0, width, height);
      }
    };
    const resize = new ResizeObserver(() => {
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      const scale = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      sync();
    });
    const changeMotion = (enabled: boolean) => {
      animate = enabled;
      setRunning(enabled);
      sync();
    };
    toggle.current = () => changeMotion(!animate);
    const followSystem = () => changeMotion(!reduced.matches);
    const move = (event: PointerEvent) => {
      if (!animate) return;
      const rect = canvas.getBoundingClientRect();
      pointer = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    };
    const leave = () => { pointer = null; };
    resize.observe(canvas);
    const release = (event: PointerEvent) => {
      if (event.pointerType === "touch") leave();
    };
    page.addEventListener("pointerdown", move);
    page.addEventListener("pointerup", release);
    page.addEventListener("pointercancel", leave);
    window.addEventListener("pageshow", sync);
    page.addEventListener("pointermove", move);
    page.addEventListener("pointerleave", leave);
    window.addEventListener("blur", leave);
    reduced.addEventListener("change", followSystem);
    document.addEventListener("visibilitychange", sync);
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      toggle.current = null;
      page.removeEventListener("pointerdown", move);
      page.removeEventListener("pointerup", release);
      page.removeEventListener("pointercancel", leave);
      window.removeEventListener("pageshow", sync);
      page.removeEventListener("pointermove", move);
      page.removeEventListener("pointerleave", leave);
      window.removeEventListener("blur", leave);
      reduced.removeEventListener("change", followSystem);
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);

  const label = running ? "Pause particles" : "Play particles";
  return (
    <>
      <canvas ref={ref} aria-hidden="true" className="fixed inset-0 -z-10 w-full h-full pointer-events-none" />
      <button
        type="button"
        aria-label={label}
        title={label}
        onClick={() => toggle.current?.()}
        className="fixed bottom-4 right-4 z-40 flex h-11 min-w-11 items-center justify-center gap-2 rounded-full border border-border bg-card px-3 text-xs text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary"
      >
        {running ? <Pause size={15} /> : <><Play size={15} /> Play particles</>}
      </button>
    </>
  );
}

const steps = [
  { icon: Compass, title: "Discover Your Path", desc: "Explore different fields and find what genuinely interests you." },
  { icon: BookOpen, title: "Develop Your Skills", desc: "Learn through practical projects and real-world challenges." },
  { icon: BarChart3, title: "Turn Skills Into Income", desc: "Discover ways to make money, find potential clients and start earning with guidance from Atlas." },
];

const values = [
  { icon: Target, text: "Learn through projects" },
  { icon: BookOpen, text: "Free to start" },
  { icon: Zap, text: "Learn at your own pace" },
  { icon: BarChart3, text: "Keep track of your work" },
];

export default function Landing() {
  const navigate = useNavigate();
  const { progress } = useProgress();
  const { user } = useAuth();
  const hasProgress = progress.completedSessions.length > 0;
  const headline = useRotatingText(rotatingPhrases, 3000);
  const primaryDest = user ? "/paths" : "/auth";
  const primaryLabel = user ? (hasProgress ? "Continue Learning" : "Start Learning") : "Get Started";

  return (
    <div className="isolate min-h-screen bg-background">
      <FloatingParticles />
      <header className="pointer-events-none fixed inset-x-0 top-0 z-50 flex items-center justify-between gap-3 px-4 py-4 sm:px-5 sm:py-5">
        <motion.button
          onClick={() => navigate("/")}
          className="pointer-events-auto flex h-10 w-20 items-center justify-center rounded-xl border border-white/20 bg-slate-950/95 px-2 shadow-lg ring-1 ring-black/20 transition-transform hover:scale-[1.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          whileTap={{ scale: 0.96 }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.25 }}
          aria-label="CareerSourcer home"
        >
          <img src="/new-logo.png" alt="" className="h-6 w-auto object-contain drop-shadow-[0_1px_1px_rgba(0,0,0,0.65)]" />
        </motion.button>

        <nav aria-label="Primary navigation" className="pointer-events-auto flex items-center gap-2 sm:gap-3">
          <Link to="/atlas" className="inline-flex h-10 items-center gap-2 rounded-xl border border-primary/35 bg-card px-3 text-sm font-semibold text-foreground shadow-sm transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
            <AtlasIcon className="h-5 w-5 shrink-0" /> Atlas
          </Link>
          <motion.button
            onClick={() => navigate(user ? "/profile" : "/auth")}
            className="w-10 h-10 rounded-full border border-border bg-card flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            whileTap={{ scale: 0.9 }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.5 }}
            aria-label={user ? "Profile" : "Sign in"}
          >
            {user ? <User className="w-4 h-4" /> : <LogIn className="w-4 h-4" />}
          </motion.button>
        </nav>
      </header>

      {/* HERO */}
      <section className="min-h-screen flex flex-col items-center justify-center px-5 pt-24 pb-12 text-center relative">
        <div className="absolute inset-0 pointer-events-none overflow-hidden"
          style={{ background: "radial-gradient(ellipse 45% 35% at 50% 50%, hsl(var(--background) / 0.68), transparent)" }}
        >
          <div className="absolute top-1/3 left-1/2 -translate-x-1/2 w-[500px] h-[500px] rounded-full bg-accent-blue/5 blur-[120px]" />
        </div>

        <motion.div className="relative z-10 max-w-xl flex flex-col items-center gap-6" {...fadeUp(0)}>
          <h1 className="text-4xl sm:text-5xl md:text-6xl font-black tracking-tight text-foreground">
            <AnimatePresence mode="wait">
              <motion.span
                key={headline}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.4 }}
                className="block"
              >
                {headline}
              </motion.span>
            </AnimatePresence>
          </h1>

          <motion.p {...fadeUp(0.3)} className="text-muted-foreground text-base sm:text-lg max-w-md">
            Meet Atlas, your AI career mentor. Get step-by-step guidance, explore practical skills, and build real projects—even if you're starting from scratch.
          </motion.p>

          <motion.div {...fadeUp(0.5)} className="flex w-full flex-col items-stretch gap-3 sm:w-auto sm:items-center">
            <div className="flex flex-col gap-3 sm:flex-row">
              <Link
                to="/atlas"
                className="group inline-flex items-center justify-center gap-2.5 rounded-xl bg-accent-blue px-7 py-3.5 text-base font-semibold text-primary-foreground transition-transform hover:scale-[1.02] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <AtlasIcon className="h-5 w-5 shrink-0" />
                {user ? "Open Atlas" : "Meet Atlas"}
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </Link>
              <Link
                to="/paths"
                className="inline-flex items-center justify-center rounded-xl border border-border px-7 py-3.5 text-base font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                {user && hasProgress ? "Continue learning" : "Explore paths"}
              </Link>
            </div>
            <Link to="/demo" className="self-center rounded-md px-3 py-2 text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
              Try the demo
            </Link>
          </motion.div>
        </motion.div>
      </section>

      {/* HOW IT WORKS */}
      <section className="relative py-24 px-6 border-t border-border">
        <div className="relative max-w-4xl mx-auto">
          <motion.h2
            className="text-2xl sm:text-3xl font-black tracking-tight text-center mb-14"
            {...sectionFade()}
          >
            How It Works
          </motion.h2>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {steps.map((s, i) => (
              <motion.div
                key={s.title}
                className="group flex flex-col items-center text-center p-6 rounded-2xl border border-border bg-card card-interactive"
                {...sectionFade(i * 0.1)}
              >
                <div className="w-14 h-14 rounded-xl bg-accent-blue/10 flex items-center justify-center mb-4 transition-transform duration-300 group-hover:scale-110">
                  <s.icon className="w-6 h-6 text-accent-blue" />
                </div>
                <span className="text-xs font-bold text-accent-blue tracking-widest uppercase mb-2">
                  Step {i + 1}
                </span>
                <h3 className="text-lg font-bold mb-1">{s.title}</h3>
                <p className="text-sm text-muted-foreground">{s.desc}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* WHY */}
      <section className="py-24 px-6 border-t border-border">
        <div className="max-w-3xl mx-auto">
          <motion.h2
            className="text-2xl sm:text-3xl font-black tracking-tight text-center mb-12"
            {...sectionFade()}
          >
            Why CareerSourcer?
          </motion.h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-xl mx-auto">
            {values.map((v, i) => (
              <motion.div
                key={v.text}
                className="flex items-center gap-3 px-5 py-4 rounded-xl border border-border bg-card card-interactive"
                {...sectionFade(i * 0.08)}
              >
                <div className="w-9 h-9 rounded-lg bg-accent-emerald/10 flex items-center justify-center shrink-0">
                  <v.icon className="w-4 h-4 text-accent-emerald" />
                </div>
                <span className="text-sm font-medium">{v.text}</span>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* COLLABORATION POOL */}
      <section className="py-24 px-6 border-t border-border">
        <motion.div
          className="max-w-3xl mx-auto p-8 sm:p-10 rounded-3xl border border-border bg-gradient-to-br from-accent-blue/10 via-accent-purple/10 to-accent-emerald/10 text-center"
          {...sectionFade()}
        >
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-accent-blue/15 mb-5">
            <Users className="w-6 h-6 text-accent-blue" />
          </div>
          <h2 className="text-2xl sm:text-3xl font-black tracking-tight mb-3">
            Find people to build with.
          </h2>
          <p className="text-muted-foreground text-base max-w-lg mx-auto mb-6">
            Working on a game, an app or a business idea? The Collaboration Pool is a place to meet other learners with similar interests and plan projects together.
          </p>
          <motion.button
            onClick={() => navigate("/pool")}
            className="inline-flex items-center gap-2 px-8 py-3.5 rounded-xl bg-foreground text-background font-semibold text-base"
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.97 }}
          >
            Explore the Pool <ArrowRight className="w-4 h-4" />
          </motion.button>
        </motion.div>
      </section>

      <nav aria-label="Explore CareerSourcer"
        className="flex flex-wrap justify-center gap-6 border-t border-border px-6 py-8 text-sm font-medium">
        <Link to="/paths">Learning paths</Link>
        <Link to="/atlas">Atlas</Link>
        <Link to="/journal">My Journal</Link>
        <Link to="/pool">Collaboration</Link>
        <Link to="/pricing">Plans and support</Link>
      </nav>

      {/* FINAL CTA */}
      <section className="py-28 px-6 border-t border-border">
        <motion.div
          className="max-w-xl mx-auto text-center flex flex-col items-center gap-5"
          {...sectionFade()}
        >
          <h2 className="text-2xl sm:text-3xl font-black tracking-tight leading-tight">
            Start with something that interests you.
          </h2>
          <p className="text-muted-foreground text-base">Try a free lesson and see whether the subject feels right for you.</p>
          <motion.button
            onClick={() => navigate(primaryDest)}
            className="group inline-flex items-center gap-2.5 px-10 py-4 rounded-xl bg-accent-blue text-primary-foreground font-semibold text-base mt-2"
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.97 }}
          >
            {primaryLabel}
            <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
          </motion.button>
        </motion.div>
      </section>
    </div>
  );
}
