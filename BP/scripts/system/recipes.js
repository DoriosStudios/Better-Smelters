import { ItemStack } from "@minecraft/server";
import { builtInRecipes } from "./recipes/builtIn.js";
import { getVanillaFurnaceRecipe } from "./recipes/discovery.js";

export { initializeRecipeProbe, getRecipeRegistrationFrame } from "./recipes/discovery.js";

// Runtime registrations can override a built-in recipe without changing the catalog.
const registeredRecipes = new Map();

export function getRecipe(item, block) {
  if (!item) return undefined;
  const id = item.typeId;
  const registered = registeredRecipes.get(id);
  if (registered) return registered;
  if (Object.prototype.hasOwnProperty.call(builtInRecipes, id)) return builtInRecipes[id];
  return getVanillaFurnaceRecipe(item, block);
}

export function registerRecipes(message) {
  try {
    const payload = JSON.parse(message);
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) return;

    for (const [inputId, data] of Object.entries(payload)) {
      if (!data || typeof data !== "object" || Array.isArray(data)) continue;
      if (!data.output || typeof data.output !== "string") continue;

      const amount = data.betterSmeltersAmount ?? 1;
      const recipe = { output: data.output, amount };
      try {
        const output = new ItemStack(recipe.output);
        if (!Number.isSafeInteger(amount) || amount < 1 || amount > output.maxAmount) continue;
      } catch {
        continue;
      }
      registeredRecipes.set(inputId, recipe);
    }
  } catch (err) {
    console.warn("[Better Smelters] Failed to parse furnace registration payload:", err);
  }
}
