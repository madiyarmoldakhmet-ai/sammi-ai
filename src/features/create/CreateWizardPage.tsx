import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { COLOR_FAMILIES, CREATE_GARMENT_OPTIONS } from '@/features/platform/platformData';
import { calculateAtelierOrderPriceKzt, usePlatformStore } from '@/features/platform/platformStore';
import {
  STANDARD_SIZES,
  averageRating,
  formatKzt,
  type ColorFamilyId,
  type CreateGarmentDetails,
  type CreateGarmentType,
  type CustomDesignProject,
  type CustomMeasurements,
  type FabricMaterialType,
  type SizeSelection,
  type StandardSize,
} from '@/features/platform/types';
import { Notice } from '@/shared/ui/ui';
import {
  fetchGeminiStatus,
  getSavedBrowserGeminiKey,
  sendGeminiCreateChat,
  setSavedBrowserGeminiKey,
  type GeminiStatus,
} from './createAiClient';
import { ThreeGarmentViewer, type BodyType, type ViewDirectionIndex } from './ThreeGarmentViewer';
import { DEFAULT_GARMENT_DETAILS, interpretDesignPrompt, pickMatchingFabric } from './promptParser';

type SidePanel = 'none' | 'details' | 'fabrics' | 'body' | 'done';

interface ChatMessage {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  imageUrl?: string;
}

const MATERIAL_FILTERS: readonly ('Все' | FabricMaterialType)[] = [
  'Все', 'Хлопок', 'Шерсть', 'Деним', 'Шёлк', 'Лён', 'Полиэстер',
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

  // Registration form state (required before first entry into CREATE)
  const [regContact, setRegContact] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regNickname, setRegNickname] = useState('');
  const [regError, setRegError] = useState<string | null>(null);

  // Optional first-entry sizing modal
  const [showSizeModal, setShowSizeModal] = useState(false);
  const [sizeMode, setSizeMode] = useState<'standard' | 'custom' | 'skipped'>('standard');
  const [standardSize, setStandardSize] = useState<StandardSize>(buyerProfile.savedStandardSize);
  const [customMeasurements, setCustomMeasurements] = useState<CustomMeasurements>(buyerProfile.savedMeasurements);

  // Unified workspace state
  const [projectId] = useState(() => `design-${Date.now().toString(36)}`);
  const [activePanel, setActivePanel] = useState<SidePanel>('none');
  const [directionIndex, setDirectionIndex] = useState<ViewDirectionIndex>(0);
  const [bodyType, setBodyType] = useState<BodyType>('female');
  const [heightCm, setHeightCm] = useState<number>(buyerProfile.savedMeasurements.heightCm ?? 168);
  const [weightKg, setWeightKg] = useState<number>(56);
  const [garmentType, setGarmentType] = useState<CreateGarmentType>('coat');
  const [projectTitle, setProjectTitle] = useState('Мой дизайн SAMMI');
  const [fabricId, setFabricId] = useState<string>(fabrics[0]?.id ?? 'fab-violet-cotton');
  const [details, setDetails] = useState<CreateGarmentDetails>(DEFAULT_GARMENT_DETAILS.coat);
  const [referenceImageUrl, setReferenceImageUrl] = useState<string | null>(null);
  const [extractedHex, setExtractedHex] = useState<string | null>(null);

  // Fabric panel filters
  const [selectedColorFamily, setSelectedColorFamily] = useState<ColorFamilyId | 'all'>('purple');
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
      text: 'Опишите идею текстом или прикрепите фото/эскиз — я разберу конструкцию, подберу оттенок ткани и обновлю 3D-модель. Для тонкой настройки используйте кнопки «Детали» и «Ткани» сверху.',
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

  // "Готово" (Atelier selection & Kaspi payment) state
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

  // 1. Registration Gate before first entry into CREATE
  if (!registeredUser) {
    function handleRegister(e: FormEvent) {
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
      if (regNickname.trim().length < 2) {
        setRegError('Укажите никнейм (от 2 символов).');
        return;
      }
      registerCreateUser({ contact: regContact.trim(), nickname: regNickname.trim() });
      setShowSizeModal(true);
    }

    return (
      <main className="mx-auto max-w-md px-4 py-14 sm:px-6">
        <div className="space-y-6 border border-gray-200 bg-paper p-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-500">
              SAMMI CREATE · Вход в мастерскую
            </p>
            <h1 className="mt-2 font-display text-4xl font-bold">Регистрация</h1>
            <p className="mt-2 text-sm text-gray-600">
              Чтобы создавать дизайны, сохранять проекты и заказывать пошив в ателье, создайте профиль.
            </p>
          </div>

          {regError ? <Notice kind="error">{regError}</Notice> : null}

          <form onSubmit={handleRegister} className="space-y-4 text-sm">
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
                autoComplete="new-password"
                placeholder="Минимум 6 символов"
                value={regPassword}
                onChange={(e) => setRegPassword(e.target.value)}
                className="mt-1.5 w-full border border-gray-200 bg-milk px-4 py-3 outline-none focus:border-ink"
              />
            </div>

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

            <button
              type="submit"
              className="w-full bg-brand-500 py-3.5 text-sm font-semibold uppercase tracking-[0.14em] text-paper transition-colors hover:bg-brand-600"
            >
              Зарегистрироваться и открыть CREATE
            </button>
          </form>
        </div>
      </main>
    );
  }

  function handleRotateClockwise() {
    setDirectionIndex((prev) => ((prev + 1) % 4) as ViewDirectionIndex);
  }

  function handleSelectGarment(next: CreateGarmentType) {
    setGarmentType(next);
    setDetails({ ...DEFAULT_GARMENT_DETAILS[next] });
    const label = CREATE_GARMENT_OPTIONS.find((g) => g.id === next)?.label ?? 'Изделие';
    setProjectTitle(`Мой дизайн: ${label}`);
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
        if (res.garmentType && res.garmentType !== garmentType) {
          setGarmentType(res.garmentType);
          setDetails({ ...DEFAULT_GARMENT_DETAILS[res.garmentType], ...res.detailsPatch });
        } else {
          setDetails((prev) => ({ ...prev, ...res.detailsPatch }));
        }
        if (res.colorFamily) setSelectedColorFamily(res.colorFamily);
        const matchedFabric = pickMatchingFabric(fabrics, res.colorFamily, res.materialType);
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
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            sender: 'assistant',
            text: `Ошибка обращения к Gemini API: ${err instanceof Error ? err.message : 'неизвестная ошибка'}. Попробуйте ещё раз или настройте детали вручную.`,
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
      const parsed = interpretDesignPrompt(text, garmentType);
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

  function buildProject(): CustomDesignProject {
    const sizing: SizeSelection =
      sizeMode === 'standard'
        ? { mode: 'standard', standardSize }
        : sizeMode === 'custom'
          ? { mode: 'custom', custom: customMeasurements }
          : { mode: 'skipped' };
    const now = new Date().toISOString();
    const gLabel = CREATE_GARMENT_OPTIONS.find((g) => g.id === garmentType)?.label ?? 'Изделие';
    return {
      id: projectId,
      title: projectTitle.trim() || `SAMMI ${gLabel}`,
      garmentType,
      prompt: messages.filter((m) => m.sender === 'user').map((m) => m.text).join(' | ') || gLabel,
      aiSummary: `${gLabel}, ткань ${selectedFabric.name} (${selectedFabric.shadeName})`,
      aiStyleNotes: [`Посадка: ${details.fit}`, `Длина: ${details.length}`],
      fabricId: selectedFabric.id,
      details,
      sizing,
      referenceImageUrl,
      createdAt: now,
      updatedAt: now,
    };
  }

  function handleOpenDonePanel() {
    const proj = buildProject();
    saveDesignProject(proj);
    setSavedNotice(`Дизайн «${proj.title}» сохранён в Личном кабинете.`);
    setCreatedOrderId(null);
    setActivePanel('done');
  }

  function handleCreateAtelierOrder(e: FormEvent) {
    e.preventDefault();
    setOrderError(null);
    if (!selectedAtelier) {
      setOrderError('Выберите ателье-партнёра.');
      return;
    }
    if (orderPhone.trim().length < 6) {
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
      buyerPhone: orderPhone.trim(),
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
                  Укажите ваш размер
                </h2>
                <p className="mt-1 text-xs text-gray-600">
                  Необязательно — вы можете пропустить и указать параметры позже.
                </p>
              </div>
              <button
                type="button"
                aria-label="Закрыть окно размеров"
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

            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={() => setSizeMode('standard')}
                className={`flex-1 border py-2.5 text-xs font-semibold ${
                  sizeMode === 'standard' ? 'border-brand-500 bg-brand-50 text-brand-600' : 'border-gray-200 bg-milk'
                }`}
              >
                Стандартный размер (XS–XXL)
              </button>
              <button
                type="button"
                onClick={() => setSizeMode('custom')}
                className={`flex-1 border py-2.5 text-xs font-semibold ${
                  sizeMode === 'custom' ? 'border-brand-500 bg-brand-50 text-brand-600' : 'border-gray-200 bg-milk'
                }`}
              >
                Индивидуальные параметры (см)
              </button>
            </div>

            {sizeMode === 'standard' ? (
              <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-6">
                {STANDARD_SIZES.map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setStandardSize(sz)}
                    className={`border py-3 text-sm font-semibold ${
                      standardSize === sz ? 'border-ink bg-ink text-paper' : 'border-gray-200 bg-milk hover:border-ink'
                    }`}
                  >
                    {sz}
                  </button>
                ))}
              </div>
            ) : (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {[
                  { key: 'heightCm', label: 'Рост (см)' },
                  { key: 'chestCm', label: 'Грудь (см)' },
                  { key: 'waistCm', label: 'Талия (см)' },
                  { key: 'hipsCm', label: 'Бёдра (см)' },
                  { key: 'shoulderWidthCm', label: 'Плечи (см)' },
                  { key: 'sleeveLengthCm', label: 'Длина рукава (см)' },
                  { key: 'garmentLengthCm', label: 'Длина изделия (см)' },
                  { key: 'inseamCm', label: 'Длина ноги (см)' },
                ].map((f) => (
                  <label key={f.key} className="space-y-1 text-xs">
                    <span className="font-medium text-ink">{f.label}</span>
                    <input
                      type="number"
                      inputMode="numeric"
                      value={customMeasurements[f.key as keyof CustomMeasurements] ?? ''}
                      onChange={(e) => updateMeasure(f.key as keyof CustomMeasurements, e.target.value)}
                      className="w-full border border-gray-200 bg-milk px-3 py-2 text-sm"
                    />
                  </label>
                ))}
              </div>
            )}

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
                  saveMeasurements(standardSize, customMeasurements);
                  markSizePromptSeen();
                  setShowSizeModal(false);
                }}
                className="bg-ink px-6 py-2.5 text-sm font-semibold text-paper hover:bg-brand-500"
              >
                Сохранить и перейти в CREATE
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Top Single-Canvas Control Bar: GREEN "Детали", "Ткани", "Размеры", PINK "Готово" */}
      <div className="flex flex-wrap items-center justify-between gap-3 border border-gray-200 bg-paper px-4 py-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setActivePanel((p) => (p === 'details' ? 'none' : 'details'))}
            aria-expanded={activePanel === 'details'}
            className={`px-5 py-2.5 text-sm font-semibold text-white transition-colors ${
              activePanel === 'details' ? 'bg-emerald-700 ring-2 ring-emerald-400' : 'bg-emerald-600 hover:bg-emerald-700'
            }`}
          >
            Детали
          </button>

          <button
            type="button"
            onClick={() => setActivePanel((p) => (p === 'fabrics' ? 'none' : 'fabrics'))}
            aria-expanded={activePanel === 'fabrics'}
            className={`border px-5 py-2.5 text-sm font-semibold transition-colors ${
              activePanel === 'fabrics'
                ? 'border-brand-600 bg-brand-500 text-paper'
                : 'border-brand-500 bg-brand-50 text-brand-600 hover:bg-brand-100'
            }`}
          >
            Ткани
          </button>

          <button
            type="button"
            onClick={() => setActivePanel((p) => (p === 'body' ? 'none' : 'body'))}
            aria-expanded={activePanel === 'body'}
            className={`border px-4 py-2.5 text-xs font-semibold transition-colors ${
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
            className="border border-gray-200 bg-milk px-3.5 py-2.5 text-xs font-medium text-gray-800 hover:border-ink"
          >
            Размер: {sizeMode === 'standard' ? standardSize : sizeMode === 'custom' ? 'Свои мерки' : 'Не указан'}
          </button>
        </div>

        <div className="flex items-center gap-3">
          <span className="hidden text-xs text-gray-600 md:inline">
            Профиль: <strong className="text-ink">{registeredUser.nickname}</strong>
          </span>
          <button
            type="button"
            onClick={handleOpenDonePanel}
            className="bg-pink-600 px-6 py-2.5 text-sm font-semibold uppercase tracking-[0.12em] text-white transition-colors hover:bg-pink-700"
          >
            Готово
          </button>
        </div>
      </div>

      {savedNotice && activePanel !== 'done' ? (
        <div className="mt-3"><Notice kind="success">{savedNotice}</Notice></div>
      ) : null}

      {/* UNIFIED SINGLE CANVAS: 3D Model + Inline Active Drawer (Details / Fabrics / Done-Atelier) */}
      <div className="mt-4 grid gap-4 lg:grid-cols-12">
        {/* Left/Center: 3D Rotatable Model + Reference Photo Thumbnail */}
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
            />

            {referenceImageUrl ? (
              <div className="absolute right-4 top-4 z-10 w-24 border border-gray-300 bg-paper p-1 shadow-md sm:w-28">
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

        {/* Inline Right Panel inside the same canvas (never navigates away) */}
        {activePanel !== 'none' ? (
          <aside ref={drawerRef} className="max-h-[560px] overflow-y-auto border border-gray-200 bg-paper p-5 lg:col-span-5">
            {/* PANEL: DETAILS (GREEN BUTTON) */}
            {activePanel === 'details' ? (
              <div className="space-y-5">
                <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                  <h2 className="font-display text-2xl font-bold">Детали изделия</h2>
                  <button type="button" onClick={() => setActivePanel('none')} className="text-xs text-gray-600 hover:text-ink">
                    Скрыть ✕
                  </button>
                </div>

                {/* Garment type quick selector */}
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-gray-600">Тип изделия</p>
                  <div className="flex flex-wrap gap-1.5">
                    {CREATE_GARMENT_OPTIONS.map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => handleSelectGarment(g.id)}
                        className={`border px-3 py-1.5 text-xs font-medium ${
                          garmentType === g.id ? 'border-ink bg-ink text-paper' : 'border-gray-200 bg-milk hover:border-ink'
                        }`}
                      >
                        {g.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2 text-xs">
                  <label className="space-y-1">
                    <span className="font-semibold">Карманы</span>
                    <select value={details.pockets} onChange={(e) => setDetails({ ...details, pockets: e.target.value as CreateGarmentDetails['pockets'] })} className="w-full border border-gray-200 bg-milk px-2.5 py-2">
                      <option value="none">Без карманов</option>
                      <option value="patch">Накладные</option>
                      <option value="welt">Прорезные</option>
                      <option value="kangaroo">Кенгуру</option>
                      <option value="cargo">Карго</option>
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="font-semibold">Пуговицы</span>
                    <select value={details.buttons} onChange={(e) => setDetails({ ...details, buttons: e.target.value as CreateGarmentDetails['buttons'] })} className="w-full border border-gray-200 bg-milk px-2.5 py-2">
                      <option value="none">Без пуговиц</option>
                      <option value="minimal">Минималистичные</option>
                      <option value="horn">Роговые</option>
                      <option value="metal">Металлические</option>
                      <option value="concealed">Скрытая планка</option>
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="font-semibold">Молния</span>
                    <select value={details.zipper} onChange={(e) => setDetails({ ...details, zipper: e.target.value as CreateGarmentDetails['zipper'] })} className="w-full border border-gray-200 bg-milk px-2.5 py-2">
                      <option value="none">Без молнии</option>
                      <option value="front_full">Полная спереди</option>
                      <option value="half_zip">Половинная</option>
                      <option value="hidden_side">Потайная боковая</option>
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="font-semibold">Воротник</span>
                    <select value={details.collar} onChange={(e) => setDetails({ ...details, collar: e.target.value as CreateGarmentDetails['collar'] })} className="w-full border border-gray-200 bg-milk px-2.5 py-2">
                      <option value="crew">Круглый</option>
                      <option value="classic">Классический</option>
                      <option value="stand">Стойка</option>
                      <option value="lapel">Лацканы</option>
                      <option value="v_neck">V-вырез</option>
                      <option value="hood">Капюшон</option>
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="font-semibold">Рукава</span>
                    <select value={details.sleeves} onChange={(e) => setDetails({ ...details, sleeves: e.target.value as CreateGarmentDetails['sleeves'] })} className="w-full border border-gray-200 bg-milk px-2.5 py-2">
                      <option value="short">Короткие</option>
                      <option value="long">Длинные</option>
                      <option value="dropped">Спущенное плечо</option>
                      <option value="raglan">Реглан</option>
                      <option value="sleeveless">Без рукавов</option>
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="font-semibold">Манжеты</span>
                    <select value={details.cuffs} onChange={(e) => setDetails({ ...details, cuffs: e.target.value as CreateGarmentDetails['cuffs'] })} className="w-full border border-gray-200 bg-milk px-2.5 py-2">
                      <option value="none">Без манжет</option>
                      <option value="ribbed">Резинка</option>
                      <option value="buttoned">На пуговицах</option>
                      <option value="raw">Свободный край</option>
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="font-semibold">Длина</span>
                    <select value={details.length} onChange={(e) => setDetails({ ...details, length: e.target.value as CreateGarmentDetails['length'] })} className="w-full border border-gray-200 bg-milk px-2.5 py-2">
                      <option value="cropped">Укороченная</option>
                      <option value="regular">Стандартная</option>
                      <option value="elongated">Удлинённая</option>
                      <option value="midi">Миди</option>
                      <option value="maxi">Макси</option>
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="font-semibold">Форма / посадка</span>
                    <select value={details.fit} onChange={(e) => setDetails({ ...details, fit: e.target.value as CreateGarmentDetails['fit'] })} className="w-full border border-gray-200 bg-milk px-2.5 py-2">
                      <option value="slim">Приталенная</option>
                      <option value="regular">Прямая</option>
                      <option value="relaxed">Свободная</option>
                      <option value="oversized">Oversized</option>
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="font-semibold">Узор</span>
                    <select value={details.pattern} onChange={(e) => setDetails({ ...details, pattern: e.target.value as CreateGarmentDetails['pattern'] })} className="w-full border border-gray-200 bg-milk px-2.5 py-2">
                      <option value="solid">Однотонный</option>
                      <option value="minimal_stripe">Полосы</option>
                      <option value="geometric">Геометрия</option>
                      <option value="monogram">Монограмма SAMMI</option>
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="font-semibold">Надпись / принт</span>
                    <input value={details.printText} maxLength={22} placeholder="Текст на изделии" onChange={(e) => setDetails({ ...details, printText: e.target.value })} className="w-full border border-gray-200 bg-milk px-2.5 py-2" />
                  </label>
                </div>

                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold">
                  <input type="checkbox" checked={details.hood} onChange={(e) => setDetails({ ...details, hood: e.target.checked })} className="h-4 w-4 accent-brand-500" />
                  Капюшон
                </label>

                {/* Locked / future elements with Lock icon */}
                <div className="space-y-2 border-t border-gray-100 pt-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-600">
                    Дополнительные модули (скоро)
                  </p>
                  {LOCKED_PREMIUM_DETAILS.map((item) => (
                    <button
                      key={item.name}
                      type="button"
                      disabled
                      className="flex w-full cursor-not-allowed items-center justify-between border border-dashed border-gray-200 bg-gray-50 px-3 py-2 text-left text-xs text-gray-400"
                    >
                      <span>🔒 {item.name}</span>
                      <span className="text-[10px]">{item.reason}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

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

                <div className="space-y-2 border-t border-gray-100 pt-4">
                  <p className="text-xs font-semibold uppercase tracking-wider text-gray-600">Стандартный размер</p>
                  <div className="grid grid-cols-6 gap-1.5">
                    {STANDARD_SIZES.map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => {
                          setSizeMode('standard');
                          setStandardSize(sz);
                          saveMeasurements(sz, { ...customMeasurements, heightCm: Math.round(heightCm) });
                        }}
                        className={`border py-2 text-xs font-semibold ${
                          sizeMode === 'standard' && standardSize === sz
                            ? 'border-ink bg-ink text-paper'
                            : 'border-gray-200 bg-milk hover:border-ink'
                        }`}
                      >
                        {sz}
                      </button>
                    ))}
                  </div>
                  <p className="text-[11px] text-gray-600">
                    Параметры фигуры меняют 3D-модель в реальном времени и сохраняются в заказе для ателье.
                  </p>
                </div>
              </div>
            ) : null}

            {/* PANEL: DONE -> REAL PARTNER ATELIERS & KASPI QR (PRICE APPEARS ONLY HERE!) */}
            {activePanel === 'done' ? (
              <div className="space-y-5">
                <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                  <h2 className="font-display text-2xl font-bold">Выбор ателье</h2>
                  <button type="button" onClick={() => setActivePanel('none')} className="text-xs text-gray-600 hover:text-ink">
                    Назад к дизайну ✕
                  </button>
                </div>

                {createdOrder ? (
                  <div className="space-y-4 text-sm">
                    <Notice kind="success">
                      Заказ <strong>{createdOrder.orderNumber}</strong> создан и привязан к ателье <strong>{createdOrder.atelierName}</strong>.
                    </Notice>
                    <div className="space-y-2 border border-gray-200 bg-milk p-4">
                      <p className="font-semibold">Оплата через Kaspi</p>
                      <p className="text-lg font-bold text-brand-600">{formatKzt(createdOrder.totalKzt)}</p>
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
                ) : approvedAteliers.length === 0 ? (
                  <div className="space-y-4 border border-gray-200 bg-milk p-5 text-sm">
                    <p className="font-semibold text-ink">Подключённых ателье-партнёров пока нет</p>
                    <p className="text-xs leading-relaxed text-gray-600">
                      SAMMI не показывает выдуманных исполнителей. Ваш дизайн уже сохранён в Личном кабинете — как только реальное ателье зарегистрируется и пройдёт проверку администратора, оно появится здесь с реальными ценами, портфолио и Kaspi-реквизитами.
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <Link to="/atelier" className="bg-ink px-4 py-2 text-xs font-semibold text-paper">
                        Подключить ателье
                      </Link>
                      <Link to="/account?tab=designs" className="border border-gray-300 px-4 py-2 text-xs font-medium">
                        Мои сохранённые дизайны
                      </Link>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleCreateAtelierOrder} className="space-y-4 text-sm">
                    <p className="text-xs text-gray-600">
                      Выберите действующее ателье-партнёра SAMMI. Стоимость изготовления рассчитывается после выбора ателье.
                    </p>
                    {orderError ? <Notice kind="error">{orderError}</Notice> : null}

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
