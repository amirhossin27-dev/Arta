import { useEffect, useRef, useState } from 'react';
import { formatDate, formatDateTime, formatLong, formatMonth, formatTime, fromKey, monthDays, relativeDay, shiftMonth, startOfMonth, toKey, todayKey, WEEK_HEAD } from '../lib/date';
import {
  dayMoods,
  DIARY_KINDS,
  entryText,
  FEELINGS,
  feelingsOf,
  groupByDay,
  hasHeart,
  MAX_DIARY_HELP,
  MAX_DIARY_PHOTOS,
  MAX_DIARY_TEXT,
  MAX_DIARY_TITLE,
  MAX_REPLY_TEXT,
  monthStats,
  repliesOf,
  resolvedOf,
  sortedEntries,
} from '../lib/diary';
import { cls, usePeople, useToday } from '../lib/hooks';
import { useLive } from '../lib/live';
import { heartBurst, showLove } from '../lib/love';
import { askPersistentStorage, preparePhoto, savePhoto, useLocalPhotos, usePhotoUrl, type PreparedPhoto } from '../lib/photoStore';
import { uid } from '../lib/random';
import { alive } from '../lib/stats';
import { actions, getData, getDevice, useData, useDevice } from '../lib/store';
import { other, type DiaryDraft, type DiaryEntry, type DiaryKind } from '../lib/types';
import { nav } from '../lib/ui';
import { Empty, Sheet } from './ui';

const KINDS: DiaryKind[] = ['schoen', 'schwierig'];

/** Die zwei großen Knöpfe zum Eintragen – `date`/`back` aus der Monatsansicht. */
export function DiaryKindButtons({ date, back }: { date?: string; back?: string }) {
  return (
    <div className="diary-kinds">
      {KINDS.map((k) => (
        <button key={k} className={cls('diary-kind', DIARY_KINDS[k].color)} onClick={() => nav.open({ type: 'diaryEdit', kind: k, date, back })}>
          <span className="diary-kind-emoji">{DIARY_KINDS[k].emoji}</span>
          {DIARY_KINDS[k].action}
        </button>
      ))}
    </div>
  );
}

// ───────────────────────── Liste ─────────────────────────

function DiaryPhoto({ id, size, by }: { id: string; size: 'thumb' | 'full'; by: string }) {
  const data = useData();
  const live = useLive();
  const url = usePhotoUrl(id, size);
  const here = useLocalPhotos().has(id);
  const photo = data.photos[id];
  if (photo?.deleted) return null;
  const waiting = here ? '' : live ? '⏳' : '☁️';
  if (size === 'thumb') return <span className="diary-thumb">{url ? <img src={url} alt="" draggable={false} /> : waiting}</span>;
  return (
    <div className="diary-photo" style={photo ? { aspectRatio: `${photo.w} / ${photo.h}` } : undefined}>
      {url ? <img src={url} alt="Foto zum Eintrag" draggable={false} /> : <span className="photo-view-wait">{here ? '' : `${waiting} Das Foto ist noch unterwegs von ${by}s Handy …`}</span>}
    </div>
  );
}

function DiaryCard({ entry, fresh, back }: { entry: DiaryEntry; fresh?: boolean; back?: string }) {
  const data = useData();
  const who = data.persons[entry.by];
  const reader = data.persons[other(entry.by)];
  const { head, body } = entryText(entry);
  const feelings = feelingsOf(entry);
  const replies = repliesOf(data, entry.id).length;
  const heart = hasHeart(data, entry.id, reader.id);
  const hard = entry.kind === 'schwierig';
  const resolved = hard && resolvedOf(data, entry.id);
  // Die Uhrzeit nur, wenn am selben Tag geschrieben – nachgetragen sagt sie nichts über das Erlebte.
  const sameDay = toKey(new Date(entry.createdAt)) === entry.date;
  return (
    <button className={cls('diary-card', DIARY_KINDS[entry.kind].color, fresh && 'unseen')} onClick={() => nav.open({ type: 'diaryEntry', id: entry.id, back })}>
      <span className="diary-card-head">
        <span className="avatar sm">{who.emoji}</span>
        <b>{who.name}</b>
        {sameDay && <span className="diary-ink">{formatTime(entry.createdAt)}</span>}
        {fresh && <span className="memo-new">neu</span>}
        {feelings[0] && (
          <span className="diary-pill diary-card-feel">
            {feelings[0].emoji} {feelings[0].label}
          </span>
        )}
      </span>
      <span className="diary-card-main">
        <span className="diary-card-text">
          <b>{head}</b>
          {body && <span className="diary-card-body">{body}</span>}
        </span>
        {entry.photo && <DiaryPhoto id={entry.photo} size="thumb" by={who.name} />}
      </span>
      {(heart || replies > 0 || hard) && (
        <span className="diary-pills">
          {heart && <span className="diary-pill">❤️ von {reader.name}</span>}
          {replies > 0 && (
            <span className="diary-pill">
              💬 {replies} {replies === 1 ? 'Antwort' : 'Antworten'}
            </span>
          )}
          {hard && <span className="diary-pill">{resolved ? '🤝 geklärt' : '🕊️ noch offen'}</span>}
        </span>
      )}
    </button>
  );
}

/** Ein Tag mit seinen Einträgen, z. B. „Heute · Samstag, 26. Dezember“. */
export function DiaryDay({ date, entries, today, fresh, back }: { date: string; entries: DiaryEntry[]; today: string; fresh?: ReadonlySet<string>; back?: string }) {
  const [weekday, rest] = formatLong(date).split(', ');
  const near = relativeDay(date, today);
  const year = date.slice(0, 4) === today.slice(0, 4) ? '' : ` ${date.slice(0, 4)}`;
  const named = near === 'Heute' || near === 'Gestern';
  return (
    <div className="diary-day">
      <h3>
        {named ? near : weekday} <span>{named ? `${weekday}, ${rest}` : `${rest}${year}`}</span>
      </h3>
      {entries.map((e) => (
        <DiaryCard key={e.id} entry={e} fresh={fresh?.has(e.id)} back={back} />
      ))}
    </div>
  );
}

// ───────────────────────── Monat ─────────────────────────

export function DiaryMonthSheet({ date, onClose }: { date?: string; onClose: () => void }) {
  const data = useData();
  const today = useToday();
  const [month, setMonth] = useState(() => startOfMonth(date ?? today));
  const [selected, setSelected] = useState(date);
  const moods = dayMoods(data);
  const stats = monthStats(data, month);
  // Ohne ausgewählten Tag steht unten der ganze Monat.
  const list = sortedEntries(data).filter((e) => (selected ? e.date === selected : startOfMonth(e.date) === month));
  const go = (n: number) => {
    setMonth(shiftMonth(month, n));
    setSelected(undefined);
  };

  return (
    <Sheet title="📖 Euer Monat" onClose={onClose}>
      <div className="card diary-month">
        <div className="cal-head">
          <button className="icon-btn" onClick={() => go(-1)} aria-label="Voriger Monat">
            ‹
          </button>
          <b>{formatMonth(month)}</b>
          <button className="icon-btn" onClick={() => go(1)} disabled={month >= startOfMonth(today)} aria-label="Nächster Monat">
            ›
          </button>
        </div>
        <div className="cal-grid">
          {WEEK_HEAD.map((w) => (
            <span key={w} className="cal-wd">
              {w}
            </span>
          ))}
          {monthDays(month).map((k, i) =>
            k ? (
              <button
                key={k}
                className={cls('cal-day', moods.get(k) && `mood-${moods.get(k)}`, k > today && 'future', k === today && 'today', k === selected && 'selected')}
                onClick={() => setSelected(k === selected ? undefined : k)}
                disabled={k > today}
                aria-label={formatDate(k)}
                aria-pressed={k === selected}
              >
                {fromKey(k).getDate()}
              </button>
            ) : (
              <span key={`x${i}`} />
            ),
          )}
        </div>
        <div className="cal-legend">
          <span>
            <i className="diary-lg mood-schoen" /> schön
          </span>
          <span>
            <i className="diary-lg mood-schwierig" /> schwierig
          </span>
          <span>
            <i className="diary-lg mood-beides" /> beides
          </span>
        </div>
      </div>
      <div className="stats-row diary-stats">
        <div className="stat">
          <b>☀️ {stats.good}</b>
          <span className="muted">{stats.good === 1 ? 'schöner Tag' : 'schöne Tage'}</span>
        </div>
        <div className="stat">
          <b>🌧️ {stats.hard}</b>
          <span className="muted">{stats.hard === 1 ? 'schwieriger Tag' : 'schwierige Tage'}</span>
        </div>
        <div className="stat">
          <b>🤝 {stats.resolved}</b>
          <span className="muted">geklärt</span>
        </div>
      </div>
      {groupByDay(list).map((d) => (
        <DiaryDay key={d.date} date={d.date} entries={d.entries} today={today} back={d.date} />
      ))}
      {selected ? (
        <div className="diary-add">
          <p className="muted small">{list.length ? 'Noch etwas von diesem Tag festhalten?' : `Am ${formatDate(selected)} steht noch nichts im Tagebuch.`}</p>
          <DiaryKindButtons date={selected} back={selected} />
        </div>
      ) : (
        list.length === 0 && <p className="muted small center">In diesem Monat steht noch nichts im Tagebuch. Tippe auf einen Tag, um etwas nachzutragen.</p>
      )}
    </Sheet>
  );
}

// ───────────────────────── Ansehen ─────────────────────────

export function DiaryEntrySheet({ id, back, onClose }: { id: string; back?: string; onClose: () => void }) {
  const data = useData();
  const device = useDevice();
  const { me, partner } = usePeople();
  const [text, setText] = useState('');
  const [confirm, setConfirm] = useState(false);
  const entry = data.diary[id];
  const close = () => (back ? nav.open({ type: 'diaryMonth', date: back }) : onClose());

  if (!entry || entry.deleted) {
    return (
      <Sheet title="📖 Tagebuch" onClose={close}>
        <Empty emoji="🗑️" title="Diesen Eintrag gibt es nicht mehr" />
      </Sheet>
    );
  }

  const mine = entry.by === device.me;
  const author = data.persons[entry.by];
  const { head, body } = entryText(entry);
  const feelings = feelingsOf(entry);
  const replies = repliesOf(data, id);
  const heart = hasHeart(data, id, other(entry.by));
  const resolved = resolvedOf(data, id);

  const send = () => {
    if (actions.addDiaryReply(id, text)) setText('');
  };

  return (
    <Sheet title={mine ? '📖 Dein Eintrag' : `📖 Eintrag von ${author.name}`} onClose={close}>
      <div className="diary-view">
        <article className={cls('diary-full', DIARY_KINDS[entry.kind].color)}>
          <div className="diary-card-head">
            <span className="avatar big">{author.emoji}</span>
            <div className="diary-full-who">
              <b>{author.name}</b>
              <span className="diary-ink">
                {DIARY_KINDS[entry.kind].emoji} {formatLong(entry.date)}
                {entry.date.slice(0, 4) !== todayKey().slice(0, 4) && ` ${entry.date.slice(0, 4)}`}
              </span>
            </div>
          </div>
          <h2>{head}</h2>
          {body && <p className="diary-full-text">{body}</p>}
          {entry.photo && <DiaryPhoto id={entry.photo} size="full" by={author.name} />}
          {feelings.length > 0 && (
            <div className="diary-pills">
              {feelings.map((f) => (
                <span key={f.id} className="diary-pill">
                  {f.emoji} {f.label}
                </span>
              ))}
            </div>
          )}
          {entry.help && (
            <div className="diary-help">
              <b className="diary-ink">💭 Das würde {mine ? 'mir' : author.name} helfen</b>
              <p>{entry.help}</p>
            </div>
          )}
        </article>

        {mine && heart && <p className="diary-heart-from">❤️ {partner.name} hat dir ein Herz dagelassen.</p>}
        {!mine && (
          <button
            className="btn soft diary-heart"
            aria-pressed={heart}
            onClick={(e) => {
              actions.setDiaryHeart(id, !heart);
              if (!heart) heartBurst(e);
            }}
          >
            {heart ? '❤️ Herz dagelassen' : '🤍 Herz dalassen'}
          </button>
        )}

        {replies.length > 0 && (
          <div className="notes diary-replies">
            {replies.map((r) => (
              <div key={r.id} className={cls('note', r.by === me.id && 'mine')}>
                <span className="avatar">{data.persons[r.by].emoji}</span>
                <div className="note-bubble">
                  <p>{r.text}</p>
                  <span className="note-meta">
                    {data.persons[r.by].name} · {formatDateTime(r.createdAt)}
                  </span>
                </div>
                {r.by === me.id && (
                  <button className="icon-btn small ghost" onClick={() => actions.removeDiaryReply(r.id)} aria-label="Antwort löschen">
                    ✕
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        <form
          className="add-form"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <input value={text} onChange={(e) => setText(e.target.value)} maxLength={MAX_REPLY_TEXT} placeholder={mine ? 'Etwas ergänzen …' : 'Antworten …'} aria-label="Antwort" enterKeyHint="send" />
          <button className="btn primary" type="submit" disabled={!text.trim()} aria-label="Antwort senden">
            💌
          </button>
        </form>

        {entry.kind === 'schwierig' &&
          (resolved ? (
            <div className="notice ok diary-resolved">
              <p>
                🤝 Geklärt · {formatDateTime(resolved.at)}
              </p>
              <button className="link" onClick={() => actions.setDiaryResolved(id, false)}>
                Doch noch offen
              </button>
            </div>
          ) : (
            <button
              className="btn primary block"
              onClick={(e) => {
                actions.setDiaryResolved(id, true);
                heartBurst(e, '🤝', 6);
                showLove({ emoji: '🤝', title: 'Schön, dass ihr geredet habt', text: 'Der Eintrag ist als geklärt markiert.', tone: 'love' });
              }}
            >
              🤝 Das haben wir geklärt
            </button>
          ))}

        {!mine && <p className="hint center">Nur {author.name} kann diesen Eintrag ändern oder löschen.</p>}
        {mine && !confirm && (
          <div className="btn-row diary-own">
            <button className="btn soft" onClick={() => nav.open({ type: 'diaryEdit', id, back })}>
              ✏️ Bearbeiten
            </button>
            <button className="btn danger-ghost" onClick={() => setConfirm(true)}>
              🗑️ Löschen
            </button>
          </div>
        )}
        {mine && confirm && (
          <div className="notice warn">
            <p>Eintrag löschen? Er verschwindet mit allen Antworten auch bei {partner.name}.</p>
            <div className="btn-row">
              <button className="btn ghost" onClick={() => setConfirm(false)}>
                Behalten
              </button>
              <button
                className="btn danger"
                onClick={() => {
                  actions.removeDiary(id);
                  close();
                }}
              >
                Löschen
              </button>
            </div>
          </div>
        )}
      </div>
    </Sheet>
  );
}

// ───────────────────────── Schreiben ─────────────────────────

type PhotoChoice = { type: 'none' } | { type: 'keep'; id: string } | { type: 'new'; photo: PreparedPhoto; url: string };

/** Womit das Formular startet: Entwurf, vorhandener Eintrag oder leer. */
function startDraft(id: string | undefined, kind: DiaryKind | undefined, date: string | undefined): { fields: DiaryDraft; restored: boolean } {
  const entry = id ? getData().diary[id] : undefined;
  const blank: DiaryDraft = entry
    ? { id, date: entry.date, kind: entry.kind, title: entry.title, text: entry.text, feelings: entry.feelings ?? [], help: entry.help ?? '' }
    : { date: date ?? todayKey(), kind: kind ?? 'schoen', title: '', text: '', feelings: [], help: '' };
  const draft = getDevice().diaryDraft;
  if (!draft || draft.id !== id) return { fields: blank, restored: false };
  // Beim Eintragen zählt, was gerade angetippt wurde: Art und (aus dem Monat) der Tag.
  return { fields: { ...draft, kind: kind ?? draft.kind, date: date ?? draft.date }, restored: true };
}

export function DiaryEditSheet({ id, kind: startKind, date: startDate, back, onClose }: { id?: string; kind?: DiaryKind; date?: string; back?: string; onClose: () => void }) {
  const { partner } = usePeople();
  const live = useLive();
  const today = useToday();
  const [start] = useState(() => startDraft(id, startKind, startDate));
  const [fields, setFields] = useState(start.fields);
  const [restored, setRestored] = useState(start.restored);
  const [photo, setPhoto] = useState<PhotoChoice>(() => {
    const cur = id ? getData().diary[id]?.photo : undefined;
    return cur ? { type: 'keep', id: cur } : { type: 'none' };
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const keptUrl = usePhotoUrl(photo.type === 'keep' ? photo.id : undefined, 'thumb');

  const { kind, title, text, feelings, help, date } = fields;
  // Getippt, aber noch nicht gespeichert.
  const dirty = useRef(false);
  const latest = useRef(fields);
  latest.current = fields;
  const change = (c: Partial<DiaryDraft>) => {
    dirty.current = true;
    setFields((f) => ({ ...f, ...c }));
  };

  // Entwurf merken, falls das Fenster (oder die ganze App) zugeht, bevor gespeichert ist.
  useEffect(() => {
    const keep = () => {
      if (!dirty.current) return;
      const f = latest.current;
      const empty = !f.title.trim() && !f.text.trim() && !f.help.trim();
      actions.setDiaryDraft(empty && !f.id ? undefined : f);
    };
    const onHide = () => document.visibilityState === 'hidden' && keep();
    document.addEventListener('visibilitychange', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      keep();
    };
  }, []);

  // Vorschau-Adresse des neuen Fotos wieder freigeben.
  const newUrl = photo.type === 'new' ? photo.url : undefined;
  useEffect(() => () => void (newUrl && URL.revokeObjectURL(newUrl)), [newUrl]);

  const close = () => {
    if (id) nav.open({ type: 'diaryEntry', id, back });
    else if (back) nav.open({ type: 'diaryMonth', date: back });
    else onClose();
  };

  const discard = () => {
    dirty.current = false;
    actions.setDiaryDraft(undefined);
    setRestored(false);
    setFields(startDraft(id, startKind, startDate).fields);
  };

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    const used = alive(getData().photos).filter((p) => p.diary).length;
    if (photo.type === 'none' && used >= MAX_DIARY_PHOTOS) return setError(`Im Tagebuch ist Platz für ${MAX_DIARY_PHOTOS} Fotos, und der ist voll. Ohne Foto könnt ihr weiter eintragen.`);
    setBusy(true);
    try {
      const prepared = await preparePhoto(file);
      setPhoto({ type: 'new', photo: prepared, url: URL.createObjectURL(prepared.thumb) });
    } catch {
      setError('Das Foto ließ sich nicht öffnen.');
    }
    setBusy(false);
  };

  const ready = !!(title.trim() || text.trim());
  const save = async () => {
    if (!ready || busy) return;
    setBusy(true);
    setError('');
    let photoId = photo.type === 'keep' ? photo.id : undefined;
    if (photo.type === 'new') {
      photoId = uid();
      try {
        askPersistentStorage();
        await savePhoto(photoId, photo.photo.full, photo.photo.thumb);
      } catch {
        setBusy(false);
        return setError('Das Foto ließ sich auf dem Handy nicht speichern. Vielleicht ist kein Platz mehr frei. Ohne Foto klappt der Eintrag trotzdem.');
      }
      actions.addPhoto({ id: photoId, w: photo.photo.w, h: photo.photo.h, diary: true });
    }
    const input = { date, kind, title, text, feelings, help, photo: photoId };
    const ok = id ? actions.updateDiary(id, input) : !!actions.addDiary(input);
    setBusy(false);
    if (!ok) {
      if (photo.type === 'new' && photoId) actions.removePhoto(photoId);
      return setError('Der Eintrag ließ sich nicht speichern.');
    }
    dirty.current = false;
    actions.setDiaryDraft(undefined);
    if (!id) {
      showLove({
        emoji: '📖',
        title: 'Steht im Tagebuch!',
        text: kind === 'schoen' ? 'Ein schöner Moment mehr, der bleibt. 💞' : 'Gut, dass du es aufgeschrieben hast. Redet in Ruhe darüber. 💙',
        tone: 'love',
      });
    }
    close();
  };

  const preview = photo.type === 'new' ? photo.url : keptUrl;

  return (
    <Sheet
      title={id ? '📖 Eintrag bearbeiten' : '📖 Neuer Eintrag'}
      onClose={close}
      footer={
        <button className="btn primary block" onClick={() => void save()} disabled={!ready || busy}>
          {busy ? '⏳ Einen Moment …' : id ? 'Speichern' : 'Ins Tagebuch schreiben'}
        </button>
      }
    >
      <div className="segmented diary-kind-switch" role="tablist">
        {KINDS.map((k) => (
          <button key={k} role="tab" aria-selected={k === kind} className={cls('seg', DIARY_KINDS[k].color, k === kind && 'active')} onClick={() => change({ kind: k })}>
            {DIARY_KINDS[k].emoji} {DIARY_KINDS[k].label}
          </button>
        ))}
      </div>
      {restored && (
        <p className="hint">
          ✍️ Hier geht es weiter, wo du aufgehört hast.{' '}
          <button className="link inline" onClick={discard}>
            Verwerfen
          </button>
        </p>
      )}
      <div className="diary-form">
        <label className="field">
          <span className="field-label">Was ist passiert?</span>
          <input
            value={title}
            onChange={(e) => change({ title: e.target.value })}
            maxLength={MAX_DIARY_TITLE}
            placeholder={kind === 'schoen' ? 'z. B. Spaziergang im Schnee' : 'z. B. Kaum Zeit füreinander'}
            enterKeyHint="next"
            onKeyDown={(e) => {
              if (e.key !== 'Enter') return;
              e.preventDefault();
              textRef.current?.focus();
            }}
          />
        </label>
        <label className="field">
          <span className="field-label">Erzähl mehr (freiwillig)</span>
          <textarea ref={textRef} value={text} onChange={(e) => change({ text: e.target.value })} rows={3} maxLength={MAX_DIARY_TEXT} />
        </label>
        <div className="field" role="group" aria-label="Wie hast du dich gefühlt?">
          <span className="field-label">Wie hast du dich gefühlt?</span>
          <div className="chips">
            {FEELINGS[kind].map((f) => {
              const on = feelings.includes(f.id);
              return (
                <button key={f.id} className={cls('chip', on && 'active')} aria-pressed={on} onClick={() => change({ feelings: on ? feelings.filter((x) => x !== f.id) : [...feelings, f.id] })}>
                  {f.emoji} {f.label}
                </button>
              );
            })}
          </div>
        </div>
        {kind === 'schwierig' && (
          <label className="field">
            <span className="field-label">💭 Was würde dir helfen? (freiwillig)</span>
            <textarea className="diary-help-input" value={help} onChange={(e) => change({ help: e.target.value })} rows={2} maxLength={MAX_DIARY_HELP} placeholder="z. B. ein Abend nur für uns" />
          </label>
        )}
        <div className="field-row">
          <label className="field">
            <span className="field-label">📅 Wann war das?</span>
            <input type="date" value={date} max={today} onChange={(e) => e.target.value && change({ date: e.target.value })} />
          </label>
          <div className="field">
            <span className="field-label">📸 Foto (freiwillig)</span>
            {photo.type === 'none' ? (
              <button className="btn soft diary-photo-btn" onClick={() => fileRef.current?.click()} disabled={busy}>
                Auswählen
              </button>
            ) : (
              <div className="diary-photo-pick">
                <button onClick={() => fileRef.current?.click()} disabled={busy} aria-label="Anderes Foto auswählen">
                  {preview ? <img src={preview} alt="" /> : '⏳'}
                </button>
                <button className="btn danger-ghost small" onClick={() => setPhoto({ type: 'none' })} disabled={busy}>
                  Entfernen
                </button>
              </div>
            )}
          </div>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            void pick(file);
          }}
        />
      </div>
      {error && <p className="notice warn small">{error}</p>}
      <p className="hint">💞 {live ? `${partner.name} sieht den Eintrag sofort und kann antworten.` : `${partner.name} sieht den Eintrag nach dem nächsten Paar-Sync und kann antworten.`}</p>
    </Sheet>
  );
}
