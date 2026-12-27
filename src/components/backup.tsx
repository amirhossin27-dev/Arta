import type { Backup } from '../lib/backup';
import type { PersonId } from '../lib/types';

/** „Wer bist du?“ – die beiden Personen aus dem Backup zum Antippen. */
export function WhoAreYou({ backup, onPick }: { backup: Backup; onPick: (me: PersonId) => void }) {
  return (
    <div className="btn-row">
      {(['a', 'b'] as const).map((id) => {
        const p = backup.data.persons[id];
        return (
          <button key={id} className="btn primary grow" onClick={() => onPick(id)}>
            {p.emoji} {p.name}
          </button>
        );
      })}
    </div>
  );
}
