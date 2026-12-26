import { describe, expect, it } from 'vitest';
import {
  dayMoods,
  diaryNews,
  entryText,
  feelingsOf,
  freshDiary,
  groupByDay,
  hasHeart,
  latestFrom,
  MAX_DIARY_PHOTOS,
  monthStats,
  repliesOf,
  resolvedOf,
  sortedEntries,
  unseenEntries,
} from '../diary';
import { addDays, monthDays, shiftMonth, todayKey } from '../date';
import { liveSummary } from '../live';
import { diaryMessage, diaryReplyMessage } from '../notify';
import { livePhotos } from '../photos';
import { actions, commitData, emptyData, getData, getDevice, onSent, type Sent } from '../store';
import { buildPayload, mergeData } from '../sync';
import { summarize } from '../syncFlow';
import type { AppData, DiaryEntry, DiaryMark, DiaryReply, PersonId } from '../types';
import { other } from '../types';

function entry(id: string, extra: Partial<DiaryEntry> = {}): DiaryEntry {
  return { id, by: 'a', date: '2026-12-24', kind: 'schoen', title: 'Spaziergang', text: '', feelings: [], createdAt: 1000, updatedAt: 1000, ...extra };
}
function reply(id: string, entryId: string, extra: Partial<DiaryReply> = {}): DiaryReply {
  return { id, entryId, by: 'b', text: id, createdAt: 1000, updatedAt: 1000, ...extra };
}
function mark(entryId: string, by: PersonId, extra: Partial<DiaryMark> = {}): DiaryMark {
  return { id: `${entryId}-${by}`, entryId, by, updatedAt: 1000, ...extra };
}
function withDiary(entries: DiaryEntry[], replies: DiaryReply[] = [], marks: DiaryMark[] = []): AppData {
  const d = emptyData();
  d.diary = Object.fromEntries(entries.map((e) => [e.id, e]));
  d.diaryReplies = Object.fromEntries(replies.map((r) => [r.id, r]));
  d.diaryMarks = Object.fromEntries(marks.map((m) => [m.id, m]));
  return d;
}
const input = { date: '2026-12-24', kind: 'schoen' as const, title: 'Kino', text: '', feelings: [] as string[] };

describe('Tagebuch: Anzeige', () => {
  it('zeigt den jüngsten Tag zuerst, am selben Tag den zuletzt geschriebenen', () => {
    const d = withDiary([
      entry('alt', { date: '2026-12-20', createdAt: 9000 }),
      entry('frueh', { createdAt: 100 }),
      entry('spaet', { createdAt: 200 }),
      entry('weg', { date: '2026-12-26', deleted: true }),
    ]);
    const list = sortedEntries(d);
    expect(list.map((e) => e.id)).toEqual(['spaet', 'frueh', 'alt']);
    expect(groupByDay(list).map((g) => [g.date, g.entries.length])).toEqual([
      ['2026-12-24', 2],
      ['2026-12-20', 1],
    ]);
  });

  it('färbt Tage nach dem, was eingetragen ist', () => {
    const d = withDiary([entry('1'), entry('2', { kind: 'schwierig' }), entry('3', { date: '2026-12-25' }), entry('4', { date: '2026-12-26', kind: 'schwierig' }), entry('5', { date: '2026-12-27', deleted: true })]);
    expect(Object.fromEntries(dayMoods(d))).toEqual({ '2026-12-24': 'beides', '2026-12-25': 'schoen', '2026-12-26': 'schwierig' });
  });

  it('zählt schöne und schwierige Tage und Geklärtes je Monat', () => {
    const d = withDiary(
      [entry('1'), entry('1b'), entry('2', { kind: 'schwierig' }), entry('3', { date: '2026-12-08', kind: 'schwierig' }), entry('nov', { date: '2026-11-30' })],
      [],
      [mark('2', 'b', { resolved: true, resolvedAt: 5 })],
    );
    expect(monthStats(d, '2026-12-15')).toEqual({ good: 1, hard: 2, resolved: 1 });
    expect(monthStats(d, '2026-10-01')).toEqual({ good: 0, hard: 0, resolved: 0 });
  });

  it('nimmt ohne Titel die erste Zeile', () => {
    expect(entryText({ title: ' ', text: 'Pfannkuchen\nund Kaffee' })).toEqual({ head: 'Pfannkuchen', body: 'und Kaffee' });
    expect(entryText({ title: 'Kino', text: 'Schön' })).toEqual({ head: 'Kino', body: 'Schön' });
  });

  it('zeigt nur Gefühle, die zur Art passen', () => {
    expect(feelingsOf({ kind: 'schwierig', feelings: ['besorgt', 'verliebt', 'traurig'] }).map((f) => f.id)).toEqual(['traurig', 'besorgt']);
    expect(feelingsOf({ kind: 'schoen' } as DiaryEntry)).toEqual([]);
  });

  it('beim „Geklärt“ gilt, was zuletzt angetippt wurde', () => {
    const e = entry('x', { kind: 'schwierig' });
    expect(resolvedOf(withDiary([e]), 'x')).toBeUndefined();
    expect(resolvedOf(withDiary([e], [], [mark('x', 'a', { resolved: true, resolvedAt: 10 })]), 'x')).toEqual({ at: 10, by: 'a' });
    expect(resolvedOf(withDiary([e], [], [mark('x', 'a', { resolved: true, resolvedAt: 10 }), mark('x', 'b', { resolved: false, resolvedAt: 20 })]), 'x')).toBeUndefined();
  });

  it('merkt, was vom Schatz neu ist – Einträge und Antworten, nicht die eigenen', () => {
    const d = withDiary([entry('mein', { updatedAt: 900 }), entry('ihr', { by: 'b', updatedAt: 300 }), entry('still', { updatedAt: 50 })], [reply('r', 'mein', { updatedAt: 500 }), reply('weg', 'still', { updatedAt: 999, deleted: true })]);
    expect(latestFrom(d, 'b')).toBe(500);
    expect([...unseenEntries(d, 'b')].sort()).toEqual(['ihr', 'mein']);
    expect([...unseenEntries(d, 'b', 300)]).toEqual(['mein']);
    expect(unseenEntries(d, 'b', 500).size).toBe(0);
  });

  it('Monatskalender: der 1. steht unter seinem Wochentag', () => {
    const cells = monthDays('2026-12-01');
    expect(cells.slice(0, 2)).toEqual([null, '2026-12-01']);
    expect(cells).toHaveLength(32);
    expect(shiftMonth('2026-12-01', 1)).toBe('2027-01-01');
  });
});

describe('Tagebuch schreiben', () => {
  it('speichert bereinigt, nie in der Zukunft, und meldet den neuen Eintrag', () => {
    commitData(emptyData());
    const sent: Sent[] = [];
    const off = onSent((s) => sent.push(s));
    const id = actions.addDiary({ ...input, date: addDays(todayKey(), 5), title: '  Kino  ', feelings: ['verliebt', 'traurig'], help: 'egal' })!;
    off();
    expect(getData().diary[id]).toMatchObject({ by: getDevice().me, date: todayKey(), title: 'Kino', feelings: ['verliebt'] });
    expect(getData().diary[id].help).toBeUndefined();
    expect(sent).toMatchObject([{ type: 'diary', entry: { id } }]);
    expect(actions.addDiary({ ...input, title: ' ', text: '\n' })).toBeUndefined();
  });

  it('ändert und löscht nur eigene Einträge – samt Antworten und Foto', () => {
    const me = getDevice().me;
    commitData(emptyData());
    actions.addPhoto({ id: 'p1', w: 4, h: 3, diary: true });
    const id = actions.addDiary({ ...input, photo: 'p1' })!;
    commitData({ ...getData(), diary: { ...getData().diary, fremd: entry('fremd', { by: other(me) }) }, diaryReplies: { r: reply('r', id, { by: other(me) }) } });
    expect(actions.updateDiary('fremd', { ...input, title: 'Umgeschrieben' })).toBe(false);
    actions.removeDiary('fremd');
    expect(getData().diary.fremd).toMatchObject({ title: 'Spaziergang' });
    expect(getData().diary.fremd.deleted).toBeUndefined();

    expect(actions.updateDiary(id, { ...input, kind: 'schwierig', title: 'Doch nicht', help: ' Reden ', photo: undefined })).toBe(true);
    expect(getData().diary[id]).toMatchObject({ kind: 'schwierig', title: 'Doch nicht', help: 'Reden' });
    // Das nicht mehr gebrauchte Foto verschwindet mit.
    expect(getData().photos.p1.deleted).toBe(true);
    actions.removeDiary(id);
    expect(getData().diary[id].deleted).toBe(true);
    expect(repliesOf(getData(), id)).toEqual([]);
    commitData(emptyData());
  });

  it('Tagebuch-Fotos stehen nicht im Album und haben ihre eigene Obergrenze', () => {
    commitData(emptyData());
    for (let i = 0; i < MAX_DIARY_PHOTOS; i++) actions.addPhoto({ id: `d${i}`, w: 1, h: 1, diary: true });
    actions.addPhoto({ id: 'album', w: 1, h: 1 });
    expect(livePhotos(getData()).map((p) => p.id)).toEqual(['album']);
    commitData(emptyData());
  });

  it('Antworten, Herz und „Geklärt“', () => {
    const me = getDevice().me;
    commitData(withDiary([entry('ihr', { by: other(me), kind: 'schwierig' }), entry('mein', { by: me })]));
    const sent: Sent[] = [];
    const off = onSent((s) => sent.push(s));
    expect(actions.addDiaryReply('ihr', '  Tut mir leid ')).toBe(true);
    expect(actions.addDiaryReply('ihr', '  ')).toBe(false);
    expect(actions.addDiaryReply('gibtsnicht', 'Hallo')).toBe(false);
    off();
    expect(sent).toMatchObject([{ type: 'diaryReply', reply: { text: 'Tut mir leid', by: me } }]);
    actions.setDiaryHeart('ihr', true);
    actions.setDiaryHeart('mein', true);
    expect(hasHeart(getData(), 'ihr', me)).toBe(true);
    // Sich selbst ein Herz geben geht nicht.
    expect(hasHeart(getData(), 'mein', me)).toBe(false);
    actions.setDiaryResolved('ihr', true);
    expect(resolvedOf(getData(), 'ihr')?.by).toBe(me);
    expect(hasHeart(getData(), 'ihr', me)).toBe(true);
    actions.setDiaryResolved('ihr', false);
    expect(resolvedOf(getData(), 'ihr')).toBeUndefined();
    const [r] = repliesOf(getData(), 'ihr');
    actions.removeDiaryReply(r.id);
    expect(repliesOf(getData(), 'ihr')).toEqual([]);
    commitData(emptyData());
  });

  it('merkt sich Gesehenes und den Entwurf nur auf dem Gerät', () => {
    actions.markDiarySeen(500);
    actions.markDiarySeen(300);
    expect(getDevice().diarySeen).toBe(500);
    actions.setDiaryDraft({ ...input, help: '' });
    expect(getDevice().diaryDraft?.title).toBe('Kino');
    actions.setDiaryDraft(undefined);
    expect(getDevice().diaryDraft).toBeUndefined();
  });
});

describe('Tagebuch im Paar-Sync', () => {
  it('kommt live vollständig mit – auch Altes – und zählt als neu', () => {
    const remote = withDiary([entry('e', { by: 'b', updatedAt: 1 })], [reply('r', 'e', { by: 'b', updatedAt: 1 })], [mark('e', 'a', { heart: true, updatedAt: 1 })]);
    const payload = buildPayload(remote, 'b', 'dev', '2026-12-26');
    expect([Object.keys(payload.data.diary), Object.keys(payload.data.diaryReplies), Object.keys(payload.data.diaryMarks)]).toEqual([['e'], ['r'], ['e-a']]);
    const { data, stats } = mergeData(emptyData(), payload.data, 'a');
    expect(data.diary.e.title).toBe('Spaziergang');
    expect([stats.newDiary, stats.newDiaryReplies]).toEqual([1, 1]);
    for (const text of [liveSummary(stats), summarize(stats)]) {
      expect(text).toContain('1 neuer Tagebuch-Eintrag 📖');
      expect(text).toContain('1 Antwort im Tagebuch 💬');
    }
    expect(mergeData(emptyData(), payload.data, 'b').stats.newDiary).toBe(0);
  });

  it('lässt im verschickten Link Altes weg, damit er kurz genug für WhatsApp bleibt', () => {
    const d = withDiary([entry('alt', { updatedAt: 1 }), entry('neu', { updatedAt: Date.now() })]);
    expect(Object.keys(buildPayload(d, 'a', 'dev', '2026-12-26', 'link').data.diary)).toEqual(['neu']);
  });

  it('verliert nichts, wenn einer bearbeitet und der andere gleichzeitig klärt', () => {
    const base = withDiary([entry('e', { kind: 'schwierig' })]);
    const edited = mergeData(base, withDiary([entry('e', { kind: 'schwierig', text: 'Nachtrag', updatedAt: 2000 })]), 'b').data;
    const merged = mergeData(edited, withDiary([entry('e', { kind: 'schwierig' })], [], [mark('e', 'b', { resolved: true, resolvedAt: 1999, updatedAt: 1999 })]), 'b').data;
    expect(merged.diary.e.text).toBe('Nachtrag');
    expect(resolvedOf(merged, 'e')?.by).toBe('b');
  });

  it('übersteht Stände von Handys ohne Tagebuch', () => {
    const old = emptyData() as unknown as Record<string, unknown>;
    for (const k of ['diary', 'diaryReplies', 'diaryMarks']) delete old[k];
    const { data } = mergeData(withDiary([entry('e')]), old as unknown as AppData, 'a');
    expect(data.diary.e).toBeDefined();
    expect(data.diaryMarks).toEqual({});
  });
});

describe('Tagebuch: Mitteilungen', () => {
  it('verrät auf dem Sperrbildschirm nicht, worum es bei Schwierigem geht', () => {
    const good = diaryMessage(entry('g', { by: 'b', feelings: ['dankbar'] }), 'Mila');
    expect(good).toMatchObject({ title: '📖 Mila hat ins Tagebuch geschrieben', body: '☀️ Spaziergang', tag: 'diary-g', tab: 'tagebuch' });
    const hard = entry('h', { by: 'b', kind: 'schwierig', title: 'Streit' });
    expect(diaryMessage(hard, 'Mila').body).not.toContain('Streit');
    expect(diaryReplyMessage(reply('r', 'g', { text: 'Fand ich auch!' }), entry('g'), 'Mila').body).toBe('Fand ich auch!');
    expect(diaryReplyMessage(reply('r', 'h', { text: 'Tut mir leid' }), hard, 'Mila').body).not.toContain('leid');
  });

  it('meldet nur Frisches vom Schatz', () => {
    const now = 1_800_000_000_000;
    const prev = withDiary([entry('da', { by: 'b', createdAt: now })]);
    const next = withDiary(
      [entry('da', { by: 'b', createdAt: now }), entry('neu', { by: 'b', createdAt: now }), entry('uralt', { by: 'b', createdAt: 1 }), entry('mein', { createdAt: now })],
      [reply('r', 'mein', { createdAt: now }), reply('meine', 'da', { by: 'a', createdAt: now })],
    );
    const fresh = freshDiary(prev, next, 'b', 3_600_000, now);
    expect(fresh.entries.map((e) => e.id)).toEqual(['neu']);
    expect(fresh.replies.map((r) => r.id)).toEqual(['r']);
    expect(diaryNews(2, 3)).toEqual(['2 neue Tagebuch-Einträge 📖', '3 Antworten im Tagebuch 💬']);
  });
});
