import { useSyncExternalStore } from 'react';
import { todayKey } from './date';
import { applyCalNode, CAL_FEED_PREFIX, clearCal, isCal, saveFeedFp } from './calendar';
import { applyHealthNode, clearHealth, isHealth } from './health';
import { diaryNews } from './diary';
import { LIVE_DB_URL } from './liveConfig';
import { heartBurst, showLove } from './love';
import { memosText } from './memos';
import { recipesText } from './ownRecipes';
import { heartsOn } from './stats';
import { actions, commitData, getData, getDevice, subscribe, useDevice } from './store';
import { buildPayload, canCompress, checkPayload, fromB64Url, isStale, mergeData, pipe, toB64Url, type MergeStats, type SyncPayload } from './sync';
import { other, type LiveRoom } from './types';

/**
 * Live-Sync: Jedes Handy legt seinen Stand verschlüsselt in einem gemeinsamen „Raum“ der
 * Firebase Realtime Database ab und hört per Server-Sent Events auf die Stände der anderen.
 * Zusammengeführt wird wie beim Link-Sync per last-writer-wins. Raum-Adresse und Schlüssel
 * stecken nur im Einladungslink – die Datenbank sieht ausschließlich Zeichensalat.
 */

// ───── Verschlüsselung ─────

const enc = new TextEncoder();
const SALT = enc.encode('arta-live-v1');

export interface RoomKeys {
  /** Pfad des Raums in der Datenbank (verrät nichts über den Schlüssel). */
  id: string;
  /**
   * Zweiter Raum nur für die Fotos (gleiche Datenbank-Regeln, ein Eintrag pro Foto). So hängen
   * die großen Bilder nicht am Echtzeit-Stream, der bei jedem App-Start den ganzen Raum lädt.
   */
  photos: string;
  key: CryptoKey;
}

const hex = (bits: ArrayBuffer) => Array.from(new Uint8Array(bits), (b) => b.toString(16).padStart(2, '0')).join('');

export async function deriveRoom(secret: string): Promise<RoomKeys> {
  const base = await crypto.subtle.importKey('raw', fromB64Url(secret), 'HKDF', false, ['deriveBits', 'deriveKey']);
  const bits = await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: SALT, info: enc.encode('room') }, base, 128);
  const photoBits = await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: SALT, info: enc.encode('photos') }, base, 128);
  const key = await crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: SALT, info: enc.encode('key') },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
  return { id: hex(bits), photos: hex(photoBits), key };
}

export function newRoom(): LiveRoom {
  return { secret: toB64Url(crypto.getRandomValues(new Uint8Array(32))), since: Date.now() };
}

/** So liegt der Stand eines Geräts in der Datenbank (siehe database.rules.json). */
export interface LiveNode {
  v: 1;
  at: number;
  iv: string;
  ct: string;
}

export async function seal(p: SyncPayload, key: CryptoKey): Promise<LiveNode> {
  return sealJson(p, p.at, key);
}

export async function unseal(node: LiveNode, key: CryptoKey): Promise<SyncPayload> {
  return checkPayload(await unsealJson(node, key));
}

/** Beliebige Daten verschlüsselt verpacken (für den Stand und für die Spiele-Kanäle). */
export async function sealJson(value: unknown, at: number, key: CryptoKey): Promise<LiveNode> {
  const json = enc.encode(JSON.stringify(value));
  const zip = canCompress();
  const body = zip ? await pipe(json, new CompressionStream('deflate-raw')) : json;
  const plain = new Uint8Array(body.length + 1);
  plain[0] = zip ? 1 : 0;
  plain.set(body, 1);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain);
  return { v: 1, at, iv: toB64Url(iv), ct: toB64Url(new Uint8Array(ct)) };
}

export async function unsealJson(node: LiveNode, key: CryptoKey): Promise<unknown> {
  const plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64Url(node.iv) }, key, fromB64Url(node.ct)));
  const body = plain.subarray(1);
  const json = plain[0] === 1 ? await pipe(body, new DecompressionStream('deflate-raw')) : body;
  return JSON.parse(new TextDecoder().decode(json));
}

function isNode(x: unknown): x is LiveNode {
  const n = x as LiveNode | null;
  return !!n && typeof n === 'object' && n.v === 1 && typeof n.at === 'number' && typeof n.iv === 'string' && typeof n.ct === 'string';
}

// ───── Raum: Einladung & Wechsel ─────

/** Live-Sync ist eingerichtet und der Browser kann ihn (https, EventSource). */
export const liveAvailable = () =>
  !!LIVE_DB_URL && typeof EventSource !== 'undefined' && typeof globalThis.crypto?.subtle !== 'undefined';

/** Raum für eine Einladung – wird beim ersten Link automatisch angelegt. */
export function ensureRoom(): LiveRoom | undefined {
  if (!liveAvailable()) return undefined;
  const cur = getDevice().live;
  if (cur) return { secret: cur.secret, since: cur.since };
  const room = newRoom();
  actions.setLive(room);
  return room;
}

/**
 * Raum aus einer Einladung übernehmen. Haben beide Handys schon einen Raum, gewinnt der neuere –
 * so landen beide sicher im selben, auch wenn ihr euch gleichzeitig Links schickt.
 */
export function adoptRoom(incoming: LiveRoom | undefined, force = false): boolean {
  if (!incoming || !liveAvailable()) return false;
  const mine = getDevice().live;
  if (mine?.secret === incoming.secret) return false;
  if (mine && !force && mine.since >= incoming.since) return false;
  // Wer die Einladung geschickt hat, ist schon im Raum – also gleich als verbunden merken.
  actions.setLive({ secret: incoming.secret, since: incoming.since, linkedAt: Date.now() });
  return true;
}

/** Würde diese Einladung ein schon verbundenes Handy in einen anderen Raum holen? Dann erst nachfragen. */
export function leavesRoom(incoming: LiveRoom | undefined): boolean {
  const mine = getDevice().live;
  return !!incoming && liveAvailable() && !!mine?.linkedAt && mine.secret !== incoming.secret && incoming.since > mine.since;
}

/** Live-Sync auf diesem Handy beenden und den eigenen Stand aus dem Raum löschen. */
export async function leaveRoom() {
  // Gleich merken, wer hier geht: Beim Zurücksetzen ist das Handy sofort danach ein unbeschriebenes.
  const { live: room, deviceId: device, me } = getDevice();
  if (!room) return;
  actions.setLive(undefined);
  saveFeedFp(undefined);
  try {
    const { id } = await deriveRoom(room.secret);
    await Promise.all([
      fetch(nodeUrl(id, device), { method: 'DELETE' }),
      fetch(nodeUrl(id, `${PUSH_PREFIX}${device}`), { method: 'DELETE' }),
      // Eigener Eintrag fürs Kalender-Abo – die Termine hat der Schatz ja selbst auch noch.
      fetch(nodeUrl(id, `${CAL_FEED_PREFIX}${me}`), { method: 'DELETE' }),
    ]);
  } catch {
    // offline – der alte Stand bleibt einfach liegen
  }
}

/** Für Texte wie „kommt sofort an“ vs. „beim nächsten Sync“. */
export function useLive(): boolean {
  const device = useDevice();
  return !!device.live && liveAvailable();
}

export const isLive = () => !!getDevice().live && liveAvailable();

// ───── Status für die Oberfläche ─────

export type LiveState = 'off' | 'connecting' | 'online' | 'offline' | 'error';

export interface LiveStatus {
  state: LiveState;
  message?: string;
  /** Wann der Partner zuletzt etwas geschickt hat. */
  partnerAt?: number;
  /** Eigene Änderungen warten noch auf den Upload. */
  pending: boolean;
  lastPushAt?: number;
}

let status: LiveStatus = { state: 'off', pending: false };
const statusListeners = new Set<() => void>();

function setStatus(changes: Partial<LiveStatus>) {
  status = { ...status, ...changes };
  statusListeners.forEach((l) => l());
}

const subscribeStatus = (fn: () => void) => {
  statusListeners.add(fn);
  return () => {
    statusListeners.delete(fn);
  };
};

export const getLiveStatus = () => status;

/** Für Module außerhalb von React (z. B. die Mitteilungen). */
export const onLiveStatus = subscribeStatus;

export function useLiveStatus(): LiveStatus {
  return useSyncExternalStore(subscribeStatus, getLiveStatus, getLiveStatus);
}

// ───── Firebase-Stream ─────

type Tree = Record<string, unknown>;

function setAt(obj: unknown, parts: string[], value: unknown): unknown {
  if (!parts.length) return value;
  const [head, ...rest] = parts;
  const base: Tree = obj && typeof obj === 'object' ? { ...(obj as Tree) } : {};
  const next = setAt(base[head], rest, value);
  if (next === null || next === undefined) delete base[head];
  else base[head] = next;
  return base;
}

function getAt(obj: unknown, parts: string[]): unknown {
  return parts.reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Tree)[k] : undefined), obj);
}

/**
 * Wendet ein `put`/`patch`-Ereignis der Firebase-REST-Schnittstelle auf unsere Kopie des Raums an
 * und meldet, welche Geräte-Einträge sich geändert haben.
 */
export function applyStreamEvent(room: Tree, type: 'put' | 'patch', path: string, data: unknown): { room: Tree; touched: string[] } {
  const parts = path.split('/').filter(Boolean);
  let next: unknown = room;
  if (type === 'put') {
    next = setAt(room, parts, data);
  } else if (data && typeof data === 'object') {
    for (const [k, v] of Object.entries(data as Tree)) next = setAt(next, [...parts, ...k.split('/').filter(Boolean)], v);
  }
  const out = (next && typeof next === 'object' ? next : {}) as Tree;
  let touched: string[];
  if (parts.length) touched = [parts[0]];
  else if (type === 'patch' && data && typeof data === 'object') touched = Object.keys(data as Tree).map((k) => k.split('/').filter(Boolean)[0]);
  else touched = [...new Set([...Object.keys(room), ...Object.keys(out)])];
  return { room: out, touched: touched.filter((d) => getAt(out, [d]) !== undefined) };
}

const roomUrl = (id: string) => `${LIVE_DB_URL}/rooms/${id}.json`;
const nodeUrl = (id: string, device: string) => `${LIVE_DB_URL}/rooms/${id}/${device}.json`;

// ───── Verbindung ─────

interface Session {
  room: LiveRoom;
  keys?: RoomKeys;
  keysReady: Promise<RoomKeys>;
  stream?: EventSource;
  mirror: Tree;
  /** Zuletzt übernommener Stand je Gerät (`at`), damit nichts doppelt zusammengeführt wird. */
  merged: Map<string, number>;
  queue: Promise<void>;
  pushTimer?: number;
  pushRetries: number;
  pushing: boolean;
  pushAgain: boolean;
  /** Seit wann die App im Hintergrund ist (nur wenn die Verbindung dabei offen bleibt). */
  hiddenAt?: number;
  /** Erster Upload nach dem Start: immer senden, damit der Partner sieht, dass wir da sind. */
  greeted: boolean;
  lastPushed?: string;
  retryTimer?: number;
  streamRetries: number;
  closed: boolean;
}

let session: Session | null = null;
let lastData = getData();
let applyingRemote = false;

const PUSH_DELAY = 400;

function streamError(message: string) {
  setStatus({ state: 'error', message });
}

function connect(s: Session) {
  if (s.closed || !s.keys || s.stream || (document.visibilityState === 'hidden' && !keepAliveHidden())) return;
  window.clearTimeout(s.retryTimer);
  setStatus({ state: navigator.onLine === false ? 'offline' : 'connecting', message: undefined });
  const es = new EventSource(roomUrl(s.keys.id));
  s.stream = es;
  const onData = (type: 'put' | 'patch') => (e: MessageEvent<string>) => {
    let msg: { path: string; data: unknown };
    try {
      msg = JSON.parse(e.data);
    } catch {
      return;
    }
    const first = status.state !== 'online';
    const prev = s.mirror;
    const { room, touched } = applyStreamEvent(prev, type, msg.path ?? '/', msg.data);
    s.mirror = room;
    s.streamRetries = 0;
    if (first) setStatus({ state: 'online', message: undefined });
    const me = getDevice().deviceId;
    for (const name of new Set([...Object.keys(prev), ...Object.keys(room)])) {
      if (isChannel(name) && prev[name] !== room[name]) s.queue = s.queue.then(() => readChannel(s, name, room[name]));
      if (isHealth(name) && prev[name] !== room[name]) s.queue = s.queue.then(() => applyHealthNode(name, room[name]));
      if (isCal(name) && prev[name] !== room[name]) applyCalNode(name, room[name]);
    }
    for (const dev of touched) {
      if (dev !== me && !isChannel(dev) && !isHealth(dev) && !isCal(dev)) s.queue = s.queue.then(() => mergeNode(s, dev, s.mirror[dev]));
    }
    if (!s.greeted) s.queue = s.queue.then(() => schedulePush(0));
  };
  es.addEventListener('put', onData('put') as EventListener);
  es.addEventListener('patch', onData('patch') as EventListener);
  // „cancel“: Die Datenbank-Regeln verweigern das Lesen.
  es.addEventListener('cancel', () => {
    dropStream(s);
    streamError('Die Datenbank lässt Arta nicht hinein – sind die Regeln aus database.rules.json eingetragen?');
  });
  es.onerror = () => {
    if (es.readyState !== EventSource.CLOSED) {
      if (status.state === 'online') setStatus({ state: 'connecting' });
      return;
    }
    // Der Browser gibt auf (z. B. bei HTTP-Fehlern) – wir versuchen es selbst später erneut.
    dropStream(s);
    void diagnose(s);
    const delay = Math.min(30_000, 1000 * 2 ** s.streamRetries) + Math.random() * 500;
    s.streamRetries++;
    s.retryTimer = window.setTimeout(() => connect(s), delay);
  };
}

function dropStream(s: Session) {
  s.stream?.close();
  s.stream = undefined;
}

/** Warum klappt die Verbindung nicht? Gibt Amir beim Einrichten einen Hinweis. */
async function diagnose(s: Session) {
  if (navigator.onLine === false) return setStatus({ state: 'offline', message: undefined });
  try {
    const res = await fetch(`${roomUrl(s.keys!.id)}?shallow=true`);
    if (s.closed) return;
    if (res.status === 401 || res.status === 403) streamError('Die Datenbank lässt Arta nicht hinein – sind die Regeln aus database.rules.json eingetragen?');
    else if (res.status === 404) streamError('Die Live-Datenbank wurde nicht gefunden – stimmt die Adresse?');
    else setStatus({ state: 'offline', message: undefined });
  } catch {
    if (!s.closed) setStatus({ state: 'offline', message: undefined });
  }
}

async function mergeNode(s: Session, dev: string, node: unknown) {
  if (s.closed || !s.keys || !isNode(node) || s.merged.get(dev) === node.at) return;
  let payload: SyncPayload;
  try {
    payload = await unseal(node, s.keys.key);
  } catch {
    return; // fremder oder beschädigter Eintrag
  }
  if (s.closed) return;
  s.merged.set(dev, node.at);
  const device = getDevice();
  if (isStale(node.at)) {
    // Dieses Gerät hat sich ewig nicht gemeldet (altes Handy, Safari vor dem Home-Bildschirm …). Den eigenen
    // Rest gleich wegräumen; meldet sich das Gerät doch wieder, legt es seinen Stand neu ab.
    if (payload.from === device.me) void fetch(nodeUrl(s.keys.id, dev), { method: 'DELETE' }).catch(() => undefined);
    return;
  }
  const partnerId = other(device.me);
  const today = todayKey();
  const before = heartsOn(getData(), today, payload.from);
  const { data, stats } = mergeData(getData(), payload.data, device.me);
  if (stats.changed) {
    applyingRemote = true;
    try {
      commitData(data);
    } finally {
      applyingRemote = false;
    }
    actions.markSynced();
  }
  if (payload.from !== partnerId) return;
  const firstContact = !status.partnerAt;
  setStatus({ partnerAt: Math.max(status.partnerAt ?? 0, payload.at) });
  const name = data.persons[partnerId].name;
  if (firstContact && payload.at > s.room.since && getDevice().live && !getDevice().live?.linkedAt) {
    actions.setLive({ ...getDevice().live!, linkedAt: Date.now() });
    showLove({ emoji: '⚡', title: `Live verbunden mit ${name}!`, text: 'Ab jetzt kommt alles sofort auf dem anderen Handy an. 💞', big: true, tone: 'party' });
  }
  const newHearts = Math.max(0, heartsOn(data, today, payload.from) - before);
  if (stats.changed || newHearts) announce(name, stats, newHearts);
}

// Mehrere Änderungen kurz hintereinander (z. B. fünf Einkaufsartikel) → eine Einblendung.
let announced: { name: string; stats: MergeStats; hearts: number } | null = null;
let announceTimer: number | undefined;

function announce(name: string, stats: MergeStats, hearts: number) {
  // Im Hintergrund sieht niemand die Einblendung – also bis zur Rückkehr in die App aufheben.
  if (document.visibilityState === 'hidden') return whenVisible(() => announce(name, stats, hearts));
  if (hearts) heartBurst(undefined, '❤️', Math.min(hearts * 4, 20));
  const acc = announced ?? { name, hearts: 0, stats: { changed: 0, newNotes: 0, newSurprises: 0, newCoupons: 0, newShopping: 0, newPlan: 0, newEvents: 0, newPhotos: 0, newMemos: 0, newDiary: 0, newDiaryReplies: 0, newRecipes: 0 } };
  for (const k of Object.keys(acc.stats) as (keyof MergeStats)[]) acc.stats[k] += stats[k];
  acc.hearts += hearts;
  announced = acc;
  window.clearTimeout(announceTimer);
  announceTimer = window.setTimeout(() => {
    announced = null;
    if (acc.hearts) showLove({ emoji: '❤️', title: `${acc.hearts}× Herz von ${acc.name}`, text: 'Da denkt jemand ganz fest an dich!', tone: 'love' });
    const text = liveSummary(acc.stats);
    if (text) showLove({ emoji: '⚡', title: `Neu von ${acc.name}`, text, tone: 'love' });
  }, 2500);
}

function whenVisible(fn: () => void) {
  const on = () => {
    if (document.visibilityState === 'hidden') return;
    document.removeEventListener('visibilitychange', on);
    fn();
  };
  document.addEventListener('visibilitychange', on);
}

/** Wie `summarize`, aber ohne Botschaften – die erscheinen ohnehin als eigene Einblendung. */
export function liveSummary(stats: MergeStats): string {
  const parts: string[] = [];
  if (stats.newSurprises) parts.push('🎁 eine kleine Überraschung …');
  if (stats.newCoupons) parts.push(`${stats.newCoupons} Gutschein${stats.newCoupons === 1 ? '' : 'e'} 🎟️`);
  if (stats.newPlan) parts.push(`${stats.newPlan} geplante Einheit${stats.newPlan === 1 ? '' : 'en'} 💪`);
  if (stats.newShopping) parts.push(`${stats.newShopping} Einkaufsartikel 🛒`);
  if (stats.newEvents) parts.push(`${stats.newEvents} neue${stats.newEvents === 1 ? 'r' : ''} Termin${stats.newEvents === 1 ? '' : 'e'} 📅`);
  if (stats.newPhotos) parts.push(`${stats.newPhotos} neue${stats.newPhotos === 1 ? 's Foto' : ' Fotos'} 📸`);
  if (stats.newMemos) parts.push(memosText(stats.newMemos));
  if (stats.newRecipes) parts.push(recipesText(stats.newRecipes));
  parts.push(...diaryNews(stats.newDiary, stats.newDiaryReplies));
  return parts.join(' · ');
}

// ───── Kanäle (Online-Spiele) ─────

/**
 * Neben den Geräte-Ständen kann ein Raum kleine „Kanäle“ enthalten – genauso verschlüsselt und
 * mit denselben Datenbank-Regeln. Die Spiele schicken darüber ihre Online-Partien hin und her.
 * Jeder Kanal hat genau einen Schreiber, deshalb reicht „neuester Zeitstempel gewinnt“.
 */
export const CHANNEL_PREFIX = 'arcade-';
/** Push-Abo eines Handys (`push-<Geräte-ID>`), damit das andere Handy ihm Mitteilungen schicken kann. */
export const PUSH_PREFIX = 'push-';
const isChannel = (name: string) => name.startsWith(CHANNEL_PREFIX) || name.startsWith(PUSH_PREFIX);

const channels = new Map<string, { value: unknown; at: number }>();
const channelListeners = new Set<() => void>();
const channelRetry = new Map<string, number>();
const sending = new Set<string>();
let channelVersion = 0;

function setChannel(name: string, value: unknown, at: number) {
  if (value === undefined) channels.delete(name);
  else channels.set(name, { value, at });
  channelVersion++;
  channelListeners.forEach((l) => l());
}

function clearChannels() {
  channelRetry.forEach((t) => window.clearTimeout(t));
  channelRetry.clear();
  if (!channels.size) return;
  channels.clear();
  channelVersion++;
  channelListeners.forEach((l) => l());
}

async function readChannel(s: Session, name: string, node: unknown) {
  if (s.closed || !s.keys) return;
  const known = channels.get(name);
  if (!isNode(node)) {
    // Gelöscht – außer wir haben gerade selbst etwas geschickt, das noch unterwegs ist.
    if (node === undefined && known && !channelRetry.has(name) && !sending.has(name)) setChannel(name, undefined, 0);
    return;
  }
  if (known && known.at >= node.at) return; // z. B. das Echo unseres eigenen Uploads
  let value: unknown;
  try {
    value = await unsealJson(node, s.keys.key);
  } catch {
    return;
  }
  if (s.closed || (channels.get(name)?.at ?? -1) >= node.at) return;
  setChannel(name, value, node.at);
}

export function subscribeChannels(fn: () => void) {
  channelListeners.add(fn);
  return () => {
    channelListeners.delete(fn);
  };
}

export const channelsVersion = () => channelVersion;

export function channelValue(name: string): unknown {
  return channels.get(name)?.value;
}

/** Alle Kanäle, deren Name mit `prefix` beginnt. */
export function listChannels(prefix: string): [string, unknown][] {
  return [...channels].filter(([name]) => name.startsWith(prefix)).map(([name, c]) => [name, c.value]);
}

/** Hat der Raum schon geantwortet? Vorher wissen wir nicht, was in den Kanälen steht. */
export const channelsLoaded = () => status.state === 'online';

/**
 * Wert in einen Kanal schreiben. Lokal sofort sichtbar, der Upload wird bei Fehlern wiederholt,
 * solange kein neuerer Wert nachkommt. `false`, wenn kein Live-Raum aktiv ist.
 */
export function sendChannel(name: string, value: unknown): boolean {
  const s = session;
  if (!s || s.closed || !isChannel(name)) return false;
  const at = Math.max(Date.now(), (channels.get(name)?.at ?? 0) + 1);
  setChannel(name, value, at);
  window.clearTimeout(channelRetry.get(name));
  channelRetry.delete(name);
  void uploadChannel(s, name, value, at, 0);
  return true;
}

/** Eigenen Kanal aus dem Raum entfernen (z. B. wenn Mitteilungen ausgeschaltet werden). */
export function deleteChannel(name: string) {
  const s = session;
  if (!s || s.closed || !isChannel(name)) return;
  window.clearTimeout(channelRetry.get(name));
  channelRetry.delete(name);
  if (channels.has(name)) setChannel(name, undefined, 0);
  void s.keysReady
    .then((keys) => fetch(nodeUrl(keys.id, name), { method: 'DELETE' }))
    .catch(() => {
      // offline – der alte Eintrag bleibt liegen und wird beim nächsten Mal überschrieben
    });
}

async function uploadChannel(s: Session, name: string, value: unknown, at: number, tries: number) {
  const current = () => !s.closed && channels.get(name)?.at === at;
  sending.add(name);
  try {
    const keys = await s.keysReady;
    if (!current()) return;
    const body = JSON.stringify(await sealJson(value, at, keys.key));
    const res = await fetch(`${nodeUrl(keys.id, name)}?print=silent`, { method: 'PUT', body });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
  } catch {
    if (!current()) return;
    const delay = Math.min(20_000, 800 * 2 ** tries);
    channelRetry.set(
      name,
      window.setTimeout(() => {
        channelRetry.delete(name);
        if (current()) void uploadChannel(s, name, value, at, tries + 1);
      }, delay),
    );
  } finally {
    sending.delete(name);
  }
}

// ───── Hochladen ─────

function schedulePush(delay = PUSH_DELAY) {
  const s = session;
  if (!s || s.closed) return;
  setStatus({ pending: true });
  window.clearTimeout(s.pushTimer);
  s.pushTimer = window.setTimeout(() => void push(s), delay);
}

/** `urgent`: Die App geht gerade in den Hintergrund – Upload soll das überleben. */
async function push(s: Session, urgent = false) {
  if (s.closed || !s.keys) return;
  window.clearTimeout(s.pushTimer);
  s.pushTimer = undefined;
  if (s.pushing) {
    s.pushAgain = true;
    return;
  }
  s.pushing = true;
  try {
    const device = getDevice();
    const payload = buildPayload(getData(), device.me, device.deviceId, todayKey());
    const fingerprint = JSON.stringify([device.me, payload.data]);
    if (s.greeted && fingerprint === s.lastPushed) {
      setStatus({ pending: false });
      return;
    }
    const body = JSON.stringify(await seal(payload, s.keys.key));
    // keepalive: Upload läuft weiter, auch wenn die App gerade geschlossen wird (max. 64 KB).
    // Nur dann, weil nicht jeder Browser keepalive mit CORS-Preflight kann – ein Fehlschlag wird normal wiederholt.
    const keepalive = urgent && body.length < 60_000;
    const res = await fetch(`${nodeUrl(s.keys.id, device.deviceId)}?print=silent`, { method: 'PUT', body, keepalive });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    s.lastPushed = fingerprint;
    s.greeted = true;
    s.pushRetries = 0;
    if (!s.closed) setStatus({ pending: false, lastPushAt: Date.now() });
  } catch {
    if (s.closed) return;
    const delay = Math.min(60_000, 2000 * 2 ** s.pushRetries);
    s.pushRetries++;
    setStatus({ pending: true });
    s.pushTimer = window.setTimeout(() => void push(s), delay);
  } finally {
    s.pushing = false;
    if (s.pushAgain && !s.closed) {
      s.pushAgain = false;
      void push(s);
    }
  }
}

// ───── Start & Lebenszyklus ─────

function stopSession() {
  const s = session;
  if (!s) return;
  s.closed = true;
  dropStream(s);
  window.clearTimeout(s.pushTimer);
  window.clearTimeout(s.retryTimer);
  session = null;
  clearChannels();
  clearHealth();
  clearCal();
  setStatus({ state: 'off', message: undefined, partnerAt: undefined, pending: false, lastPushAt: undefined });
}

function startSession(room: LiveRoom) {
  const keysReady = deriveRoom(room.secret);
  const s: Session = {
    room,
    keysReady,
    mirror: {},
    merged: new Map(),
    queue: Promise.resolve(),
    pushRetries: 0,
    pushing: false,
    pushAgain: false,
    greeted: false,
    streamRetries: 0,
    closed: false,
  };
  session = s;
  setStatus({ state: 'connecting', message: undefined, pending: true });
  keysReady
    .then((keys) => {
      if (s.closed) return;
      s.keys = keys;
      connect(s);
      // Auch ohne Antwort vom Server (offline) den eigenen Stand bereithalten.
      schedulePush(3000);
    })
    .catch(() => streamError('Der Live-Sync konnte nicht gestartet werden.'));
}

function onStoreChange() {
  const device = getDevice();
  const wanted = device.onboarded && device.live && liveAvailable() ? device.live : undefined;
  if (session && session.room.secret !== wanted?.secret) stopSession();
  if (wanted && !session) startSession(wanted);
  const data = getData();
  if (data !== lastData) {
    lastData = data;
    // Zusammengeführte Partnerdaten nicht gleich zurückschicken – das nächste eigene Update enthält sie.
    if (!applyingRemote) schedulePush();
  }
}

let started = false;
let keepAliveHidden: () => boolean = () => false;

/**
 * Soll die Verbindung offen bleiben, wenn die App in den Hintergrund geht? So kommen Botschaften
 * als Mitteilung an, solange das Handy die App noch nicht schlafen gelegt hat.
 */
export function setKeepAliveHidden(fn: () => boolean) {
  keepAliveHidden = fn;
}

/** Nach so langer Zeit im Hintergrund trauen wir einer offen gebliebenen Verbindung nicht mehr. */
const STALE_AFTER = 20_000;

/** Einmal beim App-Start aufrufen. */
export function startLive() {
  if (started || !liveAvailable()) return;
  started = true;
  subscribe(onStoreChange);
  onStoreChange();
  document.addEventListener('visibilitychange', () => {
    const s = session;
    if (!s) return;
    if (document.visibilityState === 'hidden') {
      // Im Hintergrund schläft die Verbindung bald – offene Änderungen sofort losschicken.
      if (s.pushTimer !== undefined) void push(s, true);
      if (keepAliveHidden()) s.hiddenAt = Date.now();
      else dropStream(s);
    } else {
      // Hat das Handy die App zwischendurch eingefroren, ist die alte Verbindung oft stumm tot.
      if (s.hiddenAt !== undefined && Date.now() - s.hiddenAt > STALE_AFTER) dropStream(s);
      s.hiddenAt = undefined;
      s.streamRetries = 0;
      connect(s);
    }
  });
  window.addEventListener('online', () => {
    const s = session;
    if (!s) return;
    // Neu verbinden, auch wenn die alte Verbindung das Funkloch scheinbar überstanden hat: Sie kann stumm
    // tot sein, und ohne frische Antwort vom Raum bliebe die Anzeige auf „offline“ stehen.
    dropStream(s);
    s.streamRetries = 0;
    connect(s);
    if (status.pending) void push(s);
  });
  window.addEventListener('offline', () => {
    if (session) setStatus({ state: 'offline', message: undefined });
  });
  window.addEventListener('pagehide', () => {
    if (session?.pushTimer !== undefined) void push(session, true);
  });
}
