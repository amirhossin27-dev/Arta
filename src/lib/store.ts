import { useSyncExternalStore } from 'react';
import {
  COLLECTIONS,
  other,
  type AppData,
  type CalEvent,
  type CollectionKey,
  type Couple,
  type Coupon,
  type CycleDay,
  type CycleSettings,
  type DeviceState,
  type DiaryDraft,
  type DiaryEntry,
  type DiaryMark,
  type DiaryReply,
  type Flow,
  type LiveRoom,
  type LoveNote,
  type MealEntry,
  type Memo,
  type OwnRecipe,
  type Period,
  type Person,
  type PersonId,
  type PhotoFreq,
  type PopupFreq,
  type RecOf,
  type Routine,
  type ShopCategory,
  type Slot,
  type StepDay,
} from './types';
import { uid } from './random';
import { bleedingMeans, getCycle, MAX_LOVE, MERGE_DAYS, periodEnd, periodsOf, periodWithParts } from './cycle';
import { diffDays, todayKey } from './date';
import { showLove } from './love';
import { DEFAULT_STEP_GOAL, MAX_STEPS } from './steps';
import { MAX_ROUTINES, routineId } from './routines';
import { cleanRecipe, MAX_OWN_RECIPES, recipeReady, type RecipeDraft } from './ownRecipes';
import { FEELINGS, markId, MAX_DIARY_HELP, MAX_DIARY_TEXT, MAX_DIARY_TITLE, MAX_REPLY_TEXT, resolvedOf } from './diary';
import { MAX_ITEM_TEXT, MAX_MEMO_ITEMS, MAX_MEMO_TEXT, MAX_MEMO_TITLE, MAX_MEMOS, MEMO_COLORS, memoIsEmpty } from './memos';

const DATA_KEY = 'arta.data.v1';
const DEVICE_KEY = 'arta.device.v1';
const TOMBSTONE_TTL_DAYS = 90;
const SETUP_AGE = 10 * 365 * 86_400_000;

export function defaultPerson(id: PersonId): Person {
  return {
    id,
    name: id === 'a' ? 'Ich' : 'Schatz',
    emoji: id === 'a' ? '🦁' : '🦋',
    weightKg: 70,
    kcalGoal: 2000,
    stepGoal: DEFAULT_STEP_GOAL,
    favorites: [],
    updatedAt: 0,
  };
}

export function emptyData(): AppData {
  return {
    v: 1,
    persons: { a: defaultPerson('a'), b: defaultPerson('b') },
    couple: { id: 'couple', weeklyGoal: 10, updatedAt: 0 },
    plan: {},
    meals: {},
    shopping: {},
    notes: {},
    coupons: {},
    moods: {},
    hearts: {},
    games: {},
    periods: {},
    cycleDays: {},
    loveDays: {},
    steps: {},
    routineDays: {},
    events: {},
    photos: {},
    memos: {},
    memoItems: {},
    recipes: {},
    diary: {},
    diaryReplies: {},
    diaryMarks: {},
  };
}

function defaultDevice(): DeviceState {
  return { deviceId: uid(), me: 'a', onboarded: false, popupFreq: 'normal' };
}

/** Ergänzt fehlende Felder, damit alte oder fremde Stände nicht abstürzen. */
export function normalizeData(raw: unknown): AppData {
  const base = emptyData();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<AppData>;
  const out: AppData = {
    ...base,
    persons: {
      a: { ...base.persons.a, ...(r.persons?.a ?? {}), id: 'a' },
      b: { ...base.persons.b, ...(r.persons?.b ?? {}), id: 'b' },
    },
    couple: { ...base.couple, ...(r.couple ?? {}), id: 'couple' },
  };
  for (const key of COLLECTIONS) {
    const col = r[key];
    if (col && typeof col === 'object') {
      const clean: Record<string, unknown> = {};
      for (const [id, rec] of Object.entries(col)) {
        if (rec && typeof rec === 'object' && typeof (rec as { updatedAt?: unknown }).updatedAt === 'number') {
          clean[id] = { ...rec, id };
        }
      }
      (out as unknown as Record<string, unknown>)[key] = clean;
    }
  }
  return out;
}

function pruneTombstones(d: AppData): AppData {
  const limit = Date.now() - TOMBSTONE_TTL_DAYS * 86_400_000;
  const out = { ...d } as AppData;
  for (const key of COLLECTIONS) {
    const col = d[key] as Record<string, { deleted?: boolean; updatedAt: number }>;
    const kept = Object.fromEntries(Object.entries(col).filter(([, r]) => !(r.deleted && r.updatedAt < limit)));
    (out as unknown as Record<string, unknown>)[key] = kept;
  }
  return out;
}

function read(key: string): unknown {
  try {
    const raw = globalThis.localStorage?.getItem(key);
    return raw ? JSON.parse(raw) : undefined;
  } catch {
    return undefined;
  }
}

/** Entfernt alles, was Arta auf diesem Gerät gespeichert hat (auch Schlüssel, Entwürfe und Spiel-Einstellungen). */
function clearStorage() {
  try {
    const store = globalThis.localStorage;
    const keys = Array.from({ length: store.length }, (_, i) => store.key(i));
    for (const key of keys) if (key?.startsWith('arta.')) store.removeItem(key);
  } catch {
    // Speicher gesperrt – dann liegt dort auch nichts.
  }
}

let warnedFull = false;

function write(key: string, value: unknown) {
  try {
    globalThis.localStorage?.setItem(key, JSON.stringify(value));
  } catch {
    // Speicher voll oder gesperrt – die App läuft weiter, aber nach dem Schließen wäre das Neue weg.
    if (warnedFull) return;
    warnedFull = true;
    setTimeout(
      () => showLove({ emoji: '⚠️', title: 'Speicher voll', text: 'Arta kann auf diesem Handy gerade nichts mehr speichern. Sichere deine Daten in den Einstellungen mit „Backup sichern“.', big: true, tone: 'info' }),
      1500,
    );
  }
}

let data: AppData = pruneTombstones(normalizeData(read(DATA_KEY)));
let device: DeviceState = { ...defaultDevice(), ...((read(DEVICE_KEY) as Partial<DeviceState>) ?? {}) };
if (!read(DEVICE_KEY)) write(DEVICE_KEY, device);

const listeners = new Set<() => void>();
/** Meldet jede Änderung an Daten oder Geräteeinstellungen (z. B. für den Live-Sync). */
export const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};
const emit = () => listeners.forEach((l) => l());

// Arta kann in mehreren Fenstern offen sein. Was ein anderes speichert, gilt hier gleich mit – sonst
// überschreibt dieses Fenster es beim nächsten Speichern mit seinem alten Stand.
globalThis.window?.addEventListener('storage', ({ key }) => {
  const saved = key === DATA_KEY || key === DEVICE_KEY ? read(key) : undefined;
  if (!saved) return;
  if (key === DATA_KEY) data = normalizeData(saved);
  else device = { ...defaultDevice(), ...(saved as Partial<DeviceState>) };
  emit();
});

export const getData = () => data;
export const getDevice = () => device;

export function useData(): AppData {
  return useSyncExternalStore(subscribe, getData, getData);
}

export function useDevice(): DeviceState {
  return useSyncExternalStore(subscribe, getDevice, getDevice);
}

/** Etwas wurde gerade auf diesem Handy an den Schatz verschickt (für die Push-Mitteilungen). */
export type Sent =
  | { type: 'note'; note: LoveNote }
  | { type: 'coupon'; coupon: Coupon }
  | { type: 'heart'; date: string }
  | { type: 'event'; event: CalEvent }
  | { type: 'memo'; memo: Memo }
  | { type: 'diary'; entry: DiaryEntry }
  | { type: 'diaryReply'; reply: DiaryReply; entry: DiaryEntry };

const sentListeners = new Set<(s: Sent) => void>();
export const onSent = (fn: (s: Sent) => void) => {
  sentListeners.add(fn);
  return () => {
    sentListeners.delete(fn);
  };
};
const emitSent = (s: Sent) => sentListeners.forEach((l) => l(s));

let lastStamp = 0;
/** Streng monoton steigende Zeitstempel für last-writer-wins. */
export function stamp(): number {
  const now = Date.now();
  lastStamp = now > lastStamp ? now : lastStamp + 1;
  return lastStamp;
}

/** Nach einem Sync: eigene Änderungen sollen neuer sein als alles Gesehene. */
export function observeStamp(ts: number) {
  if (ts > lastStamp) lastStamp = ts;
}

export function commitData(next: AppData) {
  data = next;
  write(DATA_KEY, data);
  emit();
}

function commitDevice(changes: Partial<DeviceState>) {
  device = { ...device, ...changes };
  write(DEVICE_KEY, device);
  emit();
}

function withRec<K extends CollectionKey>(d: AppData, key: K, rec: RecOf<K>): AppData {
  return { ...d, [key]: { ...d[key], [rec.id]: { ...rec, updatedAt: stamp() } } } as AppData;
}

function patch<K extends CollectionKey>(key: K, id: string, changes: Partial<RecOf<K>>) {
  const cur = data[key][id] as RecOf<K> | undefined;
  if (!cur) return;
  commitData(withRec(data, key, { ...cur, ...changes }));
}

/** Eingetragene Periode, zu der ein Beginn an diesem Tag gehören würde (die nächstgelegene). */
function nearPeriod(owner: PersonId, date: string): Period | undefined {
  const distance = (p: Period) => Math.abs(diffDays(p.start, date));
  return periodsOf(data, owner)
    .filter((p) => distance(p) < MERGE_DAYS)
    .sort((a, b) => distance(a) - distance(b))[0];
}

const usualPeriodLength = () => getCycle(data, todayKey())?.stats.periodLength ?? 0;

/** Ändert eine Periode. Doppelte Einträge (von beiden Handys) werden dabei zu einem. */
function writePeriod({ period, parts }: { period: Period; parts: Period[] }, changes: Partial<Pick<Period, 'start' | 'end'>>) {
  patch('periods', period.id, { start: period.start, end: period.end, fromFlow: undefined, ...changes });
  for (const p of parts) if (p.id !== period.id) patch('periods', p.id, { deleted: true });
}

const ownSteps = (date: string): StepDay | undefined => {
  const cur = data.steps[`${date}-${device.me}`];
  return cur && !cur.deleted ? cur : undefined;
};

/** Schreibt den eigenen Schritte-Tag; nicht genannte Felder (Ziel, Health-Stand, von Hand) bleiben. */
function writeSteps(date: string, changes: { count: number; extra?: number; healthAt?: number }) {
  const me = device.me;
  const cur = ownSteps(date);
  const clean = (n: number) => Math.max(0, Math.min(MAX_STEPS, Math.round(n)));
  const extra = clean(changes.extra ?? cur?.extra ?? 0);
  const healthAt = changes.healthAt ?? cur?.healthAt;
  commitData(
    withRec(data, 'steps', {
      id: `${date}-${me}`,
      date,
      personId: me,
      count: clean(changes.count),
      goal: cur ? cur.goal : data.persons[me].stepGoal,
      ...(healthAt ? { healthAt } : {}),
      ...(extra ? { extra } : {}),
      updatedAt: 0,
    }),
  );
}

/** Was man beim Schreiben eines Tagebuch-Eintrags festlegt. */
export type DiaryInput = Pick<DiaryEntry, 'date' | 'kind' | 'title' | 'text' | 'feelings' | 'help' | 'photo'>;

const ownDiary = (id: string): DiaryEntry | undefined => {
  const cur = data.diary[id];
  return cur && !cur.deleted && cur.by === device.me ? cur : undefined;
};

/** Eigenes Herz bzw. „Geklärt“ an einem Eintrag setzen – jedes Handy schreibt nur seine eigene Zeile. */
function writeMark(entryId: string, changes: Partial<Pick<DiaryMark, 'heart' | 'resolved' | 'resolvedAt'>>) {
  const entry = data.diary[entryId];
  if (!entry || entry.deleted) return;
  const id = markId(entryId, device.me);
  const cur = data.diaryMarks[id];
  commitData(withRec(data, 'diaryMarks', { ...(cur && !cur.deleted ? cur : {}), id, entryId, by: device.me, ...changes, updatedAt: 0 }));
}

export type Who = 'me' | 'partner' | 'both';

function targets(who: Who): PersonId[] {
  const me = device.me;
  if (who === 'both') return [me, other(me)];
  return who === 'me' ? [me] : [other(me)];
}

export const actions = {
  // ───── Profil & Paar ─────
  updatePerson(id: PersonId, changes: Partial<Omit<Person, 'id' | 'updatedAt'>>) {
    commitData({ ...data, persons: { ...data.persons, [id]: { ...data.persons[id], ...changes, updatedAt: stamp() } } });
  },

  updateCouple(changes: Partial<Omit<Couple, 'id' | 'updatedAt'>>) {
    commitData({ ...data, couple: { ...data.couple, ...changes, updatedAt: stamp() } });
  },

  toggleFavorite(recipeId: string): boolean {
    const me = data.persons[device.me];
    const isFav = me.favorites.includes(recipeId);
    actions.updatePerson(me.id, {
      favorites: isFav ? me.favorites.filter((f) => f !== recipeId) : [...me.favorites, recipeId],
    });
    return !isFav;
  },

  /**
   * Legt ein eigenes Rezept an oder ändert es (mit `id`) und gibt seine ID zurück – `undefined`, wenn
   * noch etwas fehlt oder das Rezeptbuch voll ist. Hat der Schatz es inzwischen gelöscht, ist es wieder da.
   */
  saveRecipe(draft: RecipeDraft, id?: string): string | undefined {
    if (!recipeReady(draft)) return undefined;
    const cur = id ? data.recipes[id] : undefined;
    if (!cur && Object.values(data.recipes).filter((r) => !r.deleted).length >= MAX_OWN_RECIPES) return undefined;
    const me = device.me;
    const base: OwnRecipe = { ...cleanRecipe(draft), id: id ?? uid(), createdBy: cur?.createdBy ?? me, createdAt: cur?.createdAt ?? Date.now(), editedBy: me, updatedAt: 0 };
    commitData(withRec(data, 'recipes', base));
    return base.id;
  },

  /** Löscht ein eigenes Rezept. Schon eingetragene Mahlzeiten haben ihre Werte selbst dabei und bleiben. */
  removeRecipe(id: string) {
    patch('recipes', id, { deleted: true, editedBy: device.me });
    if (data.persons[device.me].favorites.includes(id)) actions.toggleFavorite(id);
  },

  setupCouple(input: { meName: string; meEmoji: string; partnerName: string; partnerEmoji: string; anniversary?: string }) {
    // Weit zurückdatiert: Das sind nur Anfangswerte. Ein gepflegtes Profil aus einem Backup oder vom
    // Handy des Schatzes ist damit immer neuer und gewinnt.
    const t = Date.now() - SETUP_AGE;
    commitData({
      ...data,
      persons: {
        a: { ...data.persons.a, name: input.meName, emoji: input.meEmoji, updatedAt: t },
        b: { ...data.persons.b, name: input.partnerName, emoji: input.partnerEmoji, updatedAt: t },
      },
      couple: { ...data.couple, anniversary: input.anniversary || undefined, updatedAt: t },
    });
    commitDevice({ me: 'a', onboarded: true });
  },

  // ───── Sport ─────
  addPlan(input: { date: string; exerciseId: string; slot: Slot; time?: string; who: Who }) {
    const groupId = input.who === 'both' ? uid() : undefined;
    let d = data;
    for (const personId of targets(input.who)) {
      d = withRec(d, 'plan', {
        id: uid(),
        date: input.date,
        personId,
        exerciseId: input.exerciseId,
        slot: input.slot,
        time: input.time || undefined,
        groupId,
        createdBy: device.me,
        done: false,
        updatedAt: 0,
      });
    }
    commitData(d);
  },

  setPlanDone(id: string, done: boolean) {
    patch('plan', id, { done, doneAt: done ? Date.now() : undefined });
  },

  removePlan(id: string) {
    patch('plan', id, { deleted: true });
  },

  // ───── Essen ─────
  addMeal(input: Omit<MealEntry, 'id' | 'updatedAt' | 'createdBy' | 'personId'> & { who: Who }) {
    const { who, ...entry } = input;
    let d = data;
    for (const personId of targets(who)) {
      d = withRec(d, 'meals', { ...entry, id: uid(), personId, createdBy: device.me, updatedAt: 0 });
    }
    commitData(d);
  },

  removeMeal(id: string) {
    patch('meals', id, { deleted: true });
  },

  // ───── Einkauf ─────
  /** Fügt Artikel hinzu; gleiche offene Artikel mit gleicher Einheit werden zusammengezählt. */
  addShopping(items: { name: string; qty?: number; unit?: string; category: ShopCategory }[]): number {
    let d = data;
    let added = 0;
    for (const item of items) {
      const existing = Object.values(d.shopping).find(
        (s) => !s.deleted && !s.done && s.name.toLowerCase() === item.name.toLowerCase() && s.unit === item.unit,
      );
      if (existing) {
        d = withRec(d, 'shopping', {
          ...existing,
          qty: existing.qty !== undefined && item.qty !== undefined ? round2(existing.qty + item.qty) : existing.qty ?? item.qty,
        });
      } else {
        d = withRec(d, 'shopping', {
          id: uid(),
          name: item.name,
          qty: item.qty,
          unit: item.unit,
          category: item.category,
          done: false,
          addedBy: device.me,
          createdAt: Date.now(),
          updatedAt: 0,
        });
        added++;
      }
    }
    commitData(d);
    return added;
  },

  setShoppingDone(id: string, done: boolean) {
    patch('shopping', id, { done });
  },

  setShoppingCategory(id: string, category: ShopCategory) {
    patch('shopping', id, { category });
  },

  removeShopping(id: string) {
    patch('shopping', id, { deleted: true });
  },

  clearDoneShopping() {
    let d = data;
    for (const s of Object.values(data.shopping)) {
      if (s.done && !s.deleted) d = withRec(d, 'shopping', { ...s, deleted: true });
    }
    commitData(d);
  },

  // ───── Liebe ─────
  sendNote(text: string, opts: { kind?: 'note' | 'cheer'; surprise?: boolean } = {}) {
    const me = device.me;
    const id = uid();
    commitData(
      withRec(data, 'notes', {
        id,
        from: me,
        to: other(me),
        text: text.trim(),
        kind: opts.kind ?? 'note',
        surprise: opts.surprise ?? false,
        createdAt: Date.now(),
        seen: false,
        updatedAt: 0,
      }),
    );
    emitSent({ type: 'note', note: data.notes[id] });
  },

  markNotesSeen(ids: string[]) {
    let d = data;
    for (const id of ids) {
      const n = d.notes[id];
      if (n && !n.seen) d = withRec(d, 'notes', { ...n, seen: true });
    }
    if (d !== data) commitData(d);
  },

  deleteNote(id: string) {
    patch('notes', id, { deleted: true });
  },

  sendHeart(): number {
    const date = todayKey();
    const id = `${date}-${device.me}`;
    const cur = data.hearts[id];
    const count = (cur && !cur.deleted ? cur.count : 0) + 1;
    commitData(withRec(data, 'hearts', { id, date, from: device.me, count, updatedAt: 0 }));
    emitSent({ type: 'heart', date });
    return count;
  },

  /** Standardmäßig schenkst du; nach einem Spiel-Einsatz schenkt der Verlierer (`from`). */
  addCoupon(title: string, emoji: string, from: PersonId = device.me) {
    const id = uid();
    commitData(withRec(data, 'coupons', { id, from, to: other(from), title, emoji, createdAt: Date.now(), updatedAt: 0 }));
    if (from === device.me) emitSent({ type: 'coupon', coupon: data.coupons[id] });
  },

  redeemCoupon(id: string) {
    patch('coupons', id, { redeemedAt: Date.now() });
  },

  deleteCoupon(id: string) {
    patch('coupons', id, { deleted: true });
  },

  setMood(mood: string) {
    const date = todayKey();
    const id = `${date}-${device.me}`;
    commitData(withRec(data, 'moods', { id, date, personId: device.me, mood, updatedAt: 0 }));
  },

  // ───── Zyklus ─────
  setupCycle(settings: CycleSettings, lastStart?: string) {
    actions.updateCouple({ cycle: settings });
    if (!lastStart) return;
    // Beim erneuten Einrichten gilt der jetzt genannte Tag, auch wenn schon eine Periode in der Nähe steht.
    const near = nearPeriod(settings.personId, lastStart);
    if (near) actions.movePeriodStart(near.id, lastStart);
    else actions.startPeriod(lastStart);
  },

  updateCycle(changes: Partial<CycleSettings>) {
    const cur = data.couple.cycle;
    if (cur) actions.updateCouple({ cycle: { ...cur, ...changes } });
  },

  /** Kalender ausschalten – die Einträge bleiben erhalten, falls ihr ihn wieder einrichtet. */
  disableCycle() {
    actions.updateCouple({ cycle: undefined });
  },

  /**
   * Trägt einen Periodenbeginn ein. Liegt schon einer in der Nähe, wird keiner doppelt angelegt:
   * Ein früherer Tag zieht den Beginn vor, ein späterer gehört noch zur selben Periode und verlängert sie.
   */
  startPeriod(date: string, fromFlow?: boolean): string | undefined {
    const owner = data.couple.cycle?.personId;
    if (!owner || date > todayKey()) return;
    const near = nearPeriod(owner, date);
    if (near) {
      if (date < near.start) actions.movePeriodStart(near.id, date);
      else if (date > periodEnd(near, usualPeriodLength())) actions.endPeriod(near.id, date);
      return near.id;
    }
    // Feste ID: Tragen beide Handys denselben Beginn ein, wird beim Sync daraus ein Eintrag.
    const fixed = `${owner}-${date}`;
    const taken = data.periods[fixed] && !data.periods[fixed].deleted;
    const id = taken ? `${fixed}-${uid()}` : fixed;
    commitData(withRec(data, 'periods', { id, personId: owner, start: date, ...(fromFlow && { fromFlow }), updatedAt: 0 }));
    return id;
  },

  /** Korrigiert den ersten Tag einer eingetragenen Periode. */
  movePeriodStart(id: string, date: string) {
    const cur = periodWithParts(data, id);
    if (!cur || date > todayKey() || date === cur.period.start) return;
    writePeriod(cur, { start: date, end: cur.period.end && cur.period.end >= date ? cur.period.end : undefined });
  },

  /** Setzt den letzten Periodentag – ohne Datum gilt die Periode wieder als offen. */
  endPeriod(id: string, date?: string) {
    const cur = periodWithParts(data, id);
    if (cur && (!date || date >= cur.period.start)) writePeriod(cur, { end: date });
  },

  removePeriod(id: string) {
    for (const p of periodWithParts(data, id)?.parts ?? []) patch('periods', p.id, { deleted: true });
  },

  /**
   * Blutung eintragen. Passt sie zu einer Periode, steht die danach auch im Kalender: Sie beginnt
   * ('start') oder wird verlängert ('extend').
   */
  logFlow(date: string, flow?: Flow): 'start' | 'extend' | undefined {
    const owner = data.couple.cycle?.personId;
    if (!owner) return;
    actions.logCycleDay(date, { flow });
    if (!flow || flow === 'schmier') {
      const added = periodsOf(data, owner).find((p) => p.start === date && p.fromFlow && !p.end);
      if (added) actions.removePeriod(added.id);
      return;
    }
    const c = getCycle(data, todayKey());
    const means = c && bleedingMeans(c, date);
    if (means) actions.startPeriod(date, true);
    return means;
  },

  logCycleDay(date: string, changes: Partial<Pick<CycleDay, 'flow' | 'symptoms' | 'note' | 'lh' | 'hcg'>>) {
    const personId = data.couple.cycle?.personId;
    if (!personId) return;
    const id = `${date}-${personId}`;
    const cur = data.cycleDays[id];
    const base: CycleDay = cur && !cur.deleted ? cur : { id, date, personId, symptoms: [], updatedAt: 0 };
    commitData(withRec(data, 'cycleDays', { ...base, ...changes, deleted: undefined }));
  },

  /** Wie oft ihr euch an einem Tag geliebt habt – 0 löscht den Eintrag. Gehört euch beiden. */
  setLoveDay(date: string, count: number) {
    const cur = data.loveDays[date];
    if (count <= 0) {
      if (cur && !cur.deleted) patch('loveDays', date, { deleted: true });
      return;
    }
    commitData(withRec(data, 'loveDays', { id: date, date, count: Math.min(count, MAX_LOVE), updatedAt: 0 }));
  },

  // ───── Schritte ─────
  /** Schritte des eigenen Tages von Hand setzen (z. B. aus der Health-App abgelesen) – das ist dann die ganze Zahl. */
  setSteps(date: string, count: number) {
    writeSteps(date, { count, extra: 0 });
  },

  /** Schritte dazuzählen: vom Schrittzähler oder von Hand („+1.000“ für einen Gang ohne Handy). */
  addSteps(date: string, n: number, byHand = false) {
    const cur = ownSteps(date);
    writeSteps(date, { count: (cur?.count ?? 0) + n, extra: (cur?.extra ?? 0) + (byHand ? n : 0) });
  },

  /**
   * Neuer Stand aus Apple Health. Er ersetzt alles Mitgezählte (das iPhone zählt dieselben Schritte
   * ja selbst) – nur das von Hand Dazugezählte kennt Health nicht, das bleibt obendrauf.
   */
  setHealthSteps(date: string, count: number, at: number) {
    writeSteps(date, { count: count + (ownSteps(date)?.extra ?? 0), healthAt: at });
  },

  /** Neues Schrittziel – gilt ab heute, vergangene Tage behalten ihr Ziel. */
  setStepGoal(goal: number) {
    const me = device.me;
    actions.updatePerson(me, { stepGoal: goal });
    const today = data.steps[`${todayKey()}-${me}`];
    if (today && !today.deleted) commitData(withRec(data, 'steps', { ...today, goal }));
  },

  // ───── Termine ─────
  /** Neuer gemeinsamer Termin – landet auf beiden Handys und im Kalender-Abo. */
  addEvent(input: Omit<CalEvent, 'id' | 'updatedAt' | 'createdBy' | 'createdAt' | 'tz'>): string {
    const id = uid();
    commitData(withRec(data, 'events', { ...cleanEvent(input), id, tz: localZone(), createdBy: device.me, createdAt: Date.now(), updatedAt: 0 }));
    emitSent({ type: 'event', event: data.events[id] });
    return id;
  },

  /** Termine gehören euch beiden – jeder darf sie ändern. */
  updateEvent(id: string, changes: Omit<CalEvent, 'id' | 'updatedAt' | 'createdBy' | 'createdAt' | 'tz'>) {
    const cur = data.events[id];
    if (!cur || cur.deleted) return;
    commitData(withRec(data, 'events', { ...cur, ...cleanEvent(changes), tz: localZone() }));
  },

  removeEvent(id: string) {
    patch('events', id, { deleted: true });
  },

  // ───── Gesundheit ─────
  /** Neue Routine für dich selbst – Vorlagen behalten ihre ID. Gibt die ID zurück (oder nichts, wenn die Liste voll ist). */
  addRoutine(input: Omit<Routine, 'id'> & { id?: string }): string | undefined {
    const list = data.persons[device.me].routines ?? [];
    if (list.length >= MAX_ROUTINES) return undefined;
    const id = routineId(list, input.id ?? uid());
    setRoutines([...list, { emoji: input.emoji, name: input.name.trim(), time: input.time, remind: input.remind, id }]);
    return id;
  },

  updateRoutine(id: string, changes: Partial<Omit<Routine, 'id'>>) {
    const list = data.persons[device.me].routines ?? [];
    setRoutines(list.map((r) => (r.id === id ? { ...r, ...changes, id } : r)));
  },

  removeRoutine(id: string) {
    setRoutines((data.persons[device.me].routines ?? []).filter((r) => r.id !== id));
  },

  /** Eigene Routine an einem Tag abhaken (oder wieder öffnen). */
  setRoutineDone(date: string, routine: string, done: boolean) {
    const me = device.me;
    const routines = data.persons[me].routines ?? [];
    const id = `${date}-${me}`;
    const cur = data.routineDays[id];
    const prev = cur && !cur.deleted ? cur.done : [];
    const next = done ? [...new Set([...prev, routine])] : prev.filter((r) => r !== routine);
    const ids = new Set(routines.map((r) => r.id));
    commitData(withRec(data, 'routineDays', { id, date, personId: me, done: next.filter((r) => ids.has(r)), total: routines.length, updatedAt: 0 }));
  },

  // ───── Fotos ─────
  /** Neues gemeinsames Foto (das Bild selbst liegt schon in der IndexedDB, siehe lib/photoStore.ts). */
  addPhoto(input: { id: string; w: number; h: number; caption?: string; diary?: boolean }) {
    commitData(withRec(data, 'photos', { ...input, by: device.me, createdAt: Date.now(), updatedAt: 0 }));
  },

  /** Nur eigene Fotos – das Handy des Partners ändert seine Fotos selbst. */
  setPhotoCaption(id: string, caption: string) {
    const p = data.photos[id];
    if (p && !p.deleted && p.by === device.me) patch('photos', id, { caption: caption.trim() || undefined });
  },

  /** Das Bild ist im Live-Raum angekommen – das andere Handy holt es sich daraufhin. */
  markPhotoReady(id: string) {
    const p = data.photos[id];
    if (p && !p.deleted && !p.ready && p.by === device.me) patch('photos', id, { ready: true });
  },

  removePhoto(id: string) {
    const p = data.photos[id];
    if (p && p.by === device.me) patch('photos', id, { deleted: true });
  },

  // ───── Notizen ─────
  /**
   * Titel, Text, Symbol oder Farbe einer Notiz speichern – legt sie beim ersten Mal an.
   * Notizen gehören euch beiden, jedes Handy darf sie ändern. Gibt `false` zurück, wenn nichts ging
   * (zu viele Notizen, oder sie wurde inzwischen auf dem anderen Handy gelöscht).
   */
  saveMemo(id: string, fields: Partial<Pick<Memo, 'title' | 'text' | 'emoji' | 'color' | 'pinned'>>): boolean {
    const cur = data.memos[id];
    if (cur?.deleted) return false;
    const clean = cleanMemo(fields);
    if (!cur) {
      if (Object.values(data.memos).filter((m) => !m.deleted).length >= MAX_MEMOS) return false;
      const me = device.me;
      const base: Memo = { id, title: '', text: '', emoji: '📝', color: 'gelb', createdBy: me, createdAt: Date.now(), editedBy: me, updatedAt: 0 };
      commitData(withRec(data, 'memos', { ...base, ...clean }));
      return true;
    }
    const changed = (Object.keys(clean) as (keyof typeof clean)[]).some((k) => clean[k] !== cur[k]);
    if (changed) commitData(withRec(data, 'memos', { ...cur, ...clean, editedBy: device.me }));
    return true;
  },

  /** Eine auf dem anderen Handy gelöschte Notiz mit dem eigenen Stand zurückholen. */
  restoreMemo(id: string, fields: Pick<Memo, 'title' | 'text' | 'emoji' | 'color'>) {
    const cur = data.memos[id];
    if (!cur?.deleted) return;
    let d = withRec(data, 'memos', { ...cur, ...cleanMemo(fields), deleted: undefined, editedBy: device.me });
    // Die Punkte, die mit der Notiz gelöscht wurden, kommen mit zurück (ihr Zeitstempel liegt direkt dahinter).
    for (const i of Object.values(data.memoItems)) {
      if (i.memoId === id && i.deleted && i.updatedAt > cur.updatedAt) d = withRec(d, 'memoItems', { ...i, deleted: undefined, by: device.me });
    }
    commitData(d);
  },

  /** Die neue Notiz ist fertig – jetzt bekommt der Schatz Bescheid (nicht schon beim ersten Buchstaben). */
  announceMemo(id: string) {
    const m = data.memos[id];
    if (m && !m.deleted && m.createdBy === device.me) emitSent({ type: 'memo', memo: m });
  },

  /**
   * Die Notiz wird geschlossen: Einen angefangenen Punkt noch speichern. Neu angelegt (`created`) → leer
   * wieder wegräumen, sonst dem Schatz Bescheid geben.
   */
  finishMemo(id: string, { created, item, fields }: { created: boolean; item: string; fields: Partial<Pick<Memo, 'title' | 'text' | 'emoji' | 'color'>> }) {
    actions.addMemoItem(id, item, fields);
    const m = data.memos[id];
    if (!created || !m || m.deleted) return;
    if (memoIsEmpty(data, m)) actions.removeMemo(id);
    else actions.announceMemo(id);
  },

  /** Löscht die Notiz samt ihrer Punkte – auf beiden Handys. */
  removeMemo(id: string) {
    const cur = data.memos[id];
    if (!cur || cur.deleted) return;
    let d = withRec(data, 'memos', { ...cur, deleted: true, editedBy: device.me });
    for (const i of Object.values(data.memoItems)) {
      if (i.memoId === id && !i.deleted) d = withRec(d, 'memoItems', { ...i, deleted: true, by: device.me });
    }
    commitData(d);
  },

  /** Neuer Punkt ans Ende der Liste. Gibt es die Notiz noch nicht, wird sie mit `fields` angelegt. */
  addMemoItem(memoId: string, text: string, fields: Partial<Pick<Memo, 'title' | 'text' | 'emoji' | 'color'>> = {}): boolean {
    const clean = text.trim().slice(0, MAX_ITEM_TEXT);
    if (!clean) return false;
    if (!data.memos[memoId] && !actions.saveMemo(memoId, fields)) return false;
    if (data.memos[memoId]?.deleted) return false;
    const siblings = Object.values(data.memoItems).filter((i) => i.memoId === memoId && !i.deleted);
    if (siblings.length >= MAX_MEMO_ITEMS) return false;
    const pos = Math.max(0, ...siblings.map((i) => i.pos)) + 1;
    commitData(withRec(data, 'memoItems', { id: uid(), memoId, text: clean, done: false, pos, by: device.me, updatedAt: 0 }));
    return true;
  },

  setMemoItemDone(id: string, done: boolean) {
    const cur = data.memoItems[id];
    if (cur && !cur.deleted && cur.done !== done) patch('memoItems', id, { done, by: device.me });
  },

  renameMemoItem(id: string, text: string) {
    const cur = data.memoItems[id];
    const clean = text.trim().slice(0, MAX_ITEM_TEXT);
    if (!cur || cur.deleted || clean === cur.text) return;
    if (!clean) actions.removeMemoItem(id);
    else patch('memoItems', id, { text: clean, by: device.me });
  },

  removeMemoItem(id: string) {
    const cur = data.memoItems[id];
    if (cur && !cur.deleted) patch('memoItems', id, { deleted: true, by: device.me });
  },

  clearDoneMemoItems(memoId: string) {
    let d = data;
    for (const i of Object.values(data.memoItems)) {
      if (i.memoId === memoId && i.done && !i.deleted) d = withRec(d, 'memoItems', { ...i, deleted: true, by: device.me });
    }
    if (d !== data) commitData(d);
  },

  /** Merkt sich auf diesem Handy, bis wohin du die Notiz gesehen hast. */
  markMemoSeen(id: string, at: number) {
    const seen = device.memosSeen ?? {};
    if ((seen[id] ?? 0) >= at) return;
    // Gelöschte Notizen fliegen bei der Gelegenheit aus der Liste.
    const kept = Object.fromEntries(Object.entries(seen).filter(([k]) => data.memos[k] && !data.memos[k].deleted));
    commitDevice({ memosSeen: { ...kept, [id]: at } });
  },

  // ───── Beziehungstagebuch ─────
  /** Neuer Eintrag – der Schatz sieht ihn und bekommt Bescheid. Gibt die ID zurück (nichts, wenn er leer ist). */
  addDiary(input: DiaryInput): string | undefined {
    const clean = cleanDiary(input);
    if (!clean) return undefined;
    const id = uid();
    commitData(withRec(data, 'diary', { ...clean, id, by: device.me, createdAt: Date.now(), updatedAt: 0 }));
    emitSent({ type: 'diary', entry: data.diary[id] });
    return id;
  },

  /** Nur eigene Einträge. Ein ersetztes oder entferntes Foto wird auf beiden Handys gelöscht. */
  updateDiary(id: string, input: DiaryInput): boolean {
    const cur = ownDiary(id);
    const clean = cur && cleanDiary(input);
    if (!cur || !clean) return false;
    commitData(withRec(data, 'diary', { ...clean, id, by: cur.by, createdAt: cur.createdAt, updatedAt: 0 }));
    if (cur.photo && cur.photo !== clean.photo) actions.removePhoto(cur.photo);
    return true;
  },

  /** Nur eigene Einträge – mit Foto, Antworten und Herzen. */
  removeDiary(id: string) {
    const cur = ownDiary(id);
    if (!cur) return;
    let d = withRec(data, 'diary', { ...cur, deleted: true });
    for (const r of Object.values(data.diaryReplies)) if (r.entryId === id && !r.deleted) d = withRec(d, 'diaryReplies', { ...r, deleted: true });
    for (const m of Object.values(data.diaryMarks)) if (m.entryId === id && !m.deleted) d = withRec(d, 'diaryMarks', { ...m, deleted: true });
    commitData(d);
    if (cur.photo) actions.removePhoto(cur.photo);
  },

  addDiaryReply(entryId: string, text: string): boolean {
    const entry = data.diary[entryId];
    const clean = text.trim().slice(0, MAX_REPLY_TEXT);
    if (!clean || !entry || entry.deleted) return false;
    const id = uid();
    commitData(withRec(data, 'diaryReplies', { id, entryId, by: device.me, text: clean, createdAt: Date.now(), updatedAt: 0 }));
    emitSent({ type: 'diaryReply', reply: data.diaryReplies[id], entry });
    return true;
  },

  removeDiaryReply(id: string) {
    const r = data.diaryReplies[id];
    if (r && !r.deleted && r.by === device.me) patch('diaryReplies', id, { deleted: true });
  },

  /** Ein Herz für einen Eintrag vom Schatz. */
  setDiaryHeart(entryId: string, heart: boolean) {
    if (data.diary[entryId]?.by !== device.me) writeMark(entryId, { heart });
  },

  /** „Das haben wir geklärt“ – das dürfen beide setzen und zurücknehmen. */
  setDiaryResolved(entryId: string, resolved: boolean) {
    if (!!resolvedOf(data, entryId) !== resolved) writeMark(entryId, { resolved, resolvedAt: stamp() });
  },

  /** Merkt sich auf diesem Handy, bis wohin du das Tagebuch gesehen hast. */
  markDiarySeen(at: number) {
    if (at > (device.diarySeen ?? 0)) commitDevice({ diarySeen: at });
  },

  setDiaryDraft(diaryDraft: DiaryDraft | undefined) {
    if (diaryDraft || device.diaryDraft) commitDevice({ diaryDraft });
  },

  // ───── Spiele ─────
  /** Trägt eine Runde in die Bilanz dieses Geräts ein (Sieg, Unentschieden und/oder Punktzahl). */
  recordGame(game: string, outcome: { winner?: PersonId | 'draw'; score?: number; player?: PersonId; lowerIsBetter?: boolean }) {
    const id = `${game}-${device.deviceId}`;
    const cur = data.games[id];
    const base = cur && !cur.deleted ? cur : { id, game, best: {}, wins: {}, draws: 0, plays: 0, lastAt: 0, updatedAt: 0 };
    const best = { ...base.best };
    const wins = { ...base.wins };
    let draws = base.draws;
    if (outcome.winner === 'draw') draws++;
    else if (outcome.winner) wins[outcome.winner] = (wins[outcome.winner] ?? 0) + 1;
    // 0 Punkte sind kein Rekord – beim Memory (wenig Züge = gut) zählt jede Runde.
    if (outcome.score !== undefined && (outcome.score > 0 || outcome.lowerIsBetter)) {
      const p = outcome.player ?? device.me;
      const prev = best[p];
      const better = prev === undefined || (outcome.lowerIsBetter ? outcome.score < prev : outcome.score > prev);
      if (better) best[p] = outcome.score;
    }
    commitData(withRec(data, 'games', { ...base, best, wins, draws, plays: base.plays + 1, lastAt: Date.now() }));
  },

  // ───── Gerät ─────
  // Wer man ist (`device.me`), steht nach dem Einrichten bzw. Verbinden fest – einen Wechsel gibt es bewusst nicht.
  setPopupFreq(popupFreq: PopupFreq) {
    commitDevice({ popupFreq });
  },

  setPhotoFreq(photoFreq: PhotoFreq) {
    commitDevice({ photoFreq });
  },

  countCupidTap() {
    commitDevice({ cupidTaps: (getDevice().cupidTaps ?? 0) + 1 });
  },

  setSound(sound: boolean) {
    commitDevice({ sound });
  },

  setNotify(notify: boolean) {
    commitDevice({ notify });
  },

  markDailyPopup(date: string) {
    commitDevice({ lastDailyPopup: date });
  },

  markTipPopup(date: string) {
    commitDevice({ lastTipPopup: date });
  },

  markSynced() {
    commitDevice({ lastSyncAt: Date.now() });
  },

  setLive(live: LiveRoom | undefined) {
    commitDevice({ live });
  },

  /** Zweites Handy: Daten des Partners übernehmen und selbst die andere Person sein. */
  joinAs(me: PersonId, next: AppData) {
    commitData(next);
    commitDevice({ me, onboarded: true, lastSyncAt: Date.now() });
  },

  /** Neues Handy: mit einem Backup weitermachen, als wäre es das alte. */
  restoreAs(me: PersonId, next: AppData) {
    commitData(next);
    commitDevice({ me, onboarded: true });
  },

  resetAll() {
    clearStorage();
    commitData(emptyData());
    commitDevice({ ...defaultDevice(), deviceId: device.deviceId });
  },
};

/** Leere Felder weglassen statt "" zu speichern (Ende vor Beginn bei ganztägig ergibt keinen Sinn). */
function cleanEvent<T extends Partial<CalEvent>>(e: T): T {
  const out = { ...e, title: e.title?.trim(), place: e.place?.trim() || undefined, note: e.note?.trim() || undefined };
  if (!out.time) out.endTime = undefined;
  if (out.time || !out.endDate || (out.date && out.endDate <= out.date)) out.endDate = undefined;
  if (!out.alarm) out.alarm = undefined;
  if (!out.repeat) out.repeat = undefined;
  return out;
}

/** Nur kürzen, nicht trimmen – sonst verschluckt das automatische Speichern das Leerzeichen, das man gerade tippt. */
function cleanMemo<T extends Partial<Memo>>(m: T): T {
  const out = { ...m };
  if (out.title !== undefined) out.title = out.title.replace(/\n/g, ' ').slice(0, MAX_MEMO_TITLE);
  if (out.text !== undefined) out.text = out.text.slice(0, MAX_MEMO_TEXT);
  if (out.color !== undefined && !MEMO_COLORS.some((c) => c.id === out.color)) out.color = 'gelb';
  if (out.pinned === false) out.pinned = undefined;
  return out;
}

/** Gekürzt und ohne leere Felder; `undefined`, wenn weder Titel noch Text drinsteht. */
function cleanDiary(input: DiaryInput): DiaryInput | undefined {
  const title = input.title.replace(/\n/g, ' ').trim().slice(0, MAX_DIARY_TITLE);
  const text = input.text.trim().slice(0, MAX_DIARY_TEXT);
  if (!title && !text) return undefined;
  const today = todayKey();
  const help = input.kind === 'schwierig' ? input.help?.trim().slice(0, MAX_DIARY_HELP) : undefined;
  return {
    date: input.date && input.date <= today ? input.date : today,
    kind: input.kind,
    title,
    text,
    feelings: FEELINGS[input.kind].map((f) => f.id).filter((f) => input.feelings.includes(f)),
    ...(help ? { help } : {}),
    ...(input.photo ? { photo: input.photo } : {}),
  };
}

function localZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Berlin';
  } catch {
    return 'Europe/Berlin';
  }
}

/** Eigene Routinen speichern – der heutige Tag zählt danach gegen die neue Liste. */
function setRoutines(routines: Routine[]) {
  const me = device.me;
  actions.updatePerson(me, { routines });
  const id = `${todayKey()}-${me}`;
  const today = data.routineDays[id];
  if (today && !today.deleted) {
    const ids = new Set(routines.map((r) => r.id));
    commitData(withRec(data, 'routineDays', { ...today, done: today.done.filter((r) => ids.has(r)), total: routines.length }));
  }
}

function round2(n: number) {
  return Math.round(n * 100) / 100;
}
