import type { ReactNode } from 'react';
import { cls } from '../lib/hooks';
import { Sheet } from './ui';

/** Suchfeld mit einem Filter-Knopf daneben. `active`: so viele Filter sind gerade gesetzt. */
export function SearchBar({
  value,
  onChange,
  placeholder,
  active,
  onFilter,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  active: number;
  onFilter: () => void;
}) {
  return (
    <div className="search-bar">
      <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} />
      <button className={cls('filter-btn', active > 0 && 'active')} onClick={onFilter} aria-label={active ? `Filter, ${active} gesetzt` : 'Filter'}>
        Filter{active > 0 && <b>{active}</b>}
      </button>
    </div>
  );
}

/** Alle Filter in einem Fenster. `result` steht auf dem Knopf, der zurück zur Liste führt. */
export function FilterSheet({ result, onReset, onClose, children }: { result: string; onReset?: () => void; onClose: () => void; children: ReactNode }) {
  return (
    <Sheet
      title="Filter"
      onClose={onClose}
      footer={
        <div className="btn-row">
          {onReset && (
            <button className="btn soft" onClick={onReset}>
              Zurücksetzen
            </button>
          )}
          <button className="btn primary" onClick={onClose}>
            {result}
          </button>
        </div>
      }
    >
      {children}
    </Sheet>
  );
}

export function FilterGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="filter-group">
      <h3>{title}</h3>
      {children}
    </div>
  );
}
