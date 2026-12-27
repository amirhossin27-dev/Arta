import { useState } from 'react';
import { GameIcon } from '../games/icons';
import { duelTotals, lastDuel } from '../games/logic';
import { CATEGORY_TITLE, gamesFor, type GameFilter } from '../games/registry';
import { Chips } from '../components/ui';
import { usePeople } from '../lib/hooks';
import { useLive } from '../lib/live';
import { useData } from '../lib/store';
import { nav } from '../lib/ui';

/** Eure Duelle als ein Balken: je mehr Siege, desto mehr Farbe. */
function Score() {
  const data = useData();
  const { me, partner } = usePeople();
  const { wins, draws } = duelTotals(data);
  const mine = wins[me.id];
  const theirs = wins[partner.id];
  const last = lastDuel(data);
  // Auch wer weit hinten liegt, behält genug Platz für Zahl und Name.
  const share = mine + theirs ? Math.min(0.7, Math.max(0.3, mine / (mine + theirs))) : 0.5;
  return (
    <div className="score">
      <div className="score-bar">
        <span className="ich" style={{ flex: share }}>
          <b>{mine}</b> Du
        </span>
        <span className="du" style={{ flex: 1 - share }}>
          {partner.name} <b>{theirs}</b>
        </span>
      </div>
      <p className="muted small center">
        {mine + theirs + draws === 0 ? 'Noch keine Duelle. Wer traut sich zuerst?' : `Gewonnene Duelle${last ? `, zuletzt ${last.name}` : ''}`}
      </p>
    </div>
  );
}

export function Games() {
  const live = useLive();
  const [filter, setFilter] = useState<GameFilter>('alle');
  return (
    <section className="screen">
      <Score />
      <Chips
        value={filter}
        onChange={setFilter}
        options={[
          ['alle', 'Alle'],
          ['online', 'Online'],
          ['cpu', 'Gegen KI'],
          ['solo', 'Allein'],
          ['duo', 'Ein Handy'],
        ]}
      />
      {filter === 'online' && !live && (
        <div className="notice online-hint">
          <span>Verbindet eure Handys einmal, dann spielt ihr auch aus der Ferne gegeneinander.</span>
          <button className="btn dark small" onClick={() => nav.open({ type: 'sync' })}>
            Verbinden
          </button>
        </div>
      )}
      {gamesFor(filter).map(({ category, games }) => (
        <div key={category} className="game-group">
          <h2>{CATEGORY_TITLE[category]}</h2>
          <div className="game-tiles">
            {games.map((g) => (
              <button key={g.id} className="game-tile" onClick={() => nav.open({ type: 'game', id: g.id })}>
                <span>
                  <GameIcon id={g.id} />
                </span>
                {g.name}
              </button>
            ))}
          </div>
        </div>
      ))}
      <p className="hint center">Siege und Rekorde teilt ihr beim Paar-Sync automatisch.</p>
    </section>
  );
}
