import { AtlasIcon } from "@/components/career/AtlasIcon";
import { Code2, Cpu, Gamepad2, Palette, PenTool, Camera, BarChart3, Wallet, Briefcase, Sparkles, Compass, Lightbulb } from "lucide-react";
import type { AtlasExperienceTheme } from "@/lib/atlas/experience";
const contextIcons = { technology: [Code2, Cpu, Gamepad2], business: [BarChart3, Wallet, Briefcase], creative: [Palette, PenTool, Camera], neutral: [Sparkles, Compass, Lightbulb] };
import type { AtlasOrbState } from "./workspaceTypes";

export function AtlasOrb({
  state = "idle",
  size = "default",
  enhanced = false,
  theme = "neutral",
  showContextIcons = false,
}: {
  state?: AtlasOrbState;
  size?: "compact" | "default";
  enhanced?: boolean;
  theme?: AtlasExperienceTheme;
  showContextIcons?: boolean;
}) {
  const label = state === "processing"
    ? "Atlas is thinking"
    : state === "streaming"
      ? "Atlas is responding"
      : state === "error"
        ? "Atlas needs attention"
        : "Atlas mentor";

  return (
    <div
      className={`relative isolate grid aspect-square place-items-center atlas-mark-${state} ${size === "compact" ? "w-10" : "mx-auto w-36"}`}
      role="img"
      aria-label={label}
    >
      {enhanced && <span aria-hidden="true" className="atlas-experience-orb-halo" />}
      {enhanced && showContextIcons && size === "default" && <span aria-hidden="true" className="pointer-events-none absolute inset-0">{contextIcons[theme].map((Icon, i) => <span key={i} className="atlas-experience-float"><Icon className="h-4 w-4" /></span>)}</span>}
      <span aria-hidden="true" className="atlas-orbit-ring">
        <span className="atlas-orbit-particle" />
      </span>
      <span aria-hidden="true" className="atlas-orbit-ring atlas-orbit-ring-tilted">
        <span className="atlas-orbit-particle" />
      </span>
      <span aria-hidden="true" className="atlas-orbit-ring inset-[-22%] opacity-50">
        <span className="atlas-orbit-particle" />
      </span>
      <div className={`relative z-10 grid place-items-center rounded-full border border-atlas-border bg-atlas-surface ${enhanced ? "atlas-experience-orb-core" : ""} shadow-[0_0_30px_hsl(var(--atlas-accent)/0.1)] ${size === "compact" ? "h-8 w-8" : "h-20 w-20"}`}>
        <AtlasIcon className={`atlas-mark-logo ${size === "compact" ? "h-5 w-5" : "h-14 w-14"}`} />
      </div>
    </div>
  );
}
