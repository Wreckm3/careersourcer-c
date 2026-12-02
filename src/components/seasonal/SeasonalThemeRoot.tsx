import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { Gift, Snowflake } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { seasonalProjectIdeas } from "@/lib/seasonal/ideas";
import type { SeasonalThemeId } from "@/lib/seasonal/calendar";
import { useSeasonalTheme } from "@/lib/seasonal/useSeasonalTheme";

const snowflakeCount = 24;

function SeasonalSnowfall({ count, paused }: { count: number; paused: boolean }) {
  return (
    <div className="seasonal-snowfall" data-paused={paused} aria-hidden="true">
      {Array.from({ length: count }, (_, index) => (
        <span
          key={index}
          className={`seasonal-snowflake seasonal-snowflake--${index % 8}`}
        />
      ))}
    </div>
  );
}

function SeasonalDecoration({ theme }: { theme: SeasonalThemeId }) {
  return (
    <div className={`seasonal-decoration seasonal-decoration--${theme}`} aria-hidden="true">
      <span />
      <span />
    </div>
  );
}

function SeasonalSnowman() {
  const [stage, setStage] = useState(0);
  const isComplete = stage === 3;
  const label = isComplete
    ? "Snowman complete. Click to build another."
    : `Build a snowman, ${stage} of 3 parts`;

  return (
    <div className="seasonal-snowman-wrap">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="seasonal-snowman-button"
        aria-label={label}
        title={label}
        onClick={() => setStage((current) => current >= 3 ? 0 : current + 1)}
      >
        <span className="seasonal-snowman" data-stage={stage} aria-hidden="true">
          {stage === 0 && <Snowflake className="seasonal-snowman-prompt" />}
          <span className="seasonal-snowman-ball seasonal-snowman-ball--base" data-built={stage >= 1} />
          <span className="seasonal-snowman-ball seasonal-snowman-ball--body" data-built={stage >= 2} />
          <span className="seasonal-snowman-ball seasonal-snowman-ball--head" data-built={stage >= 3} />
          {isComplete && <span className="seasonal-snowman-face" />}
        </span>
      </Button>
    </div>
  );
}

function SeasonalSantaFlyby({ constrained, reducedMotion }: { constrained: boolean; reducedMotion: boolean }) {
  const [giftIndex, setGiftIndex] = useState<number | null>(null);
  const [isFlying, setIsFlying] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const dialogOpenRef = useRef(false);
  const nextIdeaIndexRef = useRef(0);

  useEffect(() => {
    let scheduleTimer = 0;
    let flightTimer = 0;
    let expiryTimer = 0;
    let cancelled = false;

    const scheduleNextFlyby = () => {
      scheduleTimer = window.setTimeout(() => {
        if (cancelled) return;
        if (dialogOpenRef.current) {
          scheduleNextFlyby();
          return;
        }

        const nextIdeaIndex = nextIdeaIndexRef.current % seasonalProjectIdeas.length;
        nextIdeaIndexRef.current += 1;
        setGiftIndex(nextIdeaIndex);
        setIsFlying(true);

        flightTimer = window.setTimeout(() => {
          if (cancelled) return;
          setIsFlying(false);

          const expireGift = () => {
            if (cancelled) return;
            if (dialogOpenRef.current) {
              expiryTimer = window.setTimeout(expireGift, 1200);
              return;
            }
            setGiftIndex(null);
            scheduleNextFlyby();
          };

          expiryTimer = window.setTimeout(expireGift, 18000);
        }, reducedMotion ? 0 : 1600);
      }, constrained ? 90000 : 45000);
    };

    scheduleNextFlyby();
    return () => {
      cancelled = true;
      window.clearTimeout(scheduleTimer);
      window.clearTimeout(flightTimer);
      window.clearTimeout(expiryTimer);
    };
  }, [constrained, reducedMotion]);

  const idea = giftIndex === null ? null : seasonalProjectIdeas[giftIndex];

  const changeDialogOpen = (open: boolean) => {
    dialogOpenRef.current = open;
    setDialogOpen(open);
    if (!open) setGiftIndex(null);
  };

  return (
    <>
      {isFlying && (
        <div
          className={`seasonal-santa-flyby${reducedMotion ? " seasonal-santa-flyby--still" : ""}`}
          aria-hidden="true"
        >
          <span>🎅</span>
          <span className="seasonal-santa-sleigh">🛷</span>
        </div>
      )}
      {idea && !isFlying && (
        <Button
          type="button"
          variant="outline"
          size="icon"
          className={`seasonal-dropped-gift seasonal-dropped-gift--${giftIndex % 3}`}
          aria-label={`Open a gift: ${idea.title}`}
          title="A project idea from Santa"
          onClick={() => changeDialogOpen(true)}
        >
          <Gift aria-hidden="true" />
        </Button>
      )}
      <Dialog open={dialogOpen} onOpenChange={changeDialogOpen}>
        <DialogContent className="seasonal-gift-dialog">
          <DialogHeader>
            <div className="seasonal-gift-heading-icon"><Gift aria-hidden="true" /></div>
            <DialogTitle>Project inspiration</DialogTitle>
            <DialogDescription>A small idea to build on your own terms.</DialogDescription>
          </DialogHeader>
          {idea && (
            <div className="seasonal-gift-idea">
              <h3>{idea.title}</h3>
              <p>{idea.description}</p>
              <p><strong>First step:</strong> {idea.firstStep}</p>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

export function SeasonalThemeRoot() {
  const location = useLocation();
  const {
    season,
    enabled,
    setEnabled,
    prefersReducedMotion,
    isDocumentVisible,
    isConstrained,
  } = useSeasonalTheme();
  const excludedRoute = location.pathname === "/atlas" || location.pathname.startsWith("/atlas/");
  const shouldApplyTheme = Boolean(season && !excludedRoute && enabled);

  useEffect(() => {
    const root = document.documentElement;
    const themeId = shouldApplyTheme ? season?.id : undefined;
    if (themeId) root.dataset.seasonalTheme = themeId;
    else delete root.dataset.seasonalTheme;

    return () => {
      if (root.dataset.seasonalTheme === themeId) delete root.dataset.seasonalTheme;
    };
  }, [season?.id, shouldApplyTheme]);

  if (!season || excludedRoute) return null;

  return (
    <>
      {enabled && <SeasonalDecoration theme={season.id} />}
      {enabled && season.id === "christmas" && (
        <>
          <SeasonalSnowfall count={isConstrained ? 10 : snowflakeCount} paused={!isDocumentVisible || prefersReducedMotion} />
          <SeasonalSnowman />
          {isDocumentVisible && (
            <SeasonalSantaFlyby constrained={isConstrained} reducedMotion={prefersReducedMotion} />
          )}
        </>
      )}
      <div className="seasonal-effects-toggle">
        <Label htmlFor="seasonal-effects-switch" className="seasonal-effects-label">
          <Snowflake aria-hidden="true" />
          <span>Seasonal effects</span>
        </Label>
        <Switch
          id="seasonal-effects-switch"
          checked={enabled}
          onCheckedChange={setEnabled}
          aria-label="Seasonal effects"
        />
      </div>
    </>
  );
}