"use client";

import { gameStore, useGameStore, shopEntries } from "@/store/gameStore";
import { ITEMS, sellPrice, type ShopEntry } from "@/content/items";
import { PETS } from "@/content/pets";
import { LEVELS } from "@/content/levels";
import { CONFIG } from "@/content/config";
import { playerPower, powerBaseline, powerStanding } from "@/game/core/power";
import { MenuButton } from "@/components/ui/MenuButton";
import type { ItemCategory, ItemDef, PlayerState } from "@/game/core/types";

const POWER_COLOR: Record<string, string> = {
  ready: "#3fbf3f",
  close: "#ffd24d",
  under: "#ff5555",
};
const POWER_NOTE: Record<string, string> = {
  ready: "you're on track",
  close: "worth gearing up",
  under: "gear up before you go",
};

// The order the Cache lists item types — both columns walk this same order so
// weapons line up with weapons, armor with armor, and so on across the two.
const CATEGORY_ORDER: ItemCategory[] = [
  "weapon",
  "armor",
  "torch",
  "potion",
  "ammo",
  "pet",
  "quest",
];
const CATEGORY_LABEL: Record<string, string> = {
  weapon: "Weapons",
  armor: "Armor",
  torch: "Light",
  potion: "Potions",
  ammo: "Ammunition",
  pet: "Companion",
  quest: "Quest",
};

/** The comparable "power" of an item for upgrade hints, or null if the category
 * has no meaningful upgrade axis (potions, ammo, quest). */
function itemStat(d: ItemDef): number | null {
  switch (d.category) {
    case "weapon":
      return d.power ?? 0;
    case "armor":
      return d.reduction ?? 0;
    case "torch":
      return d.lightBonus ?? 0;
    default:
      return null;
  }
}

/** The best `itemStat` the player already holds in a category (equipped OR in
 * the bag) — a for-sale item beating this is flagged as an upgrade. */
function ownedStat(p: PlayerState, category: ItemCategory): number {
  let best = 0;
  if (category === "weapon") best = p.weaponPower;
  else if (category === "armor") best = p.armorReduction;
  else if (category === "torch")
    best = p.hasTorch && p.torchId ? ITEMS[p.torchId].lightBonus ?? 0 : 0;
  for (const b of p.bag) {
    const d = ITEMS[b.defId];
    if (d.category !== category) continue;
    best = Math.max(best, itemStat(d) ?? 0);
  }
  return best;
}

function statLabel(itemId: string): string {
  const d = ITEMS[itemId];
  switch (d.category) {
    case "weapon": {
      const bits = [`power ${d.power}`];
      if (d.ranged) bits.push(`ranged ${d.ranged.range}`);
      if (d.onHit) bits.push(`${d.onHit.effect}s`);
      if (d.knockback) bits.push("knockback");
      if (d.blurb) bits.push(d.blurb);
      return bits.join(" · ");
    }
    case "ammo":
      return `${d.value ?? 0} arrows`;
    case "pet": {
      const pet = d.petKind ? PETS[d.petKind] : null;
      return pet
        ? `${pet.maxHp} HP · ${pet.damage} dmg${pet.attacksEveryTurn ? " each turn" : " on attack"}`
        : "";
    }
    case "armor":
      return `armor ${d.reduction}`;
    case "torch":
      return `+${d.lightBonus} light · ${d.fuel} fuel`;
    case "potion":
      switch (d.effect) {
        case "heal":
        case "greaterHeal":
          return `heals ${d.magnitude}`;
        case "bomb":
          return `${d.magnitude} dmg · aimed`;
        case "blast":
          return `${d.magnitude} dmg burst`;
        case "ward":
          return `halves damage · ${d.duration}t`;
        case "might":
          return `+${CONFIG.mightBonus} power · ${d.duration}t`;
        case "cleanse":
          return "cures poison/bleed/burn";
        case "detect":
          return "reveals traps";
        case "levitate":
          return `walk over water & traps · ${d.duration}t`;
        case "emberstep":
          return `fire immunity · ${d.duration}t`;
        case "frostwalk":
          return `freeze water to ice · ${d.duration}t`;
        case "shadow":
          return `unseen beyond ${CONFIG.shadowSightRadius} tiles · ${d.duration}t`;
        case "blink":
          return `teleport ${CONFIG.blinkRange} tiles`;
        default:
          return "";
      }
    default:
      return "";
  }
}

export default function Shop() {
  const game = useGameStore((s) => s.game);
  const purchases = useGameStore((s) => s.shopPurchases);
  const traderShop = useGameStore((s) => s.traderShop);
  if (!game) return null;

  const entries: ShopEntry[] = shopEntries(game, traderShop);
  const coins = game.player.coins;
  const nextIndex = game.currentLevel + 1;
  const nextLevel = LEVELS[nextIndex];
  const nextTitle = nextLevel?.title ?? "the road ahead";
  // 1-based stage number for the level you're about to enter
  const nextNumber = nextIndex + 1;

  const p = game.player;

  // Where the shop is pointing: the in-level trader gauges THIS level; the
  // between-level shop gauges the level you're about to step into.
  const gaugeLevel = traderShop ? game.currentLevel : game.currentLevel + 1;
  const power = playerPower(p);
  const baseline = powerBaseline(gaugeLevel);
  const standing = powerStanding(power, baseline);

  // LEFT column — what you're carrying, unified into one list tagged by
  // category so it can be grouped/lined up like the For Sale side. "worn" =
  // equipped (never sellable); the rest come from the bag (sellable spares get
  // a sell button).
  type InvRow = {
    id: string;
    category: ItemCategory;
    glyph: string;
    color: string;
    name: string;
    sub: string;
    count?: number;
    worn?: boolean;
    sellDefId?: string;
  };
  const invRows: InvRow[] = [
    {
      id: "worn-weapon",
      category: "weapon",
      glyph: ITEMS[p.weaponId].glyph,
      color: ITEMS[p.weaponId].color,
      name: ITEMS[p.weaponId].name,
      sub: `power ${p.weaponPower}${p.weaponBonus > 0 ? ` +${p.weaponBonus}` : ""}`,
      worn: true,
    },
    {
      id: "worn-armor",
      category: "armor",
      glyph: ITEMS[p.armorId].glyph,
      color: ITEMS[p.armorId].color,
      name: ITEMS[p.armorId].name,
      sub: `armor ${p.armorReduction}`,
      worn: true,
    },
  ];
  if (p.hasTorch) {
    const t = p.torchId ? ITEMS[p.torchId] : null;
    invRows.push({
      id: "worn-torch",
      category: "torch",
      glyph: t?.glyph ?? "(",
      color: t?.color ?? "#e0a94a",
      name: t?.name ?? "Torch",
      sub: `${p.torchFuel} fuel`,
      worn: true,
    });
  }
  if (p.pet) {
    const petDef = PETS[p.pet.kind];
    invRows.push({
      id: "pet",
      category: "pet",
      glyph: petDef.glyph,
      color: petDef.color,
      name: petDef.name,
      sub: `${p.pet.hp}/${p.pet.maxHp} HP · ${petDef.damage} dmg`,
    });
  }
  const carried = Object.entries(
    p.bag.reduce<Record<string, number>>((acc, b) => {
      acc[b.defId] = (acc[b.defId] ?? 0) + b.count;
      return acc;
    }, {})
  );
  for (const [defId, count] of carried) {
    const d = ITEMS[defId];
    invRows.push({
      id: defId,
      category: d.category,
      glyph: d.glyph,
      color: d.color,
      name: d.name,
      sub: statLabel(defId),
      count,
      sellDefId: sellPrice(d) > 0 ? defId : undefined,
    });
  }

  // Merge both sides into one per-type band (walking CATEGORY_ORDER) so a type
  // header spans both columns and inventory lines up with what's for sale.
  const saleRows = entries.map((entry, i) => ({ entry, i }));
  const bands = CATEGORY_ORDER.map((cat) => ({
    cat,
    inv: invRows.filter((r) => r.category === cat),
    sale: saleRows.filter(({ entry }) => ITEMS[entry.itemId].category === cat),
  })).filter((b) => b.inv.length > 0 || b.sale.length > 0);

  return (
    <div className="crt-vignette absolute inset-0 z-20 overflow-auto bg-ink">
      <div className="mx-auto flex min-h-full max-w-4xl flex-col items-center justify-center gap-4 px-6 py-8">
        <h2 className="text-balance text-center text-lg uppercase tracking-[0.3em] text-gold">
          The Wayfarer&apos;s Cache
        </h2>
        <p className="max-w-md text-balance text-center text-sm text-dim">
          {traderShop
            ? "A hooded trader has set out a blanket of wares here in the dark. Buy what you can carry, then step back into the fray."
            : `A hooded merchant spreads their wares before the road to ${nextTitle}. Spend well — the way only grows darker.`}
        </p>
        {!traderShop && nextLevel && (
          <p className="text-center text-xs uppercase tracking-[0.25em] text-gold/80">
            Next level {nextNumber} — {nextTitle}
          </p>
        )}
        <div className="text-sm text-gold">$ {coins} gold</div>
        <div className="text-xs text-dim">
          ⚔ Power <span style={{ color: POWER_COLOR[standing] }}>{power}</span>
          {" / "}
          {baseline} recommended{" — "}
          <span style={{ color: POWER_COLOR[standing] }}>{POWER_NOTE[standing]}</span>
        </div>

        <div className="flex w-full flex-col gap-4">
          {/* column headers, aligned over each side */}
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <h3 className="text-center text-[11px] uppercase tracking-[0.3em] text-dim">
              Your Inventory
            </h3>
            <h3 className="hidden text-center text-[11px] uppercase tracking-[0.3em] text-dim md:block">
              For Sale
            </h3>
          </div>

          {/* one band per item type — the header spans both columns so your
              inventory always lines up with the wares for sale of that type */}
          {bands.map(({ cat, inv, sale }) => (
            <div key={cat} className="flex flex-col gap-2">
              <h4 className="text-center text-[10px] uppercase tracking-[0.3em] text-edge">
                {CATEGORY_LABEL[cat]}
              </h4>
              <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-2">
                {/* LEFT: your inventory of this type */}
                <div className="flex flex-col gap-2">
                  {inv.length === 0 ? (
                    <p className="border border-edge/40 px-4 py-2 text-xs text-edge/70">
                      — none carried —
                    </p>
                  ) : (
                    inv.map((r) => (
                      <div
                        key={r.id}
                        className="flex items-center justify-between gap-3 border border-edge bg-panel/50 px-4 py-2 text-sm"
                      >
                        <span className="flex min-w-0 flex-wrap items-baseline gap-x-2">
                          <span style={{ color: r.color }}>{r.glyph}</span>
                          <span className="whitespace-nowrap text-fg">{r.name}</span>
                          {r.count != null && r.count > 1 && (
                            <span className="text-dim">×{r.count}</span>
                          )}
                          {r.sub && (
                            <span className="whitespace-nowrap text-dim">· {r.sub}</span>
                          )}
                        </span>
                        {r.worn ? (
                          <span className="shrink-0 text-[10px] uppercase tracking-wider text-edge">
                            worn
                          </span>
                        ) : r.sellDefId ? (
                          <button
                            onClick={() =>
                              gameStore.getState().sellBagItem(r.sellDefId!)
                            }
                            className="shrink-0 border border-gold/40 px-3 py-1 text-xs text-gold transition-colors hover:bg-gold/10"
                          >
                            sell $ {sellPrice(ITEMS[r.sellDefId])}
                          </button>
                        ) : (
                          <span className="shrink-0 text-[10px] uppercase tracking-wider text-edge">
                            {r.category === "quest" ? "quest" : "—"}
                          </span>
                        )}
                      </div>
                    ))
                  )}
                </div>

                {/* RIGHT: wares of this type for sale */}
                <div className="flex flex-col gap-2">
                  <h3 className="text-center text-[11px] uppercase tracking-[0.3em] text-dim md:hidden">
                    For Sale
                  </h3>
                  {sale.length === 0 ? (
                    <p className="border border-edge/40 px-4 py-2 text-xs text-edge/70">
                      — none for sale —
                    </p>
                  ) : (
                    sale.map(({ entry, i }) => {
                      const d = ITEMS[entry.itemId];
                      const bought = purchases[entry.itemId] ?? 0;
                      const soldOut = entry.maxQty != null && bought >= entry.maxQty;
                      const tooPoor = coins < entry.price;
                      const disabled = soldOut || tooPoor;
                      const stat = itemStat(d);
                      const isUpgrade =
                        stat != null && stat > ownedStat(p, d.category);
                      return (
                        <div
                          key={`${entry.itemId}-${i}`}
                          className="flex items-center justify-between gap-3 border border-edge bg-panel px-4 py-2 text-sm"
                        >
                          <span className="flex min-w-0 flex-wrap items-baseline gap-x-2">
                            <span className="text-magic">[{i + 1}]</span>
                            <span style={{ color: d.color }}>{d.glyph}</span>
                            <span className="whitespace-nowrap text-fg">{d.name}</span>
                            {isUpgrade && (
                              <span
                                title="upgrade over what you carry"
                                className="whitespace-nowrap font-bold text-emerald-400"
                              >
                                ▲
                              </span>
                            )}
                            <span className="whitespace-nowrap text-dim">
                              · {statLabel(entry.itemId)}
                            </span>
                            {entry.maxQty != null && (
                              <span className="shrink-0 text-edge">
                                ({bought}/{entry.maxQty})
                              </span>
                            )}
                          </span>
                          <button
                            onClick={() => gameStore.getState().buyShopEntry(entry)}
                            disabled={disabled}
                            className={`shrink-0 border px-3 py-1 text-xs transition-colors ${
                              disabled
                                ? "cursor-not-allowed border-edge text-edge"
                                : "border-gold/60 text-gold hover:bg-gold/15"
                            }`}
                          >
                            {soldOut ? "sold" : `$ ${entry.price}`}
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>

        {traderShop ? (
          <MenuButton accent onClick={() => gameStore.getState().exitTrader()}>
            Exit — back to the level
            <span className="ml-1 text-xs opacity-70">(Enter / Esc)</span>
          </MenuButton>
        ) : (
          <MenuButton accent onClick={() => gameStore.getState().leaveShop()}>
            Onward — {nextTitle}
            <span className="ml-1 text-xs opacity-70">(Enter)</span>
          </MenuButton>
        )}
        <p className="max-w-md text-balance text-center text-[11px] text-edge">
          press a number (or click) to buy · sell spare gear from your inventory ·
          upgrades equip automatically
        </p>
      </div>
    </div>
  );
}
