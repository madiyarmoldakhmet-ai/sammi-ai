import { describe, expect, it } from 'vitest';
import { DEFAULT_GARMENT_DETAILS } from './promptParser';
import { generateAtelierTechSketchSvg } from './techSketchGenerator';
import type { FabricItem } from '@/features/platform/types';

const SAMPLE_FABRIC: FabricItem = {
  id: 'fab-test-burgundy',
  name: 'Плотный хлопок Бордо',
  shadeName: 'Бордовый',
  colorFamily: 'red',
  colorFamilyLabel: 'Красный',
  hex: '#6B1D2A',
  secondaryHex: '#4A121C',
  materialType: 'Хлопок',
  composition: '100% хлопок',
  weightGsm: 280,
  texturePattern: 'plain',
  notes: 'Деликатная стирка',
  priceDeltaKzt: 0,
  active: true,
};

describe('generateAtelierTechSketchSvg', () => {
  it('renders 3-view technical sketch (front, back, inside) with lining, inner pocket, and custom label', () => {
    const svg = generateAtelierTechSketchSvg({
      garmentType: 'coat',
      title: 'Пальто с шёлковой подкладкой',
      fabric: SAMPLE_FABRIC,
      details: {
        ...DEFAULT_GARMENT_DETAILS.coat,
        laceZones: ['sleeves', 'hem'],
        insideSpecs: {
          liningFabric: 'silk_satin',
          liningColorHex: '#D8B4C8',
          innerPocket: 'chest_zip',
          labelType: 'custom_name',
          labelCustomText: 'SYMBAT ATELIER',
          seamFinish: 'french_luxury',
        },
      },
      measurements: { heightCm: 168, chestCm: 88, waistCm: 66, hipsCm: 94 },
    });

    expect(svg).toContain('<svg');
    expect(svg).toContain('ВИД СПЕРЕДИ (0°)');
    expect(svg).toContain('ВИД СЗАДИ (180°)');
    expect(svg).toContain('ИЗНАНКА / ПОДКЛАДКА');
    expect(svg).toContain('#D8B4C8');
    expect(svg).toContain('SYMBAT ATELIER');
    expect(svg).toContain('168');
  });

  it('renders Wrap skort with front wrap panel and back shorts view', () => {
    const svg = generateAtelierTechSketchSvg({
      garmentType: 'skirt',
      title: 'Юбка-шорты с запахом',
      fabric: SAMPLE_FABRIC,
      details: {
        ...DEFAULT_GARMENT_DETAILS.skirt,
        styleId: 'wrap-skort',
        styleName: 'Wrap skort',
      },
    });

    expect(svg).toContain('ВИД СПЕРЕДИ (0°)');
    expect(svg).toContain('ВИД СЗАДИ (180°)');
    expect(svg).toContain('Юбка-шорты с запахом');
  });
});
