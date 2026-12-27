import { FOODS, type Food, type FoodGroup } from '../data/foods';
import { INGREDIENTS, type Diet, type Ingredient, type IngredientKey } from '../data/ingredients';
import { EXTRA_INGREDIENTS } from '../data/ingredientsExtra';
import { RECIPES } from '../data/recipes';
import { fold } from './cookbook';
import { formatCount, unitLabel } from './foods';
import { ZERO, type Nutrition } from './nutrition';
import { guessCategory } from './shopping';
import type { OwnIngredient, ShopCategory } from './types';

/**
 * Alle Zutaten zum Aussuchen für eigene Rezepte: die Zutatentabelle der mitgelieferten Rezepte,
 * ein paar Back- und Kochzutaten und alles aus der Lebensmittel-Liste, was dort noch fehlt.
 * `ref` ist der feste Name im Rezept: `z:` Zutatentabelle, `x:` Ergänzungen, `f:` Lebensmittel.
 */
export interface CatalogItem {
  ref: string;
  name: string;
  /** Darauf beziehen sich die Nährwerte (pro 100 g bzw. 100 ml). */
  base: 'g' | 'ml';
  per100: Nutrition;
  /** Gramm bzw. ml pro Einheit. */
  units: Record<string, number>;
  category: ShopCategory;
  pantry?: boolean;
  diet?: Diet;
}

/** „Einheit“ für Gewürze: ohne Menge und ohne Kalorien. */
export const TASTE = 'nach Geschmack';

/** Einheiten für Zutaten, die ihr selbst dazuschreibt. */
export const CUSTOM_UNITS = ['g', 'ml', 'Stück', 'EL', 'TL', 'Prise', 'Dose', 'Packung', 'Bund', TASTE];

const LIQUID: IngredientKey[] = ['milch', 'haferdrink', 'gemuesebruehe', 'kokosmilch', 'espresso'];

/** Übliche Dosen: so viel landet davon im Topf (bei Hülsenfrüchten, Mais und Thunfisch abgetropft). */
const CANS: Partial<Record<IngredientKey, number>> = {
  kokosmilch: 400,
  gehackteTomaten: 400,
  kichererbsen: 240,
  kidneybohnen: 250,
  schwarzeBohnen: 240,
  weisseBohnen: 250,
  linsenGekocht: 240,
  mais: 285,
  thunfisch: 130,
};

const ALIAS: Partial<Record<IngredientKey, string>> = {
  kraeuter: 'Petersilie Basilikum Koriander Schnittlauch Dill Minze Rosmarin Thymian',
  gewuerze: 'Gewürz Muskat Chiliflocken Knoblauchpulver',
  chili: 'Peperoni',
  fruehlingszwiebel: 'Lauchzwiebel',
  passierteTomaten: 'Passata',
  tomatenmark: 'Tomatenpaste',
  schweinefilet: 'Schweinefleisch',
  kakao: 'Kakaopulver',
  dinkelmehl: 'Mehl Vollkornmehl',
  gemuesebruehe: 'Brühe Fond Hühnerbrühe Rinderbrühe',
  sojajoghurt: 'Joghurt vegan',
};

/** Lebensmittel, die es (fast) genauso in der Zutatentabelle gibt – zweimal dasselbe hilft beim Suchen niemandem. */
const SAME: Record<string, IngredientKey> = {
  apfel: 'apfel',
  banane: 'banane',
  orange: 'orange',
  kiwi: 'kiwi',
  'beeren-tk': 'beeren',
  mango: 'mango',
  granatapfel: 'granatapfel',
  avocado: 'avocado',
  apfelmus: 'apfelmus',
  datteln: 'datteln',
  rosinen: 'rosinen',
  tomate: 'tomate',
  cherrytomaten: 'cherrytomaten',
  gurke: 'gurke',
  paprika: 'paprika',
  karotte: 'karotte',
  brokkoli: 'brokkoli',
  blumenkohl: 'blumenkohl',
  zucchini: 'zucchini',
  aubergine: 'aubergine',
  blattsalat: 'salat',
  rucola: 'rucola',
  champignons: 'champignons',
  zwiebel: 'zwiebel',
  knoblauch: 'knoblauch',
  mais: 'mais',
  erbsen: 'erbsen',
  'gruene-bohnen': 'grueneBohnen',
  lauch: 'lauch',
  staudensellerie: 'sellerie',
  radieschen: 'radieschen',
  kuerbis: 'kuerbis',
  oliven: 'oliven',
  vollkornbrot: 'vollkornbrot',
  vollkorntoast: 'vollkorntoast',
  vollkornbroetchen: 'broetchen',
  fladenbrot: 'pita',
  reiswaffeln: 'reiswaffeln',
  haferflocken: 'haferflocken',
  granola: 'granola',
  honig: 'honig',
  ahornsirup: 'ahornsirup',
  zucker: 'zucker',
  'reis-roh': 'reis',
  'nudeln-roh': 'nudeln',
  gnocchi: 'gnocchi',
  milch: 'milch',
  haferdrink: 'haferdrink',
  joghurt: 'joghurt',
  'griech-joghurt-2': 'griechJoghurt',
  skyr: 'skyr',
  magerquark: 'magerquark',
  huettenkaese: 'huettenkaese',
  sahne: 'sahne',
  schmand: 'schmand',
  reibekaese: 'reibekaese',
  mozzarella: 'mozzarella',
  'mozzarella-light': 'mozzarellaLight',
  feta: 'feta',
  parmesan: 'parmesan',
  halloumi: 'halloumi',
  'frischkaese-light': 'frischkaese',
  ei: 'ei',
  haehnchen: 'haehnchen',
  putenbrust: 'putenbrust',
  'rinderhack-mager': 'rinderhack',
  rindersteak: 'rindersteak',
  kochschinken: 'kochschinken',
  lachs: 'lachs',
  raeucherlachs: 'raeucherlachs',
  thunfisch: 'thunfisch',
  kabeljau: 'kabeljau',
  garnelen: 'garnelen',
  linsen: 'linsenGekocht',
  'rote-linsen': 'roteLinsen',
  kichererbsen: 'kichererbsen',
  kidneybohnen: 'kidneybohnen',
  'weisse-bohnen': 'weisseBohnen',
  edamame: 'edamame',
  tofu: 'tofu',
  hummus: 'hummus',
  mandeln: 'mandeln',
  walnuesse: 'walnuesse',
  cashews: 'cashews',
  erdnuesse: 'erdnuesse',
  kuerbiskerne: 'kuerbiskerne',
  chia: 'chia',
  sesam: 'sesam',
  olivenoel: 'olivenoel',
  rapsoel: 'rapsoel',
  butter: 'butter',
  pesto: 'pesto',
  senf: 'senf',
  sojasauce: 'sojasauce',
  zartbitter: 'zartbitter',
};

/** Fertig zubereitet und keine Zutat. */
const PREPARED = ['gemuesesticks', 'beilagensalat', 'muesli-milch', 'porridge', 'safranreis', 'tahdig', 'spiegelei', 'ruehrei', 'eis-stiel', 'aperol', 'cocktail'];

const VAGUE_UNITS = ['Portion', 'Teller', 'Schale', 'Schüssel', 'Box'];

const FOOD_DIET: Partial<Record<FoodGroup, Diet>> = { fleisch: 'fleisch', fisch: 'fisch', milch: 'vegetarisch' };
const PLANT_DRINKS = ['sojadrink', 'mandeldrink'];

const FOOD_SHELF: Record<FoodGroup, ShopCategory> = {
  obst: 'obst',
  gemuese: 'obst',
  brot: 'brot',
  fruehstueck: 'vorrat',
  beilagen: 'vorrat',
  milch: 'kuehl',
  fleisch: 'fleisch',
  fisch: 'fleisch',
  veggie: 'kuehl',
  nuesse: 'vorrat',
  fette: 'vorrat',
  suesses: 'vorrat',
  getraenke: 'getraenke',
  gerichte: 'sonstiges',
};

const macros = ({ kcal, protein, carbs, fat }: Nutrition): Nutrition => ({ kcal, protein, carbs, fat });

function fromFood(f: Food): CatalogItem {
  const guess = guessCategory(f.name);
  const [unit, grams] = f.portion;
  return {
    ref: `f:${f.id}`,
    name: f.name,
    base: f.ml || f.id === 'kokosmilch' ? 'ml' : 'g',
    per100: macros(f),
    units: VAGUE_UNITS.includes(unit) ? {} : { [unit]: grams },
    category: guess === 'sonstiges' ? FOOD_SHELF[f.group] : guess,
    diet: PLANT_DRINKS.includes(f.id) ? undefined : FOOD_DIET[f.group],
  };
}

interface Entry {
  item: CatalogItem;
  name: string;
  words: string[];
  all: string;
}

const ENTRIES: Entry[] = [];
const BY_REF = new Map<string, Entry>();

function add(item: CatalogItem, alias = '') {
  // Flüssiges misst man auch mit dem Löffel, Kokosmilch und Co. gibt es in Dosen.
  if (item.base === 'ml') item.units = { ...item.units, EL: item.units.EL ?? 15, TL: item.units.TL ?? 5 };
  const name = fold(item.name);
  const entry = { item, name, words: name.split(/[^a-z0-9]+/).filter(Boolean), all: fold(`${item.name} ${alias}`) };
  ENTRIES.push(entry);
  BY_REF.set(item.ref, entry);
}

for (const [key, ing] of Object.entries(INGREDIENTS) as [IngredientKey, Ingredient][]) {
  const same = FOODS.filter((f) => SAME[f.id] === key);
  const can = CANS[key];
  add(
    {
      ref: `z:${key}`,
      name: ing.name,
      base: LIQUID.includes(key) ? 'ml' : 'g',
      per100: macros(ing),
      units: { ...ing.units, ...(can ? { Dose: can } : {}) },
      category: ing.category,
      pantry: ing.pantry,
      diet: ing.diet,
    },
    [ALIAS[key], ...same.map((f) => `${f.name} ${f.alias ?? ''}`)].join(' '),
  );
}
for (const x of EXTRA_INGREDIENTS) {
  add(
    { ref: `x:${x.id}`, name: x.name, base: x.ml ? 'ml' : 'g', per100: macros(x), units: { ...x.units }, category: x.category, pantry: x.pantry, diet: x.diet },
    x.alias,
  );
}
for (const f of FOODS) {
  if (f.group === 'gerichte' || SAME[f.id] || PREPARED.includes(f.id)) continue;
  const item = fromFood(f);
  if (f.id === 'kokosmilch') item.units.Dose = 400;
  add(item, f.alias);
}

export function catalogItem(ref: string | undefined): CatalogItem | undefined {
  return ref ? BY_REF.get(ref)?.item : undefined;
}

/** Sucht über Name und andere Bezeichnungen. Genaue Treffer zuerst, die Zutatentabelle vor den Lebensmitteln. */
export function searchCatalog(query: string): CatalogItem[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return commonItems();
  const first = words[0];
  const hits: { entry: Entry; score: number }[] = [];
  for (const entry of ENTRIES) {
    if (!words.every((w) => entry.all.includes(w))) continue;
    const score = entry.words[0] === first ? 0 : entry.name.startsWith(first) ? 1 : entry.words.some((w) => w.startsWith(first)) ? 2 : entry.name.includes(first) ? 3 : 4;
    hits.push({ entry, score });
  }
  return hits
    .sort((a, b) => a.score - b.score || (a.score < 2 ? a.entry.words[0].localeCompare(b.entry.words[0]) : 0))
    .map((h) => h.entry.item);
}

/** Vorschläge, solange nichts in der Suche steht: was in vielen Rezepten vorkommt. */
export function commonItems(): CatalogItem[] {
  return COMMON.map((key) => BY_REF.get(`z:${key}`)!.item);
}

const COMMON: IngredientKey[] = ['zwiebel', 'knoblauch', 'tomate', 'paprika', 'karotte', 'kartoffeln', 'nudeln', 'reis', 'ei', 'milch', 'butter', 'reibekaese', 'haehnchen', 'olivenoel', 'gemuesebruehe', 'gewuerze'];

const isSpice = (item: CatalogItem) => !!item.pantry && item.per100.kcal === 0 && item.base === 'g';

/** Einheiten zur Auswahl – die gewohnteste zuerst. */
export function unitsOf(item: CatalogItem): string[] {
  const own = Object.keys(item.units);
  if (isSpice(item)) return [TASTE, ...own, 'Prise'];
  return [item.base, ...own];
}

/** Wie die mitgelieferten Rezepte die Zutat meistens verwenden, z. B. 125 g Nudeln pro Portion. */
let habits: Map<string, { qty: number; unit: string }> | undefined;

function habit(ref: string) {
  if (!habits) {
    const uses = new Map<string, { qty: number; unit: string }[]>();
    for (const r of RECIPES) for (const ing of r.ingredients) uses.set(`z:${ing.key}`, [...(uses.get(`z:${ing.key}`) ?? []), ing]);
    habits = new Map();
    for (const [key, list] of uses) {
      const count = (unit: string) => list.filter((u) => u.unit === unit).length;
      const unit = [...new Set(list.map((u) => u.unit))].sort((a, b) => count(b) - count(a))[0];
      const qtys = list.filter((u) => u.unit === unit).map((u) => u.qty).sort((a, b) => a - b);
      habits.set(key, { unit, qty: qtys[Math.floor(qtys.length / 2)] });
    }
  }
  return habits.get(ref);
}

const START = new Map(EXTRA_INGREDIENTS.filter((x) => x.start).map((x) => [`x:${x.id}`, x.start!]));

/** Damit startet eine frisch ausgesuchte Zutat – für so viele Portionen, wie das Rezept hat. */
export function startAmount(item: CatalogItem, portions: number): { qty: number; unit: string } {
  const extra = START.get(item.ref);
  if (extra) return { qty: niceQty((extra[0] / 2) * portions, extra[1]), unit: extra[1] };
  if (isSpice(item)) return { qty: 0, unit: TASTE };
  const usual = habit(item.ref);
  if (usual) return { qty: niceQty(usual.qty * portions, usual.unit), unit: usual.unit };
  const unit = Object.keys(item.units).find((u) => !(item.base === 'ml' && (u === 'EL' || u === 'TL')));
  if (unit) return { qty: 1, unit };
  return { qty: niceQty(100 * portions, item.base), unit: item.base };
}

const isMetric = (unit: string) => unit === 'g' || unit === 'ml';

function niceQty(qty: number, unit: string): number {
  if (isMetric(unit)) {
    const step = qty < 50 ? 5 : 10;
    return Math.max(step, Math.round(qty / step) * step);
  }
  return Math.max(0.5, Math.round(qty * 2) / 2);
}

/** Menge in einer anderen Einheit – krumme oder riesige Werte („26,7 EL“) werden zu 1. */
export function convertQty(item: CatalogItem, qty: number, from: string, to: string): number {
  if (to === TASTE) return 0;
  const grams = gramsOf(item, qty, from);
  const per = isMetric(to) ? 1 : item.units[to];
  if (!grams || !per) return isMetric(to) ? 100 : 1;
  const next = niceQty(grams / per, to);
  return isMetric(to) || next <= 10 ? next : 1;
}

function gramsOf(item: CatalogItem, qty: number, unit: string): number {
  return isMetric(unit) ? qty : qty * (item.units[unit] ?? 0);
}

const round3 = (n: number) => Math.round(n * 1000) / 1000;

/** Eine Zutat aus dem Katalog mit Menge und fertig ausgerechneten Nährwerten fürs Rezept. */
export function ingredientFrom(item: CatalogItem, qty: number, unit: string): OwnIngredient {
  const f = gramsOf(item, qty, unit) / 100;
  const { kcal, protein, carbs, fat } = item.per100;
  const n = unit === TASTE ? { ...ZERO } : { kcal: round3(kcal * f), protein: round3(protein * f), carbs: round3(carbs * f), fat: round3(fat * f) };
  return { ref: item.ref, name: item.name, qty: unit === TASTE ? 0 : qty, unit, n };
}

/** Plus/Minus: Gewohnte Schritte je nach Menge, nie bis auf 0. */
export function stepQty(qty: number, unit: string, dir: 1 | -1): number {
  const next = (step: number) => (dir > 0 ? Math.floor(qty / step + 1e-9) * step + step : Math.ceil(qty / step - 1e-9) * step - step);
  // Beim Runterzählen gilt an der Grenze der kleinere Schritt (2 Stück → 1½, 100 g → 90 g).
  const pick = (steps: [below: number, step: number][]) => steps.find(([below]) => (dir > 0 ? qty < below - 1e-9 : qty <= below + 1e-9))![1];
  const value = next(isMetric(unit) ? pick([[50, 5], [250, 10], [1000, 50], [Infinity, 100]]) : pick([[2, 0.5], [Infinity, 1]]));
  return value > 0 ? value : qty;
}

/** So steht die Menge im Rezept: „1½ EL“, „2 Dosen“, „1,2 kg“. */
export function amountText(qty: number, unit: string): string {
  if (unit === TASTE || !(qty > 0)) return TASTE;
  if (isMetric(unit)) {
    if (qty >= 1000) return `${(qty / 1000).toLocaleString('de-DE', { maximumFractionDigits: 2 })} ${unit === 'g' ? 'kg' : 'l'}`;
    return `${qty >= 10 ? Math.round(qty) : qty.toLocaleString('de-DE', { maximumFractionDigits: 1 })} ${unit}`;
  }
  const count = qty < 0.1 ? qty.toLocaleString('de-DE', { maximumSignificantDigits: 1 }) : formatCount(qty);
  return `${count} ${unitLabel(unit, qty)}`;
}

/** „1,5“, „250“ oder „1/2“ aus dem Mengenfeld – `undefined`, wenn das keine Menge ist. */
export function parseQty(text: string): number | undefined {
  const t = text.trim().replace(',', '.');
  const half = t.match(/^(\d+)\/(\d+)$/);
  const n = half ? Number(half[1]) / Number(half[2]) : /^\d*\.?\d+$|^\d+\.$/.test(t) ? Number(t) : NaN;
  return Number.isFinite(n) && n > 0 && n <= 20_000 ? Math.round(n * 1000) / 1000 : undefined;
}

export type NutritionText = Record<keyof Nutrition, string>;

/** Von Hand eingetippte Nährwerte (`12,5`) – was leer oder keine Zahl ist, zählt als 0. */
export const nutritionFromText = (t: NutritionText): Nutrition => ({
  kcal: Math.round(parseQty(t.kcal) ?? 0),
  protein: parseQty(t.protein) ?? 0,
  carbs: parseQty(t.carbs) ?? 0,
  fat: parseQty(t.fat) ?? 0,
});
