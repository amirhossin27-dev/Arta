import { diffDays, nextAnniversary } from './date';

/** Runde Tage, auf die ihr euch freuen könnt. */
const MILESTONES = [100, 200, 365, 500, 730, 1000, 1500, 2000, 2500, 3000, 3650, 5000, 7500, 10_000];

export interface Together {
  days: number;
  /** Was als Nächstes kommt: der Jahrestag oder ein runder Tag, je nachdem, was näher ist. */
  next: string;
  /** Das andere von beiden, für die Einzelheiten. */
  later?: string;
}

const inDays = (n: number) => (n === 1 ? 'morgen' : `in ${n} Tagen`);

/** Wie lange ihr zusammen seid. Ohne Datum (oder mit einem in der Zukunft) gibt es nichts zu zählen. */
export function together(anniversary: string | undefined, today: string): Together | undefined {
  if (!anniversary) return undefined;
  const days = diffDays(anniversary, today);
  if (days < 0) return undefined;
  const year = nextAnniversary(anniversary, today);
  const milestone = MILESTONES.find((m) => m >= days && m > 0);
  if (year.inDays === 0 && year.years > 0) return { days, next: `Heute ist euer ${year.years}. Jahrestag!` };
  if (milestone === days) return { days, next: 'Heute ist ein runder Tag!', later: `${year.years}. Jahrestag ${inDays(year.inDays)}` };
  // Am ersten Tag ist der „nächste Jahrestag“ laut Kalender heute, gefeiert wird er erst in einem Jahr.
  const dates = [
    ...(year.years > 0 ? [{ n: year.inDays, text: `${year.years}. Jahrestag` }] : []),
    ...(milestone ? [{ n: milestone - days, text: `Tag ${milestone.toLocaleString('de-DE')}` }] : []),
  ].sort((a, b) => a.n - b.n);
  const [first, second] = dates.map((d) => `${d.text} ${inDays(d.n)}`);
  return { days, next: first ?? 'und jeder Tag zählt', later: second };
}
