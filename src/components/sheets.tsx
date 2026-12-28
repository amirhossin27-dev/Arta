import { useEffect, useRef, useState } from 'react';
import { CHEERS, PERSON_EMOJIS } from '../data/messages';
import { asksWho, downloadBackup, readBackup, restoreBackup, type Backup } from '../lib/backup';
import { formatDateTime, todayKey } from '../lib/date';
import { cls, usePeople } from '../lib/hooks';
import { leaveRoom, liveAvailable, useLive, useLiveStatus, type LiveStatus } from '../lib/live';
import { heartBurst, showLove } from '../lib/love';
import { ACTIVITY_LABEL, suggestKcalGoal, type Activity, type Sex } from '../lib/nutrition';
import { resetPhone } from '../lib/reset';
import { actions, useData, useDevice } from '../lib/store';
import { applySync, createShareText, joinWith, summarize, type ApplyResult } from '../lib/syncFlow';
import { other, type Person, type PersonId, type PopupFreq } from '../lib/types';
import { nav } from '../lib/ui';
import { WhoAreYou } from './backup';
import { WeekGoalPicker } from './goals';
import { NotifySettings } from './notify';
import { CUPID_FREQ_HINT, PhotoFreqPicker } from './photos';
import { Segmented, Sheet } from './ui';

// ───────────────────────── Sync ─────────────────────────

function liveLine(live: LiveStatus, partnerName: string, linked: boolean): { tone: string; text: string } {
  if (live.state === 'error') return { tone: 'error', text: live.message ?? 'Live-Sync gestört.' };
  if (live.state === 'offline') return { tone: 'offline', text: 'Gerade offline – deine Änderungen werden nachgeholt, sobald du wieder Internet hast.' };
  if (live.state !== 'online') return { tone: 'connecting', text: 'Verbinde …' };
  if (live.partnerAt || linked) return { tone: 'online', text: `Live verbunden mit ${partnerName} 💞 Alles kommt sofort auf dem anderen Handy an.` };
  return { tone: 'online', text: `Live-Sync ist an. Sobald ${partnerName} deinen Link geöffnet hat, synchronisiert ihr euch automatisch.` };
}

function LiveCard() {
  const device = useDevice();
  const live = useLiveStatus();
  const { partner } = usePeople();
  const [confirmLeave, setConfirmLeave] = useState(false);
  const room = device.live;
  if (!room) {
    return (
      <div className="inset live-card">
        <h3>Live-Sync</h3>
        <p>
          Einmal verbinden, danach landet alles <b>sofort</b> auf dem anderen Handy – ohne Links hin und her. Schick {partner.name} dafür unten einmal den Link.
        </p>
        <p className="muted small">Ende-zu-Ende-verschlüsselt: Nur eure Handys können die Daten lesen.</p>
      </div>
    );
  }
  const line = liveLine(live, partner.name, !!room.linkedAt);
  return (
    <div className="inset live-card">
      <h3>Live-Sync</h3>
      <p className="live-line">
        <span className={cls('live-dot', line.tone)} aria-hidden="true" />
        <span>{line.text}</span>
      </p>
      {live.partnerAt && (
        <p className="muted small">
          {partner.name} zuletzt aktiv: {formatDateTime(live.partnerAt)}
          {live.pending ? ' · deine Änderungen werden gerade übertragen …' : ''}
        </p>
      )}
      <p className="muted small">Ende-zu-Ende-verschlüsselt: Nur eure Handys können die Daten lesen.</p>
      {confirmLeave ? (
        <div className="notice warn">
          <p>Live-Sync auf diesem Handy beenden? Deine Daten bleiben hier, werden aber nicht mehr automatisch mit {partner.name} abgeglichen.</p>
          <div className="btn-row">
            <button className="btn soft" onClick={() => setConfirmLeave(false)}>
              Abbrechen
            </button>
            <button
              className="btn primary"
              onClick={() => {
                setConfirmLeave(false);
                void leaveRoom();
              }}
            >
              Beenden
            </button>
          </div>
        </div>
      ) : (
        <button className="link small" onClick={() => setConfirmLeave(true)}>
          Live-Sync auf diesem Handy beenden
        </button>
      )}
    </div>
  );
}

export function SyncSheet({ code, onClose }: { code?: string; onClose: () => void }) {
  const device = useDevice();
  const { me, partner } = usePeople();
  const live = useLive();
  const liveStatus = useLiveStatus();
  const liveOffer = liveAvailable();
  const connected = live && (!!liveStatus.partnerAt || !!device.live?.linkedAt);
  const [share, setShare] = useState<{ text: string; link: string } | null>(null);
  const [status, setStatus] = useState('');
  const [input, setInput] = useState(code ?? '');
  const [result, setResult] = useState<ApplyResult | null>(null);
  const [busy, setBusy] = useState(false);
  // Link aus einem anderen Live-Raum: wartet auf dein Ja.
  const [askSwitch, setAskSwitch] = useState<string | null>(null);
  const autoApplied = useRef(false);

  const prepare = async () => {
    const s = await createShareText();
    setShare(s);
    return s;
  };

  const sendShare = async () => {
    const s = share ?? (await prepare());
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Arta-Sync', text: s.text });
        setStatus('Gesendet! 💞');
        return;
      }
    } catch {
      // abgebrochen – zeige Alternativen
    }
    setStatus('Teilen ist hier nicht verfügbar – nutze WhatsApp oder Kopieren.');
  };

  const whatsapp = async () => {
    const s = share ?? (await prepare());
    window.open(`https://wa.me/?text=${encodeURIComponent(s.text)}`, '_blank', 'noopener');
  };

  const copy = async () => {
    const s = share ?? (await prepare());
    try {
      await navigator.clipboard.writeText(s.text);
      setStatus('Kopiert! Jetzt in den Chat mit deinem Schatz einfügen. 📋');
    } catch {
      setStatus('Kopieren nicht möglich – markiere den Text unten und kopiere ihn von Hand.');
    }
  };

  const apply = async (text = input, switchRoom = false) => {
    setBusy(true);
    const r = await applySync(text, { switchRoom });
    setAskSwitch(!r.ok && r.reason === 'other-room' ? text : null);
    setBusy(false);
    setResult(r);
    if (r.ok) {
      setInput('');
      if (r.liveJoined) {
        showLove({ emoji: '⚡', title: `Live verbunden mit ${r.partnerName}!`, text: 'Ab jetzt synchronisiert Arta eure Handys automatisch. 💞', big: true, tone: 'party' });
      } else {
        showLove({ emoji: '🔄', title: `Synchronisiert mit ${r.partnerName}`, text: summarize(r.stats), tone: 'love' });
      }
      if (r.newHearts > 0) {
        heartBurst(undefined, '❤️', Math.min(r.newHearts, 20));
        showLove({ emoji: '❤️', title: `${r.newHearts}× Herz von ${r.partnerName}`, text: 'Da denkt jemand ganz fest an dich!', tone: 'love' });
      }
    }
  };

  useEffect(() => {
    if (code && !autoApplied.current) {
      autoApplied.current = true;
      void apply(code);
    }
  }, [code]);

  const takeOver = () => {
    if (result && !result.ok && result.payload) {
      joinWith(result.payload);
      setResult(null);
      showLove({ emoji: '💞', title: 'Neu verbunden!', text: 'Ihr seid jetzt auf demselben Stand.', tone: 'party', big: true });
      onClose();
    }
  };

  return (
    <Sheet title="Paar-Sync" onClose={onClose}>
      {askSwitch && (
        <div className="notice warn">
          <p>
            <b>Verbindung wechseln?</b> Dieser Link gehört zu einer anderen Live-Verbindung, du bist aber schon mit {partner.name} verbunden. Wechselst du, gehen alle deine Daten an das Handy, das den Link verschickt hat.
          </p>
          <p>Sag nur Ja, wenn {partner.name} dir den Link gerade selbst geschickt hat, zum Beispiel vom neuen Handy.</p>
          <div className="btn-row">
            <button
              className="btn primary"
              onClick={() => {
                setAskSwitch(null);
                setResult(null);
                setInput('');
              }}
            >
              Nicht wechseln
            </button>
            <button className="btn soft" onClick={() => apply(askSwitch, true)} disabled={busy}>
              Wechseln
            </button>
          </div>
        </div>
      )}
      {liveOffer ? (
        <LiveCard />
      ) : (
        <p className="lead">Arta speichert alles nur auf euren Handys – ganz ohne Konto oder Server. Mit einem Link bringt ihr euch gegenseitig auf den gleichen Stand.</p>
      )}
      {!connected && (
        <ol className="how">
          <li>
            Tippe auf <b>„Link senden“</b> und schick ihn {partner.name}.
          </li>
          <li>{partner.name} öffnet den Link – oder fügt die Nachricht unten bei „Stand übernehmen“ ein.</li>
          {liveOffer ? (
            <li>Fertig! Ab dann kommen Pläne, Essen, Einkaufsliste, Botschaften, Herzen und Spielstände automatisch in Echtzeit an.</li>
          ) : (
            <li>Pläne, Essen, Einkaufsliste, Botschaften, Herzen und Spielstände werden zusammengeführt. Am besten macht ihr das in beide Richtungen.</li>
          )}
        </ol>
      )}

      <div className="inset">
        <h3>{connected ? 'Stand zusätzlich per Link senden' : liveOffer ? `${partner.name} verbinden` : `Meinen Stand an ${partner.name} senden`}</h3>
        {connected && <p className="muted small">Braucht ihr nur, falls der Live-Sync mal hakt – oder für ein neues Handy.</p>}
        <button className="btn primary block" onClick={sendShare}>
          Link senden
        </button>
        <div className="btn-row">
          <button className="btn soft" onClick={whatsapp}>
            WhatsApp
          </button>
          <button className="btn soft" onClick={copy}>
            Kopieren
          </button>
        </div>
        {status && <p className="hint">{status}</p>}
        {share && <textarea className="code-box" readOnly value={share.text} rows={3} onFocus={(e) => e.target.select()} />}
      </div>

      <div className="inset">
        <h3>Stand von {partner.name} übernehmen</h3>
        <textarea value={input} onChange={(e) => setInput(e.target.value)} rows={3} placeholder="Link oder ganze Nachricht hier einfügen …" />
        <button className="btn soft block" onClick={() => apply()} disabled={!input.trim() || busy}>
          {busy ? 'Übernehme …' : 'Übernehmen'}
        </button>
        {result && !result.ok && !askSwitch && (
          <div className={cls('notice', result.reason === 'own' ? 'info' : 'warn')}>
            <p>{result.message}</p>
            {result.reason === 'same-person' && result.payload && (
              <>
                <p>
                  Ihr habt Arta wohl beide neu eingerichtet. Willst du als <b>{result.payload.data.persons[other(result.payload.from)].name}</b> mit dem Stand von{' '}
                  {result.payload.data.persons[result.payload.from].name} weitermachen? Deine bisherigen Einträge auf diesem Handy werden dabei ersetzt.
                </p>
                <button className="btn primary block" onClick={takeOver}>
                  Ja, Stand übernehmen
                </button>
              </>
            )}
          </div>
        )}
        {result?.ok && <p className="notice ok">✓ {summarize(result.stats)}</p>}
      </div>

      <p className="hint">
        Letzter Sync auf diesem Handy: {device.lastSyncAt ? formatDateTime(device.lastSyncAt) : 'noch nie'}. Du bist hier {me.emoji} {me.name}.
      </p>
      <p className="hint">
        iPhone-Tipp: Ist Arta auf dem Home-Bildschirm installiert, öffnen Links sich in Safari statt in der App. Dann einfach die ganze Nachricht kopieren und hier einfügen.
      </p>
    </Sheet>
  );
}

// ───────────────────────── Anfeuern ─────────────────────────

export function CheerSheet({ onClose }: { onClose: () => void }) {
  const { partner } = usePeople();
  const live = useLive();
  const [custom, setCustom] = useState('');
  const send = (text: string) => {
    actions.sendNote(text, { kind: 'cheer' });
    heartBurst(undefined, '📣', 6);
    showLove({ emoji: '📣', title: `${partner.name} angefeuert!`, text: `„${text}“ – kommt ${live ? 'sofort' : 'beim nächsten Sync'} an.`, tone: 'sport' });
    onClose();
  };
  return (
    <Sheet title={`${partner.name} anfeuern`} onClose={onClose}>
      <p className="lead">Ein kleiner Motivationsschub – {partner.name} sieht ihn als Einblendung in der App.</p>
      <div className="cheer-grid">
        {CHEERS.map((c) => (
          <button key={c} className="cheer-btn" onClick={() => send(c)}>
            {c}
          </button>
        ))}
      </div>
      <div className="add-form">
        <input value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="Eigene Anfeuerung …" maxLength={140} />
        <button className="btn primary" onClick={() => custom.trim() && send(custom.trim())} disabled={!custom.trim()}>
          📣
        </button>
      </div>
    </Sheet>
  );
}

// ───────────────────────── Einstellungen ─────────────────────────

function KcalHelper({ person, onDone }: { person: Person; onDone: () => void }) {
  const [sex, setSex] = useState<Sex>('w');
  const [age, setAge] = useState('30');
  const [height, setHeight] = useState('170');
  const [activity, setActivity] = useState<Activity>(1.375);
  const [goal, setGoal] = useState<'-1' | '0' | '1'>('0');
  const kcal = suggestKcalGoal({
    sex,
    age: Number(age) || 30,
    heightCm: Number(height) || 170,
    weightKg: person.weightKg,
    activity,
    goal: Number(goal) as -1 | 0 | 1,
  });
  return (
    <div className="inset">
      <p className="muted small">Grober Richtwert nach der Mifflin-St-Jeor-Formel mit {person.weightKg} kg.</p>
      <Segmented
        value={sex}
        onChange={setSex}
        small
        options={[
          ['w', 'weiblich'],
          ['m', 'männlich'],
          ['d', 'divers'],
        ]}
      />
      <div className="field-row">
        <label className="field">
          <span className="field-label">Alter</span>
          <input inputMode="numeric" value={age} onChange={(e) => setAge(e.target.value.replace(/\D/g, ''))} />
        </label>
        <label className="field">
          <span className="field-label">Größe (cm)</span>
          <input inputMode="numeric" value={height} onChange={(e) => setHeight(e.target.value.replace(/\D/g, ''))} />
        </label>
      </div>
      <label className="field">
        <span className="field-label">Alltag</span>
        <select value={activity} onChange={(e) => setActivity(Number(e.target.value) as Activity)}>
          {ACTIVITY_LABEL.map((a) => (
            <option key={a.value} value={a.value}>
              {a.label}
            </option>
          ))}
        </select>
      </label>
      <Segmented
        value={goal}
        onChange={setGoal}
        small
        options={[
          ['-1', 'Abnehmen'],
          ['0', 'Halten'],
          ['1', 'Aufbauen'],
        ]}
      />
      <button
        className="btn primary block"
        onClick={() => {
          actions.updatePerson(person.id, { kcalGoal: kcal });
          onDone();
        }}
      >
        {kcal} kcal übernehmen
      </button>
    </div>
  );
}

function NumberField({ label, value, min, max, onCommit }: { label: string; value: number; min: number; max: number; onCommit: (v: number) => void }) {
  const [text, setText] = useState(String(value).replace('.', ','));
  useEffect(() => setText(String(value).replace('.', ',')), [value]);
  const commit = () => {
    const v = Number(text.replace(',', '.'));
    if (Number.isFinite(v) && v >= min && v <= max) onCommit(v);
    else setText(String(value).replace('.', ','));
  };
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      <input inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && commit()} />
    </label>
  );
}

function PersonSettings({ person }: { person: Person }) {
  const [helper, setHelper] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  return (
    <div className="inset person-settings">
      <div className="person-settings-head">
        <button className="avatar huge" onClick={() => setEmojiOpen((o) => !o)} aria-label="Symbol ändern">
          {person.emoji}
        </button>
        <label className="field grow">
          <span className="field-label">Name</span>
          <input value={person.name} maxLength={24} onChange={(e) => actions.updatePerson(person.id, { name: e.target.value })} />
        </label>
      </div>
      {emojiOpen && (
        <div className="emoji-picker">
          {PERSON_EMOJIS.map((e) => (
            <button
              key={e}
              className={cls('emoji-opt', e === person.emoji && 'active')}
              onClick={() => {
                actions.updatePerson(person.id, { emoji: e });
                setEmojiOpen(false);
              }}
            >
              {e}
            </button>
          ))}
        </div>
      )}
      <div className="field-row">
        <NumberField label="Gewicht (kg)" value={person.weightKg} min={30} max={300} onCommit={(weightKg) => actions.updatePerson(person.id, { weightKg })} />
        <NumberField label="kcal-Ziel / Tag" value={person.kcalGoal} min={800} max={6000} onCommit={(kcalGoal) => actions.updatePerson(person.id, { kcalGoal: Math.round(kcalGoal) })} />
      </div>
      <button className="link" onClick={() => setHelper((h) => !h)}>
        {helper ? 'Rechner schließen' : 'kcal-Ziel berechnen'}
      </button>
      {helper && <KcalHelper person={person} onDone={() => setHelper(false)} />}
    </div>
  );
}

/** Das Profil des Partners nur ansehen – ändern kann es jeder nur auf dem eigenen Handy. */
function PartnerProfile({ person }: { person: Person }) {
  return (
    <div className="inset person-settings partner-profile">
      <div className="person-settings-head">
        <span className="avatar huge">{person.emoji}</span>
        <div className="grow">
          <b>{person.name}</b>
          <p className="muted small">
            {String(person.weightKg).replace('.', ',')} kg · {person.kcalGoal} kcal-Ziel / Tag
          </p>
        </div>
      </div>
      <p className="hint">Name, Symbol und Ziele ändert {person.name} selbst auf dem eigenen Handy.</p>
    </div>
  );
}

export function SettingsSheet({ onClose }: { onClose: () => void }) {
  const data = useData();
  const device = useDevice();
  const { me, partner } = usePeople();
  const [confirmReset, setConfirmReset] = useState(false);
  const [importMsg, setImportMsg] = useState('');
  const [askBackup, setAskBackup] = useState<Backup | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const go = (sheet: 'weekGoal' | 'streak') => {
    onClose();
    nav.open({ type: sheet });
  };

  const openBackup = async (file: File) => {
    setAskBackup(null);
    setImportMsg('');
    try {
      const backup = readBackup(await file.text());
      if (asksWho(backup)) setAskBackup(backup);
      else applyBackup(backup, device.me);
    } catch {
      setImportMsg('Das ist keine gültige Arta-Backup-Datei.');
    }
  };
  const applyBackup = (backup: Backup, who: PersonId) => {
    restoreBackup(backup, who);
    setAskBackup(null);
    setImportMsg('✓ Backup eingespielt.');
  };

  return (
    <Sheet title="Einstellungen" onClose={onClose}>
      <h3>Mein Profil</h3>
      <PersonSettings person={me} />
      <h3>{partner.name}</h3>
      <PartnerProfile person={partner} />

      <h3>Unser Paar</h3>
      <div className="inset">
        <label className="field">
          <span className="field-label">Zusammen seit</span>
          <input type="date" value={data.couple.anniversary ?? ''} max={todayKey()} onChange={(e) => actions.updateCouple({ anniversary: e.target.value || undefined })} />
        </label>
      </div>

      <h3>Wochenziel & Paar-Serie</h3>
      <div className="inset">
        <span className="field-label">Gemeinsames Wochenziel</span>
        <WeekGoalPicker />
        <p className="muted small">
          Die <b>Paar-Serie</b> müsst ihr nicht einstellen: Sie zählt von selbst die Tage in Folge, an denen ihr beide aktiv wart.
        </p>
        <div className="btn-row">
          <button className="btn soft small" onClick={() => go('weekGoal')}>
            Wochenziel im Detail
          </button>
          <button className="btn soft small" onClick={() => go('streak')}>
            Paar-Serie im Detail
          </button>
        </div>
        <p className="hint">Tipp: Beides steht auch oben unter „Sport“, antippen genügt.</p>
      </div>

      <h3>Liebes-Einblendungen</h3>
      <div className="inset">
        <p className="muted small">Wie oft sollen kleine Liebesgrüße zwischendurch auftauchen?</p>
        <Segmented
          value={device.popupFreq}
          onChange={(v: PopupFreq) => actions.setPopupFreq(v)}
          small
          options={[
            ['oft', 'Oft'],
            ['normal', 'Normal'],
            ['selten', 'Selten'],
            ['aus', 'Aus'],
          ]}
        />
      </div>

      <h3>Amor mit euren Fotos</h3>
      <div className="inset">
        <p className="muted small">Unter „Heute“ und „Wir“ fliegt ab und zu ein kleiner Amor vorbei. Tippst du ihn an, schießt er seinen Pfeil in ein Herz und zeigt dir eins eurer Fotos. Wie oft soll er kommen?</p>
        <PhotoFreqPicker />
        <p className="hint">{CUPID_FREQ_HINT}</p>
        <button
          className="btn soft block"
          onClick={() => nav.open({ type: 'album' })}
        >
          Zum Fotoalbum
        </button>
      </div>

      <h3>Mitteilungen</h3>
      <NotifySettings />

      <h3>Termine & iPhone-Kalender</h3>
      <div className="inset">
        <p className="muted small">Gemeinsame Termine tragt ihr über den Plus-Knopf ein, die ganze Liste steht unter „Wir“. Hier holst du sie dir auch in den Kalender deines iPhones.</p>
        <div className="btn-row">
          <button
            className="btn soft"
            onClick={() => {
              onClose();
              nav.open({ type: 'events' });
            }}
          >
            Termine
          </button>
          <button
            className="btn soft"
            onClick={() => {
              onClose();
              nav.open({ type: 'calendar' });
            }}
          >
            iPhone-Kalender
          </button>
        </div>
      </div>

      <h3>Dieses Handy</h3>
      <div className="inset">
        <p className="muted small">
          Dieses Handy gehört <b>{me.emoji} {me.name}</b>. Jeder steuert nur sich selbst – {partner.name} nutzt Arta auf dem eigenen Handy, der Paar-Sync bringt euch zusammen.
        </p>
        <button
          className="btn soft block"
          onClick={() => {
            onClose();
            nav.open({ type: 'sync' });
          }}
        >
          Paar-Sync öffnen
        </button>
      </div>

      <h3>Daten</h3>
      <div className="inset">
        <p className="muted small">
          {device.live
            ? 'Alles liegt auf deinem Gerät, für den Live-Sync zusätzlich verschlüsselt in eurer Datenbank.'
            : 'Alles bleibt auf deinem Gerät.'}{' '}
          Ein Backup schützt vor Datenverlust, z. B. beim Handywechsel. Fotos sind nicht dabei{device.live ? ', sie kommen über den Live-Sync zurück' : ''}.
        </p>
        <div className="btn-row">
          <button className="btn soft" onClick={downloadBackup}>
            ⬇️ Backup sichern
          </button>
          <button className="btn soft" onClick={() => fileRef.current?.click()}>
            Backup laden
          </button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void openBackup(f);
            e.target.value = '';
          }}
        />
        {askBackup && (
          <div className="notice warn">
            <p>
              <b>Wer bist du?</b> Dieses Handy ist als {me.emoji} {me.name} eingerichtet, im Backup stehen die Namen anders. Gehört es doch der anderen Person, ersetzt das Backup alles, was hier schon eingetragen ist.
            </p>
            <WhoAreYou backup={askBackup} onPick={(who) => applyBackup(askBackup, who)} />
            <button className="btn ghost block" onClick={() => setAskBackup(null)}>
              Abbrechen
            </button>
          </div>
        )}
        {importMsg && <p className="hint">{importMsg}</p>}
        {!confirmReset ? (
          <button className="btn danger-ghost block" onClick={() => setConfirmReset(true)}>
            Alles löschen …
          </button>
        ) : (
          <div className="notice warn">
            <p>Wirklich alle Daten auf diesem Handy löschen? Das kann nicht rückgängig gemacht werden.</p>
            <div className="btn-row">
              <button className="btn ghost" onClick={() => setConfirmReset(false)}>
                Abbrechen
              </button>
              <button
                className="btn danger"
                onClick={() => {
                  resetPhone();
                  onClose();
                }}
              >
                Ja, löschen
              </button>
            </div>
          </div>
        )}
      </div>
      <p className="hint center">Arta · mit ❤️ gemacht für euch zwei</p>
    </Sheet>
  );
}
