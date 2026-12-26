import { useEffect, useState } from 'react';
import { DiaryDay, DiaryKindButtons } from '../components/diary';
import { Empty } from '../components/ui';
import { addDays, formatLong, fromKey, startOfWeek, weekdayShort } from '../lib/date';
import { dayMoods, groupByDay, latestFrom, sortedEntries, unseenEntries } from '../lib/diary';
import { cls, usePeople, useToday, useVisible } from '../lib/hooks';
import { useLive } from '../lib/live';
import { actions, useData, useDevice } from '../lib/store';
import { nav } from '../lib/ui';

/** So viele Einträge stehen am Anfang in der Liste, „Ältere anzeigen“ holt jeweils so viele dazu. */
const PAGE = 15;

function WeekCard({ today }: { today: string }) {
  const moods = dayMoods(useData());
  const start = startOfWeek(today);
  return (
    <div className="card diary-week">
      <div className="card-head">
        <h2>Eure Woche</h2>
        <button className="link" onClick={() => nav.open({ type: 'diaryMonth' })}>
          Ganzer Monat ›
        </button>
      </div>
      <div className="diary-week-days">
        {Array.from({ length: 7 }, (_, i) => addDays(start, i)).map((k) => (
          <button key={k} onClick={() => nav.open({ type: 'diaryMonth', date: k })} disabled={k > today} aria-label={formatLong(k)}>
            <span className="cal-wd">{weekdayShort(k)}</span>
            <span className={cls('cal-day', moods.get(k) && `mood-${moods.get(k)}`, k > today && 'future', k === today && 'today')}>{fromKey(k).getDate()}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** Reiter „📖 Tagebuch“ unter Liebe: heute eintragen, die Woche auf einen Blick und alle Einträge. */
export function Diary() {
  const data = useData();
  const device = useDevice();
  const { partner } = usePeople();
  const live = useLive();
  const today = useToday();
  const visible = useVisible();
  const [limit, setLimit] = useState(PAGE);

  // „neu“ bleibt stehen, solange du hier bist – gemerkt wird sofort, dass du es gesehen hast.
  const [seen] = useState(device.diarySeen ?? 0);
  const fresh = unseenEntries(data, partner.id, seen);
  const latest = latestFrom(data, partner.id);
  useEffect(() => {
    if (visible) actions.markDiarySeen(latest);
  }, [latest, visible]);

  const all = sortedEntries(data);
  const days = groupByDay(all.slice(0, limit));

  return (
    <>
      <div className="card">
        <h2>📖 Was habt ihr heute erlebt?</h2>
        <DiaryKindButtons />
      </div>
      <WeekCard today={today} />
      {days.map((d) => (
        <DiaryDay key={d.date} date={d.date} entries={d.entries} today={today} fresh={fresh} />
      ))}
      {all.length > limit && (
        <button className="btn soft block" onClick={() => setLimit((l) => l + PAGE)}>
          Ältere anzeigen
        </button>
      )}
      {all.length === 0 && (
        <div className="card">
          <Empty emoji="💞" title="Euer Tagebuch ist noch leer">
            Haltet das Schöne fest, um euch daran zu erinnern, und das Schwierige, um in Ruhe darüber zu reden. Alle Einträge seht ihr beide.
          </Empty>
        </div>
      )}
      <p className="hint center">
        {live ? `⚡ Ihr seid live verbunden – ${partner.name} sieht jeden Eintrag sofort.` : `Eure Einträge kommen beim nächsten Paar-Sync auch bei ${partner.name} an.`}
      </p>
    </>
  );
}
