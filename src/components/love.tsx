import { useEffect, useState } from 'react';
import { COUPON_TEMPLATES, DATE_IDEAS, type DateCategory } from '../data/messages';
import { dailyDateIdea } from '../lib/daily';
import { formatDateTime } from '../lib/date';
import { cls, usePeople, useToday } from '../lib/hooks';
import { heartBurst, showLove } from '../lib/love';
import { pickRandom } from '../lib/random';
import { alive, heartsOn, notesFor, pendingSurprises, unreadNotes } from '../lib/stats';
import { actions, useData, useDevice } from '../lib/store';
import { NoteComposer } from './notes';
import { Chips, Empty, Segmented, Sheet } from './ui';

/** Alle Botschaften: oben schreiben, darunter lesen. */
export function NotesSheet({ onClose }: { onClose: () => void }) {
  const data = useData();
  const device = useDevice();
  const { me, partner } = usePeople();
  const [box, setBox] = useState<'inbox' | 'sent'>('inbox');
  const { inbox, sent } = notesFor(data, device.me);
  const surprises = pendingSurprises(data, device.me).length;

  // Kamen sehr viele auf einmal, war nicht jede als Einblendung zu sehen – gelesen sind sie spätestens hier.
  useEffect(() => {
    if (box === 'inbox') actions.markNotesSeen(unreadNotes(data, device.me).map((n) => n.id));
  }, [box, data.notes, device.me]);

  const list = box === 'inbox' ? inbox : sent;
  const today = useToday();
  const sentToday = heartsOn(data, today, me.id);
  const receivedToday = heartsOn(data, today, partner.id);

  return (
    <Sheet title="Botschaften" onClose={onClose}>
      <NoteComposer onSent={() => setBox('sent')} />
      <Segmented
        value={box}
        onChange={setBox}
        options={[
          ['inbox', `Von ${partner.name} (${inbox.length})`],
          ['sent', `Gesendet (${sent.length})`],
        ]}
      />
      {box === 'inbox' && surprises > 0 && (
        <p className="surprise-hint">
          {surprises === 1 ? 'Eine Überraschung wartet' : `${surprises} Überraschungen warten`} auf dich … lass dich überraschen!
        </p>
      )}
      {list.length === 0 ? (
        <Empty emoji={box === 'inbox' ? '📭' : '✉️'} title={box === 'inbox' ? 'Noch keine Post' : 'Noch nichts gesendet'}>
          {box === 'inbox' ? `Sobald ${partner.name} dir etwas schickt und ihr synchronisiert, landet es hier.` : 'Schreib oben deine erste Liebesbotschaft!'}
        </Empty>
      ) : (
        <div className="notes">
          {list.map((n) => {
            const from = data.persons[n.from];
            const mine = n.from === me.id;
            return (
              <div key={n.id} className={cls('note', mine && 'mine', n.kind === 'cheer' && 'cheer')}>
                <span className="avatar">{from.emoji}</span>
                <div className="note-bubble">
                  <p>
                    {n.kind === 'cheer' && '📣 '}
                    {n.text}
                  </p>
                  <span className="note-meta">
                    {formatDateTime(n.createdAt)}
                    {n.surprise && ' · 🎁 Überraschung'}
                    {mine && (n.seen ? ' · gelesen ✓✓' : ' · noch nicht gelesen')}
                  </span>
                </div>
                {mine && (
                  <button className="icon-btn small ghost" onClick={() => actions.deleteNote(n.id)} aria-label="Botschaft löschen">
                    ✕
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
      <p className="hint center">
        Herzen heute: {sentToday} von dir, {receivedToday} von {partner.name}
      </p>
    </Sheet>
  );
}

export function CouponsSheet({ onClose }: { onClose: () => void }) {
  const data = useData();
  const device = useDevice();
  const { partner } = usePeople();
  const [box, setBox] = useState<'mine' | 'given'>('mine');
  const [creating, setCreating] = useState(false);
  const [custom, setCustom] = useState('');
  const all = alive(data.coupons).sort((a, b) => b.createdAt - a.createdAt);
  const mine = all.filter((c) => c.to === device.me);
  const given = all.filter((c) => c.from === device.me);
  const list = box === 'mine' ? mine : given;

  const give = (title: string, emoji: string) => {
    actions.addCoupon(title, emoji);
    setCreating(false);
    setCustom('');
    setBox('given');
    showLove({ emoji: '🎟️', title: 'Gutschein verschenkt!', text: `„${title}“ – ${partner.name} wird sich freuen. 💝`, tone: 'love' });
  };

  return (
    <Sheet title="Gutscheine" onClose={onClose}>
      <button className={cls('btn block', creating ? 'soft' : 'primary')} onClick={() => setCreating((c) => !c)}>
        {creating ? 'Abbrechen' : 'Gutschein verschenken'}
      </button>
      {creating && (
        <div className="inset">
          <p className="muted">Wähle einen Gutschein für {partner.name}:</p>
          <div className="coupon-templates">
            {COUPON_TEMPLATES.map((t) => (
              <button key={t.title} className="chip" onClick={() => give(t.title, t.emoji)}>
                {t.emoji} {t.title}
              </button>
            ))}
          </div>
          <div className="add-form">
            <input value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="Oder eigener Gutschein …" maxLength={80} />
            <button className="btn primary" onClick={() => custom.trim() && give(custom.trim(), '💝')} disabled={!custom.trim()}>
              Schenken
            </button>
          </div>
        </div>
      )}
      <Segmented
        value={box}
        onChange={setBox}
        small
        options={[
          ['mine', `Für mich (${mine.filter((c) => !c.redeemedAt).length})`],
          ['given', `Verschenkt (${given.length})`],
        ]}
      />
      {list.length === 0 ? (
        <p className="muted center">{box === 'mine' ? `Noch keine Gutscheine von ${partner.name}. Vielleicht mal einen Wink geben? 😉` : 'Verschenke deinen ersten Gutschein!'}</p>
      ) : (
        <div className="coupons">
          {list.map((c) => (
            <div key={c.id} className={cls('coupon', !!c.redeemedAt && 'redeemed')}>
              <span className="coupon-emoji">{c.emoji}</span>
              <div className="coupon-body">
                <b>{c.title}</b>
                <span className="muted small">
                  {c.redeemedAt ? `eingelöst ${formatDateTime(c.redeemedAt)}` : box === 'mine' ? `von ${data.persons[c.from].name}` : `für ${data.persons[c.to].name}`}
                </span>
              </div>
              {box === 'mine' && !c.redeemedAt && (
                <button
                  className="btn primary small"
                  onClick={(e) => {
                    actions.redeemCoupon(c.id);
                    heartBurst(e, c.emoji, 8);
                    showLove({ emoji: c.emoji, title: 'Gutschein eingelöst!', text: `„${c.title}“ – sag ${partner.name} Bescheid und genießt es! 💕`, big: true, tone: 'party' });
                  }}
                >
                  Einlösen
                </button>
              )}
              {box === 'given' && !c.redeemedAt && (
                <button className="icon-btn small ghost" onClick={() => actions.deleteCoupon(c.id)} aria-label="Gutschein zurückziehen">
                  ✕
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </Sheet>
  );
}

/** Eine Date-Idee – sie startet mit der von heute, die auch unter „Wir“ steht. */
export function DateIdeaSheet({ onClose }: { onClose: () => void }) {
  const today = useToday();
  const [cat, setCat] = useState<'alle' | DateCategory>('alle');
  const [idea, setIdea] = useState(() => dailyDateIdea(today));
  const roll = (c = cat) => {
    const pool = DATE_IDEAS.filter((d) => c === 'alle' || d.category === c);
    const options = pool.filter((d) => d !== idea);
    setIdea(pickRandom(options.length ? options : pool));
  };
  return (
    <Sheet title="Date-Idee" onClose={onClose}>
      <Chips
        value={cat}
        onChange={(c) => {
          setCat(c);
          roll(c);
        }}
        options={[
          ['alle', 'Alle'],
          ['Aktiv', 'Aktiv'],
          ['Kulinarisch', 'Kulinarisch'],
          ['Gemütlich', 'Gemütlich'],
          ['Abenteuer', 'Abenteuer'],
        ]}
      />
      <div className="date-idea" key={idea.text}>
        <span className="date-emoji">{idea.emoji}</span>
        <p>{idea.text}</p>
      </div>
      <button className="btn primary block" onClick={() => roll()}>
        Andere Idee
      </button>
    </Sheet>
  );
}
