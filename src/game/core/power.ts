import type { ItemDef, LevelConfig, MonsterDef, PlayerState } from "@/game/core/types";
import { LEVELS, MAIN_LEVEL_COUNT } from "@/content/levels";
import { MONSTERS } from "@/content/monsters";
import { ITEMS } from "@/content/items";
import { PETS } from "@/content/pets";

// ─────────────────────────────────────────────────────────────────────────
// Power & difficulty model.
//
// A single, readable "power" scalar rates a build from the three things the
// player actually controls: health points, armor, and inventory (the equipped
// weapon + everything in the bag + light + a companion). The same units express
// a per-level RECOMMENDED BASELINE — the power a well-prepared player should be
// at entering a level for it to be challenging but fair. Compare the two to
// tell if you're on track or need to gear up before pressing on.
//
// Everything here is pure and data-driven (derived from the content tables), so
// it stays in sync automatically as levels/monsters/items change.
// ─────────────────────────────────────────────────────────────────────────

// Conversion weights — one point of each stat, in "power" units. Tuned so a
// fresh class start lands around the level-1 baseline.
const W_ARMOR = 10; // per point of damage reduction
const W_WEAPON = 2.5; // per point of weapon power
const W_LIGHT = 2; // per point of light bonus from an equipped torch/lantern

/** The power worth of one inventory item (× count) — a rough offense/durability
 * value by category, so a bag of heals/bombs/spare gear counts toward power. */
function itemPower(def: ItemDef, count: number): number {
  switch (def.category) {
    case "potion":
      switch (def.effect) {
        case "greaterHeal":
          return 10 * count;
        case "heal":
          return 5 * count;
        case "bomb":
        case "blast":
          return 6 * count;
        case "ward":
          return 5 * count;
        case "might":
          return 4 * count;
        default:
          return 3 * count; // utility / escape draughts
      }
    case "weapon": // a spare weapon in the bag (discounted vs. the equipped one)
      return Math.max(0, (def.power ?? 0) - 3) * 1.5 * count;
    case "armor": // spare armor
      return (def.reduction ?? 0) * 4 * count;
    case "torch": // spare light source
      return (def.lightBonus ?? 0) * 1.5 * count;
    case "ammo":
      return 0.3 * count;
    default: // coins, quest items — no combat power
      return 0;
  }
}

/**
 * Rate a player's build as a single power number, built from health points,
 * armor, and inventory (equipped weapon + bag + light + companion).
 */
export function playerPower(p: PlayerState): number {
  let power = p.maxHp; // health points
  power += p.armorReduction * W_ARMOR; // armor
  power += (p.weaponPower + p.weaponBonus) * W_WEAPON; // equipped weapon
  for (const b of p.bag) power += itemPower(ITEMS[b.defId], b.count); // inventory
  if (p.hasTorch && p.torchId)
    power += (ITEMS[p.torchId].lightBonus ?? 0) * W_LIGHT; // held light
  if (p.pet) {
    const d = PETS[p.pet.kind]; // a companion adds durability + offense
    power += d.maxHp * 0.6 + d.damage * 1.5;
  }
  return Math.round(power);
}

// ── Level difficulty (auto-reflects the content tables) ────────────────────

/** How dangerous one monster is, from its HP, damage, armor, reach & venom.
 * Sluggish/aimless movers press you less than a straight-line chaser. */
export function monsterThreat(def: MonsterDef): number {
  let t = def.maxHp * 0.5 + def.dmg * 3.5 + def.armor * 3;
  if (def.rangedDmg) t += def.rangedDmg * 2.5;
  if (def.inflicts) t += 4;
  if (def.armorPierce) t += def.armorPierce * 2;
  if (def.behavior === "slowChase") t *= 0.7;
  else if (def.behavior === "wander" || def.behavior === "erratic") t *= 0.7;
  return t;
}

/** Threat of a level's goal boss (killTarget), 0 if the goal isn't a boss. The
 * lich's phased finale is worth more than its raw stats. */
function bossTargetThreat(cfg: LevelConfig): number {
  if (cfg.goal.type !== "killTarget") return 0;
  const def = MONSTERS[cfg.goal.monsterId];
  if (!def) return 0;
  const t = monsterThreat(def);
  return def.behavior === "bossLich" ? t * 1.3 : t;
}

/** A level's overall difficulty score — average monster threat scaled by the
 * crowd size and elite chance, plus darkness, a boss, and siege pressure. */
export function levelThreat(cfg: LevelConfig): number {
  const totalW = cfg.spawnTable.reduce((s, e) => s + e.weight, 0) || 1;
  const avg =
    cfg.spawnTable.reduce(
      (s, e) => s + monsterThreat(MONSTERS[e.monsterId]) * e.weight,
      0
    ) / totalW;
  const crowd = avg * (1 + cfg.monsterBudget / 12); // more foes = harder (sublinear)
  const elite = 1 + (cfg.eliteChance ?? 0) * 1.5;
  const dark = Math.max(0, 8 - cfg.baseLightRadius) * 2;
  const boss = bossTargetThreat(cfg) * 0.6;
  const siege = cfg.goal.type === "survive" ? 25 : 0;
  return crowd * elite + dark + boss + siege;
}

// ── Recommended per-level power baseline ───────────────────────────────────

/**
 * Power of an "on-track" player entering level `i` of `n`: a build that climbs
 * the natural gear/HP curve (rags→plate, dagger→Sunblade, +HP from chests, a
 * growing stock of consumables). Expressed in the same units as playerPower.
 */
function referencePower(i: number, n: number): number {
  const frac = n > 1 ? i / (n - 1) : 0; // 0 at the first level, 1 at the last
  const maxHp = 20 + 20 * frac; // 20 → 40 (chests/altars over the run)
  const armor = 4 * frac; // rags → plate
  const weapon = 3 + 15 * frac; // rusty dagger → the Sunblade
  const inv = 5 + 22 * frac; // a widening bag of heals/bombs
  const light = i === 0 ? 0 : frac < 0.6 ? 6 : 8; // a torch, later a lantern
  return maxHp + armor * W_ARMOR + weapon * W_WEAPON + inv + light;
}

// Monotonic recommended power per level (never dips — you only grow stronger),
// with a bump before a boss or a siege hold. Memoized from the content tables.
let _baselines: number[] | null = null;
function computeBaselines(): number[] {
  const n = MAIN_LEVEL_COUNT;
  const out: number[] = [];
  let running = 0;
  for (let i = 0; i < n; i++) {
    const cfg = LEVELS[i];
    let b = referencePower(i, n);
    b += bossTargetThreat(cfg) * 0.2; // steel yourself for a boss
    if (cfg.goal.type === "survive") b += 6; // and for a siege
    running = Math.max(running, Math.round(b));
    out.push(running);
  }
  return out;
}

/** The recommended player power entering the given level (0-based, clamped). */
export function powerBaseline(levelIndex: number): number {
  const b = (_baselines ??= computeBaselines());
  if (levelIndex <= 0) return b[0];
  if (levelIndex >= b.length) return b[b.length - 1];
  return b[levelIndex];
}

/** The full recommended-power table, one entry per level. */
export function powerBaselines(): number[] {
  return (_baselines ??= computeBaselines()).slice();
}

/** How a build measures up to a level's baseline — for a color/label cue. */
export type PowerStanding = "ready" | "close" | "under";
export function powerStanding(power: number, baseline: number): PowerStanding {
  const ratio = baseline > 0 ? power / baseline : 1;
  if (ratio >= 1) return "ready";
  if (ratio >= 0.8) return "close";
  return "under";
}
