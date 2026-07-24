import { LEVELS } from "@/content/levels";
import type { GameState, GoalConfig } from "./types";

export function goalConfigFor(state: GameState): GoalConfig {
  return LEVELS[state.currentLevel].goal;
}

/** Human-readable goal line for the HUD. */
export function goalLabel(state: GameState): string {
  const goal = goalConfigFor(state);
  switch (goal.type) {
    case "reachLocation":
      return "Find the way out (>)";
    case "collectX": {
      const have = state.questProgress[goal.questTag] ?? 0;
      const names: Record<string, string> = {
        moonstone: "Moonstone Shards",
        sigil: "Dusk Sigils",
      };
      const name = names[goal.questTag] ?? goal.questTag;
      if (have >= goal.count) return "Gathered! Find the way out (>)";
      return `Collect ${name} — ${have}/${goal.count}`;
    }
    case "findItem":
      return goal.questTag === "sunblade" ? "Find the Sunblade (*)" : `Find the ${goal.questTag}`;
    case "killTarget": {
      const alive = state.monsters.some((m) => m.isGoalTarget);
      return alive ? "Slay the guardian" : "Guardian slain! Find the way out (>)";
    }
    case "killCount": {
      const have = Math.min(state.levelKills, goal.count);
      if (have >= goal.count) return "Horde culled! Find the way out (>)";
      return `Cull the horde — ${have}/${goal.count}`;
    }
    case "survive": {
      const left = Math.max(0, goal.turns - state.turnCount);
      return left > 0 ? `Hold out — ${left} turns` : "You held the line!";
    }
    case "bonusPacman": {
      const total = state.bonusDotTotal ?? 0;
      const have = Math.min(state.questProgress.dot ?? 0, total);
      if ((state.questProgress.ultimate_staff ?? 0) >= 1)
        return "The Ultimate Staff is yours!";
      if (total > 0 && have >= total) return "All dots gathered! Open the chest (D)";
      return total > 0 ? `Gather the dots — ${have}/${total}` : "Gather the dots";
    }
  }
}

/**
 * Has the current level's goal been met? Checked after the player's action,
 * before monsters move (completing your objective happens on your turn).
 */
export function isGoalComplete(state: GameState): boolean {
  const goal = goalConfigFor(state);
  switch (goal.type) {
    case "reachLocation": {
      const exit = state.map.exit;
      return !!exit && state.player.x === exit.x && state.player.y === exit.y;
    }
    case "collectX":
      return (state.questProgress[goal.questTag] ?? 0) >= goal.count;
    case "findItem":
      return (state.questProgress[goal.questTag] ?? 0) >= 1;
    case "killTarget":
      // Target existed at generation; complete once it's no longer alive.
      return !state.monsters.some((m) => m.isGoalTarget);
    case "killCount":
      return state.levelKills >= goal.count;
    case "survive":
      return state.turnCount >= goal.turns;
    case "bonusPacman":
      return (state.questProgress.ultimate_staff ?? 0) >= 1;
  }
}
