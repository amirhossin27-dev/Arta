import { useMemo, useState } from 'react';
import { CATEGORY_LABEL, CUISINE_LABEL, MEAL_LABEL, MEAL_ORDER, MEAL_SHORT, TAG_LABEL, type Recipe } from '../data/recipes';
import { celebrateMeal } from '../lib/celebrate';
import { todayKey } from '../lib/date';
import { defaultGrams, entryName, foodNutrition, searchFoods, stepGrams } from '../lib/foods';
import { cls, usePeople } from '../lib/hooks';
import { heartBurst, showLove } from '../lib/love';
import { amountText } from '../lib/ingredientCatalog';
import { formatQty, ingredientInfo, recipeNutrition } from '../lib/nutrition';
import { allRecipes, canAddRecipe, findRecipe, MAX_PORTIONS, missingText, uncounted } from '../lib/ownRecipes';
import { recipeToShopping } from '../lib/shopping';
import { mealsFor } from '../lib/stats';
import { actions, useData, type Who } from '../lib/store';
import type { MealEntry, MealType } from '../lib/types';
import { nav } from '../lib/ui';
import { Icon } from './icons';
import { FoodList, Plate, type PlateItem } from './foodPicker';
import { FoodScan } from './foodScan';
import { DeleteRecipe, NoRoom, RecipeGone } from './recipeEditor';
import { Segmented, Sheet, Stepper } from './ui';

/** Ein eigenes Rezept darf auch ganz ohne Kalorienangabe sein. */
const kcalText = (recipe: Recipe, kcal: number) => (recipe.own && !kcal ? 'ohne kcal' : `${kcal} kcal`);

/** Ein Rezept als Zeile: Bild, Name, Dauer und Kalorien. */
export function RecipeRow({ recipe, date }: { recipe: Recipe; date?: string }) {
  const { me } = usePeople();
  const { persons } = useData();
  const author = recipe.own && persons[recipe.own.createdBy];
  const info = [`${recipe.minutes} Min`, kcalText(recipe, recipeNutrition(recipe).kcal), author && `von ${author.name}`];
  return (
    <li>
      <button className="line recipe-row" onClick={() => nav.open({ type: 'recipe', id: recipe.id, date })}>
        <span className="recipe-pic">{recipe.emoji}</span>
        <span className="line-main">
          <b>{recipe.name}</b>
          <span>{info.filter(Boolean).join(', ')}</span>
        </span>
        {me.favorites.includes(recipe.id) && (
          <span className="recipe-fav" role="img" aria-label="Favorit">
            <Icon name="herz" size={18} filled />
          </span>
        )}
      </button>
    </li>
  );
}

function MealEntryRow({ entry }: { entry: MealEntry }) {
  const data = useData();
  // Das Rezept kann inzwischen gelöscht sein – die Mahlzeit bleibt mit ihren Werten stehen.
  const recipe = entry.recipeId ? findRecipe(data, entry.recipeId) : undefined;
  const macros = entry.protein + entry.carbs + entry.fat > 0;
  return (
    <li className="line">
      <span className="recipe-pic small">{entry.emoji}</span>
      <button className="line-main" onClick={() => recipe && nav.open({ type: 'recipe', id: recipe.id, date: entry.date })} disabled={!recipe}>
        <b>{entry.name}</b>
        <span>
          {entry.kcal} kcal
          {macros && ` · E ${Math.round(entry.protein)} g · K ${Math.round(entry.carbs)} g · F ${Math.round(entry.fat)} g`}
        </span>
      </button>
      <button className="line-act quiet" onClick={() => actions.removeMeal(entry.id)} aria-label={`${entry.name} löschen`}>
        <Icon name="zu" size={20} />
      </button>
    </li>
  );
}

/** Eine Mahlzeit des Tages: was schon eingetragen ist, löschen und mehr hinzufügen. */
export function MealSheet({ date, meal, onClose }: { date: string; meal: MealType; onClose: () => void }) {
  const data = useData();
  const { me } = usePeople();
  const entries = mealsFor(data, date, me.id).filter((m) => m.meal === meal);
  return (
    <Sheet title={MEAL_LABEL[meal].label} onClose={onClose}>
      {entries.length ? (
        <ul className="lines">
          {entries.map((m) => (
            <MealEntryRow key={m.id} entry={m} />
          ))}
        </ul>
      ) : (
        <p className="muted">Noch nichts eingetragen.</p>
      )}
      <button className="btn primary block" onClick={() => nav.open({ type: 'addMeal', date, meal })}>
        Mehr hinzufügen
      </button>
    </Sheet>
  );
}

function logRecipe(recipe: Recipe, date: string, meal: MealType, who: Who) {
  const n = recipeNutrition(recipe);
  actions.addMeal({ date, meal, name: recipe.name, emoji: recipe.emoji, recipeId: recipe.id, ...n, who });
  celebrateMeal(recipe.name);
}

export function RecipeSheet({ id, date, onClose }: { id: string; date?: string; onClose: () => void }) {
  const data = useData();
  const recipe = findRecipe(data, id);
  const own = recipe?.own;
  const { me } = usePeople();
  const [portions, setPortions] = useState(own?.portions ?? 2);
  const [meal, setMeal] = useState<MealType>(recipe?.meal ?? 'mittag');
  const [asking, setAsking] = useState(false);
  const [full, setFull] = useState(false);
  if (!recipe) return <RecipeGone id={id} onClose={onClose} />;
  const n = recipeNutrition(recipe);
  const fav = me.favorites.includes(recipe.id);
  const day = date && date >= todayKey() ? date : todayKey();

  const remove = (ownId: string) => {
    actions.removeRecipe(ownId);
    onClose();
    showLove({ emoji: '🗑️', title: 'Rezept gelöscht', text: `„${recipe.name}“ ist aus eurem Rezeptbuch verschwunden.`, tone: 'food' });
  };

  const toShopping = () => {
    const items = recipeToShopping(recipe, portions);
    actions.addShopping(items);
    showLove({
      emoji: '🛒',
      title: 'Ab auf die Liste!',
      text: `${items.length} Zutaten für ${portions} ${portions === 1 ? 'Portion' : 'Portionen'} ${recipe.name} hinzugefügt.`,
      tone: 'food',
    });
  };

  return (
    <Sheet title={`${recipe.emoji} ${recipe.name}`} onClose={onClose}>
      <div className="recipe-top">
        <div className="badges">
          <span className="badge">
            {MEAL_LABEL[recipe.meal].emoji} {MEAL_LABEL[recipe.meal].label}
          </span>
          <span className="badge">{recipe.minutes} Min</span>
          {recipe.category && <span className="badge">{CATEGORY_LABEL[recipe.category]}</span>}
          {recipe.cuisine && <span className="badge">{CUISINE_LABEL[recipe.cuisine]}</span>}
          {recipe.tags.map((t) => (
            <span key={t} className="badge soft">
              {TAG_LABEL[t]}
            </span>
          ))}
        </div>
        <button
          className={cls('fav-btn', fav && 'on')}
          onClick={(e) => {
            const on = actions.toggleFavorite(recipe.id);
            if (on) heartBurst(e, '❤️', 6);
          }}
          aria-label={fav ? 'Aus Favoriten entfernen' : 'Zu Favoriten'}
        >
          {fav ? '❤️' : '🤍'}
        </button>
      </div>

      {asking && own ? (
        <DeleteRecipe name={recipe.name} onKeep={() => setAsking(false)} onDelete={() => remove(own.id)} />
      ) : own ? (
        <div className="recipe-owner">
          <span className="avatar">{data.persons[own.createdBy].emoji}</span>
          <span className="grow">
            <b>Von {data.persons[own.createdBy].name}</b>
            <span className="muted">
              {own.editedBy === own.createdBy ? `angelegt am ${shortDate(own.createdAt)}` : `zuletzt geändert von ${data.persons[own.editedBy].name}`}
            </span>
          </span>
          <button className="btn soft small" onClick={() => nav.open({ type: 'recipeEdit', id: own.id, date })}>
            Bearbeiten
          </button>
          <button className="icon-btn small ghost" onClick={() => setAsking(true)} aria-label="Rezept löschen">
            🗑️
          </button>
        </div>
      ) : (
        <div className="recipe-owner">
          <span className="avatar">❤️</span>
          <span className="grow">
            <b>Rezept von Arta</b>
            <span className="muted">Original bleibt erhalten</span>
          </span>
          <button className="btn soft small" onClick={() => (canAddRecipe(data) ? nav.open({ type: 'recipeEdit', from: recipe.id, date }) : setFull(true))}>
            Anpassen
          </button>
        </div>
      )}
      {full && <NoRoom />}

      <div className="facts food">
        <div>
          <b>{own && !n.kcal ? '–' : n.kcal}</b>
          <span>kcal / Portion</span>
        </div>
        <div>
          <b>{n.protein} g</b>
          <span>Eiweiß</span>
        </div>
        <div>
          <b>{n.carbs} g</b>
          <span>Kohlenhydrate</span>
        </div>
        <div>
          <b>{n.fat} g</b>
          <span>Fett</span>
        </div>
      </div>

      <div className="inset">
        <h3>Eintragen ({day === todayKey() ? 'heute' : 'geplant'})</h3>
        <Segmented value={meal} onChange={setMeal} small options={MEAL_ORDER.map((m) => [m, MEAL_SHORT[m]])} />
        <div className="btn-row">
          <button
            className="btn primary"
            onClick={() => {
              logRecipe(recipe, day, meal, 'me');
              onClose();
            }}
          >
            {me.emoji} Für mich
          </button>
          <button
            className="btn soft"
            onClick={() => {
              logRecipe(recipe, day, meal, 'both');
              onClose();
            }}
          >
            Für uns beide
          </button>
        </div>
      </div>

      <div className="section-head">
        <h3>Zutaten</h3>
        <Stepper value={portions} onChange={setPortions} max={MAX_PORTIONS} label={portions === 1 ? 'Portion' : 'Portionen'} />
      </div>
      {recipe.ingredients.length > 0 ? (
        <>
          <ul className="ingredients">
            {recipe.ingredients.map((ing, i) => {
              const info = ingredientInfo(ing);
              const total = ing.qty * portions;
              return (
                <li key={i} className={cls(info.pantry && 'pantry')}>
                  <span>{info.name}</span>
                  <span className="muted">{ing.own ? amountText(total, ing.unit) : ing.key === 'gewuerze' ? 'nach Geschmack' : formatQty(total, ing.unit)}</span>
                </li>
              );
            })}
          </ul>
          <button className="btn soft block" onClick={toShopping}>
            Zutaten auf die Einkaufsliste
          </button>
          <p className="hint">Grundzutaten wie Öl, Salz und Gewürze landen nicht auf der Liste.</p>
        </>
      ) : (
        <p className="hint">Für dieses Rezept sind noch keine Zutaten eingetragen.</p>
      )}

      {recipe.steps.length > 0 && (
        <>
          <h3>Zubereitung</h3>
          <ol className="steps">
            {recipe.steps.map((s, i) => (
              <li key={i}>
                <span>{s}</span>
              </li>
            ))}
          </ol>
        </>
      )}
      {recipe.tip && <p className="tip">{recipe.tip}</p>}
      <p className="hint">{nutritionHint(recipe)}</p>
    </Sheet>
  );
}

/** „24.12.“, bei älteren Rezepten mit Jahr. */
function shortDate(ts: number): string {
  const d = new Date(ts);
  const year = d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric';
  return d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year });
}

function nutritionHint(recipe: Recipe): string {
  if (recipe.nutrition) return 'Nährwerte pro Portion, von euch eingetragen.';
  const missing = recipe.own ? uncounted(recipe.own.ingredients ?? []) : 0;
  return `Nährwerte sind Richtwerte pro Portion, berechnet aus den Zutaten.${missing ? ` ${missingText(missing)}` : ''}`;
}

type AddTab = 'rezepte' | 'lebensmittel' | 'foto' | 'eigenes';

export function AddMealSheet({ date, meal, onClose }: { date: string; meal: MealType; onClose: () => void }) {
  const { me } = usePeople();
  const data = useData();
  const [tab, setTab] = useState<AddTab>('rezepte');
  const [who, setWho] = useState<Who>('me');
  const [query, setQuery] = useState('');
  const [allMeals, setAllMeals] = useState(false);
  const [plate, setPlate] = useState<PlateItem[]>([]);
  const [custom, setCustom] = useState({ name: '', kcal: '', protein: '', carbs: '', fat: '' });
  const q = query.trim().toLowerCase();

  const recipes = useMemo(() => {
    const list = allRecipes(data).filter((r) => (allMeals || q ? true : r.meal === meal) && (!q || r.name.toLowerCase().includes(q)));
    return list.sort((a, b) => Number(me.favorites.includes(b.id)) - Number(me.favorites.includes(a.id)));
  }, [allMeals, q, meal, me.favorites, data.recipes]);
  const foodHits = useMemo(() => (q ? searchFoods(q).length : 0), [q]);

  const done = (name: string) => {
    celebrateMeal(name);
    onClose();
  };

  // Noch einmal antippen legt eine Einheit mehr auf den Teller.
  const addFood = (food: PlateItem['food'], grams = defaultGrams(food)) => {
    const i = plate.findIndex((p) => p.food.id === food.id);
    if (i < 0) setPlate([...plate, { food, grams }]);
    else setPlate(plate.map((p, j) => (j === i ? { ...p, grams: stepGrams(food, p.grams, 1) } : p)));
  };

  const logPlate = () => {
    for (const { food, grams } of plate) {
      actions.addMeal({ date, meal, name: entryName(food, grams), emoji: food.emoji, ...foodNutrition(food, grams), foodId: food.id, grams, who });
    }
    done(plate.length === 1 ? plate[0].food.name : `${plate.length} Lebensmittel`);
  };

  const addCustom = () => {
    const kcal = Number(custom.kcal);
    if (!custom.name.trim() || !kcal) return;
    actions.addMeal({
      date,
      meal,
      name: custom.name.trim(),
      emoji: '🍴',
      kcal: Math.round(kcal),
      protein: Number(custom.protein) || 0,
      carbs: Number(custom.carbs) || 0,
      fat: Number(custom.fat) || 0,
      who,
    });
    done(custom.name.trim());
  };

  return (
    <Sheet
      title={`${MEAL_LABEL[meal].emoji} ${MEAL_LABEL[meal].label} eintragen`}
      onClose={onClose}
      footer={tab === 'lebensmittel' && plate.length > 0 ? <Plate plate={plate} onChange={setPlate} onLog={logPlate} /> : undefined}
    >
      <Segmented
        value={who}
        onChange={setWho}
        options={[
          ['me', `${me.emoji} Für mich`],
          ['both', 'Für uns beide'],
        ]}
      />
      <Segmented
        value={tab}
        onChange={setTab}
        small
        fit
        options={[
          ['rezepte', 'Rezepte'],
          ['lebensmittel', 'Lebensmittel'],
          ['foto', 'Foto'],
          ['eigenes', 'Eigenes'],
        ]}
      />
      {tab === 'foto' && <FoodScan date={date} meal={meal} who={who} onDone={onClose} />}
      {(tab === 'rezepte' || tab === 'lebensmittel') && (
        <input
          className="search"
          type="search"
          placeholder={tab === 'rezepte' ? 'Rezept suchen …' : 'Lebensmittel suchen, z. B. Banane …'}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      )}

      {tab === 'rezepte' && (
        <>
          {foodHits > 0 && (
            <button className="food-hint" onClick={() => setTab('lebensmittel')}>
              {foodHits} Lebensmittel zu „{query.trim()}“ <span aria-hidden>→</span>
            </button>
          )}
          <label className="toggle-line">
            <input type="checkbox" checked={allMeals} onChange={(e) => setAllMeals(e.target.checked)} />
            Rezepte aller Mahlzeiten zeigen
          </label>
          <div className="pick-list">
            {recipes.map((r) => {
              const n = recipeNutrition(r);
              return (
                <button
                  key={r.id}
                  className="pick-row"
                  onClick={() => {
                    actions.addMeal({ date, meal, name: r.name, emoji: r.emoji, recipeId: r.id, ...n, who });
                    done(r.name);
                  }}
                >
                  <span className="pick-emoji">{r.emoji}</span>
                  <span className="pick-info">
                    <b>
                      {r.name} {me.favorites.includes(r.id) && '❤️'}
                    </b>
                    <span className="muted">
                      {kcalText(r, n.kcal)} · E {n.protein} g · {r.minutes} Min
                      {r.own && ` · von ${data.persons[r.own.createdBy].name}`}
                    </span>
                  </span>
                  <span className="pick-add">+</span>
                </button>
              );
            })}
          </div>
        </>
      )}

      {tab === 'lebensmittel' && <FoodList query={query} personId={me.id} plate={plate} onAdd={addFood} />}

      {tab === 'eigenes' && (
        <div className="form">
          <label className="field">
            <span className="field-label">Was gab’s?</span>
            <input value={custom.name} onChange={(e) => setCustom({ ...custom, name: e.target.value })} placeholder="z. B. Omas Gemüsesuppe" />
          </label>
          <div className="field-row">
            <label className="field">
              <span className="field-label">kcal</span>
              <input inputMode="numeric" value={custom.kcal} onChange={(e) => setCustom({ ...custom, kcal: e.target.value.replace(/\D/g, '') })} placeholder="450" />
            </label>
            <label className="field">
              <span className="field-label">Eiweiß (g)</span>
              <input inputMode="decimal" value={custom.protein} onChange={(e) => setCustom({ ...custom, protein: e.target.value })} placeholder="optional" />
            </label>
          </div>
          <div className="field-row">
            <label className="field">
              <span className="field-label">Kohlenhydrate (g)</span>
              <input inputMode="decimal" value={custom.carbs} onChange={(e) => setCustom({ ...custom, carbs: e.target.value })} placeholder="optional" />
            </label>
            <label className="field">
              <span className="field-label">Fett (g)</span>
              <input inputMode="decimal" value={custom.fat} onChange={(e) => setCustom({ ...custom, fat: e.target.value })} placeholder="optional" />
            </label>
          </div>
          <button className="btn primary block" onClick={addCustom} disabled={!custom.name.trim() || !Number(custom.kcal)}>
            Eintragen
          </button>
        </div>
      )}
    </Sheet>
  );
}
