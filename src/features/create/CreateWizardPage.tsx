import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { COLOR_FAMILIES, CREATE_GARMENT_OPTIONS } from '@/features/platform/platformData';
import {
  TAILORING_MEASUREMENT_FIELDS,
  countFilledMeasurements,
  getMissingCoreMeasurements,
} from '@/features/platform/measurementsHelper';
import { usePlatformStore } from '@/features/platform/platformStore';
import {
  type ColorFamilyId,
  type ConstructiveElementGroupId,
  type CreateGarmentDetails,
  type CreateGarmentType,
  type CustomDesignProject,
  type CustomMeasurements,
  type FabricItem,
  type FabricMaterialType,
  type GarmentCategoryId,
  type GraphicPlacement,
  type PlacedDetailKind,
  type PlacedGarmentDetail,
  type SizeSelection,
} from '@/features/platform/types';
import {
  localizeColorFamilyShort,
  localizeFabricName,
  localizeMaterialType,
  localizeMeasurementLabel,
  localizeMeasurementShort,
  useI18nStore,
  useT,
} from '@/shared/i18n/i18n';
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
  getDetailCategoryLabel,
  getDetailColorLabel,
  getDetailShortLabel,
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
import {
  GARMENT_CATEGORIES,
  GARMENT_STYLE_CATALOG,
  type GarmentStyleEntry,
} from './garmentCatalog';
import {
  CONSTRUCTIVE_ELEMENT_CATALOG,
  CONSTRUCTIVE_GROUPS,
  applyConstructiveElement,
  getConstructiveElementById,
  type ConstructiveElementEntry,
} from './constructiveElements';
import { AtelierTechSketchPanel } from './AtelierTechSketchPanel';
import { generatePhotorealisticLookbook } from './createRenderClient';
import {
  type StudioColorOrPrintItem,
  type StudioElementItem,
  type StudioFabricTypeItem,
  type StudioGarmentZone,
  type StudioLibraryTab,
  type StudioTextureFinishItem,
  type StudioZoneId,
} from './graphicStudioCatalog';
import { InteractiveGraphicCanvas } from './InteractiveGraphicCanvas';
import { PersonalModelPanel } from './PersonalModelPanel';
import { StudioElementLibrary } from './StudioElementLibrary';
import { TailoringBiddingPanel } from './TailoringBiddingPanel';

type SidePanel = 'none' | 'styles' | 'elements' | 'fabrics' | 'sketch' | 'body' | 'done';
type WorkspaceMode = 'graphic' | '3d' | 'sketch';
const AUTOSAVE_KEY = 'sammi_create_autosave_v1';

interface AiInterviewQuestion {
  id: 'garment' | 'fit' | 'fabric' | 'decor' | 'inside';
  title: string;
  options: readonly string[];
}

const AI_INTERVIEW_QUESTIONS: readonly AiInterviewQuestion[] = [
  {
    id: 'garment',
    title: '1. Какое изделие создаём?',
    options: ['Платье', 'Юбка-шорты с запахом', 'Джинсы клёш', 'Пиджак', 'Пальто', 'Футболка', 'Худи'],
  },
  {
    id: 'fit',
    title: '2. Посадка, силуэт и длина?',
    options: ['Приталенный миди', 'Свободный оверсайз', 'Укороченный / мини', 'Низкая посадка', 'Высокая посадка', 'Макси в пол'],
  },
  {
    id: 'fabric',
    title: '3. Цвет и материал?',
    options: ['Бордовый хлопок', 'Чёрная эко-кожа', 'Синий деним', 'Молочный шёлк', 'Серый кашемир', 'Бежевый лён'],
  },
  {
    id: 'decor',
    title: '4. Детали и акцент?',
    options: ['Кружево на рукавах и подоле', 'Стразы / блеск', 'Цветочный принт', 'Пояс + карманы', 'Без лишнего декора'],
  },
  {
    id: 'inside',
    title: '5. Изнанка и отделка для ателье?',
    options: ['Шёлковая подкладка', 'Внутренний карман', 'Бирка SAMMI', 'Французские швы', 'Стандартная изнанка'],
  },
];

interface DesignHistoryEntry {
  garmentType: CreateGarmentType;
  details: CreateGarmentDetails;
  placedDetails: PlacedGarmentDetail[];
  fabricId?: string;
  studioImageUrl?: string | null;
  label?: string;
  timestamp?: string;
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

const LOCKED_PREMIUM_KEYS = ['locked_embroidery', 'locked_corset', 'locked_engraved'] as const;

const GRAPHIC_PLACEMENT_OPTIONS: readonly { id: GraphicPlacement; key: string }[] = [
  { id: 'none', key: 'create_graphic_none' },
  { id: 'center_chest', key: 'create_graphic_center_chest' },
  { id: 'bottom_left', key: 'create_graphic_bottom_left' },
  { id: 'bottom_right', key: 'create_graphic_bottom_right' },
  { id: 'left_chest', key: 'create_graphic_left_chest' },
  { id: 'back_center', key: 'create_graphic_back_center' },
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
  const t = useT();
  const lang = useI18nStore((s) => s.lang);
  const allFabrics = usePlatformStore((s) => s.fabrics);
  const allAteliers = usePlatformStore((s) => s.ateliers);
  const materialCatalogRequests = usePlatformStore((s) => s.materialCatalogRequests);
  const requestAtelierMaterialCatalog = usePlatformStore((s) => s.requestAtelierMaterialCatalog);
  const buyerProfile = usePlatformStore((s) => s.buyerProfile);
  const registeredUser = usePlatformStore((s) => s.registeredUser);
  const authRegisterRemote = usePlatformStore((s) => s.authRegisterRemote);
  const authLoginRemote = usePlatformStore((s) => s.authLoginRemote);
  const registerCreateUser = usePlatformStore((s) => s.registerCreateUser);
  const updateBuyerProfile = usePlatformStore((s) => s.updateBuyerProfile);
  const markSizePromptSeen = usePlatformStore((s) => s.markSizePromptSeen);
  const saveDesignProject = usePlatformStore((s) => s.saveDesignProject);
  const saveMeasurements = usePlatformStore((s) => s.saveMeasurements);
  const activeDesignToEdit = usePlatformStore((s) => s.activeDesignToEdit);
  const setActiveDesignToEdit = usePlatformStore((s) => s.setActiveDesignToEdit);

  const fabrics = useMemo(() => allFabrics.filter((f) => f.active), [allFabrics]);

  // Registration / Login form state (MANDATORY gender, height, weight & body params before CREATE!)
  const [authMode, setAuthMode] = useState<'register' | 'login'>('register');
  const [authBusy, setAuthBusy] = useState(false);
  const [regContact, setRegContact] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regNickname, setRegNickname] = useState('');
  const [regGender, setRegGender] = useState<'female' | 'male'>(buyerProfile.gender ?? 'female');
  const [regHeight, setRegHeight] = useState<string>(
    buyerProfile.savedMeasurements.heightCm ? String(buyerProfile.savedMeasurements.heightCm) : '',
  );
  const [regWeight, setRegWeight] = useState<string>(buyerProfile.weightKg ? String(buyerProfile.weightKg) : '');
  const [regChest, setRegChest] = useState<string>(
    buyerProfile.savedMeasurements.chestCm ? String(buyerProfile.savedMeasurements.chestCm) : '',
  );
  const [regWaist, setRegWaist] = useState<string>(
    buyerProfile.savedMeasurements.waistCm ? String(buyerProfile.savedMeasurements.waistCm) : '',
  );
  const [regHips, setRegHips] = useState<string>(
    buyerProfile.savedMeasurements.hipsCm ? String(buyerProfile.savedMeasurements.hipsCm) : '',
  );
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
  const [workspaceMode, setWorkspaceMode] = useState<WorkspaceMode>('graphic');
  const [studioImageUrl, setStudioImageUrl] = useState<string | null>(null);
  const [originalStudioImageUrl, setOriginalStudioImageUrl] = useState<string | null>(null);
  const [studioGenerating, setStudioGenerating] = useState(false);
  const [studioGenNote, setStudioGenNote] = useState<string | null>(null);
  const [selectedZoneId, setSelectedZoneId] = useState<StudioZoneId | null>(null);
  const [libraryTab, setLibraryTab] = useState<StudioLibraryTab>('garment_parts');
  const [historyDrawerOpen, setHistoryDrawerOpen] = useState(false);
  const [mobileSheet, setMobileSheet] = useState<'none' | 'library' | 'chat'>('none');
  const [autoSavedAt, setAutoSavedAt] = useState<string | null>(null);
  const [detailsFullScreen, setDetailsFullScreen] = useState(false);
  const [detailsStudioTab, setDetailsStudioTab] = useState<'elements' | 'cut'>('elements');
  const [detailCategory, setDetailCategory] = useState<DetailCategoryId>('all');
  const [selectedDetailColor, setSelectedDetailColor] = useState<string>('auto');
  const [directionIndex, setDirectionIndex] = useState<ViewDirectionIndex>(0);
  const [bodyType, setBodyType] = useState<BodyType>(buyerProfile.gender ?? 'female');
  const [heightCm, setHeightCm] = useState<number>(buyerProfile.savedMeasurements.heightCm ?? 168);
  const [weightKg, setWeightKg] = useState<number>(buyerProfile.weightKg ?? 56);

  // Keep 3D mannequin gender/height/weight strictly in sync with saved profile
  useEffect(() => {
    if (buyerProfile.gender) setBodyType(buyerProfile.gender);
    if (buyerProfile.savedMeasurements.heightCm) setHeightCm(buyerProfile.savedMeasurements.heightCm);
    if (buyerProfile.weightKg) setWeightKg(buyerProfile.weightKg);
  }, [buyerProfile.gender, buyerProfile.savedMeasurements.heightCm, buyerProfile.weightKg]);

  // Load saved design when user clicks "Редактировать / Заказать" from Account
  useEffect(() => {
    if (!activeDesignToEdit) return;
    setGarmentType(activeDesignToEdit.garmentType);
    setHasCreatedGarment(true);
    setProjectTitle(activeDesignToEdit.title);
    setFabricId(activeDesignToEdit.fabricId);
    setDetails(activeDesignToEdit.details);
    setPlacedDetails(activeDesignToEdit.placedDetails ?? []);
    if (activeDesignToEdit.referenceImageUrl) setReferenceImageUrl(activeDesignToEdit.referenceImageUrl);
    setActiveDesignToEdit(null);
  }, [activeDesignToEdit, setActiveDesignToEdit]);

  // Restore auto-saved draft on mount (so accidental tab close never loses progress)
  useEffect(() => {
    if (activeDesignToEdit) return;
    try {
      const raw = window.localStorage.getItem(AUTOSAVE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as {
        garmentType?: CreateGarmentType;
        projectTitle?: string;
        fabricId?: string;
        details?: CreateGarmentDetails;
        placedDetails?: PlacedGarmentDetail[];
        hasCreatedGarment?: boolean;
        activeDesignPrompt?: string;
      };
      if (parsed.garmentType && parsed.details) {
        setGarmentType(parsed.garmentType);
        setDetails(parsed.details);
        if (parsed.projectTitle) setProjectTitle(parsed.projectTitle);
        if (parsed.fabricId) setFabricId(parsed.fabricId);
        if (parsed.placedDetails) setPlacedDetails(parsed.placedDetails);
        if (parsed.hasCreatedGarment) setHasCreatedGarment(true);
        if (parsed.activeDesignPrompt) setActiveDesignPrompt(parsed.activeDesignPrompt);
        setAutoSavedAt('восстановлено');
      }
    } catch {
      // ignore corrupted autosave
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [hasCreatedGarment, setHasCreatedGarment] = useState(false);
  const [garmentType, setGarmentType] = useState<CreateGarmentType>('tshirt');
  const [projectTitle, setProjectTitle] = useState('Мой дизайн SAMMI');
  const [fabricId, setFabricId] = useState<string>(fabrics[0]?.id ?? 'fab-violet-cotton');
  const [details, setDetails] = useState<CreateGarmentDetails>(DEFAULT_GARMENT_DETAILS.tshirt);
  const [detailsLocked, setDetailsLocked] = useState(false);
  const [placedDetails, setPlacedDetails] = useState<PlacedGarmentDetail[]>([]);
  const [draftDetail, setDraftDetail] = useState<PlacedGarmentDetail | null>(null);
  const [history, setHistory] = useState<DesignHistoryEntry[]>([
    { garmentType: 'tshirt', details: DEFAULT_GARMENT_DETAILS.tshirt, placedDetails: [] },
  ]);
  const [historyIdx, setHistoryIdx] = useState(0);
  const [activeDesignPrompt, setActiveDesignPrompt] = useState('');
  const [referenceImageUrl, setReferenceImageUrl] = useState<string | null>(null);
  const [extractedHex, setExtractedHex] = useState<string | null>(null);

  // Fabric panel filters (default 'all' so user immediately sees all 44 fabrics & 16 colors!)
  const [selectedColorFamily, setSelectedColorFamily] = useState<ColorFamilyId | 'all'>('all');
  const [selectedMaterialType, setSelectedMaterialType] = useState<'Все' | FabricMaterialType>('Все');
  const [fabricSearch, setFabricSearch] = useState('');

  // 17-category / 468-style catalog drawer filters
  const [selectedStyleCategory, setSelectedStyleCategory] = useState<'all' | GarmentCategoryId>('all');
  const [styleSearch, setStyleSearch] = useState('');

  // Section 18: 10-group / 223-element constructive elements drawer filters
  const [selectedElementGroup, setSelectedElementGroup] = useState<ConstructiveElementGroupId>('collar');
  const [elementSearch, setElementSearch] = useState('');

  // AI Chat state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const drawerRef = useRef<HTMLElement | null>(null);
  const captureAngleSnapshotRef = useRef<((dir: ViewDirectionIndex) => string | null) | null>(null);
  const [chatInput, setChatInput] = useState('');
  const [pendingPhotoUrl, setPendingPhotoUrl] = useState<string | null>(null);
  const [aiStatus, setAiStatus] = useState<GeminiStatus | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [showKeyInput, setShowKeyInput] = useState(false);
  const [geminiKeyInput, setGeminiKeyInput] = useState(() => getSavedBrowserGeminiKey());
  const [interviewOpen, setInterviewOpen] = useState(false);
  const [interviewStep, setInterviewStep] = useState(0);
  const [interviewAnswers, setInterviewAnswers] = useState<Partial<Record<AiInterviewQuestion['id'], string>>>({});
  const [catalogReqNotice, setCatalogReqNotice] = useState<string | null>(null);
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

  // "Готово" -> 3 actions: Сохранить, Приобрести (multi-atelier bidding), Посмотреть через генерацию (personal model)
  const [doneStep, setDoneStep] = useState<'choice' | 'saved' | 'buy' | 'personal_model'>('choice');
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

  const filteredStyles = useMemo(() => {
    const q = styleSearch.trim().toLowerCase();
    return GARMENT_STYLE_CATALOG.filter((item) => {
      if (selectedStyleCategory !== 'all' && item.categoryId !== selectedStyleCategory) return false;
      if (q) {
        const hay = `${item.en} ${item.ru} ${item.categoryId} ${(item.aliases ?? []).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [selectedStyleCategory, styleSearch]);

  const filteredConstructiveElements = useMemo(() => {
    const q = elementSearch.trim().toLowerCase();
    return CONSTRUCTIVE_ELEMENT_CATALOG.filter((el) => {
      if (!q && el.groupId !== selectedElementGroup) return false;
      if (q) {
        const hay = `${el.en} ${el.ru} ${el.renderPromptEn} ${el.aliases.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [selectedElementGroup, elementSearch]);

  const activeConstructionIds = useMemo(() => {
    const c = details.construction;
    if (!c) return [] as string[];
    const ids = [
      c.collarType,
      c.sleeveType,
      c.cuffType,
      c.necklineType,
      c.pocketType,
      c.closureType,
      c.waistbandType,
      c.hemType,
      c.slitType,
      ...(c.decorativeTypes ?? []),
    ].filter((x): x is string => Boolean(x));
    return ids;
  }, [details.construction]);

  // 1. MANDATORY Cloud Registration / Sign-In Gate with required body parameters before CREATE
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

      let initialMeasures: CustomMeasurements | undefined;
      let parsedWeight: number | undefined;

      if (authMode === 'register') {
        if (regNickname.trim().length < 2) {
          setRegError('Укажите никнейм (от 2 символов).');
          return;
        }
        const h = Number(regHeight);
        const w = Number(regWeight);
        const ch = Number(regChest);
        const wa = Number(regWaist);
        const hi = Number(regHips);
        if (!Number.isFinite(h) || h < 120 || h > 230) {
          setRegError('Укажите ваш рост в см (обязательно для 3D-манекена CREATE).');
          return;
        }
        if (!Number.isFinite(w) || w < 30 || w > 220) {
          setRegError('Укажите ваш вес в кг (обязательно для 3D-манекена CREATE).');
          return;
        }
        if (!Number.isFinite(ch) || ch < 50 || !Number.isFinite(wa) || wa < 40 || !Number.isFinite(hi) || hi < 55) {
          setRegError('Заполните параметры тела (грудь, талия, бёдра в см) — без них переход к CREATE невозможен.');
          return;
        }
        parsedWeight = w;
        initialMeasures = { heightCm: h, chestCm: ch, waistCm: wa, hipsCm: hi };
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
            gender: regGender,
            weightKg: parsedWeight,
            savedMeasurements: initialMeasures,
          });
          setBodyType(regGender);
          if (initialMeasures?.heightCm) setHeightCm(initialMeasures.heightCm);
          if (parsedWeight) setWeightKg(parsedWeight);
          if (initialMeasures) setCustomMeasurements(initialMeasures);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Ошибка входа.';
        if (/failed to fetch|network/i.test(msg)) {
          registerCreateUser({ contact: regContact.trim(), nickname: regNickname.trim() || regContact.trim() });
          if (initialMeasures && parsedWeight) {
            updateBuyerProfile({ gender: regGender, weightKg: parsedWeight });
            saveMeasurements(buyerProfile.savedStandardSize, initialMeasures);
          }
        } else {
          setRegError(msg);
        }
      } finally {
        setAuthBusy(false);
      }
    }

    return (
      <main className="mx-auto max-w-lg px-4 py-12 sm:px-6">
        <div className="space-y-6 border border-gray-200 bg-paper p-7 sm:p-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-500">
              {t('create_reg_kicker')}
            </p>
            <h1 className="mt-2 font-display text-4xl font-bold">
              {authMode === 'register' ? t('create_reg_title_reg') : t('create_reg_title_login')}
            </h1>
            <p className="mt-2 text-sm text-gray-600">
              {authMode === 'register' ? t('create_reg_desc_reg') : t('create_reg_desc_login')}
            </p>
          </div>

          <div className="grid grid-cols-2 border border-gray-200 bg-milk text-xs font-semibold">
            <button
              type="button"
              onClick={() => { setAuthMode('register'); setRegError(null); }}
              className={`py-2.5 transition-colors ${authMode === 'register' ? 'bg-ink text-paper' : 'text-gray-600 hover:text-ink'}`}
            >
              {t('create_reg_tab_reg')}
            </button>
            <button
              type="button"
              onClick={() => { setAuthMode('login'); setRegError(null); }}
              className={`py-2.5 transition-colors ${authMode === 'login' ? 'bg-ink text-paper' : 'text-gray-600 hover:text-ink'}`}
            >
              {t('create_reg_tab_login')}
            </button>
          </div>

          {regError ? <Notice kind="error">{regError}</Notice> : null}

          <form onSubmit={(e) => void handleRegister(e)} className="space-y-4 text-sm">
            {authMode === 'register' ? (
              <>
                <div className="space-y-2 border border-brand-500/30 bg-milk p-4">
                  <p className="text-xs font-semibold uppercase tracking-wider text-brand-500">
                    {t('create_reg_body_required')}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setRegGender('female')}
                      className={`border py-2 text-xs font-semibold ${regGender === 'female' ? 'border-ink bg-ink text-paper' : 'border-gray-200 bg-paper'}`}
                    >
                      {t('female_model')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setRegGender('male')}
                      className={`border py-2 text-xs font-semibold ${regGender === 'male' ? 'border-ink bg-ink text-paper' : 'border-gray-200 bg-paper'}`}
                    >
                      {t('male_model')}
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5 pt-1 text-xs">
                    <label className="space-y-1">
                      <span className="font-semibold">{t('height')} ({t('cm')}) *</span>
                      <input type="number" required min={120} max={230} placeholder="168" value={regHeight} onChange={(e) => setRegHeight(e.target.value)} className="w-full border border-gray-200 bg-paper px-3 py-2 text-sm" />
                    </label>
                    <label className="space-y-1">
                      <span className="font-semibold">{t('weight')} ({t('kg')}) *</span>
                      <input type="number" required min={30} max={220} placeholder="56" value={regWeight} onChange={(e) => setRegWeight(e.target.value)} className="w-full border border-gray-200 bg-paper px-3 py-2 text-sm" />
                    </label>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <label className="space-y-1">
                      <span className="font-semibold">{t('chest')} ({t('cm')}) *</span>
                      <input type="number" required min={50} max={180} placeholder="88" value={regChest} onChange={(e) => setRegChest(e.target.value)} className="w-full border border-gray-200 bg-paper px-3 py-2 text-sm" />
                    </label>
                    <label className="space-y-1">
                      <span className="font-semibold">{t('waist')} ({t('cm')}) *</span>
                      <input type="number" required min={40} max={160} placeholder="64" value={regWaist} onChange={(e) => setRegWaist(e.target.value)} className="w-full border border-gray-200 bg-paper px-3 py-2 text-sm" />
                    </label>
                    <label className="space-y-1">
                      <span className="font-semibold">{t('hips')} ({t('cm')}) *</span>
                      <input type="number" required min={55} max={190} placeholder="94" value={regHips} onChange={(e) => setRegHips(e.target.value)} className="w-full border border-gray-200 bg-paper px-3 py-2 text-sm" />
                    </label>
                  </div>
                </div>

                <div>
                  <label htmlFor="reg-nick" className="block font-medium">Никнейм *</label>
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
              </>
            ) : null}

            <div>
              <label htmlFor="reg-contact" className="block font-medium">
                Электронная почта или номер телефона *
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
                Пароль *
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

            <button
              type="submit"
              disabled={authBusy}
              className="w-full bg-brand-500 py-3.5 text-sm font-semibold uppercase tracking-[0.14em] text-paper transition-colors hover:bg-brand-600 disabled:opacity-50"
            >
              {authBusy
                ? '…'
                : authMode === 'register'
                  ? t('create_reg_submit')
                  : t('create_login_submit')}
            </button>
          </form>
        </div>
      </main>
    );
  }

  // 1b. Mandatory body parameters gate if logged-in user hasn't filled gender/height/weight/chest/waist/hips yet
  const missingCoreOnEntry = getMissingCoreMeasurements(buyerProfile.savedMeasurements);
  const needsBodyParamsGate = !buyerProfile.gender || !buyerProfile.weightKg || missingCoreOnEntry.length > 0;
  if (needsBodyParamsGate) {
    function handleSaveRequiredBody(e: FormEvent) {
      e.preventDefault();
      setRegError(null);
      const h = Number(regHeight);
      const w = Number(regWeight);
      const ch = Number(regChest);
      const wa = Number(regWaist);
      const hi = Number(regHips);
      if (!Number.isFinite(h) || h < 120 || h > 230 || !Number.isFinite(w) || w < 30 || w > 220) {
        setRegError('Укажите корректные рост (см) и вес (кг).');
        return;
      }
      if (!Number.isFinite(ch) || ch < 50 || !Number.isFinite(wa) || wa < 40 || !Number.isFinite(hi) || hi < 55) {
        setRegError('Заполните обхваты груди, талии и бёдер (см) — без них переход к CREATE невозможен.');
        return;
      }
      const nextMeasures: CustomMeasurements = {
        ...buyerProfile.savedMeasurements,
        heightCm: h,
        chestCm: ch,
        waistCm: wa,
        hipsCm: hi,
      };
      updateBuyerProfile({ gender: regGender, weightKg: w });
      saveMeasurements(buyerProfile.savedStandardSize, nextMeasures);
      setBodyType(regGender);
      setHeightCm(h);
      setWeightKg(w);
      setCustomMeasurements(nextMeasures);
      markSizePromptSeen();
    }

    return (
      <main className="mx-auto max-w-lg px-4 py-12 sm:px-6">
        <form onSubmit={handleSaveRequiredBody} className="space-y-5 border border-gray-200 bg-paper p-7 sm:p-8 text-sm">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-500">
              {t('create_reg_subtitle')}
            </p>
            <h1 className="mt-2 font-display text-3xl font-bold">{t('create_reg_body_title')}</h1>
            <p className="mt-2 text-xs leading-relaxed text-gray-600">
              {t('create_reg_body_gate_desc')}
            </p>
          </div>
          {regError ? <Notice kind="error">{regError}</Notice> : null}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setRegGender('female')}
              className={`border py-2.5 text-xs font-semibold ${regGender === 'female' ? 'border-ink bg-ink text-paper' : 'border-gray-200 bg-milk'}`}
            >
              {t('female_model')}
            </button>
            <button
              type="button"
              onClick={() => setRegGender('male')}
              className={`border py-2.5 text-xs font-semibold ${regGender === 'male' ? 'border-ink bg-ink text-paper' : 'border-gray-200 bg-milk'}`}
            >
              {t('male_model')}
            </button>
          </div>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span className="font-semibold">{t('height')} ({t('cm')}) *</span>
              <input type="number" required min={120} max={230} placeholder="168" value={regHeight} onChange={(e) => setRegHeight(e.target.value)} className="w-full border border-gray-200 bg-milk px-3 py-2 text-sm" />
            </label>
            <label className="space-y-1">
              <span className="font-semibold">{t('weight')} ({t('kg')}) *</span>
              <input type="number" required min={30} max={220} placeholder="56" value={regWeight} onChange={(e) => setRegWeight(e.target.value)} className="w-full border border-gray-200 bg-milk px-3 py-2 text-sm" />
            </label>
          </div>
          <div className="grid grid-cols-3 gap-2.5 text-xs">
            <label className="space-y-1">
              <span className="font-semibold">{t('chest')} ({t('cm')}) *</span>
              <input type="number" required min={50} max={180} placeholder="88" value={regChest} onChange={(e) => setRegChest(e.target.value)} className="w-full border border-gray-200 bg-milk px-3 py-2 text-sm" />
            </label>
            <label className="space-y-1">
              <span className="font-semibold">{t('waist')} ({t('cm')}) *</span>
              <input type="number" required min={40} max={160} placeholder="64" value={regWaist} onChange={(e) => setRegWaist(e.target.value)} className="w-full border border-gray-200 bg-milk px-3 py-2 text-sm" />
            </label>
            <label className="space-y-1">
              <span className="font-semibold">{t('hips')} ({t('cm')}) *</span>
              <input type="number" required min={55} max={190} placeholder="94" value={regHips} onChange={(e) => setRegHips(e.target.value)} className="w-full border border-gray-200 bg-milk px-3 py-2 text-sm" />
            </label>
          </div>
          <button type="submit" className="w-full bg-brand-500 py-3.5 text-xs font-semibold uppercase tracking-wider text-paper hover:bg-brand-600">
            {t('create_save_body_submit')}
          </button>
        </form>
      </main>
    );
  }

  function pushHistory(
    nextGarment: CreateGarmentType,
    nextDetails: CreateGarmentDetails,
    nextPlaced: PlacedGarmentDetail[],
    meta?: { fabricId?: string; studioImageUrl?: string | null; label?: string },
  ) {
    const timeLabel = new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
    setHistory((prev) => {
      const sliced = prev.slice(0, historyIdx + 1);
      return [
        ...sliced,
        {
          garmentType: nextGarment,
          details: nextDetails,
          placedDetails: nextPlaced,
          fabricId: meta?.fabricId ?? fabricId,
          studioImageUrl: meta?.studioImageUrl !== undefined ? meta.studioImageUrl : studioImageUrl,
          label: meta?.label ?? `Версия ${sliced.length + 1}`,
          timestamp: timeLabel,
        },
      ].slice(-40);
    });
    setHistoryIdx((idx) => Math.min(idx + 1, 39));
    try {
      window.localStorage.setItem(
        AUTOSAVE_KEY,
        JSON.stringify({
          garmentType: nextGarment,
          projectTitle,
          fabricId: meta?.fabricId ?? fabricId,
          details: nextDetails,
          placedDetails: nextPlaced,
          hasCreatedGarment: true,
          activeDesignPrompt,
        }),
      );
      setAutoSavedAt(timeLabel);
    } catch {
      // storage quota full — non-blocking
    }
  }

  function handleRestoreHistory(idx: number) {
    const entry = history[idx];
    if (!entry) return;
    setHistoryIdx(idx);
    setGarmentType(entry.garmentType);
    setDetails(entry.details);
    setPlacedDetails(entry.placedDetails);
    if (entry.fabricId) setFabricId(entry.fabricId);
    if (entry.studioImageUrl !== undefined) setStudioImageUrl(entry.studioImageUrl);
    setDraftDetail(null);
  }

  function handleUndo() {
    if (historyIdx <= 0) return;
    handleRestoreHistory(historyIdx - 1);
  }

  function handleRedo() {
    if (historyIdx >= history.length - 1) return;
    handleRestoreHistory(historyIdx + 1);
  }

  async function triggerStudioRender(opts: {
    nextGarment: CreateGarmentType;
    nextFabric: FabricItem;
    nextDetails: CreateGarmentDetails;
    nextPlaced?: PlacedGarmentDetail[];
    promptText?: string;
    note?: string;
    editInstruction?: { zone: string; action: 'add' | 'remove' | 'replace'; detail: string };
    stepLabel?: string;
  }) {
    setStudioGenerating(true);
    setStudioGenNote(opts.note ?? 'ИИ генерирует студийную графику изделия…');
    try {
      const rendered = await generatePhotorealisticLookbook({
        garmentType: opts.nextGarment,
        fabric: opts.nextFabric,
        details: opts.nextDetails,
        bodyType,
        heightCm,
        weightKg,
        placedDetails: opts.nextPlaced ?? placedDetails,
        directionIndex,
        renderMode: 'studio_garment',
        editInstruction: opts.editInstruction,
        userPrompt: opts.promptText || activeDesignPrompt,
        referenceImageDataUrl: opts.editInstruction ? studioImageUrl || referenceImageUrl : referenceImageUrl,
      });
      setStudioImageUrl(rendered.imageDataUrl);
      if (!originalStudioImageUrl) {
        setOriginalStudioImageUrl(rendered.imageDataUrl);
      }
      setHistory((prev) =>
        prev.map((h, i) =>
          i === prev.length - 1
            ? { ...h, studioImageUrl: rendered.imageDataUrl, label: opts.stepLabel ?? h.label }
            : h,
        ),
      );
      setMessages((prev) => [
        ...prev,
        {
          id: `studio-${Date.now()}`,
          sender: 'assistant',
          text: opts.editInstruction
            ? `Обновил только выбранную область (${opts.stepLabel ?? opts.editInstruction.zone}). Остальные детали сохранены.`
            : 'Вот ваш дизайн. Вы можете приблизить любую зону, нажать на деталь и добавить, убрать или заменить её.',
          imageUrl: rendered.imageDataUrl,
        },
      ]);
    } catch {
      // Keep structured specs & 3D model cleanly intact even if image API temporarily spikes
    } finally {
      setStudioGenerating(false);
      setStudioGenNote(null);
    }
  }

  function handleZoneAdd(zone: StudioGarmentZone) {
    setSelectedZoneId(zone.id);
    if (zone.id === 'lining') setLibraryTab('construction');
    else if (zone.id === 'pockets') setLibraryTab('garment_parts');
    else setLibraryTab('garment_parts');
    setMobileSheet('library');
  }

  function handleZoneRemove(zone: StudioGarmentZone) {
    if (detailsLocked) {
      setSavedNotice(t('create_locked_notice'));
      return;
    }
    const nextDetails: CreateGarmentDetails = {
      ...details,
      ...(zone.removeAction.detailsPatch ?? {}),
      ...(zone.removeAction.insidePatch
        ? { insideSpecs: { ...(details.insideSpecs ?? {}), ...zone.removeAction.insidePatch } }
        : {}),
    };
    setHasCreatedGarment(true);
    setDetails(nextDetails);
    pushHistory(garmentType, nextDetails, placedDetails, { label: `− ${zone.removeAction.label}` });
    if (workspaceMode === 'graphic') {
      void triggerStudioRender({
        nextGarment: garmentType,
        nextFabric: selectedFabric,
        nextDetails,
        note: `Убираем деталь в зоне «${zone.labelRu}»…`,
        stepLabel: `Убрано: ${zone.labelRu}`,
        editInstruction: { zone: zone.labelEn, action: 'remove', detail: zone.removeAction.promptEn },
      });
    }
  }

  function handleZoneReplace(
    zone: StudioGarmentZone,
    option: StudioGarmentZone['replaceOptions'][number],
  ) {
    if (detailsLocked) {
      setSavedNotice(t('create_locked_notice'));
      return;
    }
    const nextDetails: CreateGarmentDetails = {
      ...details,
      ...(option.detailsPatch ?? {}),
      ...(option.insidePatch
        ? { insideSpecs: { ...(details.insideSpecs ?? {}), ...option.insidePatch } }
        : {}),
    };
    setHasCreatedGarment(true);
    setDetails(nextDetails);
    pushHistory(garmentType, nextDetails, placedDetails, { label: `↻ ${option.label}` });
    if (workspaceMode === 'graphic') {
      void triggerStudioRender({
        nextGarment: garmentType,
        nextFabric: selectedFabric,
        nextDetails,
        note: `Заменяем «${zone.labelRu}» → ${option.label}…`,
        stepLabel: `${zone.labelRu}: ${option.label}`,
        editInstruction: { zone: zone.labelEn, action: 'replace', detail: option.promptEn },
      });
    }
  }

  function handleZoneCustomPrompt(zone: StudioGarmentZone, promptText: string) {
    const parsed = interpretDesignPrompt(promptText, garmentType, details);
    const nextDetails: CreateGarmentDetails = { ...details, ...(parsed.detailsPatch ?? {}) };
    setHasCreatedGarment(true);
    setDetails(nextDetails);
    pushHistory(garmentType, nextDetails, placedDetails, { label: `${zone.labelRu}: ${promptText.slice(0, 22)}` });
    setMessages((prev) => [...prev, { id: `zu-${Date.now()}`, sender: 'user', text: `[${zone.labelRu}] ${promptText}` }]);
    void triggerStudioRender({
      nextGarment: garmentType,
      nextFabric: selectedFabric,
      nextDetails,
      promptText,
      note: `Редактируем «${zone.labelRu}»…`,
      stepLabel: `${zone.labelRu}: ${promptText.slice(0, 22)}`,
      editInstruction: { zone: zone.labelEn, action: 'replace', detail: promptText },
    });
  }

  function handleApplyStudioElement(item: StudioElementItem) {
    if (detailsLocked) {
      setSavedNotice(t('create_locked_notice'));
      return;
    }
    const nextDetails: CreateGarmentDetails = {
      ...details,
      ...(item.detailsPatch ?? {}),
      ...(item.insidePatch
        ? { insideSpecs: { ...(details.insideSpecs ?? {}), ...item.insidePatch } }
        : {}),
    };
    setHasCreatedGarment(true);
    setDetails(nextDetails);
    setMobileSheet('none');
    pushHistory(garmentType, nextDetails, placedDetails, { label: `+ ${item.label}` });
    if (workspaceMode === 'graphic') {
      const zoneTarget = selectedZoneId ?? item.defaultZone;
      void triggerStudioRender({
        nextGarment: garmentType,
        nextFabric: selectedFabric,
        nextDetails,
        note: `Добавляем «${item.label}»…`,
        stepLabel: `+ ${item.label}`,
        editInstruction: { zone: zoneTarget, action: 'add', detail: item.promptEn },
      });
    }
  }

  function handleSelectStudioFabricType(item: StudioFabricTypeItem) {
    const matched =
      fabrics.find((f) => f.materialType === item.mappedMaterial && f.colorFamily === selectedFabric.colorFamily) ??
      fabrics.find((f) => f.materialType === item.mappedMaterial) ??
      selectedFabric;
    setFabricId(matched.id);
    setHasCreatedGarment(true);
    setMobileSheet('none');
    pushHistory(garmentType, details, placedDetails, { fabricId: matched.id, label: `Ткань: ${item.label}` });
    if (workspaceMode === 'graphic' && studioImageUrl) {
      void triggerStudioRender({
        nextGarment: garmentType,
        nextFabric: matched,
        nextDetails: details,
        note: `Применяем ткань «${item.label}»…`,
        stepLabel: `Ткань: ${item.label}`,
        editInstruction: { zone: 'entire garment material', action: 'replace', detail: `${item.en} fabric texture while keeping exact garment shape` },
      });
    }
  }

  function handleSelectStudioTexture(item: StudioTextureFinishItem) {
    const nextDetails: CreateGarmentDetails = {
      ...details,
      surfaceFinish: item.surfaceFinish ?? details.surfaceFinish,
    };
    setDetails(nextDetails);
    setHasCreatedGarment(true);
    setMobileSheet('none');
    pushHistory(garmentType, nextDetails, placedDetails, { label: `Текстура: ${item.label}` });
    if (workspaceMode === 'graphic' && studioImageUrl) {
      void triggerStudioRender({
        nextGarment: garmentType,
        nextFabric: selectedFabric,
        nextDetails,
        note: `Применяем текстуру «${item.label}»…`,
        stepLabel: `Текстура: ${item.label}`,
        editInstruction: { zone: 'fabric surface texture', action: 'replace', detail: `${item.en} finish keeping exact silhouette` },
      });
    }
  }

  function handleSelectStudioColorOrPrint(item: StudioColorOrPrintItem) {
    const nextFabric = item.colorFamily
      ? pickMatchingFabric(fabrics, item.colorFamily, selectedFabric.materialType) ?? selectedFabric
      : selectedFabric;
    const nextDetails: CreateGarmentDetails = item.pattern
      ? { ...details, pattern: item.pattern }
      : details;
    setFabricId(nextFabric.id);
    if (item.pattern) setDetails(nextDetails);
    setHasCreatedGarment(true);
    setMobileSheet('none');
    pushHistory(garmentType, nextDetails, placedDetails, { fabricId: nextFabric.id, label: `Цвет/принт: ${item.label}` });
    if (workspaceMode === 'graphic' && studioImageUrl) {
      void triggerStudioRender({
        nextGarment: garmentType,
        nextFabric,
        nextDetails,
        note: `Меняем цвет/принт: ${item.label} (форма сохранена)…`,
        stepLabel: `Цвет: ${item.label}`,
        editInstruction: {
          zone: 'color and print only',
          action: 'replace',
          detail: `${item.promptEn}, strictly keeping the exact same garment shape, sleeves, collar, and seams`,
        },
      });
    }
  }

  function handleRequestAtelierCatalogQuick() {
    const approved = allAteliers.filter((a) => a.verificationStatus === 'approved');
    const targetAtelier = approved[0];
    if (targetAtelier) {
      requestAtelierMaterialCatalog({
        atelierId: targetAtelier.id,
        atelierName: targetAtelier.name,
        city: targetAtelier.city,
        buyerContact: registeredUser?.contact || buyerProfile.phone || buyerProfile.email || 'Клиент SAMMI',
        garmentTitle: projectTitle,
        note: `Интересует ткань: ${selectedFabric.name} (${selectedFabric.shadeName})`,
      });
      setCatalogReqNotice(`Запрос каталога материалов отправлен в ателье «${targetAtelier.name}» (${targetAtelier.city}).`);
    } else {
      setCatalogReqNotice(
        'Заявка на каталог материалов зафиксирована — как только ателье-партнёр подключится в вашем городе, вы получите список доступных тканей.',
      );
    }
  }

  function handleRotateClockwise() {
    setDirectionIndex((prev) => ((prev + 1) % 4) as ViewDirectionIndex);
  }

  function handleSelectGarment(next: CreateGarmentType) {
    const nextDetails = { ...DEFAULT_GARMENT_DETAILS[next] };
    setHasCreatedGarment(true);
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

  function handleSelectCatalogStyle(entry: GarmentStyleEntry) {
    if (detailsLocked) {
      setSavedNotice(t('create_locked_notice'));
      return;
    }
    const nextDetails: CreateGarmentDetails = {
      ...DEFAULT_GARMENT_DETAILS[entry.baseType],
      ...entry.detailsPatch,
      styleId: entry.id,
      styleName: entry.en,
      styleCategory: entry.categoryId,
    };
    setHasCreatedGarment(true);
    setGarmentType(entry.baseType);
    setDetails(nextDetails);
    setDraftDetail(null);
    if (entry.colorHint) setSelectedColorFamily(entry.colorHint);
    const matchedFabric = pickMatchingFabric(fabrics, entry.colorHint, entry.materialHint);
    if (matchedFabric) {
      setFabricId(matchedFabric.id);
      setSelectedColorFamily(matchedFabric.colorFamily);
    }
    pushHistory(entry.baseType, nextDetails, placedDetails);
    setProjectTitle(lang === 'en' ? entry.en : entry.ru);
    setActiveDesignPrompt(entry.en);
  }

  function handleToggleConstructiveElement(entry: ConstructiveElementEntry) {
    if (detailsLocked) {
      setSavedNotice(t('create_locked_notice'));
      return;
    }
    const patch = applyConstructiveElement(details, entry);
    const nextDetails: CreateGarmentDetails = { ...details, ...patch };
    setHasCreatedGarment(true);
    setDetails(nextDetails);
    pushHistory(garmentType, nextDetails, placedDetails);
  }

  function handleUpdateDetails(patch: Partial<CreateGarmentDetails>) {
    if (detailsLocked) {
      setSavedNotice(t('create_locked_notice'));
      return;
    }
    const nextDetails = { ...details, ...patch };
    setHasCreatedGarment(true);
    setDetails(nextDetails);
    pushHistory(garmentType, nextDetails, placedDetails);
  }

  function handleSelectDetailColor(hex: string) {
    setSelectedDetailColor(hex);
    setDraftDetail((prev) => (prev ? { ...prev, colorHex: hex } : null));
  }

  function handleStartDragDetail(kind: PlacedDetailKind) {
    if (detailsLocked) {
      setSavedNotice(t('create_locked_notice'));
      return;
    }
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
    if (detailsLocked) {
      setSavedNotice(t('create_locked_notice'));
      return;
    }
    const nextPlaced = [...placedDetails, draftDetail];
    setHasCreatedGarment(true);
    setPlacedDetails(nextPlaced);
    setDraftDetail(null);
    pushHistory(garmentType, details, nextPlaced);
  }

  function handleRemovePlacedDetail(id: string) {
    if (detailsLocked) {
      setSavedNotice(t('create_locked_notice'));
      return;
    }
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
        // Keep data: URL in referenceImageUrl when present so 3D canvas auto-background-removal never hits CORS taint
        setReferenceImageUrl((prev) => (prev?.startsWith('data:') ? prev : cdnUrl));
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
        const currentSummaryParts = [
          details.styleName ? `style=${details.styleName}` : `type=${garmentType}`,
          `fit=${details.fit}`,
          `length=${details.length}`,
          `sleeves=${details.sleeves}`,
          `collar=${details.collar}`,
          details.pattern !== 'solid' ? `pattern=${details.pattern}` : '',
          details.laceZones && details.laceZones.length > 0 ? `laceZones=${details.laceZones.join(',')}` : '',
          details.belted ? 'belted=true' : '',
          details.doubleBreasted ? 'doubleBreasted=true' : '',
          placedDetails.length > 0 ? `placedDetails=${placedDetails.map((d) => d.label).join(',')}` : '',
        ].filter(Boolean);
        const res = await sendGeminiCreateChat(
          {
            message: text,
            imageDataUrl: attached,
            currentGarment: garmentType,
            currentFabricName: selectedFabric.name,
            currentDetailsSummary: currentSummaryParts.join('; '),
            lang,
            history: nextHistory.slice(-6).map((m) => ({
              role: m.sender === 'user' ? 'user' : 'assistant',
              text: m.text,
            })),
          },
          aiStatus.mode,
        );

        const localParsed = text ? interpretDesignPrompt(text, garmentType, details) : null;
        const resolvedGarmentType: CreateGarmentType | undefined =
          res.garmentType ?? localParsed?.garmentType;
        const nextGarment = resolvedGarmentType ?? garmentType;
        const patchWithLength: Partial<CreateGarmentDetails> = { ...res.detailsPatch };
        // Merge rich 17-category / 468-style taxonomy fields parsed locally whenever Gemini omitted them
        if (localParsed) {
          const lp = localParsed.detailsPatch;
          const extendedKeys = [
            'styleId',
            'styleName',
            'styleCategory',
            'garmentForm',
            'skirtSilhouette',
            'neckline',
            'sleeveStyle',
            'hemline',
            'surfaceFinish',
            'belted',
            'doubleBreasted',
          ] as const;
          for (const k of extendedKeys) {
            if (patchWithLength[k] === undefined && lp[k] !== undefined) {
              (patchWithLength as Record<string, unknown>)[k] = lp[k];
            }
          }
          if (!patchWithLength.waistRise && lp.waistRise) {
            patchWithLength.waistRise = lp.waistRise;
          } else if (lp.waistRise === 'ultra_low' || lp.waistRise === 'ultra_high') {
            patchWithLength.waistRise = lp.waistRise;
          }
          if (!patchWithLength.legStyle && lp.legStyle) {
            patchWithLength.legStyle = lp.legStyle;
          } else if (
            lp.legStyle &&
            lp.legStyle !== 'straight' &&
            (!patchWithLength.legStyle || patchWithLength.legStyle === 'straight')
          ) {
            patchWithLength.legStyle = lp.legStyle;
          }
          const hasMatchedCatalogStyle = Boolean(lp.styleId);
          if (lp.hood !== undefined && patchWithLength.hood === undefined) {
            patchWithLength.hood = lp.hood;
          }
          if (lp.length && !patchWithLength.length && hasMatchedCatalogStyle) {
            patchWithLength.length = lp.length;
          }
          if (lp.sleeves && !patchWithLength.sleeves && hasMatchedCatalogStyle) {
            patchWithLength.sleeves = lp.sleeves;
          }
          if (lp.collar && !patchWithLength.collar && hasMatchedCatalogStyle) {
            patchWithLength.collar = lp.collar;
          }
          if (lp.fit && !patchWithLength.fit && hasMatchedCatalogStyle) {
            patchWithLength.fit = lp.fit;
          }
          if (lp.construction) {
            patchWithLength.construction = {
              ...(details.construction ?? {}),
              ...lp.construction,
              ...(patchWithLength.construction ?? {}),
              decorativeTypes: [
                ...new Set([
                  ...(lp.construction.decorativeTypes ?? []),
                  ...(patchWithLength.construction?.decorativeTypes ?? []),
                ]),
              ].slice(0, 6),
            };
          }
        }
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
        // Ensure requested waistRise / legStyle / blazer lapel / printText ALWAYS apply even if Gemini omitted them
        if (!patchWithLength.waistRise) {
          if (/(низк[а-яё]*[\s-]*посад|занижен|на[\s-]*б[её]др|low[\s-]*rise)/i.test(text)) {
            patchWithLength.waistRise = 'low';
          } else if (/(высок[а-яё]*[\s-]*посад|завышен|high[\s-]*rise)/i.test(text)) {
            patchWithLength.waistRise = 'high';
          }
        }
        if (!patchWithLength.legStyle) {
          if (/(кл[её]ш|раскл[её]ш|flare|bootcut|bell[\s-]*bottom)/i.test(text)) {
            patchWithLength.legStyle = 'flare';
          } else if (/(труб|палаццо|багги|baggy|wide[\s-]*leg|широк[а-яё]*[\s-]*(джинс|брюк|штан))/i.test(text)) {
            patchWithLength.legStyle = 'wide';
          } else if (/(скинни|skinny|в[\s-]*обтяжк)/i.test(text)) {
            patchWithLength.legStyle = 'skinny';
          }
        }
        if (nextGarment === 'jacket' && /(пиджак|блейзер|жакет|blazer)/i.test(text)) {
          if (/(без\s+воротник|collarless)/i.test(text)) {
            patchWithLength.collar = 'crew';
            patchWithLength.neckline = 'collarless';
          } else if (!patchWithLength.collar) {
            patchWithLength.collar = 'lapel';
          }
          patchWithLength.zipper = 'none';
        }
        // Crewneck sweater guard (no hood, no kangaroo pocket!)
        if (/(свитер|джемпер|пуловер|sweater|jumper|pullover)/i.test(text) && !/(капюшон|hood)/i.test(text)) {
          patchWithLength.hood = false;
          patchWithLength.pockets = 'none';
          patchWithLength.collar = 'crew';
          patchWithLength.cuffs = 'ribbed';
        }
        // Uploaded graphic/artwork print guard: NEVER turn an uploaded kitten/drawing into literal printText!
        const hasRefPhoto = Boolean(attached || referenceImageUrl);
        const wantsGraphicPrint =
          /(нарисов|рисун|картинк|иллюстрац|кошк|кот[её]н|собак|принт\s+с\s+фото|это\s+фото|в\s+(?:левом|правом)?\s*(?:нижнем|верхнем)?\s*угл|bottom[\s-]*left|bottom[\s-]*right)/i.test(
            text,
          );
        const explicitlyQuotedText = /["«]([^"»]{2,24})["»]/.exec(text);
        const explicitlyNamedText = /(?:с\s+надписью|надпись(?:ю)?)\s+([A-Za-zА-Яа-яЁё0-9][A-Za-zА-Яа-яЁё0-9\s_-]{1,20})/i.exec(text);
        if (hasRefPhoto && wantsGraphicPrint) {
          if (!patchWithLength.graphicPlacement || patchWithLength.graphicPlacement === 'none') {
            if (/(лев\w*\s+нижн|нижн\w*\s+лев|снизу\s+слев|слева\s+сниз|bottom[\s-]*left|lower[\s-]*left)/i.test(text)) {
              patchWithLength.graphicPlacement = 'bottom_left';
            } else if (/(прав\w*\s+нижн|нижн\w*\s+прав|снизу\s+справ|справа\s+сниз|bottom[\s-]*right|lower[\s-]*right)/i.test(text)) {
              patchWithLength.graphicPlacement = 'bottom_right';
            } else if (/(на\s+спин|сзади|back)/i.test(text)) {
              patchWithLength.graphicPlacement = 'back_center';
            } else if (/(слева\s+на\s+груд|left\s+chest)/i.test(text)) {
              patchWithLength.graphicPlacement = 'left_chest';
            } else if (/(в\s+углу|угл\w*)/i.test(text)) {
              patchWithLength.graphicPlacement = 'bottom_left';
            } else {
              patchWithLength.graphicPlacement = 'center_chest';
            }
          }
          // Strip accidental non-text object words (like "кошка" / "cat") that Gemini put into printText!
          if (!explicitlyQuotedText && !explicitlyNamedText) {
            patchWithLength.printText = '';
          }
        } else if (!patchWithLength.printText) {
          if (explicitlyQuotedText?.[1]) patchWithLength.printText = explicitlyQuotedText[1].trim();
          else if (explicitlyNamedText?.[1]) patchWithLength.printText = explicitlyNamedText[1].trim().split(/[,.!?;]/)[0]!.trim().slice(0, 24);
        }
        // Ensure requested lace zones (кружева внизу / на рукавах / около ключиц) ALWAYS apply
        if (!patchWithLength.laceZones && /(кружев|кружив|ажур|гипюр|lace)/i.test(text)) {
          const lz: Array<'hem' | 'sleeves' | 'neckline'> = [];
          if (/(внизу|подол|по низу|по краю|снизу|hem|bottom)/i.test(text)) lz.push('hem');
          if (/(рукав|манжет|sleeve|cuff)/i.test(text)) lz.push('sleeves');
          if (/(ключиц|вырез|горловин|декольте|сверху|плеч|neckline|collarbone)/i.test(text)) lz.push('neckline');
          patchWithLength.laceZones = lz.length > 0 ? lz : ['neckline', 'hem'];
        }
        const nextDetailsFinal =
          resolvedGarmentType && resolvedGarmentType !== garmentType
            ? { ...DEFAULT_GARMENT_DETAILS[resolvedGarmentType], ...patchWithLength }
            : { ...details, ...patchWithLength };
        if (resolvedGarmentType && resolvedGarmentType !== garmentType) {
          setGarmentType(resolvedGarmentType);
          setActiveDesignPrompt(text);
        } else if (text) {
          setActiveDesignPrompt((prev) => (prev ? `${prev}. ${text}` : text));
        }
        setDetails(nextDetailsFinal);
        setHasCreatedGarment(true);
        pushHistory(nextGarment, nextDetailsFinal, placedDetails);
        const resolvedMaterial = res.materialType ?? localParsed?.materialType;
        const resolvedColor = res.colorFamily ?? localParsed?.colorFamily;
        const isDenimReq = resolvedMaterial === 'Деним' || nextGarment === 'jeans';
        const effectiveColor = resolvedColor ?? (isDenimReq ? 'blue' : undefined);
        const effectiveMaterial = resolvedMaterial ?? (nextGarment === 'jeans' && selectedFabric.materialType !== 'Деним' ? 'Деним' : undefined);
        if (effectiveColor) setSelectedColorFamily(effectiveColor);
        const matchedFabric = pickMatchingFabric(fabrics, effectiveColor, effectiveMaterial);
        if (matchedFabric) setFabricId(matchedFabric.id);
        if (res.suggestedTitle) setProjectTitle(res.suggestedTitle);
        else if (localParsed?.detailsPatch.styleName) {
          setProjectTitle(localParsed.detailsPatch.styleName);
        } else {
          const label = CREATE_GARMENT_OPTIONS.find((g) => g.id === nextGarment)?.label ?? 'Изделие';
          setProjectTitle(`${label} — ${matchedFabric?.shadeName ?? selectedFabric.shadeName}`);
        }

        const notesText = res.styleNotes.length > 0 ? `\n\n• ${res.styleNotes.join('\n• ')}` : '';
        setMessages((prev) => [
          ...prev,
          { id: `a-${Date.now()}`, sender: 'assistant', text: `${res.reply}${notesText}` },
        ]);
        if (workspaceMode === 'graphic') {
          void triggerStudioRender({
            nextGarment,
            nextFabric: matchedFabric ?? selectedFabric,
            nextDetails: nextDetailsFinal,
            promptText: text,
            stepLabel: res.suggestedTitle || text.slice(0, 28),
            ...(studioImageUrl && (!resolvedGarmentType || resolvedGarmentType === garmentType)
              ? {
                  editInstruction: {
                    zone: selectedZoneId ?? 'requested garment detail',
                    action: 'replace' as const,
                    detail: text,
                  },
                }
              : {}),
          });
        }
      } catch (err) {
        // Honest fallback if Gemini upstream has a temporary 503/429 spike: still apply local keyword updates cleanly!
        const parsed = text ? interpretDesignPrompt(text, garmentType, details) : null;
        if (parsed) {
          const nextGarmentFallback = parsed.garmentType ?? garmentType;
          const nextDetailsFallback =
            parsed.garmentType && parsed.garmentType !== garmentType
              ? { ...DEFAULT_GARMENT_DETAILS[parsed.garmentType], ...parsed.detailsPatch }
              : { ...details, ...parsed.detailsPatch };
          if (parsed.garmentType && parsed.garmentType !== garmentType) {
            setGarmentType(parsed.garmentType);
            setActiveDesignPrompt(text);
          } else if (text) {
            setActiveDesignPrompt((prev) => (prev ? `${prev}. ${text}` : text));
          }
          setDetails(nextDetailsFallback);
          setHasCreatedGarment(true);
          pushHistory(nextGarmentFallback, nextDetailsFallback, placedDetails, { label: text.slice(0, 28) });
          if (parsed.colorFamily) setSelectedColorFamily(parsed.colorFamily);
          const matchedFabric = pickMatchingFabric(fabrics, parsed.colorFamily, parsed.materialType);
          if (matchedFabric) setFabricId(matchedFabric.id);
          if (workspaceMode === 'graphic') {
            void triggerStudioRender({
              nextGarment: nextGarmentFallback,
              nextFabric: matchedFabric ?? selectedFabric,
              nextDetails: nextDetailsFallback,
              promptText: text,
              stepLabel: text.slice(0, 28),
            });
          }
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
      setHasCreatedGarment(true);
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
      referenceImageUrl,
      createdAt: now,
      updatedAt: now,
    };
  }

  function handleOpenDonePanel() {
    setDoneStep('choice');
    setActivePanel('done');
  }

  function handleSaveOnlyDesign() {
    const proj = buildProject();
    saveDesignProject(proj);
    setSavedNotice(`Дизайн «${proj.title}» сохранён в Личном кабинете.`);
    setDoneStep('saved');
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
                  {t('welcome')}, {registeredUser.nickname}
                </p>
                <h2 id="size-modal-title" className="mt-1 font-display text-3xl font-bold">
                  {t('create_measurements')}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-gray-600">
                  {t('create_size_modal_desc')}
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
                    {localizeMeasurementLabel(f.key, f.label, lang)}
                    {f.requiredForTailoring ? ' *' : ''}
                  </span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={30}
                    max={250}
                    placeholder={f.placeholder}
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
                {t('create_skip')}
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
                {t('create_save_and_open')}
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
                {t('create_installed')}: <strong className="text-ink">{placedDetails.length}</strong>
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => setDetailsLocked((v) => !v)}
                className={`whitespace-nowrap border px-2.5 py-2 text-xs font-semibold transition-colors ${
                  detailsLocked
                    ? 'border-brand-500 bg-brand-50 text-brand-600'
                    : 'border-gray-300 bg-milk text-ink hover:border-ink'
                }`}
              >
                {detailsLocked ? t('create_locked') : t('create_lock')}
              </button>
              <button
                type="button"
                onClick={handleRotateClockwise}
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap border border-gray-300 bg-milk px-2.5 py-2 text-xs font-semibold text-ink hover:border-ink"
              >
                <span aria-hidden="true">↻</span>
                <span>90°</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  // Auto-commit any positioned draft button/bow/pocket so it is NEVER silently lost when pressing "Готово"!
                  if (draftDetail && !detailsLocked) {
                    const committed = [...placedDetails, draftDetail];
                    setHasCreatedGarment(true);
                    setPlacedDetails(committed);
                    pushHistory(garmentType, details, committed);
                  }
                  setDraftDetail(null);
                  setDetailsFullScreen(false);
                }}
                className="shrink-0 whitespace-nowrap bg-ink px-3.5 py-2 text-xs font-semibold uppercase tracking-wider text-paper hover:bg-brand-500"
              >
                {t('done')}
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
              basewearOnly={!hasCreatedGarment}
            />

            {/* Floating "Поставить" bar when dragging a detail onto the garment */}
            {draftDetail ? (
              <div className="absolute bottom-3 left-1/2 z-30 flex max-w-[calc(100%-1rem)] flex-wrap items-center justify-center gap-1.5 border border-gray-200 bg-paper/95 px-2.5 py-2 shadow-lg backdrop-blur-sm">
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
                  className="whitespace-nowrap bg-emerald-600 px-4 py-2 text-xs font-bold uppercase tracking-wider text-white shadow-sm hover:bg-emerald-700"
                >
                  {t('create_place_btn')}
                </button>
                <button
                  type="button"
                  onClick={() => setDraftDetail(null)}
                  className="whitespace-nowrap border border-gray-300 bg-milk px-3 py-2 text-xs font-medium text-gray-700 hover:border-ink"
                >
                  {t('cancel')}
                </button>
              </div>
            ) : null}
          </div>

          {/* Bottom Full-Screen Detail Palette Tray */}
          <div className="max-h-[40dvh] overflow-y-auto border-t border-gray-200 bg-paper px-3 py-3 sm:px-5">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setDetailsStudioTab('elements')}
                  className={`border px-3 py-1.5 text-xs font-semibold ${
                    detailsStudioTab === 'elements'
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-gray-200 bg-milk text-ink'
                  }`}
                >
                  {t('create_studio_elements')}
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
                  {t('create_studio_cut')}
                </button>
              </div>

              {placedDetails.length > 0 ? (
                <span className="text-[11px] text-gray-600">
                  {t('create_on_garment')}: <strong>{placedDetails.length}</strong>
                </span>
              ) : null}
            </div>

            {detailsStudioTab === 'elements' ? (
              <div className="space-y-2.5">
                {/* Category filter pills for all 34 3D details */}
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
                        {getDetailCategoryLabel(cat.id, lang)} ({count})
                      </button>
                    );
                  })}
                </div>

                {/* Live Detail Color Picker (16 curated swatches + Match fabric + custom RGB picker) */}
                <div className="flex flex-wrap items-center gap-1.5 border border-gray-200 bg-milk px-2.5 py-2">
                  <span className="mr-1 text-[11px] font-semibold text-ink">{t('create_detail_color')}:</span>
                  {DETAIL_COLOR_SWATCHES.map((sw) => {
                    const currentColor = draftDetail?.colorHex ?? selectedDetailColor;
                    const isActive = currentColor === sw.hex;
                    const swLabel = getDetailColorLabel(sw.id, lang);
                    if (sw.hex === 'fabric') {
                      return (
                        <button
                          key={sw.id}
                          type="button"
                          onClick={() => handleSelectDetailColor('fabric')}
                          title={swLabel}
                          aria-label={swLabel}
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
                          <span>{swLabel}</span>
                        </button>
                      );
                    }
                    return (
                      <button
                        key={sw.id}
                        type="button"
                        onClick={() => handleSelectDetailColor(sw.hex)}
                        title={swLabel}
                        aria-label={`${t('create_detail_color')}: ${swLabel}`}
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
                    title={t('create_detail_custom')}
                  >
                    <span>🎨 {t('create_detail_custom')}</span>
                    <input
                      type="color"
                      aria-label={t('create_detail_custom')}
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
                    const shortLabel = getDetailShortLabel(item.kind, lang);
                    return (
                      <button
                        key={item.kind}
                        type="button"
                        onClick={() => handleStartDragDetail(item.kind)}
                        title={shortLabel}
                        className={`flex flex-col items-center justify-center gap-1.5 border p-2 text-center transition-colors ${
                          isSelected
                            ? 'border-brand-500 bg-brand-50 ring-1 ring-brand-500'
                            : 'border-gray-200 bg-paper hover:border-ink'
                        }`}
                      >
                        <DetailStudioThumbnail kind={item.kind} colorHex={dotColor} />
                        <span className="text-[11px] font-semibold leading-tight text-ink">{shortLabel}</span>
                      </button>
                    );
                  })}
                </div>

                {placedDetails.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-1.5 border-t border-gray-100 pt-2">
                    <span className="text-[11px] font-medium text-gray-600">{t('create_detail_placed')}:</span>
                    {placedDetails.map((pd, idx) => {
                      const pdLabel = getDetailShortLabel(pd.kind, lang);
                      return (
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
                          {pdLabel} #{idx + 1}
                          <button
                            type="button"
                            onClick={() => handleRemovePlacedDetail(pd.id)}
                            aria-label={`${t('delete')} ${pdLabel}`}
                            className="ml-0.5 text-gray-500 hover:text-danger"
                          >
                            ✕
                          </button>
                        </span>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-[11px] text-gray-600">
                    {t('create_detail_hint')}
                  </p>
                )}

                <div className="flex flex-wrap gap-1.5 border-t border-gray-100 pt-2">
                  {LOCKED_PREMIUM_KEYS.map((key) => (
                    <span
                      key={key}
                      className="inline-flex items-center gap-1 border border-dashed border-gray-200 bg-gray-50 px-2.5 py-1 text-[10px] text-gray-400"
                    >
                      🔒 {t(key)}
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
                      {t(`g_${g.id}`)}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                  <label className="space-y-0.5">
                    <span className="font-semibold">{t('create_collar')}</span>
                    <select value={details.collar} onChange={(e) => handleUpdateDetails({ collar: e.target.value as CreateGarmentDetails['collar'] })} className="w-full border border-gray-200 bg-milk px-2 py-1.5">
                      <option value="crew">{t('col_crew')}</option>
                      <option value="classic">{t('col_classic')}</option>
                      <option value="stand">{t('col_stand')}</option>
                      <option value="lapel">{t('col_lapel')}</option>
                      <option value="v_neck">{t('col_v_neck')}</option>
                      <option value="hood">{t('col_hood')}</option>
                    </select>
                  </label>
                  <label className="space-y-0.5">
                    <span className="font-semibold">{t('create_sleeves')}</span>
                    <select value={details.sleeves} onChange={(e) => handleUpdateDetails({ sleeves: e.target.value as CreateGarmentDetails['sleeves'] })} className="w-full border border-gray-200 bg-milk px-2 py-1.5">
                      <option value="short">{t('slv_short')}</option>
                      <option value="long">{t('slv_long')}</option>
                      <option value="dropped">{t('slv_dropped')}</option>
                      <option value="raglan">{t('slv_raglan')}</option>
                      <option value="sleeveless">{t('slv_sleeveless')}</option>
                    </select>
                  </label>
                  <label className="space-y-0.5">
                    <span className="font-semibold">{t('create_length')}</span>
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
                      <option value="cropped">{t('len_cropped')}</option>
                      <option value="regular">{t('len_regular')}</option>
                      <option value="elongated">{t('len_elongated')}</option>
                      <option value="midi">{t('len_midi')}</option>
                      <option value="maxi">{t('len_maxi')}</option>
                    </select>
                  </label>
                  <label className="space-y-0.5">
                    <span className="font-semibold">{t('create_fit')}</span>
                    <select value={details.fit} onChange={(e) => handleUpdateDetails({ fit: e.target.value as CreateGarmentDetails['fit'] })} className="w-full border border-gray-200 bg-milk px-2 py-1.5">
                      <option value="slim">{t('fit_slim')}</option>
                      <option value="regular">{t('fit_regular')}</option>
                      <option value="relaxed">{t('fit_relaxed')}</option>
                      <option value="oversized">{t('fit_oversized')}</option>
                    </select>
                  </label>
                  {garmentType === 'jeans' || garmentType === 'trousers' || garmentType === 'skirt' ? (
                    <label className="space-y-0.5">
                      <span className="font-semibold">{t('create_waist_rise')}</span>
                      <select
                        value={details.waistRise ?? 'mid'}
                        onChange={(e) =>
                          handleUpdateDetails({
                            waistRise: e.target.value as NonNullable<CreateGarmentDetails['waistRise']>,
                          })
                        }
                        className="w-full border border-gray-200 bg-milk px-2 py-1.5"
                      >
                        <option value="ultra_low">{lang === 'en' ? 'Ultra low-rise' : 'Ультранизкая'}</option>
                        <option value="low">{t('rise_low')}</option>
                        <option value="mid">{t('rise_mid')}</option>
                        <option value="high">{t('rise_high')}</option>
                        <option value="ultra_high">{lang === 'en' ? 'Ultra high-rise' : 'Ультравысокая'}</option>
                      </select>
                    </label>
                  ) : null}
                  {garmentType === 'jeans' || garmentType === 'trousers' ? (
                    <label className="space-y-0.5">
                      <span className="font-semibold">{t('create_leg_style')}</span>
                      <select
                        value={details.legStyle ?? 'straight'}
                        onChange={(e) =>
                          handleUpdateDetails({
                            legStyle: e.target.value as NonNullable<CreateGarmentDetails['legStyle']>,
                          })
                        }
                        className="w-full border border-gray-200 bg-milk px-2 py-1.5"
                      >
                        <option value="straight">{t('create_leg_straight')}</option>
                        <option value="skinny">{t('create_leg_skinny')}</option>
                        <option value="super_skinny">Super skinny</option>
                        <option value="slim">Slim fit</option>
                        <option value="relaxed">Relaxed</option>
                        <option value="baggy">Baggy</option>
                        <option value="wide">{t('create_leg_wide')}</option>
                        <option value="extra_wide">Extra wide / Palazzo</option>
                        <option value="flare">{t('create_leg_flare')}</option>
                        <option value="bell_bottom">Bell-bottom</option>
                        <option value="bootcut">Bootcut</option>
                        <option value="kick_flare">Kick-flare</option>
                        <option value="tapered">Tapered</option>
                        <option value="barrel">Barrel / Horseshoe</option>
                        <option value="balloon">Balloon</option>
                        <option value="parachute">Parachute</option>
                        <option value="jogger">Jogger</option>
                        <option value="culotte">Culotte</option>
                        <option value="capri">Capri</option>
                        <option value="cropped_leg">Cropped / Ankle</option>
                      </select>
                    </label>
                  ) : null}
                  {garmentType === 'skirt' || garmentType === 'dress' ? (
                    <label className="space-y-0.5">
                      <span className="font-semibold">{lang === 'en' ? 'Silhouette' : lang === 'kz' ? 'Силуэт' : 'Силуэт'}</span>
                      <select
                        value={details.skirtSilhouette ?? ''}
                        onChange={(e) =>
                          handleUpdateDetails({
                            skirtSilhouette: (e.target.value || undefined) as CreateGarmentDetails['skirtSilhouette'],
                          })
                        }
                        className="w-full border border-gray-200 bg-milk px-2 py-1.5"
                      >
                        <option value="">{lang === 'en' ? 'Classic' : 'Классический'}</option>
                        <option value="pencil">{lang === 'en' ? 'Pencil' : 'Карандаш'}</option>
                        <option value="a_line">{lang === 'en' ? 'A-line' : 'А-силуэт'}</option>
                        <option value="circle">{lang === 'en' ? 'Circle' : 'Солнце'}</option>
                        <option value="pleated">{lang === 'en' ? 'Pleated' : 'Плиссе / складки'}</option>
                        <option value="mermaid">{lang === 'en' ? 'Mermaid' : 'Русалка'}</option>
                        <option value="bubble">{lang === 'en' ? 'Bubble' : 'Баллон'}</option>
                        <option value="tulip">{lang === 'en' ? 'Tulip' : 'Тюльпан'}</option>
                        <option value="tiered">{lang === 'en' ? 'Tiered' : 'Ярусный'}</option>
                        <option value="wrap">{lang === 'en' ? 'Wrap' : 'На запах'}</option>
                        <option value="slit">{lang === 'en' ? 'With slit' : 'С разрезом'}</option>
                        <option value="asymmetric">{lang === 'en' ? 'Asymmetric' : 'Асимметричный'}</option>
                        <option value="high_low">High-low</option>
                        <option value="skort">Skort</option>
                      </select>
                    </label>
                  ) : null}
                  <label className="space-y-0.5">
                    <span className="font-semibold">{t('create_pockets')}</span>
                    <select value={details.pockets} onChange={(e) => handleUpdateDetails({ pockets: e.target.value as CreateGarmentDetails['pockets'] })} className="w-full border border-gray-200 bg-milk px-2 py-1.5">
                      <option value="none">{t('pkt_none')}</option>
                      <option value="patch">{t('pkt_patch')}</option>
                      <option value="welt">{t('pkt_welt')}</option>
                      <option value="kangaroo">{t('pkt_kangaroo')}</option>
                      <option value="cargo">{t('pkt_cargo')}</option>
                    </select>
                  </label>
                  <label className="space-y-0.5">
                    <span className="font-semibold">{t('create_buttons')}</span>
                    <select value={details.buttons} onChange={(e) => handleUpdateDetails({ buttons: e.target.value as CreateGarmentDetails['buttons'] })} className="w-full border border-gray-200 bg-milk px-2 py-1.5">
                      <option value="none">{t('btn_none')}</option>
                      <option value="minimal">{t('btn_minimal')}</option>
                      <option value="horn">{t('btn_horn')}</option>
                      <option value="metal">{t('btn_metal')}</option>
                      <option value="concealed">{t('btn_concealed')}</option>
                    </select>
                  </label>
                  <label className="space-y-0.5">
                    <span className="font-semibold">{t('create_zipper')}</span>
                    <select value={details.zipper} onChange={(e) => handleUpdateDetails({ zipper: e.target.value as CreateGarmentDetails['zipper'] })} className="w-full border border-gray-200 bg-milk px-2 py-1.5">
                      <option value="none">{t('zip_none')}</option>
                      <option value="front_full">{t('zip_front_full')}</option>
                      <option value="half_zip">{t('zip_half_zip')}</option>
                      <option value="hidden_side">{t('zip_hidden_side')}</option>
                    </select>
                  </label>
                  <label className="space-y-0.5">
                    <span className="font-semibold">{t('create_pattern')}</span>
                    <select
                      value={details.pattern}
                      onChange={(e) => handleUpdateDetails({ pattern: e.target.value as CreateGarmentDetails['pattern'] })}
                      className="w-full border border-gray-200 bg-milk px-2 py-1.5"
                    >
                      <option value="solid">{t('pat_solid')}</option>
                      <option value="rhinestones">{t('pat_rhinestones')}</option>
                      <option value="floral">{t('pat_floral')}</option>
                      <option value="plaid">{t('pat_plaid')}</option>
                      <option value="polka_dot">{t('pat_polka_dot')}</option>
                      <option value="leopard">{t('pat_leopard')}</option>
                      <option value="minimal_stripe">{t('pat_minimal_stripe')}</option>
                      <option value="geometric">{t('pat_geometric')}</option>
                      <option value="monogram">{t('pat_monogram')}</option>
                    </select>
                  </label>
                  <label className="space-y-0.5">
                    <span className="font-semibold">{t('create_print_text')}</span>
                    <input value={details.printText} maxLength={22} placeholder={t('create_print_text_ph')} onChange={(e) => handleUpdateDetails({ printText: e.target.value })} className="w-full border border-gray-200 bg-milk px-2 py-1.5" />
                  </label>
                  <div className="col-span-2 flex flex-wrap items-center gap-2 border border-gray-200 bg-milk px-3 py-2 sm:col-span-4">
                    <span className="text-xs font-semibold text-ink">{t('create_lace_label')}:</span>
                    {(['neckline', 'sleeves', 'hem'] as const).map((lzId) => {
                      const active = (details.laceZones ?? []).includes(lzId);
                      return (
                        <button
                          key={lzId}
                          type="button"
                          onClick={() => {
                            const cur = details.laceZones ?? [];
                            const next = active ? cur.filter((x) => x !== lzId) : [...cur, lzId];
                            handleUpdateDetails({ laceZones: next });
                          }}
                          className={`border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                            active
                              ? 'border-pink-600 bg-pink-600 text-white'
                              : 'border-gray-300 bg-paper text-ink hover:border-ink'
                          }`}
                        >
                          {active ? '✓ ' : '+ '}
                          {t(`lace_${lzId}`)}
                        </button>
                      );
                    })}
                  </div>
                  <div className="col-span-2 space-y-1.5 border border-gray-200 bg-milk px-3 py-2 sm:col-span-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-ink">
                        {t('create_exact_len')}:{' '}
                        <span className="text-brand-600">
                          {(details.lengthAdjustCm ?? 0) === 0
                            ? t('create_len_base')
                            : `${(details.lengthAdjustCm ?? 0) > 0 ? '+' : ''}${details.lengthAdjustCm} ${t('cm')}`}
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
                          {t('create_shorter_5')}
                        </button>
                        {(details.lengthAdjustCm ?? 0) !== 0 ? (
                          <button
                            type="button"
                            onClick={() => handleUpdateDetails({ lengthAdjustCm: 0 })}
                            className="border border-gray-300 bg-paper px-2 py-0.5 text-[11px] text-gray-600 hover:border-ink"
                          >
                            {t('create_reset')}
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
                          {t('create_longer_5')}
                        </button>
                      </div>
                    </div>
                    <input
                      type="range"
                      aria-label={t('create_exact_len')}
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

      {/* TOP STUDIO MODE SWITCHER (Графика 2D | 3D Физика | Эскиз) + Quick Tools */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#E5DDD5] bg-[#FCFBF9] px-3.5 py-2.5 shadow-xs sm:px-4">
        <div className="flex items-center gap-1 rounded-full border border-[#DFD6CC] bg-[#F4F0EA] p-1">
          <button
            type="button"
            onClick={() => {
              setWorkspaceMode('graphic');
              if (activePanel === 'sketch') setActivePanel('none');
            }}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              workspaceMode === 'graphic'
                ? 'bg-[#2B1419] text-white shadow-xs'
                : 'text-[#4C3B3F] hover:text-[#2B1419]'
            }`}
          >
            ✦ Графика (2D)
          </button>
          <button
            type="button"
            onClick={() => {
              setWorkspaceMode('3d');
              if (activePanel === 'sketch') setActivePanel('none');
            }}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              workspaceMode === '3d'
                ? 'bg-[#2B1419] text-white shadow-xs'
                : 'text-[#4C3B3F] hover:text-[#2B1419]'
            }`}
          >
            3D Физика
          </button>
          <button
            type="button"
            onClick={() => {
              setWorkspaceMode('sketch');
              setActivePanel('sketch');
            }}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              workspaceMode === 'sketch'
                ? 'bg-[#2B1419] text-white shadow-xs'
                : 'text-[#4C3B3F] hover:text-[#2B1419]'
            }`}
          >
            📐 Эскиз / Изнанка
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {workspaceMode !== 'graphic' ? (
            <>
              <button
                type="button"
                onClick={() => setActivePanel((p) => (p === 'styles' ? 'none' : 'styles'))}
                aria-expanded={activePanel === 'styles'}
                className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  activePanel === 'styles'
                    ? 'border-ink bg-ink text-paper'
                    : 'border-gray-300 bg-paper text-ink hover:border-ink'
                }`}
              >
                {lang === 'en' ? 'Styles' : lang === 'kz' ? 'Үлгілер' : 'Фасоны'} ({GARMENT_STYLE_CATALOG.length})
              </button>
              <button
                type="button"
                onClick={() => setActivePanel((p) => (p === 'elements' ? 'none' : 'elements'))}
                aria-expanded={activePanel === 'elements'}
                className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  activePanel === 'elements'
                    ? 'border-emerald-700 bg-emerald-700 text-paper'
                    : 'border-emerald-700/60 bg-emerald-50 text-emerald-800 hover:bg-emerald-700 hover:text-paper'
                }`}
              >
                {lang === 'en' ? 'Elements' : lang === 'kz' ? 'Элементтер' : 'Элементы'} ({CONSTRUCTIVE_ELEMENT_CATALOG.length})
                {activeConstructionIds.length > 0 ? ` · ${activeConstructionIds.length}` : ''}
              </button>
              <button
                type="button"
                onClick={() => setActivePanel((p) => (p === 'fabrics' ? 'none' : 'fabrics'))}
                aria-expanded={activePanel === 'fabrics'}
                className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  activePanel === 'fabrics'
                    ? 'border-brand-600 bg-brand-500 text-paper'
                    : 'border-brand-500 bg-brand-50 text-brand-600 hover:bg-brand-100'
                }`}
              >
                {t('create_fabrics')} ({fabrics.length})
              </button>
            </>
          ) : null}

          <button
            type="button"
            onClick={() => setShowSizeModal(true)}
            className="rounded-full border border-[#DFD6CC] bg-[#F4F0EA] px-3 py-1.5 text-xs font-medium text-[#2B1D20] hover:border-[#2B1419]"
          >
            {filledMeasurementsCount > 0
              ? `${t('create_measurements')} (${filledMeasurementsCount}/8)`
              : t('create_measurements')}
          </button>

          <button
            type="button"
            onClick={handleOpenDonePanel}
            className="rounded-full bg-[#2B1419] px-5 py-1.5 text-xs font-semibold tracking-wider text-white transition-colors hover:bg-[#5A1A26]"
          >
            Далее →
          </button>
        </div>
      </div>

      {savedNotice && activePanel !== 'done' ? (
        <div className="mt-3"><Notice kind="success">{savedNotice}</Notice></div>
      ) : null}

      {/* ====================================================================
          NEW PRIMARY MODE: INTERACTIVE GRAPHIC STUDIO (3-Column Desktop + Mobile Adaptive)
          ==================================================================== */}
      {workspaceMode === 'graphic' && activePanel !== 'done' ? (
        <div className="mt-4 space-y-3 pb-16 lg:pb-0">
          <div className="grid gap-4 lg:grid-cols-12">
            {/* LEFT PANEL (Desktop): AI Chat & Reference + Inline Generated Thumbnails */}
            <aside className="hidden h-[560px] flex-col rounded-2xl border border-[#E5DDD5] bg-[#FCFBF9] shadow-xs lg:col-span-3 lg:flex">
              <div className="flex items-center justify-between gap-2 border-b border-[#ECE5DD] px-3.5 py-2.5 text-xs">
                <span className="font-semibold text-[#2B1419]">AI-ассистент</span>
                <button
                  type="button"
                  onClick={() => setInterviewOpen((v) => !v)}
                  className="rounded-full border border-[#DFD6CC] bg-[#F4F0EA] px-2.5 py-0.5 text-[10px] font-semibold text-[#5A1A26] hover:border-[#5A1A26]"
                >
                  🎯 {interviewOpen ? 'Скрыть' : 'Интервью'}
                </button>
              </div>
              <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto px-3 py-3 text-xs">
                {messages.map((m) => (
                  <div key={m.id} className={`flex ${m.sender === 'user' ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={`max-w-[92%] space-y-2 rounded-2xl px-3 py-2 text-[11px] leading-relaxed whitespace-pre-line ${
                        m.sender === 'user'
                          ? 'bg-[#2B1419] text-white'
                          : 'border border-[#EAE3DB] bg-[#F6F2EC] text-[#2B1D20]'
                      }`}
                    >
                      <p>{m.id === 'welcome' ? 'Опишите идею текстом или загрузите референс — я создам графику изделия, а затем вы сможете редактировать каждую деталь.' : m.text}</p>
                      {m.imageUrl ? (
                        <img
                          src={m.imageUrl}
                          alt="Превью дизайна"
                          className="max-h-36 w-full rounded-xl border border-black/10 bg-white object-contain"
                        />
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
              {pendingPhotoUrl ? (
                <div className="flex items-center gap-2 border-t border-[#ECE5DD] bg-[#F6F2EC] px-3 py-1.5 text-[11px]">
                  <img src={pendingPhotoUrl} alt="Референс" className="h-9 w-8 rounded object-cover" />
                  <span className="truncate text-[#4C3B3F]">Фото прикреплено</span>
                  <button type="button" onClick={() => setPendingPhotoUrl(null)} className="ml-auto text-red-600">✕</button>
                </div>
              ) : null}
              <form
                onSubmit={(e) => void handleSendChat(e)}
                className="flex items-center gap-1.5 border-t border-[#ECE5DD] p-2.5"
              >
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  title="Загрузить фото / референс"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#DFD6CC] bg-[#F4F0EA] text-sm hover:border-[#2B1419]"
                >
                  📎
                </button>
                <input
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Написать запрос…"
                  className="min-w-0 flex-1 rounded-xl border border-[#DFD6CC] bg-white px-3 py-2 text-xs text-[#2B1D20] outline-none focus:border-[#5A1A26]"
                />
                <button
                  type="submit"
                  disabled={aiBusy || studioGenerating || (!chatInput.trim() && !pendingPhotoUrl)}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#2B1419] text-xs font-bold text-white hover:bg-[#5A1A26] disabled:opacity-40"
                >
                  →
                </button>
              </form>
            </aside>

            {/* CENTER PANEL: INTERACTIVE GRAPHIC CANVAS */}
            <div className="lg:col-span-5">
              <InteractiveGraphicCanvas
                garmentType={garmentType}
                fabric={selectedFabric}
                details={details}
                currentImageUrl={studioImageUrl}
                originalImageUrl={originalStudioImageUrl}
                generating={studioGenerating}
                generationNote={studioGenNote}
                selectedZoneId={selectedZoneId}
                onSelectZone={setSelectedZoneId}
                onZoneAdd={handleZoneAdd}
                onZoneRemove={handleZoneRemove}
                onZoneReplace={handleZoneReplace}
                onZoneCustomPrompt={handleZoneCustomPrompt}
                onGenerateStudioImage={() => {
                  void triggerStudioRender({
                    nextGarment: garmentType,
                    nextFabric: selectedFabric,
                    nextDetails: details,
                    stepLabel: projectTitle,
                  });
                }}
                onQuickStarterPrompt={(prompt) => {
                  setChatInput(prompt);
                  const parsed = interpretDesignPrompt(prompt, garmentType, details);
                  const nextG = parsed.garmentType ?? garmentType;
                  const nextD: CreateGarmentDetails = {
                    ...DEFAULT_GARMENT_DETAILS[nextG],
                    ...parsed.detailsPatch,
                  };
                  const nextF = pickMatchingFabric(fabrics, parsed.colorFamily, parsed.materialType) ?? selectedFabric;
                  setHasCreatedGarment(true);
                  setGarmentType(nextG);
                  setDetails(nextD);
                  setFabricId(nextF.id);
                  setActiveDesignPrompt(prompt);
                  setProjectTitle(parsed.detailsPatch.styleName || prompt.slice(0, 32));
                  pushHistory(nextG, nextD, placedDetails, { fabricId: nextF.id, label: 'v1: Исходный дизайн' });
                  setMessages((prev) => [...prev, { id: `u-${Date.now()}`, sender: 'user', text: prompt }]);
                  setChatInput('');
                  void triggerStudioRender({
                    nextGarment: nextG,
                    nextFabric: nextF,
                    nextDetails: nextD,
                    promptText: prompt,
                    stepLabel: 'v1: Исходный дизайн',
                  });
                }}
              />
            </div>

            {/* RIGHT PANEL (Desktop): 6-Category Visual Element Library */}
            <aside className="hidden h-[560px] lg:col-span-4 lg:block">
              <StudioElementLibrary
                activeTab={libraryTab}
                onChangeTab={setLibraryTab}
                selectedZoneId={selectedZoneId}
                selectedFabric={selectedFabric}
                ateliers={allAteliers}
                materialCatalogRequestsCount={materialCatalogRequests.length}
                onApplyElement={handleApplyStudioElement}
                onSelectFabricType={handleSelectStudioFabricType}
                onSelectTexture={handleSelectStudioTexture}
                onSelectColorOrPrint={handleSelectStudioColorOrPrint}
                onRequestAtelierCatalog={handleRequestAtelierCatalogQuick}
                catalogNotice={catalogReqNotice}
              />
            </aside>
          </div>

          {/* EXPANDABLE VISUAL VERSION HISTORY STRIP (Restore any previous version in 1 click) */}
          {historyDrawerOpen ? (
            <div className="rounded-2xl border border-[#E5DDD5] bg-[#FCFBF9] p-3.5 shadow-xs">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-semibold text-[#2B1419]">
                  🕒 История изменений ({history.length}) — нажмите на версию для восстановления
                </span>
                <button
                  type="button"
                  onClick={() => setHistoryDrawerOpen(false)}
                  className="text-[#6E5C60] hover:text-[#2B1419]"
                >
                  Свернуть ✕
                </button>
              </div>
              <div className="flex gap-2 overflow-x-auto pb-1">
                {history.map((h, idx) => {
                  const isCurrent = idx === historyIdx;
                  return (
                    <button
                      key={`${idx}-${h.timestamp ?? idx}`}
                      type="button"
                      onClick={() => handleRestoreHistory(idx)}
                      className={`flex w-28 shrink-0 flex-col rounded-xl border p-2 text-left transition-colors ${
                        isCurrent
                          ? 'border-[#5A1A26] bg-[#5A1A26]/8 ring-1 ring-[#5A1A26]'
                          : 'border-[#E5DDD5] bg-white hover:border-[#2B1419]'
                      }`}
                    >
                      <div className="flex h-16 w-full items-center justify-center overflow-hidden rounded-lg bg-[#F4F0EA]">
                        {h.studioImageUrl ? (
                          <img src={h.studioImageUrl} alt={h.label ?? `v${idx + 1}`} className="h-full w-full object-contain" />
                        ) : (
                          <span className="text-[11px] font-bold text-[#6E5C60]">v{idx + 1}</span>
                        )}
                      </div>
                      <p className="mt-1 truncate text-[10px] font-semibold text-[#2B1419]">
                        {h.label || `Версия ${idx + 1}`}
                      </p>
                      <p className="text-[9px] text-[#7A686C]">{h.timestamp || 'шаг'}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          {/* BOTTOM STUDIO ACTION BAR (Desktop — matching mockup!) */}
          <div className="hidden flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E5DDD5] bg-[#FCFBF9] px-4 py-2.5 text-xs shadow-xs lg:flex">
            <div className="flex items-center gap-3">
              <span className="text-[11px] text-emerald-700">
                ✓ {autoSavedAt ? `Автосохранено (${autoSavedAt})` : 'Автосохранение активно'}
              </span>
              <button
                type="button"
                onClick={() => setHistoryDrawerOpen((v) => !v)}
                className={`rounded-full border px-3 py-1 text-[11px] font-semibold transition-colors ${
                  historyDrawerOpen
                    ? 'border-[#2B1419] bg-[#2B1419] text-white'
                    : 'border-[#DFD6CC] bg-[#F4F0EA] text-[#2B1D20] hover:border-[#2B1419]'
                }`}
              >
                🕒 История ({history.length})
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleUndo}
                disabled={historyIdx <= 0}
                className="rounded-full border border-[#DFD6CC] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#2B1419] hover:border-[#2B1419] disabled:opacity-35"
              >
                ↶ Отменить
              </button>
              <button
                type="button"
                onClick={handleRedo}
                disabled={historyIdx >= history.length - 1}
                className="rounded-full border border-[#DFD6CC] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#2B1419] hover:border-[#2B1419] disabled:opacity-35"
              >
                ↷ Повторить
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSaveOnlyDesign}
                className="rounded-full border border-[#DFD6CC] bg-white px-4 py-1.5 text-xs font-semibold text-[#2B1419] hover:border-[#2B1419]"
              >
                🔖 Сохранить проект
              </button>
              <button
                type="button"
                onClick={handleOpenDonePanel}
                className="rounded-full bg-[#2B1419] px-5 py-1.5 text-xs font-semibold text-white hover:bg-[#5A1A26]"
              >
                Далее →
              </button>
            </div>
          </div>

          {/* MOBILE TOUCH-FIRST SLIDE-UP SHEET (Library or Chat) */}
          {mobileSheet !== 'none' ? (
            <div className="fixed inset-0 z-50 flex flex-col justify-end bg-black/40 lg:hidden">
              <div className="max-h-[72dvh] overflow-y-auto rounded-t-3xl bg-[#FCFBF9] p-3 shadow-2xl">
                {mobileSheet === 'library' ? (
                  <StudioElementLibrary
                    activeTab={libraryTab}
                    onChangeTab={setLibraryTab}
                    selectedZoneId={selectedZoneId}
                    selectedFabric={selectedFabric}
                    ateliers={allAteliers}
                    materialCatalogRequestsCount={materialCatalogRequests.length}
                    onApplyElement={handleApplyStudioElement}
                    onSelectFabricType={handleSelectStudioFabricType}
                    onSelectTexture={handleSelectStudioTexture}
                    onSelectColorOrPrint={handleSelectStudioColorOrPrint}
                    onRequestAtelierCatalog={handleRequestAtelierCatalogQuick}
                    catalogNotice={catalogReqNotice}
                    onClose={() => setMobileSheet('none')}
                  />
                ) : (
                  <div className="space-y-2.5 p-1">
                    <div className="flex items-center justify-between border-b border-[#ECE5DD] pb-2">
                      <span className="font-display text-base font-bold text-[#2B1419]">AI-чат дизайна</span>
                      <button type="button" onClick={() => setMobileSheet('none')} className="text-sm text-[#6E5C60]">✕</button>
                    </div>
                    <div className="max-h-56 space-y-2 overflow-y-auto text-xs">
                      {messages.map((m) => (
                        <div key={m.id} className={`flex ${m.sender === 'user' ? 'justify-end' : 'justify-start'}`}>
                          <div className={`max-w-[90%] rounded-2xl px-3 py-2 text-xs ${m.sender === 'user' ? 'bg-[#2B1419] text-white' : 'bg-[#F4F0EA] text-[#2B1D20]'}`}>
                            {m.id === 'welcome'
                              ? 'Опишите идею текстом или загрузите референс — я создам графику изделия, а затем вы сможете точечно редактировать каждую деталь.'
                              : m.text}
                          </div>
                        </div>
                      ))}
                    </div>
                    <form
                      onSubmit={(e) => {
                        void handleSendChat(e);
                        setMobileSheet('none');
                      }}
                      className="flex gap-1.5"
                    >
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#DFD6CC] bg-[#F4F0EA]"
                      >
                        📎
                      </button>
                      <input
                        value={chatInput}
                        onChange={(e) => setChatInput(e.target.value)}
                        placeholder="Опишите идею или изменение…"
                        className="min-w-0 flex-1 rounded-xl border border-[#DFD6CC] bg-white px-3 py-2.5 text-sm"
                      />
                      <button type="submit" className="rounded-xl bg-[#2B1419] px-4 text-xs font-semibold text-white">
                        →
                      </button>
                    </form>
                  </div>
                )}
              </div>
            </div>
          ) : null}

          {/* MOBILE STICKY BOTTOM DOCK (< 1024px) */}
          <div className="fixed inset-x-0 bottom-0 z-40 flex items-center justify-around gap-1 border-t border-[#E5DDD5] bg-[#FCFBF9]/95 px-2 py-2 shadow-lg backdrop-blur-md lg:hidden">
            <button
              type="button"
              onClick={() => setMobileSheet('chat')}
              className="flex flex-1 flex-col items-center rounded-xl py-1.5 text-[11px] font-semibold text-[#2B1419] active:bg-[#F4F0EA]"
            >
              <span>💬</span>
              <span>AI Чат</span>
            </button>
            <button
              type="button"
              onClick={() => setMobileSheet('library')}
              className="flex flex-1 flex-col items-center rounded-xl py-1.5 text-[11px] font-semibold text-[#5A1A26] active:bg-[#F4F0EA]"
            >
              <span>＋</span>
              <span>Добавить</span>
            </button>
            <button
              type="button"
              onClick={handleUndo}
              disabled={historyIdx <= 0}
              className="flex flex-1 flex-col items-center rounded-xl py-1.5 text-[11px] font-semibold text-[#2B1419] disabled:opacity-35"
            >
              <span>↶</span>
              <span>Назад</span>
            </button>
            <button
              type="button"
              onClick={() => setHistoryDrawerOpen((v) => !v)}
              className="flex flex-1 flex-col items-center rounded-xl py-1.5 text-[11px] font-semibold text-[#2B1419]"
            >
              <span>🕒</span>
              <span>История</span>
            </button>
            <button
              type="button"
              onClick={handleOpenDonePanel}
              className="rounded-xl bg-[#2B1419] px-3.5 py-2 text-xs font-semibold text-white"
            >
              Далее →
            </button>
          </div>
        </div>
      ) : null}

      {/* UNIFIED 3D / SKETCH / DONE CANVAS (when user switches to 3D Физика, Эскиз, or clicks Далее →) */}
      <div className={workspaceMode === 'graphic' && activePanel !== 'done' ? 'hidden' : 'mt-4 grid gap-4 lg:grid-cols-12'}>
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
              userPrompt={activeDesignPrompt || messages.filter((m) => m.sender === 'user').slice(-1)[0]?.text}
              referenceImageUrl={referenceImageUrl}
              placedDetails={placedDetails}
              basewearOnly={!hasCreatedGarment}
              captureAngleSnapshotRef={captureAngleSnapshotRef}
              onOpenDetails={() => {
                setActivePanel('none');
                setDetailsFullScreen(true);
              }}
            />
          </div>

          {/* Incremental Edit Bar: Remove individual elements or Undo 1 step without regenerating from scratch */}
          {hasCreatedGarment ? (
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border border-gray-200 bg-paper px-3 py-2 text-[11px]">
              <button
                type="button"
                onClick={handleUndo}
                disabled={historyIdx <= 0}
                className="border border-gray-300 bg-milk px-2 py-1 font-semibold text-ink hover:border-ink disabled:opacity-35"
                title="Отменить последнее изменение без пересборки"
              >
                ↩ Шаг назад
              </button>
              <span className="text-gray-500">Состав:</span>
              {details.pattern !== 'solid' ? (
                <button
                  type="button"
                  onClick={() => handleUpdateDetails({ pattern: 'solid' })}
                  className="inline-flex items-center gap-1 border border-gray-300 bg-milk px-2 py-0.5 text-ink hover:border-danger hover:text-danger"
                  title="Убрать узор"
                >
                  Узор: {details.pattern} <span aria-hidden="true">✕</span>
                </button>
              ) : null}
              {(details.laceZones ?? []).map((lz) => (
                <button
                  key={lz}
                  type="button"
                  onClick={() =>
                    handleUpdateDetails({ laceZones: (details.laceZones ?? []).filter((x) => x !== lz) })
                  }
                  className="inline-flex items-center gap-1 border border-pink-300 bg-pink-50 px-2 py-0.5 text-pink-800 hover:border-danger hover:text-danger"
                  title="Убрать кружево с этой зоны"
                >
                  Кружево ({t(`lace_${lz}`)}) <span aria-hidden="true">✕</span>
                </button>
              ))}
              {details.belted ? (
                <button
                  type="button"
                  onClick={() => handleUpdateDetails({ belted: false })}
                  className="inline-flex items-center gap-1 border border-gray-300 bg-milk px-2 py-0.5 text-ink hover:border-danger hover:text-danger"
                >
                  Пояс <span aria-hidden="true">✕</span>
                </button>
              ) : null}
              {details.doubleBreasted ? (
                <button
                  type="button"
                  onClick={() => handleUpdateDetails({ doubleBreasted: false })}
                  className="inline-flex items-center gap-1 border border-gray-300 bg-milk px-2 py-0.5 text-ink hover:border-danger hover:text-danger"
                >
                  Двубортный <span aria-hidden="true">✕</span>
                </button>
              ) : null}
              {details.pockets !== 'none' ? (
                <button
                  type="button"
                  onClick={() => handleUpdateDetails({ pockets: 'none' })}
                  className="inline-flex items-center gap-1 border border-gray-300 bg-milk px-2 py-0.5 text-ink hover:border-danger hover:text-danger"
                >
                  Карманы ({details.pockets}) <span aria-hidden="true">✕</span>
                </button>
              ) : null}
              {details.buttons !== 'none' ? (
                <button
                  type="button"
                  onClick={() => handleUpdateDetails({ buttons: 'none' })}
                  className="inline-flex items-center gap-1 border border-gray-300 bg-milk px-2 py-0.5 text-ink hover:border-danger hover:text-danger"
                >
                  Пуговицы <span aria-hidden="true">✕</span>
                </button>
              ) : null}
              {details.insideSpecs?.liningFabric || (details.insideSpecs?.innerPocket && details.insideSpecs.innerPocket !== 'none') ? (
                <button
                  type="button"
                  onClick={() => setActivePanel('sketch')}
                  className="inline-flex items-center gap-1 border border-brand-500/40 bg-brand-50 px-2 py-0.5 font-medium text-brand-700 hover:border-brand-600"
                >
                  📐 Изнанка настроена
                </button>
              ) : null}
              {placedDetails.map((pd) => (
                <button
                  key={pd.id}
                  type="button"
                  onClick={() => handleRemovePlacedDetail(pd.id)}
                  className="inline-flex items-center gap-1 border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-emerald-800 hover:border-danger hover:text-danger"
                  title="Убрать эту 3D-деталь"
                >
                  {pd.label} <span aria-hidden="true">✕</span>
                </button>
              ))}
            </div>
          ) : null}
          {referenceImageUrl ? (
            <div className="mt-2.5 flex flex-wrap items-center gap-3 border border-gray-200 bg-paper px-3 py-2 shadow-xs">
              <img
                src={referenceImageUrl}
                alt={t('create_ref_label')}
                className="h-14 w-11 shrink-0 border border-gray-200 object-cover"
              />
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-ink">
                  <span>{t('create_ref_label')}</span>
                  {extractedHex ? (
                    <span
                      className="h-2.5 w-2.5 rounded-full border border-gray-300"
                      style={{ backgroundColor: extractedHex }}
                    />
                  ) : null}
                </div>
                <label className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-gray-600">{t('create_graphic_label')}:</span>
                  <select
                    aria-label={t('create_graphic_label')}
                    value={details.graphicPlacement ?? 'none'}
                    onChange={(e) => {
                      const val = e.target.value as GraphicPlacement;
                      handleUpdateDetails({ graphicPlacement: val });
                    }}
                    className="border border-gray-200 bg-milk px-2 py-1 text-xs font-medium text-ink"
                  >
                    {GRAPHIC_PLACEMENT_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {t(opt.key)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <button
                type="button"
                onClick={() => {
                  setReferenceImageUrl(null);
                  setExtractedHex(null);
                  if (details.graphicPlacement && details.graphicPlacement !== 'none') {
                    handleUpdateDetails({ graphicPlacement: 'none' });
                  }
                }}
                className="border border-gray-200 bg-milk px-2.5 py-1 text-xs text-gray-600 hover:border-ink hover:text-ink"
              >
                {t('create_ref_remove')}
              </button>
            </div>
          ) : null}
        </div>

        {/* Inline Right Panel inside the same canvas (Styles / Fabrics / Body / Done) */}
        {activePanel !== 'none' ? (
          <aside ref={drawerRef} className="max-h-[580px] overflow-y-auto border border-gray-200 bg-paper p-5 lg:col-span-5">
            {/* PANEL: 17-CATEGORY / 468-STYLE CATALOG */}
            {activePanel === 'styles' ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                  <div>
                    <h2 className="font-display text-2xl font-bold">
                      {lang === 'en' ? 'Garment Styles' : lang === 'kz' ? 'Киім үлгілері' : 'Каталог фасонов'}
                    </h2>
                    <p className="text-[11px] text-gray-500">
                      {GARMENT_CATEGORIES.length}{' '}
                      {lang === 'en' ? 'categories' : lang === 'kz' ? 'санат' : 'категорий'} ·{' '}
                      {GARMENT_STYLE_CATALOG.length}{' '}
                      {lang === 'en' ? 'styles' : lang === 'kz' ? 'үлгі' : 'фасонов'}
                    </p>
                  </div>
                  <button type="button" onClick={() => setActivePanel('none')} className="text-xs text-gray-600 hover:text-ink">
                    {t('hide')}
                  </button>
                </div>

                {details.styleName ? (
                  <div className="flex items-center justify-between border border-brand-500/30 bg-brand-50/70 px-3 py-2 text-xs">
                    <span className="font-semibold text-brand-700">
                      {lang === 'en' ? 'Selected:' : lang === 'kz' ? 'Таңдалған:' : 'Выбран:'} {details.styleName}
                    </span>
                    <span className="text-[10px] uppercase tracking-wider text-brand-600">3D + AI</span>
                  </div>
                ) : null}

                <input
                  type="search"
                  value={styleSearch}
                  onChange={(e) => setStyleSearch(e.target.value)}
                  placeholder={
                    lang === 'en'
                      ? 'Search 468 styles (barrel jeans, puffer, corset, kimono...)'
                      : lang === 'kz'
                        ? '468 үлгіден іздеу (barrel, пуховик, корсет, кимоно...)'
                        : 'Поиск по 468 фасонам (barrel, пуховик, корсет, кимоно...)'
                  }
                  className="w-full border border-gray-200 bg-milk px-3 py-2 text-xs text-ink outline-none focus:border-ink"
                />

                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedStyleCategory('all')}
                    className={`border px-2.5 py-1 text-[11px] font-medium ${
                      selectedStyleCategory === 'all'
                        ? 'border-ink bg-ink text-paper'
                        : 'border-gray-200 bg-milk text-gray-700 hover:border-ink'
                    }`}
                  >
                    {t('all')} ({GARMENT_STYLE_CATALOG.length})
                  </button>
                  {GARMENT_CATEGORIES.map((cat, idx) => {
                    const count = GARMENT_STYLE_CATALOG.filter((s) => s.categoryId === cat.id).length;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setSelectedStyleCategory(cat.id)}
                        className={`border px-2.5 py-1 text-[11px] ${
                          selectedStyleCategory === cat.id
                            ? 'border-brand-500 bg-brand-50 font-semibold text-brand-700'
                            : 'border-gray-200 bg-milk text-gray-700 hover:border-ink'
                        }`}
                      >
                        {idx + 1}. {lang === 'en' ? cat.en : lang === 'kz' ? cat.kz : cat.ru} ({count})
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {filteredStyles.map((item) => {
                    const active = details.styleId === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelectCatalogStyle(item)}
                        className={`border p-2.5 text-left transition-colors ${
                          active
                            ? 'border-brand-500 bg-brand-50/70'
                            : 'border-gray-200 bg-milk/60 hover:border-ink hover:bg-paper'
                        }`}
                      >
                        <div className="text-xs font-semibold text-ink">
                          {lang === 'en' ? item.en : item.ru}
                        </div>
                        <div className="mt-0.5 text-[10px] text-gray-500">
                          {lang === 'en' ? item.ru : item.en}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {filteredStyles.length === 0 ? (
                  <p className="py-4 text-center text-xs text-gray-500">
                    {lang === 'en'
                      ? 'No matching styles. Try another search or describe it in AI chat.'
                      : lang === 'kz'
                        ? 'Сұраныс бойынша үлгі табылмады. Басқа сөз енгізіңіз немесе AI-чатта сипаттаңыз.'
                        : 'По запросу фасоны не найдены. Попробуйте другое слово или опишите в AI-чате.'}
                  </p>
                ) : null}
              </div>
            ) : null}

            {/* PANEL: SECTION 18 — 10-GROUP / 223 CONSTRUCTIVE ELEMENTS DATABASE */}
            {activePanel === 'elements' ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                  <div>
                    <h2 className="font-display text-2xl font-bold">
                      {lang === 'en'
                        ? 'Constructive Elements'
                        : lang === 'kz'
                          ? 'Конструктивті элементтер'
                          : 'Конструктивные элементы'}
                    </h2>
                    <p className="text-[11px] text-gray-500">
                      {CONSTRUCTIVE_GROUPS.length}{' '}
                      {lang === 'en' ? 'groups' : lang === 'kz' ? 'топ' : 'групп'} ·{' '}
                      {CONSTRUCTIVE_ELEMENT_CATALOG.length}{' '}
                      {lang === 'en' ? 'variants' : lang === 'kz' ? 'нұсқа' : 'вариантов'}
                    </p>
                  </div>
                  <button type="button" onClick={() => setActivePanel('none')} className="text-xs text-gray-600 hover:text-ink">
                    {t('hide')}
                  </button>
                </div>

                {/* Quick Combinatorial Toggles (Rise/Cut/Breasted/Belted/Collarless) */}
                <div className="flex flex-wrap gap-1.5 border border-gray-200 bg-milk/70 p-2.5">
                  <button
                    type="button"
                    onClick={() => handleUpdateDetails({ doubleBreasted: !details.doubleBreasted, buttons: details.buttons === 'none' ? 'horn' : details.buttons })}
                    className={`border px-2 py-1 text-[11px] font-medium ${
                      details.doubleBreasted ? 'border-ink bg-ink text-paper' : 'border-gray-300 bg-paper text-ink'
                    }`}
                  >
                    {details.doubleBreasted ? '✓ ' : ''}
                    {lang === 'en' ? 'Double-breasted' : 'Двубортный'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleUpdateDetails({ belted: !details.belted })}
                    className={`border px-2 py-1 text-[11px] font-medium ${
                      details.belted ? 'border-ink bg-ink text-paper' : 'border-gray-300 bg-paper text-ink'
                    }`}
                  >
                    {details.belted ? '✓ ' : ''}
                    {lang === 'en' ? 'Belted' : 'С поясом'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleUpdateDetails(
                        details.neckline === 'collarless'
                          ? { neckline: 'crew', collar: garmentType === 'jacket' ? 'lapel' : 'crew' }
                          : { neckline: 'collarless', collar: 'crew' },
                      )
                    }
                    className={`border px-2 py-1 text-[11px] font-medium ${
                      details.neckline === 'collarless' ? 'border-ink bg-ink text-paper' : 'border-gray-300 bg-paper text-ink'
                    }`}
                  >
                    {details.neckline === 'collarless' ? '✓ ' : ''}
                    {lang === 'en' ? 'Collarless' : 'Без воротника'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleUpdateDetails({
                        length: details.length === 'cropped' ? 'regular' : 'cropped',
                        lengthAdjustCm: 0,
                      })
                    }
                    className={`border px-2 py-1 text-[11px] font-medium ${
                      details.length === 'cropped' ? 'border-ink bg-ink text-paper' : 'border-gray-300 bg-paper text-ink'
                    }`}
                  >
                    {details.length === 'cropped' ? '✓ ' : ''}
                    {lang === 'en' ? 'Cropped' : 'Укороченный'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleUpdateDetails({
                        length: details.length === 'elongated' ? 'regular' : 'elongated',
                        lengthAdjustCm: 0,
                      })
                    }
                    className={`border px-2 py-1 text-[11px] font-medium ${
                      details.length === 'elongated' ? 'border-ink bg-ink text-paper' : 'border-gray-300 bg-paper text-ink'
                    }`}
                  >
                    {details.length === 'elongated' ? '✓ ' : ''}
                    {lang === 'en' ? 'Longline' : 'Удлинённый'}
                  </button>
                </div>

                {/* Active Combined Elements Summary */}
                {activeConstructionIds.length > 0 ? (
                  <div className="space-y-1.5 border border-emerald-700/25 bg-emerald-50/60 p-2.5">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-emerald-900">
                      <span>
                        {lang === 'en' ? 'Active combination' : lang === 'kz' ? 'Белсенді комбинация' : 'Активная комбинация'} ({activeConstructionIds.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => handleUpdateDetails({ construction: {} })}
                        className="text-[10px] underline hover:text-ink"
                      >
                        {lang === 'en' ? 'Reset' : 'Сбросить'}
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {activeConstructionIds.map((elId) => {
                        const meta = getConstructiveElementById(elId);
                        if (!meta) return null;
                        return (
                          <button
                            key={elId}
                            type="button"
                            onClick={() => handleToggleConstructiveElement(meta)}
                            className="inline-flex items-center gap-1 border border-emerald-700/40 bg-paper px-2 py-0.5 text-[10px] font-medium text-emerald-900 hover:border-red-500 hover:text-red-700"
                          >
                            {lang === 'en' ? meta.en : meta.ru} ×
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : null}

                <input
                  type="search"
                  value={elementSearch}
                  onChange={(e) => setElementSearch(e.target.value)}
                  placeholder={
                    lang === 'en'
                      ? 'Search 223 elements (peak lapel, bishop sleeve, cargo, slit...)'
                      : lang === 'kz'
                        ? '223 элементтен іздеу (лацкан, фонарик, карго, разрез...)'
                        : 'Поиск по 223 элементам (лацкан, епископ, карго, шлица, бант...)'
                  }
                  className="w-full border border-gray-200 bg-milk px-3 py-2 text-xs text-ink outline-none focus:border-ink"
                />

                <div className="flex flex-wrap gap-1.5">
                  {CONSTRUCTIVE_GROUPS.map((grp) => {
                    const count = CONSTRUCTIVE_ELEMENT_CATALOG.filter((el) => el.groupId === grp.id).length;
                    const isActiveGroup = !elementSearch.trim() && selectedElementGroup === grp.id;
                    return (
                      <button
                        key={grp.id}
                        type="button"
                        onClick={() => {
                          setElementSearch('');
                          setSelectedElementGroup(grp.id);
                        }}
                        className={`border px-2.5 py-1 text-[11px] ${
                          isActiveGroup
                            ? 'border-emerald-700 bg-emerald-700 font-semibold text-paper'
                            : 'border-gray-200 bg-milk text-gray-700 hover:border-ink'
                        }`}
                      >
                        {grp.num}. {lang === 'en' ? grp.en : lang === 'kz' ? grp.kz : grp.ru} ({count})
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {filteredConstructiveElements.map((el) => {
                    const isSelected = activeConstructionIds.includes(el.id);
                    return (
                      <button
                        key={el.id}
                        type="button"
                        onClick={() => handleToggleConstructiveElement(el)}
                        className={`border p-2.5 text-left transition-colors ${
                          isSelected
                            ? 'border-emerald-700 bg-emerald-50/80'
                            : 'border-gray-200 bg-milk/60 hover:border-ink hover:bg-paper'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-1 text-xs font-semibold text-ink">
                          <span>{lang === 'en' ? el.en : el.ru}</span>
                          {isSelected ? <span className="text-emerald-700">✓</span> : null}
                        </div>
                        <div className="mt-0.5 text-[10px] text-gray-500">
                          {lang === 'en' ? el.ru : el.en}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}

            {/* PANEL: FABRICS (NO PRICES SHOWN DURING DESIGN!) */}
            {activePanel === 'fabrics' ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                  <h2 className="font-display text-2xl font-bold">{t('create_fabrics_title')}</h2>
                  <button type="button" onClick={() => setActivePanel('none')} className="text-xs text-gray-600 hover:text-ink">
                    {t('hide')}
                  </button>
                </div>

                <p className="text-xs text-gray-600">
                  {t('create_fabrics_rule')}
                </p>

                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedColorFamily('all')}
                    className={`border px-2.5 py-1 text-xs ${selectedColorFamily === 'all' ? 'border-ink bg-ink text-paper' : 'border-gray-200 bg-milk'}`}
                  >
                    {t('all')}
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
                      {localizeColorFamilyShort(cf.id, cf.label, lang)}
                    </button>
                  ))}
                </div>

                <div className="space-y-2">
                  <input
                    type="search"
                    value={fabricSearch}
                    onChange={(e) => setFabricSearch(e.target.value)}
                    placeholder={t('create_fabrics_search')}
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
                        {localizeMaterialType(m, lang)}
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
                        onClick={() => { setFabricId(fab.id); setHasCreatedGarment(true); }}
                        className={`flex items-stretch border text-left transition-colors ${
                          active ? 'border-brand-500 bg-brand-50/40 ring-1 ring-brand-500' : 'border-gray-200 bg-milk hover:border-ink'
                        }`}
                      >
                        <div className={`w-14 shrink-0 fabric-swatch-${fab.texturePattern}`} style={{ backgroundColor: fab.hex }} />
                        <div className="p-2.5 text-xs">
                          <p className="font-semibold text-ink">{localizeFabricName(fab.name, fab.materialType, lang)}</p>
                          <p className="text-gray-800">{localizeMaterialType(fab.materialType, lang)} · {fab.weightGsm} {lang === 'en' ? 'gsm' : 'г/м²'}</p>
                          {lang === 'ru' ? (
                            <p className="text-[11px] text-gray-600">{fab.composition}</p>
                          ) : null}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Real Partner Atelier Material Catalog & Request */}
                <div className="space-y-2.5 border-t border-gray-200 pt-4 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold text-ink">📦 Материалы в наличии у ателье</p>
                    <span className="text-[10px] text-gray-500">Реальный сток</span>
                  </div>
                  {catalogReqNotice ? <Notice kind="success">{catalogReqNotice}</Notice> : null}
                  {(() => {
                    const approved = allAteliers.filter((a) => a.verificationStatus === 'approved');
                    const realMaterials = approved.flatMap((at) =>
                      (at.materials ?? [])
                        .filter((m) => m.inStock)
                        .map((m) => ({ ...m, atelierName: at.name, atelierCity: at.city })),
                    );
                    return (
                      <div className="space-y-2">
                        {realMaterials.length > 0 ? (
                          <div className="grid grid-cols-2 gap-1.5">
                            {realMaterials.slice(0, 6).map((mat) => (
                              <div key={mat.id} className="border border-gray-200 bg-milk p-2">
                                {mat.photoUrl ? (
                                  <img src={mat.photoUrl} alt={mat.name} className="mb-1.5 h-12 w-full object-cover" />
                                ) : null}
                                <p className="truncate font-semibold text-ink">{mat.name}</p>
                                <p className="truncate text-[10px] text-gray-600">{mat.atelierName} · {mat.atelierCity}</p>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-[11px] text-gray-600">
                            Ателье загружают реальные образцы тканей в своём кабинете. Вы можете запросить актуальный каталог наличия прямо сейчас:
                          </p>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            const targetAtelier = approved[0];
                            if (targetAtelier) {
                              requestAtelierMaterialCatalog({
                                atelierId: targetAtelier.id,
                                atelierName: targetAtelier.name,
                                city: targetAtelier.city,
                                buyerContact: registeredUser?.contact || buyerProfile.phone || buyerProfile.email || 'Клиент SAMMI',
                                garmentTitle: projectTitle,
                                note: `Интересует ткань: ${selectedFabric.name} (${selectedFabric.shadeName})`,
                              });
                              setCatalogReqNotice(
                                `Запрос каталога материалов отправлен в ателье «${targetAtelier.name}» (${targetAtelier.city}).`,
                              );
                            } else {
                              setCatalogReqNotice(
                                'Заявка на каталог материалов зафиксирована — как только ателье-партнёр подключится в вашем городе, вы получите список доступных тканей.',
                              );
                            }
                          }}
                          className="w-full border border-ink bg-milk py-2 text-xs font-semibold text-ink hover:bg-ink hover:text-paper"
                        >
                          📦 Запросить каталог материалов у ателье ({materialCatalogRequests.length > 0 ? `отправлено: ${materialCatalogRequests.length}` : 'бесплатно'})
                        </button>
                      </div>
                    );
                  })()}
                </div>
              </div>
            ) : null}

            {/* PANEL: TECHNICAL ATELIER SKETCH (FRONT / BACK / INSIDE + LINING, INNER POCKET & LABEL) */}
            {activePanel === 'sketch' ? (
              <AtelierTechSketchPanel
                garmentType={garmentType}
                title={projectTitle}
                fabric={selectedFabric}
                details={details}
                placedDetails={placedDetails}
                measurements={customMeasurements}
                bodyType={bodyType}
                onUpdateInsideSpecs={(insideSpecs) => handleUpdateDetails({ insideSpecs })}
                onClose={() => setActivePanel('none')}
              />
            ) : null}

            {/* PANEL: BODY & MEASUREMENTS (howheight.com-inspired live 3D reshaping) */}
            {activePanel === 'body' ? (
              <div className="space-y-5">
                <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                  <h2 className="font-display text-2xl font-bold">{t('create_body_title')}</h2>
                  <button type="button" onClick={() => setActivePanel('none')} className="text-xs text-gray-600 hover:text-ink">
                    {t('hide')}
                  </button>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-gray-600">{t('create_body_type_label')}</p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'female', label: `♀ ${t('female')}` },
                        { id: 'male', label: `♂ ${t('male')}` },
                        { id: 'neutral', label: `○ ${t('neutral')}` },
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
                    <span className="text-xs font-semibold uppercase tracking-wider text-gray-600">{t('create_basic_sizes')}</span>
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
                      {t('create_reset')}
                    </button>
                  </div>

                  <label className="block space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-ink">{t('height')}</span>
                      <span className="font-mono text-sm font-bold text-ink">{heightCm.toFixed(1)} {t('cm')}</span>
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
                      <span>145 {t('cm')}</span>
                      <span>175 {t('cm')}</span>
                      <span>205 {t('cm')}</span>
                    </div>
                  </label>

                  <label className="block space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-ink">{t('weight')}</span>
                      <span className="font-mono text-sm font-bold text-ink">{weightKg.toFixed(1)} {t('kg')}</span>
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
                      <span>40 {t('kg')}</span>
                      <span>85 {t('kg')}</span>
                      <span>130 {t('kg')}</span>
                    </div>
                  </label>
                </div>

                <div className="space-y-3 border-t border-gray-100 pt-4">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold uppercase tracking-wider text-gray-600">
                      {t('create_tailor_measures_title')}
                    </p>
                    <span className="text-[11px] font-semibold text-brand-600">
                      {filledMeasurementsCount}/8 {t('create_filled')}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {TAILORING_MEASUREMENT_FIELDS.map((f) => (
                      <label key={f.key} className="space-y-0.5 text-[11px]">
                        <span className="font-medium text-ink">
                          {localizeMeasurementShort(f.key, f.shortLabel, lang)} ({t('cm')}){f.requiredForTailoring ? ' *' : ''}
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
                      setSavedNotice(t('create_measures_saved_notice'));
                    }}
                    className="w-full border border-ink bg-milk py-2 text-xs font-semibold text-ink hover:bg-ink hover:text-paper"
                  >
                    {t('create_save_measures_btn')}
                  </button>
                  <p className="text-[11px] text-gray-600">
                    {t('create_tailor_measures_rule')}
                  </p>
                </div>
              </div>
            ) : null}

            {/* PANEL: DONE -> 3 ACTIONS: 1. СОХРАНИТЬ, 2. ПРИОБРЕСТИ (MULTI-ATELIER BIDDING), 3. ПОСМОТРЕТЬ ЧЕРЕЗ ГЕНЕРАЦИЮ */}
            {activePanel === 'done' ? (
              <div className="space-y-5">
                {doneStep === 'choice' ? (
                  <>
                    <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                      <h2 className="font-display text-2xl font-bold">{t('create_done_title')}</h2>
                      <button type="button" onClick={() => setActivePanel('none')} className="text-xs text-gray-600 hover:text-ink">
                        {t('hide')}
                      </button>
                    </div>
                    <p className="text-xs leading-relaxed text-gray-600">
                      <strong>«{projectTitle}»</strong> ({localizeFabricName(selectedFabric.name, selectedFabric.materialType, lang)}
                      {placedDetails.length > 0 ? ` · ${placedDetails.length}` : ''})
                    </p>

                    <div className="space-y-2.5">
                      <button
                        type="button"
                        onClick={handleSaveOnlyDesign}
                        className="flex w-full items-center justify-between border border-gray-300 bg-milk p-4 text-left transition-colors hover:border-ink"
                      >
                        <div>
                          <p className="text-sm font-bold text-ink">{t('create_done_save')}</p>
                          <p className="mt-0.5 text-xs text-gray-600">{t('create_done_save_desc')}</p>
                        </div>
                        <span className="text-sm font-semibold text-gray-500">→</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setDoneStep('buy')}
                        className="flex w-full items-center justify-between bg-brand-500 p-4 text-left text-paper transition-colors hover:bg-brand-600"
                      >
                        <div>
                          <p className="text-sm font-bold">{t('create_done_buy')}</p>
                          <p className="mt-0.5 text-xs text-paper/85">{t('create_done_buy_desc')}</p>
                        </div>
                        <span className="text-sm font-semibold">→</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setDoneStep('personal_model')}
                        className="flex w-full items-center justify-between border border-ink bg-paper p-4 text-left transition-colors hover:bg-ink hover:text-paper"
                      >
                        <div>
                          <p className="text-sm font-bold">{t('create_done_personal')}</p>
                          <p className="mt-0.5 text-xs opacity-80">{t('create_done_personal_desc')}</p>
                        </div>
                        <span className="text-sm font-semibold">→</span>
                      </button>
                    </div>
                  </>
                ) : doneStep === 'saved' ? (
                  <div className="space-y-4 text-sm">
                    <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                      <h2 className="font-display text-2xl font-bold">{t('create_design_saved')}</h2>
                      <button type="button" onClick={() => setDoneStep('choice')} className="text-xs text-gray-600 hover:text-ink">
                        {t('back')}
                      </button>
                    </div>
                    <Notice kind="success">
                      <strong>«{projectTitle}»</strong> {t('create_saved_notice_private')}
                    </Notice>
                    <div className="flex flex-col gap-2">
                      <button
                        type="button"
                        onClick={() => setDoneStep('buy')}
                        className="w-full bg-brand-500 py-3 text-xs font-semibold uppercase tracking-wider text-paper hover:bg-brand-600"
                      >
                        {t('create_done_buy')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDoneStep('personal_model')}
                        className="w-full border border-ink py-2.5 text-xs font-semibold"
                      >
                        {t('create_done_personal')}
                      </button>
                      <Link
                        to="/account?tab=designs"
                        className="block w-full border border-gray-300 py-2.5 text-center text-xs font-medium text-gray-700"
                      >
                        {t('create_open_saved_designs')}
                      </Link>
                    </div>
                  </div>
                ) : doneStep === 'personal_model' ? (
                  <PersonalModelPanel
                    garmentType={garmentType}
                    fabric={selectedFabric}
                    details={details}
                    placedDetails={placedDetails}
                    bodyType={bodyType}
                    heightCm={heightCm}
                    weightKg={weightKg}
                    directionIndex={directionIndex}
                    userPrompt={activeDesignPrompt}
                    referenceImageUrl={referenceImageUrl}
                    captureAngleSnapshot={(dir) => captureAngleSnapshotRef.current?.(dir) ?? null}
                    onBack={() => setDoneStep('choice')}
                  />
                ) : (
                  <TailoringBiddingPanel
                    project={buildProject()}
                    fabric={selectedFabric}
                    onBack={() => setDoneStep('choice')}
                  />
                )}
              </div>
            ) : null}
          </aside>
        ) : null}
      </div>

      {/* BOTTOM CHAT AREA ON THE SAME CANVAS (visible in 3D/Sketch mode or when AI Interview is open) */}
      <section
        aria-label="Диалог с AI и загрузка фото"
        className={workspaceMode === 'graphic' && activePanel !== 'done' && !interviewOpen ? 'hidden' : 'mt-4 border border-gray-200 bg-paper'}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 px-4 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-ink">{t('create_chat_title')}</span>
            <button
              type="button"
              onClick={() => setInterviewOpen((v) => !v)}
              className={`border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                interviewOpen
                  ? 'border-ink bg-ink text-paper'
                  : 'border-brand-500/50 bg-brand-50 text-brand-700 hover:bg-brand-100'
              }`}
            >
              🎯 {interviewOpen ? 'Скрыть интервью AI' : 'Интервью AI (собрать базу)'}
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className={aiStatus?.configured ? 'font-medium text-emerald-700' : 'text-gray-600'}>
              {aiStatus?.configured ? t('create_chat_connected') : t('create_chat_offline')}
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

        {/* AI Clarifying Interview Mode: collect structured base (up to 5 questions) -> generate from base */}
        {interviewOpen ? (
          <div className="space-y-3 border-b border-gray-200 bg-milk/80 px-4 py-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold text-ink">
                {AI_INTERVIEW_QUESTIONS[interviewStep]?.title}
              </p>
              <span className="text-[11px] text-gray-500">
                Шаг {interviewStep + 1} из {AI_INTERVIEW_QUESTIONS.length}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {AI_INTERVIEW_QUESTIONS[interviewStep]?.options.map((opt) => {
                const qId = AI_INTERVIEW_QUESTIONS[interviewStep]!.id;
                const active = interviewAnswers[qId] === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => {
                      setInterviewAnswers((prev) => ({ ...prev, [qId]: opt }));
                      if (interviewStep < AI_INTERVIEW_QUESTIONS.length - 1) {
                        setInterviewStep((s) => s + 1);
                      }
                    }}
                    className={`border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                      active
                        ? 'border-brand-600 bg-brand-500 text-paper'
                        : 'border-gray-300 bg-paper text-ink hover:border-ink'
                    }`}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
            {Object.keys(interviewAnswers).length > 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-200 pt-2">
                <div className="flex flex-wrap items-center gap-1">
                  <span className="font-semibold text-gray-600">База:</span>
                  {Object.entries(interviewAnswers).map(([k, val]) => (
                    <span key={k} className="border border-gray-300 bg-paper px-2 py-0.5 text-[10px] text-ink">
                      {val}
                    </span>
                  ))}
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setInterviewAnswers({});
                      setInterviewStep(0);
                    }}
                    className="border border-gray-300 bg-paper px-2.5 py-1 text-[11px] text-gray-600 hover:border-ink"
                  >
                    Сбросить
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const insideAns = interviewAnswers.inside ?? '';
                      if (insideAns) {
                        const nextInside = { ...(details.insideSpecs ?? {}) };
                        if (/шёлк|подклад/i.test(insideAns)) {
                          nextInside.liningFabric = 'silk_satin';
                          nextInside.liningColorHex = nextInside.liningColorHex || '#D8B4C8';
                        }
                        if (/карман/i.test(insideAns)) nextInside.innerPocket = 'chest_zip';
                        if (/бирк/i.test(insideAns)) nextInside.labelType = 'sammi_standard';
                        if (/француз/i.test(insideAns)) nextInside.seamFinish = 'french_luxury';
                        handleUpdateDetails({ insideSpecs: nextInside });
                      }
                      const assembled = [
                        interviewAnswers.garment,
                        interviewAnswers.fit,
                        interviewAnswers.fabric,
                        interviewAnswers.decor && interviewAnswers.decor !== 'Без лишнего декора'
                          ? interviewAnswers.decor
                          : '',
                      ]
                        .filter(Boolean)
                        .join(', ');
                      if (assembled) {
                        setChatInput(assembled);
                        setInterviewOpen(false);
                      }
                    }}
                    className="bg-brand-500 px-3 py-1.5 text-[11px] font-semibold text-paper hover:bg-brand-600"
                  >
                    ✨ Собрать промпт из базы
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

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
                <p>{m.id === 'welcome' ? t('create_chat_welcome') : m.text}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Pending image preview */}
        {pendingPhotoUrl ? (
          <div className="flex items-center gap-3 border-t border-gray-100 bg-milk px-4 py-2 text-xs">
            <img src={pendingPhotoUrl} alt={t('create_ref_label')} className="h-12 w-10 border border-gray-300 object-cover" />
            <span className="text-gray-800">{t('create_ref_attached')}</span>
            <button type="button" onClick={() => setPendingPhotoUrl(null)} className="ml-auto text-danger underline">
              {t('delete')}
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
            placeholder={t('create_chat_placeholder')}
            className="w-full min-w-0 flex-1 border border-gray-200 bg-milk px-4 py-2.5 text-sm outline-none focus:border-ink"
          />

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex-1 border border-gray-300 bg-milk px-3.5 py-2.5 text-xs font-medium text-ink transition-colors hover:border-ink sm:flex-none"
              title="Загрузить фото одежды, референс из Pinterest или рисунок от руки"
            >
              {t('create_chat_photo')}
            </button>

            <button
              type="submit"
              disabled={aiBusy || (!chatInput.trim() && !pendingPhotoUrl)}
              className="flex-1 bg-brand-500 px-5 py-2.5 text-sm font-semibold text-paper transition-colors hover:bg-brand-600 disabled:opacity-40 sm:flex-none"
            >
              {aiBusy ? t('create_chat_analyzing') : t('create_chat_send')}
            </button>
          </div>
        </form>
      </section>
    </main>
  );
}
