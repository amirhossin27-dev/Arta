import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AppData, LiveRoom, Memo } from '../types';

const DAY = 86_400_000;

/** Frisch geladene Module – jeder Test ist ein eigenes Handy. */
async function phone() {
  vi.resetModules();
  const store = await import('../store');
  const sync = await import('../sync');
  const live = await import('../live');
  const flow = await import('../syncFlow');
  return { ...store, ...sync, ...live, ...flow };
}
type Phone = Awaited<ReturnType<typeof phone>>;

const memo = (id: string, updatedAt: number): Memo => ({ id, title: id, text: '', emoji: '📝', color: 'gelb', createdBy: 'a', editedBy: 'a', createdAt: updatedAt, updatedAt });

function kimAndAlex(p: Phone, extra: Partial<AppData> = {}): AppData {
  const d = p.emptyData();
  d.persons.a = { ...d.persons.a, name: 'Kim', updatedAt: 10 };
  d.persons.b = { ...d.persons.b, name: 'Alex', updatedAt: 10 };
  return { ...d, ...extra };
}

/** Link von Alex (`b`) – mit Einladung in `room`, vor `days` Tagen verschickt. */
const linkFrom = (p: Phone, data: AppData, room?: LiveRoom, days = 0) =>
  p.encodePayload({ ...p.buildPayload(data, 'b', 'handy-alex', '2026-12-27'), at: Date.now() - days * DAY, live: room });

beforeEach(() => {
  vi.stubEnv('VITE_ARTA_DB_URL', 'https://arta-test.example.app/');
  vi.stubGlobal('EventSource', class {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('Sync-Link: Wechsel in einen anderen Live-Raum', () => {
  /** Kims Handy, schon live mit Alex verbunden. */
  async function linkedPhone() {
    const p = await phone();
    p.actions.joinAs('a', kimAndAlex(p));
    const room = { ...p.newRoom(), since: Date.now() - 30 * DAY, linkedAt: Date.now() - 29 * DAY };
    p.actions.setLive(room);
    return { p, room };
  }

  it('fragt nach, statt ein verbundenes Handy still umzuziehen', async () => {
    const { p, room } = await linkedPhone();
    const code = await linkFrom(p, kimAndAlex(p, { memos: { fremd: memo('fremd', 20) } }), p.newRoom());
    const r = await p.applySync(code);
    expect(r).toMatchObject({ ok: false, reason: 'other-room' });
    expect(p.getDevice().live?.secret).toBe(room.secret);
    expect(p.getData().memos.fremd).toBeUndefined();
  });

  it('wechselt erst nach dem Ja', async () => {
    const { p } = await linkedPhone();
    const next = p.newRoom();
    const code = await linkFrom(p, kimAndAlex(p), next);
    expect(await p.applySync(code, { switchRoom: true })).toMatchObject({ ok: true, liveJoined: true });
    expect(p.getDevice().live?.secret).toBe(next.secret);
  });

  it('fragt nicht bei einem Link aus dem eigenen Raum', async () => {
    const { p, room } = await linkedPhone();
    const code = await linkFrom(p, kimAndAlex(p), { secret: room.secret, since: room.since });
    expect(await p.applySync(code)).toMatchObject({ ok: true, liveJoined: false });
  });

  it('fragt nicht, wenn der Link zu einem älteren Raum gehört – dann bleibt das Handy, wo es ist', async () => {
    const { p, room } = await linkedPhone();
    const code = await linkFrom(p, kimAndAlex(p), { ...p.newRoom(), since: room.since - DAY });
    expect(await p.applySync(code)).toMatchObject({ ok: true, liveJoined: false });
    expect(p.getDevice().live?.secret).toBe(room.secret);
  });

  it('verbindet ein noch unverbundenes Handy wie bisher ohne Nachfrage', async () => {
    const p = await phone();
    p.actions.joinAs('a', kimAndAlex(p));
    p.ensureRoom();
    const room = { ...p.newRoom(), since: Date.now() + 1000 };
    expect(await p.applySync(await linkFrom(p, kimAndAlex(p), room))).toMatchObject({ ok: true, liveJoined: true });
    expect(p.getDevice().live?.secret).toBe(room.secret);
  });
});

describe('Sync-Link: alte Links', () => {
  it('holen beim Einrichten nichts Gelöschtes zurück, verbinden aber weiterhin', async () => {
    const p = await phone();
    const room = p.newRoom();
    const code = await linkFrom(p, kimAndAlex(p, { memos: { alt: memo('alt', 20) } }), room, 100);
    p.joinWith(await p.readCode(code));
    expect(p.getData().memos).toEqual({});
    expect(p.getData().persons.b.name).toBe('Alex');
    expect(p.getDevice().live?.secret).toBe(room.secret);
  });

  it('bringen auf einem eingerichteten Handy nur Profile mit', async () => {
    const p = await phone();
    p.actions.joinAs('a', p.emptyData());
    const code = await linkFrom(p, kimAndAlex(p, { memos: { alt: memo('alt', 20) } }), p.newRoom(), 100);
    expect(await p.applySync(code)).toMatchObject({ ok: true });
    expect(p.getData().memos).toEqual({});
    expect(p.getData().persons.b.name).toBe('Alex');
  });

  it('gelten ohne Live-Sync weiter ganz, denn dann gibt es keinen anderen Weg', async () => {
    const p = await phone();
    p.actions.joinAs('a', p.emptyData());
    await p.applySync(await linkFrom(p, kimAndAlex(p, { memos: { alt: memo('alt', 20) } }), undefined, 100));
    expect(p.getData().memos.alt).toBeDefined();
  });
});

describe('Live-Sync im Raum', () => {
  /** Kims Handy startet den Live-Sync und bekommt den ganzen Raum geschickt. */
  async function openRoom(nodes: (p: Phone, key: CryptoKey) => Promise<Record<string, unknown>>) {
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
    const calls: string[] = [];
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      calls.push(`${init?.method ?? 'GET'} ${url.replace(/^.*\/([^/]+)\.json.*$/, '$1')}`);
      return { ok: true, status: 200 };
    });
    const on: Record<string, () => void> = {};
    const doc = { visibilityState: 'visible', addEventListener: (type: string, fn: () => void) => (on[type] = fn) };
    vi.stubGlobal('document', doc);
    vi.stubGlobal('window', { addEventListener: (type: string, fn: () => void) => (on[type] = fn), setTimeout, clearTimeout, innerWidth: 390, innerHeight: 800 });
    vi.stubGlobal('navigator', { onLine: true });
    const p = await phone();
    p.actions.joinAs('a', kimAndAlex(p));
    const room = { ...p.newRoom(), linkedAt: 1 };
    p.actions.setLive(room);
    const data = await nodes(p, (await p.deriveRoom(room.secret)).key);
    p.startLive();
    await vi.waitFor(() => expect(streams).toHaveLength(1));
    streams[0].listeners.put({ data: JSON.stringify({ path: '/', data }) });
    // Alex' aktueller Stand kommt zuletzt an – danach ist auch der alte Stand verarbeitet.
    await vi.waitFor(() => expect(p.getData().memos.neu).toBeDefined());
    /** Das Netz fällt aus oder kommt wieder. */
    const network = (up: boolean) => {
      vi.stubGlobal('navigator', { onLine: up });
      on[up ? 'online' : 'offline']();
    };
    const answer = (k: number) => streams[k].listeners.put({ data: JSON.stringify({ path: '/', data }) });
    const show = (visible: boolean) => {
      doc.visibilityState = visible ? 'visible' : 'hidden';
      on.visibilitychange();
    };
    return { p, calls, streams, network, answer, show };
  }

  const state = (p: Phone, key: CryptoKey, from: 'a' | 'b', device: string, days: number, id: string) =>
    p.seal({ ...p.buildPayload(kimAndAlex(p, { memos: { [id]: memo(id, Date.now() - days * DAY) } }), from, device, '2026-12-27'), at: Date.now() - days * DAY }, key);

  it('alte Geräte bringen Gelöschtes nicht zurück, auch wenn die Löschung schon vergessen ist', async () => {
    const { p } = await openRoom(async (p, key) => ({
      'alt-safari': await state(p, key, 'a', 'alt-safari', 100, 'geloescht'),
      'handy-alex': await state(p, key, 'b', 'handy-alex', 1, 'neu'),
    }));
    expect(p.getData().memos.geloescht).toBeUndefined();
  });

  it('alte Geräte werden aufgeräumt – aber nur die eigenen, nicht die vom Schatz', async () => {
    const { calls } = await openRoom(async (p, key) => ({
      'alt-safari': await state(p, key, 'a', 'alt-safari', 100, 'x'),
      'alex-frueher': await state(p, key, 'b', 'alex-frueher', 100, 'y'),
      'handy-alex': await state(p, key, 'b', 'handy-alex', 1, 'neu'),
    }));
    await vi.waitFor(() => expect(calls).toContain('DELETE alt-safari'));
    expect(calls).not.toContain('DELETE alex-frueher');
    expect(calls).not.toContain('DELETE handy-alex');
  });

  it('ist nach einem kurzen Funkloch wieder „online“, auch wenn die alte Verbindung nie abgerissen ist', async () => {
    const { p, streams, network, answer } = await openRoom(async (p, key) => ({ 'handy-alex': await state(p, key, 'b', 'handy-alex', 1, 'neu') }));
    expect(p.getLiveStatus().state).toBe('online');
    network(false);
    expect(p.getLiveStatus().state).toBe('offline');
    network(true);
    expect(p.getLiveStatus().state).toBe('connecting');
    expect(streams).toHaveLength(2);
    answer(1);
    expect(p.getLiveStatus().state).toBe('online');
  });

  it('verbindet sich neu, wenn das Netz im Hintergrund wiederkam', async () => {
    const { p, streams, network, answer, show } = await openRoom(async (p, key) => ({ 'handy-alex': await state(p, key, 'b', 'handy-alex', 1, 'neu') }));
    p.setKeepAliveHidden(() => true);
    show(false);
    network(false);
    network(true);
    show(true);
    expect(streams).toHaveLength(2);
    answer(1);
    expect(p.getLiveStatus().state).toBe('online');
  });
});
