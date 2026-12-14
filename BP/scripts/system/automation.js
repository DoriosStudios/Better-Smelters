import { transfer } from "../DoriosLib/containers/index.js";
import { furnaces, FUEL_SLOT, INPUT_SLOT, OUTPUT_SLOT } from "./config.js";
import { isIndicator } from "./furnace.js";

// Viewed from the front, take ingredients on one side and export on the other.
const SIDES = {
  north: ["east", "west"],
  south: ["west", "east"],
  west: ["north", "south"],
  east: ["south", "north"],
};

function adjacent(block, side) {
  try {
    const neighbor = block[side]();
    const inventory = neighbor?.getComponent("minecraft:inventory")?.container;
    if (inventory) return { inventory, furnace: furnaces.includes(neighbor.typeId) };
  } catch {
    // A neighbor may be outside the world or in an unloaded chunk.
  }
}

function pull(block, inventory, side, slot) {
  const current = inventory.getItem(slot);
  if (current && current.amount >= current.maxAmount) return;
  const source = adjacent(block, side);
  if (!source || source.inventory.emptySlotsCount === source.inventory.size) return;
  // Adjacent Better Smelters furnaces only expose their output to extraction.
  const first = source.furnace ? OUTPUT_SLOT : 0;
  const end = source.furnace ? OUTPUT_SLOT + 1 : source.inventory.size;
  for (let sourceSlot = first; sourceSlot < end; sourceSlot++) {
    const item = source.inventory.getItem(sourceSlot);
    if (!item || isIndicator(item)) continue;
    if (transfer(source.inventory, { sourceSlot, target: inventory, targetSlots: [slot] })) break;
  }
}

export function runAutomation(block, inventory) {
  pull(block, inventory, "above", FUEL_SLOT);
  const sides = SIDES[block.permutation.getState("minecraft:cardinal_direction")];
  if (!sides) return;
  pull(block, inventory, sides[0], INPUT_SLOT);
  const output = inventory.getItem(OUTPUT_SLOT);
  if (!output || isIndicator(output)) return;
  const target = adjacent(block, sides[1]);
  if (!target) return;
  transfer(inventory, {
    sourceSlot: OUTPUT_SLOT,
    target: target.inventory,
    targetSlots: target.furnace ? [INPUT_SLOT] : undefined,
  });
}
