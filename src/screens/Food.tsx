import { useState } from 'react';
import { CATEGORY_LABEL, CATEGORY_ORDER, CUISINE_LABEL, CUISINE_ORDER, MEAL_LABEL, MEAL_ORDER } from '../data/recipes';
import { FilterGroup, FilterSheet, SearchBar } from '../components/filter';
import { RecipeRow } from '../components/food';
import { Icon } from '../components/icons';
import { NoRoom } from '../components/recipeEditor';
import { Bar, Chips, Empty, Segmented, WeekStrip } from '../components/ui';
import { filterRecipes, NO_FILTER, type RecipeFilter } from '../lib/cookbook';
import { dailyRecipes } from '../lib/daily';
import { todayKey } from '../lib/date';
import { guessMeal } from '../lib/foodScan';
import { cls, usePeople } from '../lib/hooks';
import { alive, burnedFor, mealsFor, sumMeals } from '../lib/stats';
import { formatSteps } from '../lib/steps';
import { allRecipes, canAddRecipe, ownRecipes } from '../lib/ownRecipes';
import { useData } from '../lib/store';
import { kcalLeft, openMeal } from '../lib/today';
import type { MealEntry, MealType } from '../lib/types';
import { nav, useUI } from '../lib/ui';
import { Shopping } from './Shopping';

/** So viele Rezepte zeigt das Rezeptbuch auf einmal, der Rest kommt per „Mehr anzeigen“. */
const PAGE = 20;

/** Die eine Zahl unter Essen: was heute noch geht. Der Balken hat je Mahlzeit ein Stück. */
function Calories({ date }: { date: string }) {
  const data = useData();
  const { me } = usePeople();
  const [open, setOpen] = useState(false);
  const meals = mealsFor(data, date, me.id);
  const sum = sumMeals(meals);
  const burned = burnedFor(data, date, me.id);
  const { eaten, budget, left } = kcalLeft(data, date, me.id);
  const perMeal = MEAL_ORDER.map((meal) => ({ meal, kcal: meals.filter((m) => m.meal === meal).reduce((s, m) => s + m.kcal, 0) })).filter((m) => m.kcal > 0);
  // Grobe Ziele: 25 % Eiweiß, 50 % Kohlenhydrate, 25 % Fett
  const nutrients = [
    ['Eiweiß', sum.protein, (me.kcalGoal * 0.25) / 4],
    ['Kohlenhydrate', sum.carbs, (me.kcalGoal * 0.5) / 4],
    ['Fett', sum.fat, (me.kcalGoal * 0.25) / 9],
  ] as const;

  return (
    <div className={cls('calories', left < 0 && 'over')}>
      <p className="calories-left">
        <b>{formatSteps(Math.abs(left))}</b> {left >= 0 ? 'kcal übrig' : 'kcal drüber'}
      </p>
      <div className="calories-bar" aria-hidden="true">
        {perMeal.map((m) => (
          <span key={m.meal} style={{ width: `${(m.kcal / Math.max(budget, eaten)) * 100}%` }} />
        ))}
      </div>
      <div className="calories-foot">
        <span>
          {formatSteps(eaten)} gegessen, {formatSteps(budget)} möglich
        </span>
        <button className="link inline" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
          Nährwerte
        </button>
      </div>
      {open && (
        <>
          <div className="nutrients">
            {nutrients.map(([label, v, goal]) => (
              <span key={label}>
                <b>{Math.round(v)} g</b>
                {label} <br />
                von {Math.round(goal)} g
              </span>
            ))}
          </div>
          <p className="list-info">
            Tagesziel {formatSteps(me.kcalGoal)} kcal{burned > 0 && `, dazu ${formatSteps(burned)} kcal durch Sport`}
          </p>
        </>
      )}
    </div>
  );
}

/** Eine Mahlzeit als Zeile: eingetragen (öffnet die Einzelheiten) oder noch offen (öffnet das Eintragen). */
function MealLine({ meal, date, entries }: { meal: MealType; date: string; entries: MealEntry[] }) {
  const kcal = entries.reduce((s, m) => s + m.kcal, 0);
  const empty = !entries.length;
  return (
    <li>
      <button className="line meal-line" onClick={() => nav.open({ type: empty ? 'addMeal' : 'meal', date, meal })}>
        <span className="line-main">
          <span>{MEAL_LABEL[meal].label}</span>
          <b>{empty ? 'Noch offen' : entries.map((m) => m.name).join(', ')}</b>
        </span>
        {empty ? (
          <span className="line-act">
            <Icon name="plus" />
          </span>
        ) : (
          <span className="meal-kcal">{formatSteps(kcal)} kcal</span>
        )}
      </button>
    </li>
  );
}

const IDEA_FOR: Partial<Record<MealType, string>> = { fruehstueck: 'zum Frühstück', mittag: 'zum Mittagessen', abend: 'fürs Abendessen' };

/** Ansicht „Heute“ unter Essen: Bilanz, Mahlzeiten und eine Idee für den gewählten Tag. */
function FoodDay() {
  const data = useData();
  const { me, partner } = usePeople();
  const { foodDate: date } = useUI();
  const today = todayKey();
  const meals = mealsFor(data, date, me.id);
  const theirs = kcalLeft(data, date, partner.id).eaten;
  const ideaMeal = date >= today ? openMeal(meals, date === today ? guessMeal() : undefined) : undefined;
  const idea = ideaMeal && dailyRecipes(date)[ideaMeal];

  return (
    <>
      <WeekStrip value={date} onChange={nav.setFoodDate} marks={(k) => mealsFor(data, k, me.id).length} />
      {date !== today && (
        <button className="link center-link" onClick={() => nav.setFoodDate(today)}>
          Zurück zu heute
        </button>
      )}
      <Calories date={date} />

      <ul className="lines">
        {MEAL_ORDER.map((meal) => (
          <MealLine key={meal} meal={meal} date={date} entries={meals.filter((m) => m.meal === meal)} />
        ))}
      </ul>

      {idea && (
        <button className="food-idea" onClick={() => nav.open({ type: 'recipe', id: idea.id, date })}>
          <span className="food-idea-text">
            <span>Idee {IDEA_FOR[ideaMeal]}</span>
            <b>{idea.name}</b>
            <span>{idea.minutes} Minuten</span>
            <span className="btn dark small">Rezept ansehen</span>
          </span>
          <span className="food-idea-pic" aria-hidden="true">
            {idea.emoji}
          </span>
        </button>
      )}

      <div className="versus-bars">
        <span className="versus-name">{partner.name}</span>
        <Bar value={theirs} max={partner.kcalGoal} className="du" />
        <span>
          {formatSteps(theirs)} von {formatSteps(partner.kcalGoal)}
        </span>
      </div>
    </>
  );
}

/** Ansicht „Rezepte“ unter Essen: das Rezeptbuch mit Suche und Filtern. */
function Cookbook() {
  const data = useData();
  const { me } = usePeople();
  const { foodDate: date } = useUI();
  const [filter, setFilterState] = useState<RecipeFilter>(NO_FILTER);
  const [limit, setLimit] = useState(PAGE);
  const [filterOpen, setFilterOpen] = useState(false);
  const setFilter = (changes: Partial<RecipeFilter>) => {
    setFilterState({ ...filter, ...changes });
    setLimit(PAGE);
  };

  const recipes = allRecipes(data);
  const ownCount = ownRecipes(data).length;
  const roomLeft = canAddRecipe(data);
  const list = filterRecipes(recipes, filter, me.favorites);
  const active = [filter.category, filter.focus, filter.cuisine].filter((f) => f !== 'alle').length;
  const filtered = active > 0 || filter.meal !== 'alle' || filter.query.trim() !== '';
  const today = Object.values(dailyRecipes(date));
  const found = `${list.length} ${list.length === 1 ? 'Rezept' : 'Rezepte'}`;

  return (
    <>
      <SearchBar value={filter.query} onChange={(query) => setFilter({ query })} placeholder={`${recipes.length} Rezepte durchsuchen`} active={active} onFilter={() => setFilterOpen(true)} />
      <Chips
        value={filter.meal}
        onChange={(meal) => setFilter({ meal })}
        options={[
          ['alle', 'Alle'],
          ['unsere', ownCount ? `Unsere ${ownCount}` : 'Unsere'],
          ['favoriten', 'Favoriten'],
          ['fruehstueck', 'Frühstück'],
          ['mittag', 'Mittag'],
          ['abend', 'Abend'],
          ['snack', 'Snacks & Süßes'],
        ]}
      />

      {!filtered && (
        <div className="list-section">
          <div className="list-head">
            <h2>Gerichte des Tages</h2>
          </div>
          <ul className="lines">
            {today.map((r) => (
              <RecipeRow key={r.id} recipe={r} date={date} />
            ))}
          </ul>
        </div>
      )}

      <div className="list-section">
        <div className="list-head">
          {filtered ? (
            <span className="list-info">
              {found}
              {' · '}
              <button className="link inline" onClick={() => setFilter(NO_FILTER)}>
                Zurücksetzen
              </button>
            </span>
          ) : (
            <h2>Alle Rezepte</h2>
          )}
          <button className="list-more" onClick={() => nav.open({ type: 'recipeEdit', date })} disabled={!roomLeft}>
            Eigenes schreiben
          </button>
        </div>
        {!roomLeft && <NoRoom />}
        <ul className="lines">
          {list.slice(0, limit).map((r) => (
            <RecipeRow key={r.id} recipe={r} date={date} />
          ))}
        </ul>
        {!list.length &&
          (filter.meal === 'unsere' && !ownCount ? (
            <Empty emoji="👩‍🍳" title="Noch keine eigenen Rezepte">
              Omas Suppe, euer Sonntagsfrühstück: Schreibt eure Lieblingsgerichte auf, dann stehen sie hier bei euch beiden.
            </Empty>
          ) : filter.meal === 'favoriten' && !me.favorites.length ? (
            <Empty emoji="🤍" title="Noch keine Favoriten">
              Tippe in einem Rezept auf das Herz, um es hier zu sammeln.
            </Empty>
          ) : (
            <Empty emoji="🥄" title="Nichts gefunden">
              Für diese Kombination gibt’s noch kein Rezept – probier einen anderen Filter.
            </Empty>
          ))}
      </div>
      {list.length > limit && (
        <button className="btn soft block" onClick={() => setLimit(limit + PAGE * 2)}>
          Mehr anzeigen ({list.length - limit} weitere)
        </button>
      )}

      {filterOpen && (
        <FilterSheet result={`${found} zeigen`} onReset={filtered ? () => setFilter(NO_FILTER) : undefined} onClose={() => setFilterOpen(false)}>
          <FilterGroup title="Ernährung">
            <Chips
              value={filter.focus}
              onChange={(focus) => setFilter({ focus })}
              options={[
                ['alle', 'Alles'],
                ['high-protein', 'Proteinreich'],
                ['vegetarisch', 'Veggie'],
                ['vegan', 'Vegan'],
                ['low-carb', 'Low Carb'],
                ['schnell', 'Schnell'],
                ['meal-prep', 'Meal-Prep'],
                ['guenstig', 'Günstig'],
                ['date-night', 'Date-Night'],
                ['fisch', 'Mit Fisch'],
                ['fleisch', 'Mit Fleisch'],
              ]}
            />
          </FilterGroup>
          <FilterGroup title="Art">
            <Chips value={filter.category} onChange={(category) => setFilter({ category })} options={[['alle', 'Alle'], ...CATEGORY_ORDER.map((c) => [c, CATEGORY_LABEL[c]] as [typeof c, string])]} />
          </FilterGroup>
          <FilterGroup title="Küche">
            <Chips value={filter.cuisine} onChange={(cuisine) => setFilter({ cuisine })} options={[['alle', 'Alle'], ...CUISINE_ORDER.map((c) => [c, CUISINE_LABEL[c]] as [typeof c, string])]} />
          </FilterGroup>
        </FilterSheet>
      )}
    </>
  );
}

export function Food() {
  const data = useData();
  const { foodView } = useUI();
  const open = alive(data.shopping).filter((s) => !s.done).length;
  return (
    <section className="screen">
      <Segmented
        value={foodView}
        onChange={nav.setFoodView}
        options={[
          ['heute', 'Heute'],
          ['rezepte', 'Rezepte'],
          ['einkauf', open ? `Einkauf ${open}` : 'Einkauf'],
        ]}
      />
      {foodView === 'heute' && <FoodDay />}
      {foodView === 'rezepte' && <Cookbook />}
      {foodView === 'einkauf' && <Shopping />}
    </section>
  );
}
