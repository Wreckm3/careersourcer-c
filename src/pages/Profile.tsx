import { useNavigate } from "react-router-dom";
import { UsernameEditor } from "@/components/career/UsernameEditor";
import { motion } from "framer-motion";
import { ArrowLeft, Trophy, Flame, CheckCircle2, LogOut, Mail, Pencil, Check, Monitor, Briefcase, Palette, Users, ArrowRight, Link2 } from "lucide-react";
import { useProgress } from "@/hooks/useProgress";
import { useAuth } from "@/hooks/useAuth";
import { supabaseWithLocalTypes as supabase } from "@/integrations/supabase/migrationClient";
import { categories } from "@/data/curriculum";
import { StreakCalendar } from "@/components/career/StreakCalendar";
import { CountUp } from "@/components/career/CountUp";
import { Achievements } from "@/components/career/Achievements";
import { ProjectUploads } from "@/components/career/ProjectUploads";
import { AtlasChat } from "@/components/career/AtlasChat";
import { PrivacyRequests } from "@/components/career/PrivacyRequests";
import { buildPortfolio } from "@/lib/achievements";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { linkGoogleIdentity } from "@/lib/auth/oauth";
import type { TeamContributionPortfolio } from "@/lib/collaboration/workspaces";


const categoryIcons: Record<string, React.ElementType> = {
  technology: Monitor,
  business: Briefcase,
  creative: Palette,
};

const fadeUp = (delay = 0) => ({
  initial: { opacity: 0, y: 20 },
  animate: { opacity: 1, y: 0 },
  transition: { delay, duration: 0.5 },
});

export default function Profile() {
  const navigate = useNavigate();
  const { progress } = useProgress();
  const { user, loading: authLoading, signOut } = useAuth();
  const [displayName, setDisplayName] = useState("");
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [savingName, setSavingName] = useState(false);
  const [teamPortfolio, setTeamPortfolio] = useState<TeamContributionPortfolio[]>([]);

  useEffect(() => {
    if (!authLoading && !user) navigate("/auth", { replace: true });
  }, [user, authLoading, navigate]);

  useEffect(() => {
    if (!user) return;
    supabase
      .from("profiles")
      .select("display_name")
      .eq("id", user.id)
      .maybeSingle()
      .then(({ data }) => {
        const name = data?.display_name || user.email?.split("@")[0] || "";
        setDisplayName(name);
        setDraft(name);
      });
  }, [user]);

  useEffect(() => {
    if (!user) {
      setTeamPortfolio([]);
      return;
    }
    void supabase
      .from("team_contribution_portfolio")
      .select("*")
      .eq("user_id", user.id)
      .order("consented_at", { ascending: false })
      .then(({ data, error }) => {
        if (error) {
          toast.error("Couldn't load your verified team portfolio evidence");
          return;
        }
        setTeamPortfolio(data);
      });
  }, [user]);

  const saveName = async () => {
    const nextName = draft.trim();
    if (!user || !nextName || savingName) return;
    setSavingName(true);
    const { error } = await supabase
      .from("profiles")
      .update({ display_name: nextName })
      .eq("id", user.id);
    setSavingName(false);
    if (error) {
      toast.error("Couldn't save your name");
      return;
    }
    setDisplayName(nextName);
    setEditing(false);
    toast.success("Saved");
  };

  const handleSignOut = async () => { await signOut(); navigate("/"); };
  const googleLinked = user?.identities?.some((identity) => identity.provider === "google") ?? false;
  const connectGoogle = async () => {
    if (!user || googleLinked) return;
    const { error } = await linkGoogleIdentity("/profile");
    if (error) toast.error("Couldn’t start Google connection. Please try again.");
  };

  const [showAllPortfolio, setShowAllPortfolio] = useState(false);
  const portfolio = useMemo(
    () => buildPortfolio(progress.completedSessions),
    [progress.completedSessions]
  );

  // Aggregate across all featured lessons

  const allLessons = categories.flatMap((c) => c.branches.flatMap((b) => b.lessons));
  const totalLessons = allLessons.length;
  const completedCount = allLessons.filter((l) => progress.completedSessions.includes(l.id)).length;
  const overallPercent = totalLessons > 0 ? Math.round((completedCount / totalLessons) * 100) : 0;
  const streakCurrent = progress.streakCurrent;

  return (
    <div className="min-h-screen bg-background px-6 py-12">
      <div className="max-w-2xl mx-auto">
        <motion.button
          onClick={() => navigate(-1)}
          className="flex items-center gap-2 text-muted-foreground hover:text-foreground mb-8 text-sm font-medium"
          whileTap={{ scale: 0.95 }}
          {...fadeUp(0)}
        >
          <ArrowLeft className="w-4 h-4" /> Back
        </motion.button>

        <motion.div className="flex items-start justify-between gap-4 mb-2" {...fadeUp(0.05)}>
          <div className="flex-1 min-w-0">
            {editing ? (
              <div className="flex items-center gap-2">
                <input
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  maxLength={60}
                  autoFocus
                  className="flex-1 px-3 py-2 rounded-lg border border-border bg-input-background text-2xl font-black focus:outline-none focus:ring-2 focus:ring-accent-blue/40"
                />
                <button
                  onClick={saveName}
                  disabled={savingName || !draft.trim()}
                  className="p-2 rounded-lg bg-accent-blue text-primary-foreground disabled:opacity-60"
                  aria-label="Save"
                >
                  <Check className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-foreground flex items-center gap-2">
                {displayName || "Your Profile"}
                <button onClick={() => setEditing(true)} className="text-muted-foreground hover:text-foreground" aria-label="Edit name">
                  <Pencil className="w-4 h-4" />
                </button>
              </h1>
            )}
            {user?.email && (
              <p className="text-sm text-muted-foreground flex items-center gap-1.5 mt-1">
                <Mail className="w-3.5 h-3.5" /> {user.email}
              </p>
            )}
            {!googleLinked && (
              <button onClick={connectGoogle} className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-accent-blue hover:underline">
                <Link2 className="h-3.5 w-3.5" /> Connect Google to this account
              </button>
            )}
          </div>
          <button
            onClick={handleSignOut}
            className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-border text-sm text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
          >
            <LogOut className="w-4 h-4" /> Sign out
          </button>
        </motion.div>
        {user && <div className="mb-4"><UsernameEditor key={user.id} userId={user.id} /></div>}
        <motion.p className="text-muted-foreground mb-10" {...fadeUp(0.1)}>
          Track your overall growth across all branches.
        </motion.p>

        <motion.div className="grid grid-cols-3 gap-4 mb-10" {...fadeUp(0.15)}>
          {[
            { icon: CheckCircle2, label: "Completed", value: completedCount, suffix: "", color: "text-accent-emerald" },
            { icon: Trophy, label: "Progress", value: overallPercent, suffix: "%", color: "text-accent-blue" },
            { icon: Flame, label: "Streak", value: streakCurrent, suffix: "d", color: "text-accent-purple" },
          ].map((stat) => (
            <div key={stat.label} className="flex flex-col items-center gap-2 p-5 rounded-2xl border border-border bg-card card-interactive">
              <stat.icon className={`w-6 h-6 ${stat.color}`} />
              <CountUp
                value={stat.value}
                suffix={stat.suffix}
                className="text-2xl font-black text-foreground tabular-nums"
              />
              <span className="text-xs text-muted-foreground font-medium">{stat.label}</span>
            </div>
          ))}
        </motion.div>

        <motion.div className="mb-6" {...fadeUp(0.2)}>
          <div className="flex justify-between text-sm mb-2">
            <span className="font-semibold text-foreground">Overall Progress</span>
            <span className="text-muted-foreground">{completedCount}/{totalLessons} lessons</span>
          </div>
          <div className="h-3 rounded-full bg-muted overflow-hidden relative">
            <motion.div
              className="h-full rounded-full bg-gradient-to-r from-accent-blue via-accent-purple to-accent-emerald relative overflow-hidden"
              initial={{ width: 0 }}
              animate={{ width: `${overallPercent}%` }}
              transition={{ duration: 1, ease: "easeOut" }}
            >
              <motion.div
                className="absolute inset-0 bg-gradient-to-r from-transparent via-white/40 to-transparent"
                animate={{ x: ["-100%", "200%"] }}
                transition={{ duration: 2.5, repeat: Infinity, ease: "linear" }}
              />
            </motion.div>
          </div>
        </motion.div>

        <motion.div className="mb-6" {...fadeUp(0.23)}>
          <StreakCalendar streakDays={progress.streakDays} streakCurrent={streakCurrent} />
        </motion.div>

        <motion.button
          onClick={() => navigate("/pool")}
          className="w-full mb-10 p-4 rounded-2xl border border-border bg-gradient-to-r from-accent-blue/10 via-accent-purple/10 to-accent-emerald/10 hover:border-accent-blue/40 transition-colors flex items-center gap-4 text-left"
          whileHover={{ y: -2 }}
          {...fadeUp(0.26)}
        >
          <div className="w-11 h-11 rounded-xl bg-accent-blue/15 flex items-center justify-center shrink-0">
            <Users className="w-5 h-5 text-accent-blue" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-bold text-foreground">Collaboration Pool</p>
            <p className="text-xs text-muted-foreground">Find people in your branch and build together</p>
          </div>
          <ArrowRight className="w-4 h-4 text-muted-foreground shrink-0" />
        </motion.button>

        <motion.div className="mb-10" {...fadeUp(0.27)}>
          <Achievements
            completedSessions={progress.completedSessions}
            streakCurrent={streakCurrent}
            streakDays={progress.streakDays}
          />
        </motion.div>

        <motion.section className="mb-10" aria-label="Portfolio" {...fadeUp(0.28)}>
          <div className="flex items-baseline justify-between mb-4">
            <h2 className="text-lg font-bold text-foreground">Portfolio</h2>
            <span className="text-xs text-muted-foreground">{portfolio.length} artifacts</span>
          </div>
          {portfolio.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Finish a mission and what you built shows up here, ready to show off.
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {portfolio.slice(0, showAllPortfolio ? portfolio.length : 5).map((item) => (
                <li
                  key={item.lessonId}
                  className="p-4 rounded-2xl border border-border bg-card flex gap-3 items-start"
                >
                  <span
                    className="mt-1 h-2 w-2 rounded-full shrink-0"
                    style={{ backgroundColor: item.color }}
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-foreground">{item.title}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">{item.outcome}</p>
                    <p className="text-[11px] text-muted-foreground mt-1">
                      {item.branchTitle} - {item.tools.slice(0, 3).join(", ")}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {portfolio.length > 5 && (
            <button
              onClick={() => setShowAllPortfolio((v) => !v)}
              className="mt-3 text-sm text-primary hover:underline"
            >
              {showAllPortfolio ? "Show less" : `Show all ${portfolio.length}`}
            </button>
          )}
        </motion.section>

        <motion.section className="mb-10" aria-label="Verified team contributions" {...fadeUp(0.285)}>
          <div className="mb-4 flex items-baseline justify-between">
            <h2 className="text-lg font-bold text-foreground">Verified team contributions</h2>
            <span className="text-xs text-muted-foreground">{teamPortfolio.length} items</span>
          </div>
          {teamPortfolio.length === 0 ? (
            <p className="text-sm text-muted-foreground">Approved team contributions you choose to share will appear here.</p>
          ) : (
            <ul className="space-y-2">
              {teamPortfolio.map((item) => (
                <li key={item.contribution_id} className="rounded-2xl border border-border bg-card p-4">
                  <p className="text-sm font-bold text-foreground">{item.title_snapshot}</p>
                  <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">{item.evidence_snapshot}</p>
                  <p className="mt-2 text-[11px] text-muted-foreground">
                    Shared with your consent on {new Date(item.consented_at).toLocaleDateString()}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </motion.section>

        <motion.div className="mb-10" {...fadeUp(0.29)}>
          <ProjectUploads />
        </motion.div>

        <motion.h2 className="text-lg font-bold text-foreground mb-4" {...fadeUp(0.3)}>
          Category Breakdown
        </motion.h2>



        <div className="flex flex-col gap-4">
          {categories.map((cat, i) => {
            const catLessons = cat.branches.flatMap((b) => b.lessons);
            const done = catLessons.filter((l) => progress.completedSessions.includes(l.id)).length;
            const tot = catLessons.length;
            const pct = tot > 0 ? Math.round((done / tot) * 100) : 0;
            const Icon = categoryIcons[cat.id] || Trophy;

            return (
              <motion.div
                key={cat.id}
                className="p-5 rounded-2xl border border-border bg-card cursor-pointer hover:shadow-md transition-shadow"
                onClick={() => navigate(`/category/${cat.id}`)}
                {...fadeUp(0.3 + i * 0.08)}
                whileHover={{ y: -2 }}
              >
                <div className="flex items-center gap-3 mb-3">
                  <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ backgroundColor: `${cat.color}15` }}>
                    <Icon className="w-5 h-5" style={{ color: cat.color }} />
                  </div>
                  <div className="flex-1">
                    <span className="font-bold text-foreground">{cat.emoji} {cat.title}</span>
                    <span className="text-xs text-muted-foreground ml-2">{done}/{tot}</span>
                  </div>
                  <span className="text-sm font-bold" style={{ color: cat.color }}>{pct}%</span>
                </div>
                <div className="h-2 rounded-full bg-muted overflow-hidden">
                  <motion.div
                    className="h-full rounded-full"
                    style={{ backgroundColor: cat.color }}
                    initial={{ width: 0 }}
                    animate={{ width: `${pct}%` }}
                    transition={{ duration: 0.8, delay: 0.3 + i * 0.1 }}
                  />
                </div>
              </motion.div>
            );
          })}
        </div>
        {user && import.meta.env.VITE_PRIVACY_REQUESTS_ENABLED === "true" && <PrivacyRequests key={user.id} userId={user.id} />}
      </div>
      <AtlasChat />
    </div>
  );
}

