import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CATEGORY_LABEL, CATEGORY_ORDER, CUISINE_LABEL, CUISINE_ORDER, MEAL_ORDER, MEAL_SHORT, TAG_LABEL, type RecipeTag } from '../data/recipes';
import { guessMeal } from '../lib/foodScan';
import { cls, usePeople } from '../lib/hooks';
import {
  amountText,
  catalogItem,
  convertQty,
  CUSTOM_UNITS,
  ingredientFrom,
  parseQty,
  searchCatalog,
  startAmount,
  stepQty,
  TASTE,
  unitsOf,
  type CatalogItem,
} from '../lib/ingredientCatalog';
import { showLove } from '../lib/love';
import type { Nutrition } from '../lib/nutrition';
import {
  canAddRecipe,
  draftFrom,
  draftNutrition,
  emptyDraft,
  findRecipe,
  keepDraft,
  loadDraft,
  MAX_INGREDIENT_NAME,
  MAX_INGREDIENTS,
  MAX_MINUTES,
  MAX_OWN_RECIPES,
  MAX_PORTIONS,
  MAX_RECIPE_NAME,
  MAX_STEP_TEXT,
  MAX_STEPS,
  MAX_TIP,
  missingText,
  RECIPE_EMOJIS,
  recipeReady,
  sameRecipe,
  tagConflict,
  uncounted,
  type RecipeDraft,
} from '../lib/ownRecipes';
import { actions, useData } from '../lib/store';
import type { OwnIngredient } from '../lib/types';
import { nav } from '../lib/ui';
import { Chips, Segmented, Sheet, Stepper } from './ui';

/** kcal einer Zutat – als Richtwert auf 5 gerundet, kleine Werte genau. */
const roughKcal = (kcal: number) => (kcal >= 10 ? Math.round(kcal / 5) * 5 : Math.round(kcal));

/** Rückfrage vor dem Löschen, direkt an der Stelle, an der man getippt hat. */
export function DeleteRecipe({ name, onKeep, onDelete }: { name: string; onKeep: () => void; onDelete: () => void }) {
  return (
    <div className="notice warn recipe-delete" role="alertdialog" aria-label="Rezept löschen">
      <b>🗑️ „{name}“ löschen?</b>
      <p>Das Rezept verschwindet bei euch beiden. Schon eingetragene Mahlzeiten behalten ihre Kalorien.</p>
      <div className="btn-row">
        <button className="btn soft" onClick={onKeep}>
          Behalten
        </button>
        <button className="btn danger" onClick={onDelete}>
          Löschen
        </button>
      </div>
    </div>
  );
}

export function NoRoom() {
  return (
    <div className="notice warn">
      <p>Ihr habt schon {MAX_OWN_RECIPES} eigene Rezepte. Löscht ein paar alte, dann ist wieder Platz für neue.</p>
    </div>
  );
}

/** Das Rezept wurde gelöscht, während es noch offen war (oder eine Mahlzeit verweist noch darauf). */
export function RecipeGone({ id, onClose }: { id: string; onClose: () => void }) {
  const data = useData();
  const { me } = usePeople();
  const gone = data.recipes[id];
  const who = gone?.editedBy && gone.editedBy !== me.id ? data.persons[gone.editedBy]?.name : undefined;
  return (
    <Sheet title="📖 Rezept" onClose={onClose}>
      <div className="notice warn">
        <p>{who ? `${who} hat dieses Rezept gelöscht.` : 'Dieses Rezept gibt es nicht mehr.'} Schon eingetragene Mahlzeiten bleiben stehen.</p>
      </div>
    </Sheet>
  );
}

type Macro = keyof Nutrition;
type MacroText = Record<Macro, string>;

const MACROS: [Macro, string][] = [
  ['kcal', 'kcal'],
  ['protein', 'Eiweiß (g)'],
  ['carbs', 'Kohlenhydrate (g)'],
  ['fat', 'Fett (g)'],
];

const numberText = (n: number) => String(Math.round(n * 10) / 10).replace('.', ',');
const toText = (n: Nutrition): MacroText => ({ kcal: numberText(n.kcal), protein: numberText(n.protein), carbs: numberText(n.carbs), fat: numberText(n.fat) });
const fromText = (t: MacroText): Nutrition => ({ kcal: Math.round(parseQty(t.kcal) ?? 0), protein: parseQty(t.protein) ?? 0, carbs: parseQty(t.carbs) ?? 0, fat: parseQty(t.fat) ?? 0 });

export function RecipeEditSheet({ id, from, date, onClose }: { id?: string; from?: string; date?: string; onClose: () => void }) {
  const data = useData();
  const { me } = usePeople();
  const rec = id ? data.recipes[id] : undefined;
  const saved = id ? findRecipe(data, id) : undefined;
  const draftKey = id ? `id:${id}` : from ? `aus:${from}` : 'neu';

  const [start] = useState(() => {
    const source = saved ?? (from ? findRecipe(data, from) : undefined);
    const fresh = source ? draftFrom(source) : emptyDraft(guessMeal());
    return { fresh, base: rec?.updatedAt ?? 0, stored: loadDraft(draftKey) };
  });
  /** Womit verglichen wird, ob es etwas zu speichern gibt – und auf welchem Stand die Änderungen aufbauen. */
  const [origin, setOrigin] = useState({ draft: start.fresh, base: start.stored?.base ?? start.base });
  const [draft, setDraft] = useState<RecipeDraft>(start.stored?.draft ?? start.fresh);
  const [manual, setManual] = useState<MacroText | null>(draft.nutrition ? toText(draft.nutrition) : null);
  const [restored, setRestored] = useState(!!start.stored);
  const [pickEmoji, setPickEmoji] = useState(false);
  const [more, setMore] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [asking, setAsking] = useState(false);
  /** Offenes Zutaten-Blatt: Position in der Liste oder „neu“. */
  const [picking, setPicking] = useState<number | 'neu' | null>(null);
  const [focusStep, setFocusStep] = useState<number | null>(null);

  const dirty = !sameRecipe(draft, origin.draft);
  const ready = recipeReady(draft);
  const edit = (changes: Partial<RecipeDraft>) => {
    setDraft((d) => ({ ...d, ...changes }));
    setLeaving(false);
  };
  const load = (next: RecipeDraft, base: number) => {
    setDraft(next);
    setManual(next.nutrition ? toText(next.nutrition) : null);
    setOrigin({ draft: next, base });
    setRestored(false);
  };

  useEffect(() => keepDraft(draftKey, dirty ? { draft, base: origin.base } : undefined), [draftKey, dirty, draft, origin.base]);

  // Der Schatz hat dasselbe Rezept geändert: ohne eigene Änderungen einfach übernehmen, sonst nachfragen.
  const outdated = !!rec && rec.updatedAt !== origin.base;
  const latest = outdated && saved ? { draft: draftFrom(saved), at: rec.updatedAt } : undefined;
  if (latest && !dirty) load(latest.draft, latest.at);

  const back = () => {
    keepDraft(draftKey);
    const target = id ?? from;
    if (target && findRecipe(data, target)) nav.open({ type: 'recipe', id: target, date });
    else onClose();
  };
  const close = () => (dirty ? setLeaving(true) : back());

  const save = () => {
    if (!ready) return;
    if (id && saved && !dirty) return back();
    const savedId = actions.saveRecipe(draft, id);
    if (!savedId) return;
    keepDraft(draftKey);
    showLove({ emoji: draft.emoji, title: id ? 'Änderungen gespeichert' : 'Steht in eurem Rezeptbuch!', text: `„${draft.name.trim()}“ ${id ? 'ist aktualisiert.' : 'seht ihr jetzt beide.'}`, tone: 'food' });
    nav.open({ type: 'recipe', id: savedId, date });
  };

  const setIngredients = (ingredients: OwnIngredient[]) => edit({ ingredients });
  const steps = draft.steps.length ? draft.steps : [''];
  const n = draftNutrition(draft);
  const missing = draft.nutrition ? 0 : uncounted(draft.ingredients);
  const showNutrition = draft.ingredients.length > 0 || !!manual || draft.steps.some((s) => s.trim());
  const conflict = tagConflict(draft);
  const details = [draft.category && CATEGORY_LABEL[draft.category], draft.cuisine && CUISINE_LABEL[draft.cuisine], ...draft.tags.map((t) => TAG_LABEL[t])]
    .filter((x) => !!x)
    .map((x) => String(x).replace(/^\S+ /, ''));
  const toggleTag = (t: RecipeTag) => edit({ tags: draft.tags.includes(t) ? draft.tags.filter((x) => x !== t) : [...draft.tags, t] });

  // Steht direkt über „Speichern“ – oben im Formular wäre es beim Schreiben längst weggescrollt.
  const editor = rec && (rec.editedBy === me.id ? 'Du hast' : `${data.persons[rec.editedBy]?.name ?? 'Dein Schatz'} hat`);
  const warning = rec?.deleted ? (
    <div className="notice warn" role="status">
      <p>🗑️ {editor} dieses Rezept gelöscht. Wenn du speicherst, ist es wieder da.</p>
    </div>
  ) : latest && dirty ? (
    <div className="notice warn" role="status">
      <p>{editor} das Rezept inzwischen geändert. Wenn du speicherst, gilt deine Version.</p>
      <button className="btn soft small" onClick={() => load(latest.draft, latest.at)}>
        Neue Version laden, meine verwerfen
      </button>
    </div>
  ) : null;

  if (!id && !canAddRecipe(data)) {
    return (
      <Sheet title="📝 Neues Rezept" onClose={onClose}>
        <NoRoom />
      </Sheet>
    );
  }
  if (id && !rec) return <RecipeGone id={id} onClose={onClose} />;

  return (
    <>
      <Sheet
        title={id ? '✏️ Rezept bearbeiten' : from ? '✏️ Eigene Version' : '📝 Neues Rezept'}
        onClose={close}
        footer={
          leaving ? (
            <div className="recipe-leave" role="alertdialog" aria-label="Noch nicht gespeichert">
              <b>Noch nicht gespeichert. Trotzdem schließen?</b>
              <div className="btn-row">
                <button className="btn danger-ghost" onClick={back}>
                  Verwerfen
                </button>
                <button className="btn primary" onClick={() => setLeaving(false)}>
                  Weiter schreiben
                </button>
              </div>
            </div>
          ) : (
            <div className="recipe-foot">
              {warning}
              <button className="btn primary block" onClick={save} disabled={!ready}>
                {id ? 'Änderungen speichern' : from ? 'Als eigenes Rezept speichern' : 'Rezept speichern'}
              </button>
              {!ready && <p className="hint center">{draft.name.trim() ? 'Es fehlt noch eine Zutat oder ein Schritt.' : 'Gib deinem Gericht einen Namen, dann kannst du es speichern.'}</p>}
            </div>
          )
        }
      >
        <div className="recipe-form">
          {from && <p className="notice ok">Das ist eure Kopie. Das Original von Arta bleibt im Rezeptbuch.</p>}
          {restored && dirty && (
            <div className="notice info">
              <p>Hier ist dein letzter Stand, er war noch nicht gespeichert.</p>
              <button className="btn soft small" onClick={() => load(start.fresh, start.base)}>
                {id || from ? 'Verwerfen' : 'Neu anfangen'}
              </button>
            </div>
          )}

          <div className="recipe-name-row">
            <button className="recipe-emoji-btn" onClick={() => setPickEmoji((p) => !p)} aria-label="Symbol wählen" aria-expanded={pickEmoji}>
              {draft.emoji}
              <i aria-hidden="true">✎</i>
            </button>
            <input value={draft.name} onChange={(e) => edit({ name: e.target.value })} maxLength={MAX_RECIPE_NAME} placeholder="Wie heißt euer Gericht?" aria-label="Name" />
          </div>
          {pickEmoji && (
            <div className="recipe-emojis">
              {RECIPE_EMOJIS.map((e) => (
                <button
                  key={e}
                  className={cls(e === draft.emoji && 'active')}
                  onClick={() => {
                    edit({ emoji: e });
                    setPickEmoji(false);
                  }}
                >
                  {e}
                </button>
              ))}
            </div>
          )}

          <div className="field">
            <span className="field-label">Wann esst ihr das?</span>
            <Segmented value={draft.meal} onChange={(meal) => edit({ meal })} small options={MEAL_ORDER.map((m) => [m, MEAL_SHORT[m]])} />
          </div>

          <div className="recipe-box">
            <div>
              <span>⏱️ Dauer</span>
              <Stepper value={draft.minutes} onChange={(minutes) => edit({ minutes })} max={MAX_MINUTES} step={draft.minutes >= 90 ? 15 : 5} label="Min" />
            </div>
            <div>
              <span>🍽️ Zutaten für</span>
              <Stepper value={draft.portions} onChange={(portions) => edit({ portions })} max={MAX_PORTIONS} label={draft.portions === 1 ? 'Portion' : 'Portionen'} />
            </div>
          </div>

          <div className="recipe-part">
            <div className="recipe-part-head">
              <h3>Zutaten</h3>
              {draft.ingredients.length > 0 && <span className="muted">{draft.ingredients.length === 1 ? '1 Zutat' : `${draft.ingredients.length} Zutaten`}</span>}
            </div>
            {draft.ingredients.length > 0 ? (
              <ul className="recipe-ings">
                {draft.ingredients.map((ing, i) => (
                  <li key={i}>
                    <span className="grow">
                      <b>{ing.name}</b>
                      <span className="muted">{ingredientKcal(ing)}</span>
                    </span>
                    <button className="recipe-amount" onClick={() => setPicking(i)} aria-label={`Menge ändern: ${ing.name}, ${amountText(ing.qty, ing.unit)}`}>
                      {amountText(ing.qty, ing.unit)}
                    </button>
                    <button className="icon-btn small ghost" onClick={() => setIngredients(draft.ingredients.filter((_, j) => j !== i))} aria-label={`${ing.name} entfernen`}>
                      ✕
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="hint">Sucht eure Zutaten aus, Arta rechnet die Kalorien pro Portion aus.</p>
            )}
            {draft.ingredients.length < MAX_INGREDIENTS ? (
              <button className="btn dashed block" onClick={() => setPicking('neu')}>
                + Zutat hinzufügen
              </button>
            ) : (
              <p className="hint">Mehr als {MAX_INGREDIENTS} Zutaten passen nicht in ein Rezept.</p>
            )}
          </div>

          {showNutrition && (
            <div className="recipe-part">
              <div className="recipe-part-head">
                <h3>Pro Portion</h3>
                <button
                  className="link"
                  onClick={() => {
                    const next = manual ? null : n.kcal ? toText(n) : { kcal: '', protein: '', carbs: '', fat: '' };
                    setManual(next);
                    edit({ nutrition: next ? fromText(next) : undefined });
                  }}
                >
                  {manual ? 'Automatisch berechnen' : 'Selbst eintragen'}
                </button>
              </div>
              {manual ? (
                <div className="recipe-macros">
                  {MACROS.map(([key, label]) => (
                    <label key={key} className="field">
                      <span className="field-label">{label}</span>
                      <input
                        inputMode="decimal"
                        value={manual[key]}
                        placeholder={key === 'kcal' ? '450' : 'optional'}
                        onChange={(e) => {
                          const next = { ...manual, [key]: e.target.value.replace(/[^\d.,]/g, '').slice(0, 6) };
                          setManual(next);
                          edit({ nutrition: fromText(next) });
                        }}
                      />
                    </label>
                  ))}
                </div>
              ) : (
                <>
                  <div className="facts food">
                    {(
                      [
                        [n.kcal || '–', 'kcal'],
                        [`${n.protein} g`, 'Eiweiß'],
                        [`${n.carbs} g`, 'Kohlenh.'],
                        [`${n.fat} g`, 'Fett'],
                      ] as const
                    ).map(([value, label]) => (
                      <div key={label}>
                        <b>{value}</b>
                        <span>{label}</span>
                      </div>
                    ))}
                  </div>
                  <p className="hint">
                    {draft.ingredients.length ? 'Automatisch aus den Zutaten berechnet.' : 'Mit Zutaten rechnet Arta die Werte aus.'} {missing > 0 && missingText(missing)}
                  </p>
                </>
              )}
            </div>
          )}

          <div className="recipe-part">
            <div className="recipe-part-head">
              <h3>Zubereitung</h3>
            </div>
            <ol className="recipe-steps">
              {steps.map((s, i) => (
                <li key={i}>
                  <GrowingText
                    value={s}
                    onChange={(text) => edit({ steps: steps.map((x, j) => (j === i ? text : x)) })}
                    placeholder={i === 0 ? 'Was kommt zuerst?' : 'Und dann?'}
                    label={`Schritt ${i + 1}`}
                    maxLength={MAX_STEP_TEXT}
                    focus={focusStep === i}
                  />
                  {(steps.length > 1 || s) && (
                    <button
                      className="icon-btn small ghost"
                      onClick={() => {
                        setFocusStep(null);
                        edit({ steps: steps.filter((_, j) => j !== i) });
                      }}
                      aria-label={`Schritt ${i + 1} entfernen`}
                    >
                      ✕
                    </button>
                  )}
                </li>
              ))}
            </ol>
            {steps.at(-1)?.trim() && steps.length < MAX_STEPS && (
              <button
                className="btn dashed block"
                onClick={() => {
                  setFocusStep(steps.length);
                  edit({ steps: [...steps, ''] });
                }}
              >
                + Schritt hinzufügen
              </button>
            )}
          </div>

          <div className="field">
            <span className="field-label">💡 Tipp (optional)</span>
            <GrowingText value={draft.tip ?? ''} onChange={(tip) => edit({ tip })} placeholder="z. B. Schmeckt am nächsten Tag noch besser." label="Tipp" maxLength={MAX_TIP} />
          </div>

          <button className="recipe-more" onClick={() => setMore((m) => !m)} aria-expanded={more}>
            <span className="grow">
              <b>Weitere Angaben</b>
              <span className="muted">{details.length ? details.join(', ') : 'Art, Küche und Eigenschaften (alles optional)'}</span>
            </span>
            <span aria-hidden="true">{more ? '▴' : '▾'}</span>
          </button>
          {more && (
            <div className="recipe-details">
              <span className="field-label">Art des Gerichts</span>
              <Chips value={draft.category ?? ''} onChange={(c) => edit({ category: c && c !== draft.category ? c : undefined })} options={CATEGORY_ORDER.map((c) => [c, CATEGORY_LABEL[c]] as [typeof c | '', string])} />
              <span className="field-label">Küche</span>
              <Chips value={draft.cuisine ?? ''} onChange={(c) => edit({ cuisine: c && c !== draft.cuisine ? c : undefined })} options={CUISINE_ORDER.map((c) => [c, CUISINE_LABEL[c]] as [typeof c | '', string])} />
              <span className="field-label">Eigenschaften (für die Filter)</span>
              <div className="chips">
                {(Object.keys(TAG_LABEL) as RecipeTag[]).map((t) => (
                  <button key={t} className={cls('chip', draft.tags.includes(t) && 'active')} aria-pressed={draft.tags.includes(t)} onClick={() => toggleTag(t)}>
                    {TAG_LABEL[t]}
                  </button>
                ))}
              </div>
            </div>
          )}
          {conflict && (
            <p className="notice warn">
              Als {draft.tags.includes('vegan') ? 'vegan' : 'vegetarisch'} markiert, aber „{conflict}“ passt nicht dazu.
            </p>
          )}

          {id && saved?.own && (
            <div className="recipe-end">
              {asking ? (
                <DeleteRecipe
                  name={saved.name}
                  onKeep={() => setAsking(false)}
                  onDelete={() => {
                    keepDraft(draftKey);
                    actions.removeRecipe(id);
                    onClose();
                    showLove({ emoji: '🗑️', title: 'Rezept gelöscht', text: `„${saved.name}“ ist aus eurem Rezeptbuch verschwunden.`, tone: 'food' });
                  }}
                />
              ) : (
                <button className="btn danger-ghost" onClick={() => setAsking(true)}>
                  🗑️ Rezept löschen
                </button>
              )}
              <p className="hint center">Angelegt von {data.persons[saved.own.createdBy].name}. Ihr könnt es beide ändern.</p>
            </div>
          )}
        </div>
      </Sheet>

      {picking !== null && (
        <IngredientSheet
          key={picking}
          portions={draft.portions}
          initial={picking === 'neu' ? undefined : draft.ingredients[picking]}
          taken={draft.ingredients}
          onSave={(ing, stay) => {
            setIngredients(picking === 'neu' ? [...draft.ingredients, ing] : draft.ingredients.map((x, i) => (i === picking ? ing : x)));
            if (!stay) setPicking(null);
          }}
          onClose={() => setPicking(null)}
        />
      )}
    </>
  );
}

function ingredientKcal(ing: OwnIngredient): string {
  if (!ing.n) return 'eigene Zutat, ohne kcal';
  return `${ing.ref ? '' : 'eigene Zutat, '}${roughKcal(ing.n.kcal)} kcal`;
}

/** Textfeld, das mit dem Text mitwächst. */
function GrowingText({ value, onChange, placeholder, label, maxLength, focus }: { value: string; onChange: (v: string) => void; placeholder: string; label: string; maxLength: number; focus?: boolean }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight + 3}px`;
  }, [value]);
  useEffect(() => {
    if (focus) ref.current?.focus();
  }, [focus]);
  return <textarea ref={ref} className="growing" rows={1} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={label} maxLength={maxLength} />;
}

const PAGE = 12;

/** Zutat aussuchen (oder selbst schreiben) und Menge einstellen – liegt über dem Rezeptformular. */
function IngredientSheet({ portions, initial, taken, onSave, onClose }: { portions: number; initial?: OwnIngredient; taken: readonly OwnIngredient[]; onSave: (ing: OwnIngredient, stay: boolean) => void; onClose: () => void }) {
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const [item, setItem] = useState<CatalogItem | undefined>(() => catalogItem(initial?.ref));
  /** Selbst geschriebene Zutat statt einer aus der Liste. */
  const [custom, setCustom] = useState(() => (initial && !catalogItem(initial.ref) ? { name: initial.name, kcal: initial.n ? numberText(initial.n.kcal) : '' } : null));
  const [qty, setQty] = useState(initial?.qty ? qtyText(initial.qty) : '');
  const [unit, setUnit] = useState(initial?.unit ?? 'g');
  /** Von Hand getippte Mengen bleiben beim Wechsel der Einheit stehen („3“ g → „3“ EL). */
  const [typed, setTyped] = useState(false);
  const [added, setAdded] = useState('');

  const q = query.trim();
  const hits = !q && item ? [item] : searchCatalog(query);
  const amount = unit === TASTE ? 0 : parseQty(qty);
  const units = item ? unitsOf(item) : CUSTOM_UNITS;
  const inline = units.length <= 4 && !units.includes(TASTE);

  const pick = (next: CatalogItem) => {
    const first = startAmount(next, portions);
    setItem(next);
    setCustom(null);
    setQty(first.qty ? qtyText(first.qty) : '');
    setUnit(first.unit);
    setTyped(false);
    setAdded('');
    (document.activeElement as HTMLElement | null)?.blur();
  };
  const writeOwn = () => {
    setItem(undefined);
    setCustom({ name: q.slice(0, MAX_INGREDIENT_NAME).replace(/^./, (c) => c.toUpperCase()), kcal: '' });
    setQty('1');
    setUnit('Stück');
    setTyped(false);
    setAdded('');
  };
  const chooseUnit = (next: string) => {
    if (next !== TASTE && item && !typed) setQty(qtyText(convertQty(item, amount ?? 0, unit, next)));
    else if (next !== TASTE && !qty) setQty('1');
    setUnit(next);
  };

  let result: OwnIngredient | undefined;
  if (amount !== undefined) {
    if (item) result = ingredientFrom(item, amount, unit);
    else if (custom?.name.trim()) {
      const kcal = parseQty(custom.kcal);
      // Unverändert übernehmen, was schon dabeistand – auch Eiweiß & Co. aus einer anderen Arta-Version.
      const same = initial?.n && kcal !== undefined && custom.kcal === numberText(initial.n.kcal);
      result = { name: custom.name.trim(), qty: amount, unit, ...(same ? { n: initial.n } : kcal !== undefined ? { n: { kcal, protein: 0, carbs: 0, fat: 0 } } : {}) };
    }
  }

  const done = (stay: boolean) => {
    if (!result) return;
    onSave(result, stay);
    if (!stay) return;
    setAdded(result.name);
    setQuery('');
    setItem(undefined);
    setCustom(null);
    setLimit(PAGE);
  };

  const step = (dir: 1 | -1) => {
    setQty(qtyText(stepQty(amount || 1, unit, dir)));
    setTyped(false);
  };

  return (
    <Sheet
      title={initial ? '🥕 Zutat ändern' : '🥕 Zutat hinzufügen'}
      onClose={onClose}
      footer={
        (item || custom) && (
          <div className="recipe-foot">
            <div className="recipe-part-head">
              <b>{item?.name ?? (custom?.name.trim() || 'Eigene Zutat')}</b>
              {result && <b className="ing-kcal">{result.n ? `${roughKcal(result.n.kcal)} kcal` : 'ohne kcal'}</b>}
            </div>
            {!inline && <Chips className="scroll" value={unit} onChange={chooseUnit} options={units.map((u) => [u, u])} />}
            {(unit !== TASTE || inline) && (
              <div className="ing-amount">
                <span className="ing-qty">
                  <button className="icon-btn small" onClick={() => step(-1)} aria-label="Weniger">
                    −
                  </button>
                  <input
                    inputMode="decimal"
                    value={qty}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => {
                      setQty(e.target.value.replace(/[^\d.,/]/g, '').slice(0, 7));
                      setTyped(true);
                    }}
                    aria-label="Menge"
                    aria-invalid={amount === undefined}
                  />
                  <button className="icon-btn small" onClick={() => step(1)} aria-label="Mehr">
                    +
                  </button>
                </span>
                {inline ? <Segmented value={unit} onChange={chooseUnit} small fit options={units.map((u) => [u, u])} /> : <span className="muted">{unit}</span>}
              </div>
            )}
            <div className="btn-row">
              {!initial && (
                <button className="btn soft" onClick={() => done(true)} disabled={!result || taken.length + 1 >= MAX_INGREDIENTS}>
                  Noch eine
                </button>
              )}
              <button className="btn primary ing-done" onClick={() => done(false)} disabled={!result}>
                {initial ? 'Übernehmen' : 'Zur Zutatenliste'}
              </button>
            </div>
          </div>
        )
      }
    >
      <div className={cls('recipe-form', 'ing-form', !initial && 'tall')}>
        {added && !item && !custom && (
          <p className="notice ok" role="status">
            ✓ {added} ist dabei. Was kommt noch dazu?
          </p>
        )}
        {custom ? (
          <>
            <label className="field">
              <span className="field-label">Wie heißt die Zutat?</span>
              <input value={custom.name} onChange={(e) => setCustom({ ...custom, name: e.target.value })} maxLength={MAX_INGREDIENT_NAME} placeholder="z. B. Omas Gewürzmischung" />
            </label>
            <label className="field">
              <span className="field-label">Kalorien für diese Menge (optional)</span>
              <input inputMode="decimal" value={custom.kcal} onChange={(e) => setCustom({ ...custom, kcal: e.target.value.replace(/[^\d.,]/g, '').slice(0, 6) })} placeholder="z. B. 120" />
            </label>
            <button className="link" onClick={() => setCustom(null)}>
              Lieber aus der Liste aussuchen
            </button>
          </>
        ) : (
          <>
            <input
              className="search"
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setLimit(PAGE);
              }}
              placeholder="Zutat suchen, z. B. Kokosmilch …"
              aria-label="Zutat suchen"
            />
            {!q && !item && <span className="field-label">Oft gebraucht</span>}
            <div className="pick-list">
              {hits.slice(0, limit).map((c) => {
                const on = c.ref === item?.ref;
                return (
                  <button key={c.ref} className={cls('pick-row', on && 'on-plate')} onClick={() => !on && pick(c)} aria-pressed={on}>
                    <span className="pick-info">
                      <b>{c.name}</b>
                      <span className="muted">
                        {c.per100.kcal ? `${Math.round(c.per100.kcal)} kcal pro 100 ${c.base}` : 'ohne Kalorien'}
                        {!initial && taken.some((t) => t.ref === c.ref) && ' · schon dabei'}
                      </span>
                    </span>
                    <span className="pick-add">{on ? '✓' : '+'}</span>
                  </button>
                );
              })}
            </div>
            {hits.length > limit && (
              <button className="link" onClick={() => setLimit(limit + PAGE * 2)}>
                {hits.length - limit} weitere anzeigen
              </button>
            )}
            {q && !hits.length && <p className="hint">Dazu hat Arta keine Zutat gefunden.</p>}
            <span className="field-label">Nicht dabei?</span>
            <button className="recipe-more" onClick={writeOwn}>
              <span className="grow">
                <b>✏️ {q ? `„${q}“ als eigene Zutat anlegen` : 'Eigene Zutat anlegen'}</b>
                <span className="muted">Name und Menge reichen, Kalorien sind optional.</span>
              </span>
              <span aria-hidden="true">›</span>
            </button>
          </>
        )}
      </div>
    </Sheet>
  );
}

const qtyText = (qty: number) => String(Math.round(qty * 1000) / 1000).replace('.', ',');
