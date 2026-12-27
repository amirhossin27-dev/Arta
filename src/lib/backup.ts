import { todayKey } from './date';
import { actions, commitData, emptyData, getData, getDevice, normalizeData } from './store';
import { mergeData } from './sync';
import type { AppData, PersonId } from './types';

/** Backup als Datei: der komplette Stand dieses Handys, nur ohne die Bilder der Fotos. */

export interface Backup {
  data: AppData;
}

export function downloadBackup() {
  const blob = new Blob([JSON.stringify({ app: 'arta-backup', v: 1, at: Date.now(), data: getData() }, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `arta-backup-${todayKey()}.json`;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Wirft einen Fehler, wenn die Datei kein Arta-Backup ist. */
export function readBackup(text: string): Backup {
  const json = JSON.parse(text);
  if (json?.app !== 'arta-backup') throw new Error('kein Backup');
  return { data: normalizeData(json.data) };
}

/**
 * Muss man erst sagen, wer man ist? Die Einrichtung macht jedes Handy zur ersten Person im Paar. War
 * man im Backup die zweite, stehen die Namen hier vertauscht. Ein verbundenes Handy ist schon richtig.
 */
export function asksWho({ data }: Backup): boolean {
  const { me, live, lastSyncAt } = getDevice();
  if (live?.linkedAt || lastSyncAt) return false;
  const name = (d: AppData) => d.persons[me].name.trim().toLowerCase();
  return name(data) !== name(getData());
}

/**
 * Backup einspielen. Gehört das Handy schon dieser Person, wird zusammengeführt und Neueres bleibt.
 * Sonst (neues oder als die falsche Person eingerichtetes Handy) ersetzt das Backup, was hier steht.
 */
export function restoreBackup({ data }: Backup, me: PersonId) {
  const device = getDevice();
  if (device.onboarded && device.me === me) commitData(mergeData(getData(), data, me).data);
  else actions.restoreAs(me, mergeData(emptyData(), data, me).data);
}
