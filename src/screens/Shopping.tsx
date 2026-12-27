import { useState, type FormEvent, type MouseEvent } from 'react';
import { SHOPPING_DONE } from '../data/messages';
import { Icon } from '../components/icons';
import { Empty } from '../components/ui';
import { cls, usePeople } from '../lib/hooks';
import { heartBurst, showLove } from '../lib/love';
import { pickRandom } from '../lib/random';
import { formatShopQty, guessCategory, parseShoppingInput, SHOP_CATEGORIES } from '../lib/shopping';
import { alive } from '../lib/stats';
import { actions, useData } from '../lib/store';
import type { ShopCategory, ShoppingItem } from '../lib/types';

const BASICS = ['Milch', 'Eier', 'Vollkornbrot', 'Bananen', 'Äpfel', 'Haferflocken', 'Joghurt', 'Tomaten', 'Gurke', 'Wasser', 'Kaffee', 'Toilettenpapier'];

/** Ein Artikel: Antippen hakt ab, der Punkt zeigt in eurer Farbe, wer ihn aufgeschrieben hat. */
function ShopRow({ item, editing, onToggle }: { item: ShoppingItem; editing: boolean; onToggle: (item: ShoppingItem, e: MouseEvent<HTMLButtonElement>) => void }) {
  const data = useData();
  const { me } = usePeople();
  return (
    <li className={cls('line shop-row', item.done && 'done')}>
      <button className="shop-main" onClick={(e) => onToggle(item, e)} aria-pressed={item.done}>
        <span className="todo-circle">{item.done && <Icon name="haken" size={17} />}</span>
        <b>{item.name}</b>
        {item.qty !== undefined && <span className="shop-qty">{formatShopQty(item.qty, item.unit)}</span>}
        {!editing && <span className={cls('person-dot', item.addedBy === me.id ? 'ich' : 'du')} role="img" aria-label={`von ${data.persons[item.addedBy].name}`} />}
      </button>
      {editing && (
        <button className="line-act quiet" onClick={() => actions.removeShopping(item.id)} aria-label={`${item.name} löschen`}>
          <Icon name="zu" size={20} />
        </button>
      )}
    </li>
  );
}

/** Ansicht „Einkauf“ unter Essen. */
export function Shopping() {
  const data = useData();
  const [text, setText] = useState('');
  const [typing, setTyping] = useState(false);
  const [editing, setEditing] = useState(false);
  const [category, setCategory] = useState<ShopCategory | null>(null);
  const [copied, setCopied] = useState(false);

  const items = alive(data.shopping).sort((a, b) => a.createdAt - b.createdAt);
  const open = items.filter((i) => !i.done);
  const inCart = items.filter((i) => i.done);
  const parsed = parseShoppingInput(text);
  const guessed = text.trim() ? guessCategory(parsed.name) : 'sonstiges';
  const activeCat = category ?? guessed;
  // Die Klassiker helfen am Anfang der Liste und beim Eintippen, sonst stehen sie nur im Weg.
  const onList = new Set(open.map((i) => i.name));
  const basics = open.length < 3 || typing ? BASICS.filter((b) => !onList.has(b)) : [];

  const add = (e?: FormEvent) => {
    e?.preventDefault();
    if (!text.trim()) return;
    actions.addShopping([{ ...parsed, category: activeCat }]);
    setText('');
    setCategory(null);
  };

  const toggle = (item: ShoppingItem, e: MouseEvent<HTMLButtonElement>) => {
    actions.setShoppingDone(item.id, !item.done);
    if (!item.done) {
      heartBurst(e, '✨', 4);
      if (open.length === 1) {
        showLove({ emoji: '🛒', title: 'Alles im Wagen!', text: pickRandom(SHOPPING_DONE), big: true, tone: 'party' });
      }
    }
  };

  const share = async () => {
    const lines = SHOP_CATEGORIES.flatMap((c) => {
      const inCat = open.filter((i) => i.category === c.id);
      if (!inCat.length) return [];
      return [`${c.emoji} ${c.label}`, ...inCat.map((i) => `• ${i.name}${i.qty !== undefined ? ` (${formatShopQty(i.qty, i.unit)})` : ''}`), ''];
    });
    const textOut = `🛒 Unsere Einkaufsliste 💕\n\n${lines.join('\n').trim()}\n\nDanke, Schatz! ❤️`;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Einkaufsliste', text: textOut });
        return;
      }
      await navigator.clipboard.writeText(textOut);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // Teilen abgebrochen
    }
  };

  return (
    <>
      <form className="pill-form" onSubmit={add}>
        <input
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setCategory(null);
          }}
          onFocus={() => setTyping(true)}
          placeholder="Was fehlt noch? Z. B. 2 Avocados"
          aria-label="Artikel hinzufügen"
          enterKeyHint="done"
        />
        <button type="submit" disabled={!text.trim()} aria-label="Hinzufügen">
          <Icon name="plus" />
        </button>
      </form>
      {text.trim() && (
        <div className="chips cat-chips">
          {SHOP_CATEGORIES.map((c) => (
            <button key={c.id} type="button" className={cls('chip', c.id === activeCat && 'active')} onClick={() => setCategory(c.id)}>
              {c.label}
            </button>
          ))}
        </div>
      )}
      {!text.trim() && basics.length > 0 && (
        <div className="chips basics">
          {basics.map((b) => (
            <button key={b} className="chip" onClick={() => actions.addShopping([{ name: b, category: guessCategory(b) }])}>
              {b}
            </button>
          ))}
        </div>
      )}

      {!items.length && (
        <Empty emoji="🧺" title="Die Liste ist leer">
          Tippe oben etwas ein oder füge Zutaten direkt aus einem Rezept hinzu.
        </Empty>
      )}

      {SHOP_CATEGORIES.map((c) => {
        const inCat = open.filter((i) => i.category === c.id);
        if (!inCat.length) return null;
        return (
          <div key={c.id} className="shop-group">
            <h3>{c.label}</h3>
            <ul className="lines">
              {inCat.map((i) => (
                <ShopRow key={i.id} item={i} editing={editing} onToggle={toggle} />
              ))}
            </ul>
          </div>
        );
      })}

      {inCart.length > 0 && (
        <div className="shop-group">
          <div className="list-head">
            <h3>Im Wagen</h3>
            <button className="list-more" onClick={() => actions.clearDoneShopping()}>
              Liste aufräumen
            </button>
          </div>
          <ul className="lines">
            {inCart.map((i) => (
              <ShopRow key={i.id} item={i} editing={editing} onToggle={toggle} />
            ))}
          </ul>
        </div>
      )}

      {items.length > 0 && (
        <div className="btn-row">
          <button className="btn soft" onClick={() => setEditing((e) => !e)}>
            {editing ? 'Fertig' : 'Bearbeiten'}
          </button>
          {open.length > 0 && (
            <button className="btn soft" onClick={share}>
              {copied ? 'Kopiert' : 'Liste schicken'}
            </button>
          )}
        </div>
      )}
    </>
  );
}
