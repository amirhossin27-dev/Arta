import { addDays, diffDays } from './date';
import { alive } from './stats';
import type { AppData, CycleDay, CycleSettings, Period, PersonId } from './types';

/**
 * Zyklus-Rechnung nach der Kalendermethode: Die zweite Zyklushälfte (Lutealphase) ist recht
 * konstant ~14 Tage lang, deshalb liegt der Eisprung etwa 14 Tage vor der nächsten Periode.
 * Alles hier ist eine Schätzung aus euren Einträgen – kein Verhütungsmittel.
 */

export type PhaseId = 'menstruation' | 'follikel' | 'eisprung' | 'luteal' | 'spaet';
export type Fertility = 'niedrig' | 'mittel' | 'hoch';

export const LUTEAL_DAYS = 14;
export const DEFAULT_CYCLE = 28;
export const DEFAULT_PERIOD = 5;
/** Abstände außerhalb dieses Bereichs sind kein normaler Zyklus und zählen nicht zum Schnitt. */
const MIN_GAP = 18;
const MAX_GAP = 60;
/** Ist ein Abstand so viel länger als üblich, fehlt dazwischen vermutlich ein Eintrag (zwei Zyklen am Stück). */
const MISSED_FACTOR = 1.6;
const HISTORY = 6;
/** Zwei Periodenbeginne so dicht hintereinander gehören zur selben Periode. */
export const MERGE_DAYS = 10;
/** Wie lange nach Beginn man eine offene Periode noch beenden kann. */
const OPEN_DAYS = 14;
/** Früher als an diesem Zyklustag gilt ein Eisprung als Tippfehler beim Ovulationstest. */
const MIN_OVULATION = 8;
/** Mehr pro Tag braucht keine Statistik. 😉 */
export const MAX_LOVE = 5;

export interface CycleStats {
  cycleLength: number;
  periodLength: number;
  /** Anzahl gemessener Zyklen im Schnitt (0 = noch der eingestellte Standardwert). */
  measured: number;
  shortest?: number;
  longest?: number;
  /** Längster Abstand, der noch als ein Zyklus durchgeht – darüber fehlt vermutlich eine Periode. */
  maxGap: number;
  /** Anzahl Perioden mit eingetragenem Ende im Schnitt (0 = noch der eingestellte Standardwert). */
  measuredPeriods: number;
}

export interface DayInfo {
  cycleDay?: number;
  phase?: PhaseId;
  fertility?: Fertility;
  ovulation?: boolean;
  period?: 'logged' | 'predicted';
  /** Liegt in der Zukunft – also nur eine Prognose. */
  predicted: boolean;
  /** Der Eisprung dieses Zyklus stammt aus einem positiven Ovulationstest. */
  byTest?: boolean;
  /** Hier fehlt vermutlich eine Periode – über den Tag lässt sich nichts sagen. */
  missing?: boolean;
}

export interface Cycle {
  settings: CycleSettings;
  owner: PersonId;
  today: string;
  /** Perioden der Person, älteste zuerst. */
  periods: Period[];
  stats: CycleStats;
  last?: Period;
  /** Heute ist ein (eingetragener oder angenommener) Periodentag. */
  current?: Period;
  /** Periode ohne eingetragenes Ende, die man noch beenden kann. */
  open?: Period;
  /** Erster vorhergesagter Periodenbeginn (fehlt in der Schwangerschaft und nach langer Zeit ohne Eintrag). */
  next?: string;
  /** Tage seit dem erwarteten Beginn (0 = nicht überfällig). */
  lateBy: number;
  /** So lange überfällig, dass wahrscheinlich eine Periode nicht eingetragen wurde. */
  stale: boolean;
  /** Tag des positiven Schwangerschaftstests in diesem Zyklus – ab dann ruht die Vorhersage. */
  pregnant?: string;
  /** Die nächsten drei erwarteten Periodenbeginne. */
  predictions: string[];
  /** Nächstes (oder laufendes) fruchtbares Fenster mit Eisprung. */
  fertile?: Window;
  /** Erwartete Länge des laufenden Zyklus – ein positiver Ovulationstest kann sie verschieben. */
  length: number;
  /** Eisprung im laufenden Zyklus (Zyklustag und Datum). */
  ovDay: number;
  ovulation?: string;
  /** Eisprung-Zyklustag je Periodenbeginn, wenn ihn ein positiver Ovulationstest verrät. */
  lhOvulation: Record<string, number>;
  todayInfo: DayInfo;
}

/** Fruchtbares Fenster: 5 Tage vor dem Eisprung bis 1 Tag danach. */
export interface Window {
  start: string;
  end: string;
  ovulation: string;
}

export function windowAround(ovulation: string): Window {
  return { start: addDays(ovulation, -5), end: addDays(ovulation, 1), ovulation };
}

const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

export function ovulationDay(cycleLength: number): number {
  return Math.max(cycleLength - LUTEAL_DAYS, 1);
}

export function phaseFor(day: number, cycleLength: number, periodLength: number, ov = ovulationDay(cycleLength)): PhaseId {
  // Der Tag nach dem Zyklus ist der erwartete Beginn – überfällig ist die Periode erst danach.
  if (day > cycleLength + 1) return 'spaet';
  if (day <= periodLength) return 'menstruation';
  if (day >= ov - 1 && day <= ov + 1) return 'eisprung';
  return day < ov ? 'follikel' : 'luteal';
}

/** Spermien überleben bis zu 5 Tage, die Eizelle 12–24 Stunden: fruchtbar sind ca. 5 Tage davor bis 1 Tag danach. */
export function fertilityFor(day: number, cycleLength: number, ov = ovulationDay(cycleLength)): Fertility {
  if (day > cycleLength) return 'niedrig';
  const rel = day - ov;
  if (rel >= -2 && rel <= 0) return 'hoch';
  if (rel >= -5 && rel <= 1) return 'mittel';
  return 'niedrig';
}

/**
 * Haben beide Handys denselben Beginn an verschiedenen Tagen eingetragen, landen nach dem Sync
 * zwei Einträge kurz hintereinander – die gehören zur selben Periode. Älteste zuerst.
 */
function periodGroups(d: AppData, person: PersonId): Period[][] {
  const sorted = alive(d.periods)
    .filter((p) => p.personId === person)
    .sort((a, b) => a.start.localeCompare(b.start));
  const out: Period[][] = [];
  for (const p of sorted) {
    const group = out[out.length - 1];
    if (group && diffDays(group[0].start, p.start) < MERGE_DAYS) group.push(p);
    else out.push([p]);
  }
  return out;
}

const mergeGroup = (group: Period[]): Period =>
  group.length === 1 ? group[0] : { ...group[0], end: group.flatMap((p) => p.end ?? []).sort().pop() };

/** Perioden der Person, älteste zuerst; doppelte Einträge sind zusammengefasst. */
export function periodsOf(d: AppData, person: PersonId): Period[] {
  return periodGroups(d, person).map(mergeGroup);
}

/** Eine (zusammengefasste) Periode mit allen Einträgen, aus denen sie besteht – zum Ändern und Löschen. */
export function periodWithParts(d: AppData, id: string): { period: Period; parts: Period[] } | undefined {
  const p = d.periods[id];
  if (!p || p.deleted) return undefined;
  const parts = periodGroups(d, p.personId).find((g) => g.some((x) => x.id === id));
  return parts && { period: mergeGroup(parts), parts };
}

/** Der übliche Abstand: Median aus Einträgen und eingestelltem Wert – ein einzelner Ausreißer ändert daran nichts. */
function usualGap(gaps: number[], settings: CycleSettings): number {
  const sorted = [...gaps, settings.cycleLength].sort((a, b) => a - b);
  return sorted[Math.floor((sorted.length - 1) / 2)];
}

export function cycleStats(periods: Period[], settings: CycleSettings): CycleStats {
  const gaps: number[] = [];
  for (let i = 1; i < periods.length; i++) {
    const g = diffDays(periods[i - 1].start, periods[i].start);
    if (g >= MIN_GAP && g <= MAX_GAP) gaps.push(g);
  }
  const maxGap = Math.min(MAX_GAP, Math.floor(usualGap(gaps.slice(-2 * HISTORY), settings) * MISSED_FACTOR));
  const recent = gaps.filter((g) => g <= maxGap).slice(-HISTORY);
  const lengths = periods
    .filter((p) => p.end)
    .map((p) => diffDays(p.start, p.end!) + 1)
    .filter((n) => n >= 1 && n <= 14)
    .slice(-HISTORY);
  return {
    cycleLength: recent.length ? Math.round(avg(recent)) : settings.cycleLength,
    periodLength: lengths.length ? Math.round(avg(lengths)) : settings.periodLength,
    measured: recent.length,
    shortest: recent.length ? Math.min(...recent) : undefined,
    longest: recent.length ? Math.max(...recent) : undefined,
    maxGap,
    measuredPeriods: lengths.length,
  };
}

/** Letzter Blutungstag – eingetragen oder anhand der üblichen Dauer angenommen. */
export function periodEnd(p: Period, periodLength: number): string {
  return p.end ?? addDays(p.start, periodLength - 1);
}

/**
 * Ein positiver Ovulationstest verrät den Eisprung: meist etwa einen Tag später. Wir nehmen
 * pro Zyklus den ersten plausiblen positiven Test (Start → Zyklustag des Eisprungs).
 */
export function lhOvulations(d: AppData, person: PersonId, periods: Period[], today: string): Record<string, number> {
  const positives = alive(d.cycleDays)
    .filter((e) => e.personId === person && e.lh === 'pos' && e.date <= today)
    .map((e) => e.date)
    .sort();
  const out: Record<string, number> = {};
  periods.forEach((p, i) => {
    const until = periods[i + 1]?.start;
    const ov = positives
      .filter((x) => x >= p.start && (!until || x < until))
      .map((x) => diffDays(p.start, x) + 2)
      .find((n) => n >= MIN_OVULATION && n + LUTEAL_DAYS <= MAX_GAP);
    if (ov) out[p.start] = ov;
  });
  return out;
}

/**
 * Länge und Eisprung-Tag des Zyklus, der mit periods[i] beginnt. `missing`: Bis zur nächsten
 * eingetragenen Periode ist es zu lang für einen Zyklus – dazwischen fehlt vermutlich eine.
 */
export function cycleShape(c: Pick<Cycle, 'periods' | 'stats' | 'lhOvulation'>, i: number): { len: number; ov: number; byTest: boolean; missing: boolean } {
  const p = c.periods[i];
  const following = c.periods[i + 1]?.start;
  const L = c.stats.cycleLength;
  const lh = c.lhOvulation[p.start];
  // Ohne Folgeperiode: Nach einem positiven Test kommt die Periode etwa 14 Tage nach dem Eisprung.
  const gap = following ? diffDays(p.start, following) : lh ? lh + LUTEAL_DAYS : L;
  // Kam die Periode passend zu einem späten Eisprung, war der Zyklus wirklich so lang.
  const explained = lh !== undefined && gap <= Math.min(MAX_GAP, lh + LUTEAL_DAYS + 4);
  const missing = !!following && gap > c.stats.maxGap && !explained;
  const len = gap >= MIN_GAP && !missing ? gap : lh ? lh + LUTEAL_DAYS : L;
  return { len, ov: lh ?? ovulationDay(len), byTest: !!lh, missing };
}

/** Schwangerschaftstests im laufenden Zyklus, ältester zuerst. */
function pregnancyTests(d: AppData, person: PersonId, from: string, today: string): CycleDay[] {
  return alive(d.cycleDays)
    .filter((e) => e.personId === person && e.hcg && e.date >= from && e.date <= today)
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** Seit welchem Test ist sie schwanger? Es zählt der neueste: Ein späterer negativer hebt den positiven auf. */
function pregnantSince(tests: CycleDay[]): string | undefined {
  const lastNegative = tests.map((e) => e.hcg).lastIndexOf('neg');
  return tests[lastNegative + 1]?.date;
}

export function getCycle(d: AppData, today: string): Cycle | undefined {
  const settings = d.couple.cycle;
  if (!settings) return undefined;
  const periods = periodsOf(d, settings.personId).filter((p) => p.start <= today);
  const stats = cycleStats(periods, settings);
  const L = stats.cycleLength;
  const last = periods[periods.length - 1];
  const lhOvulation = lhOvulations(d, settings.personId, periods, today);
  const base: Cycle = {
    settings,
    owner: settings.personId,
    today,
    periods,
    stats,
    last,
    lateBy: 0,
    stale: false,
    pregnant: undefined,
    predictions: [],
    length: L,
    ovDay: ovulationDay(L),
    lhOvulation,
    todayInfo: { predicted: false },
  };
  if (!last) return base;

  const shape = cycleShape(base, periods.length - 1);
  const ovulation = addDays(last.start, shape.ov - 1);
  const cycle: Cycle = { ...base, length: shape.len, ovDay: shape.ov, ovulation };
  const current = today <= periodEnd(last, stats.periodLength) ? last : undefined;
  const open = !last.end && diffDays(last.start, today) < OPEN_DAYS ? last : undefined;

  // Mit positivem Schwangerschaftstest ist nichts überfällig, und es gibt nichts vorherzusagen.
  const pregnant = pregnantSince(pregnancyTests(d, settings.personId, last.start, today));
  if (pregnant) {
    const expecting: Cycle = { ...cycle, pregnant };
    return { ...expecting, current, open, todayInfo: dayInfo(expecting, today) };
  }

  const expected = addDays(last.start, shape.len);
  const lateBy = Math.max(0, diffDays(expected, today));
  // So lange nach der letzten Periode fehlt eher ein Eintrag – „morgen“ wäre jeden Tag aufs Neue falsch.
  const stale = diffDays(last.start, today) > Math.max(stats.maxGap, shape.len + LUTEAL_DAYS);
  if (stale) {
    const waiting: Cycle = { ...cycle, lateBy, stale };
    return { ...waiting, current, open, todayInfo: dayInfo(waiting, today) };
  }

  // Ist sie überfällig, rechnen wir ab morgen mit ihr – die Prognose wandert mit.
  const next = lateBy > 0 ? addDays(today, 1) : expected;
  const running: Cycle = { ...cycle, lateBy, next, predictions: [0, 1, 2].map((k) => addDays(next, k * L)) };
  // Fruchtbares Fenster im laufenden Zyklus – oder, wenn schon vorbei, im nächsten.
  const fertile =
    lateBy > 0 || diffDays(ovulation, today) > 1 ? windowAround(addDays(next, ovulationDay(L) - 1)) : windowAround(ovulation);

  return { ...running, current, open, fertile, todayInfo: dayInfo(running, today) };
}

/** Wie sieht ein beliebiger Tag im Zyklus aus – rückblickend oder als Prognose? */
export function dayInfo(c: Pick<Cycle, 'periods' | 'stats' | 'next' | 'today' | 'lhOvulation' | 'pregnant'>, date: string): DayInfo {
  const { periods, stats } = c;
  const L = stats.cycleLength;
  const P = stats.periodLength;
  let i = -1;
  for (let k = 0; k < periods.length; k++) if (periods[k].start <= date) i = k;
  if (i < 0) return { predicted: false };
  const future = date > c.today;
  const p = periods[i];

  // Ein neuer Zyklus beginnt erst mit einer eingetragenen Periode – auch am erwarteten Tag selbst.
  if (periods[i + 1] || !c.next || date < c.next || !future) {
    const { len, ov, byTest, missing } = cycleShape(c, i);
    const plen = p.end ? diffDays(p.start, p.end) + 1 : P;
    const day = diffDays(p.start, date) + 1;
    const bleeding = date <= periodEnd(p, P);
    if (missing && day > len) return { predicted: false, missing: true };
    // Schwanger oder zu lange ohne Eintrag: Über den üblichen Zyklus hinaus gibt es keine Phase mehr.
    if (day > len && !periods[i + 1] && (c.pregnant || (future && !c.next))) return { cycleDay: day, predicted: future };
    return {
      cycleDay: day,
      phase: phaseFor(day, len, plen, ov),
      fertility: fertilityFor(day, len, ov),
      ovulation: day === ov,
      period: bleeding ? (future ? 'predicted' : 'logged') : date === c.next ? 'predicted' : undefined,
      predicted: future,
      ...(byTest && { byTest }),
    };
  }

  // Vorhergesagte Zyklen ab dem nächsten erwarteten Beginn
  const k = Math.floor(diffDays(c.next, date) / L);
  const day = diffDays(addDays(c.next, k * L), date) + 1;
  return {
    cycleDay: day,
    phase: phaseFor(day, L, P),
    fertility: fertilityFor(day, L),
    ovulation: day === ovulationDay(L),
    period: day <= P ? 'predicted' : undefined,
    predicted: true,
  };
}

/**
 * Was eine Blutung an diesem Tag bedeutet: Sie beginnt eine Periode ('start') oder verlängert eine
 * ('extend'). Nichts davon: Sie liegt schon in einer Periode, mitten im Zyklus – oder in einer
 * Schwangerschaft, dann ist es keine Periode.
 */
export function bleedingMeans(c: Pick<Cycle, 'periods' | 'stats' | 'pregnant' | 'last'>, date: string): 'start' | 'extend' | undefined {
  if (c.pregnant && date > c.last!.start) return undefined;
  const before = [...c.periods].reverse().find((p) => p.start <= date);
  const after = c.periods.find((p) => p.start > date);
  if (before) {
    if (diffDays(periodEnd(before, c.stats.periodLength), date) <= 0) return undefined;
    // Ein Tag Pause ist normal, danach ist es eher eine Zwischenblutung.
    if (diffDays(before.start, date) < MERGE_DAYS) return diffDays(periodEnd(before, c.stats.periodLength), date) <= 2 ? 'extend' : undefined;
    if (diffDays(before.start, date) < MIN_GAP) return undefined;
  }
  if (after) {
    const until = diffDays(date, after.start);
    return until <= 2 || until >= MIN_GAP ? 'start' : undefined;
  }
  return 'start';
}

/** Die eingetragene Periode, in die ein Tag fällt. */
export function periodAt(c: Pick<Cycle, 'periods' | 'stats'>, date: string): Period | undefined {
  return c.periods.find((p) => p.start <= date && date <= periodEnd(p, c.stats.periodLength));
}

export function cycleDayEntry(d: AppData, date: string, person: PersonId): CycleDay | undefined {
  const e = d.cycleDays[`${date}-${person}`];
  return e && !e.deleted ? e : undefined;
}

/** Abschnitte der Zyklus-Leiste: [Phase, Anzahl Tage]. */
export function phaseSegments(cycleLength: number, periodLength: number, ov = ovulationDay(cycleLength)): [PhaseId, number][] {
  const counts = new Map<PhaseId, number>();
  for (let day = 1; day <= cycleLength; day++) {
    const ph = phaseFor(day, cycleLength, periodLength, ov);
    counts.set(ph, (counts.get(ph) ?? 0) + 1);
  }
  return (['menstruation', 'follikel', 'eisprung', 'luteal'] as const).filter((ph) => counts.has(ph)).map((ph) => [ph, counts.get(ph)!]);
}

/** Errechneter Geburtstermin nach Naegele (+280 Tage), angepasst an die Zykluslänge. */
export function dueDate(lastPeriodStart: string, cycleLength = DEFAULT_CYCLE): string {
  return addDays(lastPeriodStart, 280 + (cycleLength - DEFAULT_CYCLE));
}

/**
 * Schwangerschaftswoche im Format „SSW 6+2“ (vollendete Wochen + Tage), gezählt ab der letzten Periode
 * und wie der Geburtstermin an die Zykluslänge angepasst: Am errechneten Termin ist immer SSW 40+0.
 */
export function pregnancyWeek(lastPeriodStart: string, today: string, cycleLength = DEFAULT_CYCLE): { weeks: number; days: number } {
  const total = Math.max(0, diffDays(lastPeriodStart, today) - (cycleLength - DEFAULT_CYCLE));
  return { weeks: Math.floor(total / 7), days: total % 7 };
}

export function fillCycle(text: string, names: { name: string; partner: string }): string {
  return text.replace(/\{name\}/g, names.name).replace(/\{partner\}/g, names.partner);
}

// ───────────────────────── Liebe & Kinderwunsch ─────────────────────────

/** Wie oft ihr euch an einem Tag geliebt habt (0 = kein Eintrag). */
export function loveOn(d: AppData, date: string): number {
  const e = d.loveDays[date];
  return e && !e.deleted ? e.count : 0;
}

/** Tage mit Liebe zwischen from und to (beide einschließlich). */
export function loveDaysBetween(d: AppData, from: string, to: string): number {
  return alive(d.loveDays).filter((e) => e.date >= from && e.date <= to && e.count > 0).length;
}

export interface CycleLove {
  start: string;
  /** Letzter Tag des Zyklus – beim laufenden Zyklus heute. */
  end: string;
  window: Window;
  byTest: boolean;
  /** Tage mit Liebe im ganzen Zyklus, im fruchtbaren Fenster und an den Top-Tagen (2 Tage vor bis Eisprung). */
  days: number;
  inWindow: number;
  top: number;
  running: boolean;
}

/** Rückblick: Wann habt ihr euch in den letzten Zyklen geliebt – und wie lag das zum Eisprung? Neueste zuerst. */
export function loveHistory(d: AppData, c: Cycle, count = HISTORY): CycleLove[] {
  const out: CycleLove[] = [];
  for (let i = c.periods.length - 1; i >= 0 && out.length < count; i--) {
    const p = c.periods[i];
    const following = c.periods[i + 1]?.start;
    const { len, ov, byTest, missing } = cycleShape(c, i);
    const end = missing ? addDays(p.start, len - 1) : following ? addDays(following, -1) : c.today;
    const window = windowAround(addDays(p.start, ov - 1));
    out.push({
      start: p.start,
      end,
      window,
      byTest,
      days: loveDaysBetween(d, p.start, end),
      inWindow: loveDaysBetween(d, window.start, window.end < end ? window.end : end),
      top: loveDaysBetween(d, addDays(window.ovulation, -2), window.ovulation < end ? window.ovulation : end),
      running: !following,
    });
  }
  return out;
}

export type TtcStage = 'periode' | 'vorher' | 'fenster' | 'warten' | 'test' | 'positiv';

export interface TtcStatus {
  stage: TtcStage;
  /** Der wievielte Kinderwunsch-Zyklus gerade läuft (1 = der erste). */
  round: number;
  /** Fruchtbares Fenster des laufenden Zyklus. */
  window: Window;
  /** vorher: Tage bis zum Fenster · fenster: Tag im Fenster (1–7) · warten: Tage bis zum Testtag. */
  days: number;
  /** Ab diesem Tag ist ein Schwangerschaftstest aussagekräftig (= erwartete Periode). */
  testDay?: string;
  /** Tage mit Liebe im Fenster bis heute. */
  loveInWindow: number;
  /** Positiver Schwangerschaftstest in diesem Zyklus. */
  positive?: string;
  /** Negativer Schwangerschaftstest vor höchstens 2 Tagen – so lange lohnt sich noch kein neuer. */
  negative?: string;
}

/** Bleibt die Periode nach einem negativen Test aus, lohnt sich nach so vielen Tagen ein neuer. */
export const RETEST_DAYS = 3;

/** Wie viele Kinderwunsch-Zyklen es schon gibt: der Zyklus, in dem ihr angefangen habt, ist Nr. 1. */
export function ttcRound(c: Pick<Cycle, 'periods' | 'settings' | 'today'>): number {
  const since = c.settings.ttcSince ?? c.today;
  const startedIn = [...c.periods].reverse().find((p) => p.start <= since)?.start ?? since;
  return Math.max(1, c.periods.filter((p) => p.start >= startedIn).length);
}

/** Wo steht ihr gerade auf dem Weg zum Baby? */
export function ttcStatus(d: AppData, c: Cycle): TtcStatus | undefined {
  if (!c.last || !c.ovulation) return undefined;
  const today = c.today;
  const window = windowAround(c.ovulation);
  const loveInWindow = today >= window.start ? loveDaysBetween(d, window.start, window.end < today ? window.end : today) : 0;
  const lastTest = pregnancyTests(d, c.owner, c.last.start, today).pop();
  const negative = lastTest?.hcg === 'neg' && diffDays(lastTest.date, today) < RETEST_DAYS ? lastTest.date : undefined;
  const base = { round: ttcRound(c), window, loveInWindow, days: 0, positive: c.pregnant, negative };
  if (c.pregnant) return { ...base, stage: 'positiv' };
  if (c.current) return { ...base, stage: 'periode', days: diffDays(today, window.start) };
  if (c.lateBy > 0) return { ...base, stage: 'test', testDay: addDays(c.last.start, c.length) };
  if (today < window.start) return { ...base, stage: 'vorher', days: diffDays(today, window.start) };
  if (today <= window.end) return { ...base, stage: 'fenster', days: diffDays(window.start, today) + 1 };
  const testDay = c.next!;
  if (today >= testDay) return { ...base, stage: 'test', testDay };
  return { ...base, stage: 'warten', testDay, days: diffDays(today, testDay) };
}
