import { describe, expect, it } from 'vitest';
import { noteMoments, queuePopup, type LovePopup } from '../love';
import type { LoveNote } from '../types';

const note = (n: number, extra: Partial<LoveNote> = {}): LoveNote => ({ id: `n${n}`, from: 'b', to: 'a', text: `Nachricht ${n}`, kind: 'note', surprise: false, createdAt: n, seen: false, updatedAt: n, ...extra });
const notes = (count: number) => Array.from({ length: count }, (_, i) => note(i + 1));
const popup = (id: string, extra: Partial<LovePopup> = {}): LovePopup => ({ id, emoji: '💗', text: id, ...extra });

describe('Einblendungen: neue Botschaften', () => {
  it('eine einzelne kommt groß, mehrere nacheinander klein', () => {
    expect(noteMoments(notes(1), 'Alex').popups).toMatchObject([{ title: 'Botschaft von Alex', text: 'Nachricht 1', big: true }]);
    const two = noteMoments([note(1), note(2, { kind: 'cheer' })], 'Alex').popups;
    expect(two).toMatchObject([
      { title: 'Botschaft von Alex', big: false },
      { title: 'Alex feuert dich an!', text: 'Nachricht 2' },
    ]);
  });

  it('bei fünf erscheinen noch alle einzeln', () => {
    const { popups, shown } = noteMoments(notes(5), 'Alex');
    expect(popups.map((p) => p.text)).toEqual(['Nachricht 1', 'Nachricht 2', 'Nachricht 3', 'Nachricht 4', 'Nachricht 5']);
    expect(shown).toHaveLength(5);
  });

  it('bei mehr sagt die letzte Einblendung, wie viele noch warten – und nur gezeigte gelten als gelesen', () => {
    const { popups, shown } = noteMoments(notes(8), 'Alex');
    expect(popups).toHaveLength(5);
    expect(popups[4].title).toBe('4 weitere Botschaften von Alex');
    expect(shown).toEqual(['n1', 'n2', 'n3', 'n4']);
  });
});

describe('Einblendungen: Warteschlange', () => {
  const full = ['1', '2', '3', '4', '5'].map((id) => popup(id));

  it('lässt kleine Grüße weg, wenn schon viele warten', () => {
    expect(queuePopup(full, popup('6'))).toBe(full);
    expect(queuePopup(full.slice(1), popup('6')).map((p) => p.id)).toEqual(['2', '3', '4', '5', '6']);
  });

  it('lässt nie weg, was der Schatz geschrieben hat', () => {
    expect(queuePopup(full, popup('6', { keep: true }))).toHaveLength(6);
    expect(noteMoments(notes(8), 'Alex').popups.every((p) => p.keep)).toBe(true);
  });
});
