import { useMemo, useState } from 'react';
import type {
  CreateGarmentDetails,
  CreateGarmentType,
  CustomMeasurements,
  FabricItem,
  GarmentInsideSpecs,
  PlacedGarmentDetail,
} from '@/features/platform/types';
import { useI18nStore } from '@/shared/i18n/i18n';
import { generateAtelierTechSketchSvg } from './techSketchGenerator';

const LINING_SWATCHES = ['#F5F2EC', '#18181B', '#6D214F', '#C8A98E', '#1E3A5F', '#2E5A44'];

export function AtelierTechSketchPanel({
  title,
  garmentType,
  fabric,
  details,
  placedDetails,
  measurements,
  bodyType,
  onUpdateInsideSpecs,
  onClose,
}: {
  title: string;
  garmentType: CreateGarmentType;
  fabric: FabricItem;
  details: CreateGarmentDetails;
  placedDetails: PlacedGarmentDetail[];
  measurements?: CustomMeasurements;
  bodyType: 'female' | 'male' | 'neutral';
  onUpdateInsideSpecs: (next: GarmentInsideSpecs) => void;
  onClose: () => void;
}) {
  const lang = useI18nStore((s) => s.lang);
  const [sketchZoom, setSketchZoom] = useState(1);
  const inside = details.insideSpecs ?? {
    liningFabric: 'viscose',
    liningColorHex: '#F5F2EC',
    innerPocket: 'none',
    labelType: 'sammi_standard',
    seamFinish: 'french_luxury',
  };

  const svgMarkup = useMemo(
    () =>
      generateAtelierTechSketchSvg({
        title,
        garmentType,
        fabric,
        details: { ...details, insideSpecs: inside },
        placedDetails,
        measurements,
        bodyType,
      }),
    [title, garmentType, fabric, details, inside, placedDetails, measurements, bodyType],
  );

  const svgDataUrl = useMemo(
    () => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`,
    [svgMarkup],
  );

  function updateField<K extends keyof GarmentInsideSpecs>(key: K, value: GarmentInsideSpecs[K]) {
    onUpdateInsideSpecs({ ...inside, [key]: value });
  }

  return (
    <div className="space-y-4 text-xs">
      <div className="flex items-center justify-between border-b border-gray-100 pb-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-brand-500">
            {lang === 'en' ? 'Atelier Tech Pack' : lang === 'kz' ? 'Ательеге арналған техникалық эскиз' : 'Технический эскиз для ателье'}
          </p>
          <h2 className="font-display text-2xl font-bold text-ink">
            {lang === 'en' ? 'Flat Sketch & Inside Details' : lang === 'kz' ? 'Эскиз және ішкі бөлшектер' : 'Эскиз, изнанка и детали пошива'}
          </h2>
        </div>
        <button type="button" onClick={onClose} className="text-xs text-gray-600 hover:text-ink">
          ✕
        </button>
      </div>

      {/* Interactive Zoomable Technical Flat Sketch (Front / Back / Inside) */}
      <div className="space-y-2 border border-gray-200 bg-milk p-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold text-ink">
            {lang === 'en' ? '3-View Technical Drawing' : lang === 'kz' ? '3 ракурсты сызба (Алды · Арты · Ішкі жағы)' : 'Технический чертёж (Спереди · Сзади · Изнанка)'}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setSketchZoom((z) => Math.max(1, Number((z - 0.3).toFixed(1))))}
              className="border border-gray-300 bg-paper px-2 py-0.5 font-bold hover:border-ink"
              title="Отдалить эскиз"
            >
              −
            </button>
            <span className="min-w-10 text-center text-[11px] font-semibold">{Math.round(sketchZoom * 100)}%</span>
            <button
              type="button"
              onClick={() => setSketchZoom((z) => Math.min(2.5, Number((z + 0.3).toFixed(1))))}
              className="border border-gray-300 bg-paper px-2 py-0.5 font-bold hover:border-ink"
              title="Приблизить эскиз"
            >
              +
            </button>
            <a
              href={svgDataUrl}
              download={`sammi-tech-sketch-${garmentType}.svg`}
              className="ml-1 bg-ink px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-paper hover:bg-brand-500"
            >
              {lang === 'en' ? 'Download SVG' : lang === 'kz' ? 'Эскизді жүктеу' : 'Скачать эскиз'}
            </a>
          </div>
        </div>

        <div className="max-h-72 overflow-auto border border-gray-200 bg-white">
          <img
            src={svgDataUrl}
            alt="Технический эскиз изделия для ателье"
            style={{ width: `${Math.round(sketchZoom * 100)}%`, maxWidth: 'none' }}
            className="block h-auto"
          />
        </div>
      </div>

      {/* Inside / Lining / Inner Pocket / Label / Seam Controls */}
      <div className="space-y-3 border border-gray-200 bg-milk p-3.5">
        <p className="font-semibold text-ink">
          {lang === 'en'
            ? 'Inside Construction (Lining, Inner Pocket & Label)'
            : lang === 'kz'
              ? 'Ішкі өңдеу (астар, ішкі қалта, бирка)'
              : 'Изнаночная сторона и внутренние детали для ателье'}
        </p>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1">
            <span className="font-medium text-gray-700">Ткань подкладки / изнанки</span>
            <select
              value={inside.liningFabric ?? 'viscose'}
              onChange={(e) => updateField('liningFabric', e.target.value as GarmentInsideSpecs['liningFabric'])}
              className="w-full border border-gray-200 bg-paper px-2.5 py-2 text-xs"
            >
              <option value="none">Без подкладки</option>
              <option value="viscose">Вискозная подкладка</option>
              <option value="silk_satin">Шёлковый атлас (премиум)</option>
              <option value="cotton_batiste">Хлопковый батист</option>
              <option value="fleece_warm">Тёплый флис / утеплитель</option>
              <option value="contrast_custom">Другая контрастная ткань</option>
            </select>
          </label>

          <label className="space-y-1">
            <span className="font-medium text-gray-700">Внутренние карманы</span>
            <select
              value={inside.innerPocket ?? 'none'}
              onChange={(e) => updateField('innerPocket', e.target.value as GarmentInsideSpecs['innerPocket'])}
              className="w-full border border-gray-200 bg-paper px-2.5 py-2 text-xs"
            >
              <option value="none">Без внутренних карманов</option>
              <option value="chest_button">1 нагрудный на пуговице</option>
              <option value="chest_zip">1 потайной на молнии</option>
              <option value="double_hidden">2 внутренних (слева + справа)</option>
            </select>
          </label>

          <label className="space-y-1">
            <span className="font-medium text-gray-700">Бирка / этикетка</span>
            <select
              value={inside.labelType ?? 'sammi_standard'}
              onChange={(e) => updateField('labelType', e.target.value as GarmentInsideSpecs['labelType'])}
              className="w-full border border-gray-200 bg-paper px-2.5 py-2 text-xs"
            >
              <option value="sammi_standard">Фирменная бирка SAMMI</option>
              <option value="custom_name">Персональная именная бирка</option>
              <option value="care_side_only">Только составник в боковом шве</option>
              <option value="none">Без бирки</option>
            </select>
          </label>

          <label className="space-y-1">
            <span className="font-medium text-gray-700">Обработка внутренних швов</span>
            <select
              value={inside.seamFinish ?? 'french_luxury'}
              onChange={(e) => updateField('seamFinish', e.target.value as GarmentInsideSpecs['seamFinish'])}
              className="w-full border border-gray-200 bg-paper px-2.5 py-2 text-xs"
            >
              <option value="french_luxury">Французский закрытый шов</option>
              <option value="bias_bound">Окантовка косой бейкой</option>
              <option value="overlock_topstitch">Оверлок + отстрочка</option>
            </select>
          </label>
        </div>

        {inside.liningFabric && inside.liningFabric !== 'none' ? (
          <div className="space-y-1.5">
            <span className="block font-medium text-gray-700">Цвет ткани изнанки / подкладки</span>
            <div className="flex flex-wrap items-center gap-2">
              {LINING_SWATCHES.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => updateField('liningColorHex', hex)}
                  className={`h-6 w-6 rounded-full border-2 ${inside.liningColorHex === hex ? 'border-brand-500 scale-110' : 'border-gray-300'}`}
                  style={{ backgroundColor: hex }}
                  aria-label={`Цвет подкладки ${hex}`}
                />
              ))}
              <input
                value={inside.liningNotes ?? ''}
                onChange={(e) => updateField('liningNotes', e.target.value)}
                placeholder="Уточнение по изнаночной ткани (напр. изумрудный шёлк)"
                className="min-w-[180px] flex-1 border border-gray-200 bg-paper px-2.5 py-1.5 text-xs"
              />
            </div>
          </div>
        ) : null}

        {inside.labelType === 'custom_name' ? (
          <label className="block space-y-1">
            <span className="font-medium text-gray-700">Текст на именной бирке</span>
            <input
              maxLength={24}
              value={inside.labelCustomText ?? ''}
              onChange={(e) => updateField('labelCustomText', e.target.value)}
              placeholder="Например: Made for Symbat"
              className="w-full border border-gray-200 bg-paper px-2.5 py-2 text-xs"
            />
          </label>
        ) : null}

        <p className="text-[11px] text-gray-600">
          Этот технический эскиз и все параметры изнанки (подкладка, внутренний карман, бирка, обработка швов) автоматически прикрепляются к заявке в ателье.
        </p>
      </div>
    </div>
  );
}
