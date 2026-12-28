import { useState, type ChangeEvent } from 'react';
import { formatMeasurementsList } from '@/features/platform/measurementsHelper';
import { usePlatformStore } from '@/features/platform/platformStore';
import type { CreateGarmentDetails, CreateGarmentType, FabricItem } from '@/features/platform/types';
import { uploadSammiImage } from '@/shared/lib/imageUpload';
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
  const updateBuyerProfile = usePlatformStore((s) => s.updateBuyerProfile);
  const deletePersonalFaceRemote = usePlatformStore((s) => s.deletePersonalFaceRemote);

  const [faceConsent, setFaceConsent] = useState<boolean>(Boolean(buyerProfile.facePhotoUrl));
  const [deletingFace, setDeletingFace] = useState(false);
  const [uploadingFace, setUploadingFace] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [generatedUrl, setGeneratedUrl] = useState<string | null>(null);
  const [providerLabel, setProviderLabel] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const faceUrl = buyerProfile.facePhotoUrl;
  const mList = formatMeasurementsList(buyerProfile.savedMeasurements);
  const measurementsText = mList.map((m) => `${m.label} ${m.value}`).join(', ');

  async function handleFaceUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    if (!faceConsent) {
      setError('Подтвердите согласие на обработку фотографии лица перед загрузкой.');
      e.target.value = '';
      return;
    }
    setUploadingFace(true);
    setError(null);
    try {
      const url = await uploadSammiImage(file, 'faces');
      updateBuyerProfile({ facePhotoUrl: url });
    } catch {
      setError('Не удалось загрузить фотографию лица. Попробуйте другой файл.');
    } finally {
      setUploadingFace(false);
      e.target.value = '';
    }
  }

  async function handleGenerate() {
    if (!faceUrl) {
      setError('Сначала загрузите фотографию вашего лица.');
      return;
    }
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
        faceReferenceNote: true,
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
      setError(err instanceof Error ? err.message : 'Ошибка генерации персональной модели.');
    } finally {
      setGenerating(false);
    }
  }

  return (
    <div className="space-y-4 text-xs">
      <div className="flex items-center justify-between border-b border-gray-100 pb-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-brand-500">
            Персональная модель CREATE
          </p>
          <h2 className="font-display text-2xl font-bold text-ink">Посмотреть на своей модели</h2>
        </div>
        <button type="button" onClick={onBack} className="text-xs text-gray-600 hover:text-ink">
          ← Назад
        </button>
      </div>

      <p className="leading-relaxed text-gray-600">
        Загрузите фотографию вашего лица. Параметры тела (пол, рост, вес и мерки) берутся <strong>строго из вашего профиля</strong>, а не угадываются по лицу.
      </p>

      {/* Profile parameters strictly used */}
      <div className="border border-gray-200 bg-milk p-3 space-y-1.5">
        <p className="font-semibold text-ink">Параметры из вашего профиля:</p>
        <div className="flex flex-wrap gap-1.5">
          <span className="border border-gray-200 bg-paper px-2 py-0.5">
            Пол: <strong>{(buyerProfile.gender ?? bodyType) === 'male' ? 'Мужской' : 'Женский'}</strong>
          </span>
          <span className="border border-gray-200 bg-paper px-2 py-0.5">
            Рост: <strong>{buyerProfile.savedMeasurements.heightCm ?? Math.round(heightCm)} см</strong>
          </span>
          <span className="border border-gray-200 bg-paper px-2 py-0.5">
            Вес: <strong>{buyerProfile.weightKg ?? Math.round(weightKg)} кг</strong>
          </span>
          {mList
            .filter((m) => m.label !== 'Рост')
            .map((m) => (
              <span key={m.label} className="border border-gray-200 bg-paper px-2 py-0.5">
                {m.label}: <strong>{m.value}</strong>
              </span>
            ))}
        </div>
      </div>

      {/* Explicit consent for face photo processing + delete option */}
      <label className="flex cursor-pointer items-start gap-2 border border-gray-200 bg-milk p-3 text-[11px] text-gray-700">
        <input
          type="checkbox"
          checked={faceConsent}
          onChange={(e) => setFaceConsent(e.target.checked)}
          className="mt-0.5 h-4 w-4 accent-brand-500"
        />
        <span>
          Даю согласие на безопасную обработку моей фотографии лица для генерации персональной модели SAMMI. Я могу
          удалить фото в любой момент.
        </span>
      </label>

      {/* Face photo uploader */}
      <div className="flex items-center gap-3 border border-gray-200 bg-paper p-3">
        {faceUrl ? (
          <img src={faceUrl} alt="Ваше фото лица" className="h-16 w-16 rounded-full border border-brand-500/40 object-cover" />
        ) : (
          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border border-dashed border-gray-300 bg-milk text-[10px] text-gray-500 text-center">
            Фото лица
          </div>
        )}
        <div className="flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <label
              className={`inline-block cursor-pointer bg-ink px-3.5 py-2 text-[11px] font-semibold uppercase tracking-wider text-paper hover:bg-brand-500 ${
                !faceConsent ? 'opacity-50' : ''
              }`}
            >
              {uploadingFace ? 'Загрузка…' : faceUrl ? 'Заменить фото лица' : 'Загрузить фото лица'}
              <input
                type="file"
                accept="image/*"
                disabled={uploadingFace || !faceConsent}
                onChange={(e) => void handleFaceUpload(e)}
                className="sr-only"
              />
            </label>
            {faceUrl ? (
              <button
                type="button"
                disabled={deletingFace}
                onClick={async () => {
                  setDeletingFace(true);
                  try {
                    await deletePersonalFaceRemote();
                    setGeneratedUrl(null);
                  } finally {
                    setDeletingFace(false);
                  }
                }}
                className="border border-danger px-2.5 py-2 text-[11px] font-medium text-danger hover:bg-red-50 disabled:opacity-50"
              >
                {deletingFace ? 'Удаление…' : 'Удалить фото'}
              </button>
            ) : null}
          </div>
          <p className="text-[11px] text-gray-500">
            При изменении параметров тела в Личном кабинете модель обновится при следующей генерации.
          </p>
        </div>
      </div>

      {error ? <Notice kind="error">{error}</Notice> : null}

      <button
        type="button"
        disabled={generating || !faceUrl}
        onClick={() => void handleGenerate()}
        className="w-full bg-brand-500 py-3 text-xs font-semibold uppercase tracking-wider text-paper hover:bg-brand-600 disabled:opacity-50"
      >
        {generating
          ? 'Генерация персональной модели…'
          : generatedUrl
            ? '↻ Сгенерировать заново'
            : 'Сгенерировать персональную модель'}
      </button>

      {generatedUrl ? (
        <div className="space-y-2 border border-gray-200 bg-milk p-3">
          <div className="flex items-center justify-between text-[11px] text-gray-600">
            <span className="font-semibold text-ink">Персональная визуализация</span>
            {providerLabel ? <span>{providerLabel}</span> : null}
          </div>
          <img
            src={generatedUrl}
            alt="Персональная модель SAMMI"
            className="w-full border border-gray-200 bg-paper object-cover"
          />
        </div>
      ) : null}
    </div>
  );
}
