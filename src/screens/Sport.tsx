import { useRef, useState } from 'react';
import { EXERCISES, EXERCISE_BY_ID, MUSCLES, PLACE_LABEL, type Exercise, type ExerciseCategory, type Muscle } from '../data/exercises';
import { ExerciseRow, MuscleButton, MuscleSheet, PlanRow } from '../components/exercise';
import { Figure } from '../components/figures';
import { FilterGroup, FilterSheet, SearchBar } from '../components/filter';
import { WeekBar } from '../components/goals';
import { StepsSection } from '../components/steps';
import { Chips, Empty, Segmented, WeekStrip } from '../components/ui';
import { dailyUnits } from '../lib/daily';
import { todayKey } from '../lib/date';
import { usePeople } from '../lib/hooks';
import { activeMinutes, burnedFor, planFor, SLOT_LABEL } from '../lib/stats';
import { useData } from '../lib/store';
import type { PlanItem, Place } from '../lib/types';
import { nav, useUI } from '../lib/ui';

type View = 'heute' | 'uebungen';

/** So viele Übungen zeigt die Liste auf einmal, der Rest kommt per „Mehr anzeigen“. */
const PAGE = 20;

const CATEGORIES: ExerciseCategory[] = ['Kraft', 'Cardio', 'Core', 'Ausdauer', 'Mobilität'];

/** Die eine Hauptsache unter Sport: die nächste Einheit, sonst ein Vorschlag oder das Tagesergebnis. */
function NextUnit({ date, plan, idea }: { date: string; plan: PlanItem[]; idea?: Exercise }) {
  const data = useData();
  const { me } = usePeople();
  const today = todayKey();
  const next = plan.find((p) => !p.done);
  if (!next && plan.length) {
    return (
      <div className="next-unit">
        <div>
          <p>{plan.length === 1 ? 'Eine Einheit' : `${plan.length} Einheiten`}</p>
          <h2>Alles geschafft</h2>
          <p>
            {activeMinutes(data, date, me.id)} Min aktiv, {burnedFor(data, date, me.id)} kcal verbrannt
          </p>
        </div>
      </div>
    );
  }
  const ex = next ? EXERCISE_BY_ID[next.exerciseId] : date >= today ? idea : undefined;
  if (!ex) return <p className="muted">An diesem Tag war nichts geplant.</p>;
  const when = next && (next.time ?? SLOT_LABEL[next.slot].label.toLowerCase());
  return (
    <div className="next-unit">
      <Figure category={ex.category} />
      <div className="next-unit-row">
        <div>
          <p>{!next ? 'Vorschlag für dich' : date === today ? `Als Nächstes, ${when}` : date > today ? `Geplant, ${when}` : 'Noch offen'}</p>
          <h2>{ex.name}</h2>
          <p>{ex.amount}</p>
        </div>
        <button className="btn dark" onClick={() => nav.open({ type: 'exercise', id: ex.id, date, planFirst: !next })}>
          {next ? 'Starten' : 'Einplanen'}
        </button>
      </div>
    </div>
  );
}

/** Ansicht „Heute“: Wochenziel, nächste Einheit, dein Plan, ein paar Ideen und die Schritte. */
function SportDay() {
  const data = useData();
  const { me, partner } = usePeople();
  const { sportDate: date } = useUI();
  const [allIdeas, setAllIdeas] = useState(false);

  const plan = planFor(data, date, me.id);
  const theirs = planFor(data, date, partner.id);
  const planned = new Set(plan.map((p) => p.exerciseId));
  const units = dailyUnits(date);
  const groups = [units.zuhause, units.draussen, units.zusammen].map((g) => g.filter((e) => !planned.has(e.id)));
  const suggestion = plan.length ? undefined : groups[0][0];
  const ideas = groups.map((g) => g.filter((e) => e !== suggestion));
  const count = ideas.flat().length;

  return (
    <>
      <WeekStrip value={date} onChange={nav.setSportDate} marks={(k) => planFor(data, k, me.id).length} />
      {date !== todayKey() && (
        <button className="link center-link" onClick={() => nav.setSportDate(todayKey())}>
          Zurück zu heute
        </button>
      )}
      <WeekBar />
      <NextUnit date={date} plan={plan} idea={suggestion} />

      {plan.length > 0 && (
        <div className="list-section">
          <div className="list-head">
            <h2>Dein Plan</h2>
            <span className="list-info">
              {plan.filter((p) => p.done).length} von {plan.length} erledigt
            </span>
          </div>
          <ul className="todos">
            {plan.map((p) => (
              <PlanRow key={p.id} item={p} editable />
            ))}
          </ul>
        </div>
      )}

      {theirs.length > 0 && (
        <div className="list-section">
          <div className="list-head">
            <h2>Plan von {partner.name}</h2>
            <button className="list-more" onClick={() => nav.open({ type: 'cheer' })}>
              Anfeuern
            </button>
          </div>
          <ul className="todos">
            {theirs.map((p) => (
              <PlanRow key={p.id} item={p} editable={false} />
            ))}
          </ul>
        </div>
      )}

      {date >= todayKey() && count > 0 && (
        <div className="list-section">
          <div className="list-head">
            <h2>{date === todayKey() ? 'Ideen für heute' : 'Ideen für diesen Tag'}</h2>
            <button className="list-more" onClick={() => setAllIdeas((a) => !a)} aria-expanded={allIdeas}>
              {allIdeas ? 'Weniger' : `Alle ${count}`}
            </button>
          </div>
          <ul className="lines">
            {(allIdeas ? ideas.flat() : ideas.flatMap((g) => g.slice(0, 1))).map((ex) => (
              <ExerciseRow key={ex.id} ex={ex} date={date} planned={false} />
            ))}
          </ul>
        </div>
      )}

      <StepsSection date={date} />
    </>
  );
}

/** Ansicht „Übungen“: alle durchsuchen und filtern, dazu der Muskel-Check. */
function Exercises() {
  const data = useData();
  const { me } = usePeople();
  const { sportDate: date } = useUI();
  const [place, setPlace] = useState<'alle' | Place>('alle');
  const [cat, setCat] = useState<'alle' | ExerciseCategory>('alle');
  const [muscle, setMuscle] = useState<'alle' | Muscle>('alle');
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const [sheet, setSheet] = useState<'filter' | 'muskeln' | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const planned = new Set(planFor(data, date, me.id).map((p) => p.exerciseId));
  const active = [place, cat, muscle].filter((f) => f !== 'alle').length;
  const text = query.trim().toLowerCase();
  const list = EXERCISES.filter(
    (e) =>
      (place === 'alle' || e.place === place) &&
      (cat === 'alle' || e.category === cat) &&
      (muscle === 'alle' || e.muscles.includes(muscle)) &&
      (!text || e.name.toLowerCase().includes(text)),
  );
  const found = `${list.length} ${list.length === 1 ? 'Übung' : 'Übungen'}`;

  const change = (fn: () => void) => {
    fn();
    setLimit(PAGE);
  };
  const reset = () =>
    change(() => {
      setPlace('alle');
      setCat('alle');
      setMuscle('alle');
      setQuery('');
    });

  return (
    <>
      <SearchBar value={query} onChange={(q) => change(() => setQuery(q))} placeholder={`${EXERCISES.length} Übungen durchsuchen`} active={active} onFilter={() => setSheet('filter')} />
      <MuscleButton date={date} onOpen={() => setSheet('muskeln')} />
      <div ref={listRef} className="list-section scroll-anchor">
        {(active > 0 || text) && (
          <div className="list-head">
            <span className="list-info">{found}</span>
            <button className="list-more" onClick={reset}>
              Filter zurücksetzen
            </button>
          </div>
        )}
        <ul className="lines">
          {list.slice(0, limit).map((ex) => (
            <ExerciseRow key={ex.id} ex={ex} date={date} planned={planned.has(ex.id)} />
          ))}
        </ul>
        {!list.length && <Empty emoji="🤷" title="Keine Übung gefunden" />}
      </div>
      {list.length > limit && (
        <button className="btn soft block" onClick={() => setLimit(limit + PAGE * 2)}>
          Mehr anzeigen ({list.length - limit} weitere)
        </button>
      )}

      {sheet === 'filter' && (
        <FilterSheet result={`${found} zeigen`} onReset={active || text ? reset : undefined} onClose={() => setSheet(null)}>
          <FilterGroup title="Wo?">
            <Chips value={place} onChange={(p) => change(() => setPlace(p))} options={[['alle', 'Überall'], ...(['zuhause', 'draussen', 'zusammen'] as const).map((p): [Place, string] => [p, PLACE_LABEL[p].label])]} />
          </FilterGroup>
          <FilterGroup title="Was?">
            <Chips value={cat} onChange={(c) => change(() => setCat(c))} options={[['alle', 'Alles'], ...CATEGORIES.map((c): [ExerciseCategory, string] => [c, c])]} />
          </FilterGroup>
          <FilterGroup title="Welche Muskeln?">
            <Chips value={muscle} onChange={(m) => change(() => setMuscle(m))} options={[['alle', 'Alle'], ...MUSCLES.map((m): [Muscle, string] => [m.id, m.label])]} />
          </FilterGroup>
        </FilterSheet>
      )}
      {sheet === 'muskeln' && (
        <MuscleSheet
          date={date}
          onFind={(m) => {
            reset();
            setMuscle(m);
            setSheet(null);
            requestAnimationFrame(() => listRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
          }}
          onClose={() => setSheet(null)}
        />
      )}
    </>
  );
}

export function Sport() {
  const [view, setView] = useState<View>('heute');
  return (
    <section className="screen">
      <Segmented
        value={view}
        onChange={setView}
        options={[
          ['heute', 'Heute'],
          ['uebungen', 'Übungen'],
        ]}
      />
      {view === 'heute' ? <SportDay /> : <Exercises />}
    </section>
  );
}
