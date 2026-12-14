const burnableWoods = [
  "acacia", "birch", "cherry", "dark_oak", "jungle",
  "mangrove", "oak", "pale_oak", "poplar", "spruce",
];

const terracottaColors = [
  "white", "orange", "magenta", "light_blue", "yellow", "lime", "pink", "gray",
  "light_gray", "cyan", "purple", "blue", "brown", "green", "red", "black",
];

const metalEquipment = [
  "axe", "boots", "chestplate", "helmet", "hoe", "leggings",
  "nautilus_armor", "pickaxe", "shovel", "spear", "sword",
];

function vanillaRecipes(inputs, output) {
  return Object.fromEntries(inputs.map(input => [
    "minecraft:" + input,
    { output: "minecraft:" + output },
  ]));
}

/**
 * Built-in furnace recipes. Runtime registrations are stored separately.
 *
 * Each key represents an input item identifier, and its value specifies
 * the resulting output item. Each recipe cooks one input into one output.
 *
 * @constant
 * @type {Record<string, { output: string }>}
 */
export const builtInRecipes = {
  // Useful block recipes
  "minecraft:raw_iron_block": {
    output: "minecraft:iron_block"
  },
  "minecraft:raw_gold_block": {
    output: "minecraft:gold_block"
  },
  "minecraft:raw_copper_block": {
    output: "minecraft:copper_block"
  },
  // IS
  "ae2be:certus_quartz_dust": {
    output: "ae2be:silicon"
  },
  // Minecraft Vanilla
  "minecraft:porkchop": {
    output: "minecraft:cooked_porkchop"
  },
  "minecraft:beef": {
    output: "minecraft:cooked_beef"
  },
  "minecraft:chicken": {
    output: "minecraft:cooked_chicken"
  },
  "minecraft:cod": {
    output: "minecraft:cooked_cod"
  },
  "minecraft:salmon": {
    output: "minecraft:cooked_salmon"
  },
  "minecraft:potato": {
    output: "minecraft:baked_potato"
  },
  "minecraft:mutton": {
    output: "minecraft:cooked_mutton"
  },
  "minecraft:rabbit": {
    output: "minecraft:cooked_rabbit"
  },
  "minecraft:kelp": {
    output: "minecraft:dried_kelp"
  },
  "minecraft:raw_iron": {
    output: "minecraft:iron_ingot"
  },
  "minecraft:raw_gold": {
    output: "minecraft:gold_ingot"
  },
  "minecraft:raw_copper": {
    output: "minecraft:copper_ingot"
  },
  "minecraft:copper_ore": {
    output: "minecraft:copper_ingot"
  },
  "minecraft:iron_ore": {
    output: "minecraft:iron_ingot"
  },
  "minecraft:gold_ore": {
    output: "minecraft:gold_ingot"
  },
  "minecraft:diamond_ore": {
    output: "minecraft:diamond"
  },
  "minecraft:lapis_ore": {
    output: "minecraft:lapis_lazuli"
  },
  "minecraft:redstone_ore": {
    output: "minecraft:redstone"
  },
  "minecraft:coal_ore": {
    output: "minecraft:coal"
  },
  "minecraft:emerald_ore": {
    output: "minecraft:emerald"
  },
  "minecraft:deepslate_copper_ore": {
    output: "minecraft:copper_ingot"
  },
  "minecraft:deepslate_iron_ore": {
    output: "minecraft:iron_ingot"
  },
  "minecraft:deepslate_gold_ore": {
    output: "minecraft:gold_ingot"
  },
  "minecraft:deepslate_diamond_ore": {
    output: "minecraft:diamond"
  },
  "minecraft:deepslate_lapis_ore": {
    output: "minecraft:lapis_lazuli"
  },
  "minecraft:deepslate_redstone_ore": {
    output: "minecraft:redstone"
  },
  "minecraft:deepslate_coal_ore": {
    output: "minecraft:coal"
  },
  "minecraft:deepslate_emerald_ore": {
    output: "minecraft:emerald"
  },
  "minecraft:quartz_ore": {
    output: "minecraft:quartz"
  },
  "minecraft:ancient_debris": {
    output: "minecraft:netherite_scrap"
  },
  "minecraft:nether_gold_ore": {
    output: "minecraft:gold_ingot"
  },
  "minecraft:sand": {
    output: "minecraft:glass"
  },
  "minecraft:red_sand": {
    output: "minecraft:glass"
  },
  "minecraft:cobblestone": {
    output: "minecraft:stone"
  },
  "minecraft:sandstone": {
    output: "minecraft:smooth_sandstone"
  },
  "minecraft:red_sandstone": {
    output: "minecraft:smooth_red_sandstone"
  },
  "minecraft:stone": {
    output: "minecraft:smooth_stone"
  },
  "minecraft:quartz_block": {
    output: "minecraft:smooth_quartz"
  },
  "minecraft:clay_ball": {
    output: "minecraft:brick"
  },
  "minecraft:netherrack": {
    output: "minecraft:netherbrick"
  },
  "minecraft:nether_brick": {
    output: "minecraft:cracked_nether_bricks"
  },
  "minecraft:basalt": {
    output: "minecraft:smooth_basalt"
  },
  "minecraft:clay": {
    output: "minecraft:hardened_clay"
  },
  "minecraft:stone_bricks": {
    output: "minecraft:cracked_stone_bricks"
  },
  "minecraft:polished_blackstone_bricks": {
    output: "minecraft:cracked_polished_blackstone_bricks"
  },
  "minecraft:cobbled_deepslate": {
    output: "minecraft:deepslate"
  },
  "minecraft:deepslate_bricks": {
    output: "minecraft:cracked_deepslate_bricks"
  },
  "minecraft:deepslate_tiles": {
    output: "minecraft:cracked_deepslate_tiles"
  },
  "minecraft:wet_sponge": {
    output: "minecraft:sponge"
  },
  "minecraft:resin_clump": {
    output: "minecraft:resin_brick"
  },
  "minecraft:cactus": {
    output: "minecraft:green_dye"
  },
  "minecraft:chorus_fruit": {
    output: "minecraft:popped_chorus_fruit"
  },
  "minecraft:sea_pickle": {
    output: "minecraft:lime_dye"
  },

  // Vanilla charcoal recipes for burnable logs and wood blocks.
  ...vanillaRecipes(burnableWoods.flatMap(wood => [
    wood + "_log", "stripped_" + wood + "_log",
    wood + "_wood", "stripped_" + wood + "_wood",
  ]), "charcoal"),
  ...vanillaRecipes(["wood"], "charcoal"),

  ...vanillaRecipes([
    "acacia_leaves", "azalea_leaves", "azalea_leaves_flowered", "birch_leaves",
    "cherry_leaves", "dark_oak_leaves", "jungle_leaves", "mangrove_leaves",
    "oak_leaves", "orange_poplar_leaves", "pale_oak_leaves", "red_poplar_leaves",
    "spruce_leaves", "yellow_poplar_leaves",
  ], "leaf_litter"),

  ...Object.fromEntries(terracottaColors.map(color => [
    "minecraft:" + color + "_terracotta",
    { output: "minecraft:" + (color === "light_gray" ? "silver" : color) + "_glazed_terracotta" },
  ])),

  // Vanilla equipment recycling. Gold equipment IDs use the "golden" prefix.
  ...vanillaRecipes([
    ...metalEquipment.map(piece => "iron_" + piece),
    "iron_horse_armor", "chainmail_boots", "chainmail_chestplate",
    "chainmail_helmet", "chainmail_leggings",
  ], "iron_nugget"),
  ...vanillaRecipes([
    ...metalEquipment.map(piece => "golden_" + piece), "golden_horse_armor",
  ], "gold_nugget"),
  ...vanillaRecipes([
    ...metalEquipment.map(piece => "copper_" + piece), "copper_horse_armor",
  ], "copper_nugget"),
};
