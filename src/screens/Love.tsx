import { useState, type FormEvent, type ReactNode } from 'react';
import { Icon, type IconName } from '../components/icons';
import { sendNoteWithLove } from '../components/notes';
import { NotifyPrompt } from '../components/notify';
import { PhotoCollage, useCover } from '../components/photos';
import { dailyDateIdea, dailyQuestion } from '../lib/daily';
import { formatDate } from '../lib/date';
import { DIARY_KINDS, entryText, sortedEntries, unseenEntries } from '../lib/diary';
import { occurrenceTitle, upcoming, whenText } from '../lib/events';
import { sendHeartWithLove } from '../lib/heart';
import { usePeople, useToday } from '../lib/hooks';
import { isUnseen, itemsOf, memoLabel, sortedMemos } from '../lib/memos';
import { livePhotos } from '../lib/photos';
import { alive, notesFor, pendingSurprises } from '../lib/stats';
import { useData, useDevice } from '../lib/store';
import { together } from '../lib/together';
import { nav, useUI } from '../lib/ui';
import { Cycle, useCycleToday } from './Cycle';
import { Diary } from './Diary';

/** Die eine Zahl unter „Wir“. Antippen zeigt, seit wann und was danach kommt. */
function DaysTogether() {
  const data = useData();
  const today = useToday();
  const [open, setOpen] = useState(false);
  const { anniversary } = data.couple;
  const t = together(anniversary, today);
  if (!t) {
    return (
      <button className="btn soft block" onClick={() => nav.open({ type: 'settings' })}>
        Kennenlerndatum eintragen
      </button>
    );
  }
  return (
    <div>
      <button className="days-together" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <b>{t.days.toLocaleString('de-DE')}</b>
        <span>
          {t.days === 1 ? 'Tag' : 'Tage'} zusammen
          <small>{t.next}</small>
        </span>
      </button>
      {open && (
        <p className="list-info">
          Seit dem {formatDate(anniversary!)}
          {t.later && ` · ${t.later}`}
        </p>
      )}
    </div>
  );
}

/** Schnell etwas Liebes schreiben oder ein Herz schicken. Überraschungen und WhatsApp gibt es unter „Botschaften“. */
function QuickNote() {
  const { partner } = usePeople();
  const [text, setText] = useState('');
  const send = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    sendNoteWithLove(text, partner.name);
    setText('');
  };
  return (
    <div className="quick-note">
      <form className="pill-form" onSubmit={send}>
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={500} placeholder="Schreib etwas Liebes" aria-label={`Botschaft an ${partner.name}`} enterKeyHint="send" />
        <button type="submit" disabled={!text.trim()} aria-label="Botschaft senden">
          <Icon name="senden" size={22} />
        </button>
      </form>
      <button className="heart-btn" onClick={(e) => sendHeartWithLove(e, partner.name)} aria-label={`Herz an ${partner.name} senden`}>
        <Icon name="herz" filled />
      </button>
    </div>
  );
}

function Row({ icon, name, info, fresh, onClick }: { icon: IconName; name: string; info: ReactNode; fresh?: boolean; onClick: () => void }) {
  return (
    <li>
      <button className="line hub-row" onClick={onClick}>
        <Icon name={icon} />
        <span className="line-main">
          <b>{name}</b>
          <span>{info}</span>
        </span>
        {fresh && <span className="person-dot du" role="img" aria-label="Neu" />}
      </button>
    </li>
  );
}

/** Was es unter „Wir“ gibt, jeweils mit dem Neuesten darunter. */
function Rows({ album }: { album: boolean }) {
  const data = useData();
  const device = useDevice();
  const { me, partner } = usePeople();
  const today = useToday();
  const cycle = useCycleToday();

  const entry = sortedEntries(data)[0];
  const entryHead = entry && (entryText(entry).head || DIARY_KINDS[entry.kind].label);
  const [event] = upcoming(data, today);
  const memos = sortedMemos(data);
  const items = memos[0] ? itemsOf(data, memos[0].id) : [];
  const memoInfo = memos[0] && `${memoLabel(data, memos[0])}${items.length ? `, ${items.filter((i) => i.done).length} von ${items.length}` : ''}`;
  const surprises = pendingSurprises(data, me.id).length;
  const [note] = notesFor(data, me.id).inbox;
  const coupons = alive(data.coupons)
    .filter((c) => c.to === me.id && !c.redeemedAt)
    .sort((a, b) => b.createdAt - a.createdAt);

  return (
    <ul className="lines">
      <Row
        icon="buch"
        name="Tagebuch"
        info={entry ? `${entry.by === me.id ? 'Du' : partner.name}: ${entryHead}` : 'Haltet fest, was ihr erlebt'}
        fresh={unseenEntries(data, partner.id, device.diarySeen).size > 0}
        onClick={() => nav.setLoveView('tagebuch')}
      />
      <Row icon="kalender" name="Termine" info={event ? `${occurrenceTitle(event)}: ${whenText(event, today)}` : 'Noch nichts geplant'} onClick={() => nav.open({ type: 'events' })} />
      <Row icon="zettel" name="Notizen" info={memoInfo ?? 'Packliste, Geschenkideen, Filme'} fresh={memos.some((m) => isUnseen(data, m, me.id, device.memosSeen))} onClick={() => nav.open({ type: 'memos' })} />
      <Row
        icon="brief"
        name="Botschaften"
        info={surprises ? (surprises === 1 ? 'Eine Überraschung wartet auf dich' : `${surprises} Überraschungen warten auf dich`) : note ? note.text : 'Noch keine Post'}
        onClick={() => nav.open({ type: 'notes' })}
      />
      <Row
        icon="ticket"
        name="Gutscheine"
        info={coupons.length ? `${coupons[0].title}${coupons.length > 1 ? ` und ${coupons.length - 1} mehr` : ''}` : `${partner.name} eine Freude machen`}
        onClick={() => nav.open({ type: 'coupons' })}
      />
      <Row icon="spiele" name="Date-Idee" info={dailyDateIdea(today).text} onClick={() => nav.open({ type: 'dateIdea' })} />
      <Row icon="blume" name="Zyklus" info={cycle?.status ?? 'Kalender, Tipps und Kinderwunsch'} onClick={() => nav.setLoveView('zyklus')} />
      {album && <Row icon="bild" name="Fotos" info={livePhotos(data).length ? `${livePhotos(data).length} in eurem Album` : 'Legt euer Album an'} onClick={() => nav.open({ type: 'album' })} />}
    </ul>
  );
}

function Us() {
  const today = useToday();
  const cover = useCover();
  return (
    <>
      <DaysTogether />
      <QuickNote />
      <NotifyPrompt />
      {cover.length > 0 && <PhotoCollage photos={cover} />}
      <Rows album={!cover.length} />
      <p className="day-question">
        <small>Frage des Tages</small>
        {dailyQuestion(today)}
      </p>
    </>
  );
}

export function Love() {
  const { loveView } = useUI();
  return (
    <section className="screen">
      {loveView === 'wir' && <Us />}
      {loveView === 'tagebuch' && <Diary />}
      {loveView === 'zyklus' && <Cycle />}
    </section>
  );
}
