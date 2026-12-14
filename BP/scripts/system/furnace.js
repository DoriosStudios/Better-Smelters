import { ItemLockMode, ItemStack, world } from "@minecraft/server";
import {
  baseSettings, furnaces, solidFuels, SLOT_COUNT, UI_OPEN_STATE,
  OPEN_TICK_INTERVAL, CLOSED_TICK_INTERVAL, NETHER_STAR_CLOSED_TICK_INTERVAL,
  NETHER_STAR_FURNACE_ID, OAK_FURNACE_ID, FLAME_SLOT, PROGRESS_SLOT,
  INPUT_SLOT, FUEL_SLOT, OUTPUT_SLOT, REGISTRATION_SLOT,
} from "./config.js";
import { getRecipe, getRecipeRegistrationFrame } from "./recipes.js";

const EPSILON = 0.000001;
const PROGRESS_INPUT_PROPERTY = "better_smelters:progress_input";
const STORAGE_KEYS = ["better_smelters:fuelR", "better_smelters:fuelV", "better_smelters:progress", PROGRESS_INPUT_PROPERTY];
const DISPLAY_SLOTS = [FLAME_SLOT, PROGRESS_SLOT, REGISTRATION_SLOT];
const viewers = new Map();

function key(block) {
  const { x, y, z } = block.location;
  return `${block.dimension.id}:${x},${y},${z}`;
}

// Components are only valid for this placement. Reacquire both after changing tiers.
export class Furnace {
  constructor(block, settings = {}) {
    this.block = block;
    this.settings = settings;
    this.inventory = block.getComponent("minecraft:inventory")?.container;
    this.properties = block.getComponent("minecraft:dynamic_properties");
  }

  get ready() {
    return this.inventory?.size === SLOT_COUNT && !!this.properties;
  }

  get tickInterval() {
    const { block } = this;
    if (block.permutation.getState(UI_OPEN_STATE) === true) return OPEN_TICK_INTERVAL;
    return block.typeId === NETHER_STAR_FURNACE_ID
      ? NETHER_STAR_CLOSED_TICK_INTERVAL
      : CLOSED_TICK_INTERVAL;
  }

  static forget(block) {
    viewers.delete(key(block));
  }

  static place(block) {
    Furnace.forget(block);
    const furnace = new Furnace(block);
    if (furnace.ready) furnace.refreshDisplay();
  }

  snapshot() {
    return {
      items: Array.from({ length: SLOT_COUNT }, (_, slot) => this.inventory.getItem(slot)),
      properties: STORAGE_KEYS.map(id => [id, this.properties.get(id)]),
    };
  }

  restore({ items, properties }) {
    for (const [id, value] of properties) this.properties.set(id, value);
    for (let i = 0; i < items.length; i++) this.inventory.setItem(i, items[i]);
    // Leave a misplaced stack untouched until the upgrade has committed.
    // Ejecting it during restore could duplicate it if the transfer rolls back.
    if (DISPLAY_SLOTS.every(slot => !items[slot] || isIndicator(items[slot]))) this.refreshDisplay();
  }

  refreshDisplay() {
    const { properties, inventory, block } = this;
    updateDisplays(block, inventory, properties.get("better_smelters:progress") ?? 0,
      properties.get("better_smelters:fuelR") ?? 0, properties.get("better_smelters:fuelV") ?? 0);
    if (!isIndicator(inventory.getItem(REGISTRATION_SLOT))) {
      setIndicator(block, inventory, REGISTRATION_SLOT, "better_smelters:recipe_registration_idle");
    }
  }

  tick() {
    const { block, settings, properties, inventory } = this;
    // A saved open permutation can outlive the last player after a world restart.
    const open = block.permutation.getState(UI_OPEN_STATE);
    if (open && !viewers.has(key(block))) {
      setBooleanState(block, UI_OPEN_STATE, false);
      return;
    }

    const inputItem = inventory.getItem(INPUT_SLOT);
    const inputId = inputItem?.typeId;
    const previousProgress = Number(properties.get("better_smelters:progress")) || 0;
    let progress = previousProgress;
    if (inputId !== properties.get(PROGRESS_INPUT_PROPERTY)) {
      progress = 0;
      properties.set(PROGRESS_INPUT_PROPERTY, inputId);
    }
    const recipe = getRecipe(inputItem, block);
    updateRegistrationDisplay(block, inventory, inputId, recipe);
    const output = recipe?.stack;
    const outputItem = output && inventory.getItem(OUTPUT_SLOT);
    const amount = recipe?.amount ?? 1;
    const inputAmount = recipe?.inputAmount ?? 1;
    const capacity = output
      ? Math.min(getRecipeCapacity(output, amount, outputItem), Math.floor(inputItem.amount / inputAmount))
      : 0;
    const previousFuel = Number(properties.get("better_smelters:fuelR")) || 0;
    const previousValue = Number(properties.get("better_smelters:fuelV")) || 0;
    if (capacity <= 0) {
      if (progress !== previousProgress) properties.set("better_smelters:progress", progress);
      updateDisplays(block, inventory, progress, previousFuel, previousValue);
      setBooleanState(block, "better_smelters:on", false);
      return;
    }

    const interval = this.tickInterval;
    const elapsedFactor = interval / OPEN_TICK_INTERVAL;
    const speed = 2.5 * baseSettings.baseSpeed * (settings.speed ?? 1);

    const maxWork = baseSettings.baseCost * capacity;
    const nextWork = Math.max(0, maxWork - progress);
    const result = processWork(inventory, settings, Math.min(speed * elapsedFactor, nextWork), previousFuel, previousValue);
    progress += result.completedWork;
    const { fuelR, fuelV } = result;

    const craftResult = craftAvailableItems(
      block, inventory, { inputItem, outputItem, output, amount, inputAmount, capacity }, progress
    );
    progress = craftResult.progress;
    const active = result.completedWork > 0 || craftResult.crafted > 0;

    if (fuelR !== previousFuel) properties.set("better_smelters:fuelR", fuelR);
    if (fuelV !== previousValue) properties.set("better_smelters:fuelV", fuelV);
    if (progress !== previousProgress) properties.set("better_smelters:progress", progress);
    updateDisplays(block, inventory, progress, fuelR, fuelV);
    setBooleanState(block, "better_smelters:on", active);

    if (!active) return;
    spawnFurnaceParticles(block);

    if (block.typeId === OAK_FURNACE_ID && rollElapsedChance(0.01, elapsedFactor)) {
      clearIndicators(block);
      block.setType("minecraft:air");
    }
  }
}

function setBooleanState(block, stateId, value) {
  if (!block || block.permutation.getState(stateId) === value) return;
  block.setPermutation(block.permutation.withState(stateId, value));
}

function getRecipeCapacity(output, amount, outputItem) {
  if (outputItem && !outputItem.isStackableWith(output)) return 0;
  return Math.floor((output.maxAmount - (outputItem?.amount ?? 0)) / amount);
}

function consumeFuel(inventory) {
  let fuelItem = inventory.getItem(FUEL_SLOT);
  if (!fuelItem) return undefined;

  const fuel = solidFuels.find(({ id }) => fuelItem.typeId.includes(id));
  if (!fuel || !(fuel.value > 0)) return undefined;

  if (fuelItem.amount > 1) {
    fuelItem.amount -= 1;
    inventory.setItem(FUEL_SLOT, fuelItem);
  } else {
    inventory.setItem(
      FUEL_SLOT,
      fuel.transformToItem ? new ItemStack(fuel.transformToItem) : undefined,
    );
  }

  return fuel.value / 10;
}

function processWork(inventory, settings, workBudget, fuelR, fuelV) {
  const efficiency = Math.max(EPSILON, settings.efficiency ?? 1);
  let completedWork = 0;
  let remainingWork = workBudget;

  while (remainingWork > EPSILON) {
    if (fuelR <= EPSILON) {
      const loadedFuel = consumeFuel(inventory);
      if (!loadedFuel) break;
      fuelR = loadedFuel;
      fuelV = loadedFuel;
    }

    const requestedFuel = remainingWork * efficiency;
    const usedFuel = Math.min(requestedFuel, fuelR);
    const work = usedFuel / efficiency;

    completedWork += work;
    remainingWork -= work;

    if (settings.infinite) {
      remainingWork = 0;
    } else {
      fuelR = Math.max(0, fuelR - usedFuel);
    }
  }

  return { completedWork, fuelR, fuelV };
}

function craftAvailableItems(block, inventory, { inputItem, outputItem, output, amount, inputAmount, capacity }, progress) {
  if (progress + EPSILON < baseSettings.baseCost) return { crafted: 0, progress };
  const isNetherStar = block.typeId === NETHER_STAR_FURNACE_ID;
  const affordable = isNetherStar
    ? capacity
    : Math.floor((progress + EPSILON) / baseSettings.baseCost);
  const crafted = Math.min(capacity, affordable);
  if (crafted <= 0) return { crafted: 0, progress };

  const nextOutput = outputItem?.clone() ?? output.clone();
  nextOutput.amount = (outputItem?.amount ?? 0) + crafted * amount;
  const consumed = crafted * inputAmount;
  const nextInput = inputItem.amount > consumed ? inputItem.clone() : undefined;
  if (nextInput) nextInput.amount -= consumed;

  inventory.setItem(OUTPUT_SLOT, nextOutput);
  try {
    inventory.setItem(INPUT_SLOT, nextInput);
  } catch (error) {
    inventory.setItem(OUTPUT_SLOT, outputItem);
    throw error;
  }

  return {
    crafted,
    progress: isNetherStar ? 0 : Math.max(0, progress - crafted * baseSettings.baseCost),
  };
}

export function isIndicator(item) {
  return !!item && /^better_smelters:(?:(?:flame|arrow_right)_\d+|recipe_registration_(?:\d+|idle|rejected))$/.test(item.typeId);
}

function setIndicator(block, inventory, slot, typeId) {
  const current = inventory.getItem(slot);
  if (current?.typeId === typeId && current.lockMode === ItemLockMode.slot) return;
  const icon = new ItemStack(typeId);
  icon.lockMode = ItemLockMode.slot;
  inventory.setItem(slot, icon);
  // A hopper or quick move may have filled a missing display slot.
  if (current && !isIndicator(current)) {
    try {
      block.dimension.spawnItem(current, { ...block.center(), y: block.location.y + 1.25 });
    } catch (error) {
      inventory.setItem(slot, current);
      throw error;
    }
  }
}

function clearIndicators(block) {
  const inventory = block.getComponent("minecraft:inventory")?.container;
  if (!inventory) return;
  for (const slot of DISPLAY_SLOTS) {
    if (isIndicator(inventory.getItem(slot))) inventory.setItem(slot);
  }
}

function updateDisplays(block, inventory, progress, fuelR, fuelV) {
  const flame = fuelV > 0 ? Math.max(0, Math.min(13, Math.ceil(13 * fuelR / fuelV))) : 0;
  const arrow = Math.max(0, Math.min(22, Math.floor(22 * progress / baseSettings.baseCost)));
  setIndicator(block, inventory, FLAME_SLOT, `better_smelters:flame_${flame}`);
  setIndicator(block, inventory, PROGRESS_SLOT, `better_smelters:arrow_right_${arrow}`);
}

function updateRegistrationDisplay(block, inventory, inputId, recipe) {
  const frame = inputId && !recipe ? getRecipeRegistrationFrame(inputId) : undefined;
  setIndicator(block, inventory, REGISTRATION_SLOT, `better_smelters:recipe_registration_${frame ?? "idle"}`);
}

function rollElapsedChance(chancePerOpenTick, elapsedFactor) {
  return Math.random() < 1 - Math.pow(1 - chancePerOpenTick, elapsedFactor);
}

function spawnFurnaceParticles(block) {
  if (Math.random() <= 0.9) return;

  const facing = block.permutation.getState("minecraft:cardinal_direction");
  const facingOffsets = {
    north: [0, 0, -0.501],
    south: [0, 0, 0.501],
    west: [-0.501, 0, 0],
    east: [0.501, 0, 0],
  };
  const offset = facingOffsets[facing];
  if (!offset) return;

  const { x, y, z } = block.location;
  const position = {
    x: x + 0.5 + offset[0] + (Math.random() - 0.5) * 0.2,
    y: y + 0.4 + offset[1] + Math.random() * 0.1,
    z: z + 0.5 + offset[2] + (Math.random() - 0.5) * 0.2,
  };

  const flame = block.typeId.includes("netherite")
    ? "minecraft:blue_flame_particle"
    : "minecraft:basic_flame_particle";
  block.dimension.spawnParticle(flame, position);
  block.dimension.spawnParticle("minecraft:basic_smoke_particle", {
    x: position.x,
    y: position.y + 0.1,
    z: position.z,
  });
}

export function destroyFurnace(message, sourceEntity) {
  try {
    const [x, y, z] = message.split(",").map(Number);
    if (![x, y, z].every(Number.isFinite)) {
      console.warn(`[Better Smelters] Invalid furnace coordinates: ${message}`);
      return;
    }

    const dimension = sourceEntity?.dimension ?? world.getDimension("overworld");
    const block = dimension.getBlock({ x, y, z });
    if (!block || !furnaces.includes(block.typeId)) return;
    clearIndicators(block);
    dimension.runCommand(`fill ${x} ${y} ${z} ${x} ${y} ${z} air destroy`);
  } catch (error) {
    console.warn(`[Better Smelters] Failed to destroy furnace: ${error}`);
  }
}

function changeViewers(block, source, opening) {
  if (!furnaces.includes(block.typeId)) return;
  const id = key(block);
  let entry = viewers.get(id);
  if (!entry && !opening) return;
  entry ??= { players: new Set(), dimension: block.dimension, location: block.location };
  const viewer = source?.entity?.id ?? "unknown";
  if (opening) entry.players.add(viewer);
  else entry.players.delete(viewer);
  if (entry.players.size) viewers.set(id, entry);
  else viewers.delete(id);
  setBooleanState(block, UI_OPEN_STATE, entry.players.size > 0);
}

export function initializeFurnaces() {
  const options = { blockFilter: { includeTypes: furnaces } };
  world.afterEvents.blockContainerOpened.subscribe(({ block, openSource }) => {
    changeViewers(block, openSource, true);
  }, options);
  world.afterEvents.blockContainerClosed.subscribe(({ block, closeSource }) => {
    changeViewers(block, closeSource, false);
  }, options);
  world.afterEvents.playerLeave.subscribe(({ playerId }) => {
    for (const [id, entry] of viewers) {
      if (!entry.players.delete(playerId) || entry.players.size) continue;
      viewers.delete(id);
      if (!entry.dimension.isChunkLoaded(entry.location)) continue;
      const block = entry.dimension.getBlock(entry.location);
      if (block && furnaces.includes(block.typeId)) setBooleanState(block, UI_OPEN_STATE, false);
    }
  });

  // Bedrock drops the entire container on break. Only discard our internal icons.
  world.afterEvents.entitySpawn.subscribe(({ entity }) => {
    if (entity.typeId !== "minecraft:item" || !entity.isValid) return;
    if (isIndicator(entity.getComponent("minecraft:item")?.itemStack)) entity.remove();
  });
}
