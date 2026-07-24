import { createStore } from "zustand/vanilla";
import { useStore } from "zustand";

import type { GameState, PlayerAction, AltarInstance, TurnResult } from "@/game/core/types";
import { Rng } from "@/game/core/rng";
import { resolveTurn } from "@/game/core/actions";
import { applyAltar } from "@/game/core/altar";
import { beginLevel, createPlayer, clonePlayer } from "@/game/core/state";
import { goalConfigFor } from "@/game/core/goals";
import { giveItem } from "@/game/core/inventory";
import { LEVELS, isBonusLevel, MAIN_LEVEL_COUNT } from "@/content/levels";
import { CONFIG } from "@/content/config";
import { ITEMS, SHOP_TIERS, sellPrice, CHEST_KEY_ID, type ShopEntry } from "@/content/items";
import { MONSTERS } from "@/content/monsters";
import { CLASS_LIST } from "@/content/classes";
import { randomRiddle, type Riddle } from "@/content/riddles";
import { PETS, petOfferForLevel } from "@/content/pets";
import { OPENING, BIOME_GRADIENT } from "@/content/ascii";
import { gameplaySeed } from "@/lib/hash";
import { emitEffects } from "@/lib/effectBus";
import { initSound, isSoundOn, setSoundOn, playSfx } from "@/lib/sound";
import type { InputCommand } from "@/game/input/keymap";
import { serialize } from "@/save/serialize";
import {
  writeSave,
  readSave,
  clearSave,
  peekSaveInfo,
  type SaveInfo,
} from "@/save/storage";

export type UIMode =
  | "splash"
  | "classSelect"
  | "levelSplash"
  | "playing"
  | "paused"
  | "inventory"
  | "help"
  | "narration"
  | "shop"
  | "targeting"
  | "altar"
  | "traderPrompt"
  | "exitPrompt"
  | "riddlePrompt"
  | "riddle"
  | "gameover"
  | "victory"
  | "champion";

export interface TargetingData {
  /** "firebomb" throws the potion `defId`; "ranged" fires the equipped bow;
   * "blink" teleports the player to the chosen tile (Phial of Blinking) */
  kind: "firebomb" | "ranged" | "blink";
  defId: string;
  x: number;
  y: number;
  range: number;
}

export interface RunResult {
  kills: number;
  turns: number;
  gold: number;
  timeMs: number;
  victory: boolean;
}

export interface KillToast {
  id: number;
  name: string;
  glyph: string;
  color: string;
  /** banner heading — "Enemy Killed" for kills, "Picked Up" for loot */
  label: string;
}

export interface NarrationData {
  title: string;
  body: string;
  artGradient?: string;
  /** chapter accent (divider + flat-title fallback) — biome palette accent */
  accent?: string;
  onContinue: "beginPlay" | "nextLevel" | "restartLevel" | "victory";
  buttonLabel: string;
}

export interface GameStore {
  mode: UIMode;
  game: GameState | null;
  rng: Rng | null;
  hasSave: boolean;
  saveInfo: SaveInfo | null;
  narration: NarrationData | null;
  /** how many of each item bought during the current shop visit */
  shopPurchases: Record<string, number>;
  /** true when the shop was opened by bumping an in-level trader (vs. the
   * between-level shop) — the Cache then shows an Exit that returns to play */
  traderShop: boolean;
  /** active targeting cursor (null unless mode === "targeting") */
  targeting: TargetingData | null;
  /** the shrine being contemplated (null unless mode === "altar") */
  activeAltar: AltarInstance | null;
  /** the riddle being posed (null unless mode === "riddle") */
  activeRiddle: Riddle | null;
  /** how the last riddle resolved (for the modal's feedback flash) */
  riddleOutcome: { correct: boolean; message: string } | null;
  /** stats captured when a run ends (shown on victory / game-over) */
  runResult: RunResult | null;
  /** victory after the throne — player can opt into the hidden bonus maze */
  bonusOfferAvailable: boolean;
  /** global SFX toggle (persisted across sessions) */
  soundOn: boolean;
  /** queued kill splashes (cosmetic; one shown at a time) */
  killToasts: KillToast[];

  // lifecycle
  init: () => void;
  newGame: (classId: string, seed?: string) => void;
  chooseClass: (classId: string) => void;
  resumeGame: () => void;
  quitToTitle: () => void;

  // shop
  buyShopEntry: (entry: ShopEntry) => void;
  sellBagItem: (defId: string) => void;
  leaveShop: () => void;
  /** close an in-level trader's Cache, returning to play at the same spot */
  exitTrader: () => void;
  /** the step-onto-trader prompt: yes opens the Cache, no walks on past */
  acceptTraderPrompt: () => void;
  declineTraderPrompt: () => void;
  /** the step-onto-exit prompt: yes leaves the level, no lets you keep exploring */
  acceptExitPrompt: () => void;
  declineExitPrompt: () => void;
  /** the step-onto-riddle-master prompt: yes poses a riddle, no walks on past */
  acceptRiddlePrompt: () => void;
  declineRiddlePrompt: () => void;
  /** answer the posed riddle by choice index (right = coins, wrong = -HP) */
  answerRiddle: (choice: number) => void;
  /** dismiss the riddle result flash and return to play */
  closeRiddle: () => void;

  // cursor targeting (firebomb throw + ranged fire share the cursor)
  beginTargeting: (defId: string) => void;
  beginRangedTargeting: () => void;
  beginBlinkTargeting: (defId: string) => void;
  moveCursor: (dx: number, dy: number) => void;
  confirmTarget: () => void;
  cancelTarget: () => void;

  // altar / shrine interaction
  acceptAltar: () => void;
  declineAltar: () => void;

  // the turn-based LoopDriver entry point (the seam)
  submitAction: (action: PlayerAction) => void;

  // dev tooling (only reachable from dev-gated UI/keys)
  debugJumpTo: (levelIndex: number) => void;
  debugSkipLevel: () => void;

  // input + ui
  handleCommand: (cmd: InputCommand) => void;
  setMode: (mode: UIMode) => void;
  toggleSound: () => void;
  dismissKillToast: () => void;
  continueNarration: () => void;
  finishLevelSplash: () => void;
  /** from the victory screen — enter the hidden pac-man bonus level */
  enterBonusLevel: () => void;
  /** champion screen — restart at level 1 with inventory, harder foes */
  startChampionRun: () => void;
  useBagSlot: (n: number) => void;

  // persistence
  persist: () => void;
}

// Accumulated wall-clock play time for the current run (ms). Persisted in the
// save so it totals across sessions; lives here (not in GameState) so a
// death-restart's entry snapshot never rewinds it. `sessionStartMs` marks when
// the current session's timing began (New Game / Resume).
let runPlayMs = 0;
let sessionStartMs = 0;

// Dev-only tooling is dead-code-eliminated from the production/static build.
export const DEV = process.env.NODE_ENV !== "production";

// Riddle master payouts: coins for a right answer, current-HP cost for a wrong one.
const RIDDLE_REWARD = 20;
const RIDDLE_PENALTY = 2;

/** Roll the current session's elapsed time into the accumulated total. */
function flushPlaytime() {
  const now = Date.now();
  runPlayMs += Math.max(0, now - sessionStartMs);
  sessionStartMs = now;
}

/** Turn a turn's cosmetic events into (at most a couple of) SFX cues. Taking
 * damage always announces itself; you only hear your own hit on a clean blow. */
function playTurnSfx(events: TurnResult["events"]) {
  const has = (k: string) => events.some((e) => e.kind === k);
  const tookDmg = events.some((e) => e.kind === "damage" && e.toPlayer);
  const dealtDmg = events.some((e) => e.kind === "damage" && !e.toPlayer);
  if (has("coin")) playSfx("coin");
  if (has("pickup")) playSfx("pickup");
  if (has("quaff") || has("heal")) playSfx("quaff"); // heal = foraged bite
  if (has("shoot")) playSfx("shoot");
  if (has("thud")) playSfx("thud");
  if (has("crumble")) playSfx("crumble");
  if (has("door")) playSfx("door");
  if (has("blast")) playSfx("blast");
  // a trap's snap stands in for the generic hurt on that turn
  if (has("trap")) playSfx("trap");
  else if (tookDmg) playSfx("hurt");
  else if (dealtDmg && !has("blast")) playSfx("hit");
  if (has("step")) playSfx("step");
}

function killEventsFrom(events: TurnResult["events"]) {
  return events.filter(
    (e): e is { kind: "kill"; name: string; glyph: string; color: string } =>
      e.kind === "kill"
  );
}

function lootEventsFrom(events: TurnResult["events"]) {
  return events.filter(
    (e): e is { kind: "loot"; name: string; glyph: string; color: string } =>
      e.kind === "loot"
  );
}

// Boss sting: play once when a boss first enters view, tracked per level.
let bossStingLevel = -1;
let bossStingSeen = new Set<string>();
function playBossSting(game: GameState) {
  if (game.currentLevel !== bossStingLevel) {
    bossStingLevel = game.currentLevel;
    bossStingSeen = new Set();
  }
  const w = game.map.width;
  const visible = new Set(game.visible);
  for (const m of game.monsters) {
    if (!MONSTERS[m.defId].isBoss) continue;
    if (bossStingSeen.has(m.id)) continue;
    if (visible.has(m.y * w + m.x)) {
      bossStingSeen.add(m.id);
      playSfx("boss");
    }
  }
}

export const gameStore = createStore<GameStore>((set, get) => {
  const makeRunResult = (game: GameState, victory: boolean): RunResult => {
    flushPlaytime();
    return {
      kills: game.player.kills,
      turns: game.player.totalTurns,
      gold: game.player.goldEarned,
      timeMs: runPlayMs,
      victory,
    };
  };
  // Commit mutated game state with a fresh top-level identity so subscribers
  // (React HUD + canvas renderer) re-read it.
  const commit = () => set({ game: { ...get().game! } });

  const persist = () => {
    const s = get();
    if (!s.game || !s.rng) return;
    flushPlaytime();
    writeSave(serialize(s.game, s.rng, runPlayMs));
    set({
      hasSave: true,
      saveInfo: {
        level: s.game.currentLevel,
        turn: s.game.turnCount,
        title: isBonusLevel(s.game.currentLevel)
          ? LEVELS[MAIN_LEVEL_COUNT - 1]?.title ?? ""
          : LEVELS[s.game.currentLevel]?.title ?? "",
      },
    });
  };

  const handleLevelComplete = () => {
    const game = get().game!;
    // An iron key is a per-level thing: if you cleared the level without ever
    // finding its chest, the unused key is discarded now (so it never lingers
    // in the shop/inventory or misleads you into the next level).
    game.player.bag = game.player.bag.filter((b) => b.defId !== CHEST_KEY_ID);
    const isBonusComplete = game.currentLevel >= LEVELS.length - 1;
    const throneWithBonus =
      game.currentLevel === MAIN_LEVEL_COUNT - 1 &&
      LEVELS[game.currentLevel + 1]?.bonus === true;
    // Victory screens skip the level-clear jingle; everything else gets it.
    if (!isBonusComplete && !throneWithBonus) playSfx("levelClear");
    if (isBonusComplete) {
      clearSave();
      set({
        game: { ...game },
        mode: "champion",
        hasSave: false,
        saveInfo: null,
        runResult: makeRunResult(game, true),
        bonusOfferAvailable: false,
      });
      return;
    }
    if (throneWithBonus) {
      set({
        game: { ...game },
        mode: "victory",
        runResult: makeRunResult(game, true),
        bonusOfferAvailable: true,
      });
      return;
    }
    const nextIdx = game.currentLevel + 1;
    const nextCfg = LEVELS[nextIdx];
    set({
      game: { ...game },
      mode: "narration",
      narration: {
        title: `${LEVELS[game.currentLevel].title} — cleared`,
        body: LEVELS[game.currentLevel].narration,
        artGradient: BIOME_GRADIENT[nextCfg.biome],
        accent: nextCfg.palette.accent,
        onContinue: "nextLevel",
        buttonLabel: `Onward — ${nextCfg.title}`,
      },
    });
  };

  const handleDeath = () => {
    const game = get().game!;
    playSfx("death");
    game.player.lives -= 1;
    if (game.player.lives <= 0) {
      clearSave();
      set({
        game: { ...game },
        mode: "gameover",
        hasSave: false,
        saveInfo: null,
        runResult: makeRunResult(game, false),
      });
      return;
    }
    set({
      game: { ...game },
      mode: "narration",
      narration: {
        title: "You Fall",
        body: `Darkness swallows you.\n\nBut the quest is not yet ended. You draw breath, and rise once more.\n\nLives remaining: ${game.player.lives}`,
        accent: "#ff5a5a",
        onContinue: "restartLevel",
        buttonLabel: "Rise",
      },
    });
  };

  const enqueueKillToasts = (events: TurnResult["events"]) => {
    const kills = killEventsFrom(events);
    const loot = lootEventsFrom(events);
    if (!kills.length && !loot.length) return;
    const base = Date.now();
    set((s) => ({
      killToasts: [
        ...s.killToasts,
        ...kills.map((k, i) => ({
          id: base + i,
          name: k.name,
          glyph: k.glyph,
          color: k.color,
          label: "Enemy Killed",
        })),
        ...loot.map((k, i) => ({
          id: base + 1000 + i,
          name: k.name,
          glyph: k.glyph,
          color: k.color,
          label: "Picked Up",
        })),
      ],
    }));
  };

  return {
    mode: "splash",
    game: null,
    rng: null,
    hasSave: false,
    saveInfo: null,
    narration: null,
    shopPurchases: {},
    traderShop: false,
    targeting: null,
    activeAltar: null,
    activeRiddle: null,
    riddleOutcome: null,
    runResult: null,
    bonusOfferAvailable: false,
    soundOn: true,
    killToasts: [],

    init: () => {
      initSound(); // load the persisted SFX preference (client-only)
      const info = peekSaveInfo();
      set({ hasSave: !!info, saveInfo: info, soundOn: isSoundOn() });
    },

    chooseClass: (classId: string) => get().newGame(classId),

    newGame: (classId: string, seed?: string) => {
      const masterSeed =
        seed && seed.trim()
          ? seed.trim()
          : String(Math.floor(Math.random() * 1e9));
      const player = createPlayer(classId);
      const rng = new Rng(gameplaySeed(masterSeed));
      const game = beginLevel(masterSeed, 0, player);
      runPlayMs = 0;
      sessionStartMs = Date.now();
      set({
        game,
        rng,
        mode: "narration",
        runResult: null,
        narration: {
          title: OPENING.title,
          body: OPENING.body,
          artGradient: OPENING.gradient,
          accent: LEVELS[0].palette.accent,
          onContinue: "beginPlay",
          buttonLabel: "Descend into the pit",
        },
      });
    },

    resumeGame: () => {
      const save = readSave();
      if (!save) {
        set({ mode: "splash", hasSave: false, saveInfo: null });
        return;
      }
      const rng = new Rng(0, save.gameplayRngState);
      runPlayMs = save.playMs ?? 0;
      sessionStartMs = Date.now();
      set({ game: save.game, rng, mode: "playing", narration: null });
    },

    quitToTitle: () => {
      if (get().bonusOfferAvailable) clearSave();
      const info = peekSaveInfo();
      set({
        mode: "splash",
        game: null,
        rng: null,
        narration: null,
        hasSave: !!info,
        saveInfo: info,
        runResult: null,
        bonusOfferAvailable: false,
        killToasts: [],
      });
    },

    enterBonusLevel: () => {
      const { game, bonusOfferAvailable, rng } = get();
      if (!game || !bonusOfferAvailable || !rng) return;
      playSfx("uiSelect");
      const nextIdx = MAIN_LEVEL_COUNT;
      const ng = beginLevel(
        game.masterSeed,
        nextIdx,
        clonePlayer(game.player),
        game.enemyScale ?? 1
      );
      ng.messageLog.push(
        "A hidden maze of spirits and golden motes stretches before you. Gather every dot, avoid the wanderers, and claim what waits at the center."
      );
      set({
        game: ng,
        mode: "playing",
        bonusOfferAvailable: false,
        runResult: null,
        narration: null,
      });
      get().persist();
    },

    startChampionRun: () => {
      const { game, rng } = get();
      if (!game || !rng) return;
      playSfx("uiSelect");
      const player = clonePlayer(game.player);
      player.shoeManSpawns = 0;
      player.usedRiddles = [];
      player.kills = 0;
      player.totalTurns = 0;
      player.goldEarned = 0;
      const ng = beginLevel(
        game.masterSeed,
        0,
        player,
        CONFIG.championEnemyScale
      );
      ng.messageLog.push(
        "You descend again, the Ultimate Staff in hand. The realm trembles — every foe now fights with doubled fury."
      );
      set({
        game: ng,
        mode: "levelSplash",
        runResult: null,
        narration: null,
        bonusOfferAvailable: false,
      });
      get().persist();
    },

    submitAction: (action: PlayerAction) => {
      const { mode, game, rng } = get();
      if (mode !== "playing" || !game || !rng) return;

      // remember where the player stood so we can tell if this turn stepped
      // them ONTO the wandering trader's tile (prompt only on arrival)
      const prevX = game.player.x;
      const prevY = game.player.y;

      const res = resolveTurn(game, action, rng);
      if (!res.tookTurn) {
        commit(); // no turn spent, but state (bag/equip) may have changed
        return;
      }
      enqueueKillToasts(res.events);
      if (res.goalComplete) {
        // Some goals you satisfy by arriving somewhere / grabbing the last
        // element / slaying the guardian — don't yank the player off the level
        // the instant it's met. Offer a yes/no first, and let them decline and
        // keep exploring (grab loot, finish a fight) before committing to leave.
        // Declining sets `goalDeferred` (so the core stops auto-completing) and
        // they leave by (re)stepping onto the exit. Other goals advance immediately.
        const goal = goalConfigFor(game);
        if (
          goal.type === "reachLocation" ||
          goal.type === "collectX" ||
          goal.type === "killTarget" ||
          goal.type === "killCount"
        ) {
          commit();
          emitEffects(res.events);
          playTurnSfx(res.events);
          persist();
          set({ mode: "exitPrompt" });
          return;
        }
        handleLevelComplete();
        return;
      }
      if (res.playerDied) {
        handleDeath();
        return;
      }
      commit();
      emitEffects(res.events); // cosmetic hit/projectile animations
      playTurnSfx(res.events); // SFX cues off the same events
      playBossSting(game); // ominous sting when a boss first comes into view
      persist();
      // Stepping onto an unspent shrine offers its bargain — AFTER the move
      // resolves, so an altar never blocks a route (decline = walk on past it).
      const altar = game.altars.find(
        (a) => !a.used && a.x === game.player.x && a.y === game.player.y
      );
      if (altar) {
        set({ mode: "altar", activeAltar: altar });
        return;
      }
      // Likewise the wandering trader never blocks the way: stepping ONTO its
      // tile (position actually changed this turn) offers a yes/no visit —
      // decline and you simply walk on through and past it.
      const t = game.trader;
      if (
        t &&
        game.player.x === t.x &&
        game.player.y === t.y &&
        (game.player.x !== prevX || game.player.y !== prevY)
      ) {
        set({ mode: "traderPrompt" });
        return;
      }
      // Same for the riddle master: stepping ONTO its tile offers a yes/no —
      // decline and you walk on past; it stays put until you answer a riddle.
      const rm = game.riddler;
      if (
        rm &&
        game.player.x === rm.x &&
        game.player.y === rm.y &&
        (game.player.x !== prevX || game.player.y !== prevY)
      ) {
        set({ mode: "riddlePrompt" });
        return;
      }
      // Once the objective is met but the player chose to stay (goalDeferred),
      // the exit tile is the "leave now" point — stepping onto it re-offers the
      // choice, exactly like reaching an exit point.
      const exit = game.map.exit;
      if (
        game.goalDeferred &&
        exit &&
        game.player.x === exit.x &&
        game.player.y === exit.y &&
        (game.player.x !== prevX || game.player.y !== prevY)
      ) {
        set({ mode: "exitPrompt" });
      }
    },

    continueNarration: () => {
      const { narration, game } = get();
      if (!narration) return;
      switch (narration.onContinue) {
        case "beginPlay":
          set({ mode: "levelSplash", narration: null });
          break;
        case "nextLevel": {
          const completed = game!.currentLevel;
          const tier = LEVELS[completed].shopTier;
          if (tier != null && SHOP_TIERS[tier]) {
            // Visit the shop before the next level loads. Keep the current
            // game state (for coins/gear) until the player leaves the shop.
            set({ mode: "shop", narration: null, shopPurchases: {} });
          } else {
            const player = clonePlayer(game!.player);
            const nextIdx = completed + 1;
            const ng = beginLevel(
              game!.masterSeed,
              nextIdx,
              player,
              game!.enemyScale ?? 1
            );
            if (LEVELS[nextIdx]?.bonus) {
              ng.messageLog.push(
                "A hidden maze of spirits and golden motes stretches before you. Gather every dot, avoid the wanderers, and claim what waits at the center."
              );
            }
            set({
              game: ng,
              mode: LEVELS[nextIdx]?.bonus ? "playing" : "levelSplash",
              narration: null,
            });
            if (LEVELS[nextIdx]?.bonus) persist();
          }
          break;
        }
        case "restartLevel": {
          const player = clonePlayer(game!.entryPlayer);
          player.lives = game!.player.lives; // keep the decremented life count
          const ng = beginLevel(
            game!.masterSeed,
            game!.currentLevel,
            player,
            game!.enemyScale ?? 1
          );
          set({
            game: ng,
            mode: isBonusLevel(game!.currentLevel) ? "playing" : "levelSplash",
            narration: null,
          });
          break;
        }
        case "victory":
          clearSave();
          set({ mode: "victory", narration: null, hasSave: false, saveInfo: null });
          break;
      }
    },

    finishLevelSplash: () => {
      if (get().mode !== "levelSplash") return;
      set({ mode: "playing" });
      persist();
    },

    buyShopEntry: (entry: ShopEntry) => {
      const { game, shopPurchases } = get();
      if (!game) return;
      const bought = shopPurchases[entry.itemId] ?? 0;
      if (entry.maxQty != null && bought >= entry.maxQty) return;
      if (game.player.coins < entry.price) return;
      const def = ITEMS[entry.itemId];
      if (def.category === "pet") {
        // Pets don't go in the bag and can't be stacked — one companion only.
        const petDef = def.petKind ? PETS[def.petKind] : null;
        if (!petDef || game.player.pet) return;
        game.player.coins -= entry.price;
        game.player.pet = { kind: petDef.kind, hp: petDef.maxHp, maxHp: petDef.maxHp };
      } else {
        game.player.coins -= entry.price;
        giveItem(game.player, entry.itemId);
      }
      playSfx("coin"); // gold changing hands
      set({
        game: { ...game },
        shopPurchases: { ...shopPurchases, [entry.itemId]: bought + 1 },
      });
      persist();
    },

    sellBagItem: (defId: string) => {
      const { game } = get();
      if (!game) return;
      const entry = game.player.bag.find((b) => b.defId === defId);
      if (!entry) return;
      const price = sellPrice(ITEMS[defId]);
      if (price <= 0) return; // not a sellable category
      entry.count -= 1;
      if (entry.count <= 0)
        game.player.bag = game.player.bag.filter((b) => b !== entry);
      game.player.coins += price;
      game.player.goldEarned += price; // selling still counts toward run gold
      playSfx("coin");
      set({ game: { ...game } });
      persist();
    },

    leaveShop: () => {
      const game = get().game!;
      const player = clonePlayer(game.player);
      const ng = beginLevel(
        game.masterSeed,
        game.currentLevel + 1,
        player,
        game.enemyScale ?? 1
      );
      set({ game: ng, mode: "levelSplash", shopPurchases: {}, traderShop: false });
    },

    exitTrader: () => {
      // Close the in-level Cache and drop straight back into play. Having done
      // business once, the wandering trader packs up and leaves the map, so
      // stepping back onto that spot won't re-open the Cache.
      const { game } = get();
      if (game) game.trader = undefined;
      set({ game: game ? { ...game } : game, mode: "playing", traderShop: false, shopPurchases: {} });
      get().persist();
    },

    acceptTraderPrompt: () => {
      playSfx("uiSelect");
      set({ mode: "shop", traderShop: true, shopPurchases: {} });
    },

    declineTraderPrompt: () => {
      // "No thanks" — just resume play; the player is standing on the trader's
      // (walkable) tile and can carry on through and past it.
      playSfx("uiBack");
      set({ mode: "playing" });
    },

    acceptExitPrompt: () => {
      // "Yes, leave" — clear the level for real.
      playSfx("uiSelect");
      handleLevelComplete();
    },

    declineExitPrompt: () => {
      // "Not yet" — defer the objective so the level stops auto-completing, and
      // resume play. Explore more, then (re)step onto the exit (>) whenever
      // you're ready to move on.
      const game = get().game!;
      game.goalDeferred = true;
      playSfx("uiBack");
      set({ game: { ...game }, mode: "playing" });
      get().persist();
    },

    acceptRiddlePrompt: () => {
      // "Yes, test me" — pose a random riddle on its own screen, skipping any
      // the player has already answered this run.
      playSfx("uiSelect");
      const used = get().game?.player.usedRiddles ?? [];
      set({ mode: "riddle", activeRiddle: randomRiddle(used), riddleOutcome: null });
    },

    declineRiddlePrompt: () => {
      // "No thanks" — resume play; the master waits on its (walkable) tile.
      playSfx("uiBack");
      set({ mode: "playing" });
    },

    answerRiddle: (choice: number) => {
      const { game, activeRiddle } = get();
      if (!game || !activeRiddle) return;
      const correct = choice === activeRiddle.answer;
      // Mark it used so this riddle never comes up again this run — recorded on
      // the live player (carries to later levels via clonePlayer) AND on the
      // entry snapshot (so a death-restart of this level won't repeat it either).
      if (!game.player.usedRiddles.includes(activeRiddle.id))
        game.player.usedRiddles.push(activeRiddle.id);
      if (!game.entryPlayer.usedRiddles.includes(activeRiddle.id))
        game.entryPlayer.usedRiddles.push(activeRiddle.id);
      if (correct) {
        game.player.coins += RIDDLE_REWARD;
        game.player.goldEarned += RIDDLE_REWARD; // counts toward run gold
        playSfx("coin");
      } else {
        // dock current ("temporary") HP, but never let a riddle be lethal
        game.player.hp = Math.max(1, game.player.hp - RIDDLE_PENALTY);
        playSfx("hurt");
      }
      // The master is spent once answered — remove it so it can't be farmed.
      game.riddler = undefined;
      set({
        game: { ...game },
        riddleOutcome: {
          correct,
          message: correct
            ? `Correct! The riddle master presses ${RIDDLE_REWARD} coins into your palm.`
            : `Wrong. The riddle master's gaze burns — you lose ${RIDDLE_PENALTY} health.`,
        },
      });
      persist();
    },

    closeRiddle: () => {
      set({ mode: "playing", activeRiddle: null, riddleOutcome: null });
    },

    // ── dev tooling ──
    debugJumpTo: (levelIndex: number) => {
      const masterSeed = String(Math.floor(Math.random() * 1e9));
      const player = createPlayer();
      // give a loadout roughly matching where you'd be by this level
      const w =
        levelIndex >= 7 ? "w_sun" : levelIndex >= 5 ? "w_ench" : levelIndex >= 3 ? "w_axe" : "w_short";
      const a =
        levelIndex >= 7 ? "a_plate" : levelIndex >= 5 ? "a_scale" : levelIndex >= 3 ? "a_chain" : "a_leather";
      player.weaponId = w;
      player.weaponPower = ITEMS[w].power ?? 0;
      player.armorId = a;
      player.armorReduction = ITEMS[a].reduction ?? 0;
      player.coins = 80;
      player.bag = [
        { defId: "p_heal", count: 3 },
        { defId: "p_gheal", count: 2 },
        { defId: "p_bomb", count: 2 },
        { defId: "p_ward", count: 1 },
        { defId: "p_might", count: 1 },
        { defId: "p_detect", count: 2 },
      ];
      player.hasTorch = true;
      player.torchId = "i_lantern";
      player.torchFuel = ITEMS["i_lantern"].fuel ?? 200;
      const rng = new Rng(gameplaySeed(masterSeed));
      const game = beginLevel(masterSeed, levelIndex, player);
      runPlayMs = 0;
      sessionStartMs = Date.now();
      set({ game, rng, mode: "levelSplash", narration: null, runResult: null });
    },

    debugSkipLevel: () => {
      const game = get().game;
      if (!game) return;
      const next = game.currentLevel + 1;
      if (next >= LEVELS.length) {
        clearSave();
        set({
          game: { ...game },
          mode: isBonusLevel(game.currentLevel) ? "champion" : "victory",
          hasSave: false,
          saveInfo: null,
          runResult: makeRunResult(game, true),
          bonusOfferAvailable: false,
        });
        return;
      }
      const ng = beginLevel(
        game.masterSeed,
        next,
        clonePlayer(game.player),
        game.enemyScale ?? 1
      );
      set({
        game: ng,
        mode: isBonusLevel(next) ? "playing" : "levelSplash",
        narration: null,
      });
    },

    useBagSlot: (n: number) => {
      const { game, mode } = get();
      if (!game) return;
      const entry = game.player.bag[n - 1];
      if (!entry) return;
      const def = ITEMS[entry.defId];
      if (mode === "inventory") set({ mode: "playing" });
      if (def.category === "potion") {
        if (def.effect === "bomb") get().beginTargeting(entry.defId);
        else if (def.effect === "blink") get().beginBlinkTargeting(entry.defId);
        else get().submitAction({ type: "useItem", defId: entry.defId });
      } else if (def.category === "weapon" || def.category === "armor") {
        get().submitAction({ type: "equip", defId: entry.defId });
      }
    },

    beginTargeting: (defId: string) => {
      const { game } = get();
      if (!game) return;
      const p = game.player;
      const w = game.map.width;
      const visible = new Set(game.visible);
      // start the cursor on the nearest visible monster in range, else on you
      let cx = p.x;
      let cy = p.y;
      let best = Infinity;
      for (const m of game.monsters) {
        if (!visible.has(m.y * w + m.x)) continue;
        const d = Math.max(Math.abs(p.x - m.x), Math.abs(p.y - m.y));
        if (d <= CONFIG.throwRange && d < best) {
          best = d;
          cx = m.x;
          cy = m.y;
        }
      }
      set({
        mode: "targeting",
        targeting: { kind: "firebomb", defId, x: cx, y: cy, range: CONFIG.throwRange },
      });
    },

    beginBlinkTargeting: (defId: string) => {
      const { game } = get();
      if (!game) return;
      const p = game.player;
      set({
        mode: "targeting",
        targeting: { kind: "blink", defId, x: p.x, y: p.y, range: CONFIG.blinkRange },
      });
    },

    beginRangedTargeting: () => {
      const { game } = get();
      if (!game) return;
      const p = game.player;
      const wpn = ITEMS[p.weaponId];
      if (!wpn.ranged) return; // no bow equipped
      const ammo = p.bag.find((b) => b.defId === wpn.ranged!.ammoId);
      if (!ammo || ammo.count <= 0) return; // no arrows
      const range = wpn.ranged.range;
      const w = game.map.width;
      const visible = new Set(game.visible);
      // start on the nearest visible monster within range, else on yourself
      let cx = p.x;
      let cy = p.y;
      let best = Infinity;
      for (const m of game.monsters) {
        if (!visible.has(m.y * w + m.x)) continue;
        const d = Math.max(Math.abs(p.x - m.x), Math.abs(p.y - m.y));
        if (d <= range && d < best) {
          best = d;
          cx = m.x;
          cy = m.y;
        }
      }
      set({
        mode: "targeting",
        targeting: { kind: "ranged", defId: p.weaponId, x: cx, y: cy, range },
      });
    },

    moveCursor: (dx: number, dy: number) => {
      const { targeting, game } = get();
      if (!targeting || !game) return;
      const nx = Math.max(0, Math.min(game.map.width - 1, targeting.x + dx));
      const ny = Math.max(0, Math.min(game.map.height - 1, targeting.y + dy));
      const d = Math.max(
        Math.abs(game.player.x - nx),
        Math.abs(game.player.y - ny)
      );
      if (d > targeting.range) return; // stay within throwing distance
      set({ targeting: { ...targeting, x: nx, y: ny } });
    },

    confirmTarget: () => {
      const { targeting } = get();
      if (!targeting) return;
      const { kind, defId, x, y } = targeting;
      set({ mode: "playing", targeting: null });
      if (kind === "ranged") get().submitAction({ type: "shootAt", x, y });
      else if (kind === "blink") get().submitAction({ type: "blinkTo", defId, x, y });
      else get().submitAction({ type: "throwAt", defId, x, y });
    },

    cancelTarget: () => set({ mode: "playing", targeting: null }),

    acceptAltar: () => {
      const { game, activeAltar } = get();
      if (!game || !activeAltar) return;
      const result = applyAltar(game, activeAltar); // pays cost + grants boon in-place
      if (result == null) return; // can't afford — keep the modal open
      playSfx("altar");
      set({ game: { ...game }, mode: "playing", activeAltar: null });
      persist();
    },

    declineAltar: () => set({ mode: "playing", activeAltar: null }),

    setMode: (mode: UIMode) => set({ mode }),

    toggleSound: () => {
      const on = !get().soundOn;
      setSoundOn(on); // persists to localStorage
      set({ soundOn: on });
    },

    dismissKillToast: () =>
      set((s) => ({ killToasts: s.killToasts.slice(1) })),

    persist,

    handleCommand: (cmd: InputCommand) => {
      const { mode } = get();
      if (cmd.kind === "action") {
        if (mode === "playing") get().submitAction(cmd.action);
        else if (mode === "targeting" && cmd.action.type === "move")
          get().moveCursor(cmd.action.dx, cmd.action.dy);
        return;
      }
      if (cmd.kind === "bagSlot") {
        // Bag hotkeys only act with the inventory screen open — prevents
        // fat-fingering a potion/equip mid-move during play.
        if (mode === "inventory") get().useBagSlot(cmd.n);
        else if (mode === "classSelect") {
          const cls = CLASS_LIST[cmd.n - 1];
          if (cls) get().chooseClass(cls.id);
        } else if (mode === "riddle") {
          // number keys pick a riddle answer (only before it's resolved)
          const r = get().activeRiddle;
          if (r && !get().riddleOutcome && cmd.n >= 1 && cmd.n <= r.choices.length)
            get().answerRiddle(cmd.n - 1);
        } else if (mode === "shop") {
          const g = get().game;
          const entry = g ? shopEntries(g, get().traderShop)[cmd.n - 1] : undefined;
          if (entry) get().buyShopEntry(entry);
        }
        return;
      }
      // cmd.kind === "ui"
      switch (cmd.cmd) {
        case "pause":
          if (mode === "classSelect") {
            playSfx("uiBack");
            set({ mode: "splash" }); // back out of class select to the title
          } else if (mode === "playing") {
            playSfx("uiSelect");
            set({ mode: "paused" });
          } else if (mode === "targeting") {
            playSfx("uiBack");
            get().cancelTarget();
          } else if (mode === "altar") {
            playSfx("uiBack");
            get().declineAltar();
          } else if (mode === "traderPrompt") {
            get().declineTraderPrompt(); // Esc = "no", walk on past
          } else if (mode === "exitPrompt") {
            get().declineExitPrompt(); // Esc = "not yet", keep exploring
          } else if (mode === "riddlePrompt") {
            get().declineRiddlePrompt(); // Esc = "no", walk on past
          } else if (mode === "riddle") {
            // Esc during a riddle: bail out (only possible before answering)
            if (get().riddleOutcome) get().closeRiddle();
            else {
              playSfx("uiBack");
              set({ mode: "playing", activeRiddle: null });
            }
          } else if (mode === "shop" && get().traderShop) {
            playSfx("uiBack");
            get().exitTrader(); // Esc closes an in-level Cache back to play
          } else if (mode === "paused" || mode === "inventory" || mode === "help") {
            playSfx("uiBack");
            set({ mode: "playing" });
          }
          break;
        case "fire":
          if (mode === "playing") get().beginRangedTargeting();
          else if (mode === "targeting") get().confirmTarget();
          break;
        case "inventory":
          if (mode === "playing") {
            playSfx("uiSelect");
            set({ mode: "inventory" });
          } else if (mode === "inventory") {
            playSfx("uiBack");
            set({ mode: "playing" });
          }
          break;
        case "help":
          if (mode === "playing") {
            playSfx("uiSelect");
            set({ mode: "help" });
          } else if (mode === "help") {
            playSfx("uiBack");
            set({ mode: "playing" });
          }
          break;
        case "confirm":
          if (mode === "splash") {
            // Enter on the title does the default action — resume a run if one
            // exists, else open class select (for when focus isn't on a button).
            playSfx("uiSelect");
            if (get().hasSave) get().resumeGame();
            else set({ mode: "classSelect" });
          } else if (mode === "narration") {
            playSfx("uiSelect");
            get().continueNarration();
          } else if (mode === "shop") {
            playSfx("uiSelect");
            if (get().traderShop) get().exitTrader();
            else get().leaveShop();
          } else if (mode === "targeting") {
            get().confirmTarget(); // its own shoot/blast SFX
          } else if (mode === "altar") {
            get().acceptAltar(); // its own chime
          } else if (mode === "traderPrompt") {
            get().acceptTraderPrompt(); // Enter = "yes", open the Cache
          } else if (mode === "exitPrompt") {
            get().acceptExitPrompt(); // Enter = "yes", leave the level
          } else if (mode === "riddlePrompt") {
            get().acceptRiddlePrompt(); // Enter = "yes", pose a riddle
          } else if (mode === "riddle") {
            if (get().riddleOutcome) get().closeRiddle(); // Enter dismisses result
          } else if (mode === "champion") {
            playSfx("uiSelect");
            get().startChampionRun();
          } else if (mode === "victory") {
            playSfx("uiSelect");
            if (get().bonusOfferAvailable) get().enterBonusLevel();
            else get().quitToTitle();
          } else if (mode === "gameover") {
            playSfx("uiSelect");
            get().quitToTitle();
          } else if (mode === "paused" || mode === "inventory" || mode === "help") {
            playSfx("uiBack");
            set({ mode: "playing" });
          }
          break;
        case "cancel":
          if (mode === "targeting") {
            playSfx("uiBack");
            get().cancelTarget();
          } else if (mode === "altar") {
            playSfx("uiBack");
            get().declineAltar();
          } else if (mode === "traderPrompt") {
            get().declineTraderPrompt();
          } else if (mode === "exitPrompt") {
            get().declineExitPrompt();
          } else if (mode === "riddlePrompt") {
            get().declineRiddlePrompt();
          } else if (mode === "riddle") {
            if (get().riddleOutcome) get().closeRiddle();
          } else if (mode === "shop" && get().traderShop) {
            playSfx("uiBack");
            get().exitTrader();
          } else if (mode === "champion") {
            playSfx("uiBack");
            get().quitToTitle();
          } else if (mode === "victory" && get().bonusOfferAvailable) {
            playSfx("uiBack");
            get().quitToTitle();
          } else if (mode === "paused" || mode === "inventory" || mode === "help") {
            playSfx("uiBack");
            set({ mode: "playing" });
          }
          break;
        case "mute":
          get().toggleSound(); // global — works in any mode
          break;
        case "debugSkip":
          if (DEV && mode === "playing") get().debugSkipLevel();
          break;
      }
    },
  };
});

export function useGameStore<T>(selector: (s: GameStore) => T): T {
  return useStore(gameStore, selector);
}

/**
 * The shop tier to display: the between-level shop uses the level's own
 * `shopTier`; the in-level trader falls back to tier 9 on levels that have no
 * between-level shop (e.g. the final throne) so their trader still stocks wares.
 */
export function activeShopTier(
  game: GameState,
  traderShop: boolean
): number | null {
  const tier = LEVELS[game.currentLevel].shopTier;
  return traderShop ? tier ?? 9 : tier;
}

/**
 * The full, ordered list of wares the Wayfarer is offering right now: the tier's
 * static stock plus a level-appropriate companion pet (Bunny on levels 1–4,
 * Wolf on 5–8) — omitted once you already own a pet (no stacking). Shared by the
 * Shop UI and the number-key buy path so their indices always line up.
 */
export function shopEntries(game: GameState, traderShop: boolean): ShopEntry[] {
  const tier = activeShopTier(game, traderShop);
  const base = tier != null ? SHOP_TIERS[tier] ?? [] : [];
  const pet = petOfferForLevel(game.currentLevel);
  if (pet && !game.player.pet) {
    return [...base, { itemId: pet.itemId, price: pet.price, maxQty: 1 }];
  }
  return base;
}
