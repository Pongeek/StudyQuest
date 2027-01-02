"use client";

import { useCallback, useState } from "react";
import AchievementUnlockOverlay, { type UnlockedAchievement } from "@/components/effects/AchievementUnlockOverlay";
import LevelUpOverlay from "@/components/effects/LevelUpOverlay";
import type { LevelUp } from "@/lib/quiz-session";

/**
 * What plays after a session: level-up, then new achievements, then `done`.
 * Render `overlays` at the top level of the screen, outside animated parents.
 */
export function useCelebration() {
  const [phase, setPhase] = useState<"idle" | "level-up" | "achievements" | "done">("idle");
  const [levelUp, setLevelUp] = useState<LevelUp | null>(null);
  const [achievements, setAchievements] = useState<UnlockedAchievement[]>([]);

  const start = useCallback((level: LevelUp | null, unlocked: UnlockedAchievement[] = []) => {
    setLevelUp(level);
    setAchievements(unlocked);
    setPhase(level ? "level-up" : unlocked.length > 0 ? "achievements" : "done");
  }, []);

  const overlays = (
    <>
      {levelUp && (
        <LevelUpOverlay
          show={phase === "level-up"}
          {...levelUp}
          onClose={() => setPhase(achievements.length > 0 ? "achievements" : "done")}
        />
      )}
      {phase === "achievements" && (
        <AchievementUnlockOverlay achievements={achievements} onAllDismissed={() => setPhase("done")} />
      )}
    </>
  );

  return { phase, start, overlays };
}
