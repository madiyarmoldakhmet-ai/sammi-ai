import { useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  COLOR_FAMILIES,
  CREATE_GARMENT_OPTIONS,
} from '@/features/platform/platformData';
import { estimateDesignPriceKzt, usePlatformStore } from '@/features/platform/platformStore';
import {
  STANDARD_SIZES,
  formatKzt,
  type ColorFamilyId,
  type CreateGarmentDetails,
  type CreateGarmentType,
  type CustomDesignProject,
  type CustomMeasurements,
  type FabricMaterialType,
  type PaymentMethod,
  type SizeSelection,
  type StandardSize,
} from '@/features/platform/types';
import { Notice } from '@/shared/ui/ui';
import { GarmentModelPreview, type PreviewAngle } from './GarmentModelPreview';
import { DEFAULT_GARMENT_DETAILS, interpretDesignPrompt, pickMatchingFabric } from './promptParser';

const STEPS = [
  { id: 1, title: 'Изделие', desc: 'Категория и база' },
  { id: 2, title: 'Идея для AI', desc: 'Описание дизайна' },
  { id: 3, title: 'Ткань и детали', desc: 'Оттенок, состав, крой' },
  { id: 4, title: 'Размеры', desc: 'XS–XXL или мерки' },
  { id: 5, title: 'Превью', desc: 'Модель и ракурсы' },
  { id: 6, title: 'Заказ пошива', desc: 'Ателье и оплата' },
] as const;

const PROMPT_EXAMPLES = [
  'Минималистичное худи оверсайз пурпурного оттенка из тяжёлого хлопка с металлической молнией и карманом кенгуру',
  'Длинное чёрное шерстяное пальто с лацканами, скрытыми пуговицами и фиолетовым акцентом',
  'Свободная рубашка из молочного шёлка с классическим воротником и надписью "SAMMI"',
  'Скульптурное сливовое платье миди из атласного шёлка с V-образным вырезом',
];

const MATERIAL_FILTERS: readonly ('Все' | FabricMaterialType)[] = [
  'Все', 'Хлопок', 'Шерсть', 'Деним', 'Шёлк', 'Лён', 'Полиэстер',
];

export function CreateWizardPage() {
  const navigate = useNavigate();
  const allFabrics = usePlatformStore((s) => s.fabrics);
  const allAteliers = usePlatformStore((s) => s.ateliers);
  const fabrics = useMemo(() => allFabrics.filter((f) => f.active), [allFabrics]);
  const ateliers = useMemo(() => allAteliers.filter((a) => a.verificationStatus === 'approved'), [allAteliers]);
  const buyerProfile = usePlatformStore((s) => s.buyerProfile);
  const saveDesignProject = usePlatformStore((s) => s.saveDesignProject);
  const saveMeasurements = usePlatformStore((s) => s.saveMeasurements);
  const createCustomDesignOrder = usePlatformStore((s) => s.createCustomDesignOrder);
  const confirmDemoPayment = usePlatformStore((s) => s.confirmDemoPayment);

  const [step, setStep] = useState<number>(1);
  const [garmentType, setGarmentType] = useState<CreateGarmentType>('hoodie');
  const [projectTitle, setProjectTitle] = useState('Авторское худи Amethyst');
  const [prompt, setPrompt] = useState('');
  const [aiSummary, setAiSummary] = useState<string>('');
  const [aiNotes, setAiNotes] = useState<string[]>([]);
  const [aiBusy, setAiBusy] = useState(false);

  // Step 3: Fabric color-first selection & detail editing
  const [selectedColorFamily, setSelectedColorFamily] = useState<ColorFamilyId | 'all'>('purple');
  const [selectedMaterialType, setSelectedMaterialType] = useState<'Все' | FabricMaterialType>('Все');
  const [fabricSearch, setFabricSearch] = useState('');
  const [fabricId, setFabricId] = useState<string>(fabrics[0]?.id ?? 'fab-violet-cotton');
  const [details, setDetails] = useState<CreateGarmentDetails>(DEFAULT_GARMENT_DETAILS.hoodie);

  // Step 4: Sizing
  const [sizeMode, setSizeMode] = useState<'standard' | 'custom' | 'skipped'>('standard');
  const [standardSize, setStandardSize] = useState<StandardSize>(buyerProfile.savedStandardSize);
  const [customMeasurements, setCustomMeasurements] = useState<CustomMeasurements>(buyerProfile.savedMeasurements);

  // Step 5: Preview angle
  const [angle, setAngle] = useState<PreviewAngle>('front');

  // Step 6: Atelier & checkout
  const [selectedAtelierId, setSelectedAtelierId] = useState<string>(ateliers[0]?.id ?? '');
  const [buyerName, setBuyerName] = useState(buyerProfile.name);
  const [buyerEmail, setBuyerEmail] = useState(buyerProfile.email);
  const [buyerPhone, setBuyerPhone] = useState(buyerProfile.phone);
  const [deliveryCity, setDeliveryCity] = useState(buyerProfile.city);
  const [deliveryAddress, setDeliveryAddress] = useState('пр. Достык, 114, кв. 42');
  const [deliveryNotes, setDeliveryNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('kaspi_qr');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [createdOrderId, setCreatedOrderId] = useState<string | null>(null);
  const [createdOrderNumber, setCreatedOrderNumber] = useState<string | null>(null);
  const [orderError, setOrderError] = useState<string | null>(null);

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
        const hay = `${f.name} ${f.shadeName} ${f.composition} ${f.materialType} ${f.colorFamilyLabel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [fabrics, selectedColorFamily, selectedMaterialType, fabricSearch]);

  const matchingAteliers = useMemo(() => {
    const exact = ateliers.filter((a) => a.specializations.includes(garmentType));
    return exact.length > 0 ? exact : ateliers;
  }, [ateliers, garmentType]);

  const selectedAtelier = useMemo(
    () => matchingAteliers.find((a) => a.id === selectedAtelierId) ?? matchingAteliers[0],
    [matchingAteliers, selectedAtelierId],
  );

  const estimatedPrice = useMemo(
    () => estimateDesignPriceKzt(garmentType, selectedFabric, details.printText.trim().length > 0, selectedAtelier),
    [garmentType, selectedFabric, details.printText, selectedAtelier],
  );

  const garmentOption = CREATE_GARMENT_OPTIONS.find((g) => g.id === garmentType) ?? CREATE_GARMENT_OPTIONS[0]!;

  function handleSelectGarment(next: CreateGarmentType) {
    setGarmentType(next);
    setDetails({ ...DEFAULT_GARMENT_DETAILS[next] });
    const label = CREATE_GARMENT_OPTIONS.find((g) => g.id === next)?.label ?? 'Изделие';
    setProjectTitle(`Авторский дизайн: ${label}`);
  }

  async function handleGenerateFromPrompt(e?: FormEvent) {
    if (e) e.preventDefault();
    if (!prompt.trim()) return;
    setAiBusy(true);
    setSavedNotice(null);

    // Subtle realistic processing pause so user clearly sees AI analysis feedback
    await new Promise((r) => setTimeout(r, 450));
    const parsed = interpretDesignPrompt(prompt, garmentType);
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
    setProjectTitle(`${label} — ${matchedFabric?.shadeName ?? 'AI-дизайн'}`);
    setAiSummary(parsed.summary);
    setAiNotes(parsed.styleNotes);
    setAiBusy(false);
  }

  function buildProject(): CustomDesignProject {
    const sizing: SizeSelection =
      sizeMode === 'standard'
        ? { mode: 'standard', standardSize }
        : sizeMode === 'custom'
          ? { mode: 'custom', custom: customMeasurements }
          : { mode: 'skipped' };
    const now = new Date().toISOString();
    return {
      id: `design-${Date.now().toString(36)}`,
      title: projectTitle.trim() || `SAMMI ${garmentOption.label}`,
      garmentType,
      prompt: prompt.trim() || `Минималистичное изделие (${garmentOption.label}), ткань ${selectedFabric.name}`,
      aiSummary: aiSummary || `Индивидуальная спецификация SAMMI: ${garmentOption.label}, ${selectedFabric.shadeName}.`,
      aiStyleNotes: aiNotes.length > 0 ? aiNotes : [`Ткань: ${selectedFabric.name}`, `Посадка: ${details.fit}`],
      fabricId: selectedFabric.id,
      details,
      sizing,
      estimatedPriceKzt: estimatedPrice,
      createdAt: now,
      updatedAt: now,
    };
  }

  function handleSaveProject() {
    const proj = buildProject();
    saveDesignProject(proj);
    setSavedNotice(`Проект «${proj.title}» сохранён в Личном кабинете.`);
  }

  function handleSubmitOrder(e: FormEvent) {
    e.preventDefault();
    setOrderError(null);
    if (!selectedAtelier) {
      setOrderError('Выберите доступное ателье для пошива.');
      return;
    }
    if (!buyerName.trim() || !buyerPhone.trim() || !deliveryCity.trim() || !deliveryAddress.trim()) {
      setOrderError('Заполните имя, телефон, город и адрес доставки.');
      return;
    }
    const project = buildProject();
    const order = createCustomDesignOrder({
      project,
      fabric: selectedFabric,
      atelier: selectedAtelier,
      buyerName: buyerName.trim(),
      buyerEmail: buyerEmail.trim() || 'guest@sammi.kz',
      buyerPhone: buyerPhone.trim(),
      deliveryCity: deliveryCity.trim(),
      deliveryAddress: deliveryAddress.trim(),
      deliveryNotes: deliveryNotes.trim() || undefined,
      paymentMethod,
      isGuestOrder: false,
    });
    setCreatedOrderId(order.id);
    setCreatedOrderNumber(order.orderNumber);
  }

  function updateMeasure(key: keyof CustomMeasurements, raw: string) {
    const val = raw.trim() === '' ? undefined : Number(raw);
    setCustomMeasurements((prev) => ({
      ...prev,
      [key]: val !== undefined && Number.isFinite(val) ? val : undefined,
    }));
  }

  if (createdOrderId && createdOrderNumber) {
    const order = usePlatformStore.getState().orders.find((o) => o.id === createdOrderId);
    const isPaid = order?.paymentStatus === 'paid';
    return (
      <main className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
        <div className="space-y-6 border border-gray-200 bg-paper p-8">
          <div className="inline-flex items-center gap-2 bg-brand-50 px-3 py-1 text-xs font-semibold uppercase tracking-[0.14em] text-brand-600">
            Заказ на пошив создан
          </div>
          <h1 className="font-display text-4xl font-bold">Заказ {createdOrderNumber}</h1>
          <p className="text-gray-600">
            Ваш дизайн, выбранная ткань (<strong>{selectedFabric.name}</strong>), все детали и размеры переданы в ателье{' '}
            <strong>{selectedAtelier?.name}</strong>. Текущий статус: <strong>Ожидает подтверждения</strong>.
          </p>

          <div className="grid gap-4 border-y border-gray-200 py-5 text-sm sm:grid-cols-2">
            <div>
              <p className="text-gray-600">Изделие</p>
              <p className="font-semibold">{projectTitle}</p>
            </div>
            <div>
              <p className="text-gray-600">Итоговая стоимость</p>
              <p className="font-semibold text-brand-600">{formatKzt(order?.totalKzt ?? estimatedPrice)}</p>
            </div>
            <div>
              <p className="text-gray-600">Ателье</p>
              <p className="font-medium">{selectedAtelier?.name} ({selectedAtelier?.city})</p>
            </div>
            <div>
              <p className="text-gray-600">Статус оплаты ({paymentMethod === 'kaspi_qr' ? 'Kaspi QR' : paymentMethod === 'kaspi_pay' ? 'Kaspi Pay' : 'Карта'})</p>
              <p className="font-semibold">{isPaid ? 'Оплачено' : 'Ожидает оплаты'}</p>
            </div>
          </div>

          {!isPaid ? (
            <div className="space-y-4 border border-brand-500/30 bg-brand-50/50 p-5">
              <p className="text-sm font-semibold text-ink">Оплата через Kaspi (тестовый контур)</p>
              <p className="text-xs text-gray-600">
                В production здесь открывается боевой счёт Kaspi Pay / QR через серверный API{' '}
                <code>/api/payments/kaspi</code>. В локальном режиме вы можете подтвердить оплату для проверки жизненного цикла заказа.
              </p>
              <button
                type="button"
                onClick={() => confirmDemoPayment(createdOrderId)}
                className="bg-brand-500 px-6 py-3 text-sm font-semibold text-paper transition-colors hover:bg-brand-600"
              >
                Подтвердить тестовую оплату Kaspi ({formatKzt(order?.totalKzt ?? estimatedPrice)})
              </button>
            </div>
          ) : (
            <Notice kind="success">Оплата привязана к заказу {createdOrderNumber} и зафиксирована в истории транзакций.</Notice>
          )}

          <div className="flex flex-wrap gap-3 pt-2">
            <Link to="/account?tab=orders" className="bg-ink px-6 py-3 text-sm font-medium text-paper hover:bg-brand-600">
              Отслеживать в Личном кабинете
            </Link>
            <Link to="/atelier" className="border border-gray-300 px-6 py-3 text-sm font-medium hover:border-ink">
              Посмотреть в кабинете ателье
            </Link>
            <button
              type="button"
              onClick={() => {
                setCreatedOrderId(null);
                setCreatedOrderNumber(null);
                setStep(1);
              }}
              className="border border-gray-200 px-6 py-3 text-sm text-gray-600 hover:text-ink"
            >
              Создать новое изделие
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-gray-200 pb-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-500">
            SAMMI CREATE · AI-конструктор одежды
          </p>
          <h1 className="mt-2 font-display text-4xl font-bold sm:text-5xl">
            Создайте своё изделие
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleSaveProject}
            className="border border-gray-300 bg-paper px-4 py-2.5 text-sm font-medium transition-colors hover:border-ink"
          >
            Сохранить проект
          </button>
          <button
            type="button"
            onClick={() => navigate(`/studio?template=${garmentOption.studioTemplateId}`)}
            className="border border-brand-500/40 bg-brand-50 px-4 py-2.5 text-sm font-medium text-brand-600 transition-colors hover:bg-brand-100"
          >
            Открыть в 2D-редакторе
          </button>
        </div>
      </div>

      {savedNotice ? <div className="mt-4"><Notice kind="success">{savedNotice}</Notice></div> : null}

      {/* 6-step stepper */}
      <nav aria-label="Шаги создания изделия" className="mt-6 overflow-x-auto pb-2">
        <ol className="grid min-w-[640px] grid-cols-6 gap-2">
          {STEPS.map((s) => {
            const active = s.id === step;
            const done = s.id < step;
            return (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => setStep(s.id)}
                  aria-current={active ? 'step' : undefined}
                  className={`flex w-full flex-col items-start border p-3 text-left transition-colors ${
                    active
                      ? 'border-brand-500 bg-brand-50'
                      : done
                        ? 'border-ink/30 bg-paper hover:border-ink'
                        : 'border-gray-200 bg-paper hover:border-gray-400'
                  }`}
                >
                  <span className={`text-[11px] font-semibold uppercase tracking-[0.14em] ${active ? 'text-brand-600' : 'text-gray-600'}`}>
                    Шаг {s.id}
                  </span>
                  <span className="mt-0.5 text-sm font-semibold text-ink">{s.title}</span>
                  <span className="text-[11px] text-gray-600">{s.desc}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      {/* Main 2-column workspace: left = active step controls, right = sticky live model preview */}
      <div className="mt-8 grid gap-8 lg:grid-cols-12">
        <section className="space-y-6 lg:col-span-7">
          {/* STEP 1: Garment selection */}
          {step === 1 ? (
            <div className="space-y-6 border border-gray-200 bg-paper p-6">
              <div>
                <h2 className="font-display text-2xl font-bold">Шаг 1. Выбор изделия</h2>
                <p className="mt-1 text-sm text-gray-600">
                  Выберите базовую категорию одежды — AI и конструктор подстроят лекала, детали и подходящие ателье.
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                {CREATE_GARMENT_OPTIONS.map((item) => {
                  const selected = garmentType === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectGarment(item.id)}
                      aria-pressed={selected}
                      className={`border p-4 text-left transition-all ${
                        selected
                          ? 'border-brand-500 bg-brand-50 shadow-sm'
                          : 'border-gray-200 bg-milk hover:border-ink'
                      }`}
                    >
                      <p className="font-semibold text-ink">{item.label}</p>
                      <p className="mt-1 text-xs text-gray-600">{item.description}</p>
                      <p className="mt-3 text-xs font-semibold text-brand-600">от {formatKzt(item.basePriceKzt)}</p>
                    </button>
                  );
                })}
              </div>
              <div className="space-y-2">
                <label htmlFor="create-title" className="block text-sm font-medium">Название вашего проекта</label>
                <input
                  id="create-title"
                  value={projectTitle}
                  onChange={(e) => setProjectTitle(e.target.value)}
                  className="w-full border border-gray-200 bg-milk px-4 py-3 text-sm outline-none focus:border-ink"
                />
              </div>
            </div>
          ) : null}

          {/* STEP 2: AI Design from text prompt */}
          {step === 2 ? (
            <div className="space-y-6 border border-gray-200 bg-paper p-6">
              <div>
                <h2 className="font-display text-2xl font-bold">Шаг 2. Создание дизайна с AI</h2>
                <p className="mt-1 text-sm text-gray-600">
                  Опишите вашу идею текстом — AI проанализирует конструкцию изделия, подберёт оттенок, ткань, детали и обновит визуализацию на модели.
                </p>
              </div>

              <form onSubmit={(e) => void handleGenerateFromPrompt(e)} className="space-y-4">
                <div>
                  <label htmlFor="ai-idea" className="block text-sm font-medium">Описание идеи</label>
                  <textarea
                    id="ai-idea"
                    rows={4}
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    placeholder="Например: объёмное фиолетовое худи из тяжёлого хлопка с металлической молнией, карманом кенгуру и надписью «SAMMI»..."
                    className="mt-2 w-full border border-gray-200 bg-milk p-4 text-sm outline-none focus:border-ink"
                  />
                </div>
                <div className="flex flex-wrap gap-3">
                  <button
                    type="submit"
                    disabled={aiBusy || !prompt.trim()}
                    className="bg-brand-500 px-6 py-3 text-sm font-semibold text-paper transition-colors hover:bg-brand-600 disabled:opacity-50"
                  >
                    {aiBusy ? 'AI анализирует описание…' : 'Сгенерировать дизайн на модели'}
                  </button>
                  <Link
                    to="/ai-designer"
                    className="border border-gray-300 px-4 py-3 text-sm font-medium hover:border-ink"
                  >
                    Расширенный AI API (Anthropic + OpenAI)
                  </Link>
                </div>
              </form>

              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-gray-600">Примеры промптов</p>
                <div className="grid gap-2">
                  {PROMPT_EXAMPLES.map((ex) => (
                    <button
                      key={ex}
                      type="button"
                      onClick={() => setPrompt(ex)}
                      className="border border-gray-200 bg-milk px-3.5 py-2.5 text-left text-xs text-gray-800 transition-colors hover:border-brand-500"
                    >
                      «{ex}»
                    </button>
                  ))}
                </div>
              </div>

              {aiSummary ? (
                <div className="space-y-2 border-l-2 border-brand-500 bg-brand-50/60 p-4 text-sm">
                  <p className="font-semibold text-ink">{aiSummary}</p>
                  <ul className="list-disc pl-5 text-xs text-gray-800">
                    {aiNotes.map((n) => <li key={n}>{n}</li>)}
                  </ul>
                </div>
              ) : null}
            </div>
          ) : null}

          {/* STEP 3: Fabric color-first selector + garment details editor */}
          {step === 3 ? (
            <div className="space-y-6">
              {/* Fabric selection */}
              <div className="space-y-5 border border-gray-200 bg-paper p-6">
                <div>
                  <h2 className="font-display text-2xl font-bold">Шаг 3. Выбор ткани по цвету и оттенку</h2>
                  <p className="mt-1 text-sm text-gray-600">
                    Сначала выберите нужный цвет (например, пурпурный) — система покажет доступные ткани этого и близких оттенков с составом и фактурой.
                  </p>
                </div>

                {/* Color family swatches */}
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-gray-600">1. Выберите цвет</p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedColorFamily('all')}
                      className={`border px-3 py-2 text-xs font-medium transition-colors ${
                        selectedColorFamily === 'all' ? 'border-ink bg-ink text-paper' : 'border-gray-200 bg-milk hover:border-ink'
                      }`}
                    >
                      Все цвета ({fabrics.length})
                    </button>
                    {COLOR_FAMILIES.map((cf) => {
                      const active = selectedColorFamily === cf.id;
                      return (
                        <button
                          key={cf.id}
                          type="button"
                          onClick={() => setSelectedColorFamily(cf.id)}
                          className={`inline-flex items-center gap-2 border px-3 py-2 text-xs font-medium transition-colors ${
                            active ? 'border-brand-500 bg-brand-50 text-brand-600' : 'border-gray-200 bg-milk hover:border-ink'
                          }`}
                        >
                          <span className="h-3.5 w-3.5 rounded-full border border-gray-300" style={{ backgroundColor: cf.swatch }} />
                          {cf.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Material type + search */}
                <div className="grid gap-3 sm:grid-cols-2">
                  <input
                    type="search"
                    value={fabricSearch}
                    onChange={(e) => setFabricSearch(e.target.value)}
                    placeholder="Поиск ткани по названию, оттенку, составу…"
                    className="border border-gray-200 bg-milk px-3.5 py-2.5 text-sm outline-none focus:border-ink"
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {MATERIAL_FILTERS.map((mat) => (
                      <button
                        key={mat}
                        type="button"
                        onClick={() => setSelectedMaterialType(mat)}
                        className={`border px-2.5 py-1.5 text-xs ${
                          selectedMaterialType === mat
                            ? 'border-ink bg-ink text-paper'
                            : 'border-gray-200 bg-milk text-gray-800 hover:border-ink'
                        }`}
                      >
                        {mat}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Fabric cards */}
                <div className="grid gap-3 sm:grid-cols-2">
                  {filteredFabrics.map((fab) => {
                    const active = fab.id === selectedFabric.id;
                    return (
                      <button
                        key={fab.id}
                        type="button"
                        onClick={() => setFabricId(fab.id)}
                        aria-pressed={active}
                        className={`flex flex-col border text-left transition-all ${
                          active ? 'border-brand-500 bg-brand-50/40 ring-1 ring-brand-500' : 'border-gray-200 bg-milk hover:border-ink'
                        }`}
                      >
                        <div
                          className={`h-16 w-full fabric-swatch-${fab.texturePattern}`}
                          style={{ backgroundColor: fab.hex }}
                        />
                        <div className="space-y-1 p-3.5">
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-sm font-semibold text-ink">{fab.name}</span>
                            <span className="shrink-0 text-xs font-semibold text-brand-600">
                              +{formatKzt(fab.priceDeltaKzt)}
                            </span>
                          </div>
                          <p className="text-xs text-gray-800">
                            <strong>Оттенок:</strong> {fab.shadeName} · <strong>Тип:</strong> {fab.materialType}
                          </p>
                          <p className="text-xs text-gray-600">
                            {fab.composition} · {fab.weightGsm} г/м²
                          </p>
                          <p className="text-[11px] text-gray-600">{fab.notes}</p>
                        </div>
                      </button>
                    );
                  })}
                  {filteredFabrics.length === 0 ? (
                    <p className="col-span-full border border-dashed border-gray-300 p-6 text-center text-sm text-gray-600">
                      По выбранным фильтрам ткани не найдены. Попробуйте сбросить тип материала или цвет.
                    </p>
                  ) : null}
                </div>
              </div>

              {/* Detail editing */}
              <div className="space-y-5 border border-gray-200 bg-paper p-6">
                <h3 className="font-display text-2xl font-bold">Редактирование деталей изделия</h3>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="space-y-1 text-sm">
                    <span className="font-medium">Карманы</span>
                    <select
                      value={details.pockets}
                      onChange={(e) => setDetails({ ...details, pockets: e.target.value as CreateGarmentDetails['pockets'] })}
                      className="w-full border border-gray-200 bg-milk px-3 py-2.5 text-sm"
                    >
                      <option value="none">Без карманов</option>
                      <option value="patch">Накладные</option>
                      <option value="welt">Прорезные</option>
                      <option value="kangaroo">Кенгуру</option>
                      <option value="cargo">Объёмные карго</option>
                    </select>
                  </label>

                  <label className="space-y-1 text-sm">
                    <span className="font-medium">Пуговицы</span>
                    <select
                      value={details.buttons}
                      onChange={(e) => setDetails({ ...details, buttons: e.target.value as CreateGarmentDetails['buttons'] })}
                      className="w-full border border-gray-200 bg-milk px-3 py-2.5 text-sm"
                    >
                      <option value="none">Без пуговиц</option>
                      <option value="minimal">Минималистичные матовые</option>
                      <option value="horn">Роговые</option>
                      <option value="metal">Металлические</option>
                      <option value="concealed">Скрытая планка</option>
                    </select>
                  </label>

                  <label className="space-y-1 text-sm">
                    <span className="font-medium">Молния</span>
                    <select
                      value={details.zipper}
                      onChange={(e) => setDetails({ ...details, zipper: e.target.value as CreateGarmentDetails['zipper'] })}
                      className="w-full border border-gray-200 bg-milk px-3 py-2.5 text-sm"
                    >
                      <option value="none">Без молнии</option>
                      <option value="front_full">Полная спереди</option>
                      <option value="half_zip">Половинная (half-zip)</option>
                      <option value="hidden_side">Потайная боковая</option>
                    </select>
                  </label>

                  <label className="space-y-1 text-sm">
                    <span className="font-medium">Воротник / горловина</span>
                    <select
                      value={details.collar}
                      onChange={(e) => setDetails({ ...details, collar: e.target.value as CreateGarmentDetails['collar'] })}
                      className="w-full border border-gray-200 bg-milk px-3 py-2.5 text-sm"
                    >
                      <option value="crew">Круглый вырез</option>
                      <option value="classic">Классический отложной</option>
                      <option value="stand">Воротник-стойка</option>
                      <option value="lapel">Лацканы (пальто/жакет)</option>
                      <option value="v_neck">V-образный вырез</option>
                      <option value="hood">Капюшон</option>
                    </select>
                  </label>

                  <label className="space-y-1 text-sm">
                    <span className="font-medium">Рукава</span>
                    <select
                      value={details.sleeves}
                      onChange={(e) => setDetails({ ...details, sleeves: e.target.value as CreateGarmentDetails['sleeves'] })}
                      className="w-full border border-gray-200 bg-milk px-3 py-2.5 text-sm"
                    >
                      <option value="short">Короткие</option>
                      <option value="long">Длинные классические</option>
                      <option value="dropped">Спущенное плечо</option>
                      <option value="raglan">Реглан</option>
                      <option value="sleeveless">Без рукавов</option>
                    </select>
                  </label>

                  <label className="space-y-1 text-sm">
                    <span className="font-medium">Манжеты</span>
                    <select
                      value={details.cuffs}
                      onChange={(e) => setDetails({ ...details, cuffs: e.target.value as CreateGarmentDetails['cuffs'] })}
                      className="w-full border border-gray-200 bg-milk px-3 py-2.5 text-sm"
                    >
                      <option value="none">Без манжет</option>
                      <option value="ribbed">Трикотажная резинка</option>
                      <option value="buttoned">На пуговицах</option>
                      <option value="raw">Необработанный край</option>
                    </select>
                  </label>

                  <label className="space-y-1 text-sm">
                    <span className="font-medium">Длина изделия</span>
                    <select
                      value={details.length}
                      onChange={(e) => setDetails({ ...details, length: e.target.value as CreateGarmentDetails['length'] })}
                      className="w-full border border-gray-200 bg-milk px-3 py-2.5 text-sm"
                    >
                      <option value="cropped">Укороченная</option>
                      <option value="regular">Стандартная</option>
                      <option value="elongated">Удлинённая</option>
                      <option value="midi">Миди</option>
                      <option value="maxi">Макси</option>
                    </select>
                  </label>

                  <label className="space-y-1 text-sm">
                    <span className="font-medium">Форма и посадка</span>
                    <select
                      value={details.fit}
                      onChange={(e) => setDetails({ ...details, fit: e.target.value as CreateGarmentDetails['fit'] })}
                      className="w-full border border-gray-200 bg-milk px-3 py-2.5 text-sm"
                    >
                      <option value="slim">Приталенная (Slim)</option>
                      <option value="regular">Прямая (Regular)</option>
                      <option value="relaxed">Свободная (Relaxed)</option>
                      <option value="oversized">Объёмная (Oversized)</option>
                    </select>
                  </label>

                  <label className="space-y-1 text-sm">
                    <span className="font-medium">Узор / графика</span>
                    <select
                      value={details.pattern}
                      onChange={(e) => setDetails({ ...details, pattern: e.target.value as CreateGarmentDetails['pattern'] })}
                      className="w-full border border-gray-200 bg-milk px-3 py-2.5 text-sm"
                    >
                      <option value="solid">Однотонный минимализм</option>
                      <option value="minimal_stripe">Акцентные линии</option>
                      <option value="geometric">Геометрический узор</option>
                      <option value="monogram">Монограмма SAMMI</option>
                    </select>
                  </label>

                  <label className="space-y-1 text-sm">
                    <span className="font-medium">Надпись / принт на изделии</span>
                    <input
                      value={details.printText}
                      maxLength={24}
                      placeholder="Например: SAMMI 01"
                      onChange={(e) => setDetails({ ...details, printText: e.target.value })}
                      className="w-full border border-gray-200 bg-milk px-3 py-2.5 text-sm outline-none focus:border-ink"
                    />
                  </label>
                </div>

                <label className="inline-flex cursor-pointer items-center gap-3 text-sm">
                  <input
                    type="checkbox"
                    checked={details.hood}
                    onChange={(e) => setDetails({ ...details, hood: e.target.checked })}
                    className="h-4 w-4 accent-brand-500"
                  />
                  <span className="font-medium">Добавить капюшон</span>
                </label>
              </div>
            </div>
          ) : null}

          {/* STEP 4: Sizes (Standard XS-XXL OR Custom Measurements + Skip) */}
          {step === 4 ? (
            <div className="space-y-6 border border-gray-200 bg-paper p-6">
              <div>
                <h2 className="font-display text-2xl font-bold">Шаг 4. Размеры и индивидуальные мерки</h2>
                <p className="mt-1 text-sm text-gray-600">
                  Выберите стандартный размер или укажите индивидуальные параметры (все поля необязательны). Шаг можно пропустить и вернуться к нему позже.
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setSizeMode('standard')}
                  className={`border px-4 py-2.5 text-sm font-medium ${
                    sizeMode === 'standard' ? 'border-brand-500 bg-brand-50 text-brand-600' : 'border-gray-200 bg-milk'
                  }`}
                >
                  Стандартный размер (XS–XXL)
                </button>
                <button
                  type="button"
                  onClick={() => setSizeMode('custom')}
                  className={`border px-4 py-2.5 text-sm font-medium ${
                    sizeMode === 'custom' ? 'border-brand-500 bg-brand-50 text-brand-600' : 'border-gray-200 bg-milk'
                  }`}
                >
                  Индивидуальные параметры (см)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSizeMode('skipped');
                    setStep(5);
                  }}
                  className="ml-auto border border-gray-200 px-4 py-2.5 text-sm text-gray-600 hover:border-ink hover:text-ink"
                >
                  Пропустить шаг →
                </button>
              </div>

              {sizeMode === 'standard' ? (
                <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
                  {STANDARD_SIZES.map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      aria-pressed={standardSize === sz}
                      onClick={() => setStandardSize(sz)}
                      className={`border py-3.5 text-center text-sm font-semibold transition-colors ${
                        standardSize === sz
                          ? 'border-ink bg-ink text-paper'
                          : 'border-gray-200 bg-milk hover:border-ink'
                      }`}
                    >
                      {sz}
                    </button>
                  ))}
                </div>
              ) : sizeMode === 'custom' ? (
                <div className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    {[
                      { key: 'heightCm', label: 'Рост (см)', placeholder: '172' },
                      { key: 'chestCm', label: 'Обхват груди (см)', placeholder: '92' },
                      { key: 'waistCm', label: 'Обхват талии (см)', placeholder: '70' },
                      { key: 'hipsCm', label: 'Обхват бёдер (см)', placeholder: '96' },
                      { key: 'shoulderWidthCm', label: 'Ширина плеч (см)', placeholder: '42' },
                      { key: 'sleeveLengthCm', label: 'Длина рукава (см)', placeholder: '62' },
                      { key: 'garmentLengthCm', label: 'Длина изделия (см)', placeholder: '70' },
                      { key: 'inseamCm', label: 'Длина ноги / шов (для брюк, см)', placeholder: '80' },
                    ].map((field) => (
                      <label key={field.key} className="space-y-1 text-sm">
                        <span className="font-medium text-ink">{field.label}</span>
                        <input
                          type="number"
                          inputMode="numeric"
                          min={20}
                          max={240}
                          placeholder={field.placeholder}
                          value={customMeasurements[field.key as keyof CustomMeasurements] ?? ''}
                          onChange={(e) => updateMeasure(field.key as keyof CustomMeasurements, e.target.value)}
                          className="w-full border border-gray-200 bg-milk px-3.5 py-2.5 text-sm outline-none focus:border-ink"
                        />
                      </label>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      saveMeasurements(standardSize, customMeasurements);
                      setSavedNotice('Индивидуальные мерки сохранены в вашем Личном кабинете.');
                    }}
                    className="border border-brand-500/40 bg-brand-50 px-4 py-2 text-xs font-semibold text-brand-600 hover:bg-brand-100"
                  >
                    Сохранить мерки в профиль
                  </button>
                </div>
              ) : (
                <Notice kind="info">
                  Вы пропустили шаг размеров. Ателье уточнит параметры после подтверждения заказа, либо вы можете вернуться и заполнить их сейчас.
                </Notice>
              )}
            </div>
          ) : null}

          {/* STEP 5: Full Preview & Spec review */}
          {step === 5 ? (
            <div className="space-y-6 border border-gray-200 bg-paper p-6">
              <div>
                <h2 className="font-display text-2xl font-bold">Шаг 5. Предварительный просмотр и спецификация</h2>
                <p className="mt-1 text-sm text-gray-600">
                  Проверьте изделие с разных ракурсов, ткань, детали и выбранные размеры. Вы можете вернуться к любому шагу и внести правки.
                </p>
              </div>

              <dl className="divide-y divide-gray-200 border-y border-gray-200 text-sm">
                <div className="flex justify-between gap-4 py-3">
                  <dt className="text-gray-600">Изделие</dt>
                  <dd className="font-medium">{garmentOption.label} («{projectTitle}»)</dd>
                </div>
                <div className="flex justify-between gap-4 py-3">
                  <dt className="text-gray-600">Ткань и оттенок</dt>
                  <dd className="font-medium">{selectedFabric.name} ({selectedFabric.shadeName})</dd>
                </div>
                <div className="flex justify-between gap-4 py-3">
                  <dt className="text-gray-600">Состав</dt>
                  <dd className="font-medium">{selectedFabric.composition} · {selectedFabric.weightGsm} г/м²</dd>
                </div>
                <div className="flex justify-between gap-4 py-3">
                  <dt className="text-gray-600">Посадка и длина</dt>
                  <dd className="font-medium">{details.fit} / {details.length}</dd>
                </div>
                <div className="flex justify-between gap-4 py-3">
                  <dt className="text-gray-600">Размеры</dt>
                  <dd className="font-medium">
                    {sizeMode === 'standard'
                      ? `Стандартный ${standardSize}`
                      : sizeMode === 'custom'
                        ? `Индивидуальные мерки (${Object.values(customMeasurements).filter(Boolean).length} парам.)`
                        : 'Отложено (уточнить позже)'}
                  </dd>
                </div>
              </dl>

              <div className="flex flex-wrap gap-3">
                <button type="button" onClick={() => setStep(3)} className="border border-gray-300 px-4 py-2 text-sm hover:border-ink">
                  Изменить ткань и детали
                </button>
                <button type="button" onClick={() => setStep(4)} className="border border-gray-300 px-4 py-2 text-sm hover:border-ink">
                  Изменить размеры
                </button>
                <button type="button" onClick={handleSaveProject} className="border border-brand-500/40 bg-brand-50 px-4 py-2 text-sm font-medium text-brand-600">
                  Сохранить в «Мои дизайны»
                </button>
              </div>
            </div>
          ) : null}

          {/* STEP 6: Atelier selection & Custom Order Checkout */}
          {step === 6 ? (
            <form onSubmit={handleSubmitOrder} className="space-y-6 border border-gray-200 bg-paper p-6">
              <div>
                <h2 className="font-display text-2xl font-bold">Шаг 6. Выбор ателье и оформление пошива</h2>
                <p className="mt-1 text-sm text-gray-600">
                  Выберите проверенного исполнителя — дизайн, ткань, детали и размеры автоматически прикрепятся к заказу.
                </p>
              </div>

              {orderError ? <Notice kind="error">{orderError}</Notice> : null}

              <fieldset className="space-y-3">
                <legend className="text-sm font-semibold">Доступные проверенные ателье ({matchingAteliers.length})</legend>
                <div className="grid gap-3">
                  {matchingAteliers.map((at) => {
                    const active = selectedAtelier?.id === at.id;
                    return (
                      <button
                        key={at.id}
                        type="button"
                        onClick={() => setSelectedAtelierId(at.id)}
                        className={`flex flex-wrap items-center justify-between gap-4 border p-4 text-left transition-colors ${
                          active ? 'border-brand-500 bg-brand-50/50' : 'border-gray-200 bg-milk hover:border-ink'
                        }`}
                      >
                        <div className="space-y-1">
                          <p className="font-semibold text-ink">
                            {at.name} <span className="text-xs font-normal text-gray-600">· {at.city}</span>
                          </p>
                          <p className="text-xs text-gray-600">{at.description}</p>
                          <p className="text-xs text-gray-800">
                            Срок: <strong>{at.turnaroundDays}</strong> · Рейтинг: <strong>★ {at.rating}</strong> ({at.completedOrders} заказов)
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-xs text-gray-600">Пошив</p>
                          <p className="text-sm font-semibold text-brand-600">+{formatKzt(at.baseTailoringKzt)}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label htmlFor="ord-name" className="block text-sm font-medium">Ваше имя</label>
                  <input id="ord-name" name="name" autoComplete="name" required value={buyerName} onChange={(e) => setBuyerName(e.target.value)} className="w-full border border-gray-200 bg-milk px-3.5 py-2.5 text-sm" />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="ord-phone" className="block text-sm font-medium">Телефон (для Kaspi и доставки)</label>
                  <input id="ord-phone" name="tel" type="tel" autoComplete="tel" required value={buyerPhone} onChange={(e) => setBuyerPhone(e.target.value)} className="w-full border border-gray-200 bg-milk px-3.5 py-2.5 text-sm" />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="ord-email" className="block text-sm font-medium">Email</label>
                  <input id="ord-email" name="email" type="email" autoComplete="email" value={buyerEmail} onChange={(e) => setBuyerEmail(e.target.value)} className="w-full border border-gray-200 bg-milk px-3.5 py-2.5 text-sm" />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="ord-city" className="block text-sm font-medium">Город</label>
                  <input id="ord-city" name="city" autoComplete="address-level2" required value={deliveryCity} onChange={(e) => setDeliveryCity(e.target.value)} className="w-full border border-gray-200 bg-milk px-3.5 py-2.5 text-sm" />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="ord-addr" className="block text-sm font-medium">Адрес доставки</label>
                <textarea id="ord-addr" name="address" rows={2} autoComplete="street-address" required value={deliveryAddress} onChange={(e) => setDeliveryAddress(e.target.value)} className="w-full border border-gray-200 bg-milk px-3.5 py-2.5 text-sm" />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="ord-notes" className="block text-sm font-medium">Комментарий ателье (необязательно)</label>
                <input id="ord-notes" value={deliveryNotes} onChange={(e) => setDeliveryNotes(e.target.value)} placeholder="Пожелания по посадке или срокам" className="w-full border border-gray-200 bg-milk px-3.5 py-2.5 text-sm" />
              </div>

              <fieldset className="space-y-2">
                <legend className="text-sm font-semibold">Способ оплаты</legend>
                <div className="grid gap-2 sm:grid-cols-3">
                  {[
                    { id: 'kaspi_qr', label: 'Kaspi QR' },
                    { id: 'kaspi_pay', label: 'Kaspi Pay (счёт)' },
                    { id: 'card', label: 'Банковская карта' },
                  ].map((pm) => (
                    <button
                      key={pm.id}
                      type="button"
                      onClick={() => setPaymentMethod(pm.id as PaymentMethod)}
                      className={`border px-3.5 py-2.5 text-sm font-medium ${
                        paymentMethod === pm.id ? 'border-brand-500 bg-brand-50 text-brand-600' : 'border-gray-200 bg-milk'
                      }`}
                    >
                      {pm.label}
                    </button>
                  ))}
                </div>
              </fieldset>

              <button
                type="submit"
                className="w-full bg-brand-500 px-6 py-4 text-sm font-semibold uppercase tracking-[0.14em] text-paper transition-colors hover:bg-brand-600"
              >
                Отправить на изготовление · {formatKzt(estimatedPrice)}
              </button>
            </form>
          ) : null}

          {/* Step navigation footer */}
          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              disabled={step <= 1}
              onClick={() => setStep((s) => Math.max(1, s - 1))}
              className="border border-gray-300 bg-paper px-5 py-2.5 text-sm font-medium disabled:opacity-40 hover:border-ink"
            >
              ← Назад
            </button>
            {step < 6 ? (
              <button
                type="button"
                onClick={() => setStep((s) => Math.min(6, s + 1))}
                className="bg-ink px-6 py-2.5 text-sm font-medium text-paper transition-colors hover:bg-brand-500"
              >
                Далее: Шаг {step + 1} →
              </button>
            ) : null}
          </div>
        </section>

        {/* Sticky Live Model Preview & Cost Summary */}
        <aside className="space-y-4 lg:col-span-5">
          <div className="sticky top-24 space-y-4">
            <div className="flex items-center justify-between border border-gray-200 bg-paper px-4 py-3">
              <span className="text-xs font-semibold uppercase tracking-[0.14em] text-gray-600">Ракурс модели</span>
              <div className="flex gap-1.5">
                {(['front', 'back', 'side'] as PreviewAngle[]).map((a) => (
                  <button
                    key={a}
                    type="button"
                    onClick={() => setAngle(a)}
                    className={`border px-3 py-1 text-xs font-medium ${
                      angle === a ? 'border-ink bg-ink text-paper' : 'border-gray-200 bg-milk hover:border-ink'
                    }`}
                  >
                    {a === 'front' ? 'Спереди' : a === 'back' ? 'Сзади' : 'Сбоку'}
                  </button>
                ))}
              </div>
            </div>

            <GarmentModelPreview
              garmentType={garmentType}
              fabric={selectedFabric}
              details={details}
              angle={angle}
            />

            <div className="space-y-3 border border-gray-200 bg-paper p-5 text-sm">
              <div className="flex items-baseline justify-between">
                <span className="text-gray-600">Предварительная стоимость</span>
                <span className="font-display text-2xl font-bold text-ink">{formatKzt(estimatedPrice)}</span>
              </div>
              <dl className="space-y-1.5 border-t border-gray-100 pt-3 text-xs text-gray-600">
                <div className="flex justify-between">
                  <dt>База ({garmentOption.label})</dt>
                  <dd>{formatKzt(garmentOption.basePriceKzt)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt>Ткань ({selectedFabric.materialType})</dt>
                  <dd>+{formatKzt(selectedFabric.priceDeltaKzt)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt>Пошив ({selectedAtelier?.name ?? 'Ателье'})</dt>
                  <dd>+{formatKzt(selectedAtelier?.baseTailoringKzt ?? 11000)}</dd>
                </div>
                {details.printText.trim() ? (
                  <div className="flex justify-between">
                    <dt>Нанесение принта / надписи</dt>
                    <dd>+{formatKzt(4500)}</dd>
                  </div>
                ) : null}
              </dl>
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
}
