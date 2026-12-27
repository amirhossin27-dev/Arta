import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AppData } from '../types';

async function phone() {
  vi.resetModules();
  return { ...(await import('../store')), ...(await import('../sync')), ...(await import('../backup')) };
}
let p: Awaited<ReturnType<typeof phone>>;
beforeEach(async () => {
  p = await phone();
});

const T = Date.now() - 30 * 86_400_000;

/** Backup von Alex (Person `b`) mit gepflegtem Profil. */
function backupText(): string {
  const d: AppData = p.emptyData();
  d.persons.a = { ...d.persons.a, name: 'Kim', weightKg: 61, updatedAt: T };
  d.persons.b = { ...d.persons.b, name: 'Alex', weightKg: 82, kcalGoal: 2600, favorites: ['bowl'], updatedAt: T };
  d.couple = { ...d.couple, anniversary: '2020-05-01', weeklyGoal: 9, updatedAt: T };
  d.moods = { m: { id: 'm', date: '2026-12-01', personId: 'b', mood: 4, updatedAt: T } as unknown as AppData['moods'][string] };
  return JSON.stringify({ app: 'arta-backup', v: 1, at: T, data: d });
}
const setUp = (meName: string, partnerName: string) => p.actions.setupCouple({ meName, meEmoji: '🐻', partnerName, partnerEmoji: '🦊' });

describe('Backup', () => {
  it('lehnt fremde Dateien ab', () => {
    expect(() => p.readBackup('{"app":"etwas"}')).toThrow();
    expect(() => p.readBackup('kein json')).toThrow();
  });

  it('stellt ein neues Handy als die richtige Person wieder her', () => {
    p.restoreBackup(p.readBackup(backupText()), 'b');
    expect(p.getDevice()).toMatchObject({ me: 'b', onboarded: true });
    expect(p.getDevice().lastSyncAt).toBeUndefined();
    expect(p.getData().persons.b).toMatchObject({ name: 'Alex', weightKg: 82, kcalGoal: 2600, favorites: ['bowl'] });
    expect(p.getData().couple).toMatchObject({ anniversary: '2020-05-01', weeklyGoal: 9 });
    expect(p.getData().moods.m).toBeDefined();
  });

  it('gewinnt gegen die Anfangswerte aus der Einrichtung', () => {
    setUp('Kim', 'Alex');
    const b = p.readBackup(backupText());
    expect(p.asksWho(b)).toBe(false);
    p.restoreBackup(b, 'a');
    expect(p.getData().persons.a.weightKg).toBe(61);
    expect(p.getData().persons.b.weightKg).toBe(82);
    expect(p.getData().couple).toMatchObject({ anniversary: '2020-05-01', weeklyGoal: 9 });
  });

  it('fragt, wer man ist, wenn das Handy als die andere Person eingerichtet ist', () => {
    setUp('Alex', 'Kim');
    const b = p.readBackup(backupText());
    expect(p.asksWho(b)).toBe(true);
    p.restoreBackup(b, 'b');
    expect(p.getDevice().me).toBe('b');
    expect(p.getData().persons.a.name).toBe('Kim');
    expect(p.getData().persons.b).toMatchObject({ name: 'Alex', weightKg: 82 });
  });

  it('fragt auf einem verbundenen Handy nicht – da steht fest, wem es gehört', () => {
    setUp('Kimi', 'Alex');
    p.actions.markSynced();
    expect(p.asksWho(p.readBackup(backupText()))).toBe(false);
  });

  it('überschreibt auf demselben Handy nichts Neueres', () => {
    setUp('Kim', 'Alex');
    p.actions.updatePerson('a', { weightKg: 59 });
    p.restoreBackup(p.readBackup(backupText()), 'a');
    expect(p.getData().persons.a.weightKg).toBe(59);
  });
});

describe('Einrichtung', () => {
  it('überschreibt beim Verbinden kein gepflegtes Profil des Schatzes', () => {
    setUp('Kim', 'Alex');
    const theirs = p.readBackup(backupText()).data;
    expect(p.mergeData(theirs, p.getData(), 'b').data.persons.b.weightKg).toBe(82);
  });

  it('kommt trotzdem auf einem neuen Handy an', () => {
    setUp('Kim', 'Alex');
    expect(p.mergeData(p.emptyData(), p.getData(), 'b').data.persons).toMatchObject({ a: { name: 'Kim' }, b: { name: 'Alex' } });
  });
});
