import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ArcadeDoc, MatchDoc } from '../online';

/** Kims Handy im Live-Raum; Alex' Kanal kommt über den (nachgestellten) Server herein. */
async function kim() {
  const streams: { listeners: Record<string, (e: { data: string }) => void> }[] = [];
  vi.stubGlobal(
    'EventSource',
    class {
      static CLOSED = 2;
      listeners: Record<string, (e: { data: string }) => void> = {};
      constructor() {
        streams.push(this);
      }
      addEventListener(type: string, fn: (e: { data: string }) => void) {
        this.listeners[type] = fn;
      }
      close() {}
    },
  );
  vi.resetModules();
  const store = await import('../../lib/store');
  const live = await import('../../lib/live');
  const online = await import('../online');
  const room = { ...live.newRoom(), linkedAt: 1 };
  store.actions.joinAs('a', store.emptyData());
  store.actions.setLive(room);
  const { key } = await live.deriveRoom(room.secret);
  live.startLive();
  await vi.waitFor(() => expect(streams).toHaveLength(1));
  let at = Date.now();
  const fromAlex = async (m: MatchDoc) => {
    const doc: ArcadeDoc = { v: 1, by: 'b', at: ++at, m };
    streams[0].listeners.put({ data: JSON.stringify({ path: '/arcade-b', data: await live.sealJson(doc, at, key) }) });
    await vi.waitFor(() => expect(online.readDoc('b')?.at).toBe(at));
  };
  /** Was Alex sieht, wenn Kims Kanal bei Alex ankommt. */
  const seenByAlex = () => online.matchView(online.readDoc('b'), online.readDoc('a'), 'b');
  return { ...online, fromAlex, seenByAlex };
}

const invitation = (id: string): MatchDoc => ({ id, game: 'uno', host: 'b', stake: null, since: Date.now(), ready: 0 });

beforeEach(() => {
  vi.stubEnv('VITE_ARTA_DB_URL', 'https://arta-test.example.app/');
  vi.stubGlobal('fetch', async () => ({ ok: true, status: 200, json: async () => ({}) }));
  vi.stubGlobal('document', { visibilityState: 'visible', addEventListener: () => {} });
  vi.stubGlobal('window', { addEventListener: () => {}, setTimeout, clearTimeout });
  vi.stubGlobal('navigator', { onLine: true });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('Online-Einladungen', () => {
  it('„Später“ sagt dem Schatz ab', async () => {
    const p = await kim();
    await p.fromAlex(invitation('von-alex'));
    expect(p.getArcade().invite?.id).toBe('von-alex');
    p.declineMatch(p.getArcade().invite!);
    expect(p.getArcade().invite).toBeUndefined();
    expect(p.seenByAlex()?.declined).toBe(true);
  });

  it('„Später“ lässt die eigene Einladung bestehen, wenn beide gleichzeitig einladen', async () => {
    const p = await kim();
    const mine = p.hostMatch('uno', null)!;
    await p.fromAlex(invitation('von-alex'));
    p.declineMatch(p.getArcade().invite!);
    expect(p.getArcade().match).toMatchObject({ id: mine, me: 'p1', declined: false });
    expect(p.getArcade().invite).toBeUndefined();
    expect(p.seenByAlex()?.declined).toBe(true);
    // Kims eigene Partie läuft weiter, die Absage bleibt dabei stehen.
    p.setReady(mine, 1);
    expect(p.getArcade().invite).toBeUndefined();
    expect(p.seenByAlex()?.declined).toBe(true);
  });

  it('eine neue Einladung vom Schatz erscheint nach der Absage wieder', async () => {
    const p = await kim();
    p.hostMatch('uno', null);
    await p.fromAlex(invitation('erste'));
    p.declineMatch(p.getArcade().invite!);
    await p.fromAlex(invitation('zweite'));
    expect(p.getArcade().invite?.id).toBe('zweite');
    expect(p.seenByAlex()?.declined).toBe(false);
  });
});
