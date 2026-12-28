import { setApiKey } from './foodScan';
import { leaveRoom } from './live';
import { actions } from './store';

/** „Alles löschen“: den eigenen Stand aus dem Live-Raum nehmen und dieses Handy ganz leeren. */
export function resetPhone() {
  void leaveRoom();
  setApiKey('');
  actions.resetAll();
}
