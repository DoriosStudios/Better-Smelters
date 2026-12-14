# Better Smelters v1.5.6

All 11 furnaces now store their inventories and smelting progress directly in the block. This update also expands built-in recipes and lets Better Smelters learn recipes from the vanilla furnace.

> [!WARNING]
> Requires Minecraft Bedrock 26.70 or later. Back up your world and empty and remove existing Better Smelters furnaces before updating. Old furnace inventories and progress will not transfer.

## HIGHLIGHTS

- Added a recipe registration indicator around the ingredient slot.
- Improved furnace slot order so Shift-click prioritizes the ingredient slot.
- Learned recipes use Better Smelters processing after the first successful vanilla furnace test.

## BLOCKS

- **Better Smelters Furnaces**
    - Open and mine furnaces directly without sneaking to target the block.
    - Upgrading a Better Smelters furnace preserves its items, remaining fuel, smelting progress, and facing direction.

## RECIPES

- **Better Smelters Furnaces**
    - Added automatic discovery of recipes that are missing from the built-in list. A temporary vanilla furnace verifies the output and yield before Better Smelters uses the recipe.
    - Furnaces testing the same ingredient share a single check. Recipe discovery runs only when needed and verifies the temporary furnace before removing it.
    - Expanded built-in recipes for red sand, wet sponges, resin clumps, charcoal, leaf litter, glazed terracotta, and recycling metal equipment.
    - Corrected the smelting results for quartz blocks, stone bricks, and cobbled deepslate.

## UI/UX

- Furnace inventory icons now show the front opening and the side of each furnace.
- The recipe registration indicator shows progress once the vanilla furnace starts smelting and signals when the ingredient is rejected.
- Moved the ingredient slot before the fuel slot in inventory order.
- Moved the furnace interface to the native block container screen for both Classic and Pocket layouts.
- Updated Portuguese furnace and upgrade names.

## THIRD-PARTY / INTEGRATION

- Recipes sent through `utilitycraft:register_furnace_recipe` can set `betterSmeltersAmount` to specify a Better Smelters output count independently of the UtilityCraft recipe yield. The default is one output per input.

Contributors: @Kauziin

---

# Better Smelters v1.5.5

This update improves furnace interaction with dedicated selection outlines and preserves furnace upgrades when interacting with their inventories.

## UI/UX

- All 11 furnace tiers now show a selection outline while targeted by a standing player. Sneaking selects the block for mining.
- Furnace upgrades work when interacting with either the block or its inventory entity.
- Hitting a furnace shows a "Sneak to Mine" reminder in the action bar.

## BUG FIXES

- Kept furnace interaction boxes within their owning blocks and restored normal selection when chunks reload.
- Furnace inventories no longer despawn merely because their interaction box touches neighboring air.

---

# Better Smelters v1.5.4

This maintenance update improves stability and performance across Better Smelters.

## CHANGED
- Made minor optimizations across the add-on.

## FIXED
- Fixed several bugs affecting the add-on.

---

# Better Smelters v1.5.3

This release restores the complete upgrade path for Better Smelters furnaces.

## HIGHLIGHTS
- Restored the complete furnace upgrade path beyond the initial Copper and Iron tiers.

## FIXED
- Restored upgrade-item interactions on custom furnaces, allowing every upgrade after the initial Vanilla Furnace tier to work again.

---

# Better Smelters v1.5.2

This update streamlines Better Smelters' texture assets while preserving the distinct active furnace fronts.

## HIGHLIGHTS
- Simplified the texture layout shared by every furnace tier.
- Preserved separate active-state front textures for clear processing feedback.
- Removed duplicated side and active-state texture assets.

## CHANGED
- Consolidated each furnace tier into one shared texture folder, with only the front face retaining a separate active-state texture.
- Consolidated the identical south, east, and west faces into one shared side texture per furnace tier.
- Removed duplicated active-state and lateral textures and simplified furnace texture identifiers.

---

# Better Smelters v1.5.1

## COMPATIBILITY
- Removed bundled recipes for third-party content; those integrations can now register their own recipes through the shared runtime registry.
- Replaced the Better Smelters-specific furnace recipe event with the shared `utilitycraft:register_furnace_recipe` registry.
- Better Smelters now receives furnace recipes registered by UtilityCraft and compatible addons while preserving its own fuel costs and 1:1 processing behavior.

---

# Better Smelters v1.5.0

This update reworks furnace behavior, improves visuals and interfaces, expands localization, and introduces native automation compatibility with UtilityCraft Item Pipes and other compatible addons.

## HIGHLIGHTS
- Reworked all Better Smelters furnaces with safer and more efficient processing.
- Added native face-aware item automation.
- Added full UtilityCraft Item Pipe compatibility.
- Reworked furnace textures, active states, progress displays, and UI behavior.
- Added Spanish and Portuguese translations.

---

## BLOCKS
### Furnaces
- Reworked the appearance and behavior of all 11 furnace tiers.
- Furnaces now use full-block models.
- Added dedicated textures for every block face in both active and inactive states.
- Furnaces now adjust their processing interval while their interface is open.
- Improved active-state light and texture handling.

## AUTOMATION
- Automatic furnace transfers retain their traditional layout:
  - The top face pulls fuel.
  - The left face pulls smelting inputs.
  - The right face pushes smelted outputs.
- Compatible item-transfer systems receive a broader static face-aware I/O configuration:
  - The top and bottom faces accept fuel.
  - The four horizontal faces accept smelting inputs.
  - All six faces expose the output slot.
- Automated transfers now respect the source and destination faces of compatible containers.
- Added compatibility with UtilityCraft Item Pipes and other supported item-transfer systems.
- Existing furnaces automatically receive the new automation behavior when their world is loaded.
- Neighboring item networks now refresh their visual connections automatically when a furnace is broken.
- Breaking a furnace only drops its fuel, input, and output slots; UI-only flame and progress items are never dropped.

## PERFORMANCE
- Added separate processing intervals for open and closed furnace interfaces.
- Closed furnaces now use a slower tick interval to reduce unnecessary work.
- The Nether Star Furnace retains a faster closed processing interval.
- Reworked elapsed-time scaling so furnace speed, fuel consumption, particle chances, and Oak Furnace failure chance remain consistent across tick intervals.
- Improved output-capacity checks and batch processing when enough progress and inventory space are available.

## RECIPES AND FUELS
- Corrected furnace upgrade recipes and their furnace/ingredient requirements.
- Removed duplicated and outdated smelting entries.
- Removed obsolete recipes tied to unrelated third-party content.
- Improved compatibility with custom recipes and fuels provided by other addons.
- Corrected the Lava Bucket fuel value to `100000` and preserved the empty Bucket after consumption.

## UI/UX
- Expanded the furnace progress arrow from 17 to 23 visual stages.
- Updated progress textures.
- Improved flame and progress-slot rendering.
- Increased the floating-slot rendering area while preserving the intended size of UI-only elements.
- Fixed upgraded furnaces retaining the previous furnace name.
- Added Better Smelters attribution to furnace and upgrade item names.
- Added dedicated creative inventory groups for furnaces and upgrades.

## LOCALIZATION
- Updated English translations.
- Added translations for:
  - Spanish (Spain)
  - Spanish (Mexico)
  - Portuguese (Brazil)
  - Portuguese (Portugal)

## BUG FIXES
- Fixed upgraded furnaces displaying their old label.
- Fixed invalid and outdated upgrade recipes.
- Fixed the Lava Bucket using an incorrect fuel value.
- Fixed UI items being exposed to compatible inventory automation.
- Fixed furnace contents and UI elements being handled incorrectly when the block was destroyed.
- Fixed UtilityCraft Item Pipes retaining their visual connection after a furnace was broken.
