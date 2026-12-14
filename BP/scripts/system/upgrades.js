import { BlockPermutation, GameMode, system, world } from "@minecraft/server";
import { FUEL_SLOT, INPUT_SLOT, OUTPUT_SLOT, SLOT_COUNT } from "./config.js";
import { Furnace } from "./furnace.js";

const upgrades = {
  'better_smelters:upgrade_to_iron': {
    initialF: 'minecraft:furnace', nextF: 'better_smelters:iron_furnace'
  },
  'better_smelters:upgrade_to_copper': {
    initialF: 'minecraft:furnace', nextF: 'better_smelters:copper_furnace'
  },
  'better_smelters:copper_upgrade_to_iron': {
    initialF: 'better_smelters:copper_furnace', nextF: 'better_smelters:iron_furnace'
  },
  'better_smelters:iron_upgrade_to_gold': {
    initialF: 'better_smelters:iron_furnace', nextF: 'better_smelters:gold_furnace'
  },
  'better_smelters:gold_upgrade_to_emerald': {
    initialF: 'better_smelters:gold_furnace', nextF: 'better_smelters:emerald_furnace'
  },
  'better_smelters:emerald_upgrade_to_diamond': {
    initialF: 'better_smelters:emerald_furnace', nextF: 'better_smelters:diamond_furnace'
  },
  'better_smelters:emerald_upgrade_to_amethyst': {
    initialF: 'better_smelters:emerald_furnace', nextF: 'better_smelters:amethyst_furnace'
  },
  'better_smelters:diamond_upgrade_to_netherite': {
    initialF: 'better_smelters:diamond_furnace', nextF: 'better_smelters:netherite_furnace'
  },
  'better_smelters:amethyst_upgrade_to_netherite': {
    initialF: 'better_smelters:amethyst_furnace', nextF: 'better_smelters:netherite_furnace'
  },
  'better_smelters:netherite_upgrade_to_blazing': {
    initialF: 'better_smelters:netherite_furnace', nextF: 'better_smelters:blazing_furnace'
  }
};

function upgradeFurnace(block, nextType, player, held, slot) {
  const original = block.permutation;
  const vanilla = block.typeId === "minecraft:furnace";
  const direction = original.getState("minecraft:cardinal_direction");
  const states = { "minecraft:cardinal_direction": direction ?? "north" };
  if (!vanilla) states["better_smelters:on"] = original.getState("better_smelters:on");
  const next = BlockPermutation.resolve(nextType, states);
  const old = new Furnace(block);
  if (vanilla ? old.inventory?.size !== 3 : !old.ready) return;

  const saved = vanilla ? {
    items: Array(SLOT_COUNT).fill(undefined),
    properties: [],
  } : old.snapshot();
  const realSlots = [INPUT_SLOT, FUEL_SLOT, OUTPUT_SLOT];
  if (vanilla) {
    realSlots.forEach((slot, i) => { saved.items[slot] = old.inventory.getItem(i); });
  }

  // Changing the block identifier drops the old container. Keep the whole
  // operation synchronous and clear the old stacks before replacing the block.
  try {
    old.inventory.clearAll();
    block.setPermutation(next);
    const upgraded = new Furnace(block);
    if (!upgraded.ready) throw new Error("Missing upgraded furnace container");
    upgraded.restore(saved);
    if (player.getGameMode() === GameMode.Survival) {
      const inventory = player.getComponent("minecraft:inventory").container;
      const remainder = held.amount > 1 ? held.clone() : undefined;
      if (remainder) remainder.amount--;
      inventory.setItem(slot, remainder);
    }
  } catch (error) {
    // Clear partial writes before rolling back to avoid a second set of drops.
    block.getComponent("minecraft:inventory")?.container?.clearAll();
    block.setPermutation(original);
    const previous = new Furnace(block);
    if (vanilla) {
      realSlots.forEach((slot, i) => previous.inventory.setItem(i, saved.items[slot]));
    } else {
      previous.restore(saved);
    }
    throw error;
  }
}

export function initializeUpgrades() {
  world.beforeEvents.playerInteractWithBlock.subscribe(event => {
    const { block, itemStack, player } = event;
    if (event.cancel || !itemStack) return;
    const upgrade = upgrades[itemStack.typeId];
    if (!upgrade || block.typeId !== upgrade.initialF) return;

    // Keep the normal native open action for every non-upgrade interaction.
    event.cancel = true;
    if (!event.isFirstEvent) return;
    const { dimension, location } = block;
    const slot = player.selectedSlotIndex;
    const itemId = itemStack.typeId;
    system.run(() => {
      try {
        if (!player.isValid || player.dimension.id !== dimension.id || player.selectedSlotIndex !== slot) return;
        if (!dimension.isChunkLoaded(location)) return;
        const current = dimension.getBlock(location);
        const held = player.getComponent("minecraft:inventory")?.container?.getItem(slot);
        if (current?.typeId !== upgrade.initialF || held?.typeId !== itemId) return;
        upgradeFurnace(current, upgrade.nextF, player, held, slot);
      } catch (error) {
        console.warn(`[Better Smelters] Could not upgrade furnace: ${error}`);
      }
    });
  });
}
