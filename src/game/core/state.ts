import type { GameState, PlayerState } from "./types";
import { CONFIG } from "@/content/config";
import { ITEMS, CHEST_KEY_ID } from "@/content/items";
import { MONSTERS, ELITE } from "@/content/monsters";
import type { EliteKind } from "./types";
import { LEVELS, MAIN_LEVEL_COUNT } from "@/content/levels";
import { classDef, DEFAULT_CLASS_ID } from "@/content/classes";
import { generateLevel } from "./map/generate";
import { computeVisible } from "./map/fov";
import { idx, chebyshev } from "./grid";
import { mapInt } from "./rng";

/** Max Shoe-Man appearances in a single run (he never returns after showing up). */
export const SHOE_MAN_PER_RUN = 1;
/** Guaranteed minimum appearances if the run reaches the end of eligible levels. */
export const SHOE_MAN_MIN_SPAWNS = 1;
/** First level (1-based / HUD numbering) the Shoe-Man may appear on. */
export const SHOE_MAN_MIN_LEVEL = 4;

export function createPlayer(classId: string = DEFAULT_CLASS_ID): PlayerState {
  const cls = classDef(classId);
  const weapon = ITEMS[cls.weaponId];
  const armor = ITEMS[cls.armorId];
  return {
    x: 0,
    y: 0,
    maxHp: cls.maxHp,
    hp: cls.maxHp,
    lives: CONFIG.startingLives,
    classId: cls.id,
    weaponId: weapon.id,
    armorId: armor.id,
    weaponPower: weapon.power ?? 0,
    weaponBonus: 0,
    armorReduction: armor.reduction ?? 0,
    coins: 0,
    bag: cls.bag.map((b) => ({ ...b })),
    kills: 0,
    totalTurns: 0,
    goldEarned: 0,
    baseLightRadius: 8,
    lightRadius: 8,
    hasTorch: false,
    torchId: null,
    torchFuel: 0,
    effects: {},
    usedRiddles: [],
    shoeManSpawns: 0,
  };
}

export function clonePlayer(p: PlayerState): PlayerState {
  return {
    ...p,
    bag: p.bag.map((b) => ({ ...b })),
    effects: { ...p.effects },
    usedRiddles: [...(p.usedRiddles ?? [])],
    pet: p.pet ? { ...p.pet } : undefined,
  };
}

/** Light radius = base (from level) + torch bonus while a torch is lit. */
export function recomputeLight(p: PlayerState): void {
  const lit = p.hasTorch && p.torchFuel > 0;
  const src = p.torchId ? ITEMS[p.torchId] : null;
  const torchBonus = lit ? src?.lightBonus ?? 0 : 0;
  p.lightRadius = p.baseLightRadius + torchBonus;
}

/** Recompute FOV and merge into the explored (fog-memory) set. */
export function recomputeFOV(state: GameState): void {
  const vis = computeVisible(
    state.map,
    state.player.x,
    state.player.y,
    state.player.lightRadius
  );
  state.visible = vis;
  const explored = new Set(state.explored);
  for (const i of vis) explored.add(i);
  state.explored = Array.from(explored);
}

/**
 * Build a fresh GameState for entering a level. `player` carries over gear,
 * coins, and lives from the previous level; HP is refilled (a rest between
 * levels). Death-restart uses `entryPlayer` instead (see actions).
 */
/** Max HP for a spawned monster, including elite and champion-run scaling. */
export function scaledMonsterHp(
  defId: string,
  elite: EliteKind | undefined,
  enemyScale = 1
): number {
  const def = MONSTERS[defId];
  let hp = def.maxHp;
  if (elite) hp = Math.round(hp * ELITE[elite].hpMult);
  if (enemyScale <= 1) return hp;
  return Math.max(1, Math.ceil(hp * enemyScale));
}

function applyEnemyScale(state: GameState): void {
  const scale = state.enemyScale ?? 1;
  if (scale <= 1) return;
  for (const m of state.monsters) {
    m.hp = scaledMonsterHp(m.defId, m.elite, scale);
  }
}

export function beginLevel(
  masterSeed: string,
  levelIndex: number,
  player: PlayerState,
  enemyScale = 1
): GameState {
  const config = LEVELS[levelIndex];
  const data = generateLevel(config, levelIndex, masterSeed);

  const p = clonePlayer(player);
  p.bag = p.bag.filter((b) => b.defId !== CHEST_KEY_ID); // keys are per-level
  p.x = data.playerStart.x;
  p.y = data.playerStart.y;
  p.hp = p.maxHp; // fresh HP at the start of each level
  if (p.pet) p.pet.hp = p.pet.maxHp; // the rest heals your companion too
  p.effects = {}; // a fresh start sheds any lingering ward/poison/etc.
  p.baseLightRadius = config.baseLightRadius;
  recomputeLight(p);

  const state: GameState = {
    masterSeed,
    currentLevel: levelIndex,
    player: p,
    entryPlayer: clonePlayer(p),
    map: data.map,
    monsters: data.monsters,
    items: data.items,
    turnsLeft: config.turnLimit,
    turnCount: 0,
    levelKills: 0,
    questProgress: {},
    knownTraps: [],
    fireTiles: [],
    crackedWallHits: {},
    decals: {},
    altars: data.altars,
    trader: data.trader ?? undefined,
    riddler: data.riddler ?? undefined,
    barrage: [],
    visible: [],
    explored: [],
    status: "playing",
    messageLog: [`You enter ${config.title}.`],
    goalDone: false,
    goalDeferred: false,
    bonusDotTotal: data.dotTotal ?? 0,
    enemyScale,
  };
  applyEnemyScale(state);
  maybeSpawnShoeMan(state, levelIndex);
  recomputeFOV(state);
  return state;
}

/**
 * Random interloper: from `SHOE_MAN_MIN_LEVEL` onward, each level has a chance
 * to host a Shoe-Man — at most once per run (`SHOE_MAN_PER_RUN`). After he
 * appears (and whether or not you kill him), he does not spawn again. If he
 * still hasn't shown by the last eligible level, the spawn is forced so a full
 * run always meets him once. Otherwise chance is remaining-cap / levels-left.
 * Placement draws from the map-gen stream (already seeded for this level), so
 * it stays deterministic per (seed, level). The counter lives on the player and
 * only advances on spawn — death-restart reuses `entryPlayer` (pre-spawn count)
 * so the same level can roll again.
 */
function maybeSpawnShoeMan(state: GameState, levelIndex: number): void {
  if (levelIndex + 1 < SHOE_MAN_MIN_LEVEL) return; // not until level 4+
  if (levelIndex >= MAIN_LEVEL_COUNT) return; // never on the hidden bonus level
  const used = state.player.shoeManSpawns ?? 0;
  const left = SHOE_MAN_PER_RUN - used;
  if (left <= 0) return;
  const levelsLeft = MAIN_LEVEL_COUNT - levelIndex;
  if (levelsLeft <= 0) return;
  // Force the spawn if skipping now would miss the per-run minimum.
  const needMin = Math.max(0, SHOE_MAN_MIN_SPAWNS - used);
  const mustSpawn = needMin > 0 && levelsLeft <= needMin;
  // Otherwise P = left / levelsLeft (e.g. 2/7 on Frostspine, rises if deferred)
  if (!mustSpawn && mapInt(1, levelsLeft) > left) return;

  const { map, player } = state;
  const occupied = new Set(state.monsters.map((m) => idx(m.x, m.y, map.width)));
  occupied.add(idx(player.x, player.y, map.width));
  const far: number[] = [];
  const any: number[] = [];
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const i = idx(x, y, map.width);
      if (map.tiles[i] !== "floor" || occupied.has(i)) continue;
      any.push(i);
      if (chebyshev(x, y, player.x, player.y) >= CONFIG.minSpawnDistanceFromPlayer)
        far.push(i);
    }
  }
  const pool = far.length > 0 ? far : any;
  if (pool.length === 0) return;
  const i = pool[mapInt(0, pool.length - 1)];
  state.monsters.push({
    id: `shoeman-${levelIndex}`,
    defId: "shoe_man",
    x: i % map.width,
    y: Math.floor(i / map.width),
    hp: scaledMonsterHp("shoe_man", undefined, state.enemyScale ?? 1),
    state: "idle",
    lostTurns: 0,
  });
  state.player.shoeManSpawns = used + 1;
}
