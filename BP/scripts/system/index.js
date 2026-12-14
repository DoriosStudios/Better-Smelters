import { system } from "@minecraft/server";
import { FURNACE_COMPONENT_ID, registerFuels } from "./config.js";
import { Furnace, initializeFurnaces, destroyFurnace } from "./furnace.js";
import { initializeRecipeProbe, registerRecipes } from "./recipes.js";
import { initializeUpgrades } from "./upgrades.js";
import { runAutomation } from "./automation.js";

initializeRecipeProbe();
initializeFurnaces();
initializeUpgrades();

system.beforeEvents.startup.subscribe(({ blockComponentRegistry }) => {
  blockComponentRegistry.registerCustomComponent(FURNACE_COMPONENT_ID, {
    onPlace({ block }) {
      Furnace.place(block);
    },

    onTick({ block }, { params }) {
      const furnace = new Furnace(block, params);
      if (!furnace.ready) return;
      runAutomation(block, furnace.inventory);
      furnace.tick();
    },

    onBreak({ block }) {
      Furnace.forget(block);
    },
  });
});

system.afterEvents.scriptEventReceive.subscribe(({ id, message, sourceEntity }) => {
  switch (id) {
    case "better_smelters:register_fuel":
      registerFuels(message);
      break;
    case "utilitycraft:register_furnace_recipe":
      registerRecipes(message);
      break;
    case "better_smelters:destroy_furnace":
      destroyFurnace(message, sourceEntity);
      break;
  }
});
