import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import { Monitor, Briefcase, Palette, ArrowRight, ArrowLeft, Users, FolderOpen } from "lucide-react";
import { categories } from "@/data/curriculum";
import { EASE } from "@/lib/motion";

const iconMap: Record<string, React.ComponentType<{ className?: string }>> = {
  Monitor, Briefcase, Palette,
};

export default function PathSelection() {
  const navigate = useNavigate();
  const reduced = useReducedMotion();
  const [selected, setSelected] = useState<string | null>(null);

  const choose = (id: string) => {
    if (selected) return;
    if (reduced) {
      navigate(`/category/${id}`);
      return;
    }
    setSelected(id);
    window.setTimeout(() => navigate(`/category/${id}`), 280);
  };


  return (
    <motion.div
      className="min-h-screen bg-background px-4 py-12 flex flex-col items-center"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.35 }}
    >
      <div className="max-w-4xl w-full">
        <motion.button
          onClick={() => navigate("/")}
          className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors mb-8"
          initial={{ opacity: 0, x: -10 }}
          animate={{ opacity: 1, x: 0 }}
        >
          <ArrowLeft className="w-4 h-4" /> Back
        </motion.button>

        <motion.div
          className="text-center mb-14"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
        >
          <h1 className="text-3xl md:text-4xl font-black tracking-tight mb-3">
            What do you want to learn?
          </h1>
          <p className="text-muted-foreground text-base max-w-md mx-auto">
            Explore technology, business or creative work. Pick a subject and try the first lessons for free.
          </p>
        </motion.div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {categories.map((cat, i) => {
            const Icon = iconMap[cat.icon];
            const featuredCount = cat.branches.filter((b) => b.featured).length;
            const isSelected = selected === cat.id;
            const dimmed = selected !== null && !isSelected;
            return (
              <motion.button
                key={cat.id}
                onClick={() => choose(cat.id)}
                disabled={selected !== null}
                className="group relative text-left p-7 rounded-2xl border border-border bg-card overflow-hidden transition-colors duration-300"
                initial={{ opacity: 0, y: 20 }}
                animate={{
                  opacity: dimmed ? 0 : 1,
                  y: 0,
                  scale: isSelected ? 1.03 : dimmed ? 0.97 : 1,
                }}
                transition={
                  selected
                    ? { duration: 0.28, ease: EASE }
                    : { delay: i * 0.1 + 0.15, duration: 0.4, ease: EASE }
                }
                whileHover={selected ? undefined : { y: -4, boxShadow: `0 16px 32px -8px ${cat.color}18` }}
                whileTap={selected ? undefined : { scale: 0.98 }}
              >

                <div
                  className="absolute inset-0 transition-opacity duration-500 opacity-0 group-hover:opacity-100"
                  style={{ background: `radial-gradient(circle at 50% 0%, ${cat.color}12, transparent 70%)` }}
                />
                <div className="relative z-10">
                  <div
                    className="w-12 h-12 rounded-xl flex items-center justify-center mb-5"
                    style={{ backgroundColor: `color-mix(in srgb, ${cat.color} 15%, transparent)`, color: cat.color }}
                  >
                    {Icon && <Icon className="w-6 h-6" />}
                  </div>
                  <div className="flex items-baseline gap-2 mb-2">
                    <span className="text-2xl">{cat.emoji}</span>
                    <h3 className="text-xl font-bold">{cat.title}</h3>
                  </div>
                  <p className="text-muted-foreground text-sm mb-4 leading-relaxed">{cat.description}</p>
                  <p className="text-xs text-muted-foreground mb-5">
                    {cat.branches.length} branches, {featuredCount} featured
                  </p>
                  <div className="flex items-center gap-2 text-sm font-semibold" style={{ color: cat.color }}>
                    Explore <ArrowRight className="w-4 h-4" />
                  </div>
                </div>
              </motion.button>
            );
          })}
        </div>

        {!selected && (
          <motion.section
            aria-labelledby="collaboration-heading"
            className="mt-8 rounded-2xl border border-border bg-card p-5 sm:p-7"
            initial={reduced ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reduced ? 0 : 0.3, delay: reduced ? 0 : 0.25 }}
          >
            <div className="flex items-start gap-4">
              <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-accent-blue/10 text-accent-blue">
                <Users className="h-6 w-6" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h2 id="collaboration-heading" className="text-xl font-bold tracking-tight text-foreground">
                  Collaboration Pool
                </h2>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                  Find learners who share your interests, form a team and build real projects together.
                </p>
              </div>
            </div>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <Link to="/pool" className="group flex min-h-16 items-center gap-3 rounded-xl border border-border p-3 transition-colors hover:border-accent-blue/40 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue">
                <Users className="h-5 w-5 shrink-0 text-accent-blue" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-foreground">Find teammates</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">Explore the collaboration pool</p>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground transition-colors group-hover:text-accent-blue" aria-hidden="true" />
              </Link>
              <Link to="/collaboration" className="group flex min-h-16 items-center gap-3 rounded-xl border border-border p-3 transition-colors hover:border-accent-blue/40 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue">
                <FolderOpen className="h-5 w-5 shrink-0 text-accent-blue" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-foreground">My workspaces</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">Manage team projects and tasks</p>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground transition-colors group-hover:text-accent-blue" aria-hidden="true" />
              </Link>
            </div>
          </motion.section>
        )}
      </div>
    </motion.div>
  );
}
