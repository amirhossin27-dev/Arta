import { useState } from 'react';
import { COMPLIMENTS } from '../data/messages';
import { usePeople } from '../lib/hooks';
import { isLive, useLive } from '../lib/live';
import { showLove } from '../lib/love';
import { pickRandom } from '../lib/random';
import { actions } from '../lib/store';
import { nav } from '../lib/ui';
import { Sheet } from './ui';

/** Botschaft senden und sagen, wann sie ankommt. */
export function sendNoteWithLove(text: string, partnerName: string, surprise = false) {
  const live = isLive();
  actions.sendNote(text, { surprise });
  showLove({
    emoji: surprise ? '🎁' : '💌',
    title: surprise ? 'Überraschung versteckt!' : 'Botschaft gespeichert!',
    text: live
      ? surprise
        ? `Sie taucht bei ${partnerName} zu einem zufälligen Zeitpunkt auf. 🤫`
        : `${partnerName} bekommt sie sofort.`
      : `${partnerName} bekommt sie beim nächsten Sync${surprise ? ' – zu einem zufälligen Zeitpunkt. 🤫' : '.'}`,
    tone: 'love',
  });
}

/** Botschaft schreiben – auch als Überraschung oder per WhatsApp. */
export function NoteComposer({ onSent }: { onSent?: () => void }) {
  const { partner } = usePeople();
  const live = useLive();
  const [text, setText] = useState('');
  const [surprise, setSurprise] = useState(false);

  const send = () => {
    if (!text.trim()) return;
    sendNoteWithLove(text, partner.name, surprise);
    setText('');
    setSurprise(false);
    onSent?.();
  };

  const whatsapp = () => {
    if (!text.trim()) return;
    window.open(`https://wa.me/?text=${encodeURIComponent(`💌 ${text.trim()}`)}`, '_blank', 'noopener');
  };

  return (
    <div className="note-composer">
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} maxLength={500} placeholder={`Was möchtest du ${partner.name} sagen?`} />
      <div className="chips">
        <button className="chip" onClick={() => setText(pickRandom(COMPLIMENTS))}>
          Inspiration
        </button>
        <button className="chip" onClick={() => setText((t) => `${t}${t && !t.endsWith(' ') ? ' ' : ''}❤️`)}>
          + ❤️
        </button>
        <button className="chip" onClick={() => setText((t) => `${t}${t && !t.endsWith(' ') ? ' ' : ''}😘`)}>
          + 😘
        </button>
      </div>
      <label className="toggle-line">
        <input type="checkbox" checked={surprise} onChange={(e) => setSurprise(e.target.checked)} />
        Als Überraschung – taucht bei {partner.name} irgendwann zufällig auf
      </label>
      <div className="btn-row">
        <button className="btn primary" onClick={send} disabled={!text.trim()}>
          In Arta senden
        </button>
        <button className="btn soft" onClick={whatsapp} disabled={!text.trim()}>
          Per WhatsApp
        </button>
      </div>
      {live ? (
        <p className="hint">Ihr seid live verbunden – Botschaften kommen bei {partner.name} sofort an.</p>
      ) : (
        <p className="hint">
          Botschaften erreichen {partner.name} über den Paar-Sync.{' '}
          <button className="link inline" onClick={() => nav.open({ type: 'sync' })}>
            Jetzt synchronisieren
          </button>
        </p>
      )}
    </div>
  );
}

export function NoteSheet({ onClose }: { onClose: () => void }) {
  const { partner } = usePeople();
  return (
    <Sheet title={`Botschaft an ${partner.name}`} onClose={onClose}>
      <NoteComposer onSent={onClose} />
    </Sheet>
  );
}
