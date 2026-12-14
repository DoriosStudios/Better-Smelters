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
  if (Object.prototype.hasOwnProperty.call(builtInRecipes, id)) {
    const recipe = builtInRecipes[id];
    // Crafting clones this template before changing the stack size.
    try {
      recipe.stack ??= new ItemStack(recipe.output);
      return recipe;
    } catch { return; }
  }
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
      try {
        const output = new ItemStack(data.output);
        if (!Number.isSafeInteger(amount) || amount < 1 || amount > output.maxAmount) continue;
        registeredRecipes.set(inputId, { stack: output, amount });
      } catch {
        continue;
      }
    }
  } catch (err) {
    console.warn("[Better Smelters] Failed to parse furnace registration payload:", err);
  }
}
