import { describe, expect, it } from 'vitest';
import { emptyData } from '../store';
import { kcalLeft, loveLine, openMeal, soon, todayItems } from '../today';
import type { AppData, CalEvent, LoveNote, MealEntry, MealType, PersonId, PlanItem, Routine } from '../types';

const TODAY = '2026-12-27';
const at = (day: string, time: string) => new Date(`${day}T${time}:00`).getTime();

const plan = (id: string, extra: Partial<PlanItem> = {}): PlanItem => ({ id, date: TODAY, personId: 'a', exerciseId: 'plank', slot: 'abends', createdBy: 'a', done: false, updatedAt: 1, ...extra });
const event = (id: string, extra: Partial<CalEvent> = {}): CalEvent => ({ id, title: id, emoji: '🎬', date: TODAY, who: 'both', tz: 'Europe/Berlin', createdBy: 'a', createdAt: 1, updatedAt: 1, ...extra });
const note = (id: string, from: PersonId, createdAt: number, extra: Partial<LoveNote> = {}): LoveNote => ({ id, from, to: from === 'a' ? 'b' : 'a', text: id, kind: 'note', surprise: false, seen: false, createdAt, updatedAt: createdAt, ...extra });
const routine = (id: string, time: string): Routine => ({ id, emoji: '💧', name: id, time, remind: false });

function data(parts: { plan?: PlanItem[]; events?: CalEvent[]; notes?: LoveNote[]; routines?: Routine[]; done?: string[] }): AppData {
  const d = emptyData();
  d.persons.b.name = 'Sara';
  const byId = <T extends { id: string }>(list: T[] = []) => Object.fromEntries(list.map((x) => [x.id, x]));
  d.plan = byId(parts.plan);
  d.events = byId(parts.events);
  d.notes = byId(parts.notes);
  d.persons.a.routines = parts.routines;
  if (parts.done) d.routineDays[`${TODAY}-a`] = { id: `${TODAY}-a`, date: TODAY, personId: 'a', done: parts.done, total: parts.routines?.length ?? 0, updatedAt: 1 };
  return d;
}

const names = (d: AppData, now = '12:00') => todayItems(d, TODAY, 'a', now).map((i) => `${i.time} ${i.name}`);

describe('Heute noch', () => {
  it('mischt Einheiten, Routinen und Termine nach Uhrzeit', () => {
    const d = data({
      plan: [plan('p1', { time: '18:30' }), plan('p2', { exerciseId: 'glute-bridge' })],
      routines: [routine('Wasser', '18:00')],
      events: [event('Kino', { time: '20:15' }), event('Urlaub', { endDate: '2026-12-30' })],
    });
    expect(names(d)).toEqual(['ganztags Urlaub', '18:00 Wasser', '18:30 Unterarmstütz (Plank)', 'Abends Glute Bridge', '20:15 Kino']);
  });

  it('zeigt nur den eigenen Plan von heute', () => {
    const d = data({ plan: [plan('meins'), plan('fremd', { personId: 'b' }), plan('morgen', { date: '2026-12-28' }), plan('weg', { deleted: true })] });
    expect(todayItems(d, TODAY, 'a', '12:00').map((i) => i.id)).toEqual(['sport-meins']);
  });

  it('sagt dazu, wenn etwas gemeinsam oder vom Schatz eingeplant ist', () => {
    const [item] = todayItems(data({ plan: [plan('p', { groupId: 'g', createdBy: 'b' })] }), TODAY, 'a', '12:00');
    expect(item.info).toMatch(/ · zusammen · von Sara eingeplant$/);
  });

  it('nennt bei Terminen, für wen sie sind, und den Ort', () => {
    const d = data({ events: [event('eins', { time: '10:00' }), event('zwei', { time: '11:00', who: 'a', place: 'Praxis' }), event('drei', { time: '12:00', who: 'b' })] });
    expect(todayItems(d, TODAY, 'a', '09:00').map((i) => i.info)).toEqual(['Termin für euch beide', 'Dein Termin · Praxis', 'Termin von Sara']);
  });

  it('erledigt: abgehakte Einheiten und Routinen, vergangene Termine', () => {
    const d = data({
      plan: [plan('p', { done: true })],
      routines: [routine('Vitamin', '08:00'), routine('Wasser', '18:00')],
      done: ['Vitamin'],
      events: [event('kurz', { time: '09:00', endTime: '09:30' }), event('ohneEnde', { time: '11:30' }), event('nachts', { time: '10:00', endTime: '02:00' })],
    });
    const done = todayItems(d, TODAY, 'a', '12:00').filter((i) => i.done);
    expect(done.map((i) => i.id)).toEqual(['routine-Vitamin', 'termin-kurz', 'sport-p']);
    // Ohne Ende läuft ein Termin eine Stunde.
    expect(todayItems(d, TODAY, 'a', '12:30').find((i) => i.id === 'termin-ohneEnde')?.done).toBe(true);
  });
});

describe('Mehrtägige Termine', () => {
  it('stehen auch an den Folgetagen da, bis sie vorbei sind', () => {
    const d = data({ events: [event('Urlaub', { date: '2026-12-25', endDate: TODAY }), event('vorbei', { date: '2026-12-24', endDate: '2026-12-26' })] });
    expect(names(d)).toEqual(['ganztags Urlaub']);
  });
});

describe('Demnächst', () => {
  it('beginnt morgen und nimmt nur die nächsten', () => {
    const d = data({ events: [event('heute', { time: '20:00' }), event('zweiter', { date: '2026-12-31' }), event('erster', { date: '2026-12-28' }), event('fern', { date: '2027-08-01' })] });
    expect(soon(d, TODAY, 5).map((o) => o.event.id)).toEqual(['erster', 'zweiter']);
    expect(soon(d, TODAY, 1).map((o) => o.event.id)).toEqual(['erster']);
  });
});

describe('Übrige Kalorien', () => {
  it('rechnet Tagesziel plus Sport minus Essen', () => {
    const d = data({ plan: [plan('p', { done: true })] });
    d.meals.m = { id: 'm', date: TODAY, personId: 'a', meal: 'mittag', name: 'Suppe', emoji: '🍲', kcal: 500, protein: 0, carbs: 0, fat: 0, createdBy: 'a', updatedAt: 1 };
    const k = kcalLeft(d, TODAY, 'a');
    expect(k.eaten).toBe(500);
    expect(k.budget).toBeGreaterThan(d.persons.a.kcalGoal);
    expect(k.left).toBe(k.budget - 500);
  });
});

describe('Botschaft auf Heute', () => {
  it('zeigt die neueste Botschaft vom Schatz von heute', () => {
    const d = data({ notes: [note('früh', 'b', at(TODAY, '08:00')), note('spät', 'b', at(TODAY, '11:00')), note('von mir', 'a', at(TODAY, '11:30'))] });
    expect(loveLine(d, 'a', TODAY)).toMatchObject({ kind: 'note', text: 'spät' });
  });

  it('fällt auf die Frage des Tages zurück und verrät keine Überraschung', () => {
    const d = data({ notes: [note('gestern', 'b', at('2026-12-26', '20:00')), note('geheim', 'b', at(TODAY, '09:00'), { surprise: true })] });
    expect(loveLine(d, 'a', TODAY).kind).toBe('question');
  });
});

describe('Idee fürs Essen', () => {
  const eaten = (...meals: MealType[]) => meals.map((meal, i) => ({ id: String(i), meal }) as MealEntry);

  it('nimmt die erste Hauptmahlzeit, die noch offen ist', () => {
    expect(openMeal([])).toBe('fruehstueck');
    expect(openMeal(eaten('fruehstueck'))).toBe('mittag');
  });

  it('schlägt am Abend kein Frühstück mehr vor', () => {
    expect(openMeal([], 'abend')).toBe('abend');
    expect(openMeal([], 'snack')).toBe('abend');
  });

  it('schweigt, wenn alles gegessen ist', () => {
    expect(openMeal(eaten('abend'), 'abend')).toBeUndefined();
  });
});
