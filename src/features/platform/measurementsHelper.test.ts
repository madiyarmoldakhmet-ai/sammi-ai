import { describe, expect, it } from 'vitest';
import {
  countFilledMeasurements,
  formatMeasurementsList,
  formatSizingSummary,
  getMissingCoreMeasurements,
} from './measurementsHelper';

describe('measurementsHelper (exact CREATE tailoring measurements)', () => {
  it('flags missing core tailoring measurements (Рост, Грудь, Талия, Бёдра)', () => {
    expect(getMissingCoreMeasurements({})).toEqual(['Рост', 'Грудь', 'Талия', 'Бёдра']);
    expect(getMissingCoreMeasurements({ heightCm: 168, chestCm: 88 })).toEqual(['Талия', 'Бёдра']);
    expect(
      getMissingCoreMeasurements({ heightCm: 168, chestCm: 88, waistCm: 64, hipsCm: 94 }),
    ).toEqual([]);
  });

  it('counts and formats exact measurements cleanly in cm', () => {
    const m = { heightCm: 170, chestCm: 90, waistCm: 66, hipsCm: 96, sleeveLengthCm: 61 };
    expect(countFilledMeasurements(m)).toBe(5);
    expect(formatMeasurementsList(m)).toEqual([
      { label: 'Рост', value: '170 см' },
      { label: 'Грудь', value: '90 см' },
      { label: 'Талия', value: '66 см' },
      { label: 'Бёдра', value: '96 см' },
      { label: 'Рукав', value: '61 см' },
    ]);
    expect(formatSizingSummary({ mode: 'custom', custom: m })).toContain('Талия: 66 см');
    expect(formatSizingSummary({ mode: 'standard', standardSize: 'M' })).toBe('Стандартный: M');
  });
});
