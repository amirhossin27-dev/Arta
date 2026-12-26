import { CATEGORY_LABEL, CUISINE_LABEL, MEAL_ORDER, RECIPES, RECIPE_BY_ID, TAG_LABEL, type Recipe } from '../data/recipes';
import { catalogItem, ingredientFrom } from './ingredientCatalog';
import { addNutrition, roundNutrition, ZERO, type Nutrition } from './nutrition';
import { guessCategory } from './shopping';
import type { AppData, MealType, OwnIngredient, OwnRecipe, PersonId } from './types';

/** Alles, was man im Formular ausfüllt. */
export type RecipeDraft = Omit<OwnRecipe, 'id' | 'updatedAt' | 'deleted' | 'createdBy' | 'createdAt' | 'editedBy'>;

export const MAX_OWN_RECIPES = 150;
export const MAX_RECIPE_NAME = 80;
export const MAX_INGREDIENTS = 40;
export const MAX_INGREDIENT_NAME = 60;
export const MAX_STEPS = 20;
export const MAX_STEP_TEXT = 600;
export const MAX_TIP = 300;
export const MAX_PORTIONS = 20;
export const MAX_MINUTES = 600;

export const RECIPE_EMOJIS = ['🍲', '🍝', '🍕', '🥘', '🍛', '🍜', '🍚', '🥗', '🌮', '🍔', '🥪', '🌯', '🧆', '🥟', '🍗', '🥩', '🐟', '🍤', '🥔', '🥦', '🍳', '🥞', '🧇', '🥣', '🥐', '🍞', '🍰', '🧁', '🍪', '🥧', '🍮', '🍓', '🥤', '🍿', '❤️'];

export function emptyDraft(meal: MealType = 'abend'): RecipeDraft {
  return { name: '', emoji: '🍲', meal, minutes: 30, portions: 2, tags: [], ingredients: [], steps: [] };
}

/** Startpunkt fürs Formular: ein eigenes Rezept so, wie es ist – oder ein mitgeliefertes als Kopie für zwei. */
export function draftFrom(recipe: Recipe): RecipeDraft {
  if (recipe.own) return cleanRecipe(recipe.own);
  const portions = 2;
  return cleanRecipe({
    ...recipe,
    portions,
    ingredients: recipe.ingredients.map((ing) => {
      const item = catalogItem(`z:${ing.key}`)!;
      // Gewürze stehen im Rezeptbuch immer ohne Menge.
      return ing.key === 'gewuerze' ? ingredientFrom(item, 0, 'nach Geschmack') : ingredientFrom(item, ing.qty * portions, ing.unit);
    }),
  });
}

const text = (x: unknown, max: number) => (typeof x === 'string' ? x.trim().slice(0, max).trim() : '');
const whole = (x: unknown, min: number, max: number, fallback: number) => (typeof x === 'number' && Number.isFinite(x) ? Math.min(max, Math.max(min, Math.round(x))) : fallback);
const amount = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x > 0 ? x : 0);
const list = <T>(x: readonly T[] | undefined): readonly T[] => (Array.isArray(x) ? x : []);

function cleanNutrition(n: Nutrition | undefined): Nutrition | undefined {
  if (!n || typeof n !== 'object') return undefined;
  return { kcal: amount(n.kcal), protein: amount(n.protein), carbs: amount(n.carbs), fat: amount(n.fat) };
}

/**
 * Bringt ein Rezept in Form: Leeres raus, zu Langes gekürzt, nur bekannte Werte. Läuft beim Speichern
 * und beim Anzeigen – ein Stand vom anderen Handy kann aus einer älteren oder neueren Arta-Version sein.
 */
export function cleanRecipe(r: RecipeDraft): RecipeDraft {
  const out: RecipeDraft = {
    name: text(r.name, MAX_RECIPE_NAME),
    emoji: text(r.emoji, 16) || '🍲',
    meal: MEAL_ORDER.includes(r.meal) ? r.meal : 'abend',
    minutes: whole(r.minutes, 1, MAX_MINUTES, 30),
    portions: whole(r.portions, 1, MAX_PORTIONS, 2),
    tags: [...new Set(list(r.tags))].filter((t) => t in TAG_LABEL),
    ingredients: list(r.ingredients)
      .filter((i) => i && typeof i === 'object' && text(i.name, MAX_INGREDIENT_NAME))
      .slice(0, MAX_INGREDIENTS)
      .map(cleanIngredient),
    steps: list(r.steps)
      .map((s) => text(s, MAX_STEP_TEXT))
      .filter(Boolean)
      .slice(0, MAX_STEPS),
  };
  if (r.category && r.category in CATEGORY_LABEL) out.category = r.category;
  if (r.cuisine && r.cuisine in CUISINE_LABEL) out.cuisine = r.cuisine;
  const tip = text(r.tip, MAX_TIP);
  if (tip) out.tip = tip;
  const nutrition = cleanNutrition(r.nutrition);
  if (nutrition) out.nutrition = nutrition;
  return out;
}

function cleanIngredient(i: OwnIngredient): OwnIngredient {
  const out: OwnIngredient = { name: text(i.name, MAX_INGREDIENT_NAME), qty: amount(i.qty), unit: text(i.unit, 20) || 'Stück' };
  if (typeof i.ref === 'string') out.ref = i.ref;
  const n = cleanNutrition(i.n);
  if (n) out.n = n;
  return out;
}

/** Zum Speichern reichen ein Name und eine Zutat oder ein Schritt. */
export function recipeReady(r: RecipeDraft): boolean {
  return !!r.name.trim() && (r.ingredients.length > 0 || r.steps.some((s) => s.trim()));
}

const person = (p: unknown, fallback: PersonId = 'a'): PersonId => (p === 'a' || p === 'b' ? p : fallback);

const converted = new WeakMap<OwnRecipe, Recipe>();

/** Ein eigenes Rezept in der Form der mitgelieferten – so funktionieren Karten, Filter und Einkaufsliste für alle gleich. */
export function toRecipe(own: OwnRecipe): Recipe {
  const hit = converted.get(own);
  if (hit) return hit;
  const clean = cleanRecipe(own);
  const { portions, ingredients, ...rest } = clean;
  const createdBy = person(own.createdBy);
  const part = 1 / portions;
  const recipe: Recipe = {
    ...rest,
    id: own.id,
    name: rest.name || 'Rezept ohne Namen',
    own: { ...clean, id: own.id, updatedAt: own.updatedAt, createdBy, createdAt: own.createdAt || own.updatedAt, editedBy: person(own.editedBy, createdBy) },
    ingredients: ingredients.map((ing) => {
      const item = catalogItem(ing.ref);
      const n = ing.n && { kcal: ing.n.kcal * part, protein: ing.n.protein * part, carbs: ing.n.carbs * part, fat: ing.n.fat * part };
      return {
        key: ing.ref ?? ing.name,
        qty: ing.qty / portions,
        unit: ing.unit,
        own: { name: ing.name, category: item?.category ?? guessCategory(ing.name), pantry: item?.pantry, diet: item?.diet, n },
      };
    }),
  };
  converted.set(own, recipe);
  return recipe;
}

const lists = new WeakMap<AppData['recipes'], Recipe[]>();

/** Eure Rezepte, das neueste zuerst. */
export function ownRecipes(d: Pick<AppData, 'recipes'>): Recipe[] {
  let out = lists.get(d.recipes);
  if (!out) {
    out = Object.values(d.recipes)
      .filter((r) => !r.deleted)
      .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0) || a.id.localeCompare(b.id))
      .map(toRecipe);
    lists.set(d.recipes, out);
  }
  return out;
}

/** Das ganze Rezeptbuch: erst eure, dann die von Arta. */
export function allRecipes(d: Pick<AppData, 'recipes'>): Recipe[] {
  return [...ownRecipes(d), ...RECIPES];
}

export function findRecipe(d: Pick<AppData, 'recipes'>, id: string): Recipe | undefined {
  const own = d.recipes[id];
  if (own) return own.deleted ? undefined : toRecipe(own);
  return Object.hasOwn(RECIPE_BY_ID, id) ? RECIPE_BY_ID[id] : undefined;
}

/** Als „vegan“ oder „vegetarisch“ markiert, aber eine Zutat passt nicht dazu? Gibt ihren Namen zurück. */
export function tagConflict(r: Pick<RecipeDraft, 'tags' | 'ingredients'>): string | undefined {
  const vegan = r.tags.includes('vegan');
  if (!vegan && !r.tags.includes('vegetarisch')) return undefined;
  return r.ingredients.find((ing) => {
    const diet = catalogItem(ing.ref)?.diet;
    return diet === 'fleisch' || diet === 'fisch' || (vegan && diet === 'vegetarisch');
  })?.name;
}

/** Nährwerte pro Portion, solange das Rezept noch im Formular steht. */
export function draftNutrition(r: RecipeDraft): Nutrition {
  if (r.nutrition) return r.nutrition;
  const sum = r.ingredients.reduce((s, ing) => (ing.n ? addNutrition(s, ing.n) : s), { ...ZERO });
  return roundNutrition({ kcal: sum.kcal / r.portions, protein: sum.protein / r.portions, carbs: sum.carbs / r.portions, fat: sum.fat / r.portions });
}

/** So viele Zutaten haben keine Kalorienangabe und fehlen deshalb in der Summe. */
export const uncounted = (ingredients: readonly OwnIngredient[]) => ingredients.filter((ing) => !ing.n).length;

export const missingText = (n: number) => (n === 1 ? 'Eine Zutat ohne Kalorienangabe ist nicht mitgerechnet.' : `${n} Zutaten ohne Kalorienangabe sind nicht mitgerechnet.`);

export const canAddRecipe = (d: Pick<AppData, 'recipes'>) => ownRecipes(d).length < MAX_OWN_RECIPES;

export const sameRecipe = (a: RecipeDraft, b: RecipeDraft) => JSON.stringify(cleanRecipe(a)) === JSON.stringify(cleanRecipe(b));

// ───── Angefangene Rezepte ─────

/**
 * Handys beenden Apps im Hintergrund, z. B. wenn man zwischendurch ein Rezept im Browser nachliest.
 * Was im Formular steht, liegt deshalb bis zum Speichern auf dem Gerät (nicht im Sync).
 */
const DRAFT_KEY = 'arta.recipeDraft.v1';

export interface StoredDraft {
  draft: RecipeDraft;
  /** Stand des Rezepts, auf dem die Änderungen aufbauen. */
  base: number;
}

function readDrafts(): Record<string, StoredDraft> {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(DRAFT_KEY) ?? '{}') as unknown;
    return raw && typeof raw === 'object' ? (raw as Record<string, StoredDraft>) : {};
  } catch {
    return {};
  }
}

export function loadDraft(key: string): StoredDraft | undefined {
  const hit = readDrafts()[key];
  return hit?.draft ? { draft: cleanRecipe(hit.draft), base: hit.base } : undefined;
}

/** Merkt sich den Stand im Formular – ohne `stored` wird er vergessen. */
export function keepDraft(key: string, stored?: StoredDraft) {
  try {
    const all = readDrafts();
    if (!stored && !all[key]) return;
    if (stored) all[key] = stored;
    else delete all[key];
    if (Object.keys(all).length) globalThis.localStorage?.setItem(DRAFT_KEY, JSON.stringify(all));
    else globalThis.localStorage?.removeItem(DRAFT_KEY);
  } catch {
    // Speicher voll oder gesperrt – dann gibt es eben keinen Entwurf.
  }
}

export function forgetDrafts() {
  try {
    globalThis.localStorage?.removeItem(DRAFT_KEY);
  } catch {
    // siehe oben
  }
}

export const recipesText = (n: number) => `${n} neue${n === 1 ? 's Rezept' : ' Rezepte'} 📖`;
