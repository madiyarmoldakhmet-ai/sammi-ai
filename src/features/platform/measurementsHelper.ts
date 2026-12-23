import type { CustomMeasurements, SizeSelection } from './types';

export interface MeasurementFieldDef {
  key: keyof CustomMeasurements;
  label: string;
  shortLabel: string;
  placeholder: string;
  requiredForTailoring?: boolean;
  hint: string;
}

export const TAILORING_MEASUREMENT_FIELDS: readonly MeasurementFieldDef[] = [
  {
    key: 'heightCm',
    label: 'Рост (см)',
    shortLabel: 'Рост',
    placeholder: '168',
    requiredForTailoring: true,
    hint: 'Без обуви от макушки до пола',
  },
  {
    key: 'chestCm',
    label: 'Обхват груди (см)',
    shortLabel: 'Грудь',
    placeholder: '88',
    requiredForTailoring: true,
    hint: 'По самым выступающим точкам груди',
  },
  {
    key: 'waistCm',
    label: 'Обхват талии (см)',
    shortLabel: 'Талия',
    placeholder: '66',
    requiredForTailoring: true,
    hint: 'По самому узкому месту талии',
  },
  {
    key: 'hipsCm',
    label: 'Обхват бёдер (см)',
    shortLabel: 'Бёдра',
    placeholder: '94',
    requiredForTailoring: true,
    hint: 'По самым выступающим точкам ягодиц',
  },
  {
    key: 'shoulderWidthCm',
    label: 'Ширина плеч (см)',
    shortLabel: 'Плечи',
    placeholder: '40',
    hint: 'От крайней точки одного плеча до другого',
  },
  {
    key: 'sleeveLengthCm',
    label: 'Длина рукава (см)',
    shortLabel: 'Рукав',
    placeholder: '60',
    hint: 'От плечевой точки до запястья',
  },
  {
    key: 'garmentLengthCm',
    label: 'Длина изделия (см)',
    shortLabel: 'Длина',
    placeholder: '105',
    hint: 'Желаемая длина от плеча или талии',
  },
  {
    key: 'inseamCm',
    label: 'Длина ноги / шаговый шов (см)',
    shortLabel: 'Нога',
    placeholder: '78',
    hint: 'Для брюк и джинсов — по внутренней стороне ноги',
  },
];

export function countFilledMeasurements(m: CustomMeasurements | undefined | null): number {
  if (!m) return 0;
  return TAILORING_MEASUREMENT_FIELDS.filter((f) => {
    const val = m[f.key];
    return typeof val === 'number' && Number.isFinite(val) && val > 0;
  }).length;
}

export function getMissingCoreMeasurements(m: CustomMeasurements | undefined | null): string[] {
  const missing: string[] = [];
  for (const f of TAILORING_MEASUREMENT_FIELDS) {
    if (!f.requiredForTailoring) continue;
    const val = m?.[f.key];
    if (typeof val !== 'number' || !Number.isFinite(val) || val < 30 || val > 250) {
      missing.push(f.shortLabel);
    }
  }
  return missing;
}

export function formatMeasurementsList(m: CustomMeasurements | undefined | null): Array<{ label: string; value: string }> {
  if (!m) return [];
  const out: Array<{ label: string; value: string }> = [];
  for (const f of TAILORING_MEASUREMENT_FIELDS) {
    const val = m[f.key];
    if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
      out.push({ label: f.shortLabel, value: `${val} см` });
    }
  }
  return out;
}

export function formatSizingSummary(sizing: SizeSelection): string {
  if (sizing.mode === 'custom') {
    const list = formatMeasurementsList(sizing.custom);
    if (list.length === 0) return 'Точные мерки не заполнены';
    return list.map((x) => `${x.label}: ${x.value}`).join(' · ');
  }
  if (sizing.mode === 'standard') {
    return `Стандартный: ${sizing.standardSize}`;
  }
  return 'Мерки не указаны — уточнить с клиентом';
}
