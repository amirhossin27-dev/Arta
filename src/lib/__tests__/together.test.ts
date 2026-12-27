import { describe, expect, it } from 'vitest';
import { together } from '../together';

describe('Tage zusammen', () => {
  it('nennt zuerst, was näher ist: Jahrestag oder runder Tag', () => {
    expect(together('2023-05-15', '2026-12-27')).toEqual({ days: 1322, next: '4. Jahrestag in 139 Tagen', later: 'Tag 1.500 in 178 Tagen' });
    expect(together('2024-04-10', '2026-12-27')).toEqual({ days: 991, next: 'Tag 1.000 in 9 Tagen', later: '3. Jahrestag in 104 Tagen' });
  });

  it('feiert den Jahrestag und runde Tage', () => {
    expect(together('2023-12-27', '2026-12-27')?.next).toBe('Heute ist euer 3. Jahrestag!');
    expect(together('2024-04-01', '2026-12-27')).toEqual({ days: 1000, next: 'Heute ist ein runder Tag!', later: '3. Jahrestag in 95 Tagen' });
  });

  it('sagt morgen statt in 1 Tagen', () => {
    expect(together('2023-12-28', '2026-12-27')?.next).toBe('3. Jahrestag morgen');
  });

  it('zählt am ersten Tag auf den ersten runden Tag', () => {
    expect(together('2026-12-27', '2026-12-27')).toEqual({ days: 0, next: 'Tag 100 in 100 Tagen', later: undefined });
  });

  it('zählt nichts ohne Datum oder mit einem Datum in der Zukunft', () => {
    expect(together(undefined, '2026-12-27')).toBeUndefined();
    expect(together('2027-01-01', '2026-12-27')).toBeUndefined();
  });
});
