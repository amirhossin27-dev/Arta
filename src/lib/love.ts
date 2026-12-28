import { uid } from './random';
import type { LoveNote } from './types';

export interface LovePopup {
  id: string;
  emoji: string;
  title?: string;
  text: string;
  tone?: 'love' | 'sport' | 'food' | 'party' | 'info';
  /** Große Einblendung in der Mitte, sonst kleiner Toast oben. Ton „party“ bringt Konfetti. */
  big?: boolean;
  duration?: number;
  /** Vom Schatz geschrieben: kommt auch dann noch, wenn schon viele Einblendungen warten. */
  keep?: boolean;
}

/** So viele Einblendungen warten höchstens hintereinander. */
const MAX_WAITING = 5;

/** Einblendung hinten anstellen. Warten schon viele, fallen kleine Grüße weg – nie etwas vom Schatz. */
export function queuePopup(queue: LovePopup[], popup: LovePopup): LovePopup[] {
  return queue.length >= MAX_WAITING && !popup.keep ? queue : [...queue, popup];
}

/**
 * Einblendungen für neue Botschaften. Sind es sehr viele, sagt die letzte, wie viele noch warten.
 * `shown`: die IDs, deren Text wirklich zu sehen ist – nur die gelten als gelesen.
 */
export function noteMoments(notes: LoveNote[], partner: string): { popups: Omit<LovePopup, 'id'>[]; shown: string[] } {
  const now = notes.length > MAX_WAITING ? notes.slice(0, MAX_WAITING - 1) : notes;
  const popups = now.map((n): Omit<LovePopup, 'id'> =>
    n.kind === 'cheer'
      ? { emoji: '📣', title: `${partner} feuert dich an!`, text: n.text, tone: 'sport', keep: true }
      : { emoji: '💌', title: `Botschaft von ${partner}`, text: n.text, tone: 'love', big: notes.length === 1, keep: true },
  );
  const more = notes.length - now.length;
  if (more) popups.push({ emoji: '💌', title: `${more} weitere Botschaften von ${partner}`, text: 'Du findest sie unter „Wir“ bei euren Botschaften.', tone: 'love', keep: true });
  return { popups, shown: now.map((n) => n.id) };
}

export type LoveEvent =
  | { type: 'popup'; popup: LovePopup }
  | { type: 'burst'; x: number; y: number; emoji: string; count: number }
  | { type: 'confetti' };

const listeners = new Set<(e: LoveEvent) => void>();

export function onLove(fn: (e: LoveEvent) => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

const emit = (e: LoveEvent) => listeners.forEach((l) => l(e));

export function showLove(popup: Omit<LovePopup, 'id'>) {
  emit({ type: 'popup', popup: { ...popup, id: uid() } });
}

/** Herzchen steigen von der Stelle auf, an der getippt wurde. */
export function heartBurst(target?: { clientX: number; clientY: number; currentTarget?: EventTarget | null }, emoji = '❤️', count = 8) {
  let x = window.innerWidth / 2;
  let y = window.innerHeight / 2;
  if (target) {
    if (target.clientX || target.clientY) {
      x = target.clientX;
      y = target.clientY;
    } else if (target.currentTarget instanceof Element) {
      const r = target.currentTarget.getBoundingClientRect();
      x = r.left + r.width / 2;
      y = r.top + r.height / 2;
    }
  }
  emit({ type: 'burst', x, y, emoji, count });
  try {
    navigator.vibrate?.(25);
  } catch {
    // Vibration nicht verfügbar
  }
}

export function confetti() {
  emit({ type: 'confetti' });
}
