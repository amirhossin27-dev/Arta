import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AppData, DeviceState } from '../types';

/** Der gemeinsame Speicher aller Fenster eines Geräts – Änderungen erfahren wie im Browser nur die anderen. */
function browser() {
  const items = new Map<string, string>();
  const windows: ((e: { key: string | null; newValue: string | null }) => void)[] = [];
  return {
    items,
    async open() {
      const own: typeof windows = [];
      const tell = (key: string, newValue: string | null) => windows.filter((w) => !own.includes(w)).forEach((w) => w({ key, newValue }));
      const localStorage = {
        get length() {
          return items.size;
        },
        key: (i: number) => [...items.keys()][i] ?? null,
        getItem: (k: string) => items.get(k) ?? null,
        setItem(k: string, v: string) {
          items.set(k, v);
          tell(k, v);
        },
        removeItem(k: string) {
          items.delete(k);
          tell(k, null);
        },
      };
      const env = () => {
        vi.stubGlobal('localStorage', localStorage);
        vi.stubGlobal('window', {
          setTimeout,
          clearTimeout,
          addEventListener(type: string, fn: (typeof windows)[number]) {
            if (type !== 'storage') return;
            own.push(fn);
            windows.push(fn);
          },
        });
      };
      env();
      vi.resetModules();
      const store = await import('../store');
      const reset = await import('../reset');
      const scan = await import('../foodScan');
      /** Etwas in diesem Fenster tun. */
      const use = <T,>(fn: (w: typeof store & typeof reset & typeof scan) => T): T => {
        env();
        return fn({ ...store, ...reset, ...scan });
      };
      return use;
    },
  };
}

let b: ReturnType<typeof browser>;
beforeEach(() => {
  b = browser();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const saved = <T,>(key: string) => JSON.parse(b.items.get(key) ?? 'null') as T;
const articles = (d: AppData) => Object.values(d.shopping).map((s) => s.name).sort();

describe('Speicher: zwei offene Fenster', () => {
  it('überschreiben sich nicht gegenseitig', async () => {
    const one = await b.open();
    const two = await b.open();
    one((w) => w.actions.addShopping([{ name: 'Tomaten', category: 'obst' }]));
    two((w) => w.actions.addShopping([{ name: 'Gurken', category: 'obst' }]));
    expect(articles(saved<AppData>('arta.data.v1'))).toEqual(['Gurken', 'Tomaten']);
    expect(articles(one((w) => w.getData()))).toEqual(['Gurken', 'Tomaten']);
  });

  it('zeigen Neues aus dem anderen Fenster gleich an', async () => {
    const one = await b.open();
    const two = await b.open();
    const changed = vi.fn();
    two((w) => w.subscribe(changed));
    one((w) => w.actions.addShopping([{ name: 'Tomaten', category: 'obst' }]));
    expect(changed).toHaveBeenCalled();
  });

  it('teilen sich auch die Einstellungen des Geräts', async () => {
    const one = await b.open();
    const two = await b.open();
    one((w) => w.actions.setSound(false));
    two((w) => w.actions.markTipPopup('2026-12-27'));
    expect(saved<DeviceState>('arta.device.v1')).toMatchObject({ sound: false, lastTipPopup: '2026-12-27' });
  });

  it('behalten ihren Stand, wenn der Speicher von außen geleert wird', async () => {
    const one = await b.open();
    const two = await b.open();
    one((w) => w.actions.addShopping([{ name: 'Tomaten', category: 'obst' }]));
    one(() => localStorage.removeItem('arta.data.v1'));
    expect(articles(two((w) => w.getData()))).toEqual(['Tomaten']);
  });
});

describe('Alles löschen', () => {
  it('lässt auf dem Handy nichts von Arta zurück', async () => {
    const one = await b.open();
    for (const key of ['arta.push.v1', 'arta.routines.v1', 'arta.cal.v1', 'arta.recipeDraft.v1', 'arta.kart.v1', 'arta.fight.v1', 'arta.hop.v1']) b.items.set(key, '{}');
    b.items.set('andere.app', 'bleibt');
    one((w) => {
      w.setApiKey('sk-geheim');
      w.actions.addShopping([{ name: 'Tomaten', category: 'obst' }]);
      w.resetPhone();
    });
    expect([...b.items.keys()].sort()).toEqual(['andere.app', 'arta.data.v1', 'arta.device.v1']);
    expect(articles(saved<AppData>('arta.data.v1'))).toEqual([]);
    expect(saved<DeviceState>('arta.device.v1').onboarded).toBe(false);
    expect(one((w) => w.getApiKey())).toBe('');
  });

  it('nimmt den eigenen Stand auch aus dem Live-Raum', async () => {
    vi.stubEnv('VITE_ARTA_DB_URL', 'https://arta-test.example.app/');
    vi.stubGlobal('EventSource', class {});
    const calls: string[] = [];
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      calls.push(`${init?.method ?? 'GET'} ${url.replace(/^.*\/([^/]+)\.json.*$/, '$1')}`);
      return { ok: true, status: 200 };
    });
    const one = await b.open();
    const device = one((w) => {
      w.actions.joinAs('b', w.emptyData());
      w.actions.setLive({ secret: 'A'.repeat(43), since: 1, linkedAt: 2 });
      return w.getDevice().deviceId;
    });
    one((w) => w.resetPhone());
    await vi.waitFor(() => expect(calls).toHaveLength(3));
    expect(calls.sort()).toEqual([`DELETE ${device}`, 'DELETE cal-feed-b', `DELETE push-${device}`].sort());
  });
});
