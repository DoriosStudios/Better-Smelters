import { ItemStack, system, world } from "@minecraft/server";

const IGNITION = 20;
const SMELT = 200;
const RETRY = 60;
const MAX_QUEUE = 64;
const MAX_CACHE = 256;
const JOURNAL = "better_smelters:recipe_probe";
const CLEANUP_AREA = "better_smelters:probe_cleanup";
const NEIGHBORS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

const learned = new Map();
const rejected = new Map();
const pending = new Map();
let active;
let site;
let busy = false;
let retryCleanupAt = 0;

function remember(map, id, value) {
  if (map.size >= MAX_CACHE) map.delete(map.keys().next().value);
  map.set(id, value);
}

export function getVanillaFurnaceRecipe(item, block) {
  const id = item.typeId;
  const recipe = learned.get(id);
  if (recipe) return recipe;
  const now = system.currentTick;
  const miss = rejected.get(id);
  if (miss?.retryAt > now || now < retryCleanupAt) return;
  if (miss) rejected.delete(id);

  if (active?.id === id) {
    if (!active.ignited && site && block.dimension.id === site.dimensionId &&
        (block.x >> 4) === (site.x >> 4) && (block.z >> 4) === (site.z >> 4)) {
      active.sourceTick = now;
    }
    return;
  }
  const request = pending.get(id);
  if (request) {
    request.block = block;
    request.lastTick = now;
  } else if (pending.size < MAX_QUEUE) {
    pending.set(id, { id, block, lastTick: now });
    schedule();
  }
}

export function getRecipeRegistrationFrame(id) {
  if (active?.id === id) {
    if (!active.ignited) return 0;
    return Math.min(15, Math.floor((system.currentTick - active.start) * 15 / SMELT));
  }
  if (pending.has(id)) return 0;
  if (rejected.get(id)?.flashUntil > system.currentTick) return "rejected";
}

function findSite(block) {
  const { dimension, location } = block;
  const { min, max } = dimension.heightRange;
  const left = Math.floor(location.x / 16) * 16;
  const top = Math.floor(location.z / 16) * 16;
  // Stay inside the source chunk. Never replace terrain or touch adjacent builds.
  for (let y = max - 4; y > Math.max(min + 1, max - 72); y -= 4) {
    for (const offset of [8, 4, 12]) {
      const x = left + offset, z = top + offset;
      const candidate = dimension.getBlock({ x, y, z });
      if (candidate?.isAir && NEIGHBORS.every(([dx, dy, dz]) =>
        dimension.getBlock({ x: x + dx, y: y + dy, z: z + dz })?.isAir
      ) && !dimension.getPlayers({ location: candidate.location, maxDistance: 16 }).length) return candidate;
    }
  }
}

// One named coal remains after ignition, even when the entire sample is consumed.
function ownedInventory(block) {
  if (block.typeId !== "minecraft:furnace" && block.typeId !== "minecraft:lit_furnace") return;
  const inventory = block.getComponent("minecraft:inventory")?.container;
  const fuel = inventory?.getItem(1);
  if (fuel?.typeId === "minecraft:coal" && fuel.nameTag === site.token) return inventory;
}

async function cleanUp() {
  const areas = world.tickingAreaManager;
  const dimension = world.getDimension(site.dimensionId);
  const unloaded = !dimension.isChunkLoaded(site);
  try {
    // Only load a chunk if it disappeared during a test or the world restarted.
    if (unloaded) {
      await areas.createTickingArea(CLEANUP_AREA, { dimension, from: site, to: site });
    }
    const block = dimension.getBlock(site);
    if (!block) throw new Error("Probe location unavailable");
    const inventory = ownedInventory(block);
    if (inventory) {
      inventory.clearAll();
      block.setType("minecraft:air");
    }
    world.setDynamicProperty(JOURNAL, undefined);
    site = undefined;
  } finally {
    if (unloaded && areas.hasTickingArea(CLEANUP_AREA)) areas.removeTickingArea(CLEANUP_AREA);
  }
}

const wait = ticks => new Promise(resolve => system.runTimeout(resolve, ticks));

async function discover(request) {
  const { id, block } = request;
  const target = findSite(block);
  if (!target) return;
  const sample = new ItemStack(id);
  sample.amount = sample.maxAmount;
  const fuel = new ItemStack("minecraft:coal", 2);
  fuel.nameTag = "bs_probe_" + Math.random().toString(36).slice(2);
  const spot = { ...target.location, dimensionId: target.dimension.id, token: fuel.nameTag };
  world.setDynamicProperty(JOURNAL, JSON.stringify(spot));
  site = spot;
  target.setType("minecraft:furnace");
  let inventory;
  try {
    inventory = target.getComponent("minecraft:inventory")?.container;
    inventory.setItem(1, fuel);
    inventory.setItem(0, sample);
  } catch (error) {
    // Placement and initialization are synchronous. Only our own items can be here.
    inventory?.clearAll();
    target.setType("minecraft:air");
    throw error;
  }

  request.start = system.currentTick;
  await wait(IGNITION);
  const current = ownedInventory(target);
  if (!current) return;
  if (target.typeId !== "minecraft:lit_furnace") {
    // An unloaded or paused source is not evidence of an invalid recipe.
    const input = current.getItem(0);
    if (request.sourceTick > request.start && current.getItem(1)?.amount === 2 &&
        input?.typeId === id && input.amount === sample.amount && !current.getItem(2)) {
      remember(rejected, id, { retryAt: system.currentTick + 6000, flashUntil: system.currentTick + 24 });
    }
    return;
  }

  request.ignited = true;
  for (const delay of [SMELT - IGNITION + 1, RETRY]) {
    await wait(delay);
    const result = ownedInventory(target);
    if (!result || result.getItem(1)?.amount !== 1) return;
    const output = result.getItem(2);
    if (!output) continue;
    const input = result.getItem(0);
    const consumed = sample.amount - (input?.amount ?? 0);
    if (consumed > 0 && (!input || input.typeId === id)) {
      remember(learned, id, { stack: output, amount: output.amount, inputAmount: consumed });
    }
    return;
  }
}

function schedule() {
  if (busy) return;
  busy = true;
  system.runTimeout(runNext, 1);
}

async function runNext() {
  try {
    if (site) await cleanUp();
    for (const [id, request] of pending) {
      pending.delete(id);
      if (system.currentTick - request.lastTick > 40 || !request.block.isValid) continue;
      active = request;
      try {
        await discover(request);
      } finally {
        if (!learned.has(id) && !rejected.has(id)) {
          remember(rejected, id, { retryAt: system.currentTick + RETRY });
        }
        active = undefined;
        if (site) await cleanUp();
      }
      break;
    }
  } catch (error) {
    if (site) {
      retryCleanupAt = system.currentTick + RETRY;
      pending.clear();
    }
    if (!error.name?.includes("Chunk")) console.warn(`[Better Smelters] Recipe probe: ${error}`);
  } finally {
    busy = false;
    if (pending.size) schedule();
  }
}

function protectedBlock(block) {
  return site && block.x === site.x && block.y === site.y && block.z === site.z &&
    block.dimension.id === site.dimensionId && !!ownedInventory(block);
}

export function initializeRecipeProbe() {
  const protect = event => {
    if (site && protectedBlock(event.block)) event.cancel = true;
  };
  world.beforeEvents.playerInteractWithBlock.subscribe(protect);
  world.beforeEvents.playerBreakBlock.subscribe(protect);
  world.beforeEvents.explosion.subscribe(event => {
    if (!site) return;
    const blocks = event.getImpactedBlocks();
    const remaining = blocks.filter(block => !protectedBlock(block));
    if (remaining.length !== blocks.length) event.setImpactedBlocks(remaining);
  });

  world.afterEvents.worldLoad.subscribe(() => {
    const saved = world.getDynamicProperty(JOURNAL);
    if (!saved) return;
    try {
      const spot = JSON.parse(saved);
      const { min, max } = world.getDimension(spot.dimensionId).heightRange;
      if (typeof spot.dimensionId === "string" && [spot.x, spot.y, spot.z].every(Number.isSafeInteger) &&
          spot.y >= min && spot.y < max &&
          Math.abs(spot.x) < 30000000 && Math.abs(spot.z) < 30000000 &&
          /^bs_probe_[a-z0-9]+$/.test(spot.token)) {
        site = spot;
        schedule();
        return;
      }
    } catch { /* Discard malformed locations without changing any blocks. */ }
    world.setDynamicProperty(JOURNAL, undefined);
  });
}
