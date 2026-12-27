import type { ExerciseCategory } from '../data/exercises';

/** Strichfigur je Art der Übung: Linien für den Körper, dazu die Mitte vom Kopf. */
const FIGURES: Record<ExerciseCategory, { body: string; head: [number, number] }> = {
  // Kniebeuge mit ausgestreckten Armen
  Kraft: { body: 'M150 36L128 58L164 62L154 83H168M150 38H192', head: [160, 16] },
  // Hampelmann
  Cardio: { body: 'M155 36V56L134 80M155 56L176 80M155 40L126 18M155 40L184 18', head: [155, 15] },
  // Unterarmstütz
  Core: { body: 'M206 38L120 56L34 80M202 42L198 81H232', head: [236, 26] },
  // Laufen
  Ausdauer: { body: 'M166 34L150 56L174 64L166 83M150 56L136 74L112 72M164 36L184 48L200 38M164 36L142 38L130 52', head: [178, 15] },
  // Schneidersitz
  Mobilität: { body: 'M155 38V62M155 40L132 54L120 70M155 40L178 54L190 70M116 82L164 78M194 82L146 78', head: [155, 15] },
};

export function Figure({ category }: { category: ExerciseCategory }) {
  const { body, head } = FIGURES[category];
  return (
    <svg className="figure" viewBox="0 0 310 96" aria-hidden="true">
      <path className="figure-floor" d="M8 90H302" />
      <path d={body} />
      <circle cx={head[0]} cy={head[1]} r={13} />
    </svg>
  );
}
