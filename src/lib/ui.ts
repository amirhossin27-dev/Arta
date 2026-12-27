import { useSyncExternalStore } from 'react';
import type { GameId } from '../games/registry';
import { todayKey } from './date';
import type { DiaryKind, MealType } from './types';

export type Tab = 'heute' | 'sport' | 'essen' | 'liebe' | 'spiele';
export type FoodView = 'heute' | 'rezepte' | 'einkauf';
export type LoveView = 'wir' | 'tagebuch' | 'zyklus';

export type SheetState =
  | { type: 'exercise'; id: string; date?: string; planFirst?: boolean }
  | { type: 'recipe'; id: string; date?: string }
  /** Eigenes Rezept ändern (`id`), aus einem mitgelieferten machen (`from`) oder neu anlegen. */
  | { type: 'recipeEdit'; id?: string; from?: string; date?: string }
  | { type: 'addMeal'; date: string; meal: MealType }
  /** Was zu einer Mahlzeit schon eingetragen ist. */
  | { type: 'meal'; date: string; meal: MealType }
  | { type: 'foodScan'; date: string; meal: MealType }
  | { type: 'sync'; code?: string }
  | { type: 'settings' }
  | { type: 'cheer' }
  /** „Dein Tag“ bzw. der Tag vom Schatz (die zwei Avatare oben rechts). */
  | { type: 'person'; who: 'ich' | 'schatz' }
  /** Der rote Plus-Knopf: alles, was man eintragen kann. */
  | { type: 'plus' }
  | { type: 'note' }
  | { type: 'weekGoal' }
  | { type: 'streak' }
  | { type: 'steps'; date: string }
  | { type: 'health' }
  | { type: 'events' }
  /** Termin ansehen/ändern (`id`) oder neu anlegen; `back`: danach wieder zur Terminliste. */
  | { type: 'event'; id?: string; date?: string; back?: boolean }
  | { type: 'calendar'; back?: boolean }
  | { type: 'gesund'; view?: 'routinen' | 'tipps' }
  /** Foto ansehen; `back`: danach wieder ins Album. */
  | { type: 'photo'; id: string; back?: boolean }
  /** Unter „Wir“: Album, Botschaften, Gutscheine und Date-Ideen. */
  | { type: 'album' }
  | { type: 'notes' }
  | { type: 'coupons' }
  | { type: 'dateIdea' }
  | { type: 'memos' }
  /** Notiz öffnen (`id`) oder neu anlegen (aus `template`); `back`: danach wieder zur Notizliste. */
  | { type: 'memo'; id?: string; template?: string; back?: boolean }
  /** Tagebuch: ein ganzer Monat, `date` ist der ausgewählte Tag. */
  | { type: 'diaryMonth'; date?: string }
  /** Tagebuch-Eintrag ansehen; `back`: danach wieder zum Monat mit diesem Tag. */
  | { type: 'diaryEntry'; id: string; back?: string }
  /** Tagebuch-Eintrag schreiben oder (mit `id`) bearbeiten. */
  | { type: 'diaryEdit'; id?: string; kind?: DiaryKind; date?: string; back?: string }
  | { type: 'game'; id: GameId; join?: string };

interface UIState {
  tab: Tab;
  sheet: SheetState | null;
  sportDate: string;
  foodDate: string;
  foodView: FoodView;
  loveView: LoveView;
}

let state: UIState = { tab: 'heute', sheet: null, sportDate: todayKey(), foodDate: todayKey(), foodView: 'heute', loveView: 'wir' };
const listeners = new Set<() => void>();
/** Welcher Tag gerade „heute“ ist – Sport und Essen starten auf diesem Tag. */
let shownToday = state.sportDate;

function set(changes: Partial<UIState>) {
  state = { ...state, ...changes };
  listeners.forEach((l) => l());
}

export const getUI = () => state;

export function useUI(): UIState {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    () => state,
  );
}

export const nav = {
  setTab(tab: Tab) {
    nav.followToday();
    set({ tab });
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  },
  /** Antippen in der Leiste: „Wir“ beginnt immer auf der Übersicht, nicht im Tagebuch oder Zyklus vom letzten Mal. */
  goTab(tab: Tab) {
    if (tab === 'liebe') set({ loveView: 'wir' });
    nav.setTab(tab);
  },
  /**
   * Ein neuer Tag hat begonnen (auf dem Handy bleibt Arta oft über Nacht offen): Wer bei Sport
   * oder Essen auf „heute“ stand, steht danach wieder auf heute. Ein bewusst gewählter Tag bleibt.
   */
  followToday(today = todayKey()) {
    if (today === shownToday) return;
    const changes: Partial<UIState> = {};
    if (state.sportDate === shownToday) changes.sportDate = today;
    if (state.foodDate === shownToday) changes.foodDate = today;
    shownToday = today;
    if (changes.sportDate || changes.foodDate) set(changes);
  },
  open(sheet: SheetState) {
    set({ sheet });
  },
  close() {
    set({ sheet: null });
  },
  setSportDate(sportDate: string) {
    set({ sportDate });
  },
  setFoodDate(foodDate: string) {
    set({ foodDate });
  },
  setFoodView(foodView: FoodView) {
    set({ foodView });
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  },
  setLoveView(loveView: LoveView) {
    set({ loveView });
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  },
  /** Direkt zu einer Ansicht unter „Essen“ springen, z. B. zur Einkaufsliste. */
  openFood(foodView: FoodView) {
    set({ foodView });
    nav.setTab('essen');
  },
  /** Direkt ins Beziehungstagebuch unter „Wir“ springen. */
  openDiary() {
    set({ loveView: 'tagebuch' });
    nav.setTab('liebe');
  },
  /** Direkt in den Periodenkalender unter „Wir“ springen. */
  openCycle() {
    set({ loveView: 'zyklus' });
    nav.setTab('liebe');
  },
};
