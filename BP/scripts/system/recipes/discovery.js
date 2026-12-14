import { ItemStack, system, world } from "@minecraft/server";

// Probe unregistered ingredients in an isolated vanilla furnace.
const FURNACE = "minecraft:furnace";
const LIT_FURNACE = "minecraft:lit_furnace";
const INPUT_SLOT = 0;
const FUEL_SLOT = 1;
const OUTPUT_SLOT = 2;
const IGNITION_GRACE_TICKS = 20;
const VANILLA_SMELT_TICKS = 200;
const MAX_SMELT_TICKS = VANILLA_SMELT_TICKS + 60;
const POLL_TICKS = 5;
const UNAVAILABLE_TICKS = 60;
const MISS_TICKS = 6000;
const REJECTION_DISPLAY_TICKS = 24;
const MAX_QUEUE = 64;
const MAX_PENDING_CLEANUP = 16;
const PROBES_PROPERTY = "better_smelters:recipe_probe_blocks";
const NEIGHBORS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
const queue = new Map();
const cache = new Map();
let reserved = [];
let active;
let nextCleanup = 0;

const REGISTRATION_STEPS = 16;

function isSourceChunk(request, block) {
  const { x, z } = block.location;
  return request.dimensionId === block.dimension.id &&
    Math.floor(request.origin.x / 16) === Math.floor(x / 16) &&
    Math.floor(request.origin.z / 16) === Math.floor(z / 16);
}

export function getVanillaFurnaceRecipe(item, block) {
  const id = item.typeId;
  const cached = cache.get(id);
  if (cached?.recipe || cached?.retryAfter > system.currentTick) return cached.recipe;
  if (active?.id === id) {
    if (isSourceChunk(active, block)) active.lastSourceTick = system.currentTick;
    return;
  }
  if (queue.has(id) || queue.size < MAX_QUEUE) {
    queue.set(id, { dimensionId: block.dimension.id, origin: block.location, lastSourceTick: system.currentTick });
  }
}

export function getRecipeRegistrationFrame(id) {
  if (active?.id === id) {
    if (active.litAt === undefined) return 0;
    const elapsed = system.currentTick - active.litAt;
    const maxFrame = REGISTRATION_STEPS - 1;
    const frame = Math.floor(elapsed * maxFrame / VANILLA_SMELT_TICKS);
    return Math.max(1, Math.min(maxFrame, frame));
  }
  if (queue.has(id)) return 0;
  if (cache.get(id)?.rejectedUntil > system.currentTick) return "rejected";
}

function rememberReservations(spots) {
  world.setDynamicProperty(PROBES_PROPERTY, spots.length ? JSON.stringify(spots) : undefined);
  reserved = spots;
}

function sameSpot(spot, block) {
  const { x, y, z } = block.location;
  return spot.dimensionId === block.dimension.id && spot.x === x && spot.y === y && spot.z === z;
}

function isFurnace(block) {
  return block.typeId === FURNACE || block.typeId === LIT_FURNACE;
}

function getInventory(block) {
  return block.getComponent("minecraft:inventory")?.container;
}

function openSite(dimension, spot) {
  return dimension.getBlock(spot)?.isAir && NEIGHBORS.every(([dx, dy, dz]) =>
    dimension.getBlock({ x: spot.x + dx, y: spot.y + dy, z: spot.z + dz })?.isAir
  );
}

function findSite(dimension, origin) {
  const chunkX = Math.floor(origin.x / 16) * 16;
  const chunkZ = Math.floor(origin.z / 16) * 16;
  const { min, max } = dimension.heightRange;
  // The source chunk already ticks the machine. Look for isolated air near
  // its ceiling without replacing terrain, containers or player builds.
  for (let y = max - 4; y > Math.max(min + 1, max - 72); y -= 4) {
    for (const [dx, dz] of [[8, 8], [4, 4], [12, 12]]) {
      const spot = { dimensionId: dimension.id, x: chunkX + dx, y, z: chunkZ + dz };
      if (reserved.some(saved => saved.dimensionId === spot.dimensionId &&
        saved.x === spot.x && saved.y === y && saved.z === spot.z)) continue;
      if (openSite(dimension, spot) && !dimension.getPlayers({ location: spot, maxDistance: 16 }).length) {
        return spot;
      }
    }
  }
}

function cleanUp(spot) {
  try {
    const block = world.getDimension(spot.dimensionId).getBlock(spot);
    if (!block) return false;
    if (!isFurnace(block)) return true;
    const inventory = getInventory(block);
    if (inventory) inventory.clearAll();
    block.setType("minecraft:air");
    return true;
  } catch {
    // An unloaded chunk remains in the journal and is retried when available.
    return false;
  }
}

function startProbe(id, request) {
  const dimension = world.getDimension(request.dimensionId);
  const spot = findSite(dimension, request.origin);
  if (!spot) return;
  rememberReservations([...reserved, spot]);
  const block = dimension.getBlock(spot);
  block.setType(FURNACE);
  const inventory = getInventory(block);
  if (!inventory || inventory.size !== 3) throw new Error("Vanilla furnace inventory is unavailable");
  const sample = new ItemStack(id);
  sample.amount = sample.maxAmount;
  inventory.setItem(INPUT_SLOT, sample);
  inventory.setItem(FUEL_SLOT, new ItemStack("minecraft:coal"));
  return { ...request, id, spot, started: system.currentTick, inputAmount: sample.amount };
}

function finishProbe(recipe, rejected = false) {
  const { id, spot } = active;
  active = undefined;
  const now = system.currentTick;
  cache.set(id, recipe ? { recipe } : {
    retryAfter: now + (rejected ? MISS_TICKS : UNAVAILABLE_TICKS),
    rejectedUntil: rejected ? now + REJECTION_DISPLAY_TICKS : undefined,
  });
  if (cleanUp(spot)) rememberReservations(reserved.filter(saved => saved !== spot));
}

function pollProbe() {
  const { spot, id, started, inputAmount } = active;
  const block = world.getDimension(spot.dimensionId).getBlock(spot);
  if (!block || !isFurnace(block)) {
    finishProbe();
    return;
  }
  const inventory = getInventory(block);
  if (!inventory) {
    finishProbe();
    return;
  }
  const output = inventory.getItem(OUTPUT_SLOT);
  const input = inventory.getItem(INPUT_SLOT);
  const consumed = inputAmount - (input?.amount ?? 0);
  if (output && consumed > 0 && (!input || input.typeId === id)) {
    finishProbe({ stack: output, amount: output.amount, inputAmount: consumed });
    return;
  }

  const fuel = inventory.getItem(FUEL_SLOT);
  const now = system.currentTick;
  if (block.typeId === LIT_FURNACE || !fuel) active.litAt ??= now;
  if (active.litAt === undefined && now - started >= IGNITION_GRACE_TICKS &&
      active.lastSourceTick > started && now - active.lastSourceTick <= IGNITION_GRACE_TICKS &&
      input?.typeId === id && consumed === 0 && fuel?.typeId === "minecraft:coal") {
    // The machine in the same chunk has continued to tick, but the vanilla
    // furnace never ignited or accepted its fuel.
    finishProbe(undefined, true);
  } else if (now - (active.litAt ?? started) >= MAX_SMELT_TICKS) {
    finishProbe();
  }
}

export function initializeRecipeProbe() {
  world.beforeEvents.playerInteractWithBlock.subscribe(event => {
    if (reserved.some(spot => sameSpot(spot, event.block))) event.cancel = true;
  });

  world.beforeEvents.playerBreakBlock.subscribe(event => {
    if (reserved.some(spot => sameSpot(spot, event.block))) event.cancel = true;
  });

  world.beforeEvents.explosion.subscribe(event => {
    if (reserved.length === 0) return;
    const blocks = event.getImpactedBlocks();
    const unreserved = blocks.filter(block => !reserved.some(spot => sameSpot(spot, block)));
    if (unreserved.length !== blocks.length) event.setImpactedBlocks(unreserved);
  });

  world.afterEvents.worldLoad.subscribe(() => {
    const saved = world.getDynamicProperty(PROBES_PROPERTY);
    if (typeof saved === "string") {
      try {
        const spots = JSON.parse(saved);
        if (Array.isArray(spots)) reserved = spots;
      } catch (error) {
        console.warn(`[Better Smelters] Recipe probe cleanup could not read its saved locations: ${error}`);
      }
    }

    system.runInterval(() => {
      if (reserved.length && system.currentTick >= nextCleanup) {
        nextCleanup = system.currentTick + 40;
        const remaining = reserved.filter(spot => spot === active?.spot || !cleanUp(spot));
        if (remaining.length !== reserved.length) rememberReservations(remaining);
      }
      if (active) {
        try {
          pollProbe();
        } catch {
          finishProbe();
        }
        return;
      }
      if (!queue.size || reserved.length >= MAX_PENDING_CLEANUP) return;
      const [id, request] = queue.entries().next().value;
      queue.delete(id);
      if (system.currentTick - request.lastSourceTick > 40) return;
      try {
        active = startProbe(id, request);
      } catch (error) {
        if (!(error instanceof Error && error.name.includes("Chunk"))) {
          console.warn(`[Better Smelters] Recipe probe could not start: ${error}`);
        }
      }
      if (!active) cache.set(id, { retryAfter: system.currentTick + UNAVAILABLE_TICKS });
    }, POLL_TICKS);
  });
}
