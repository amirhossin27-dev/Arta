import { useState, type MouseEvent } from 'react';
import {
  EXERCISE_BY_ID,
  LEVEL_LABEL,
  MUSCLE_BY_ID,
  MUSCLES,
  PLACE_LABEL,
  REGION_LABEL,
  type BodyRegion,
  type Exercise,
  type Muscle,
} from '../data/exercises';
import { celebrateDone } from '../lib/celebrate';
import { addDays, formatShort, relativeDay, startOfWeek, todayKey } from '../lib/date';
import { cls, usePeople } from '../lib/hooks';
import { heartBurst, showLove } from '../lib/love';
import { exerciseKcal } from '../lib/nutrition';
import { musclesThisWeek, planFor, SLOT_LABEL, SLOT_ORDER } from '../lib/stats';
import { actions, useData, type Who } from '../lib/store';
import type { PlanItem, Slot } from '../lib/types';
import { nav } from '../lib/ui';
import { Icon } from './icons';
import { Segmented, Sheet } from './ui';
import { Timer } from './Timer';

/** „4 Min“ – steckt die Dauer schon im Umfang, steht sie nicht doppelt da. */
const amountAndTime = (ex: Exercise) => (ex.amount.includes('Min') ? ex.amount : `${ex.amount}, ${ex.minutes} Min`);

/** Eine Übung als Zeile: Antippen zeigt sie, das Plus plant sie ein. */
export function ExerciseRow({ ex, date, planned }: { ex: Exercise; date: string; planned: boolean }) {
  return (
    <li className="line">
      <button className="line-main" onClick={() => nav.open({ type: 'exercise', id: ex.id, date })}>
        <b>{ex.name}</b>
        <span>
          {PLACE_LABEL[ex.place].label}, {amountAndTime(ex)}
        </span>
      </button>
      <button
        className={cls('line-act', planned && 'done')}
        onClick={() => nav.open({ type: 'exercise', id: ex.id, date, planFirst: true })}
        aria-label={planned ? `${ex.name} ist eingeplant, nochmal einplanen` : `${ex.name} einplanen`}
      >
        <Icon name={planned ? 'haken' : 'plus'} />
      </button>
    </li>
  );
}

/** Eine Einheit abhaken (mit kleiner Feier) oder wieder öffnen. */
export function togglePlan(item: PlanItem, e: MouseEvent) {
  const done = !item.done;
  actions.setPlanDone(item.id, done);
  if (!done) return;
  heartBurst(e, '💪', 6);
  heartBurst(e, '❤️', 4);
  celebrateDone(item.id);
}

/** Eine eingeplante Einheit. Der Plan vom Schatz lässt sich nur ansehen. */
export function PlanRow({ item, editable }: { item: PlanItem; editable: boolean }) {
  const data = useData();
  const ex = EXERCISE_BY_ID[item.exerciseId];
  const info = [ex.amount, item.groupId && 'zusammen', item.createdBy !== item.personId && `von ${data.persons[item.createdBy].name} eingeplant`];
  const circle = <span className="todo-circle">{item.done && <Icon name="haken" size={17} />}</span>;
  return (
    <li className={cls('todo', item.done && 'done', !editable && 'du')}>
      <span className="todo-time">{item.time ?? SLOT_LABEL[item.slot].label}</span>
      <button className="todo-main" onClick={() => nav.open({ type: 'exercise', id: ex.id, date: item.date })}>
        <b>{ex.name}</b>
        <span>{info.filter(Boolean).join(' · ')}</span>
      </button>
      {editable ? (
        <button className="todo-check" onClick={(e) => togglePlan(item, e)} aria-label={item.done ? `${ex.name} wieder öffnen` : `${ex.name} abhaken`}>
          {circle}
        </button>
      ) : (
        <span className="todo-check" role="img" aria-label={item.done ? 'erledigt' : 'noch offen'}>
          {circle}
        </span>
      )}
    </li>
  );
}

const REGIONS: BodyRegion[] = ['oben', 'mitte', 'unten'];

/** Welche Muskelgruppen in der Woche noch fehlen. Antippen zeigt alle. */
export function MuscleButton({ date, onOpen }: { date: string; onOpen: () => void }) {
  const data = useData();
  const { me } = usePeople();
  const hits = musclesThisWeek(data, date, me.id);
  const missing = MUSCLES.filter((m) => !hits.has(m.id)).map((m) => m.label);
  const rest = missing.length - 3;
  return (
    <button className="muscle-btn" onClick={onOpen}>
      <span>{missing.length ? `${weekName(date)} noch nicht trainiert` : weekName(date)}</span>
      <b>{missing.length ? `${missing.slice(0, 3).join(', ')}${rest > 0 ? ` und ${rest} weitere` : ''}` : 'Jede Muskelgruppe war dran'}</b>
    </button>
  );
}

function weekName(date: string): string {
  const week = startOfWeek(date);
  return week === startOfWeek(todayKey()) ? 'Diese Woche' : `Woche ab ${formatShort(week)}`;
}

/** Welche Muskelgruppen in der Woche schon dran waren – Antippen führt zu passenden Übungen. */
export function MuscleSheet({ date, onFind, onClose }: { date: string; onFind: (m: Muscle) => void; onClose: () => void }) {
  const data = useData();
  const { me } = usePeople();
  const hits = musclesThisWeek(data, date, me.id);
  const count = MUSCLES.filter((m) => hits.has(m.id)).length;
  return (
    <Sheet title="Muskel-Check" onClose={onClose}>
      <p className="muted">
        {weekName(date)}: {count} von {MUSCLES.length} Muskelgruppen
      </p>
      {REGIONS.map((r) => (
        <div key={r} className="muscle-region">
          <h3>{REGION_LABEL[r].label}</h3>
          <div className="muscle-chips">
            {MUSCLES.filter((m) => m.region === r).map((m) => {
              const n = hits.get(m.id) ?? 0;
              return (
                <button key={m.id} className={cls('chip', n > 0 && 'hit')} onClick={() => onFind(m.id)}>
                  {m.label}
                  {n > 0 && <small> {n}×</small>}
                </button>
              );
            })}
          </div>
        </div>
      ))}
      <p className="hint">
        {count === MUSCLES.length
          ? 'Ganzkörper-Woche geschafft, jede Muskelgruppe war dran!'
          : 'Gelb war schon dran. Es zählen deine erledigten Einheiten von Montag bis Sonntag. Tipp auf eine Muskelgruppe, um passende Übungen zu finden.'}
      </p>
    </Sheet>
  );
}

function guessSlot(): Slot {
  const h = new Date().getHours();
  return h < 11 ? 'morgens' : h < 16 ? 'mittags' : 'abends';
}

function PlanForm({ ex, defaultDate, onDone }: { ex: Exercise; defaultDate: string; onDone: () => void }) {
  const { me, partner } = usePeople();
  const [who, setWho] = useState<Who>(ex.place === 'zusammen' ? 'both' : 'me');
  const [slot, setSlot] = useState<Slot>(guessSlot);
  const [time, setTime] = useState('');
  const today = todayKey();
  const [date, setDate] = useState(defaultDate < today ? today : defaultDate);
  const days = Array.from({ length: 14 }, (_, i) => addDays(today, i));

  const submit = () => {
    actions.addPlan({ date, exerciseId: ex.id, slot, time, who });
    const text =
      who === 'partner'
        ? `Für ${partner.name} eingeplant – eine kleine Challenge mit Liebe! 😜`
        : who === 'both'
          ? 'Gemeinsam eingeplant! Zusammen macht’s doppelt Spaß. 💞'
          : 'Eingeplant! Du schaffst das. 💪';
    showLove({ emoji: '📅', title: `${ex.name} · ${relativeDay(date)}`, text, tone: 'sport' });
    onDone();
  };

  return (
    <div className="inset plan-form">
      <h3>Einplanen</h3>
      <label className="field-label">Für wen?</label>
      <Segmented
        fit
        value={who}
        onChange={setWho}
        options={[
          ['me', `${me.emoji} Mich`],
          ['partner', `${partner.emoji} ${partner.name}`],
          ['both', 'Uns beide'],
        ]}
      />
      <label className="field-label">Wann?</label>
      <Segmented value={slot} onChange={setSlot} options={SLOT_ORDER.map((s) => [s, `${SLOT_LABEL[s].emoji} ${SLOT_LABEL[s].label}`])} />
      <div className="field-row">
        <label className="field">
          <span className="field-label">Tag</span>
          <select value={date} onChange={(e) => setDate(e.target.value)}>
            {days.map((d) => (
              <option key={d} value={d}>
                {relativeDay(d, today)}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span className="field-label">Uhrzeit (optional)</span>
          <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
        </label>
      </div>
      <button className="btn primary block" onClick={submit}>
        Einplanen
      </button>
    </div>
  );
}

/** Steht die Übung an dem Tag in deinem Plan: hier abhaken oder wieder herausnehmen. */
function PlannedBox({ item, onClose }: { item: PlanItem; onClose: () => void }) {
  return (
    <div className="inset planned-box">
      <h3>
        {item.done ? 'Geschafft' : 'Eingeplant'}: {relativeDay(item.date)}, {item.time ?? SLOT_LABEL[item.slot].label.toLowerCase()}
      </h3>
      <div className="btn-row">
        <button
          className={cls('btn', item.done ? 'soft' : 'primary')}
          onClick={(e) => {
            togglePlan(item, e);
            onClose();
          }}
        >
          {item.done ? 'Wieder öffnen' : 'Geschafft'}
        </button>
        <button
          className="btn soft"
          onClick={() => {
            actions.removePlan(item.id);
            onClose();
          }}
        >
          Aus dem Plan nehmen
        </button>
      </div>
    </div>
  );
}

export function ExerciseSheet({ id, date, planFirst, onClose }: { id: string; date?: string; planFirst?: boolean; onClose: () => void }) {
  const ex = EXERCISE_BY_ID[id];
  const { me, partner } = usePeople();
  const data = useData();
  if (!ex) return null;
  const mine = planFor(data, date ?? todayKey(), me.id).filter((p) => p.exerciseId === id);
  const item = mine.find((p) => !p.done) ?? mine[0];
  const form = <PlanForm ex={ex} defaultDate={date ?? todayKey()} onDone={onClose} />;
  return (
    <Sheet title={ex.name} onClose={onClose}>
      <div className="badges">
        <span className="badge">{PLACE_LABEL[ex.place].label}</span>
        <span className="badge">{ex.category}</span>
        <span className="badge">{LEVEL_LABEL[ex.level]}</span>
        {ex.outdoor && <span className="badge">Draußen</span>}
      </div>
      <p className="lead">{ex.description}</p>
      <div className="facts">
        <div>
          <b>{ex.amount}</b>
          <span>Umfang</span>
        </div>
        <div>
          <b>{ex.minutes} Min</b>
          <span>Dauer</span>
        </div>
        <div>
          <b>~{exerciseKcal(ex, me.weightKg)}</b>
          <span>kcal {me.name}</span>
        </div>
        <div>
          <b>~{exerciseKcal(ex, partner.weightKg)}</b>
          <span>kcal {partner.name}</span>
        </div>
      </div>
      {ex.muscles.length > 0 && (
        <>
          <h3>{ex.category === 'Mobilität' ? 'Das lockerst du' : 'Das trainierst du'}</h3>
          <div className="badges">
            {ex.muscles.map((m, i) => (
              <span key={m} className={cls('badge', i === 0 && 'muscle-main')}>
                {MUSCLE_BY_ID[m].label}
              </span>
            ))}
          </div>
        </>
      )}
      {!planFirst && item && <PlannedBox item={item} onClose={onClose} />}
      {planFirst && form}
      <h3>So geht’s</h3>
      <ol className="steps">
        {ex.steps.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ol>
      {ex.tip && <p className="tip">{ex.tip}</p>}
      {ex.timer && (
        <>
          <h3>Timer</h3>
          <Timer seconds={ex.timer} />
        </>
      )}
      {!planFirst && form}
    </Sheet>
  );
}
