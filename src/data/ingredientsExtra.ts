import type { ShopCategory } from '../lib/types';
import type { Diet } from './ingredients';

/**
 * Zutaten, die in den mitgelieferten Rezepten nicht vorkommen, die man für eigene aber oft braucht –
 * vor allem zum Backen. Nährwerte pro 100 g bzw. 100 ml (gerundete Durchschnittswerte).
 */
export interface ExtraIngredient {
  id: string;
  name: string;
  category: ShopCategory;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  /** Gramm pro Einheit. */
  units?: Record<string, number>;
  /** Damit startet die Zutat im Rezept (Menge für 2 Portionen); ohne Angabe „nach Geschmack“. */
  start?: [qty: number, unit: string];
  ml?: boolean;
  pantry?: boolean;
  diet?: Diet;
  alias?: string;
}

export const EXTRA_INGREDIENTS: ExtraIngredient[] = [
  { id: 'weizenmehl', name: 'Weizenmehl', category: 'vorrat', kcal: 340, protein: 10, carbs: 72, fat: 1, units: { EL: 10 }, start: [200, 'g'], alias: 'Mehl Type 405 550' },
  { id: 'dinkelmehl-hell', name: 'Dinkelmehl (hell)', category: 'vorrat', kcal: 345, protein: 12, carbs: 69, fat: 1.5, units: { EL: 10 }, start: [200, 'g'], alias: 'Mehl Type 630' },
  { id: 'staerke', name: 'Speisestärke', category: 'vorrat', kcal: 345, protein: 0.5, carbs: 85, fat: 0.1, units: { EL: 10, TL: 3 }, start: [1, 'EL'], alias: 'Maisstärke Mondamin' },
  { id: 'griess', name: 'Weichweizengrieß', category: 'vorrat', kcal: 345, protein: 10, carbs: 71, fat: 1, units: { EL: 12 }, start: [80, 'g'], alias: 'Griess Hartweizengrieß' },
  { id: 'paniermehl', name: 'Paniermehl', category: 'vorrat', kcal: 355, protein: 11, carbs: 72, fat: 2, units: { EL: 10 }, start: [4, 'EL'], alias: 'Semmelbrösel Panko' },
  { id: 'puderzucker', name: 'Puderzucker', category: 'vorrat', kcal: 400, protein: 0, carbs: 100, fat: 0, units: { EL: 10 }, start: [2, 'EL'] },
  { id: 'brauner-zucker', name: 'Brauner Zucker', category: 'vorrat', kcal: 390, protein: 0, carbs: 97, fat: 0, units: { EL: 12, TL: 4 }, start: [2, 'EL'], alias: 'Rohrzucker' },
  { id: 'vanillezucker', name: 'Vanillezucker', category: 'vorrat', kcal: 400, protein: 0, carbs: 99, fat: 0, units: { Päckchen: 8, TL: 4 }, start: [1, 'Päckchen'] },
  { id: 'trockenhefe', name: 'Trockenhefe', category: 'vorrat', kcal: 325, protein: 40, carbs: 25, fat: 6, units: { Päckchen: 7, TL: 3 }, start: [1, 'Päckchen'], alias: 'Hefe' },
  { id: 'frischhefe', name: 'Frische Hefe', category: 'kuehl', kcal: 105, protein: 13, carbs: 9, fat: 1.5, units: { Würfel: 42 }, start: [0.5, 'Würfel'] },
  { id: 'natron', name: 'Natron', category: 'vorrat', kcal: 0, protein: 0, carbs: 0, fat: 0, units: { TL: 4 }, start: [0.5, 'TL'], pantry: true },
  { id: 'blaetterteig', name: 'Blätterteig (Kühlregal)', category: 'kuehl', kcal: 375, protein: 5.5, carbs: 33, fat: 24.5, units: { Rolle: 270 }, start: [1, 'Rolle'] },
  { id: 'buttermilch', name: 'Buttermilch', category: 'kuehl', kcal: 37, protein: 3.4, carbs: 4, fat: 0.5, ml: true, start: [250, 'ml'], diet: 'vegetarisch' },
  { id: 'kochsahne', name: 'Kochsahne (15 %)', category: 'kuehl', kcal: 165, protein: 3, carbs: 4.5, fat: 15, units: { EL: 15, Becher: 200 }, start: [1, 'Becher'], diet: 'vegetarisch', alias: 'Cremefine Sahne' },
  { id: 'mascarpone', name: 'Mascarpone', category: 'kuehl', kcal: 385, protein: 4.5, carbs: 4, fat: 39, units: { EL: 20, Becher: 250 }, start: [125, 'g'], diet: 'vegetarisch' },
  { id: 'butterschmalz', name: 'Butterschmalz / Ghee', category: 'vorrat', kcal: 890, protein: 0, carbs: 0, fat: 99, units: { EL: 12, TL: 4 }, start: [1, 'EL'], pantry: true, diet: 'vegetarisch' },
  { id: 'kokosoel', name: 'Kokosöl', category: 'vorrat', kcal: 890, protein: 0, carbs: 0, fat: 99, units: { EL: 10, TL: 4 }, start: [1, 'EL'], pantry: true },
  { id: 'speckwuerfel', name: 'Speckwürfel', category: 'fleisch', kcal: 300, protein: 17, carbs: 1, fat: 25.5, start: [100, 'g'], diet: 'fleisch', alias: 'Speck Bacon Schinkenwürfel' },
  { id: 'rindergulasch', name: 'Rindergulasch (roh)', category: 'fleisch', kcal: 145, protein: 21, carbs: 0, fat: 6.5, start: [400, 'g'], diet: 'fleisch', alias: 'Rindfleisch Schmorfleisch' },
  { id: 'tomaten-getrocknet', name: 'Getrocknete Tomaten (in Öl)', category: 'vorrat', kcal: 215, protein: 5, carbs: 13, fat: 14, units: { Stück: 8 }, start: [6, 'Stück'] },
  { id: 'kapern', name: 'Kapern', category: 'vorrat', kcal: 25, protein: 2, carbs: 2, fat: 1, units: { EL: 10, TL: 4 }, start: [1, 'EL'] },
  { id: 'essig', name: 'Essig', category: 'vorrat', kcal: 20, protein: 0, carbs: 0.6, fat: 0, units: { EL: 15, TL: 5 }, start: [1, 'EL'], pantry: true, alias: 'Weißweinessig Apfelessig Kräuteressig' },
  { id: 'fischsauce', name: 'Fischsauce', category: 'vorrat', kcal: 40, protein: 8, carbs: 2, fat: 0, units: { EL: 15, TL: 5 }, start: [1, 'EL'], diet: 'fisch' },
  { id: 'paprikapulver', name: 'Paprikapulver', category: 'vorrat', kcal: 0, protein: 0, carbs: 0, fat: 0, units: { TL: 2 }, pantry: true, alias: 'edelsüß rosenscharf Gewürz' },
  { id: 'kreuzkuemmel', name: 'Kreuzkümmel', category: 'vorrat', kcal: 0, protein: 0, carbs: 0, fat: 0, units: { TL: 2 }, pantry: true, alias: 'Cumin Gewürz' },
  { id: 'kurkuma', name: 'Kurkuma', category: 'vorrat', kcal: 0, protein: 0, carbs: 0, fat: 0, units: { TL: 2 }, pantry: true, alias: 'Gewürz' },
  { id: 'safran', name: 'Safran', category: 'vorrat', kcal: 0, protein: 0, carbs: 0, fat: 0, units: { TL: 1 }, pantry: true, alias: 'Gewürz' },
  { id: 'kraeuter-getrocknet', name: 'Getrocknete Kräuter', category: 'vorrat', kcal: 0, protein: 0, carbs: 0, fat: 0, units: { TL: 1 }, pantry: true, alias: 'Oregano Thymian Rosmarin Basilikum Italienische Kräuter der Provence Majoran' },
  { id: 'wasser', name: 'Wasser', category: 'getraenke', kcal: 0, protein: 0, carbs: 0, fat: 0, ml: true, units: { EL: 15, Tasse: 200 }, start: [200, 'ml'], pantry: true },
];
