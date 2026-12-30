import { useEffect, useMemo, useState } from 'react';
import { usePlatformStore } from '@/features/platform/platformStore';
import type {
  CreateGarmentDetails,
  CreateGarmentType,
  CustomMeasurements,
  FabricItem,
  PlacedGarmentDetail,
} from '@/features/platform/types';
import { useI18nStore, useT } from '@/shared/i18n/i18n';
import { Notice } from '@/shared/ui/ui';
import { computeClientDesignSeed, generatePhotorealisticLookbook } from './createRenderClient';
import { getDetailShortLabel } from './detailMeshes';
import type { BodyType, ViewDirectionIndex } from './ThreeGarmentViewer';

const ANGLES: Array<{ dir: ViewDirectionIndex; key: string }> = [
  { dir: 0, key: 'create_dir_0' },
  { dir: 1, key: 'create_dir_1' },
  { dir: 2, key: 'create_dir_2' },
  { dir: 3, key: 'create_dir_3' },
];

const EXTRA_MEASURE_KEYS: Array<{ field: keyof CustomMeasurements; i18nKey: string }> = [
  { field: 'chestCm', i18nKey: 'chest' },
  { field: 'waistCm', i18nKey: 'waist' },
  { field: 'hipsCm', i18nKey: 'hips' },
  { field: 'shoulderWidthCm', i18nKey: 'shoulders' },
  { field: 'sleeveLengthCm', i18nKey: 'sleeve_len' },
  { field: 'garmentLengthCm', i18nKey: 'garment_len' },
  { field: 'inseamCm', i18nKey: 'inseam' },
];

export function PersonalModelPanel({
  garmentType,
  fabric,
  details,
  placedDetails = [],
  bodyType,
  heightCm,
  weightKg,
  userPrompt,
  referenceImageUrl,
  captureAngleSnapshot,
  onBack,
}: {
  garmentType: CreateGarmentType;
  fabric: FabricItem;
  details: CreateGarmentDetails;
  placedDetails?: PlacedGarmentDetail[];
  bodyType: BodyType;
  heightCm: number;
  weightKg: number;
  directionIndex: ViewDirectionIndex;
  userPrompt: string;
  referenceImageUrl?: string | null;
  captureAngleSnapshot?: (dir: ViewDirectionIndex) => string | null;
  onBack: () => void;
}) {
  const buyerProfile = usePlatformStore((s) => s.buyerProfile);
  const t = useT();
  const lang = useI18nStore((s) => s.lang);

  const [generatingAll, setGeneratingAll] = useState(false);
  const [activeAngleIdx, setActiveAngleIdx] = useState<ViewDirectionIndex | null>(null);
  const [photos, setPhotos] = useState<Partial<Record<ViewDirectionIndex, string>>>({});
  const [providerLabel, setProviderLabel] = useState<string | null>(null);
  const [selectedZoom, setSelectedZoom] = useState<ViewDirectionIndex | null>(null);
  const [error, setError] = useState<string | null>(null);

  const designSeed = useMemo(
    () => computeClientDesignSeed({ garmentType, fabric, details, placedDetails }),
    [garmentType, fabric, details, placedDetails],
  );

  // Clear previous garment's rendered shots whenever the user switches garment, fabric, or details
  useEffect(() => {
    setPhotos({});
    setSelectedZoom(null);
    setError(null);
  }, [designSeed]);

  const extraMeasurements = EXTRA_MEASURE_KEYS.filter(
    (m) => typeof buyerProfile.savedMeasurements[m.field] === 'number',
  );
  const measurementsText = extraMeasurements
    .map((m) => `${m.i18nKey} ${buyerProfile.savedMeasurements[m.field]}cm`)
    .join(', ');
  const readyCount = ANGLES.filter((a) => Boolean(photos[a.dir])).length;

  async function renderSingleAngle(dir: ViewDirectionIndex) {
    setActiveAngleIdx(dir);
    setError(null);
    try {
      const snapshot = captureAngleSnapshot?.(dir) ?? null;
      const res = await generatePhotorealisticLookbook({
        garmentType,
        fabric,
        details,
        placedDetails,
        bodyType: buyerProfile.gender ?? bodyType,
        heightCm: buyerProfile.savedMeasurements.heightCm ?? heightCm,
        weightKg: buyerProfile.weightKg ?? weightKg,
        measurementsText,
        directionIndex: dir,
        userPrompt,
        garmentSnapshotDataUrl: snapshot,
        referenceImageDataUrl: referenceImageUrl,
        seed: designSeed,
      });
      if (res.imageDataUrl) {
        setPhotos((prev) => ({ ...prev, [dir]: res.imageDataUrl }));
        setProviderLabel(res.model || res.provider || 'AI Render');
      } else {
        setError(t('pm_studio_busy'));
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      setError(msg === 'STUDIO_OVERLOADED' || !msg ? t('pm_studio_busy') : msg);
    } finally {
      setActiveAngleIdx(null);
    }
  }

  async function handleGenerateAll4() {
    setGeneratingAll(true);
    setError(null);
    for (let i = 0; i < ANGLES.length; i++) {
      const angle = ANGLES[i]!;
      if (i > 0) {
        // Gentle pacing between angles prevents ZeroGPU burst throttling
        await new Promise((r) => setTimeout(r, 1500));
      }
      setActiveAngleIdx(angle.dir);
      try {
        const snapshot = captureAngleSnapshot?.(angle.dir) ?? null;
        const res = await generatePhotorealisticLookbook({
          garmentType,
          fabric,
          details,
          placedDetails,
          bodyType: buyerProfile.gender ?? bodyType,
          heightCm: buyerProfile.savedMeasurements.heightCm ?? heightCm,
          weightKg: buyerProfile.weightKg ?? weightKg,
          measurementsText,
          directionIndex: angle.dir,
          userPrompt,
          garmentSnapshotDataUrl: snapshot,
          referenceImageDataUrl: referenceImageUrl,
          seed: designSeed,
        });
        if (res.imageDataUrl) {
          setPhotos((prev) => ({ ...prev, [angle.dir]: res.imageDataUrl }));
          setProviderLabel(res.model || res.provider || 'AI Render');
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        setError(msg === 'STUDIO_OVERLOADED' || !msg ? t('pm_studio_busy') : msg);
      }
    }
    setActiveAngleIdx(null);
    setGeneratingAll(false);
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

      {/* Profile parameters & placed 3D details strictly included in generation */}
      <div className="border border-gray-200 bg-milk p-3 space-y-2">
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
          {extraMeasurements.map((m) => (
            <span key={m.field} className="border border-gray-200 bg-paper px-2 py-0.5">
              {t(m.i18nKey)}: <strong>{buyerProfile.savedMeasurements[m.field]} {t('cm')}</strong>
            </span>
          ))}
        </div>

        {placedDetails.length > 0 ? (
          <div className="border-t border-gray-200 pt-2">
            <p className="font-semibold text-ink">
              {t('create_details')} ({placedDetails.length}):
            </p>
            <div className="mt-1 flex flex-wrap gap-1">
              {placedDetails.map((d) => (
                <span key={d.id} className="inline-flex items-center gap-1 border border-brand-500/30 bg-brand-50 px-2 py-0.5 text-[10px] font-medium text-brand-700">
                  {d.colorHex ? (
                    <span className="h-2 w-2 rounded-full border border-gray-300" style={{ backgroundColor: d.colorHex }} />
                  ) : null}
                  {getDetailShortLabel(d.kind, lang)}
                </span>
              ))}
            </div>
          </div>
        ) : null}
      </div>

      {error ? <Notice kind="error">{error}</Notice> : null}

      <button
        type="button"
        disabled={generatingAll || activeAngleIdx !== null}
        onClick={() => void handleGenerateAll4()}
        className="w-full bg-brand-500 py-3 text-xs font-semibold uppercase tracking-wider text-paper hover:bg-brand-600 disabled:opacity-50"
      >
        {generatingAll
          ? `${t('pm_generating')} (${readyCount}/4)`
          : readyCount > 0
            ? `${t('pm_regenerate')} (4)`
            : `${t('pm_generate')} (4: 0° · 90° · 180° · 270°)`}
      </button>

      {/* 2x2 Grid of 4 Studio Angles: Front, Right, Back, Left */}
      <div className="grid grid-cols-2 gap-2.5">
        {ANGLES.map((angle) => {
          const url = photos[angle.dir];
          const isBusy = activeAngleIdx === angle.dir;
          return (
            <div key={angle.dir} className="flex flex-col border border-gray-200 bg-milk">
              <div className="flex items-center justify-between border-b border-gray-200 bg-paper px-2.5 py-1.5 text-[11px]">
                <span className="font-semibold text-ink">{t(angle.key)}</span>
                <button
                  type="button"
                  disabled={generatingAll || activeAngleIdx !== null}
                  onClick={() => void renderSingleAngle(angle.dir)}
                  className="text-[10px] font-semibold text-brand-600 hover:underline disabled:opacity-40"
                >
                  {isBusy ? '…' : url ? '↻' : t('pm_create_one')}
                </button>
              </div>
              {url ? (
                <button
                  type="button"
                  onClick={() => setSelectedZoom(selectedZoom === angle.dir ? null : angle.dir)}
                  className="relative block w-full overflow-hidden bg-paper"
                >
                  <img
                    src={url}
                    alt={t(angle.key)}
                    className="aspect-[3/4] w-full object-cover"
                  />
                </button>
              ) : (
                <div className="flex aspect-[3/4] w-full items-center justify-center p-3 text-center text-[11px] text-gray-500">
                  {isBusy ? t('pm_generating') : t(angle.key)}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Expanded full-width preview when tapping any of the 4 angles */}
      {selectedZoom !== null && photos[selectedZoom] ? (
        <div className="space-y-2 border border-ink bg-milk p-3">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-semibold text-ink">
              {t(`create_dir_${selectedZoom}`)} {providerLabel ? `· ${providerLabel}` : ''}
            </span>
            <button type="button" onClick={() => setSelectedZoom(null)} className="text-gray-600 hover:text-ink">
              {t('hide')}
            </button>
          </div>
          <img
            src={photos[selectedZoom]}
            alt={t(`create_dir_${selectedZoom}`)}
            className="w-full border border-gray-200 bg-paper object-cover"
          />
        </div>
      ) : null}
    </div>
  );
}
