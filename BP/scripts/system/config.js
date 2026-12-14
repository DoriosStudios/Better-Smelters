export const furnaces = [
  "better_smelters:amethyst_furnace",
  "better_smelters:blazing_furnace",
  "better_smelters:copper_furnace",
  "better_smelters:diamond_furnace",
  "better_smelters:emerald_furnace",
  "better_smelters:gold_furnace",
  "better_smelters:iron_furnace",
  "better_smelters:nether_star_furnace",
  "better_smelters:netherite_furnace",
  "better_smelters:netherrack_furnace",
  "better_smelters:oak_wood_furnace"
];

export const FURNACE_COMPONENT_ID = "better_smelters:furnace";
export const UI_OPEN_STATE = "better_smelters:ui_open";

// Physical slots shared by the furnace, upgrades and adjacent transfers.
export const SLOT_COUNT = 6;
export const FLAME_SLOT = 0;
export const PROGRESS_SLOT = 1;
export const INPUT_SLOT = 2;
export const FUEL_SLOT = 3;
export const OUTPUT_SLOT = 4;
export const REGISTRATION_SLOT = 5;

export const OPEN_TICK_INTERVAL = 2;
export const CLOSED_TICK_INTERVAL = 20;
export const NETHER_STAR_CLOSED_TICK_INTERVAL = 4;
export const NETHER_STAR_FURNACE_ID = "better_smelters:nether_star_furnace";
export const OAK_FURNACE_ID = "better_smelters:oak_wood_furnace";
export const baseSettings = { baseCost: 100, baseSpeed: 1 };

/**
 * Represents a solid fuel entry for Better Smelters.
 *
 * @typedef {Object} SolidFuel
 * @property {string} id  The item identifier or keyword (e.g. "coal", "plank").
 * @property {number} value  Burn value consumed by a furnace.
 * @property {string} [transformToItem] Item left behind after consuming this fuel.
 */

/**
 * Solid fuels used by Better Smelters furnaces.
 * Each entry defines the item ID (or pattern) and its burn value.
 *
 * @constant
 * @type {SolidFuel[]}
 */
export const solidFuels = [
  { id: "compressed_charcoal_block_2", value: 8000000 },
  { id: "compressed_charcoal_block_3", value: 80000000 },
  { id: "compressed_charcoal_block_4", value: 800000000 },
  { id: "compressed_charcoal_block", value: 800000 },
  { id: "charcoal_block", value: 80000 },
  { id: "charcoal", value: 8000 },
  { id: "compressed_coal_block_3", value: 80000000 },
  { id: "compressed_coal_block_2", value: 8000000 },
  { id: "compressed_coal_block_4", value: 800000000 },
  { id: "compressed_coal_block", value: 800000 },
  { id: "coal_block", value: 80000 },
  { id: "coal", value: 8000 },
  { id: "plank", value: 1500 },
  { id: "stair", value: 1500 },
  { id: "fence", value: 1500 },
  { id: "stick", value: 500 },
  { id: "door", value: 1000 },
  { id: "ladder", value: 750 },
  { id: "scaffolding", value: 250 },
  { id: "log", value: 1500 },
  { id: "_wood", value: 1500 },
  { id: "stem", value: 1500 },
  { id: "hyphae", value: 1500 },
  { id: "sapling", value: 500 },
  { id: "dried_kelp_block", value: 20000 },
  { id: "lava_ball", value: 100000 },
  { id: "bundle_of_blaze_rods", value: 108000 },
  { id: "blaze_rod", value: 12000 },
  { id: "boat", value: 6000 },
  { id: "button", value: 500 },
  { id: "wooden", value: 1000 },
  { id: "banner", value: 1500 },
  { id: "chest", value: 3000 },
  { id: "leaves", value: 500 },
  { id: 'minecraft:lava_bucket', transformToItem: 'minecraft:bucket', value: 100000 },
];

export function registerFuels(message) {
  try {
    const payload = JSON.parse(message);
    if (!payload || typeof payload !== "object") return;

    for (const [fuelId, value] of Object.entries(payload)) {
      if (typeof value !== "number" || value <= 0) continue;

      const existing = solidFuels.find(f => f.id === fuelId);
      if (existing) {
        existing.value = value;
      } else {
        solidFuels.push({ id: fuelId, value });
      }
    }
  } catch (err) {
    console.warn("[Better Smelters] Failed to parse fuel registration payload:", err);
  }
}
