import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { COLOR_FAMILIES, CREATE_GARMENT_OPTIONS } from '@/features/platform/platformData';
import {
  TAILORING_MEASUREMENT_FIELDS,
  countFilledMeasurements,
  getMissingCoreMeasurements,
} from '@/features/platform/measurementsHelper';
import { calculateAtelierOrderPriceKzt, usePlatformStore } from '@/features/platform/platformStore';
import {
  averageRating,
  formatKzt,
  type ColorFamilyId,
  type CreateGarmentDetails,
  type CreateGarmentType,
  type CustomDesignProject,
  type CustomMeasurements,
  type FabricMaterialType,
  type PlacedDetailKind,
  type PlacedGarmentDetail,
  type SizeSelection,
} from '@/features/platform/types';
import { uploadSammiImage } from '@/shared/lib/imageUpload';
import { Notice } from '@/shared/ui/ui';
import {
  fetchGeminiStatus,
  getSavedBrowserGeminiKey,
  sendGeminiCreateChat,
  setSavedBrowserGeminiKey,
  type GeminiStatus,
} from './createAiClient';
import {
  DETAIL_CATEGORIES,
  DETAIL_COLOR_SWATCHES,
  PLACED_DETAIL_CATALOG,
  type DetailCategoryId,
} from './detailMeshes';
import { DetailStudioThumbnail } from './detailThumbnails';
import {
  ThreeGarmentViewer,
  type BodyType,
  type SurfaceHitPoint,
  type ViewDirectionIndex,
} from './ThreeGarmentViewer';
import { DEFAULT_GARMENT_DETAILS, interpretDesignPrompt, pickMatchingFabric } from './promptParser';

type SidePanel = 'none' | 'fabrics' | 'body' | 'done';

interface DesignHistoryEntry {
  garmentType: CreateGarmentType;
  details: CreateGarmentDetails;
  placedDetails: PlacedGarmentDetail[];
}

interface ChatMessage {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  imageUrl?: string;
}

const MATERIAL_FILTERS: readonly ('Все' | FabricMaterialType)[] = [
  'Все',
  'Хлопок',
  'Шерсть',
  'Кашемир',
  'Шёлк',
  'Лён',
  'Деним',
  'Твид',
  'Вельвет',
  'Эко-кожа',
  'Полиэстер',
];

const LOCKED_PREMIUM_DETAILS = [
  { name: 'Объёмная 3D-вышивка', reason: 'Требуется расширенный доступ' },
  { name: 'Корсетный / сложный драпированный крой', reason: 'В разработке' },
  { name: 'Индивидуальная металлическая фурнитура с гравировкой', reason: 'Доступно для PRO-ателье' },
];

/**
 * Real client-side dominant color extractor for uploaded reference photos (Canvas pixel sampling).
 * Maps RGB to the nearest SAMMI fabric ColorFamilyId so uploaded photos genuinely drive fabric suggestions.
 */
async function extractColorFamilyFromImage(dataUrl: string): Promise<{ hex: string; family: ColorFamilyId } | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 40;
        canvas.height = 40;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(null);
        ctx.drawImage(img, 0, 0, 40, 40);
        const { data } = ctx.getImageData(8, 8, 24, 24);
        let r = 0;
        let g = 0;
        let b = 0;
        let count = 0;
        for (let i = 0; i < data.length; i += 4) {
          if ((data[i + 3] ?? 255) < 128) continue;
          r += data[i]!;
          g += data[i + 1]!;
          b += data[i + 2]!;
          count++;
        }
        if (count === 0) return resolve(null);
        r = Math.round(r / count);
        g = Math.round(g / count);
        b = Math.round(b / count);
        const hex = `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;

        let family: ColorFamilyId = 'gray';
        const max = Math.max(r, g, b);
        const min = Math.min(r, g, b);
        const sat = max === 0 ? 0 : (max - min) / max;
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;

        if (sat < 0.16) {
          if (lum > 205) family = 'milk';
          else if (lum < 65) family = 'black';
          else family = 'gray';
        } else if (r > g && b > g) {
          family = r > b + 35 ? 'burgundy' : 'purple';
        } else if (b >= r && b >= g) {
          family = r > g + 25 ? 'purple' : 'blue';
        } else if (g >= r && g >= b) {
          family = 'emerald';
        } else if (r > g && g > b && lum > 150) {
          family = 'beige';
        } else {
          family = 'burgundy';
        }
        resolve({ hex, family });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

export function CreateWizardPage() {
  const allFabrics = usePlatformStore((s) => s.fabrics);
  const allAteliers = usePlatformStore((s) => s.ateliers);
  const buyerProfile = usePlatformStore((s) => s.buyerProfile);
  const registeredUser = usePlatformStore((s) => s.registeredUser);
  const authRegisterRemote = usePlatformStore((s) => s.authRegisterRemote);
  const authLoginRemote = usePlatformStore((s) => s.authLoginRemote);
  const registerCreateUser = usePlatformStore((s) => s.registerCreateUser);
  const markSizePromptSeen = usePlatformStore((s) => s.markSizePromptSeen);
  const saveDesignProject = usePlatformStore((s) => s.saveDesignProject);
  const saveMeasurements = usePlatformStore((s) => s.saveMeasurements);
  const createCustomDesignOrder = usePlatformStore((s) => s.createCustomDesignOrder);
  const markKaspiTransferSent = usePlatformStore((s) => s.markKaspiTransferSent);
  const orders = usePlatformStore((s) => s.orders);

  const fabrics = useMemo(() => allFabrics.filter((f) => f.active), [allFabrics]);
  const approvedAteliers = useMemo(
    () => allAteliers.filter((a) => a.verificationStatus === 'approved'),
    [allAteliers],
  );

  // Registration / Login form state (real PostgreSQL auth before entering CREATE)
  const [authMode, setAuthMode] = useState<'register' | 'login'>('register');
  const [authBusy, setAuthBusy] = useState(false);
  const [regContact, setRegContact] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regNickname, setRegNickname] = useState('');
  const [regError, setRegError] = useState<string | null>(null);

  // Exact individual body measurements for CREATE tailoring (per businessman advisor!)
  const [showSizeModal, setShowSizeModal] = useState(false);
  const [sizeMode, setSizeMode] = useState<'custom' | 'skipped'>('custom');
  const [customMeasurements, setCustomMeasurements] = useState<CustomMeasurements>(buyerProfile.savedMeasurements);

  // Sync exact measurements when cloud PostgreSQL profile hydrates on a new device
  useEffect(() => {
    const saved = buyerProfile.savedMeasurements;
    if (!saved) return;
    setCustomMeasurements((prev) => {
      const merged: CustomMeasurements = { ...saved, ...prev };
      // Prefer cloud values for fields not yet edited locally
      let changed = false;
      for (const k of Object.keys(saved) as (keyof CustomMeasurements)[]) {
        if (prev[k] == null && saved[k] != null) {
          merged[k] = saved[k];
          changed = true;
        }
      }
      return changed ? merged : prev;
    });
    if (saved.heightCm && heightCm === 168 && saved.heightCm !== 168) {
      setHeightCm(saved.heightCm);
    }
  }, [buyerProfile.savedMeasurements]);

  // Unified workspace state
  const [projectId] = useState(() => `design-${Date.now().toString(36)}`);
  const [activePanel, setActivePanel] = useState<SidePanel>('none');
  const [detailsFullScreen, setDetailsFullScreen] = useState(false);
  const [detailsStudioTab, setDetailsStudioTab] = useState<'elements' | 'cut'>('elements');
  const [detailCategory, setDetailCategory] = useState<DetailCategoryId>('all');
  const [selectedDetailColor, setSelectedDetailColor] = useState<string>('auto');
  const [directionIndex, setDirectionIndex] = useState<ViewDirectionIndex>(0);
  const [bodyType, setBodyType] = useState<BodyType>('female');
  const [heightCm, setHeightCm] = useState<number>(buyerProfile.savedMeasurements.heightCm ?? 168);
  const [weightKg, setWeightKg] = useState<number>(56);
  const [garmentType, setGarmentType] = useState<CreateGarmentType>('coat');
  const [projectTitle, setProjectTitle] = useState('Мой дизайн SAMMI');
  const [fabricId, setFabricId] = useState<string>(fabrics[0]?.id ?? 'fab-violet-cotton');
  const [details, setDetails] = useState<CreateGarmentDetails>(DEFAULT_GARMENT_DETAILS.coat);
  const [placedDetails, setPlacedDetails] = useState<PlacedGarmentDetail[]>([]);
  const [draftDetail, setDraftDetail] = useState<PlacedGarmentDetail | null>(null);
  const [history, setHistory] = useState<DesignHistoryEntry[]>([
    { garmentType: 'coat', details: DEFAULT_GARMENT_DETAILS.coat, placedDetails: [] },
  ]);
  const [historyIdx, setHistoryIdx] = useState(0);
  const [referenceImageUrl, setReferenceImageUrl] = useState<string | null>(null);
  const [extractedHex, setExtractedHex] = useState<string | null>(null);

  // Fabric panel filters (default 'all' so user immediately sees all 44 fabrics & 16 colors!)
  const [selectedColorFamily, setSelectedColorFamily] = useState<ColorFamilyId | 'all'>('all');
  const [selectedMaterialType, setSelectedMaterialType] = useState<'Все' | FabricMaterialType>('Все');
  const [fabricSearch, setFabricSearch] = useState('');

  // AI Chat state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const drawerRef = useRef<HTMLElement | null>(null);
  const [chatInput, setChatInput] = useState('');
  const [pendingPhotoUrl, setPendingPhotoUrl] = useState<string | null>(null);
  const [aiStatus, setAiStatus] = useState<GeminiStatus | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [showKeyInput, setShowKeyInput] = useState(false);
  const [geminiKeyInput, setGeminiKeyInput] = useState(() => getSavedBrowserGeminiKey());
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      sender: 'assistant',
      text: 'Опишите идею текстом или прикрепите фото/эскиз — я разберу конструкцию, подберу оттенок ткани и обновлю 3D-модель. Для тонкой настройки используйте зелёную кнопку «Детали» на 3D-модели и «Ткани» сверху.',
    },
  ]);

  useEffect(() => {
    let alive = true;
    void fetchGeminiStatus().then((st) => {
      if (alive) setAiStatus(st);
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (activePanel !== 'none' && typeof window !== 'undefined' && window.innerWidth < 1024) {
      drawerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [activePanel]);

  // "Готово" (Save vs Buy + Author Age & Parent Phone for < 14 + Atelier & Kaspi) state
  const [doneStep, setDoneStep] = useState<'choice' | 'saved' | 'buy'>('choice');
  const [authorAgeInput, setAuthorAgeInput] = useState<string>('');
  const [parentName, setParentName] = useState<string>('');
  const [parentPhone, setParentPhone] = useState<string>('');
  const [parentConsent, setParentConsent] = useState<boolean>(false);
  const [selectedAtelierId, setSelectedAtelierId] = useState<string>('');
  const [orderPhone, setOrderPhone] = useState(buyerProfile.phone || '');
  const [orderCity, setOrderCity] = useState(buyerProfile.city || 'Алматы');
  const [orderAddress, setOrderAddress] = useState('');
  const [orderError, setOrderError] = useState<string | null>(null);
  const [createdOrderId, setCreatedOrderId] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const selectedFabric = useMemo(
    () => fabrics.find((f) => f.id === fabricId) ?? fabrics[0]!,
    [fabrics, fabricId],
  );

  const filteredFabrics = useMemo(() => {
    const q = fabricSearch.trim().toLowerCase();
    return fabrics.filter((f) => {
      if (selectedColorFamily !== 'all' && f.colorFamily !== selectedColorFamily) return false;
      if (selectedMaterialType !== 'Все' && f.materialType !== selectedMaterialType) return false;
      if (q) {
        const hay = `${f.name} ${f.shadeName} ${f.composition} ${f.materialType}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [fabrics, selectedColorFamily, selectedMaterialType, fabricSearch]);

  const selectedAtelier = useMemo(
    () => approvedAteliers.find((a) => a.id === selectedAtelierId) ?? null,
    [approvedAteliers, selectedAtelierId],
  );

  const createdOrder = createdOrderId ? orders.find((o) => o.id === createdOrderId) ?? null : null;

  // 1. Real Cloud Registration / Sign-In Gate before first entry into CREATE
  if (!registeredUser) {
    async function handleRegister(e: FormEvent) {
      e.preventDefault();
      setRegError(null);
      if (regContact.trim().length < 5) {
        setRegError('Введите корректный номер телефона или электронную почту.');
        return;
      }
      if (regPassword.length < 6) {
        setRegError('Пароль должен содержать минимум 6 символов.');
        return;
      }
      if (authMode === 'register' && regNickname.trim().length < 2) {
        setRegError('Укажите никнейм (от 2 символов).');
        return;
      }
      setAuthBusy(true);
      try {
        if (authMode === 'login') {
          await authLoginRemote({ contact: regContact.trim(), password: regPassword });
        } else {
          await authRegisterRemote({
            contact: regContact.trim(),
            password: regPassword,
            nickname: regNickname.trim(),
          });
          setShowSizeModal(true);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Ошибка входа.';
        if (/failed to fetch|network/i.test(msg)) {
          registerCreateUser({ contact: regContact.trim(), nickname: regNickname.trim() || regContact.trim() });
          setShowSizeModal(true);
        } else {
          setRegError(msg);
        }
      } finally {
        setAuthBusy(false);
      }
    }

    return (
      <main className="mx-auto max-w-md px-4 py-14 sm:px-6">
        <div className="space-y-6 border border-gray-200 bg-paper p-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-500">
              SAMMI CREATE · Вход в мастерскую
            </p>
            <h1 className="mt-2 font-display text-4xl font-bold">
              {authMode === 'register' ? 'Регистрация' : 'Вход в аккаунт'}
            </h1>
            <p className="mt-2 text-sm text-gray-600">
              Создайте профиль или войдите — ваши дизайны, точные мерки, заказы и права партнёра сохраняются в облаке на всех устройствах.
            </p>
          </div>

          <div className="grid grid-cols-2 border border-gray-200 bg-milk text-xs font-semibold">
            <button
              type="button"
              onClick={() => { setAuthMode('register'); setRegError(null); }}
              className={`py-2.5 transition-colors ${authMode === 'register' ? 'bg-ink text-paper' : 'text-gray-600 hover:text-ink'}`}
            >
              Регистрация
            </button>
            <button
              type="button"
              onClick={() => { setAuthMode('login'); setRegError(null); }}
              className={`py-2.5 transition-colors ${authMode === 'login' ? 'bg-ink text-paper' : 'text-gray-600 hover:text-ink'}`}
            >
              Уже есть аккаунт
            </button>
          </div>

          {regError ? <Notice kind="error">{regError}</Notice> : null}

          <form onSubmit={(e) => void handleRegister(e)} className="space-y-4 text-sm">
            <div>
              <label htmlFor="reg-contact" className="block font-medium">
                Номер телефона или электронная почта
              </label>
              <input
                id="reg-contact"
                required
                autoComplete="username"
                placeholder="+7 (701) 000-00-00 или name@mail.kz"
                value={regContact}
                onChange={(e) => setRegContact(e.target.value)}
                className="mt-1.5 w-full border border-gray-200 bg-milk px-4 py-3 outline-none focus:border-ink"
              />
            </div>

            <div>
              <label htmlFor="reg-pass" className="block font-medium">
                Пароль
              </label>
              <input
                id="reg-pass"
                type="password"
                required
                minLength={6}
                autoComplete={authMode === 'login' ? 'current-password' : 'new-password'}
                placeholder="Минимум 6 символов"
                value={regPassword}
                onChange={(e) => setRegPassword(e.target.value)}
                className="mt-1.5 w-full border border-gray-200 bg-milk px-4 py-3 outline-none focus:border-ink"
              />
            </div>

            {authMode === 'register' ? (
              <div>
                <label htmlFor="reg-nick" className="block font-medium">
                  Никнейм
                </label>
                <input
                  id="reg-nick"
                  required
                  minLength={2}
                  autoComplete="nickname"
                  placeholder="Как к вам обращаться"
                  value={regNickname}
                  onChange={(e) => setRegNickname(e.target.value)}
                  className="mt-1.5 w-full border border-gray-200 bg-milk px-4 py-3 outline-none focus:border-ink"
                />
              </div>
            ) : null}

            <button
              type="submit"
              disabled={authBusy}
              className="w-full bg-brand-500 py-3.5 text-sm font-semibold uppercase tracking-[0.14em] text-paper transition-colors hover:bg-brand-600 disabled:opacity-50"
            >
              {authBusy
                ? 'Подключаемся…'
                : authMode === 'register'
                  ? 'Зарегистрироваться и открыть CREATE'
                  : 'Войти и открыть CREATE'}
            </button>
          </form>
        </div>
      </main>
    );
  }

  function pushHistory(nextGarment: CreateGarmentType, nextDetails: CreateGarmentDetails, nextPlaced: PlacedGarmentDetail[]) {
    setHistory((prev) => {
      const sliced = prev.slice(0, historyIdx + 1);
      return [...sliced, { garmentType: nextGarment, details: nextDetails, placedDetails: nextPlaced }].slice(-40);
    });
    setHistoryIdx((idx) => Math.min(idx + 1, 39));
  }

  function handleUndo() {
    if (historyIdx <= 0) return;
    const nextIdx = historyIdx - 1;
    const entry = history[nextIdx];
    if (!entry) return;
    setHistoryIdx(nextIdx);
    setGarmentType(entry.garmentType);
    setDetails(entry.details);
    setPlacedDetails(entry.placedDetails);
    setDraftDetail(null);
  }

  function handleRedo() {
    if (historyIdx >= history.length - 1) return;
    const nextIdx = historyIdx + 1;
    const entry = history[nextIdx];
    if (!entry) return;
    setHistoryIdx(nextIdx);
    setGarmentType(entry.garmentType);
    setDetails(entry.details);
    setPlacedDetails(entry.placedDetails);
    setDraftDetail(null);
  }

  function handleRotateClockwise() {
    setDirectionIndex((prev) => ((prev + 1) % 4) as ViewDirectionIndex);
  }

  function handleSelectGarment(next: CreateGarmentType) {
    const nextDetails = { ...DEFAULT_GARMENT_DETAILS[next] };
    setGarmentType(next);
    setDetails(nextDetails);
    setDraftDetail(null);
    if (next === 'jeans' && selectedFabric.materialType !== 'Деним') {
      const denimFabric =
        fabrics.find((f) => f.active && f.materialType === 'Деним' && f.colorFamily === 'blue') ??
        fabrics.find((f) => f.active && f.materialType === 'Деним');
      if (denimFabric) {
        setFabricId(denimFabric.id);
        setSelectedColorFamily(denimFabric.colorFamily);
      }
    }
    pushHistory(next, nextDetails, placedDetails);
    const label = CREATE_GARMENT_OPTIONS.find((g) => g.id === next)?.label ?? 'Изделие';
    setProjectTitle(`Мой дизайн: ${label}`);
  }

  function handleUpdateDetails(patch: Partial<CreateGarmentDetails>) {
    const nextDetails = { ...details, ...patch };
    setDetails(nextDetails);
    pushHistory(garmentType, nextDetails, placedDetails);
  }

  function handleSelectDetailColor(hex: string) {
    setSelectedDetailColor(hex);
    setDraftDetail((prev) => (prev ? { ...prev, colorHex: hex } : null));
  }

  function handleStartDragDetail(kind: PlacedDetailKind) {
    const meta = PLACED_DETAIL_CATALOG.find((c) => c.kind === kind);
    if (!meta) return;
    const isBottom = garmentType === 'skirt' || garmentType === 'trousers' || garmentType === 'jeans';
    const spawnY = isBottom ? 0.72 : 1.15;
    const angleRad = directionIndex * (Math.PI / 2);
    const nx = Math.sin(angleRad);
    const nz = Math.cos(angleRad);
    const rad = isBottom ? 0.19 : 0.165;
    const activeColor = selectedDetailColor === 'auto' ? meta.defaultColor : selectedDetailColor;
    setDraftDetail({
      id: `det-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      kind: meta.kind,
      label: meta.shortLabel,
      x: nx * rad,
      y: spawnY,
      z: nz * rad,
      nx,
      ny: 0,
      nz,
      scale: meta.defaultScale,
      colorHex: activeColor,
    });
  }

  function handleMoveDraftDetail(hit: SurfaceHitPoint) {
    setDraftDetail((prev) =>
      prev ? { ...prev, x: hit.x, y: hit.y, z: hit.z, nx: hit.nx, ny: hit.ny, nz: hit.nz } : null,
    );
  }

  function handleConfirmPlaceDetail() {
    if (!draftDetail) return;
    const nextPlaced = [...placedDetails, draftDetail];
    setPlacedDetails(nextPlaced);
    setDraftDetail(null);
    pushHistory(garmentType, details, nextPlaced);
  }

  function handleRemovePlacedDetail(id: string) {
    const nextPlaced = placedDetails.filter((item) => item.id !== id);
    setPlacedDetails(nextPlaced);
    pushHistory(garmentType, details, nextPlaced);
  }

  function handlePhotoSelected(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPendingPhotoUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
    void uploadSammiImage(file, 'references').then((cdnUrl) => {
      if (cdnUrl.startsWith('https://')) {
        setReferenceImageUrl(cdnUrl);
      }
    });
    e.target.value = '';
  }

  async function handleSendChat(e: FormEvent) {
    e.preventDefault();
    const text = chatInput.trim();
    const attached = pendingPhotoUrl;
    if ((!text && !attached) || aiBusy) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      sender: 'user',
      text: text || 'Загружен референс-изображение для анализа основы дизайна.',
      imageUrl: attached ?? undefined,
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setChatInput('');
    setPendingPhotoUrl(null);
    if (attached) setReferenceImageUrl(attached);

    // 1. Live Gemini Multimodal API path (when backend GEMINI_API_KEY is configured)
    if (aiStatus?.configured) {
      setAiBusy(true);
      try {
        const res = await sendGeminiCreateChat(
          {
            message: text,
            imageDataUrl: attached,
            currentGarment: garmentType,
            currentFabricName: selectedFabric.name,
            history: nextHistory.slice(-6).map((m) => ({
              role: m.sender === 'user' ? 'user' : 'assistant',
              text: m.text,
            })),
          },
          aiStatus.mode,
        );

        const nextGarment = res.garmentType ?? garmentType;
        const patchWithLength = { ...res.detailsPatch };
        // Ensure comparative Russian "короче / ещё короче" ALWAYS visibly shortens even if already cropped
        if (/(ещ[её]\s+короч|сильно\s+короч|ультра-?мини|супер-?мини)/i.test(text) && patchWithLength.lengthAdjustCm === undefined) {
          patchWithLength.length = 'cropped';
          patchWithLength.lengthAdjustCm = Math.max(-20, (details.lengthAdjustCm ?? 0) - 8);
        } else if (/(короче|покороче)/i.test(text) && details.length === 'cropped' && patchWithLength.lengthAdjustCm === undefined) {
          patchWithLength.length = 'cropped';
          patchWithLength.lengthAdjustCm = Math.max(-20, (details.lengthAdjustCm ?? 0) - 6);
        } else if (/(длиннее|подлиннее)/i.test(text) && patchWithLength.lengthAdjustCm === undefined && patchWithLength.length === details.length) {
          patchWithLength.lengthAdjustCm = Math.min(20, (details.lengthAdjustCm ?? 0) + 6);
        }
        // Ensure requested rhinestones / floral / prints ALWAYS apply even if Gemini omitted pattern
        if (!patchWithLength.pattern) {
          if (/(страз|кристалл|пайетк|бл[её]стк|rhinestone|crystal|sequin|glitter)/i.test(text)) {
            patchWithLength.pattern = 'rhinestones';
          } else if (/(цветоч|в\s+цвет|с\s+цвет|ткань\s+цвет|цветы|цветов|розами|флорал|floral|flower)/i.test(text)) {
            patchWithLength.pattern = 'floral';
          } else if (/(клетк|клетчат|тартан|plaid|tartan)/i.test(text)) {
            patchWithLength.pattern = 'plaid';
          } else if (/(горош|polka)/i.test(text)) {
            patchWithLength.pattern = 'polka_dot';
          } else if (/(леопард|leopard)/i.test(text)) {
            patchWithLength.pattern = 'leopard';
          }
        }
        // Ensure requested lace zones (кружева внизу / на рукавах / около ключиц) ALWAYS apply
        if (!patchWithLength.laceZones && /(кружев|кружив|ажур|гипюр|lace)/i.test(text)) {
          const lz: Array<'hem' | 'sleeves' | 'neckline'> = [];
          if (/(внизу|подол|по низу|по краю|снизу|hem|bottom)/i.test(text)) lz.push('hem');
          if (/(рукав|манжет|sleeve|cuff)/i.test(text)) lz.push('sleeves');
          if (/(ключиц|вырез|горловин|декольте|сверху|плеч|neckline|collarbone)/i.test(text)) lz.push('neckline');
          patchWithLength.laceZones = lz.length > 0 ? lz : ['neckline', 'hem'];
        }
        if (res.garmentType && res.garmentType !== garmentType) {
          setGarmentType(res.garmentType);
          setDetails({ ...DEFAULT_GARMENT_DETAILS[res.garmentType], ...patchWithLength });
        } else {
          setDetails((prev) => ({ ...prev, ...patchWithLength }));
        }
        const effectiveColor = res.colorFamily ?? (nextGarment === 'jeans' && selectedFabric.materialType !== 'Деним' ? 'blue' : undefined);
        const effectiveMaterial = res.materialType ?? (nextGarment === 'jeans' && selectedFabric.materialType !== 'Деним' ? 'Деним' : undefined);
        if (effectiveColor) setSelectedColorFamily(effectiveColor);
        const matchedFabric = pickMatchingFabric(fabrics, effectiveColor, effectiveMaterial);
        if (matchedFabric) setFabricId(matchedFabric.id);
        if (res.suggestedTitle) setProjectTitle(res.suggestedTitle);
        else {
          const label = CREATE_GARMENT_OPTIONS.find((g) => g.id === nextGarment)?.label ?? 'Изделие';
          setProjectTitle(`${label} — ${matchedFabric?.shadeName ?? selectedFabric.shadeName}`);
        }

        const notesText = res.styleNotes.length > 0 ? `\n\n• ${res.styleNotes.join('\n• ')}` : '';
        setMessages((prev) => [
          ...prev,
          { id: `a-${Date.now()}`, sender: 'assistant', text: `${res.reply}${notesText}` },
        ]);
      } catch (err) {
        // Honest fallback if Gemini upstream has a temporary 503/429 spike: still apply local keyword updates cleanly!
        const parsed = text ? interpretDesignPrompt(text, garmentType, details) : null;
        if (parsed) {
          if (parsed.garmentType && parsed.garmentType !== garmentType) {
            setGarmentType(parsed.garmentType);
            setDetails({ ...DEFAULT_GARMENT_DETAILS[parsed.garmentType], ...parsed.detailsPatch });
          } else {
            setDetails((prev) => ({ ...prev, ...parsed.detailsPatch }));
          }
          if (parsed.colorFamily) setSelectedColorFamily(parsed.colorFamily);
          const matchedFabric = pickMatchingFabric(fabrics, parsed.colorFamily, parsed.materialType);
          if (matchedFabric) setFabricId(matchedFabric.id);
        }
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            sender: 'assistant',
            text: parsed
              ? `Обновил 3D-модель локально:\n• ${parsed.styleNotes.join('\n• ')}\n\nПримечание: Gemini API временно перегружен (${err instanceof Error ? err.message : '503'}) — применил изменения сразу без ожидания.`
              : `Ошибка обращения к Gemini API: ${err instanceof Error ? err.message : 'неизвестная ошибка'}. Попробуйте ещё раз или настройте детали вручную.`,
          },
        ]);
      } finally {
        setAiBusy(false);
      }
      return;
    }

    // 2. Honest local fallback (no fake LLM): local keyword parser + real Canvas dominant color extraction
    const appliedNotes: string[] = [];

    if (attached) {
      const sampled = await extractColorFamilyFromImage(attached);
      if (sampled) {
        setExtractedHex(sampled.hex);
        setSelectedColorFamily(sampled.family);
        const matchFab = pickMatchingFabric(fabrics, sampled.family);
        if (matchFab) {
          setFabricId(matchFab.id);
          appliedNotes.push(`Из вашего фото извлечён доминирующий оттенок (${sampled.hex}) → подобрана ткань «${matchFab.name}»`);
        }
      } else {
        appliedNotes.push('Референс-изображение закреплено рядом с 3D-моделью');
      }
    }

    if (text) {
      const parsed = interpretDesignPrompt(text, garmentType, details);
      const nextGarment = parsed.garmentType ?? garmentType;
      if (parsed.garmentType && parsed.garmentType !== garmentType) {
        setGarmentType(parsed.garmentType);
        setDetails({ ...DEFAULT_GARMENT_DETAILS[parsed.garmentType], ...parsed.detailsPatch });
      } else {
        setDetails((prev) => ({ ...prev, ...parsed.detailsPatch }));
      }
      if (parsed.colorFamily) {
        setSelectedColorFamily(parsed.colorFamily);
      }
      const matchedFabric = pickMatchingFabric(fabrics, parsed.colorFamily, parsed.materialType);
      if (matchedFabric) {
        setFabricId(matchedFabric.id);
      }
      const label = CREATE_GARMENT_OPTIONS.find((g) => g.id === nextGarment)?.label ?? 'Изделие';
      setProjectTitle(`${label} — ${matchedFabric?.shadeName ?? selectedFabric.shadeName}`);
      appliedNotes.push(...parsed.styleNotes);
    }

    const replyText =
      appliedNotes.length > 0
        ? `Обновил 3D-модель по вашему запросу:\n• ${appliedNotes.join('\n• ')}\n\nПримечание: серверный Gemini AI (GEMINI_API_KEY) сейчас не подключён — параметры и оттенок фото разобраны локально.`
        : 'Запрос получен. Укажите детали (например: длинное пурпурное пальто, карманы, капюшон, молния, шёлк) или откройте «Детали» и «Ткани».';

    setMessages((prev) => [
      ...prev,
      { id: `a-${Date.now()}`, sender: 'assistant', text: replyText },
    ]);
  }

  const parsedAuthorAge = (() => {
    const clean = authorAgeInput.trim();
    if (!clean) return null;
    const n = Number(clean);
    return Number.isFinite(n) && n >= 4 && n <= 110 ? Math.floor(n) : null;
  })();
  const isMinorAuthor = parsedAuthorAge !== null && parsedAuthorAge < 14;

  const filledMeasurementsCount = countFilledMeasurements(customMeasurements);

  function buildProject(): CustomDesignProject {
    const mergedCustom: CustomMeasurements = {
      ...customMeasurements,
      heightCm: customMeasurements.heightCm ?? Math.round(heightCm),
    };
    const sizing: SizeSelection =
      sizeMode === 'custom' && countFilledMeasurements(mergedCustom) > 0
        ? { mode: 'custom', custom: mergedCustom }
        : { mode: 'skipped' };
    const now = new Date().toISOString();
    const gLabel = CREATE_GARMENT_OPTIONS.find((g) => g.id === garmentType)?.label ?? 'Изделие';
    return {
      id: projectId,
      title: projectTitle.trim() || `SAMMI ${gLabel}`,
      garmentType,
      prompt: messages.filter((m) => m.sender === 'user').map((m) => m.text).join(' | ') || gLabel,
      aiSummary: `${gLabel}, ткань ${selectedFabric.name} (${selectedFabric.shadeName})${placedDetails.length > 0 ? `, деталей на модели: ${placedDetails.length}` : ''}`,
      aiStyleNotes: [`Посадка: ${details.fit}`, `Длина: ${details.length}`],
      fabricId: selectedFabric.id,
      details,
      placedDetails,
      sizing,
      authorAge: parsedAuthorAge ?? undefined,
      referenceImageUrl,
      createdAt: now,
      updatedAt: now,
    };
  }

  function handleOpenDonePanel() {
    setCreatedOrderId(null);
    setOrderError(null);
    setDoneStep('choice');
    setActivePanel('done');
  }

  function handleSaveOnlyDesign() {
    const proj = buildProject();
    saveDesignProject(proj);
    setSavedNotice(`Дизайн «${proj.title}» сохранён в Личном кабинете.`);
    setDoneStep('saved');
  }

  function handleCreateAtelierOrder(e: FormEvent) {
    e.preventDefault();
    setOrderError(null);
    const mergedCustom: CustomMeasurements = {
      ...customMeasurements,
      heightCm: customMeasurements.heightCm ?? Math.round(heightCm),
    };
    const missingMeasures = getMissingCoreMeasurements(mergedCustom);
    if (missingMeasures.length > 0) {
      setOrderError(
        `Для точного индивидуального пошива укажите мерки в см: ${missingMeasures.join(', ')}. (В магазине BUY достаточно стандартного размера S/M/L.)`,
      );
      return;
    }
    setSizeMode('custom');
    saveMeasurements(buyerProfile.savedStandardSize, mergedCustom);

    if (parsedAuthorAge === null) {
      setOrderError('Укажите возраст автора дизайна (полных лет).');
      return;
    }
    if (isMinorAuthor) {
      if (parentName.trim().length < 2) {
        setOrderError('Автору меньше 14 лет — укажите имя родителя или законного представителя.');
        return;
      }
      if (parentPhone.trim().length < 6) {
        setOrderError('Автору меньше 14 лет — укажите номер телефона родителя для подтверждения заказа.');
        return;
      }
      if (!parentConsent) {
        setOrderError('Подтвердите согласие родителя / законного представителя на оформление заказа.');
        return;
      }
    }
    if (!selectedAtelier) {
      setOrderError('Выберите ателье-партнёра.');
      return;
    }
    const effectivePhone = isMinorAuthor ? parentPhone.trim() : orderPhone.trim();
    if (effectivePhone.length < 6) {
      setOrderError('Введите номер телефона для связи и оплаты через Kaspi.');
      return;
    }
    const proj = buildProject();
    const created = createCustomDesignOrder({
      project: proj,
      fabric: selectedFabric,
      atelier: selectedAtelier,
      buyerName: registeredUser?.nickname || buyerProfile.name || 'Покупатель SAMMI',
      buyerEmail: buyerProfile.email || (registeredUser?.contact.includes('@') ? registeredUser.contact : '—'),
      buyerPhone: effectivePhone,
      authorAge: parsedAuthorAge,
      parentName: isMinorAuthor ? parentName.trim() : undefined,
      parentPhone: isMinorAuthor ? parentPhone.trim() : undefined,
      parentConsentConfirmed: isMinorAuthor ? parentConsent : undefined,
      deliveryCity: orderCity.trim() || 'Алматы',
      deliveryAddress: orderAddress.trim() || 'Уточнить с ателье',
      paymentMethod: 'kaspi_qr',
      isGuestOrder: false,
    });
    setCreatedOrderId(created.id);
  }

  function updateMeasure(key: keyof CustomMeasurements, raw: string) {
    const val = raw.trim() === '' ? undefined : Number(raw);
    setCustomMeasurements((prev) => ({
      ...prev,
      [key]: val !== undefined && Number.isFinite(val) ? val : undefined,
    }));
  }

  const sizeModalOpen = showSizeModal || !registeredUser.hasSeenSizePrompt;

  return (
    <main className="mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:px-8">
      {/* Optional First-Entry Size Modal */}
      {sizeModalOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="size-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4 backdrop-blur-xs"
        >
          <div className="max-h-[90dvh] w-full max-w-xl overflow-y-auto border border-gray-200 bg-paper p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-500">
                  Добро пожаловать, {registeredUser.nickname}
                </p>
                <h2 id="size-modal-title" className="mt-1 font-display text-3xl font-bold">
                  Точные мерки для пошива (см)
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-gray-600">
                  В CREATE ателье шьёт изделие точно по вашей фигуре — укажите реальные замеры груди, талии, бёдер и длины (а не примерные S/M/L). Можно пропустить сейчас и заполнить перед заказом.
                </p>
              </div>
              <button
                type="button"
                aria-label="Закрыть окно мерок"
                onClick={() => {
                  setSizeMode('skipped');
                  markSizePromptSeen();
                  setShowSizeModal(false);
                }}
                className="border border-gray-200 px-2.5 py-1 text-xs text-gray-600 hover:border-ink hover:text-ink"
              >
                ✕
              </button>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {TAILORING_MEASUREMENT_FIELDS.map((f) => (
                <label key={f.key} className="space-y-1 text-xs">
                  <span className="font-semibold text-ink">
                    {f.label}
                    {f.requiredForTailoring ? ' *' : ''}
                  </span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={30}
                    max={250}
                    placeholder={`Напр.: ${f.placeholder}`}
                    value={customMeasurements[f.key] ?? ''}
                    onChange={(e) => {
                      updateMeasure(f.key, e.target.value);
                      if (f.key === 'heightCm') {
                        const n = Number(e.target.value);
                        if (Number.isFinite(n) && n >= 145 && n <= 205) setHeightCm(n);
                      }
                    }}
                    className="w-full border border-gray-200 bg-milk px-3 py-2 text-sm outline-none focus:border-ink"
                  />
                  <span className="block text-[10px] text-gray-500">{f.hint}</span>
                </label>
              ))}
            </div>

            <div className="mt-6 flex flex-wrap justify-end gap-3">
              <button
                type="button"
                onClick={() => {
                  setSizeMode('skipped');
                  markSizePromptSeen();
                  setShowSizeModal(false);
                }}
                className="border border-gray-200 px-4 py-2.5 text-sm text-gray-600 hover:border-ink"
              >
                Пропустить
              </button>
              <button
                type="button"
                onClick={() => {
                  setSizeMode('custom');
                  saveMeasurements(buyerProfile.savedStandardSize, customMeasurements);
                  markSizePromptSeen();
                  setShowSizeModal(false);
                }}
                className="bg-ink px-6 py-2.5 text-sm font-semibold text-paper hover:bg-brand-500"
              >
                Сохранить мерки и перейти в CREATE
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* FULL-SCREEN INTERACTIVE "ДЕТАЛИ" STUDIO (drag buttons/pockets/bows onto ANY 3D garment + Поставить + < > Undo/Redo) */}
      {detailsFullScreen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Полноэкранный редактор деталей"
          className="fixed inset-0 z-50 flex flex-col bg-[#F6F5F1]"
        >
          {/* Full-screen top bar: < > Undo/Redo, Rotate 90°, Done */}
          <div className="flex items-center justify-between gap-2 border-b border-gray-200 bg-paper px-3 py-2.5 sm:px-5">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleUndo}
                disabled={historyIdx <= 0}
                aria-label="Отмотать назад (Отменить)"
                title="Отмотать назад"
                className="flex h-9 w-9 items-center justify-center border border-gray-300 bg-milk text-base font-bold text-ink transition-colors hover:border-ink disabled:opacity-35"
              >
                &lt;
              </button>
              <button
                type="button"
                onClick={handleRedo}
                disabled={historyIdx >= history.length - 1}
                aria-label="Вперёд (Вернуть)"
                title="Вернуть действие"
                className="flex h-9 w-9 items-center justify-center border border-gray-300 bg-milk text-base font-bold text-ink transition-colors hover:border-ink disabled:opacity-35"
              >
                &gt;
              </button>
              <span className="ml-1 hidden text-xs font-semibold text-gray-600 sm:inline">
                Установлено: <strong className="text-ink">{placedDetails.length}</strong>
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleRotateClockwise}
                className="inline-flex items-center gap-1 border border-gray-300 bg-milk px-3 py-2 text-xs font-semibold text-ink hover:border-ink"
              >
                <span aria-hidden="true">↻</span>
                <span>90°</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setDraftDetail(null);
                  setDetailsFullScreen(false);
                }}
                className="bg-ink px-4 py-2 text-xs font-semibold uppercase tracking-wider text-paper hover:bg-brand-500"
              >
                Готово
              </button>
            </div>
          </div>

          {/* Center Full-Screen Interactive 3D Viewport */}
          <div className="relative flex min-h-0 flex-1 flex-col">
            <ThreeGarmentViewer
              garmentType={garmentType}
              fabric={selectedFabric}
              details={details}
              directionIndex={directionIndex}
              onRotateClockwise={handleRotateClockwise}
              bodyType={bodyType}
              heightCm={heightCm}
              weightKg={weightKg}
              placedDetails={placedDetails}
              draftDetail={draftDetail}
              onMoveDraftDetail={handleMoveDraftDetail}
              fullScreen
            />

            {/* Floating "Поставить" bar when dragging a detail onto the garment */}
            {draftDetail ? (
              <div className="absolute bottom-3 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 border border-gray-200 bg-paper/95 px-3 py-2 shadow-lg backdrop-blur-sm">
                <button
                  type="button"
                  onClick={() =>
                    setDraftDetail((d) => (d ? { ...d, scale: Math.max(0.65, +(d.scale - 0.15).toFixed(2)) } : null))
                  }
                  aria-label="Уменьшить деталь"
                  className="flex h-8 w-8 items-center justify-center border border-gray-300 bg-milk text-sm font-bold"
                >
                  −
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setDraftDetail((d) => (d ? { ...d, scale: Math.min(1.8, +(d.scale + 0.15).toFixed(2)) } : null))
                  }
                  aria-label="Увеличить деталь"
                  className="flex h-8 w-8 items-center justify-center border border-gray-300 bg-milk text-sm font-bold"
                >
                  +
                </button>
                <button
                  type="button"
                  onClick={handleConfirmPlaceDetail}
                  className="bg-emerald-600 px-5 py-2 text-xs font-bold uppercase tracking-wider text-white shadow-sm hover:bg-emerald-700"
                >
                  ✓ Поставить
                </button>
                <button
                  type="button"
                  onClick={() => setDraftDetail(null)}
                  className="border border-gray-300 bg-milk px-3 py-2 text-xs font-medium text-gray-700 hover:border-ink"
                >
                  Отмена
                </button>
              </div>
            ) : null}
          </div>

          {/* Bottom Full-Screen Detail Palette Tray */}
          <div className="max-h-[40dvh] overflow-y-auto border-t border-gray-200 bg-paper px-3 py-3 sm:px-5">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setDetailsStudioTab('elements')}
                  className={`border px-3 py-1.5 text-xs font-semibold ${
                    detailsStudioTab === 'elements'
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-gray-200 bg-milk text-ink'
                  }`}
                >
                  Элементы (тащить на вещь)
                </button>
                <button
                  type="button"
                  onClick={() => setDetailsStudioTab('cut')}
                  className={`border px-3 py-1.5 text-xs font-semibold ${
                    detailsStudioTab === 'cut'
                      ? 'border-ink bg-ink text-paper'
                      : 'border-gray-200 bg-milk text-ink'
                  }`}
                >
                  Фасон и крой
                </button>
              </div>

              {placedDetails.length > 0 ? (
                <span className="text-[11px] text-gray-600">
                  На изделии: <strong>{placedDetails.length}</strong>
                </span>
              ) : null}
            </div>

            {detailsStudioTab === 'elements' ? (
              <div className="space-y-2.5">
                {/* Category filter pills for all 24 3D details */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {DETAIL_CATEGORIES.map((cat) => {
                    const count =
                      cat.id === 'all'
                        ? PLACED_DETAIL_CATALOG.length
                        : PLACED_DETAIL_CATALOG.filter((d) => d.category === cat.id).length;
                    const active = detailCategory === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setDetailCategory(cat.id)}
                        className={`border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                          active
                            ? 'border-ink bg-ink text-paper'
                            : 'border-gray-200 bg-milk text-ink hover:border-ink'
                        }`}
                      >
                        {cat.label} ({count})
                      </button>
                    );
                  })}
                </div>

                {/* Live Detail Color Picker (16 curated swatches + В цвет ткани + custom RGB picker) */}
                <div className="flex flex-wrap items-center gap-1.5 border border-gray-200 bg-milk px-2.5 py-2">
                  <span className="mr-1 text-[11px] font-semibold text-ink">Цвет детали:</span>
                  {DETAIL_COLOR_SWATCHES.map((sw) => {
                    const currentColor = draftDetail?.colorHex ?? selectedDetailColor;
                    const isActive = currentColor === sw.hex;
                    if (sw.hex === 'fabric') {
                      return (
                        <button
                          key={sw.id}
                          type="button"
                          onClick={() => handleSelectDetailColor('fabric')}
                          title={sw.label}
                          aria-label={sw.label}
                          className={`inline-flex items-center gap-1 border px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                            isActive
                              ? 'border-brand-500 bg-brand-50 text-brand-700 ring-1 ring-brand-500'
                              : 'border-gray-300 bg-paper text-ink hover:border-ink'
                          }`}
                        >
                          <span
                            className="h-2.5 w-2.5 rounded-full border border-black/20"
                            style={{ backgroundColor: selectedFabric.hex }}
                          />
                          <span>В цвет ткани</span>
                        </button>
                      );
                    }
                    return (
                      <button
                        key={sw.id}
                        type="button"
                        onClick={() => handleSelectDetailColor(sw.hex)}
                        title={sw.label}
                        aria-label={`Цвет детали: ${sw.label}`}
                        className={`h-6 w-6 rounded-full border transition-transform hover:scale-110 ${
                          isActive
                            ? 'scale-110 border-brand-600 ring-2 ring-brand-500 ring-offset-1'
                            : 'border-black/25'
                        }`}
                        style={{ backgroundColor: sw.hex }}
                      />
                    );
                  })}
                  <label
                    className="inline-flex cursor-pointer items-center gap-1 border border-gray-300 bg-paper px-2 py-0.5 text-[10px] font-semibold text-ink hover:border-ink"
                    title="Выбрать любой произвольный цвет"
                  >
                    <span>🎨 Свой</span>
                    <input
                      type="color"
                      aria-label="Выбрать произвольный цвет детали"
                      value={
                        (draftDetail?.colorHex && draftDetail.colorHex.startsWith('#')
                          ? draftDetail.colorHex
                          : selectedDetailColor.startsWith('#')
                            ? selectedDetailColor
                            : '#7C3AED')
                      }
                      onChange={(e) => handleSelectDetailColor(e.target.value)}
                      className="h-4 w-4 cursor-pointer border-0 bg-transparent p-0"
                    />
                  </label>
                </div>

                {/* Draggable 3D details grid with studio macro thumbnails (ZERO emojis!) */}
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-6 md:grid-cols-8">
                  {PLACED_DETAIL_CATALOG.filter(
                    (item) => detailCategory === 'all' || item.category === detailCategory,
                  ).map((item) => {
                    const isSelected = draftDetail?.kind === item.kind;
                    const dotColor =
                      selectedDetailColor === 'auto'
                        ? item.defaultColor === 'fabric'
                          ? selectedFabric.hex
                          : item.defaultColor
                        : selectedDetailColor === 'fabric'
                          ? selectedFabric.hex
                          : selectedDetailColor;
                    return (
                      <button
                        key={item.kind}
                        type="button"
                        onClick={() => handleStartDragDetail(item.kind)}
                        title={item.label}
                        className={`flex flex-col items-center justify-center gap-1.5 border p-2 text-center transition-colors ${
                          isSelected
                            ? 'border-brand-500 bg-brand-50 ring-1 ring-brand-500'
                            : 'border-gray-200 bg-paper hover:border-ink'
                        }`}
                      >
                        <DetailStudioThumbnail kind={item.kind} colorHex={dotColor} />
                        <span className="text-[11px] font-semibold leading-tight text-ink">{item.shortLabel}</span>
                      </button>
                    );
                  })}
                </div>

                {placedDetails.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-1.5 border-t border-gray-100 pt-2">
                    <span className="text-[11px] font-medium text-gray-600">Поставлено:</span>
                    {placedDetails.map((pd, idx) => (
                      <span
                        key={pd.id}
                        className="inline-flex items-center gap-1 border border-gray-200 bg-milk px-2 py-0.5 text-[11px] text-ink"
                      >
                        <span
                          className="h-2.5 w-2.5 rounded-full border border-black/20"
                          style={{
                            backgroundColor:
                              !pd.colorHex || pd.colorHex === 'fabric' ? selectedFabric.hex : pd.colorHex,
                          }}
                          aria-hidden="true"
                        />
                        {pd.label} #{idx + 1}
                        <button
                          type="button"
                          onClick={() => handleRemovePlacedDetail(pd.id)}
                          aria-label={`Удалить ${pd.label}`}
                          className="ml-0.5 text-gray-500 hover:text-danger"
                        >
                          ✕
                        </button>
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-gray-600">
                    Выберите цвет и деталь → перетащите её прямо по одежде → нажмите «Поставить».
                  </p>
                )}

                <div className="flex flex-wrap gap-1.5 border-t border-gray-100 pt-2">
                  {LOCKED_PREMIUM_DETAILS.map((item) => (
                    <span
                      key={item.name}
                      className="inline-flex items-center gap-1 border border-dashed border-gray-200 bg-gray-50 px-2.5 py-1 text-[10px] text-gray-400"
                    >
                      🔒 {item.name}
                    </span>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-1.5">
                  {CREATE_GARMENT_OPTIONS.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => handleSelectGarment(g.id)}
                      className={`border px-2.5 py-1 text-xs font-medium ${
                        garmentType === g.id ? 'border-ink bg-ink text-paper' : 'border-gray-200 bg-milk hover:border-ink'
                      }`}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                  <label className="space-y-0.5">
                    <span className="font-semibold">Воротник</span>
                    <select value={details.collar} onChange={(e) => handleUpdateDetails({ collar: e.target.value as CreateGarmentDetails['collar'] })} className="w-full border border-gray-200 bg-milk px-2 py-1.5">
                      <option value="crew">Круглый</option>
                      <option value="classic">Классический</option>
                      <option value="stand">Стойка</option>
                      <option value="lapel">Лацканы</option>
                      <option value="v_neck">V-вырез</option>
                      <option value="hood">Капюшон</option>
                    </select>
                  </label>
                  <label className="space-y-0.5">
                    <span className="font-semibold">Рукава</span>
                    <select value={details.sleeves} onChange={(e) => handleUpdateDetails({ sleeves: e.target.value as CreateGarmentDetails['sleeves'] })} className="w-full border border-gray-200 bg-milk px-2 py-1.5">
                      <option value="short">Короткие</option>
                      <option value="long">Длинные</option>
                      <option value="dropped">Спущенное плечо</option>
                      <option value="raglan">Реглан</option>
                      <option value="sleeveless">Без рукавов</option>
                    </select>
                  </label>
                  <label className="space-y-0.5">
                    <span className="font-semibold">Длина</span>
                    <select
                      value={details.length}
                      onChange={(e) =>
                        handleUpdateDetails({
                          length: e.target.value as CreateGarmentDetails['length'],
                          lengthAdjustCm: 0,
                        })
                      }
                      className="w-full border border-gray-200 bg-milk px-2 py-1.5"
                    >
                      <option value="cropped">Мини / укороченная</option>
                      <option value="regular">Выше колена / стандартная</option>
                      <option value="elongated">По колено / удлинённая</option>
                      <option value="midi">Миди</option>
                      <option value="maxi">Макси (в пол)</option>
                    </select>
                  </label>
                  <label className="space-y-0.5">
                    <span className="font-semibold">Посадка</span>
                    <select value={details.fit} onChange={(e) => handleUpdateDetails({ fit: e.target.value as CreateGarmentDetails['fit'] })} className="w-full border border-gray-200 bg-milk px-2 py-1.5">
                      <option value="slim">Приталенная</option>
                      <option value="regular">Прямая</option>
                      <option value="relaxed">Свободная</option>
                      <option value="oversized">Oversized</option>
                    </select>
                  </label>
                  {garmentType === 'jeans' || garmentType === 'trousers' || garmentType === 'skirt' ? (
                    <label className="space-y-0.5">
                      <span className="font-semibold">Высота талии (пояс)</span>
                      <select
                        value={details.waistRise ?? 'mid'}
                        onChange={(e) =>
                          handleUpdateDetails({
                            waistRise: e.target.value as NonNullable<CreateGarmentDetails['waistRise']>,
                          })
                        }
                        className="w-full border border-gray-200 bg-milk px-2 py-1.5"
                      >
                        <option value="low">Низкая посадка (на бёдрах)</option>
                        <option value="mid">Средняя посадка</option>
                        <option value="high">Высокая посадка</option>
                      </select>
                    </label>
                  ) : null}
                  <label className="space-y-0.5">
                    <span className="font-semibold">Карманы</span>
                    <select value={details.pockets} onChange={(e) => handleUpdateDetails({ pockets: e.target.value as CreateGarmentDetails['pockets'] })} className="w-full border border-gray-200 bg-milk px-2 py-1.5">
                      <option value="none">Без карманов</option>
                      <option value="patch">Накладные</option>
                      <option value="welt">Прорезные</option>
                      <option value="kangaroo">Кенгуру</option>
                      <option value="cargo">Карго</option>
                    </select>
                  </label>
                  <label className="space-y-0.5">
                    <span className="font-semibold">Пуговицы</span>
                    <select value={details.buttons} onChange={(e) => handleUpdateDetails({ buttons: e.target.value as CreateGarmentDetails['buttons'] })} className="w-full border border-gray-200 bg-milk px-2 py-1.5">
                      <option value="none">Без пуговиц</option>
                      <option value="minimal">Минималистичные</option>
                      <option value="horn">Роговые</option>
                      <option value="metal">Металлические</option>
                      <option value="concealed">Скрытая планка</option>
                    </select>
                  </label>
                  <label className="space-y-0.5">
                    <span className="font-semibold">Молния</span>
                    <select value={details.zipper} onChange={(e) => handleUpdateDetails({ zipper: e.target.value as CreateGarmentDetails['zipper'] })} className="w-full border border-gray-200 bg-milk px-2 py-1.5">
                      <option value="none">Без молнии</option>
                      <option value="front_full">Полная спереди</option>
                      <option value="half_zip">Половинная</option>
                      <option value="hidden_side">Потайная боковая</option>
                    </select>
                  </label>
                  <label className="space-y-0.5">
                    <span className="font-semibold">Узор / декор ткани</span>
                    <select
                      value={details.pattern}
                      onChange={(e) => handleUpdateDetails({ pattern: e.target.value as CreateGarmentDetails['pattern'] })}
                      className="w-full border border-gray-200 bg-milk px-2 py-1.5"
                    >
                      <option value="solid">Однотонный</option>
                      <option value="rhinestones">✨ Со стразами (3D)</option>
                      <option value="floral">🌸 Ткань в цветы</option>
                      <option value="plaid">Клетка / тартан</option>
                      <option value="polka_dot">Горошек</option>
                      <option value="leopard">Леопард</option>
                      <option value="minimal_stripe">Полоска</option>
                      <option value="geometric">Геометрия</option>
                      <option value="monogram">Монограмма SAMMI</option>
                    </select>
                  </label>
                  <label className="space-y-0.5">
                    <span className="font-semibold">Надпись / принт</span>
                    <input value={details.printText} maxLength={22} placeholder="Текст" onChange={(e) => handleUpdateDetails({ printText: e.target.value })} className="w-full border border-gray-200 bg-milk px-2 py-1.5" />
                  </label>
                  <div className="col-span-2 flex flex-wrap items-center gap-2 border border-gray-200 bg-milk px-3 py-2 sm:col-span-4">
                    <span className="text-xs font-semibold text-ink">Кружево:</span>
                    {(
                      [
                        { id: 'neckline', label: 'Около ключиц' },
                        { id: 'sleeves', label: 'На рукавах' },
                        { id: 'hem', label: 'Внизу (подол)' },
                      ] as const
                    ).map((lz) => {
                      const active = (details.laceZones ?? []).includes(lz.id);
                      return (
                        <button
                          key={lz.id}
                          type="button"
                          onClick={() => {
                            const cur = details.laceZones ?? [];
                            const next = active ? cur.filter((x) => x !== lz.id) : [...cur, lz.id];
                            handleUpdateDetails({ laceZones: next });
                          }}
                          className={`border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                            active
                              ? 'border-pink-600 bg-pink-600 text-white'
                              : 'border-gray-300 bg-paper text-ink hover:border-ink'
                          }`}
                        >
                          {active ? '✓ ' : '+ '}
                          {lz.label}
                        </button>
                      );
                    })}
                  </div>
                  <div className="col-span-2 space-y-1.5 border border-gray-200 bg-milk px-3 py-2 sm:col-span-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-ink">
                        Точная длина:{' '}
                        <span className="text-brand-600">
                          {(details.lengthAdjustCm ?? 0) === 0
                            ? 'базовая'
                            : `${(details.lengthAdjustCm ?? 0) > 0 ? '+' : ''}${details.lengthAdjustCm} см`}
                        </span>
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            handleUpdateDetails({
                              lengthAdjustCm: Math.max(-20, (details.lengthAdjustCm ?? 0) - 5),
                            })
                          }
                          className="border border-gray-300 bg-paper px-2 py-0.5 text-[11px] font-semibold text-ink hover:border-ink"
                        >
                          Короче −5 см
                        </button>
                        {(details.lengthAdjustCm ?? 0) !== 0 ? (
                          <button
                            type="button"
                            onClick={() => handleUpdateDetails({ lengthAdjustCm: 0 })}
                            className="border border-gray-300 bg-paper px-2 py-0.5 text-[11px] text-gray-600 hover:border-ink"
                          >
                            Сброс
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() =>
                            handleUpdateDetails({
                              lengthAdjustCm: Math.min(20, (details.lengthAdjustCm ?? 0) + 5),
                            })
                          }
                          className="border border-gray-300 bg-paper px-2 py-0.5 text-[11px] font-semibold text-ink hover:border-ink"
                        >
                          Длиннее +5 см
                        </button>
                      </div>
                    </div>
                    <input
                      type="range"
                      aria-label="Точная корректировка длины изделия в сантиметрах"
                      min={-20}
                      max={20}
                      step={1}
                      value={details.lengthAdjustCm ?? 0}
                      onChange={(e) => handleUpdateDetails({ lengthAdjustCm: Number(e.target.value) })}
                      className="w-full accent-brand-500"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : null}

      {/* Top Single-Canvas Control Bar: "Ткани", "Фигура", "Размеры", PINK "Готово" (Green "Детали" now lives on the 3D canvas!) */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border border-gray-200 bg-paper px-3.5 py-2.5 sm:px-4 sm:py-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActivePanel((p) => (p === 'fabrics' ? 'none' : 'fabrics'))}
            aria-expanded={activePanel === 'fabrics'}
            className={`border px-4 py-2 text-xs font-semibold transition-colors sm:px-5 sm:py-2.5 sm:text-sm ${
              activePanel === 'fabrics'
                ? 'border-brand-600 bg-brand-500 text-paper'
                : 'border-brand-500 bg-brand-50 text-brand-600 hover:bg-brand-100'
            }`}
          >
            Ткани ({fabrics.length})
          </button>

          <button
            type="button"
            onClick={() => setActivePanel((p) => (p === 'body' ? 'none' : 'body'))}
            aria-expanded={activePanel === 'body'}
            className={`border px-3.5 py-2 text-xs font-semibold transition-colors sm:px-4 sm:py-2.5 ${
              activePanel === 'body'
                ? 'border-ink bg-ink text-paper'
                : 'border-gray-200 bg-milk text-gray-800 hover:border-ink'
            }`}
          >
            Фигура · {heightCm} см / {weightKg} кг
          </button>

          <button
            type="button"
            onClick={() => setShowSizeModal(true)}
            className="border border-gray-200 bg-milk px-3 py-2 text-xs font-medium text-gray-800 hover:border-ink sm:px-3.5 sm:py-2.5"
          >
            {filledMeasurementsCount > 0
              ? `Точные мерки (${filledMeasurementsCount}/8)`
              : 'Точные мерки (см)'}
          </button>
        </div>

        <div className="flex items-center gap-3">
          <span className="hidden text-xs text-gray-600 md:inline">
            Профиль: <strong className="text-ink">{registeredUser.nickname}</strong>
          </span>
          <button
            type="button"
            onClick={handleOpenDonePanel}
            className="bg-pink-600 px-5 py-2 text-xs font-semibold uppercase tracking-[0.12em] text-white transition-colors hover:bg-pink-700 sm:px-6 sm:py-2.5 sm:text-sm"
          >
            Готово
          </button>
        </div>
      </div>

      {savedNotice && activePanel !== 'done' ? (
        <div className="mt-3"><Notice kind="success">{savedNotice}</Notice></div>
      ) : null}

      {/* UNIFIED SINGLE CANVAS: 3D Model (with Green "Детали" button in top-right) + Inline Active Drawer */}
      <div className="mt-4 grid gap-4 lg:grid-cols-12">
        <div className={activePanel === 'none' ? 'lg:col-span-12' : 'lg:col-span-7'}>
          <div className="relative">
            <ThreeGarmentViewer
              garmentType={garmentType}
              fabric={selectedFabric}
              details={details}
              directionIndex={directionIndex}
              onRotateClockwise={handleRotateClockwise}
              bodyType={bodyType}
              heightCm={heightCm}
              weightKg={weightKg}
              userPrompt={messages.filter((m) => m.sender === 'user').slice(-1)[0]?.text}
              referenceImageUrl={referenceImageUrl}
              placedDetails={placedDetails}
              onOpenDetails={() => {
                setActivePanel('none');
                setDetailsFullScreen(true);
              }}
            />

            {referenceImageUrl ? (
              <div className="absolute left-3 top-14 z-10 w-24 border border-gray-300 bg-paper p-1 shadow-md sm:w-28">
                <img src={referenceImageUrl} alt="Загруженный референс" className="aspect-[3/4] w-full object-cover" />
                <div className="mt-1 flex items-center justify-between px-0.5 text-[10px] text-gray-600">
                  <span>Референс</span>
                  {extractedHex ? (
                    <span className="h-2.5 w-2.5 rounded-full border border-gray-300" style={{ backgroundColor: extractedHex }} />
                  ) : null}
                </div>
                <button
                  type="button"
                  onClick={() => { setReferenceImageUrl(null); setExtractedHex(null); }}
                  className="mt-1 w-full bg-gray-100 py-0.5 text-[10px] text-gray-600 hover:text-ink"
                >
                  Убрать
                </button>
              </div>
            ) : null}
          </div>
        </div>

        {/* Inline Right Panel inside the same canvas (Fabrics / Body / Done) */}
        {activePanel !== 'none' ? (
          <aside ref={drawerRef} className="max-h-[580px] overflow-y-auto border border-gray-200 bg-paper p-5 lg:col-span-5">
            {/* PANEL: FABRICS (NO PRICES SHOWN DURING DESIGN!) */}
            {activePanel === 'fabrics' ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                  <h2 className="font-display text-2xl font-bold">Библиотека тканей</h2>
                  <button type="button" onClick={() => setActivePanel('none')} className="text-xs text-gray-600 hover:text-ink">
                    Скрыть ✕
                  </button>
                </div>

                <p className="text-xs text-gray-600">
                  1. Выберите оттенок · 2. Сравните состав и фактуру · 3. Нажмите, чтобы применить к модели.
                </p>

                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedColorFamily('all')}
                    className={`border px-2.5 py-1 text-xs ${selectedColorFamily === 'all' ? 'border-ink bg-ink text-paper' : 'border-gray-200 bg-milk'}`}
                  >
                    Все
                  </button>
                  {COLOR_FAMILIES.map((cf) => (
                    <button
                      key={cf.id}
                      type="button"
                      onClick={() => setSelectedColorFamily(cf.id)}
                      className={`inline-flex items-center gap-1.5 border px-2.5 py-1 text-xs ${
                        selectedColorFamily === cf.id ? 'border-brand-500 bg-brand-50 text-brand-600 font-semibold' : 'border-gray-200 bg-milk'
                      }`}
                    >
                      <span className="h-3 w-3 rounded-full border border-gray-300" style={{ backgroundColor: cf.swatch }} />
                      {cf.label.split(' ')[0]}
                    </button>
                  ))}
                </div>

                <div className="space-y-2">
                  <input
                    type="search"
                    value={fabricSearch}
                    onChange={(e) => setFabricSearch(e.target.value)}
                    placeholder="Поиск по составу или названию…"
                    className="w-full border border-gray-200 bg-milk px-3 py-2 text-xs"
                  />
                  <div className="flex flex-wrap gap-1">
                    {MATERIAL_FILTERS.map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setSelectedMaterialType(m)}
                        className={`border px-2 py-1 text-[11px] ${selectedMaterialType === m ? 'border-ink bg-ink text-paper' : 'border-gray-200 bg-milk'}`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid gap-2.5">
                  {filteredFabrics.map((fab) => {
                    const active = fab.id === selectedFabric.id;
                    return (
                      <button
                        key={fab.id}
                        type="button"
                        onClick={() => setFabricId(fab.id)}
                        className={`flex items-stretch border text-left transition-colors ${
                          active ? 'border-brand-500 bg-brand-50/40 ring-1 ring-brand-500' : 'border-gray-200 bg-milk hover:border-ink'
                        }`}
                      >
                        <div className={`w-14 shrink-0 fabric-swatch-${fab.texturePattern}`} style={{ backgroundColor: fab.hex }} />
                        <div className="p-2.5 text-xs">
                          <p className="font-semibold text-ink">{fab.name}</p>
                          <p className="text-gray-800">{fab.shadeName} · {fab.materialType}</p>
                          <p className="text-[11px] text-gray-600">{fab.composition} · {fab.weightGsm} г/м²</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}

            {/* PANEL: BODY & MEASUREMENTS (howheight.com-inspired live 3D reshaping) */}
            {activePanel === 'body' ? (
              <div className="space-y-5">
                <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                  <h2 className="font-display text-2xl font-bold">Настроить фигуру</h2>
                  <button type="button" onClick={() => setActivePanel('none')} className="text-xs text-gray-600 hover:text-ink">
                    Скрыть ✕
                  </button>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-gray-600">Тип фигуры</p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'female', label: '♀ Женский' },
                        { id: 'male', label: '♂ Мужской' },
                        { id: 'neutral', label: '○ Нейтральный' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setBodyType(opt.id)}
                        className={`border px-2 py-2.5 text-xs font-semibold transition-colors ${
                          bodyType === opt.id
                            ? 'border-ink bg-ink text-paper'
                            : 'border-gray-200 bg-milk text-ink hover:border-ink'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-4 border-t border-gray-100 pt-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-gray-600">Основные размеры</span>
                    <button
                      type="button"
                      onClick={() => {
                        setBodyType('female');
                        setHeightCm(168);
                        setWeightKg(56);
                        setCustomMeasurements((prev) => ({ ...prev, heightCm: 168 }));
                      }}
                      className="text-xs text-brand-600 hover:underline"
                    >
                      Сбросить
                    </button>
                  </div>

                  <label className="block space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-ink">Рост</span>
                      <span className="font-mono text-sm font-bold text-ink">{heightCm.toFixed(1)} см</span>
                    </div>
                    <input
                      type="range"
                      min={145}
                      max={205}
                      step={0.5}
                      value={heightCm}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setHeightCm(val);
                        setCustomMeasurements((prev) => ({ ...prev, heightCm: Math.round(val) }));
                      }}
                      className="w-full accent-brand-500"
                    />
                    <div className="flex justify-between text-[10px] text-gray-500">
                      <span>145 см</span>
                      <span>175 см</span>
                      <span>205 см</span>
                    </div>
                  </label>

                  <label className="block space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-ink">Вес</span>
                      <span className="font-mono text-sm font-bold text-ink">{weightKg.toFixed(1)} кг</span>
                    </div>
                    <input
                      type="range"
                      min={40}
                      max={130}
                      step={0.5}
                      value={weightKg}
                      onChange={(e) => setWeightKg(Number(e.target.value))}
                      className="w-full accent-brand-500"
                    />
                    <div className="flex justify-between text-[10px] text-gray-500">
                      <span>40 кг</span>
                      <span>85 кг</span>
                      <span>130 кг</span>
                    </div>
                  </label>
                </div>

                <div className="space-y-3 border-t border-gray-100 pt-4">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold uppercase tracking-wider text-gray-600">
                      Точные мерки для ателье (см)
                    </p>
                    <span className="text-[11px] font-semibold text-brand-600">
                      {filledMeasurementsCount}/8 заполнено
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {TAILORING_MEASUREMENT_FIELDS.map((f) => (
                      <label key={f.key} className="space-y-0.5 text-[11px]">
                        <span className="font-medium text-ink">
                          {f.shortLabel} (см){f.requiredForTailoring ? ' *' : ''}
                        </span>
                        <input
                          type="number"
                          inputMode="numeric"
                          placeholder={f.placeholder}
                          value={customMeasurements[f.key] ?? ''}
                          onChange={(e) => {
                            updateMeasure(f.key, e.target.value);
                            setSizeMode('custom');
                          }}
                          className="w-full border border-gray-200 bg-milk px-2.5 py-1.5 text-xs outline-none focus:border-ink"
                        />
                      </label>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSizeMode('custom');
                      saveMeasurements(buyerProfile.savedStandardSize, {
                        ...customMeasurements,
                        heightCm: customMeasurements.heightCm ?? Math.round(heightCm),
                      });
                      setSavedNotice('Точные мерки (см) сохранены в профиле.');
                    }}
                    className="w-full border border-ink bg-milk py-2 text-xs font-semibold text-ink hover:bg-ink hover:text-paper"
                  >
                    Сохранить точные мерки
                  </button>
                  <p className="text-[11px] text-gray-600">
                    Для индивидуального пошива ателье использует именно ваши точные замеры в см — изделие сядет идеально.
                  </p>
                </div>
              </div>
            ) : null}

            {/* PANEL: DONE -> CHOICE "СОХРАНИТЬ" vs "КУПИТЬ" + AUTHOR AGE (<14 PARENT PHONE LIKE IVL) + ATELIER & KASPI */}
            {activePanel === 'done' ? (
              <div className="space-y-5">
                <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                  <h2 className="font-display text-2xl font-bold">
                    {doneStep === 'choice'
                      ? 'Что сделать с дизайном?'
                      : doneStep === 'saved'
                        ? 'Дизайн сохранён'
                        : 'Купить / Заказать пошив'}
                  </h2>
                  <button type="button" onClick={() => setActivePanel('none')} className="text-xs text-gray-600 hover:text-ink">
                    Назад к дизайну ✕
                  </button>
                </div>

                {doneStep === 'choice' ? (
                  <div className="space-y-3">
                    <p className="text-xs leading-relaxed text-gray-600">
                      Ваш дизайн <strong>«{projectTitle}»</strong> ({selectedFabric.name}
                      {placedDetails.length > 0 ? `, деталей на модели: ${placedDetails.length}` : ''}) готов. Выберите дальнейшее действие:
                    </p>

                    <button
                      type="button"
                      onClick={handleSaveOnlyDesign}
                      className="flex w-full items-center justify-between border border-gray-300 bg-milk p-4 text-left transition-colors hover:border-ink"
                    >
                      <div>
                        <p className="text-sm font-bold text-ink">💾 Сохранить в Личный кабинет</p>
                        <p className="mt-0.5 text-xs text-gray-600">
                          Сохранить эскиз, ткань, детали и мерки, чтобы вернуться к ним позже
                        </p>
                      </div>
                      <span className="text-sm font-semibold text-gray-500">→</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setOrderError(null);
                        setDoneStep('buy');
                      }}
                      className="flex w-full items-center justify-between bg-pink-600 p-4 text-left text-white transition-colors hover:bg-pink-700"
                    >
                      <div>
                        <p className="text-sm font-bold">🛍️ Купить / Заказать пошив</p>
                        <p className="mt-0.5 text-xs text-pink-100">
                          Указать возраст автора, выбрать ателье-партнёра и оплатить через Kaspi
                        </p>
                      </div>
                      <span className="text-sm font-semibold">→</span>
                    </button>
                  </div>
                ) : doneStep === 'saved' ? (
                  <div className="space-y-4 text-sm">
                    <Notice kind="success">
                      Дизайн <strong>«{projectTitle}»</strong> сохранён в вашем Личном кабинете вместе с тканью, деталями и размерами.
                    </Notice>
                    <div className="flex flex-col gap-2">
                      <button
                        type="button"
                        onClick={() => setDoneStep('buy')}
                        className="w-full bg-pink-600 py-3 text-xs font-semibold uppercase tracking-wider text-white hover:bg-pink-700"
                      >
                        Перейти к покупке и выбору ателье
                      </button>
                      <Link
                        to="/account?tab=designs"
                        className="block w-full border border-ink py-2.5 text-center text-xs font-semibold"
                      >
                        Открыть мои сохранённые дизайны
                      </Link>
                    </div>
                  </div>
                ) : createdOrder ? (
                  <div className="space-y-4 text-sm">
                    <Notice kind="success">
                      Заказ <strong>{createdOrder.orderNumber}</strong> создан и привязан к ателье <strong>{createdOrder.atelierName}</strong>.
                    </Notice>
                    <div className="space-y-2 border border-gray-200 bg-milk p-4">
                      <p className="font-semibold">Оплата через Kaspi</p>
                      <p className="text-lg font-bold text-brand-600">{formatKzt(createdOrder.totalKzt)}</p>
                      {createdOrder.authorAge ? (
                        <p className="text-xs text-gray-700">
                          Возраст автора: <strong>{createdOrder.authorAge} лет</strong>
                          {createdOrder.parentPhone
                            ? ` · Родитель: ${createdOrder.parentName || 'представитель'} (${createdOrder.parentPhone})`
                            : ''}
                        </p>
                      ) : null}
                      {createdOrder.kaspiQrDataUrl ? (
                        <img src={createdOrder.kaspiQrDataUrl} alt="Kaspi QR ателье" className="mx-auto max-h-48 border border-gray-200 bg-paper p-2" />
                      ) : null}
                      {createdOrder.kaspiPhone ? (
                        <p className="text-xs">
                          Номер получателя Kaspi: <strong className="text-ink">{createdOrder.kaspiPhone}</strong>
                        </p>
                      ) : (
                        <p className="text-xs text-gray-600">
                          Ателье не указало Kaspi QR/номер — уточните реквизиты напрямую по контактам ателье.
                        </p>
                      )}
                      <p className="text-[11px] text-gray-600">
                        В комментарии к переводу укажите номер заказа: <strong>{createdOrder.orderNumber}</strong>.
                      </p>
                    </div>

                    {createdOrder.paymentStatus === 'pending' ? (
                      <button
                        type="button"
                        onClick={() => markKaspiTransferSent(createdOrder.id)}
                        className="w-full bg-brand-500 py-3 text-xs font-semibold uppercase tracking-wider text-paper hover:bg-brand-600"
                      >
                        Я оплатил(а) через Kaspi — отправить на проверку
                      </button>
                    ) : (
                      <Notice kind="info">
                        Статус оплаты: <strong>{createdOrder.paymentStatus === 'paid' ? 'Подтверждена ателье' : 'Ожидает проверки перевода ателье'}</strong>.
                      </Notice>
                    )}

                    <Link to="/account?tab=orders" className="block w-full border border-ink py-2.5 text-center text-xs font-semibold">
                      Отслеживать заказ в Личном кабинете
                    </Link>
                  </div>
                ) : (
                  <form onSubmit={handleCreateAtelierOrder} className="space-y-4 text-sm">
                    <button
                      type="button"
                      onClick={() => setDoneStep('choice')}
                      className="text-xs font-medium text-gray-600 hover:text-ink"
                    >
                      ← Назад к выбору (Сохранить / Купить)
                    </button>

                    {orderError ? <Notice kind="error">{orderError}</Notice> : null}

                    {/* Exact Individual Tailoring Measurements (cm) required before custom sewing order */}
                    <div className="space-y-2.5 border border-brand-500/30 bg-brand-50/30 p-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-bold text-ink">
                          Точные мерки для пошива (см) *
                        </p>
                        <span className="text-[11px] font-semibold text-brand-600">
                          {filledMeasurementsCount}/8
                        </span>
                      </div>
                      <p className="text-[11px] leading-relaxed text-gray-600">
                        Укажите ваши реальные обхваты (грудь, талия, бёдра, рост и доп. параметры) — ателье раскроит изделие точно по фигуре, а не примерно.
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        {TAILORING_MEASUREMENT_FIELDS.map((f) => (
                          <label key={f.key} className="space-y-0.5 text-[11px]">
                            <span className="font-semibold text-ink">
                              {f.shortLabel} (см){f.requiredForTailoring ? ' *' : ''}
                            </span>
                            <input
                              type="number"
                              inputMode="numeric"
                              min={30}
                              max={250}
                              required={Boolean(f.requiredForTailoring)}
                              placeholder={`Напр. ${f.placeholder}`}
                              value={
                                f.key === 'heightCm'
                                  ? (customMeasurements.heightCm ?? Math.round(heightCm))
                                  : (customMeasurements[f.key] ?? '')
                              }
                              onChange={(e) => {
                                updateMeasure(f.key, e.target.value);
                                setSizeMode('custom');
                              }}
                              className="w-full border border-gray-200 bg-paper px-2.5 py-1.5 text-xs outline-none focus:border-ink"
                            />
                          </label>
                        ))}
                      </div>
                    </div>

                    {/* Author Age & Mandatory Parental Contact for < 14 (IVL-style verification) */}
                    <div className="space-y-3 border border-gray-200 bg-milk p-3.5">
                      <div>
                        <label htmlFor="cr-author-age" className="block text-xs font-semibold text-ink">
                          Возраст автора дизайна (полных лет) *
                        </label>
                        <input
                          id="cr-author-age"
                          type="number"
                          inputMode="numeric"
                          min={4}
                          max={110}
                          required
                          placeholder="Например: 13 или 18"
                          value={authorAgeInput}
                          onChange={(e) => setAuthorAgeInput(e.target.value)}
                          className="mt-1 w-full border border-gray-200 bg-paper px-3 py-2 text-sm outline-none focus:border-ink"
                        />
                      </div>

                      {isMinorAuthor ? (
                        <div className="space-y-2.5 border border-amber-300 bg-amber-50/90 p-3 text-xs">
                          <p className="font-semibold text-amber-900">
                            Автору меньше 14 лет — укажите контакты родителя / законного представителя
                          </p>
                          <p className="text-[11px] leading-relaxed text-amber-800">
                            Как при оформлении билетов и заказов для несовершеннолетних, подтверждение и оплата через Kaspi проходят через родителя.
                          </p>
                          <div>
                            <label htmlFor="cr-parent-name" className="block font-semibold text-ink">
                              Имя родителя / представителя *
                            </label>
                            <input
                              id="cr-parent-name"
                              required
                              placeholder="Например: Айгуль (мама)"
                              value={parentName}
                              onChange={(e) => setParentName(e.target.value)}
                              className="mt-1 w-full border border-amber-300 bg-paper px-3 py-2 text-xs outline-none focus:border-ink"
                            />
                          </div>
                          <div>
                            <label htmlFor="cr-parent-phone" className="block font-semibold text-ink">
                              Номер телефона родителя (для Kaspi и связи) *
                            </label>
                            <input
                              id="cr-parent-phone"
                              type="tel"
                              required
                              autoComplete="tel"
                              placeholder="+7 (701) 000-00-00"
                              value={parentPhone}
                              onChange={(e) => setParentPhone(e.target.value)}
                              className="mt-1 w-full border border-amber-300 bg-paper px-3 py-2 text-xs outline-none focus:border-ink"
                            />
                          </div>
                          <label className="flex cursor-pointer items-start gap-2 pt-1 text-[11px] text-amber-950">
                            <input
                              type="checkbox"
                              checked={parentConsent}
                              onChange={(e) => setParentConsent(e.target.checked)}
                              className="mt-0.5 h-4 w-4 accent-brand-500"
                            />
                            <span>Подтверждаю согласие родителя / законного представителя на заказ и оплату</span>
                          </label>
                        </div>
                      ) : null}
                    </div>

                    {approvedAteliers.length === 0 ? (
                      <div className="space-y-3 border border-gray-200 bg-milk p-4 text-sm">
                        <p className="font-semibold text-ink">Подключённых ателье-партнёров пока нет</p>
                        <p className="text-xs leading-relaxed text-gray-600">
                          SAMMI не показывает выдуманных исполнителей. Вы можете сохранить дизайн сейчас — как только реальное ателье пройдёт проверку администратора, оно появится здесь с реальными ценами и Kaspi-реквизитами.
                        </p>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={handleSaveOnlyDesign}
                            className="bg-ink px-4 py-2 text-xs font-semibold text-paper"
                          >
                            💾 Сохранить дизайн
                          </button>
                          <Link to="/atelier" className="border border-gray-300 px-4 py-2 text-xs font-medium">
                            Подключить ателье
                          </Link>
                        </div>
                      </div>
                    ) : (
                      <>
                        <p className="text-xs text-gray-600">
                          Выберите действующее ателье-партнёра SAMMI. Стоимость изготовления рассчитывается после выбора ателье.
                        </p>

                        <div className="space-y-2.5">
                          {approvedAteliers.map((at) => {
                            const active = selectedAtelierId === at.id;
                            const avg = averageRating(at.reviews);
                            return (
                              <button
                                key={at.id}
                                type="button"
                                onClick={() => setSelectedAtelierId(at.id)}
                                className={`w-full border p-3.5 text-left transition-colors ${
                                  active ? 'border-brand-500 bg-brand-50/50' : 'border-gray-200 bg-milk hover:border-ink'
                                }`}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <p className="font-semibold text-ink">{at.name}</p>
                                  <span className="text-xs text-gray-600">
                                    {avg ? `★ ${avg} (${at.reviews.length})` : 'Нет отзывов'}
                                  </span>
                                </div>
                                <p className="mt-1 text-xs text-gray-600">{at.city} · {at.turnaroundDays}</p>
                                <p className="mt-1 text-xs text-gray-800">{at.description}</p>
                                <p className="mt-1.5 text-[11px] text-gray-600">Контакты: {at.contactPhone} · {at.contactEmail}</p>
                              </button>
                            );
                          })}
                        </div>

                        {selectedAtelier ? (
                          <div className="space-y-3 border-t border-gray-200 pt-4">
                            <div className="flex items-baseline justify-between bg-milk p-3">
                              <span className="text-xs text-gray-600">Стоимость изготовления в «{selectedAtelier.name}»</span>
                              <span className="font-display text-2xl font-bold text-brand-600">
                                {formatKzt(
                                  calculateAtelierOrderPriceKzt(
                                    garmentType,
                                    selectedFabric,
                                    details.printText.trim().length > 0,
                                    selectedAtelier,
                                  ),
                                )}
                              </span>
                            </div>
                            {!isMinorAuthor ? (
                              <div>
                                <label htmlFor="cr-phone" className="block text-xs font-semibold">Ваш номер телефона (для Kaspi)</label>
                                <input
                                  id="cr-phone"
                                  type="tel"
                                  required
                                  autoComplete="tel"
                                  placeholder="+7 (701) 000-00-00"
                                  value={orderPhone}
                                  onChange={(e) => setOrderPhone(e.target.value)}
                                  className="mt-1 w-full border border-gray-200 bg-milk px-3 py-2.5 text-sm"
                                />
                              </div>
                            ) : null}
                            <div className="grid grid-cols-2 gap-2">
                              <div>
                                <label htmlFor="cr-city" className="block text-xs font-semibold">Город</label>
                                <input id="cr-city" value={orderCity} onChange={(e) => setOrderCity(e.target.value)} className="mt-1 w-full border border-gray-200 bg-milk px-3 py-2 text-xs" />
                              </div>
                              <div>
                                <label htmlFor="cr-addr" className="block text-xs font-semibold">Адрес</label>
                                <input id="cr-addr" value={orderAddress} onChange={(e) => setOrderAddress(e.target.value)} placeholder="Улица, дом" className="mt-1 w-full border border-gray-200 bg-milk px-3 py-2 text-xs" />
                              </div>
                            </div>
                            <button type="submit" className="w-full bg-pink-600 py-3 text-xs font-semibold uppercase tracking-wider text-white hover:bg-pink-700">
                              Перейти к оплате через Kaspi
                            </button>
                          </div>
                        ) : null}
                      </>
                    )}
                  </form>
                )}
              </div>
            ) : null}
          </aside>
        ) : null}
      </div>

      {/* BOTTOM CHAT AREA ON THE SAME CANVAS (matching wireframe sketch!) */}
      <section aria-label="Диалог с AI и загрузка фото" className="mt-4 border border-gray-200 bg-paper">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 px-4 py-2.5 text-xs">
          <span className="font-semibold text-ink">AI-чат дизайна и референсы</span>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className={aiStatus?.configured ? 'font-medium text-emerald-700' : 'text-gray-600'}>
              {aiStatus?.configured
                ? `● Gemini AI подключён (${aiStatus.model} · текст + фото)`
                : 'Gemini AI не подключён'}
            </span>
            {aiStatus?.mode !== 'server' && aiStatus?.mode !== 'firebase' ? (
              <button
                type="button"
                onClick={() => setShowKeyInput((v) => !v)}
                className="border border-brand-500/40 bg-brand-50 px-2.5 py-1 text-[11px] font-semibold text-brand-600 hover:bg-brand-100"
              >
                {aiStatus?.configured ? 'Изменить ключ Gemini' : 'Подключить Gemini API'}
              </button>
            ) : null}
          </div>
        </div>

        {showKeyInput ? (
          <div className="flex flex-wrap items-center gap-2 border-b border-gray-100 bg-milk px-4 py-2.5 text-xs">
            <input
              type="password"
              value={geminiKeyInput}
              onChange={(e) => setGeminiKeyInput(e.target.value)}
              placeholder="Вставьте бесплатный GEMINI_API_KEY из aistudio.google.com"
              className="min-w-[220px] flex-1 border border-gray-200 bg-paper px-3 py-1.5 text-xs"
            />
            <button
              type="button"
              onClick={() => {
                setSavedBrowserGeminiKey(geminiKeyInput);
                setShowKeyInput(false);
                void fetchGeminiStatus().then(setAiStatus);
              }}
              className="bg-ink px-3 py-1.5 font-semibold text-paper hover:bg-brand-500"
            >
              Сохранить в браузере
            </button>
          </div>
        ) : null}

        {/* Conversation history */}
        <div className="max-h-48 space-y-2.5 overflow-y-auto px-4 py-3 text-sm">
          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex ${m.sender === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[85%] space-y-2 px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-line ${
                  m.sender === 'user'
                    ? 'bg-ink text-paper'
                    : 'border border-gray-200 bg-milk text-ink'
                }`}
              >
                {m.imageUrl ? (
                  <img src={m.imageUrl} alt="Загруженный референс" className="max-h-28 border border-gray-300 object-cover" />
                ) : null}
                <p>{m.text}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Pending image preview */}
        {pendingPhotoUrl ? (
          <div className="flex items-center gap-3 border-t border-gray-100 bg-milk px-4 py-2 text-xs">
            <img src={pendingPhotoUrl} alt="Превью фото" className="h-12 w-10 border border-gray-300 object-cover" />
            <span className="text-gray-800">Референс прикреплён — нажмите «Отправить»</span>
            <button type="button" onClick={() => setPendingPhotoUrl(null)} className="ml-auto text-danger underline">
              Удалить
            </button>
          </div>
        ) : null}

        {/* Input bar with Photo Upload button — mobile-first clean layout */}
        <form onSubmit={(e) => void handleSendChat(e)} className="flex flex-col gap-2 border-t border-gray-200 p-3 sm:flex-row sm:items-center">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handlePhotoSelected}
            className="hidden"
          />

          <label htmlFor="ai-chat-input" className="sr-only">Опишите дизайн одежды</label>
          <input
            id="ai-chat-input"
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
            placeholder="Опишите идею: чёрное пальто, карманы, свободная посадка..."
            className="w-full min-w-0 flex-1 border border-gray-200 bg-milk px-4 py-2.5 text-sm outline-none focus:border-ink"
          />

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex-1 border border-gray-300 bg-milk px-3.5 py-2.5 text-xs font-medium text-ink transition-colors hover:border-ink sm:flex-none"
              title="Загрузить фото одежды, референс из Pinterest или рисунок от руки"
            >
              📎 Фото / эскиз
            </button>

            <button
              type="submit"
              disabled={aiBusy || (!chatInput.trim() && !pendingPhotoUrl)}
              className="flex-1 bg-brand-500 px-5 py-2.5 text-sm font-semibold text-paper transition-colors hover:bg-brand-600 disabled:opacity-40 sm:flex-none"
            >
              {aiBusy ? 'Анализ…' : 'Отправить'}
            </button>
          </div>
        </form>
      </section>
    </main>
  );
}
