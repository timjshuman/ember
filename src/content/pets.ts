import type { PetKind } from "@/game/core/types";

// Companion pets sold in the Wayfarer's Cache. One at a time (no stacking).
// A pet auto-attacks a nearby enemy and soaks incoming enemy attacks until its
// HP runs out, at which point it's destroyed.

export interface PetDef {
  kind: PetKind;
  name: string;
  glyph: string;
  color: string;
  /** the shop item id that grants this pet */
  itemId: string;
  maxHp: number;
  /** damage dealt to the nearest enemy when the pet attacks */
  damage: number;
  price: number;
  /** how far (Chebyshev tiles from the player) the pet can reach an enemy */
  range: number;
  /** wolf strikes every player turn; bunny only when the player attacks */
  attacksEveryTurn: boolean;
}

export const PETS: Record<PetKind, PetDef> = {
  bunny: {
    kind: "bunny",
    name: "Bunny",
    glyph: "b",
    color: "#e8d8c0",
    itemId: "pet_bunny",
    maxHp: 4,
    damage: 2,
    price: 20,
    range: 3,
    attacksEveryTurn: false,
  },
  wolf: {
    kind: "wolf",
    name: "Wolf",
    glyph: "d",
    color: "#9aa0a6",
    itemId: "pet_wolf",
    maxHp: 8,
    damage: 4,
    price: 30,
    range: 3,
    attacksEveryTurn: true,
  },
  dragon: {
    kind: "dragon",
    name: "Dragon",
    glyph: "D",
    color: "#e0533a",
    itemId: "pet_dragon",
    maxHp: 10,
    damage: 8,
    price: 60,
    range: 4,
    attacksEveryTurn: true,
  },
};

/** Look up a pet definition by its shop item id, or null if none matches. */
export function petByItemId(itemId: string): PetDef | null {
  for (const k in PETS) {
    const p = PETS[k as PetKind];
    if (p.itemId === itemId) return p;
  }
  return null;
}

/**
 * Which pet the Wayfarer offers on a given level index (0-based):
 * a Bunny on levels 1–4 (index 0–3), a Wolf on levels 5–8 (index 4–7),
 * a Dragon on levels 9–10 (index 8–9). Availability only — an already-owned
 * pet still travels on.
 */
export function petOfferForLevel(levelIndex: number): PetDef | null {
  if (levelIndex <= 3) return PETS.bunny;
  if (levelIndex <= 7) return PETS.wolf;
  if (levelIndex <= 9) return PETS.dragon;
  return null;
}
