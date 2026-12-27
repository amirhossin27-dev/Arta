import type { MouseEvent } from 'react';
import { formatLong, greeting, todayKey } from '../lib/date';
import { guessMeal } from '../lib/foodScan';
import { sendHeartWithLove } from '../lib/heart';
import { cls, usePeople, useToday } from '../lib/hooks';
import { nav, type LoveView, type Tab } from '../lib/ui';
import { Icon, type IconName } from './icons';
import { Sheet } from './ui';

export const TABS: { id: Tab; label: string; icon: IconName }[] = [
  { id: 'heute', label: 'Heute', icon: 'heute' },
  { id: 'sport', label: 'Sport', icon: 'sport' },
  { id: 'essen', label: 'Essen', icon: 'essen' },
  { id: 'liebe', label: 'Wir', icon: 'herz' },
  { id: 'spiele', label: 'Spiele', icon: 'spiele' },
];

/** Kopf jeder Seite: worum es geht und ihr beide – Antippen öffnet den Tag dieser Person. */
export function PageHead({ tab, loveView }: { tab: Tab; loveView: LoveView }) {
  const { me, partner } = usePeople();
  const today = useToday();
  const sub = tab === 'liebe' && loveView !== 'wir' ? (loveView === 'tagebuch' ? 'Tagebuch' : 'Zyklus') : undefined;
  return (
    <header className={cls('page-head', tab)}>
      {sub && (
        <button className="back-btn" onClick={() => nav.setLoveView('wir')} aria-label="Zurück zu „Wir“">
          <Icon name="zurueck" />
        </button>
      )}
      <div className="grow">
        <h1>{tab === 'heute' ? `${greeting().text}, ${me.name}` : (sub ?? TABS.find((t) => t.id === tab)?.label)}</h1>
        {tab === 'heute' && <p>{formatLong(today)}</p>}
      </div>
      <div className="page-people">
        <button className="avatar ich" onClick={() => nav.open({ type: 'person', who: 'ich' })} aria-label="Dein Tag, Paar-Sync und Einstellungen">
          {me.emoji}
        </button>
        <button className="avatar du" onClick={() => nav.open({ type: 'person', who: 'schatz' })} aria-label={`${partner.name} heute`}>
          {partner.emoji}
        </button>
      </div>
    </header>
  );
}

/** Leiste unten: fünf Bereiche und der Plus-Knopf zum Eintragen. */
export function TabBar({ tab, news }: { tab: Tab; news: Partial<Record<Tab, string>> }) {
  return (
    <div className="tabbar">
      <nav className="tabs" aria-label="Bereiche">
        {TABS.map((t) => (
          <button key={t.id} className={cls('tab', tab === t.id && 'active')} data-tab={t.id} onClick={() => nav.goTab(t.id)} aria-current={tab === t.id ? 'page' : undefined}>
            <Icon name={t.icon} />
            {t.label}
            {news[t.id] && <span className="tab-dot" role="img" aria-label={news[t.id]} />}
          </button>
        ))}
      </nav>
      <button className="plus-btn" onClick={() => nav.open({ type: 'plus' })} aria-label="Etwas eintragen">
        <Icon name="plus" size={28} />
      </button>
    </div>
  );
}

/** Alles, was man eintragen kann, an einer Stelle. */
export function PlusSheet({ onClose }: { onClose: () => void }) {
  const { partner } = usePeople();
  const today = todayKey();
  const go = (fn: () => void) => () => {
    onClose();
    fn();
  };
  const entries: { icon: IconName; label: string; open: () => void }[] = [
    { icon: 'essen', label: 'Essen', open: () => nav.open({ type: 'addMeal', date: today, meal: guessMeal() }) },
    { icon: 'kamera', label: 'Essensfoto', open: () => nav.open({ type: 'foodScan', date: today, meal: guessMeal() }) },
    {
      icon: 'sport',
      label: 'Sport',
      open: () => {
        nav.setSportDate(today);
        nav.setTab('sport');
      },
    },
    { icon: 'wagen', label: 'Einkauf', open: () => nav.openFood('einkauf') },
    { icon: 'kalender', label: 'Termin', open: () => nav.open({ type: 'event' }) },
    { icon: 'zettel', label: 'Notiz', open: () => nav.open({ type: 'memo' }) },
    { icon: 'buch', label: 'Tagebuch', open: () => nav.open({ type: 'diaryEdit' }) },
    { icon: 'brief', label: 'Botschaft', open: () => nav.open({ type: 'note' }) },
  ];
  return (
    <Sheet title="Eintragen" onClose={onClose}>
      <div className="plus-grid">
        {entries.map((e) => (
          <button key={e.label} className="plus-entry" onClick={go(e.open)}>
            <Icon name={e.icon} />
            {e.label}
          </button>
        ))}
      </div>
      <button
        className="btn primary big block"
        onClick={(e: MouseEvent) => {
          sendHeartWithLove(e, partner.name);
          onClose();
        }}
      >
        <Icon name="herz" size={22} filled />
        Herz an {partner.name}
      </button>
    </Sheet>
  );
}
