import type { ReactNode } from 'react';
import { MOODS } from '../data/messages';
import { sendHeartWithLove } from '../lib/heart';
import { cls, usePeople, useToday } from '../lib/hooks';
import { useLive, useLiveStatus, type LiveState } from '../lib/live';
import { heartBurst } from '../lib/love';
import { routineStatus } from '../lib/routines';
import { activeMinutes, burnedFor, heartsOn, levelInfo, moodOn, planFor, points } from '../lib/stats';
import { formatSteps } from '../lib/steps';
import { actions, useData, useDevice } from '../lib/store';
import { kcalLeft } from '../lib/today';
import type { Person } from '../lib/types';
import { nav } from '../lib/ui';
import { useCycleToday } from '../screens/Cycle';
import { Icon } from './icons';
import { PartnerRoutines } from './routines';
import { useSteps } from './steps';
import { Bar, Sheet } from './ui';

const SYNC_STATE: Record<LiveState, string> = { off: 'aus', connecting: 'verbindet', online: 'live', offline: 'offline', error: 'gestört' };

function Fact({ label, value, hint, onClick }: { label: string; value: ReactNode; hint?: string; onClick?: () => void }) {
  const body = (
    <>
      <span className="fact-line">
        <span className="fact-label">{label}</span>
        <span className="fact-value">{value}</span>
        {onClick && <Icon name="weiter" size={16} />}
      </span>
      {hint && <span className="fact-hint">{hint}</span>}
    </>
  );
  return onClick ? (
    <button className="day-fact" onClick={onClick}>
      {body}
    </button>
  ) : (
    <div className="day-fact">{body}</div>
  );
}

/** Was bei beiden gleich ist – antippen lassen sich nur die eigenen Werte. */
function DayFacts({ person, today, go }: { person: Person; today: string; go?: (fn: () => void) => () => void }) {
  const data = useData();
  const plan = planFor(data, today, person.id);
  const kcal = kcalLeft(data, today, person.id);
  const steps = useSteps(today, person);
  const minutes = activeMinutes(data, today, person.id);
  const toSport = () => {
    nav.setSportDate(today);
    nav.setTab('sport');
  };
  const toFood = () => {
    nav.setFoodDate(today);
    nav.openFood('heute');
  };
  return (
    <>
      <Fact label="Einheiten" value={plan.length ? `${plan.filter((p) => p.done).length} von ${plan.length}` : 'nichts geplant'} onClick={go?.(toSport)} />
      {minutes > 0 && <Fact label="Aktiv" value={`${minutes} Min, ${burnedFor(data, today, person.id)} kcal`} />}
      <Fact label="Schritte" value={`${formatSteps(steps.count)} von ${formatSteps(steps.goal)}`} onClick={go?.(() => nav.open({ type: 'steps', date: today }))} />
      <Fact label="Gegessen" value={`${formatSteps(kcal.eaten)} von ${formatSteps(kcal.budget)} kcal`} onClick={go?.(toFood)} />
    </>
  );
}

function MyDay({ onClose }: { onClose: () => void }) {
  const data = useData();
  const { me } = usePeople();
  const today = useToday();
  const live = useLive();
  const liveStatus = useLiveStatus();
  const cycle = useCycleToday();
  const mood = moodOn(data, today, me.id);
  const routines = routineStatus(data, today, me.id);
  const pts = points(data);
  const level = levelInfo(pts);
  const go = (fn: () => void) => () => {
    onClose();
    fn();
  };
  return (
    <Sheet title="Dein Tag" onClose={onClose}>
      <p className="mood-ask">{mood ? `Du fühlst dich ${MOODS.find((m) => m.emoji === mood)?.label ?? mood}.` : 'Wie fühlst du dich?'}</p>
      <div className="mood-row">
        {MOODS.map((m) => (
          <button
            key={m.emoji}
            className={cls('mood', mood === m.emoji && 'active')}
            onClick={(e) => {
              actions.setMood(m.emoji);
              heartBurst(e, m.emoji, 5);
            }}
            aria-label={m.label}
            aria-pressed={mood === m.emoji}
          >
            {m.emoji}
          </button>
        ))}
      </div>
      <div className="day-facts">
        <DayFacts person={me} today={today} go={go} />
        <Fact
          label="Routinen und Tipps"
          value={routines.routines.length ? `${routines.done.size} von ${routines.routines.length}` : 'einrichten'}
          onClick={go(() => nav.open({ type: 'gesund' }))}
        />
        {cycle?.owner === me.id && <Fact label="Zyklus" value={cycle.status} hint={cycle.tip} onClick={go(nav.openCycle)} />}
        <div className="day-fact">
          <span className="fact-line">
            <span className="fact-label">Eure Herzpunkte</span>
            <span className="fact-value">
              {formatSteps(pts)}, {level.current.name}
            </span>
          </span>
          <Bar value={level.progress} max={1} className="together" />
          {level.next && (
            <span className="fact-hint">
              Noch {level.next.min - pts} Punkte bis „{level.next.name}“
            </span>
          )}
        </div>
      </div>
      <div className="btn-row">
        <button className="btn soft" onClick={go(() => nav.open({ type: 'sync' }))}>
          Paar-Sync
          {live && (
            <span className="sync-state">
              <span className={cls('live-dot', liveStatus.state)} aria-hidden="true" />
              {SYNC_STATE[liveStatus.state]}
            </span>
          )}
        </button>
        <button className="btn soft" onClick={go(() => nav.open({ type: 'settings' }))}>
          Einstellungen
        </button>
      </div>
    </Sheet>
  );
}

function PartnerDay({ onClose }: { onClose: () => void }) {
  const data = useData();
  const device = useDevice();
  const { partner } = usePeople();
  const today = useToday();
  const cycle = useCycleToday();
  const mood = moodOn(data, today, partner.id);
  const hearts = heartsOn(data, today, partner.id);
  const linked = !!device.live?.linkedAt || !!device.lastSyncAt;
  return (
    <Sheet title={`${partner.name} heute`} onClose={onClose}>
      {!linked && (
        <div className="notice info small">
          <span>
            Hier siehst du, was {partner.name} auf dem eigenen Handy einträgt. Schick dafür einmal den Link vom Paar-Sync.
          </span>
          <button className="btn soft small" onClick={() => nav.open({ type: 'sync' })}>
            Paar-Sync öffnen
          </button>
        </div>
      )}
      <div className="day-facts">
        <Fact label="Stimmung" value={mood ? `${mood} ${MOODS.find((m) => m.emoji === mood)?.label ?? ''}` : 'noch offen'} />
        <DayFacts person={partner} today={today} />
        {hearts > 0 && <Fact label="Herzen für dich" value={`${hearts}`} />}
        {cycle?.owner === partner.id && (
          <Fact
            label="Zyklus"
            value={cycle.status}
            hint={cycle.tip}
            onClick={() => {
              onClose();
              nav.openCycle();
            }}
          />
        )}
      </div>
      <PartnerRoutines partner={partner} date={today} />
      <div className="btn-row">
        <button className="btn dark" onClick={() => nav.open({ type: 'cheer' })}>
          Anfeuern
        </button>
        <button className="btn primary" onClick={(e) => sendHeartWithLove(e, partner.name)}>
          Herz schicken
        </button>
      </div>
    </Sheet>
  );
}

/** Der Tag einer Person: beim eigenen lässt sich alles antippen, beim Schatz nur ansehen. */
export function PersonSheet({ who, onClose }: { who: 'ich' | 'schatz'; onClose: () => void }) {
  return who === 'ich' ? <MyDay onClose={onClose} /> : <PartnerDay onClose={onClose} />;
}
