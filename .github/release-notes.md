# Better Smelters v1.5.6

This update lets Better Smelters learn recipes from the vanilla furnace, expands built-in smelting recipes, and improves Shift-click behavior in furnace inventories.

## HIGHLIGHTS

- Added a recipe registration indicator beside the fuel slot.
- Improved furnace slot order so Shift-click prioritizes the ingredient slot.
- Learned recipes use Better Smelters processing after the first successful vanilla furnace test.

## RECIPES

- **Better Smelters Furnaces**
    - Added automatic discovery of recipes that are missing from the built-in list. A temporary vanilla furnace verifies the output and yield before Better Smelters uses the recipe.
    - Expanded built-in recipes for red sand, wet sponges, resin clumps, charcoal, leaf litter, glazed terracotta, and recycling metal equipment.
    - Corrected the smelting results for quartz blocks, stone bricks, and cobbled deepslate.

## UI/UX

- The recipe registration indicator shows progress once the vanilla furnace starts smelting and signals when the ingredient is rejected.
- Moved the ingredient slot before the fuel slot in inventory order and added migration for the contents of existing furnaces.
- Updated Portuguese furnace and upgrade names.

## THIRD-PARTY / INTEGRATION

- Recipes sent through `utilitycraft:register_furnace_recipe` can set `betterSmeltersAmount` to specify a Better Smelters output count independently of the UtilityCraft recipe yield. The default is one output per input.

Contributors: @Kauziin
