// The crafting bench: every recipe, what it costs, and what it gives. Recipes that
// build something place it in the world; the rest go straight into the inventory.
// Pure data and pure functions, so node tests can craft with no browser.
import { STATS } from './config.js';
import { hasItems, takeItem } from './player.js';

export const RECIPES = [
  {
    id: 'campfire', name: 'Campfire', key: '1',
    cost: { wood: 5, stone: 3 },
    build: 'campfire',
    text: 'Warm light. Wolves keep their distance. Cook here.',
  },
  {
    id: 'torch', name: 'Torch', key: '2',
    cost: { wood: 2, glowcap: 1 },
    gives: { torch: true },
    text: 'A pocket of light that follows you through the night.',
  },
  {
    id: 'spear', name: 'Spear', key: '3',
    cost: { wood: 3, stone: 2 },
    gives: { spear: true },
    text: 'Long reach, heavy bite. Wolves think twice.',
  },
  {
    id: 'fence', name: 'Spike Fence', key: '4',
    cost: { wood: 4 },
    build: 'fence',
    text: 'Wolves must chew through it before they reach you.',
  },
  {
    id: 'shelter', name: 'Lean-to Shelter', key: '5',
    cost: { wood: 8, fiber: 4 },
    build: 'shelter',
    text: 'Sleep the night away. Heal, but miss the hunt.',
  },
  {
    id: 'meal', name: 'Cooked Meal', key: '6',
    cost: { berries: 2 },
    needsFire: true,
    gives: { meal: 1 },
    text: `+${STATS.mealFood} hunger. Needs a campfire nearby.`,
  },
  {
    id: 'cookmeat', name: 'Cooked Meat', key: '7',
    cost: { meat: 1 },
    needsFire: true,
    gives: { meal: 1 },
    text: `Wolf meat, roasted. +${STATS.meatFood} hunger. Needs a campfire.`,
  },
  {
    id: 'bandage', name: 'Bandage', key: '8',
    cost: { fiber: 2 },
    gives: { bandage: 1 },
    text: `+${STATS.bandageHeal} health when used. Press B to use one.`,
  },
];

export function recipeById(id) {
  return RECIPES.find((recipe) => recipe.id === id) ?? null;
}

export function recipeByKey(key) {
  return RECIPES.find((recipe) => recipe.key === key) ?? null;
}

/** Why a recipe cannot be crafted right now, or null when it can. */
export function craftBlockReason(player, recipe, nearFire) {
  if (recipe.needsFire && !nearFire) return 'Needs a campfire nearby';
  if (!hasItems(player, recipe.cost)) return 'Not enough materials';
  if (recipe.id === 'torch' && player.hasTorch) return 'Already carrying a torch';
  if (recipe.id === 'spear' && player.hasSpear) return 'Already carrying a spear';
  return null;
}

/** Pay the cost and apply the recipe. Returns false when it cannot be crafted. */
export function craft(player, recipe, nearFire) {
  if (craftBlockReason(player, recipe, nearFire) !== null) return false;
  for (const [item, count] of Object.entries(recipe.cost)) takeItem(player, item, count);
  if (recipe.gives) {
    if (recipe.gives.torch) player.hasTorch = true;
    if (recipe.gives.spear) player.hasSpear = true;
    if (recipe.gives.meal) player.inventory.meal += recipe.gives.meal;
    if (recipe.gives.bandage) player.inventory.bandage += recipe.gives.bandage;
  }
  return true;
}
