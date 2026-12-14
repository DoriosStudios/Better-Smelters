import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { buildSync } from "esbuild";

const read = path => readFileSync(path, "utf8");
const json = path => JSON.parse(read(path));
const blocks = readdirSync("BP/blocks").map(file => json("BP/blocks/" + file)["minecraft:block"]);
const id = "better_smelters:furnace";
const iron = "better_smelters:iron_furnace";
const gold = "better_smelters:gold_furnace";
const code = buildSync({
  entryPoints: ["BP/scripts/main.js"], bundle: true, format: "cjs",
  external: ["@minecraft/server"], write: false,
}).outputFiles[0].text;

class ItemStack {
  constructor(typeId, amount = 1) {
    Object.assign(this, { typeId, amount, maxAmount: 64 });
  }
  isStackableWith(item) { return item.typeId === this.typeId; }
  clone() { return Object.assign(new ItemStack(this.typeId), this); }
}

class Inventory {
  constructor(size) {
    this.size = size;
    this.slots = Array(size).fill(undefined);
  }
  get emptySlotsCount() { return this.slots.filter(item => !item).length; }
  getItem(i) { return this.slots[i]?.clone(); }
  setItem(i, item) {
    assert(i >= 0 && i < this.size);
    this.slots[i] = item?.clone();
  }
  clearAll() { this.slots.fill(undefined); }
  addItem() { throw new Error("Unexpected unscoped insertion"); }
}

function events() {
  return new Proxy({}, {
    get(target, name) {
      const subscribers = [];
      return target[name] ??= {
        subscribe: fn => subscribers.push(fn),
        fire: event => subscribers.forEach(fn => fn(event)),
      };
    },
  });
}

class Permutation {
  constructor(typeId, states = {}) {
    this.typeId = typeId;
    this.states = { "minecraft:cardinal_direction": "north", "better_smelters:on": false, ...states };
  }
  getState(key) { return this.states[key]; }
  withState(key, value) { return new Permutation(this.typeId, { ...this.states, [key]: value }); }
}

function fixture(typeId = iron) {
  const world = { beforeEvents: events(), afterEvents: events() };
  const system = { beforeEvents: events(), afterEvents: events(), run: fn => fn() };
  const server = {
    world, system, ItemStack, GameMode: { Survival: "survival" }, ItemLockMode: { slot: "slot" },
    BlockPermutation: { resolve: (type, states) => new Permutation(type, states) },
  };
  const messages = [];
  runInNewContext(code, {
    require: name => { assert.equal(name, "@minecraft/server"); return server; },
    Math: Object.assign(Object.create(Math), { random: () => 0.5 }),
    console: { warn: message => messages.push(message) },
  });
  let component;
  system.beforeEvents.startup.fire({ blockComponentRegistry: {
    registerCustomComponent(key, value) {
      assert.equal(key, id);
      assert(!component);
      component = value;
    },
  } });

  const drops = [];
  const dimension = {
    id: "overworld", getBlock: () => block, isChunkLoaded: () => true,
    spawnItem(itemStack) {
      let removed = false;
      world.afterEvents.entitySpawn.fire({ entity: {
        typeId: "minecraft:item", isValid: true, getComponent: () => ({ itemStack }),
        remove() { removed = true; },
      } });
      if (!removed) drops.push(itemStack);
    },
  };
  const block = {
    location: { x: 0, y: 20, z: 0 }, dimension, center() { return this.location; },
    above() {}, north() {}, south() {}, west() {}, east() {},
    get typeId() { return this.permutation?.typeId; },
    getComponent(name) {
      if (name === "minecraft:inventory") return { container: this.inventory };
      if (name === "minecraft:dynamic_properties") return this.properties;
    },
    setPermutation(next) {
      const changed = next.typeId !== this.typeId;
      this.permutation = next;
      if (!changed) return;
      // Native replacement discards state and drops every stack still present.
      this.inventory?.slots.filter(Boolean).forEach(item => dimension.spawnItem(item));
      const vanilla = this.typeId === "minecraft:furnace";
      this.inventory = new Inventory(vanilla ? 3 : 6);
      this.properties = vanilla || this.failType === this.typeId ? undefined : new Map();
      if (!vanilla) component.onPlace({ block: this });
    },
  };
  block.setPermutation(new Permutation(typeId));
  const tick = () => component.onTick({ block }, {
    params: blocks.find(b => b.description.identifier === block.typeId).components[id],
  });
  const bag = new Inventory(9);
  const player = {
    isValid: true, dimension, selectedSlotIndex: 1, getGameMode: () => "survival",
    getComponent: () => ({ container: bag }),
  };
  function upgrade(item) {
    bag.setItem(1, new ItemStack("better_smelters:" + item, 2));
    const event = { player, block, itemStack: bag.getItem(1), isFirstEvent: true };
    world.beforeEvents.playerInteractWithBlock.fire(event);
    assert.equal(event.cancel, true);
    return bag.getItem(1).amount;
  }
  return { block, world, tick, drops, upgrade, messages };
}

test("block tags use the native array and preserve each furnace's mining tool", () => {
  for (const { components, description, permutations } of blocks) {
    const tool = description.identifier === "better_smelters:oak_wood_furnace" ? "axe" : "pickaxe";
    assert.deepEqual(components["minecraft:tags"], [
      `minecraft:is_${tool}_item_destructible`, "better_smelters:furnace", "dorios:item",
    ], description.identifier);
    for (const group of [components, ...permutations.map(p => p.components)]) {
      assert(!Object.keys(group).some(key => key.startsWith("tag:")), description.identifier);
    }
  }
});

test("each diagonal item view shows one furnace opening and one side", () => {
  for (const { components, description } of blocks) {
    const placed = components["minecraft:material_instances"];
    const icon = components["minecraft:item_visual"].material_instances;
    assert.deepEqual(icon.up, placed.up);
    assert.deepEqual(icon.down, placed.down);
    for (const front of ["north", "south"]) {
      for (const side of ["east", "west"]) {
        assert.deepEqual(icon[front] ?? icon["*"], placed.north, description.identifier);
        assert.deepEqual(icon[side] ?? icon["*"], placed.east, description.identifier);
      }
    }
  }
});

test("all tiers use the same six slots, translated titles and both screen profiles", () => {
  const screen = json("RP/ui/data_driven_container_screen.json");
  const panel = json("RP/ui/better_smelters.json");
  const routes = screen.screen.modifications[0].value;
  assert.equal(screen.namespace, "data_driven_container");
  assert.equal(blocks.length, 11);
  assert.equal(routes.length, 22);
  assert.deepEqual(panel.furnace_slots.controls.map(control => {
    const [name, config] = Object.entries(control)[0];
    return [name.split("@")[0], config.collection_index];
  }), [["flame", 0], ["progress", 1], ["ingredient", 2], ["fuel", 3], ["output", 4], ["registration", 5]]);
  for (const { components, description } of blocks) {
    const { container, dynamic_properties } = components["minecraft:block_entity"];
    assert.equal(dynamic_properties, true);
    assert.equal(container.slot_count, 6);
    assert.equal(container.show_ui_on_interaction, true);
    assert.equal(container.title, "container." + description.identifier);
    for (const language of json("RP/texts/languages.json")) {
      assert(read("RP/texts/" + language + ".lang").includes(container.title + "="));
    }
    for (const mode of ["desktop", "pocket"]) {
      assert(routes.some(r => r.requires.includes("'" + container.title + "'") &&
        r.requires.includes("$" + mode + "_screen") && r.$screen_content === "better_smelters." + mode + "_panel"));
      assert(panel[mode + "_panel"]);
    }
  }
});

test("all tiers smelt with locked indicators and only drop real items", () => {
  for (const { description } of blocks) {
    const { block, tick, drops } = fixture(description.identifier);
    block.inventory.setItem(2, new ItemStack("minecraft:raw_iron", 20));
    block.inventory.setItem(3, new ItemStack("minecraft:coal", 4));
    for (let i = 0; i < 6; i++) tick();
    for (const slot of [0, 1, 5]) assert.equal(block.inventory.getItem(slot).lockMode, "slot");
    assert.equal(block.inventory.getItem(4).typeId, "minecraft:iron_ingot");
    assert.equal((block.inventory.getItem(2)?.amount ?? 0) + block.inventory.getItem(4).amount, 20);
    block.inventory.slots.filter(Boolean).forEach(item => block.dimension.spawnItem(item));
    assert(drops.every(item => item.typeId.startsWith("minecraft:")));
    assert(drops.some(item => item.typeId === "minecraft:iron_ingot"));
  }
});

test("unknown recipes animate in slot 5 and a blocked output consumes no fuel", () => {
  const { block, tick } = fixture();
  block.inventory.setItem(2, new ItemStack("example:unknown"));
  block.inventory.setItem(3, new ItemStack("minecraft:coal", 2));
  tick();
  assert.equal(block.inventory.getItem(5).typeId, "better_smelters:recipe_registration_0");
  block.inventory.setItem(2, new ItemStack("minecraft:raw_iron"));
  block.inventory.setItem(4, new ItemStack("minecraft:stone"));
  tick();
  assert.equal(block.inventory.getItem(5).typeId, "better_smelters:recipe_registration_idle");
  assert.equal(block.inventory.getItem(3).amount, 2);
  assert.equal(block.inventory.getItem(4).typeId, "minecraft:stone");
});

test("a misplaced stack is returned once when a display slot is repaired", () => {
  const { block, tick, drops } = fixture();
  const item = new ItemStack("minecraft:diamond", 5);
  block.inventory.setItem(0, item);
  tick();
  tick();
  assert.deepEqual(drops, [item]);
  assert.equal(block.inventory.getItem(0).typeId, "better_smelters:flame_0");
});

test("open state tracks multiple players and disconnects", () => {
  const { block, world } = fixture();
  for (const id of ["a", "b"]) world.afterEvents.blockContainerOpened.fire({ block, openSource: { entity: { id } } });
  world.afterEvents.blockContainerClosed.fire({ block, closeSource: { entity: { id: "a" } } });
  assert.equal(block.permutation.getState("better_smelters:ui_open"), true);
  world.afterEvents.playerLeave.fire({ playerId: "b" });
  assert.equal(block.permutation.getState("better_smelters:ui_open"), false);
});

test("vanilla to iron to gold retains items, orientation, fuel and progress without drops", () => {
  const { block, upgrade, drops, tick } = fixture("minecraft:furnace");
  block.setPermutation(block.permutation.withState("minecraft:cardinal_direction", "east"));
  block.inventory.setItem(0, Object.assign(new ItemStack("minecraft:raw_iron", 4), { nameTag: "Ore" }));
  block.inventory.setItem(1, new ItemStack("minecraft:coal", 2));
  block.inventory.setItem(2, new ItemStack("minecraft:iron_ingot", 3));
  assert.equal(upgrade("upgrade_to_iron"), 1);
  assert.equal(block.typeId, iron);
  tick();
  const items = block.inventory.slots.slice();
  const state = new Map(block.properties);
  assert.equal(state.get("better_smelters:progress"), 50);
  assert.equal(upgrade("iron_upgrade_to_gold"), 1);
  assert.equal(block.typeId, gold);
  assert.equal(block.permutation.getState("minecraft:cardinal_direction"), "east");
  assert.equal(block.inventory.getItem(2).nameTag, "Ore");
  assert.deepEqual(block.inventory.slots, items);
  assert.deepEqual(block.properties, state);
  assert.deepEqual(drops, []);
});

test("missing destination components restore the original furnace without charging", () => {
  const { block, upgrade, drops, messages } = fixture();
  block.inventory.setItem(3, new ItemStack("minecraft:coal", 12));
  block.failType = gold;
  assert.equal(upgrade("iron_upgrade_to_gold"), 2);
  assert.equal(block.typeId, iron);
  assert.equal(block.inventory.getItem(3).amount, 12);
  assert.equal(messages.length, 1);
  assert.deepEqual(drops, []);
});

test("adjacent automation isolates display, fuel, ingredient and output slots", () => {
  const { block, tick } = fixture();
  const source = fixture().block;
  const destination = fixture().block;
  const chest = fixture("minecraft:furnace").block;
  source.inventory.setItem(4, new ItemStack("minecraft:raw_iron", 3));
  chest.inventory.setItem(0, new ItemStack("minecraft:coal", 2));
  block.above = () => chest;
  block.east = () => source;
  block.west = () => destination;
  tick();
  assert.equal(block.inventory.getItem(2).amount, 3);
  assert.equal(block.inventory.getItem(3).amount, 1);
  assert.equal(source.inventory.getItem(4), undefined);
  assert.equal(source.inventory.getItem(0).typeId, "better_smelters:flame_0");
  tick();
  tick();
  assert.equal(destination.inventory.getItem(2).typeId, "minecraft:iron_ingot");
  assert.equal(destination.inventory.getItem(3), undefined);
  assert.equal(destination.inventory.getItem(0).typeId, "better_smelters:flame_0");
});
