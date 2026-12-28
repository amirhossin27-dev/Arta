import { describe, expect, it } from 'vitest';
import code from '../../../public/sw.js?raw';

const ORIGIN = 'https://arta.example';
const abs = (u: string | Request) => new URL(typeof u === 'string' ? u : u.url, `${ORIGIN}/Arta/`).href;
const page = (version: string) => `<script src="./assets/index-${version}.js"></script><link href="./assets/index-${version}.css">`;

/** Der Service Worker aus `public/sw.js` mit einem kleinen Server und Speicher drumherum. */
function worker() {
  const store = new Map<string, Response>();
  const cache = {
    match: async (r: string | Request) => store.get(abs(r))?.clone(),
    put: async (r: string | Request, res: Response) => void store.set(abs(r), res),
    delete: async (r: string | Request) => store.delete(abs(r)),
    keys: async () => [...store.keys()].map((url) => ({ url })),
    add: (u: string) => cache.addAll([u]),
    async addAll(list: string[]): Promise<void> {
      const all = await Promise.all(list.map(async (u) => [u, await fetch(u)] as const));
      if (all.some(([, res]) => !res.ok)) throw new TypeError('addAll');
      for (const [u, res] of all) store.set(abs(u), res);
    },
  };
  const server = { version: 'v1', down: (_path: string) => false };
  const fetch = async (r: string | Request) => {
    const path = new URL(abs(r)).pathname.replace('/Arta/', '');
    if (server.down(path)) throw new TypeError('Failed to fetch');
    if (path === '' || path === 'index.html') return new Response(page(server.version));
    if (path.startsWith('assets/') && !path.includes(server.version)) return new Response('', { status: 404 });
    return new Response(`Inhalt von ${path}`);
  };
  const handlers: Record<string, (e: unknown) => void> = {};
  const self = {
    location: { origin: ORIGIN },
    navigator: { userAgent: '' },
    addEventListener: (type: string, fn: (e: unknown) => void) => (handlers[type] = fn),
    skipWaiting: async () => undefined,
    clients: { claim: async () => undefined },
  };
  const caches = { open: async () => cache, keys: async () => ['arta-v1'], match: cache.match, delete: async () => true };
  new Function('self', 'caches', 'fetch', code)(self, caches, fetch);

  async function run(type: string, extra: object = {}) {
    const waits: Promise<unknown>[] = [];
    let answer: Promise<Response | undefined> | undefined;
    handlers[type]({ ...extra, waitUntil: (p: Promise<unknown>) => waits.push(p), respondWith: (p: Promise<Response>) => (answer = p) });
    const res = await answer?.catch(() => undefined);
    const results = await Promise.allSettled(waits);
    // Was der Worker ohne waitUntil nebenher tut, auch noch fertig werden lassen.
    await new Promise((r) => setTimeout(r, 20));
    return { res, failed: results.some((r) => r.status === 'rejected') };
  }
  const get = (path: string, mode = 'cors') => run('fetch', { request: { method: 'GET', url: abs(path), mode } });
  return {
    server,
    install: () => run('install'),
    /** Seite öffnen – `Inhalt`, `undefined` = weiße Seite. */
    async open() {
      const html = await (await get('./', 'navigate')).res?.text();
      const files = html?.match(/assets\/[\w.-]+/g) ?? [];
      const loaded = await Promise.all(files.map(async (f) => (await get(f)).res?.ok));
      return { html, complete: files.length > 0 && loaded.every(Boolean) };
    },
    cached: () => [...store.keys()].map((u) => u.replace(`${ORIGIN}/Arta/`, '')).sort(),
  };
}

describe('Service Worker: Arta ohne Netz', () => {
  it('startet schon nach dem allerersten Besuch offline', async () => {
    const w = worker();
    await w.install();
    w.server.down = () => true;
    expect(await w.open()).toEqual({ html: page('v1'), complete: true });
  });

  it('behält die alte Version, solange die neue nicht ganz geladen ist', async () => {
    const w = worker();
    await w.install();
    await w.open();
    w.server.version = 'v2';
    w.server.down = (path) => path.endsWith('.js'); // Funkloch mitten im Update
    await w.open();
    w.server.down = () => true;
    expect(await w.open()).toEqual({ html: page('v1'), complete: true });
  });

  it('wechselt nach einem ganzen Update und räumt die alten Dateien weg', async () => {
    const w = worker();
    await w.install();
    await w.open();
    w.server.version = 'v2';
    await w.open();
    expect(w.cached().filter((f) => f.startsWith('assets/'))).toEqual(['assets/index-v2.css', 'assets/index-v2.js']);
    w.server.down = () => true;
    expect(await w.open()).toEqual({ html: page('v2'), complete: true });
  });

  it('holt ein abgebrochenes Update beim nächsten Öffnen nach', async () => {
    const w = worker();
    await w.install();
    w.server.version = 'v2';
    w.server.down = (path) => path.endsWith('.css');
    await w.open();
    w.server.down = () => false;
    await w.open();
    w.server.down = () => true;
    expect(await w.open()).toEqual({ html: page('v2'), complete: true });
  });

  it('gibt bei einer Neuinstallation im Funkloch nicht die alte Version auf', async () => {
    const w = worker();
    await w.install();
    w.server.version = 'v2';
    w.server.down = (path) => path.endsWith('.js');
    expect((await w.install()).failed).toBe(true);
    w.server.down = () => true;
    expect(await w.open()).toEqual({ html: page('v1'), complete: true });
  });
});
