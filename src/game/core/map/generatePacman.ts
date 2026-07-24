import type {
  GameMap,
  ItemInstance,
  LevelConfig,
  MonsterInstance,
  Pos,
  TileType,
} from "@/game/core/types";
import { idx } from "@/game/core/grid";
import { MONSTERS } from "@/content/monsters";
import type { LevelData } from "./generate";

// Pac-man-style bonus maze (# wall, . dot floor, - bare floor for spawns/chest).
const MAZE: string[] = [
  "#############################",
  "#.............#.............#",
  "#.###.###.###.#.###.###.###.#",
  "#.....#.....#...#.....#.....#",
  "#.###.#####.#.#.#.#####.###.#",
  "#...........#...#...........#",
  "#.####.#####.#.#.#####.####.#",
  "#............#.....#........#",
  "#..####.#.##..#.###.#.####..#",
  "#......#...-----.....#......#",
  "#..####.#.##..#.###.#.####..#",
  "#............#.....#........#",
  "#.####.#####.#.#.#####.####.#",
  "#...........#...#...........#",
  "#.###.#####.#.#.#.#####.###.#",
  "#.....#.....#...#.....#.....#",
  "#.###.###.###.#.###.###.###.#",
  "#...........................#",
  "#############################",
];

const GHOST_OFFSETS: [number, number][] = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

export interface PacmanLevelData extends LevelData {
  dotTotal: number;
}

/**
 * Build the hidden spirit-maze bonus level: collect dots, dodge ghosts, claim
 * the center chest. Deterministic layout (no map-gen RNG for geometry).
 */
export function generatePacmanLevel(
  config: LevelConfig,
  levelIndex: number
): PacmanLevelData {
  const h = MAZE.length;
  const w = MAZE[0].length;
  const tiles: TileType[] = new Array(w * h).fill("wall");
  let playerStart: Pos = { x: Math.floor(w / 2), y: h - 2 };
  let chestPos: Pos = { x: Math.floor(w / 2), y: Math.floor(h / 2) };
  const ghostSpawns: Pos[] = [];

  for (let y = 0; y < h; y++) {
    const row = MAZE[y];
    if (row.length !== w) throw new Error(`Pac-man maze row ${y} width mismatch`);
    for (let x = 0; x < w; x++) {
      const ch = row[x];
      const i = idx(x, y, w);
      switch (ch) {
        case "#":
          tiles[i] = "wall";
          break;
        case ".":
          tiles[i] = "floor";
          break;
        case "-": {
          tiles[i] = "floor";
          const dashStart = row.indexOf("-");
          const dashEnd = row.lastIndexOf("-");
          if (x >= dashStart && x <= dashEnd) {
            const mid = Math.floor((dashStart + dashEnd) / 2);
            if (x === mid) chestPos = { x, y };
            else ghostSpawns.push({ x, y });
          }
          break;
        }
        default:
          tiles[i] = "wall";
      }
    }
  }

  tiles[idx(playerStart.x, playerStart.y, w)] = "floor";
  tiles[idx(chestPos.x, chestPos.y, w)] = "chest";

  const monsters: MonsterInstance[] = [];
  const spawnList =
    ghostSpawns.length >= 4
      ? ghostSpawns.slice(0, 4)
      : GHOST_OFFSETS.map(([dx, dy]) => ({
          x: chestPos.x + dx,
          y: chestPos.y + dy,
        })).filter((p) => tiles[idx(p.x, p.y, w)] === "floor");

  for (let g = 0; g < Math.min(4, spawnList.length); g++) {
    const p = spawnList[g];
    monsters.push({
      id: `ghost-${levelIndex}-${g}`,
      defId: "ghost",
      x: p.x,
      y: p.y,
      hp: MONSTERS.ghost.maxHp,
      state: "idle",
      lostTurns: 0,
    });
  }

  const items: ItemInstance[] = [];
  let dotCounter = 0;
  const skip = new Set<number>([
    idx(playerStart.x, playerStart.y, w),
    idx(chestPos.x, chestPos.y, w),
    ...monsters.map((m) => idx(m.x, m.y, w)),
  ]);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = idx(x, y, w);
      if (tiles[i] !== "floor" || skip.has(i)) continue;
      items.push({
        id: `dot-${levelIndex}-${dotCounter++}`,
        defId: "q_dot",
        x,
        y,
        questTag: "dot",
      });
    }
  }

  const map: GameMap = { width: w, height: h, tiles };

  return {
    map,
    monsters,
    items,
    altars: [],
    trader: null,
    riddler: null,
    playerStart,
    dotTotal: dotCounter,
  };
}
