import { useState, type MouseEvent, type ReactNode } from 'react';
import { openOccurrence } from '../components/events';
import { togglePlan } from '../components/exercise';
import { Icon } from '../components/icons';
import { toggleRoutine } from '../components/routines';
import { useSteps } from '../components/steps';
import { Bar } from '../components/ui';
import { fromKey, weekdayShort } from '../lib/date';
import { occurrenceTitle, timeText } from '../lib/events';
import { sendHeartWithLove } from '../lib/heart';
import { cls, useClock, usePeople, useToday } from '../lib/hooks';
import { alive, heartsOn } from '../lib/stats';
import { formatSteps } from '../lib/steps';
import { useData } from '../lib/store';
import { kcalLeft, loveLine, soon, todayItems, type TodayItem } from '../lib/today';
import { nav } from '../lib/ui';

/** So viele offene Artikel zeigt die Kachel als Punkte, darüber als Balken. */
const MAX_DOTS = 6;

function Tile({ value, label, aria, onClick, children }: { value: string; label: string; aria: string; onClick: () => void; children: ReactNode }) {
  return (
    <button className="tile" onClick={onClick} aria-label={aria}>
      <b className={cls(value.length > 5 && 'long')}>{value}</b>
      <span>{label}</span>
      <span className="tile-bars" aria-hidden="true">
        {children}
      </span>
    </button>
  );
}

/** Die drei Zahlen oben: Kalorien, Schritte, Einkauf. Antippen öffnet den passenden Bereich. */
function Tiles({ today }: { today: string }) {
  const data = useData();
  const { me, partner } = usePeople();
  const { eaten, budget, left } = kcalLeft(data, today, me.id);
  const mine = useSteps(today, me);
  const theirs = useSteps(today, partner);
  const shopping = alive(data.shopping).filter((s) => !s.done);
  const byMe = shopping.filter((s) => s.addedBy === me.id).length;
  const kcalLabel = left >= 0 ? 'kcal übrig' : 'kcal drüber';
  return (
    <div className="tiles">
      <Tile
        value={formatSteps(Math.abs(left))}
        label={kcalLabel}
        aria={`${formatSteps(Math.abs(left))} ${kcalLabel}, zum Essen`}
        onClick={() => {
          nav.setFoodDate(today);
          nav.openFood('heute');
        }}
      >
        <Bar value={eaten} max={budget} />
      </Tile>
      <Tile
        value={formatSteps(mine.count)}
        label="Schritte"
        aria={`Schritte: du ${formatSteps(mine.count)}, ${partner.name} ${formatSteps(theirs.count)}, zum Sport`}
        onClick={() => {
          nav.setSportDate(today);
          nav.setTab('sport');
        }}
      >
        <Bar value={mine.count} max={mine.goal} />
        <Bar value={theirs.count} max={theirs.goal} className="du" />
      </Tile>
      <Tile value={String(shopping.length)} label="zu kaufen" aria={`${shopping.length} zu kaufen, zur Einkaufsliste`} onClick={() => nav.openFood('einkauf')}>
        {shopping.length > MAX_DOTS ? (
          <span className="tile-share">
            <span className="ich" style={{ flex: byMe }} />
            <span className="du" style={{ flex: shopping.length - byMe }} />
          </span>
        ) : (
          <span className="tile-dots">
            {shopping.map((s) => (
              <span key={s.id} className={s.addedBy === me.id ? 'ich' : 'du'} />
            ))}
          </span>
        )}
      </Tile>
    </div>
  );
}

/** Eine Sprechblase: die Botschaft vom Schatz von heute, sonst die Frage des Tages. Das Herz geht zurück. */
function Bubble({ today }: { today: string }) {
  const data = useData();
  const { me, partner } = usePeople();
  const line = loveLine(data, me.id, today);
  const note = line.kind === 'note';
  return (
    <div className={cls('bubble', note ? 'du' : 'question')}>
      <button
        className="bubble-text"
        onClick={() => {
          nav.setLoveView('wir');
          nav.setTab('liebe');
        }}
      >
        {!note && <small>Frage des Tages</small>}
        <span>{line.text}</span>
      </button>
      <button className="bubble-heart" onClick={(e) => sendHeartWithLove(e, partner.name)} aria-label={`Herz an ${partner.name} senden`}>
        <Icon name="herz" filled={heartsOn(data, today, me.id) > 0} />
      </button>
    </div>
  );
}

function openItem(item: TodayItem) {
  if (item.kind === 'sport') nav.open({ type: 'exercise', id: item.plan.exerciseId, date: item.plan.date });
  else if (item.kind === 'routine') nav.open({ type: 'gesund' });
  else openOccurrence(item.occurrence);
}

function TodoRow({ item, onToggle }: { item: TodayItem; onToggle: (e: MouseEvent) => void }) {
  return (
    <li className={cls('todo', item.done && 'done')}>
      <span className="todo-time">{item.time}</span>
      <button className="todo-main" onClick={() => openItem(item)}>
        <b>{item.name}</b>
        <span>{item.info}</span>
      </button>
      {item.kind === 'termin' ? (
        <button className="todo-check" onClick={() => openItem(item)} aria-label={`${item.name} ansehen`}>
          <Icon name="weiter" size={20} />
        </button>
      ) : (
        <button className="todo-check" onClick={onToggle} aria-label={item.done ? `${item.name} wieder öffnen` : `${item.name} abhaken`}>
          <span className="todo-circle">{item.done && <Icon name="haken" size={17} />}</span>
        </button>
      )}
    </li>
  );
}

/** Der Tagesplan. Gerade Abgehaktes bleibt durchgestrichen stehen, Älteres steckt hinter „erledigt“. */
function Todos({ items, today }: { items: TodayItem[]; today: string }) {
  const [all, setAll] = useState(false);
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set());
  const done = items.filter((i) => i.done).length;
  const shown = all ? items : items.filter((i) => !i.done || fresh.has(i.id));
  const open = items.length - done;

  const toggle = (item: TodayItem, e: MouseEvent) => {
    setFresh((f) => new Set(f).add(item.id));
    if (item.kind === 'sport') togglePlan(item.plan, e);
    else if (item.kind === 'routine') toggleRoutine(item.routine, today, !item.done, e);
  };

  return (
    <div className="list-section">
      <div className="list-head">
        <h2>Heute noch</h2>
        {done > 0 && (
          <button className="list-more" onClick={() => setAll((a) => !a)} aria-expanded={all}>
            {all ? 'Erledigtes ausblenden' : `${done} erledigt`}
          </button>
        )}
      </div>
      {shown.length > 0 && (
        <ul className="todos">
          {shown.map((i) => (
            <TodoRow key={i.id} item={i} onToggle={(e) => toggle(i, e)} />
          ))}
        </ul>
      )}
      {!open && done > 0 && <p className="list-note">Alles geschafft für heute. Jetzt habt ihr Zeit für euch.</p>}
      {!items.length && (
        <div className="list-note">
          <p>Für heute ist noch nichts geplant.</p>
          <div className="btn-row">
            <button className="btn primary" onClick={() => nav.setTab('sport')}>
              Einheit aussuchen
            </button>
            <button className="btn soft" onClick={() => nav.open({ type: 'gesund' })}>
              Routine anlegen
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function Upcoming({ today, max }: { today: string; max: number }) {
  const data = useData();
  const { me } = usePeople();
  const list = soon(data, today, max);
  if (!list.length) return null;
  return (
    <div className="list-section">
      <div className="list-head">
        <h2>Demnächst</h2>
        <button className="list-more" onClick={() => nav.open({ type: 'events' })}>
          Alle Termine
        </button>
      </div>
      <ul className="todos">
        {list.map((o) => {
          const { who } = o.event;
          return (
            <li key={o.event.id} className="todo">
              <span className="todo-time">
                {weekdayShort(o.start)} {fromKey(o.start).getDate()}.
              </span>
              <button className="todo-main wide" onClick={() => openOccurrence(o)}>
                <b>{occurrenceTitle(o)}</b>
                <span>
                  {timeText(o, today)}, {who === 'both' ? 'ihr beide' : who === me.id ? 'nur du' : data.persons[who].name}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function Today() {
  const data = useData();
  const { me } = usePeople();
  const today = useToday();
  const now = useClock();
  const items = todayItems(data, today, me.id, now);
  return (
    <section className="screen today">
      <Tiles today={today} />
      <Bubble today={today} />
      <Todos items={items} today={today} />
      <Upcoming today={today} max={items.filter((i) => !i.done).length > 3 ? 1 : 2} />
    </section>
  );
}
