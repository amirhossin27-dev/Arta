import { EXERCISE_BY_ID } from '../data/exercises';
import { dailyQuestion } from './daily';
import { toKey } from './date';
import { occurrenceTitle, upcoming, type Occurrence } from './events';
import { routineStatus } from './routines';
import { burnedFor, mealsFor, notesFor, planFor, SLOT_LABEL, sumMeals } from './stats';
import { other, type AppData, type LoveNote, type MealEntry, type MealType, type PersonId, type PlanItem, type Routine, type Slot } from './types';

interface Base {
  id: string;
  /** Uhrzeit oder ein Wort („Abends“, „ganztags“) für die linke Spalte. */
  time: string;
  name: string;
  info: string;
  done: boolean;
}

export type TodayItem = Base & ({ kind: 'sport'; plan: PlanItem } | { kind: 'routine'; routine: Routine } | { kind: 'termin'; occurrence: Occurrence });

/** Wo Einheiten ohne Uhrzeit zwischen den anderen stehen. */
const SLOT_TIME: Record<Slot, string> = { morgens: '09:00', mittags: '13:00', abends: '19:00' };

/** Ein Termin ohne Ende gilt so lange als laufend. */
const EVENT_MINUTES = 60;

function plusMinutes(time: string, n: number): string {
  const [h, m] = time.split(':').map(Number);
  const t = h * 60 + m + n;
  return t >= 24 * 60 ? '24:00' : `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
}

/** Ist der Termin heute schon vorbei? Ganztägige und solche, die über Mitternacht gehen, sind es nicht. */
function isOver(o: Occurrence, today: string, now: string): boolean {
  const { time, endTime } = o.event;
  if (!time || o.end > today) return false;
  if (o.start < today) return !!endTime && endTime <= now;
  return (endTime && endTime > time ? endTime : plusMinutes(time, EVENT_MINUTES)) <= now;
}

/** Alles, was heute ansteht – Einheiten, eigene Routinen und Termine in einer Liste nach Uhrzeit. */
export function todayItems(d: AppData, today: string, me: PersonId, now: string): TodayItem[] {
  const rows: { sort: string; item: TodayItem }[] = [];

  for (const plan of planFor(d, today, me)) {
    const ex = EXERCISE_BY_ID[plan.exerciseId];
    const info = [ex.amount, plan.groupId && 'zusammen', plan.createdBy !== me && `von ${d.persons[plan.createdBy].name} eingeplant`].filter(Boolean).join(' · ');
    rows.push({
      sort: plan.time ?? SLOT_TIME[plan.slot],
      item: { kind: 'sport', id: `sport-${plan.id}`, time: plan.time ?? SLOT_LABEL[plan.slot].label, name: ex.name, info, done: plan.done, plan },
    });
  }

  const { routines, done } = routineStatus(d, today, me);
  for (const routine of routines) {
    rows.push({ sort: routine.time, item: { kind: 'routine', id: `routine-${routine.id}`, time: routine.time, name: routine.name, info: 'Routine', done: done.has(routine.id), routine } });
  }

  for (const o of upcoming(d, today, 0)) {
    const e = o.event;
    const timed = !!e.time && o.start === today;
    const who = e.who === 'both' ? 'Termin für euch beide' : e.who === me ? 'Dein Termin' : `Termin von ${d.persons[e.who].name}`;
    rows.push({
      sort: timed ? e.time! : '00:00',
      item: { kind: 'termin', id: `termin-${e.id}`, time: timed ? e.time! : 'ganztags', name: occurrenceTitle(o), info: e.place ? `${who} · ${e.place}` : who, done: isOver(o, today, now), occurrence: o },
    });
  }

  return rows.sort((a, b) => a.sort.localeCompare(b.sort)).map((r) => r.item);
}

/** Die nächsten Termine nach heute. */
export function soon(d: AppData, today: string, max: number, withinDays = 60): Occurrence[] {
  return upcoming(d, today, withinDays)
    .filter((o) => o.start > today)
    .slice(0, max);
}

/** Was heute noch gegessen werden kann (negativ: schon drüber). */
export function kcalLeft(d: AppData, date: string, person: PersonId): { eaten: number; budget: number; left: number } {
  const eaten = Math.round(sumMeals(mealsFor(d, date, person)).kcal);
  const budget = d.persons[person].kcalGoal + burnedFor(d, date, person);
  return { eaten, budget, left: budget - eaten };
}

const MAIN_MEALS: MealType[] = ['fruehstueck', 'mittag', 'abend'];

/** Für welche Hauptmahlzeit noch eine Idee hilft: die nächste offene ab `from` (nachmittags also das Abendessen). */
export function openMeal(meals: readonly MealEntry[], from: MealType = 'fruehstueck'): MealType | undefined {
  const start = MAIN_MEALS.indexOf(from === 'snack' ? 'abend' : from);
  return MAIN_MEALS.slice(start).find((meal) => !meals.some((m) => m.meal === meal));
}

export type LoveLine = { kind: 'note'; note: LoveNote; text: string } | { kind: 'question'; text: string };

/** Die eine Botschaft auf „Heute“: das Neueste, was dein Schatz heute geschrieben hat, sonst die Frage des Tages. */
export function loveLine(d: AppData, me: PersonId, today: string): LoveLine {
  const note = notesFor(d, me).inbox.find((n) => n.from === other(me) && toKey(new Date(n.createdAt)) === today);
  return note ? { kind: 'note', note, text: note.text } : { kind: 'question', text: dailyQuestion(today) };
}
