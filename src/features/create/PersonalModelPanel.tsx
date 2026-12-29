import { useState } from 'react';
import { formatMeasurementsList } from '@/features/platform/measurementsHelper';
import { usePlatformStore } from '@/features/platform/platformStore';
import type { CreateGarmentDetails, CreateGarmentType, FabricItem } from '@/features/platform/types';
import { useT } from '@/shared/i18n/i18n';
import { Notice } from '@/shared/ui/ui';
import { generatePhotorealisticLookbook } from './createRenderClient';
import type { BodyType, ViewDirectionIndex } from './ThreeGarmentViewer';

export function PersonalModelPanel({
  garmentType,
  fabric,
  details,
  bodyType,
  heightCm,
  weightKg,
  directionIndex,
  userPrompt,
  onBack,
}: {
  garmentType: CreateGarmentType;
  fabric: FabricItem;
  details: CreateGarmentDetails;
  bodyType: BodyType;
  heightCm: number;
  weightKg: number;
  directionIndex: ViewDirectionIndex;
  userPrompt: string;
  onBack: () => void;
}) {
  const buyerProfile = usePlatformStore((s) => s.buyerProfile);
  const t = useT();

  const [generating, setGenerating] = useState(false);
  const [generatedUrl, setGeneratedUrl] = useState<string | null>(null);
  const [providerLabel, setProviderLabel] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const mList = formatMeasurementsList(buyerProfile.savedMeasurements);
  const measurementsText = mList.map((m) => `${m.label} ${m.value}`).join(', ');

  async function handleGenerate() {
    setGenerating(true);
    setError(null);
    try {
      const res = await generatePhotorealisticLookbook({
        garmentType,
        fabric,
        details,
        bodyType: buyerProfile.gender ?? bodyType,
        heightCm: buyerProfile.savedMeasurements.heightCm ?? heightCm,
        weightKg: buyerProfile.weightKg ?? weightKg,
        measurementsText,
        directionIndex,
        userPrompt,
      });
      if (res.imageDataUrl) {
        setGeneratedUrl(res.imageDataUrl);
        setProviderLabel(res.model || res.provider || 'AI Render');
      } else {
        setError('Генерация временно недоступна. Попробуйте повторить через минуту.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка генерации визуализации.');
    } finally {
      setGenerating(false);
    }
  }

  return (
    <div className="space-y-4 text-xs">
      <div className="flex items-center justify-between border-b border-gray-100 pb-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-brand-500">
            {t('pm_kicker')}
          </p>
          <h2 className="font-display text-2xl font-bold text-ink">{t('pm_title')}</h2>
        </div>
        <button type="button" onClick={onBack} className="text-xs text-gray-600 hover:text-ink">
          {t('back')}
        </button>
      </div>

      <p className="leading-relaxed text-gray-600">{t('pm_desc')}</p>

      {/* Profile parameters strictly used */}
      <div className="border border-gray-200 bg-milk p-3 space-y-1.5">
        <p className="font-semibold text-ink">{t('pm_profile_params')}</p>
        <div className="flex flex-wrap gap-1.5">
          <span className="border border-gray-200 bg-paper px-2 py-0.5">
            {(buyerProfile.gender ?? bodyType) === 'male' ? t('male') : t('female')}
          </span>
          <span className="border border-gray-200 bg-paper px-2 py-0.5">
            {t('height')}: <strong>{buyerProfile.savedMeasurements.heightCm ?? Math.round(heightCm)} {t('cm')}</strong>
          </span>
          <span className="border border-gray-200 bg-paper px-2 py-0.5">
            {t('weight')}: <strong>{buyerProfile.weightKg ?? Math.round(weightKg)} {t('kg')}</strong>
          </span>
          {mList
            .filter((m) => m.label !== 'Рост')
            .map((m) => (
              <span key={m.label} className="border border-gray-200 bg-paper px-2 py-0.5">
                {m.label}: <strong>{m.value}</strong>
              </span>
            ))}
        </div>
        <p className="pt-1 text-[11px] text-gray-500">{t('pm_update_note')}</p>
      </div>

      {error ? <Notice kind="error">{error}</Notice> : null}

      <button
        type="button"
        disabled={generating}
        onClick={() => void handleGenerate()}
        className="w-full bg-brand-500 py-3 text-xs font-semibold uppercase tracking-wider text-paper hover:bg-brand-600 disabled:opacity-50"
      >
        {generating ? t('pm_generating') : generatedUrl ? t('pm_regenerate') : t('pm_generate')}
      </button>

      {generatedUrl ? (
        <div className="space-y-2 border border-gray-200 bg-milk p-3">
          <div className="flex items-center justify-between text-[11px] text-gray-600">
            <span className="font-semibold text-ink">{t('pm_result_title')}</span>
            {providerLabel ? <span>{providerLabel}</span> : null}
          </div>
          <img
            src={generatedUrl}
            alt="Реалистичная примерка SAMMI"
            className="w-full border border-gray-200 bg-paper object-cover"
          />
        </div>
      ) : null}
    </div>
  );
}
