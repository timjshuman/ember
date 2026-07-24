import type { Biome } from "@/game/core/types";
import { LEVELS } from "@/content/levels";
import { MONSTERS } from "@/content/monsters";

/** Low-res internal buffer — upscaled for chunky 8-bit pixels. */
export const SPLASH_CANVAS_W = 160;
export const SPLASH_CANVAS_H = 100;

interface BiomeTheme {
  skyTop: string;
  skyBot: string;
  floorNear: string;
  floorFar: string;
  wallLit: string;
  wallDark: string;
  fog: string;
  accent: string;
}

const THEMES: Record<Biome, BiomeTheme> = {
  dungeon: {
    skyTop: "#0a0a12",
    skyBot: "#1a1a22",
    floorNear: "#3b3b46",
    floorFar: "#1a1a22",
    wallLit: "#6b6b7c",
    wallDark: "#4a4a58",
    fog: "#12121a",
    accent: "#ffe14d",
  },
  forest: {
    skyTop: "#050a08",
    skyBot: "#0a1410",
    floorNear: "#2f4326",
    floorFar: "#184a24",
    wallLit: "#3f7a45",
    wallDark: "#184a24",
    fog: "#0a1410",
    accent: "#7fdfff",
  },
  marsh: {
    skyTop: "#0c1210",
    skyBot: "#141a18",
    floorNear: "#3c5a4a",
    floorFar: "#284a58",
    wallLit: "#5f7a3c",
    wallDark: "#3c5a4a",
    fog: "#141a18",
    accent: "#7fdfff",
  },
  mountain: {
    skyTop: "#1a2438",
    skyBot: "#2a3850",
    floorNear: "#6f9bd1",
    floorFar: "#40454f",
    wallLit: "#a9e0ff",
    wallDark: "#6f9bd1",
    fog: "#2a3850",
    accent: "#a9e0ff",
  },
  castle: {
    skyTop: "#0e0a14",
    skyBot: "#1a1420",
    floorNear: "#4a3a58",
    floorFar: "#2e2833",
    wallLit: "#6a5c6e",
    wallDark: "#4a3a58",
    fog: "#120e18",
    accent: "#c04cff",
  },
  crypt: {
    skyTop: "#080808",
    skyBot: "#0e0e0c",
    floorNear: "#3a4048",
    floorFar: "#262620",
    wallLit: "#6a6a5a",
    wallDark: "#3a4048",
    fog: "#0a0a08",
    accent: "#9fe0b0",
  },
  throne: {
    skyTop: "#1a0505",
    skyBot: "#2a0a0a",
    floorNear: "#74494a",
    floorFar: "#3a2b2b",
    wallLit: "#c04cff",
    wallDark: "#74494a",
    fog: "#1a0a0a",
    accent: "#ffd700",
  },
};

interface TourPath {
  x: number;
  y: number;
  a: number;
}

interface TourMap {
  data: Uint8Array;
  w: number;
  h: number;
  path: TourPath[];
}

function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

function buildTourMap(seed: number): TourMap {
  const rng = seeded(seed);
  const w = 17;
  const length = 52;
  const h = length + 6;
  const data = new Uint8Array(w * h).fill(1);
  const path: TourPath[] = [];

  let cx = Math.floor(w / 2);
  for (let y = 2; y < h - 2; y++) {
    const drift = Math.floor(rng() * 3) - 1;
    cx = Math.max(4, Math.min(w - 5, cx + drift));
    const half = y % 11 === 0 ? 3 : 2;
    for (let x = cx - half; x <= cx + half; x++) {
      data[y * w + x] = 0;
    }
    // alcove pockets for visual variety
    if (y % 13 === 5 && cx > 5) {
      for (let ax = cx - half - 3; ax < cx - half; ax++) {
        if (ax > 1) data[y * w + ax] = 0;
      }
    }
    if (y % 17 === 9 && cx < w - 6) {
      for (let ax = cx + half + 1; ax <= cx + half + 3; ax++) {
        if (ax < w - 1) data[y * w + ax] = 0;
      }
    }
    path.push({ x: cx + 0.5, y: y + 0.5, a: 0 });
  }

  for (let i = 1; i < path.length; i++) {
    const prev = path[i - 1];
    const cur = path[i];
    cur.a = Math.atan2(cur.y - prev.y, cur.x - prev.x);
  }
  if (path.length > 1) path[0].a = path[1].a;

  return { data, w, h, path };
}

function easeInOut(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

function lerpAngle(a: number, b: number, t: number): number {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

function samplePath(path: TourPath[], progress: number): TourPath {
  const p = Math.max(0, Math.min(1, progress)) * (path.length - 1);
  const i = Math.floor(p);
  const f = p - i;
  const a = path[i];
  const b = path[Math.min(i + 1, path.length - 1)];
  return {
    x: a.x + (b.x - a.x) * f,
    y: a.y + (b.y - a.y) * f,
    a: lerpAngle(a.a, b.a, f),
  };
}

function fogColor(base: string, fog: string, amount: number): string {
  const t = Math.max(0, Math.min(1, amount));
  const br = parseInt(base.slice(1, 3), 16);
  const bg = parseInt(base.slice(3, 5), 16);
  const bb = parseInt(base.slice(5, 7), 16);
  const fr = parseInt(fog.slice(1, 3), 16);
  const fg = parseInt(fog.slice(3, 5), 16);
  const fb = parseInt(fog.slice(5, 7), 16);
  const r = Math.round(br + (fr - br) * t);
  const g = Math.round(bg + (fg - bg) * t);
  const b = Math.round(bb + (fb - bb) * t);
  return `rgb(${r},${g},${b})`;
}

function castRay(
  map: TourMap,
  px: number,
  py: number,
  dirX: number,
  dirY: number
): { dist: number; side: number; mapX: number; mapY: number } {
  const { data, w, h } = map;
  let mapX = Math.floor(px);
  let mapY = Math.floor(py);

  const deltaDistX = Math.abs(1 / dirX) || 1e30;
  const deltaDistY = Math.abs(1 / dirY) || 1e30;

  let stepX: number;
  let stepY: number;
  let sideDistX: number;
  let sideDistY: number;

  if (dirX < 0) {
    stepX = -1;
    sideDistX = (px - mapX) * deltaDistX;
  } else {
    stepX = 1;
    sideDistX = (mapX + 1 - px) * deltaDistX;
  }
  if (dirY < 0) {
    stepY = -1;
    sideDistY = (py - mapY) * deltaDistY;
  } else {
    stepY = 1;
    sideDistY = (mapY + 1 - py) * deltaDistY;
  }

  let hit = false;
  let side = 0;
  for (let guard = 0; guard < 64; guard++) {
    if (sideDistX < sideDistY) {
      sideDistX += deltaDistX;
      mapX += stepX;
      side = 0;
    } else {
      sideDistY += deltaDistY;
      mapY += stepY;
      side = 1;
    }
    if (mapX < 0 || mapY < 0 || mapX >= w || mapY >= h) {
      return { dist: 24, side, mapX, mapY };
    }
    if (data[mapY * w + mapX] === 1) {
      hit = true;
      break;
    }
  }
  if (!hit) return { dist: 24, side, mapX, mapY };

  let perpDist: number;
  if (side === 0) perpDist = (mapX - px + (1 - stepX) / 2) / dirX;
  else perpDist = (mapY - py + (1 - stepY) / 2) / dirY;
  return { dist: Math.abs(perpDist), side, mapX, mapY };
}

function drawSpriteColumn(
  ctx: CanvasRenderingContext2D,
  biome: Biome,
  theme: BiomeTheme,
  stripe: number,
  drawStartY: number,
  drawEndY: number,
  transformY: number,
  t: number
) {
  const h = drawEndY - drawStartY;
  const fog = transformY / 14;
  if (biome === "forest") {
    // tree trunk + canopy blob
    const mid = drawStartY + Math.floor(h * 0.55);
    ctx.fillStyle = fogColor("#184a24", theme.fog, fog);
    ctx.fillRect(stripe, mid, 1, drawEndY - mid);
    ctx.fillStyle = fogColor("#6fcf4f", theme.fog, fog * 0.8);
    ctx.fillRect(stripe, drawStartY, 1, mid - drawStartY);
  } else if (biome === "marsh") {
    ctx.fillStyle = fogColor("#5f7a3c", theme.fog, fog);
    ctx.fillRect(stripe, drawStartY + Math.floor(h * 0.3), 1, drawEndY - drawStartY);
    if (Math.sin(t * 3 + stripe) > 0.2) {
      ctx.fillStyle = fogColor("#7fdfff", theme.fog, fog * 0.6);
      ctx.fillRect(stripe, drawStartY + Math.floor(h * 0.2), 1, 2);
    }
  } else if (biome === "mountain") {
    ctx.fillStyle = fogColor("#eef8ff", theme.fog, fog * 0.7);
    ctx.fillRect(stripe, drawStartY, 1, Math.floor(h * 0.25));
    ctx.fillStyle = fogColor("#6f9bd1", theme.fog, fog);
    ctx.fillRect(stripe, drawStartY + Math.floor(h * 0.25), 1, drawEndY - drawStartY);
  } else if (biome === "throne") {
    const flick = Math.sin(t * 7 + stripe) > 0 ? "#ffd24d" : "#ff5a3c";
    ctx.fillStyle = fogColor(flick, theme.fog, fog * 0.5);
    ctx.fillRect(stripe, drawStartY + Math.floor(h * 0.15), 1, Math.floor(h * 0.2));
    ctx.fillStyle = fogColor("#74494a", theme.fog, fog);
    ctx.fillRect(stripe, drawStartY + Math.floor(h * 0.35), 1, drawEndY - drawStartY);
  } else if (biome === "crypt") {
    ctx.fillStyle = fogColor("#dfe6d0", theme.fog, fog * 0.6);
    ctx.fillRect(stripe, drawStartY + Math.floor(h * 0.2), 1, Math.floor(h * 0.15));
    ctx.fillStyle = fogColor("#ffe14d", theme.fog, fog * 0.4);
    if (Math.sin(t * 5 + stripe * 0.5) > 0) {
      ctx.fillRect(stripe, drawStartY + Math.floor(h * 0.12), 1, Math.floor(h * 0.1));
    }
    ctx.fillStyle = fogColor("#6a6a5a", theme.fog, fog);
    ctx.fillRect(stripe, drawStartY + Math.floor(h * 0.35), 1, drawEndY - drawStartY);
  } else {
    // dungeon / castle — wall torch
    ctx.fillStyle = fogColor("#8a7a5a", theme.fog, fog);
    ctx.fillRect(stripe, drawStartY + Math.floor(h * 0.45), 1, Math.floor(h * 0.08));
    const flame = Math.sin(t * 6 + stripe) > 0 ? "#ffd24d" : "#ff9d3c";
    ctx.fillStyle = fogColor(flame, theme.fog, fog * 0.35);
    ctx.fillRect(stripe, drawStartY + Math.floor(h * 0.35), 1, Math.floor(h * 0.12));
  }
}

function drawDecor(
  ctx: CanvasRenderingContext2D,
  biome: Biome,
  theme: BiomeTheme,
  map: TourMap,
  px: number,
  py: number,
  pa: number,
  t: number,
  screenW: number,
  screenH: number,
  horizon: number,
  heightScale: number,
  planeScale: number
) {
  const sprites: { x: number; y: number }[] = [];
  const sx = Math.floor(px);
  const sy = Math.floor(py);
  for (let dy = -5; dy <= 5; dy++) {
    for (let dx = -5; dx <= 5; dx++) {
      const mx = sx + dx;
      const my = sy + dy;
      if (mx < 0 || my < 0 || mx >= map.w || my >= map.h) continue;
      if (map.data[my * map.w + mx] !== 1) continue;
      if ((mx * 3 + my * 7 + levelDecorSeed(biome)) % 5 !== 0) continue;
      sprites.push({ x: mx + 0.5, y: my + 0.5 });
    }
  }

  const dirX = Math.cos(pa);
  const dirY = Math.sin(pa);
  const planeX = -dirY * planeScale;
  const planeY = dirX * planeScale;

  const sorted = sprites
    .map((s) => {
      const dx = s.x - px;
      const dy = s.y - py;
      return { ...s, dist: dx * dx + dy * dy, dx, dy };
    })
    .sort((a, b) => b.dist - a.dist);

  for (const sp of sorted) {
    const invDet = 1 / (planeX * dirY - dirX * planeY);
    const transformX = invDet * (dirY * sp.dx - dirX * sp.dy);
    const transformY = invDet * (-planeY * sp.dx + planeX * sp.dy);
    if (transformY <= 0.2) continue;

    const spriteScreenX = Math.floor((screenW / 2) * (1 + transformX / transformY));
    const spriteH = Math.abs(Math.floor((screenH / transformY) * 0.55 * heightScale));
    const spriteW = Math.max(2, Math.floor(spriteH * 0.45));
    const drawEndY = Math.min(screenH, Math.floor(horizon + spriteH * 0.55));
    const drawStartY = Math.max(0, drawEndY - spriteH);
    const drawStartX = Math.max(0, spriteScreenX - Math.floor(spriteW / 2));
    const drawEndX = Math.min(screenW, spriteScreenX + Math.floor(spriteW / 2));

    for (let stripe = drawStartX; stripe < drawEndX; stripe++) {
      if (stripe < 0 || stripe >= screenW) continue;
      drawSpriteColumn(ctx, biome, theme, stripe, drawStartY, drawEndY, transformY, t);
    }
  }
}

function levelDecorSeed(biome: Biome): number {
  return biome.charCodeAt(0) * 17;
}

// ── 8-bit monster billboards ────────────────────────────────────────────────
// Chunky pixel sprites (char grid → per-monster palette) projected as billboards
// down the corridor and animated with a 2-frame loop so the level's actual
// inhabitants prowl the flythrough. Legend: o=body d=shadow l=highlight
// e=eye-glow a=accent, '.'/' ' = transparent. Rows may be short (padded clear).
const SPR_W = 10;
const SPR_H = 12;

type SpriteFrames = [string[], string[]];

const HUMANOID: SpriteFrames = [
  [
    "...dddd",
    "..doooad",
    "..oeooeo",
    "..oooooo",
    ".dooooood",
    "o.oooooo.o",
    "o.oooooo.o",
    "..oooooo",
    "..doooad",
    "...dood",
    "..dd..dd",
    "..dd..dd",
  ],
  [
    "...dddd",
    "..doooad",
    "..oeooeo",
    "..oooooo",
    ".dooooood",
    "..oooooo",
    "..oooooo",
    "..oooooo",
    "..doooad",
    "...dood",
    ".dd...dd",
    "..dd..dd",
  ],
];

const QUADRUPED: SpriteFrames = [
  [
    "",
    "",
    "",
    "",
    "",
    "eooooo...a",
    ".oooooooo",
    ".doooooood",
    ".o.oo.oo.o",
    ".o.oo.oo.o",
    "",
    "",
  ],
  [
    "",
    "",
    "",
    "",
    "",
    "eooooo...a",
    ".oooooooo",
    ".doooooood",
    "o.oo.oo.o",
    "o.oo.oo.o",
    "",
    "",
  ],
];

const FLYER: SpriteFrames = [
  [
    "",
    "",
    "a........a",
    ".a......a",
    ".oo....oo",
    "..oo..oo",
    "...oooo",
    "...oeeo",
    "...oooo",
    "....oo",
    "",
    "",
  ],
  [
    "",
    "",
    "",
    "",
    "..o....o",
    "..oo..oo",
    "...oooo",
    "...oeeo",
    "...oooo",
    "....oo",
    "",
    "",
  ],
];

const ARACHNID: SpriteFrames = [
  [
    "",
    "",
    "d........d",
    ".d..dd..d",
    "..d.oo.d",
    "..oooooo",
    "..oeooeo",
    "..oooooo",
    "..d.oo.d",
    ".d..dd..d",
    "d........d",
    "",
  ],
  [
    "",
    "",
    ".d......d",
    "d.d.dd.d.d",
    "...oooo",
    "..oooooo",
    "..oeooeo",
    "..oooooo",
    "...oooo",
    "d.d.dd.d.d",
    ".d......d",
    "",
  ],
];

const GHOST: SpriteFrames = [
  [
    "",
    "...dddd",
    "..doooad",
    "..oeooeo",
    "..oooooo",
    "..oooooo",
    ".oooooooo",
    ".oooooooo",
    ".o.oo.oo.o",
    "..o.oo.o",
    ".o..o..o",
    "",
  ],
  [
    "",
    "...dddd",
    "..doooad",
    "..oeooeo",
    "..oooooo",
    "..oooooo",
    ".oooooooo",
    ".oooooooo",
    "o.oo.oo.o",
    ".o.oo.o.o",
    "o..o..o",
    "",
  ],
];

type Category = "quad" | "fly" | "spider" | "ghost" | "humanoid";

function monsterCategory(id: string): Category {
  if (id === "rat") return "quad";
  if (id === "bat") return "fly";
  if (id === "spider") return "spider";
  if (id === "wraith" || id === "herald") return "ghost";
  return "humanoid";
}

function categoryFrames(cat: Category): SpriteFrames {
  switch (cat) {
    case "quad":
      return QUADRUPED;
    case "fly":
      return FLYER;
    case "spider":
      return ARACHNID;
    case "ghost":
      return GHOST;
    default:
      return HUMANOID;
  }
}

/** Multiply an #rrggbb color toward black/white and return hex. */
function shadeHex(hex: string, f: number): string {
  const to2 = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, "0");
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `#${to2(r * f)}${to2(g * f)}${to2(b * f)}`;
}

interface MonsterPalette {
  o: string;
  d: string;
  l: string;
  e: string;
  a: string;
}

function monsterPalette(baseColor: string): MonsterPalette {
  return {
    o: baseColor,
    d: shadeHex(baseColor, 0.55),
    l: shadeHex(baseColor, 1.5),
    e: "#ff5a4a", // glowing eyes
    a: shadeHex(baseColor, 0.35),
  };
}

function paletteChar(c: string, pal: MonsterPalette): string | null {
  switch (c) {
    case "o":
      return pal.o;
    case "d":
      return pal.d;
    case "l":
      return pal.l;
    case "e":
      return pal.e;
    case "a":
      return pal.a;
    default:
      return null;
  }
}

interface TourMonster {
  frames: SpriteFrames;
  pal: MonsterPalette;
  ghost: boolean;
  fly: boolean;
  fps: number;
  frac: number; // where along the corridor path it stands
  offset: number; // lateral (X) offset from the corridor centerline
}

/** Deterministically pick the level's inhabitants from its spawn table. */
function buildTourMonsters(levelIndex: number): TourMonster[] {
  const cfg = LEVELS[levelIndex];
  if (!cfg || !cfg.spawnTable.length) return [];
  const rng = seeded(levelIndex * 2749 + 17);
  const total = cfg.spawnTable.reduce((s, e) => s + e.weight, 0);
  const pick = (): string => {
    let r = rng() * total;
    for (const e of cfg.spawnTable) {
      r -= e.weight;
      if (r <= 0) return e.monsterId;
    }
    return cfg.spawnTable[0].monsterId;
  };

  const slots = [
    { frac: 0.24, offset: -1.3 },
    { frac: 0.36, offset: 1.3 },
    { frac: 0.48, offset: -1.4 },
    { frac: 0.6, offset: 1.4 },
  ];
  return slots.map((slot) => {
    const id = pick();
    const def = MONSTERS[id];
    const cat = monsterCategory(id);
    return {
      frames: categoryFrames(cat),
      pal: monsterPalette(def?.color ?? "#c8c8c8"),
      ghost: cat === "ghost",
      fly: cat === "fly" || cat === "ghost",
      fps: cat === "fly" ? 9 : cat === "spider" ? 6 : 4,
      frac: slot.frac,
      offset: slot.offset,
    };
  });
}

let cachedMonsters: TourMonster[] = [];
let cachedMonsterKey = -1;

function drawMonsters(
  ctx: CanvasRenderingContext2D,
  monsters: TourMonster[],
  map: TourMap,
  px: number,
  py: number,
  pa: number,
  t: number,
  screenW: number,
  screenH: number,
  horizon: number,
  heightScale: number,
  planeScale: number,
  fog: string
) {
  const dirX = Math.cos(pa);
  const dirY = Math.sin(pa);
  const planeX = -dirY * planeScale;
  const planeY = dirX * planeScale;
  const invDet = 1 / (planeX * dirY - dirX * planeY);

  // Project each monster and sort far → near so nearer ones paint on top.
  const projected = monsters
    .map((m) => {
      const base = samplePath(map.path, m.frac);
      const mx = base.x + m.offset;
      const my = base.y;
      const dx = mx - px;
      const dy = my - py;
      const tX = invDet * (dirY * dx - dirX * dy);
      const tY = invDet * (-planeY * dx + planeX * dy);
      return { m, mx, my, dx, dy, tX, tY };
    })
    .filter((p) => p.tY > 0.35 && p.tY < 14)
    .sort((a, b) => b.tY - a.tY);

  for (const p of projected) {
    // Occlusion: skip if a wall stands between camera and monster.
    const dist = Math.hypot(p.dx, p.dy);
    const wall = castRay(map, px, py, p.dx / dist, p.dy / dist);
    if (wall.dist + 0.3 < dist) continue;

    const spriteH = Math.abs((screenH / p.tY) * 0.6 * heightScale);
    if (spriteH < 4) continue;
    const cellPx = spriteH / SPR_H;
    const spriteW = cellPx * SPR_W;
    const screenX = (screenW / 2) * (1 + p.tX / p.tY);
    const feetY = Math.min(screenH + spriteH, horizon + spriteH * 0.55);
    const bob = p.m.fly ? Math.sin(t * 4 + p.m.frac * 10) * cellPx * 0.9 : 0;
    const topY = feetY - spriteH + bob;
    const leftX = screenX - spriteW / 2;

    const fogAmt = Math.min(0.85, p.tY / 15);
    const frameIdx = Math.floor(t * p.m.fps) % 2;
    const rows = p.m.frames[frameIdx];

    ctx.globalAlpha = p.m.ghost ? 0.72 : 1;
    for (let ry = 0; ry < rows.length && ry < SPR_H; ry++) {
      const row = rows[ry];
      const py0 = Math.floor(topY + ry * cellPx);
      const py1 = Math.floor(topY + (ry + 1) * cellPx);
      const ph = Math.max(1, py1 - py0);
      if (py1 <= 0 || py0 >= screenH) continue;
      for (let rx = 0; rx < row.length && rx < SPR_W; rx++) {
        const col = paletteChar(row[rx], p.m.pal);
        if (!col) continue;
        const px0 = Math.floor(leftX + rx * cellPx);
        const px1 = Math.floor(leftX + (rx + 1) * cellPx);
        const pw = Math.max(1, px1 - px0);
        if (px1 <= 0 || px0 >= screenW) continue;
        ctx.fillStyle = fogColor(col, fog, fogAmt);
        ctx.fillRect(px0, py0, pw, ph);
      }
    }
    ctx.globalAlpha = 1;
  }
}

let cachedMap: TourMap | null = null;
let cachedKey = "";

/** Render a pseudo-3D raycast flythrough of the level's dungeon. */
export function drawDungeonTour(
  ctx: CanvasRenderingContext2D,
  biome: Biome,
  levelIndex: number,
  screenW: number,
  screenH: number,
  t: number,
  duration: number
) {
  const theme = THEMES[biome] ?? THEMES.dungeon;
  const key = `${biome}-${levelIndex}`;
  if (key !== cachedKey || !cachedMap) {
    cachedKey = key;
    cachedMap = buildTourMap(levelIndex * 9973 + biome.charCodeAt(0) * 131);
  }
  const map = cachedMap;

  // Two-phase shot: long overhead zoom-in, then a short locked dolly.
  // No bob / look-around — those read as shake on a low-res raycast.
  const raw = Math.min(1, t / Math.max(0.01, duration * 0.95));
  const descend = easeInOut(Math.min(1, raw / 0.62)); // owns first ~62%
  const travel = easeInOut(Math.max(0, (raw - 0.55) / 0.45));

  const cam = samplePath(map.path, travel * 0.5);
  const px = cam.x;
  const py = cam.y;
  // Corridor runs +Y; lock yaw so lateral path drift never spins the view.
  const pa = Math.PI / 2;

  // Start nearly top-down (tiny walls, horizon near top) → eye level.
  const altitude = 1 + (1 - descend) * 9; // 10 → 1
  const lookDown = (1 - descend) * 0.82;
  const planeScale = 0.82 - descend * 0.2;
  const horizon = Math.floor(screenH * Math.max(0.05, 0.5 - lookDown * 0.55));
  const heightScale = 1 / altitude;

  const dirX = Math.cos(pa);
  const dirY = Math.sin(pa);
  const planeX = -dirY * planeScale;
  const planeY = dirX * planeScale;

  // Ceiling band above the pitched horizon
  const skySplit = Math.max(0.05, Math.min(0.7, horizon / screenH));
  const grad = ctx.createLinearGradient(0, 0, 0, screenH);
  grad.addColorStop(0, theme.skyTop);
  grad.addColorStop(Math.max(0.01, skySplit), theme.skyBot);
  grad.addColorStop(Math.min(0.99, skySplit + 0.02), theme.floorFar);
  grad.addColorStop(1, theme.floorNear);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, screenW, screenH);

  if (biome === "forest" || biome === "mountain") {
    const rng = seeded(levelIndex * 31 + 7);
    for (let i = 0; i < 24; i++) {
      if (rng() > 0.55) continue;
      const sx = Math.floor(rng() * screenW);
      const sy = Math.floor(rng() * Math.max(4, horizon * 0.85));
      if (Math.sin(t * 1.4 + i) > 0.25) {
        ctx.fillStyle = biome === "mountain" ? "#eef8ff" : "#c8f39a";
        ctx.fillRect(sx, sy, 1, 1);
      }
    }
  }

  // Textured floor cast — sells the overhead view (corridor layout visible below).
  const halfH = screenH * 0.5;
  for (let row = horizon + 1; row < screenH; row++) {
    const p = (row - horizon) / halfH;
    if (p <= 0.001) continue;
    const rowDist = altitude / p;
    const fogAmt = Math.min(1, rowDist / 18);
    const stepX = (2 * planeX * rowDist) / screenW;
    const stepY = (2 * planeY * rowDist) / screenW;
    let floorX = px + (dirX - planeX) * rowDist;
    let floorY = py + (dirY - planeY) * rowDist;

    for (let col = 0; col < screenW; col++) {
      const cellX = Math.floor(floorX);
      const cellY = Math.floor(floorY);
      const inBounds =
        cellX >= 0 && cellY >= 0 && cellX < map.w && cellY < map.h;
      const isWall = inBounds && map.data[cellY * map.w + cellX] === 1;
      let color: string;
      if (!inBounds) {
        color = theme.fog;
      } else if (isWall) {
        // tops of nearby walls while looking down
        color = theme.wallDark;
      } else {
        color = theme.floorNear;
        if (biome === "marsh" && (cellX + cellY * 3) % 7 === 0) {
          color = "#284a58";
        }
      }
      ctx.fillStyle = fogColor(color, theme.fog, fogAmt);
      ctx.fillRect(col, row, 1, 1);
      floorX += stepX;
      floorY += stepY;
    }
  }

  // Raycast walls (short stubs while high, full height once landed)
  for (let col = 0; col < screenW; col++) {
    const cameraX = (2 * col) / screenW - 1;
    const rayX = dirX + planeX * cameraX;
    const rayY = dirY + planeY * cameraX;
    const hit = castRay(map, px, py, rayX, rayY);

    const lineH = Math.floor((screenH / Math.max(0.2, hit.dist)) * heightScale);
    // Anchor wall bottoms to the pitched horizon so they sit on the floor plane.
    const drawEnd = Math.min(screenH, Math.floor(horizon + lineH * 0.55));
    const drawStart = Math.max(0, drawEnd - lineH);

    // Solid walls; only the facing (side) shades them for depth — no checker.
    let wallColor = theme.wallLit;
    if (hit.side === 1) wallColor = theme.wallDark;
    wallColor = fogColor(wallColor, theme.fog, hit.dist / 16);

    ctx.fillStyle = wallColor;
    ctx.fillRect(col, drawStart, 1, drawEnd - drawStart);
    for (let by = drawStart; by < drawEnd; by += 4) {
      ctx.fillStyle = fogColor(theme.wallDark, theme.fog, hit.dist / 16 + 0.08);
      ctx.fillRect(col, by, 1, 1);
    }
  }

  // Decor + monsters only once we've mostly landed — overhead stubs look noisy.
  if (descend > 0.55) {
    drawDecor(
      ctx,
      biome,
      theme,
      map,
      px,
      py,
      pa,
      t,
      screenW,
      screenH,
      horizon,
      heightScale,
      planeScale
    );

    if (cachedMonsterKey !== levelIndex) {
      cachedMonsterKey = levelIndex;
      cachedMonsters = buildTourMonsters(levelIndex);
    }
    drawMonsters(
      ctx,
      cachedMonsters,
      map,
      px,
      py,
      pa,
      t,
      screenW,
      screenH,
      horizon,
      heightScale,
      planeScale,
      theme.fog
    );
  }

  ctx.fillStyle = "rgba(0,0,0,0.06)";
  for (let row = 0; row < screenH; row += 2) {
    ctx.fillRect(0, row, screenW, 1);
  }
}
