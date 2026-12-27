import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RECIPES, RECIPE_BY_ID } from '../../data/recipes';
import { filterRecipes, NO_FILTER } from '../cookbook';
import { liveSummary } from '../live';
import { recipeNutrition } from '../nutrition';
import {
  amountText,
  catalogItem,
  commonItems,
  convertQty,
  ingredientFrom,
  nutritionFromText,
  parseQty,
  searchCatalog,
  startAmount,
  stepQty,
  TASTE,
  unitsOf,
} from '../ingredientCatalog';
import {
  allRecipes,
  cleanRecipe,
  draftFrom,
  emptyDraft,
  findRecipe,
  keepDraft,
  loadDraft,
  MAX_OWN_RECIPES,
  recipeReady,
  tagConflict,
  toRecipe,
  type RecipeDraft,
} from '../ownRecipes';
import { recipeToShopping } from '../shopping';
import { actions, commitData, emptyData, getData, getDevice, normalizeData } from '../store';
import { buildPayload, mergeData } from '../sync';
import { summarize } from '../syncFlow';
import type { OwnRecipe } from '../types';

const z = (key: string, qty: number, unit: string) => ingredientFrom(catalogItem(`z:${key}`)!, qty, unit);

const soup: RecipeDraft = {
  ...emptyDraft(),
  name: 'Rote-Linsen-Suppe',
  emoji: '🍲',
  meal: 'abend',
  minutes: 35,
  portions: 4,
  category: 'suppe',
  tags: ['vegan'],
  ingredients: [
    z('roteLinsen', 250, 'g'),
    z('karotte', 3, 'Stück'),
    z('zwiebel', 1, 'Stück'),
    z('kokosmilch', 400, 'ml'),
    z('tomatenmark', 2, 'EL'),
    z('gemuesebruehe', 1000, 'ml'),
    z('olivenoel', 1, 'EL'),
    { name: 'Omas Gewürzmischung', qty: 1, unit: 'TL' },
  ],
  steps: ['Zwiebel und Karotten anschwitzen.', 'Mit Brühe 20 Minuten köcheln.'],
  tip: 'Mit Zitrone servieren.',
};

function own(changes: Partial<OwnRecipe> = {}): OwnRecipe {
  return { ...soup, id: 'suppe', createdBy: 'a', createdAt: 1000, editedBy: 'a', updatedAt: 1000, ...changes };
}

beforeEach(() => commitData(emptyData()));

describe('Eigene Rezepte: Nährwerte', () => {
  it('rechnet aus den Zutaten die Werte pro Portion', () => {
    expect(recipeNutrition(toRecipe(own()))).toEqual({ kcal: 365, protein: 17, carbs: 42, fat: 12 });
  });

  it('halbiert sich, wenn dieselben Zutaten für doppelt so viele Portionen reichen', () => {
    expect(recipeNutrition(toRecipe(own({ portions: 8 }))).kcal).toBe(180);
  });

  it('nimmt selbst eingetragene Werte unverändert', () => {
    const nutrition = { kcal: 512, protein: 21, carbs: 60, fat: 18 };
    expect(recipeNutrition(toRecipe(own({ nutrition })))).toEqual(nutrition);
  });

  it('rechnet nach einer Änderung neu, auch bei gleicher ID', () => {
    const before = recipeNutrition(toRecipe(own())).kcal;
    const after = recipeNutrition(toRecipe(own({ ingredients: soup.ingredients.slice(0, 1) }))).kcal;
    expect(after).toBeLessThan(before);
  });

  it('zählt eigene Zutaten mit, wenn kcal dabeistehen', () => {
    const r = own({ portions: 1, ingredients: [{ name: 'Omas Soße', qty: 1, unit: 'Glas', n: { kcal: 200, protein: 0, carbs: 0, fat: 0 } }] });
    expect(recipeNutrition(toRecipe(r)).kcal).toBe(200);
  });
});

describe('Eigene Rezepte: Zutaten-Katalog', () => {
  it('findet Zutaten aus der Tabelle vor denen aus der Lebensmittel-Liste', () => {
    const names = searchCatalog('kokos').map((c) => c.name);
    expect(names).toEqual(['Kokosmilch (light)', 'Kokosmilch', 'Kokosöl', 'Kokosraspeln']);
  });

  it('kennt andere Namen und Schreibweisen', () => {
    expect(searchCatalog('Möhre').map((c) => c.name)).toContain('Karotten');
    expect(searchCatalog('kaese').length).toBeGreaterThan(3);
    expect(searchCatalog('Mehl').map((c) => c.name)).toContain('Weizenmehl');
  });

  it('zeigt fast gleiche Einträge nicht doppelt, echte Unterschiede schon', () => {
    const names = searchCatalog('zwiebel').map((c) => c.name);
    expect(names).toContain('Zwiebeln');
    expect(names).not.toContain('Zwiebel');
    expect(searchCatalog('naturjoghurt').map((c) => c.name)).toEqual(expect.arrayContaining(['Naturjoghurt (1,5 %)', 'Naturjoghurt (3,5 %)']));
  });

  it('bietet nur Zutaten an, keine fertigen Gerichte', () => {
    expect(searchCatalog('Cheeseburger')).toEqual([]);
    expect(searchCatalog('rührei')).toEqual([]);
  });

  it('kennt zu jeder Zutat Einheiten und eine sinnvolle Startmenge', () => {
    const coconut = catalogItem('z:kokosmilch')!;
    expect(unitsOf(coconut)).toEqual(expect.arrayContaining(['ml', 'Dose']));
    expect(startAmount(coconut, 4).unit).toBe('ml');
    for (const item of commonItems()) {
      const { qty, unit } = startAmount(item, 2);
      expect(unit === TASTE ? qty === 0 : qty > 0, item.name).toBe(true);
      expect(unitsOf(item), item.name).toContain(unit);
      if (unit !== TASTE) expect(Number.isFinite(ingredientFrom(item, qty, unit).n!.kcal), item.name).toBe(true);
    }
  });

  it('rechnet Mengen in andere Einheiten um, ohne krumme Werte', () => {
    const coconut = catalogItem('z:kokosmilch')!;
    expect(convertQty(coconut, 400, 'ml', 'Dose')).toBe(1);
    expect(convertQty(coconut, 2, 'Dose', 'ml')).toBe(800);
    expect(convertQty(coconut, 400, 'ml', 'EL')).toBe(1);
    expect(convertQty(coconut, 30, 'ml', 'EL')).toBe(2);
    expect(convertQty(catalogItem('z:gewuerze')!, 0, TASTE, 'TL')).toBe(1);
  });

  it('verweist nur auf Lebensmittel, die es gibt', () => {
    const refs = searchCatalog('e').map((c) => c.ref);
    expect(new Set(refs).size).toBe(refs.length);
    expect(refs.length).toBeGreaterThan(200);
    expect(refs).not.toContain('f:zwiebel');
  });

  it('schreibt Mengen lesbar', () => {
    expect(amountText(250, 'g')).toBe('250 g');
    expect(amountText(1000, 'ml')).toBe('1 l');
    expect(amountText(72, 'g')).toBe('72 g');
    expect(amountText(1.5, 'EL')).toBe('1½ EL');
    expect(amountText(2, 'Dose')).toBe('2 Dosen');
    expect(amountText(0, TASTE)).toBe('nach Geschmack');
  });

  it('versteht Komma und Punkt und lehnt Unsinn ab', () => {
    expect(parseQty('1,5')).toBe(1.5);
    expect(parseQty('250')).toBe(250);
    expect(parseQty('')).toBeUndefined();
    expect(parseQty('0')).toBeUndefined();
    expect(parseQty('abc')).toBeUndefined();
  });

  it('liest Nährwerte mit Komma, wie sie die deutsche Tastatur liefert', () => {
    expect(nutritionFromText({ kcal: '300', protein: '12,5', carbs: '30,2', fat: '' })).toEqual({ kcal: 300, protein: 12.5, carbs: 30.2, fat: 0 });
  });

  it('zählt Mengen in passenden Schritten', () => {
    expect(stepQty(1, 'Stück', 1)).toBe(1.5);
    expect(stepQty(2, 'Stück', 1)).toBe(3);
    expect(stepQty(0.5, 'Stück', -1)).toBe(0.5);
    expect(stepQty(100, 'g', 1)).toBe(110);
    expect(stepQty(400, 'ml', 1)).toBe(450);
    expect(stepQty(400, 'ml', -1)).toBe(350);
    expect(stepQty(5, 'g', -1)).toBe(5);
  });
});

describe('Eigene Rezepte: Rezeptbuch', () => {
  it('stehen vor den Rezepten von Arta, das neueste zuerst', () => {
    const d = emptyData();
    d.recipes = { alt: own({ id: 'alt', createdAt: 1 }), neu: own({ id: 'neu', createdAt: 2 }), weg: own({ id: 'weg', deleted: true }) };
    const list = allRecipes(d);
    expect(list.slice(0, 2).map((r) => r.id)).toEqual(['neu', 'alt']);
    expect(list).toHaveLength(RECIPES.length + 2);
    expect(findRecipe(d, 'neu')?.name).toBe('Rote-Linsen-Suppe');
    expect(findRecipe(d, 'weg')).toBeUndefined();
    expect(findRecipe(d, 'overnight-oats')).toBe(RECIPE_BY_ID['overnight-oats']);
  });

  it('lassen sich filtern und durchsuchen', () => {
    const d = emptyData();
    d.recipes = { suppe: own() };
    const list = allRecipes(d);
    const ids = (f: Partial<typeof NO_FILTER>) => filterRecipes(list, { ...NO_FILTER, ...f }).map((r) => r.id);
    expect(ids({ meal: 'unsere' })).toEqual(['suppe']);
    expect(ids({ query: 'gewürzmischung' })).toEqual(['suppe']);
    expect(ids({ category: 'suppe' })).toContain('suppe');
    expect(ids({ cuisine: 'indisch' })).not.toContain('suppe');
    expect(ids({ focus: 'vegan' })).toContain('suppe');
    expect(ids({ focus: 'fleisch' })).not.toContain('suppe');
  });

  it('gelten nur mit gesetzter Eigenschaft als vegan – Arta rät nicht', () => {
    const d = emptyData();
    d.recipes = { suppe: own({ tags: [] }) };
    expect(filterRecipes(allRecipes(d), { ...NO_FILTER, meal: 'unsere', focus: 'vegan' })).toEqual([]);
    expect(filterRecipes(allRecipes(d), { ...NO_FILTER, meal: 'unsere', focus: 'vegetarisch' })).toEqual([]);
  });

  it('warnt, wenn Zutaten nicht zur Eigenschaft passen', () => {
    expect(tagConflict(soup)).toBeUndefined();
    expect(tagConflict({ ...soup, ingredients: [...soup.ingredients, z('haehnchen', 200, 'g')] })).toBe('Hähnchenbrust');
    expect(tagConflict({ ...soup, ingredients: [z('joghurt', 200, 'g')] })).toBe('Naturjoghurt (1,5 %)');
    expect(tagConflict({ ...soup, tags: ['vegetarisch'], ingredients: [z('joghurt', 200, 'g')] })).toBeUndefined();
  });

  it('landen ohne Grundzutaten auf der Einkaufsliste', () => {
    const items = recipeToShopping(toRecipe(own({ ingredients: [...soup.ingredients, z('kichererbsen', 2, 'Dose')] })), 4);
    expect(items.find((i) => i.name === 'Rote Linsen')).toMatchObject({ qty: 250, unit: 'g', category: 'vorrat' });
    expect(items.find((i) => i.name === 'Kichererbsen (Dose)')).toMatchObject({ qty: 2, unit: 'Dose' });
    expect(items.map((i) => i.name)).toContain('Omas Gewürzmischung');
    expect(items.map((i) => i.name)).not.toContain('Olivenöl');
  });

  it('passen ein Rezept von Arta an, ohne das Original zu ändern', () => {
    const oats = RECIPE_BY_ID['overnight-oats'];
    const before = JSON.stringify(oats);
    const draft = draftFrom(oats);
    expect(draft.portions).toBe(2);
    expect(draft.ingredients[0]).toMatchObject({ name: 'Haferflocken', qty: 100, unit: 'g', ref: 'z:haferflocken' });
    draft.steps.push('Genießen');
    draft.ingredients.pop();
    expect(JSON.stringify(oats)).toBe(before);
  });

  it('übernehmen bei jeder Kopie die Nährwerte des Originals', () => {
    for (const r of RECIPES) {
      const copy = toRecipe({ ...own(), ...draftFrom(r) });
      expect(recipeNutrition(copy), r.id).toEqual(recipeNutrition(r));
    }
  });
});

describe('Eigene Rezepte: speichern', () => {
  it('räumt Leeres weg und kürzt zu Langes', () => {
    const c = cleanRecipe({ ...soup, name: '  Suppe  ', steps: ['  eins ', '', '   '], tip: '  ', minutes: 0, portions: 99 });
    expect(c.name).toBe('Suppe');
    expect(c.steps).toEqual(['eins']);
    expect(c.tip).toBeUndefined();
    expect(c.minutes).toBeGreaterThan(0);
    expect(c.portions).toBeLessThanOrEqual(20);
    expect(cleanRecipe({ ...soup, name: 'x'.repeat(500) }).name.length).toBeLessThanOrEqual(80);
  });

  it('braucht einen Namen und mindestens eine Zutat oder einen Schritt', () => {
    expect(recipeReady(emptyDraft())).toBe(false);
    expect(recipeReady({ ...soup, name: ' ' })).toBe(false);
    expect(recipeReady({ ...emptyDraft(), name: 'Brot' })).toBe(false);
    expect(recipeReady({ ...emptyDraft(), name: 'Brot', steps: ['Backen'] })).toBe(true);
    expect(actions.saveRecipe(emptyDraft())).toBeUndefined();
  });

  it('legt an, ändert und löscht', () => {
    const id = actions.saveRecipe(soup)!;
    const created = getData().recipes[id];
    expect(created).toMatchObject({ name: 'Rote-Linsen-Suppe', createdBy: getDevice().me, editedBy: getDevice().me });

    expect(actions.saveRecipe({ ...soup, name: 'Linsensuppe', tip: '' }, id)).toBe(id);
    const changed = getData().recipes[id];
    expect(changed.name).toBe('Linsensuppe');
    expect(changed.tip).toBeUndefined();
    expect(changed.createdAt).toBe(created.createdAt);
    expect(changed.updatedAt).toBeGreaterThan(created.updatedAt);

    actions.toggleFavorite(id);
    actions.removeRecipe(id);
    expect(getData().recipes[id].deleted).toBe(true);
    expect(getData().persons[getDevice().me].favorites).not.toContain(id);
    expect(findRecipe(getData(), id)).toBeUndefined();
  });

  it('behält eingetragene Mahlzeiten, wenn das Rezept gelöscht wird', () => {
    const id = actions.saveRecipe(soup)!;
    actions.addMeal({ date: '2026-12-26', meal: 'abend', name: soup.name, emoji: '🍲', recipeId: id, kcal: 365, protein: 17, carbs: 42, fat: 12, who: 'both' });
    actions.removeRecipe(id);
    const meals = Object.values(getData().meals);
    expect(meals).toHaveLength(2);
    expect(meals.every((m) => !m.deleted && m.kcal === 365)).toBe(true);
  });

  it('holt ein inzwischen gelöschtes Rezept beim Speichern zurück', () => {
    const id = actions.saveRecipe(soup)!;
    actions.removeRecipe(id);
    actions.saveRecipe({ ...soup, name: 'Doch behalten' }, id);
    expect(findRecipe(getData(), id)?.name).toBe('Doch behalten');
  });

  it('nimmt höchstens MAX_OWN_RECIPES an, ändern geht weiter', () => {
    const d = emptyData();
    for (let i = 0; i < MAX_OWN_RECIPES; i++) d.recipes[`r${i}`] = own({ id: `r${i}` });
    commitData(d);
    expect(actions.saveRecipe(soup)).toBeUndefined();
    expect(actions.saveRecipe({ ...soup, name: 'Neu' }, 'r0')).toBe('r0');
  });
});

describe('Eigene Rezepte: angefangene Entwürfe', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      get length() {
        return store.size;
      },
      key: (i: number) => [...store.keys()][i] ?? null,
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('bleiben auf dem Gerät, bis sie gespeichert oder verworfen sind', () => {
    expect(loadDraft('neu')).toBeUndefined();
    keepDraft('neu', { draft: { ...soup, steps: ['Eins', ''] }, base: 0 });
    keepDraft('id:x', { draft: { ...soup, name: 'Anderes' }, base: 7 });
    expect(loadDraft('neu')?.draft.name).toBe('Rote-Linsen-Suppe');
    expect(loadDraft('id:x')).toMatchObject({ base: 7, draft: { name: 'Anderes' } });
    keepDraft('neu');
    expect(loadDraft('neu')).toBeUndefined();
    expect(loadDraft('id:x')).toBeDefined();
  });

  it('verschwinden beim Zurücksetzen der App', () => {
    keepDraft('neu', { draft: soup, base: 0 });
    actions.resetAll();
    expect(loadDraft('neu')).toBeUndefined();
  });
});

describe('Eigene Rezepte: Sync', () => {
  it('kommen beim Schatz an, auch ältere', () => {
    const d = emptyData();
    d.recipes = { suppe: own({ createdBy: 'a', updatedAt: 1 }) };
    const payload = buildPayload(d, 'a', 'geraet', '2026-12-26');
    const { data, stats } = mergeData(emptyData(), payload.data, 'b');
    expect(data.recipes.suppe.name).toBe('Rote-Linsen-Suppe');
    expect(stats.newRecipes).toBe(1);
    expect(summarize(stats)).toContain('1 neues Rezept 📖');
    expect(liveSummary(stats)).toContain('1 neues Rezept 📖');
    // Eigene Rezepte, die zurückkommen, sind keine Neuigkeit.
    expect(mergeData(emptyData(), payload.data, 'a').stats.newRecipes).toBe(0);
  });

  it('übernehmen die neuere Änderung, egal von wem', () => {
    const mine = emptyData();
    mine.recipes = { suppe: own({ updatedAt: 100 }) };
    const theirs = emptyData();
    theirs.recipes = { suppe: own({ name: 'Milas Suppe', editedBy: 'b', updatedAt: 200 }) };
    expect(mergeData(mine, theirs, 'a').data.recipes.suppe.name).toBe('Milas Suppe');
    expect(mergeData(theirs, mine, 'b').data.recipes.suppe.name).toBe('Milas Suppe');
  });

  it('stürzen bei unvollständigen Einträgen nicht ab', () => {
    const d = normalizeData({ recipes: { kaputt: { updatedAt: 5, name: 'Halb' } } });
    const list = allRecipes(d);
    expect(list[0].name).toBe('Halb');
    expect(recipeNutrition(list[0]).kcal).toBe(0);
    expect(filterRecipes(list, { ...NO_FILTER, query: 'halb' })).toHaveLength(1);
  });

  it('fehlen in alten Ständen ohne Fehler', () => {
    const { recipes: _weg, ...old } = emptyData();
    expect(normalizeData(old).recipes).toEqual({});
  });
});
