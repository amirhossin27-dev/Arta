import { startOfMonth } from './date';
import { alive } from './stats';
import type { AppData, DiaryEntry, DiaryKind, DiaryReply, PersonId } from './types';

/**
 * Beziehungstagebuch: schöne und schwierige Momente, die ihr beide festhaltet und beide lest.
 * Den Eintrag ändert nur, wer ihn geschrieben hat; antworten, ein Herz dalassen und
 * „Geklärt“ antippen kann auch der andere.
 */

export const MAX_DIARY_TITLE = 80;
export const MAX_DIARY_TEXT = 2000;
export const MAX_DIARY_HELP = 300;
export const MAX_REPLY_TEXT = 500;
/** Bilder liegen auf beiden Handys und im Foto-Raum – das hält alles in vernünftiger Größe. */
export const MAX_DIARY_PHOTOS = 150;

export interface Feeling {
  id: string;
  emoji: string;
  label: string;
}

export const DIARY_KINDS: Record<DiaryKind, { emoji: string; label: string; action: string; color: string }> = {
  schoen: { emoji: '☀️', label: 'Schön', action: 'Etwas Schönes', color: 'memo-gelb' },
  schwierig: { emoji: '🌧️', label: 'Schwierig', action: 'Etwas Schwieriges', color: 'memo-himmel' },
};

export const FEELINGS: Record<DiaryKind, Feeling[]> = {
  schoen: [
    { id: 'verliebt', emoji: '🥰', label: 'Verliebt' },
    { id: 'gluecklich', emoji: '😊', label: 'Glücklich' },
    { id: 'lustig', emoji: '😂', label: 'Lustig' },
    { id: 'dankbar', emoji: '🙏', label: 'Dankbar' },
    { id: 'stolz', emoji: '🤩', label: 'Stolz' },
    { id: 'entspannt', emoji: '😌', label: 'Entspannt' },
  ],
  schwierig: [
    { id: 'traurig', emoji: '😔', label: 'Traurig' },
    { id: 'verletzt', emoji: '🥺', label: 'Verletzt' },
    { id: 'wuetend', emoji: '😠', label: 'Wütend' },
    { id: 'enttaeuscht', emoji: '😕', label: 'Enttäuscht' },
    { id: 'gestresst', emoji: '😣', label: 'Gestresst' },
    { id: 'besorgt', emoji: '😟', label: 'Besorgt' },
  ],
};

/** Nur Gefühle, die zur Art des Eintrags passen – in der Reihenfolge der Auswahl. */
export function feelingsOf(e: Pick<DiaryEntry, 'kind' | 'feelings'>): Feeling[] {
  return FEELINGS[e.kind].filter((f) => e.feelings?.includes(f.id));
}

/** Überschrift und Rest – ohne Titel wird die erste Textzeile zur Überschrift. */
export function entryText(e: Pick<DiaryEntry, 'title' | 'text'>): { head: string; body: string } {
  const title = e.title.trim();
  const text = e.text.trim();
  if (title) return { head: title, body: text };
  const [first = '', ...rest] = text.split('\n');
  return { head: first.trim(), body: rest.join('\n').trim() };
}

/** Alle Einträge: jüngster Tag zuerst, innerhalb eines Tages der zuletzt geschriebene oben. */
export function sortedEntries(d: AppData): DiaryEntry[] {
  return alive(d.diary).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt || a.id.localeCompare(b.id));
}

/** Schon sortierte Einträge nach Tagen gruppieren. */
export function groupByDay(entries: DiaryEntry[]): { date: string; entries: DiaryEntry[] }[] {
  const out: { date: string; entries: DiaryEntry[] }[] = [];
  for (const e of entries) {
    const last = out[out.length - 1];
    if (last?.date === e.date) last.entries.push(e);
    else out.push({ date: e.date, entries: [e] });
  }
  return out;
}

export type DayMood = DiaryKind | 'beides';

/** Wie war welcher Tag? Für die Farben in Woche und Monat. */
export function dayMoods(d: AppData): Map<string, DayMood> {
  const out = new Map<string, DayMood>();
  for (const e of alive(d.diary)) {
    const cur = out.get(e.date);
    out.set(e.date, !cur || cur === e.kind ? e.kind : 'beides');
  }
  return out;
}

export function repliesOf(d: AppData, entryId: string): DiaryReply[] {
  return alive(d.diaryReplies)
    .filter((r) => r.entryId === entryId)
    .sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
}

export const markId = (entryId: string, by: PersonId) => `${entryId}-${by}`;

export function hasHeart(d: AppData, entryId: string, by: PersonId): boolean {
  const m = d.diaryMarks[markId(entryId, by)];
  return !!m && !m.deleted && !!m.heart;
}

/** Geklärt? Es gilt, was zuletzt angetippt wurde – egal von wem. */
export function resolvedOf(d: AppData, entryId: string): { at: number; by: PersonId } | undefined {
  const last = (['a', 'b'] as const)
    .map((p) => d.diaryMarks[markId(entryId, p)])
    .filter((m) => m && !m.deleted && m.resolvedAt)
    .sort((x, y) => y.resolvedAt! - x.resolvedAt!)[0];
  return last?.resolved ? { at: last.resolvedAt!, by: last.by } : undefined;
}

/** Wie viele Tage waren schön bzw. schwierig, und wie viele schwierige Einträge sind geklärt? */
export function monthStats(d: AppData, month: string): { good: number; hard: number; resolved: number } {
  const first = startOfMonth(month);
  let good = 0;
  let hard = 0;
  for (const [date, mood] of dayMoods(d)) {
    if (startOfMonth(date) !== first) continue;
    if (mood !== 'schwierig') good++;
    if (mood !== 'schoen') hard++;
  }
  const resolved = alive(d.diary).filter((e) => e.kind === 'schwierig' && startOfMonth(e.date) === first && resolvedOf(d, e.id)).length;
  return { good, hard, resolved };
}

// ───── Was ist neu vom Schatz? ─────

/** Letzte Änderung vom Schatz je Eintrag: am Eintrag selbst oder durch eine Antwort. */
function partnerChanges(d: AppData, partner: PersonId): Map<string, number> {
  const out = new Map<string, number>();
  const note = (id: string, at: number) => out.set(id, Math.max(out.get(id) ?? 0, at));
  for (const e of alive(d.diary)) if (e.by === partner) note(e.id, e.updatedAt);
  for (const r of alive(d.diaryReplies)) if (r.by === partner && d.diary[r.entryId] && !d.diary[r.entryId].deleted) note(r.entryId, r.updatedAt);
  return out;
}

/** Zeitstempel der jüngsten Änderung vom Schatz (0, wenn es keine gibt). */
export function latestFrom(d: AppData, partner: PersonId): number {
  return Math.max(0, ...partnerChanges(d, partner).values());
}

/** IDs der Einträge, an denen der Schatz seit `seen` etwas geschrieben hat. */
export function unseenEntries(d: AppData, partner: PersonId, seen = 0): Set<string> {
  return new Set([...partnerChanges(d, partner)].filter(([, at]) => at > seen).map(([id]) => id));
}

/** Frisch dazugekommene Einträge und Antworten vom Schatz (für Mitteilungen; nichts Uraltes aus einem späten Sync). */
export function freshDiary(prev: AppData, next: AppData, from: PersonId, maxAge: number, now = Date.now()): { entries: DiaryEntry[]; replies: DiaryReply[] } {
  const recent = (t: number) => now - t < maxAge;
  return {
    entries: alive(next.diary).filter((e) => !prev.diary[e.id] && e.by === from && recent(e.createdAt)),
    replies: alive(next.diaryReplies).filter((r) => !prev.diaryReplies[r.id] && r.by === from && recent(r.createdAt) && next.diary[r.entryId] && !next.diary[r.entryId].deleted),
  };
}

/** Texte für die Sync-Einblendungen – was es ist, aber nicht, worum es geht. */
export function diaryNews(entries: number, replies: number): string[] {
  const out: string[] = [];
  if (entries) out.push(entries === 1 ? '1 neuer Tagebuch-Eintrag 📖' : `${entries} neue Tagebuch-Einträge 📖`);
  if (replies) out.push(replies === 1 ? '1 Antwort im Tagebuch 💬' : `${replies} Antworten im Tagebuch 💬`);
  return out;
}
