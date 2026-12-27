import type { MouseEvent } from 'react';
import { isLive } from './live';
import { heartBurst, showLove } from './love';
import { actions } from './store';

/** Ein Herz an den Schatz – mit aufsteigenden Herzchen an der Stelle, an der getippt wurde. */
export function sendHeartWithLove(e: MouseEvent, partnerName: string) {
  heartBurst(e, '❤️', 10);
  const count = actions.sendHeart();
  if (count === 1) {
    showLove({ emoji: '❤️', title: 'Herz verschickt!', text: `${partnerName} bekommt es ${isLive() ? 'sofort' : 'beim nächsten Sync'}.`, tone: 'love' });
  } else if (count % 10 === 0) {
    showLove({ emoji: '🍭', title: `${count} Herzen heute!`, text: 'Ihr seid zuckersüß. 💕', tone: 'love' });
  }
}
