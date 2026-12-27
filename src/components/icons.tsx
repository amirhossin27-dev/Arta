/** Linien-Symbole (24 × 24). Emojis bleiben für Avatare, Stimmungen und Gerichte. */
const PATHS = {
  heute: 'M9 6a6 6 0 1 0 0 12A6 6 0 0 0 9 6ZM15 6a6 6 0 1 0 0 12A6 6 0 0 0 15 6Z',
  sport: 'M4 9v6M7 6.5v11M17 6.5v11M20 9v6M7 12h10',
  essen: 'M3.5 11.5h17a8.5 8.5 0 0 1-5.5 7.9V20.5H9v-1.1a8.5 8.5 0 0 1-5.5-7.9ZM9 8q-1.5-2 0-4M14 8q-1.5-2 0-4',
  herz: 'M12 20S3.5 15 3.5 9A4.5 4.5 0 0 1 12 6.8 4.5 4.5 0 0 1 20.5 9C20.5 15 12 20 12 20Z',
  spiele: 'M7 4h10a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3ZM8.5 8.5h.01M15.5 8.5h.01M12 12h.01M8.5 15.5h.01M15.5 15.5h.01',
  plus: 'M12 5v14M5 12h14',
  haken: 'M5 12.5l4.5 4.5L19 7.5',
  zu: 'M6 6l12 12M18 6L6 18',
  weiter: 'M9.5 5.5L16 12l-6.5 6.5',
  buch: 'M5 5.5A2.5 2.5 0 0 1 7.5 3H19v15H7.5A2.5 2.5 0 0 0 5 20.5ZM5 20.5A2.5 2.5 0 0 0 7.5 21H19v-3M9 7.5h6',
  kalender: 'M5 6h14a1.5 1.5 0 0 1 1.5 1.5v11A1.5 1.5 0 0 1 19 20H5a1.5 1.5 0 0 1-1.5-1.5v-11A1.5 1.5 0 0 1 5 6ZM3.5 10.5h17M8 3.5V7M16 3.5V7',
  zettel: 'M5 4h14v10l-6 6H5ZM19 14h-6v6M8.5 8.5h7M8.5 12h3.5',
  kamera: 'M4 8h3.5L9 5.5h6L16.5 8H20a1 1 0 0 1 1 1v9.5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1ZM12 16.5a3.2 3.2 0 1 0 0-6.5 3.2 3.2 0 0 0 0 6.5Z',
  wagen: 'M3 4.5h2.5l2.3 11h10l2-8H6.3M9.5 19.5h.01M16.5 19.5h.01',
  brief: 'M4 6h16v12.5H4ZM4 7l8 6.5L20 7',
  ticket: 'M3.5 7h17v3.5a1.7 1.7 0 0 0 0 3.3V17h-17v-3.2a1.7 1.7 0 0 0 0-3.3ZM14 7v2M14 11v2M14 15v2',
  blume: 'M12 12a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM12 12v9M12 18c-3.5 0-5.5-1.5-6-4 3 0 5 1 6 4ZM12 18c3.5 0 5.5-1.5 6-4-3 0-5 1-6 4Z',
  bild: 'M5 4.5h14A1.5 1.5 0 0 1 20.5 6v12a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 18V6A1.5 1.5 0 0 1 5 4.5ZM3.5 16l5-5 4 4 2.5-2.5 5.5 5M15.5 9h.01',
  senden: 'M12 19V5M5.5 11.5L12 5l6.5 6.5',
  zurueck: 'M14.5 5.5L8 12l6.5 6.5',
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 24, filled }: { name: IconName; size?: number; filled?: boolean }) {
  return (
    <svg className={filled ? 'icon filled' : 'icon'} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
