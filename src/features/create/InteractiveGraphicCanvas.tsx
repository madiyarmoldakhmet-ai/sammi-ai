import { useEffect, useMemo, useRef, useState, type MouseEvent, type PointerEvent, type WheelEvent } from 'react';
import type {
  CreateGarmentDetails,
  CreateGarmentType,
  FabricItem,
  GarmentInsideSpecs,
} from '@/features/platform/types';
import {
  getZonesForGarment,
  type StudioGarmentZone,
  type StudioZoneId,
} from './graphicStudioCatalog';

export interface InteractiveGraphicCanvasProps {
  garmentType: CreateGarmentType;
  fabric: FabricItem;
  details: CreateGarmentDetails;
  currentImageUrl: string | null;
  originalImageUrl: string | null;
  generating: boolean;
  generationNote?: string | null;
  selectedZoneId: StudioZoneId | null;
  onSelectZone: (zoneId: StudioZoneId | null) => void;
  onZoneAdd: (zone: StudioGarmentZone) => void;
  onZoneRemove: (zone: StudioGarmentZone) => void;
  onZoneReplace: (
    zone: StudioGarmentZone,
    option: StudioGarmentZone['replaceOptions'][number],
  ) => void;
  onZoneCustomPrompt: (zone: StudioGarmentZone, text: string) => void;
  onGenerateStudioImage: () => void;
  onQuickStarterPrompt: (prompt: string) => void;
}

const STARTER_PROMPTS = [
  'Создай бордовое платье с длинными объёмными рукавами, приталенной талией и широкой юбкой',
  'Джинсы клёш на низкой посадке из тёмно-синего денима',
  'Приталенный чёрный пиджак с английским лацканом и золотыми пуговицами',
];

export function InteractiveGraphicCanvas({
  garmentType,
  fabric,
  details,
  currentImageUrl,
  originalImageUrl,
  generating,
  generationNote,
  selectedZoneId,
  onSelectZone,
  onZoneAdd,
  onZoneRemove,
  onZoneReplace,
  onZoneCustomPrompt,
  onGenerateStudioImage,
  onQuickStarterPrompt,
}: InteractiveGraphicCanvasProps) {
  const zones = useMemo(() => getZonesForGarment(garmentType), [garmentType]);
  const selectedZone = useMemo(
    () => zones.find((z) => z.id === selectedZoneId) ?? null,
    [zones, selectedZoneId],
  );

  const [toolMode, setToolMode] = useState<'select' | 'pan'>('select');
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [showZones, setShowZones] = useState(true);
  const [fullScreen, setFullScreen] = useState(false);
  const [compareMode, setCompareMode] = useState(false);
  const [compareSplit, setCompareSplit] = useState(50);
  const [replaceMenuOpen, setReplaceMenuOpen] = useState(false);
  const [zonePromptText, setZonePromptText] = useState('');

  const dragRef = useRef<{ active: boolean; startX: number; startY: number; origX: number; origY: number }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });
  const pinchRef = useRef<{ dist: number; startZoom: number } | null>(null);
  const activePointers = useRef<Map<number, { x: number; y: number }>>(new Map());

  useEffect(() => {
    setReplaceMenuOpen(false);
    setZonePromptText('');
  }, [selectedZoneId]);

  const canCompare = Boolean(originalImageUrl && currentImageUrl && originalImageUrl !== currentImageUrl);

  function clampZoom(z: number): number {
    return Math.min(2.8, Math.max(0.65, Number(z.toFixed(2))));
  }

  function handleResetView() {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }

  function handleWheel(e: WheelEvent<HTMLDivElement>) {
    if (e.ctrlKey || e.metaKey || Math.abs(e.deltaY) > 0) {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.14 : -0.14;
      setZoom((prev) => clampZoom(prev + delta));
    }
  }

  function handlePointerDown(e: PointerEvent<HTMLDivElement>) {
    activePointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (activePointers.current.size === 2) {
      const pts = Array.from(activePointers.current.values());
      const dist = Math.hypot(pts[0]!.x - pts[1]!.x, pts[0]!.y - pts[1]!.y);
      pinchRef.current = { dist, startZoom: zoom };
      return;
    }
    if (toolMode === 'pan' || e.button === 1) {
      dragRef.current = {
        active: true,
        startX: e.clientX,
        startY: e.clientY,
        origX: pan.x,
        origY: pan.y,
      };
    }
  }

  function handlePointerMove(e: PointerEvent<HTMLDivElement>) {
    if (activePointers.current.has(e.pointerId)) {
      activePointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }
    if (activePointers.current.size === 2 && pinchRef.current) {
      const pts = Array.from(activePointers.current.values());
      const dist = Math.hypot(pts[0]!.x - pts[1]!.x, pts[0]!.y - pts[1]!.y);
      if (pinchRef.current.dist > 10) {
        setZoom(clampZoom(pinchRef.current.startZoom * (dist / pinchRef.current.dist)));
      }
      return;
    }
    if (dragRef.current.active) {
      setPan({
        x: dragRef.current.origX + (e.clientX - dragRef.current.startX),
        y: dragRef.current.origY + (e.clientY - dragRef.current.startY),
      });
    }
  }

  function handlePointerUp(e: PointerEvent<HTMLDivElement>) {
    activePointers.current.delete(e.pointerId);
    if (activePointers.current.size < 2) pinchRef.current = null;
    dragRef.current.active = false;
  }

  function handleCanvasBgClick(e: MouseEvent<HTMLDivElement>) {
    if (e.target === e.currentTarget && toolMode === 'select') {
      onSelectZone(null);
    }
  }

  const inside: GarmentInsideSpecs | undefined = details.insideSpecs;
  const activeSpecsBadges = [
    details.styleName,
    fabric.name,
    details.pattern !== 'solid' ? `Принт: ${details.pattern}` : null,
    details.laceZones && details.laceZones.length > 0 ? `Кружево (${details.laceZones.length})` : null,
    inside?.liningFabric && inside.liningFabric !== 'none' ? 'Подкладка' : null,
  ].filter(Boolean) as string[];

  const containerClass = fullScreen
    ? 'fixed inset-0 z-50 flex flex-col bg-[#F4F0EA] p-3 sm:p-5'
    : 'relative flex h-[470px] flex-col overflow-hidden rounded-2xl border border-[#E5DDD5] bg-[#F4F0EA] sm:h-[560px]';

  return (
    <div className={containerClass} role="region" aria-label="Интерактивное графическое пространство SAMMI">
      {/* Subtle Studio Architectural Grid Backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-45"
        style={{
          backgroundImage:
            'radial-gradient(circle at 50% 42%, rgba(255,255,255,0.85) 0%, rgba(244,240,234,0.2) 60%, rgba(226,217,207,0.45) 100%)',
        }}
      />

      {/* TOP FLOATING CONTROLS inside canvas */}
      <div className="relative z-20 flex items-center justify-between gap-1.5 px-3 pt-2.5 sm:gap-2 sm:pt-3">
        <div className="hidden flex-wrap items-center gap-1.5 sm:flex">
          {activeSpecsBadges.slice(0, 3).map((b) => (
            <span
              key={b}
              className="rounded-full border border-[#DFD6CC] bg-white/90 px-2.5 py-1 text-[11px] font-medium text-[#2B1D20] shadow-xs backdrop-blur-sm"
            >
              {b}
            </span>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          {canCompare ? (
            <button
              type="button"
              onClick={() => setCompareMode((v) => !v)}
              className={`rounded-full border px-3 py-1 text-[11px] font-semibold transition-colors ${
                compareMode
                  ? 'border-[#2B1419] bg-[#2B1419] text-white'
                  : 'border-[#DFD6CC] bg-white/90 text-[#2B1D20] hover:border-[#2B1419]'
              }`}
            >
              ⇄ {compareMode ? 'Выйти из сравнения' : 'Сравнить До / После'}
            </button>
          ) : null}
          <button
            type="button"
            onClick={onGenerateStudioImage}
            disabled={generating}
            className="rounded-full border border-[#2B1419]/20 bg-white/95 px-3 py-1 text-[11px] font-semibold text-[#2B1419] shadow-xs transition-colors hover:bg-[#2B1419] hover:text-white disabled:opacity-50"
          >
            {generating ? 'Генерация…' : currentImageUrl ? '↻ Обновить AI-образ' : '✨ Сгенерировать образ'}
          </button>
          <button
            type="button"
            onClick={() => setFullScreen((v) => !v)}
            aria-label={fullScreen ? 'Выйти из полноэкранного режима' : 'Полноэкранный режим'}
            title={fullScreen ? 'Свернуть' : 'Во весь экран'}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-[#DFD6CC] bg-white/90 text-xs font-bold text-[#2B1D20] shadow-xs hover:border-[#2B1419]"
          >
            {fullScreen ? '✕' : '⤢'}
          </button>
        </div>
      </div>

      {/* LEFT FLOATING VERTICAL TOOLBAR (Select / Pan / Zoom / Zones — matching mockup!) */}
      <div className="absolute left-2.5 top-[54%] z-20 flex -translate-y-1/2 flex-col gap-1 rounded-2xl border border-[#E5DDD5] bg-white/92 p-1 shadow-md backdrop-blur-sm sm:left-3 sm:top-1/2 sm:p-1.5">
        <button
          type="button"
          onClick={() => setToolMode('select')}
          aria-label="Выбор детали"
          title="Выбор детали (клик по зоне)"
          className={`flex h-9 w-9 items-center justify-center rounded-xl text-sm font-bold transition-colors ${
            toolMode === 'select' ? 'bg-[#2B1419] text-white' : 'text-[#2B1D20] hover:bg-[#F4F0EA]'
          }`}
        >
          ↖
        </button>
        <button
          type="button"
          onClick={() => setToolMode('pan')}
          aria-label="Переместить холст"
          title="Переместить рабочую область"
          className={`flex h-9 w-9 items-center justify-center rounded-xl text-sm transition-colors ${
            toolMode === 'pan' ? 'bg-[#2B1419] text-white' : 'text-[#2B1D20] hover:bg-[#F4F0EA]'
          }`}
        >
          ✋
        </button>
        <div className="my-0.5 h-px bg-[#E5DDD5]" />
        <button
          type="button"
          onClick={() => setZoom((z) => clampZoom(z + 0.25))}
          aria-label="Приблизить"
          title="Приблизить (+)"
          className="flex h-9 w-9 items-center justify-center rounded-xl text-base font-bold text-[#2B1D20] hover:bg-[#F4F0EA]"
        >
          +
        </button>
        <button
          type="button"
          onClick={handleResetView}
          aria-label="Сбросить масштаб"
          title="Сбросить масштаб (100%)"
          className="flex h-7 w-9 items-center justify-center rounded-lg text-[10px] font-bold text-[#6E5C60] hover:bg-[#F4F0EA]"
        >
          {Math.round(zoom * 100)}%
        </button>
        <button
          type="button"
          onClick={() => setZoom((z) => clampZoom(z - 0.25))}
          aria-label="Отдалить"
          title="Отдалить (−)"
          className="flex h-9 w-9 items-center justify-center rounded-xl text-base font-bold text-[#2B1D20] hover:bg-[#F4F0EA]"
        >
          −
        </button>
        <div className="my-0.5 h-px bg-[#E5DDD5]" />
        <button
          type="button"
          onClick={() => setShowZones((v) => !v)}
          aria-label="Показать или скрыть зоны редактирования"
          title={showZones ? 'Скрыть зоны выбора' : 'Показать зоны выбора'}
          className={`flex h-9 w-9 items-center justify-center rounded-xl text-sm transition-colors ${
            showZones ? 'bg-[#5A1A26]/10 text-[#5A1A26]' : 'text-[#6E5C60] hover:bg-[#F4F0EA]'
          }`}
        >
          ◎
        </button>
      </div>

      {/* MAIN PAN/ZOOM INTERACTIVE STAGE */}
      <div
        className={`relative z-10 flex min-h-0 flex-1 items-center justify-center overflow-hidden select-none touch-none ${
          toolMode === 'pan' ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
        }`}
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onClick={handleCanvasBgClick}
      >
        {currentImageUrl ? (
          <div
            className="relative flex items-center justify-center transition-transform duration-100 ease-out"
            style={{
              transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
              width: 'min(82%, 410px)',
              aspectRatio: '3 / 4',
            }}
          >
            {/* Base / Current AI Garment Image */}
            <img
              src={currentImageUrl}
              alt="Интерактивный дизайн SAMMI"
              draggable={false}
              className="h-full w-full rounded-xl object-contain drop-shadow-[0_18px_28px_rgba(43,20,25,0.14)]"
            />

            {/* Compare Before/After Overlay */}
            {compareMode && originalImageUrl ? (
              <div
                className="pointer-events-none absolute inset-0 overflow-hidden rounded-xl"
                style={{ clipPath: `inset(0 ${100 - compareSplit}% 0 0)` }}
              >
                <img
                  src={originalImageUrl}
                  alt="Первоначальный дизайн"
                  draggable={false}
                  className="h-full w-full object-contain"
                />
                <span className="absolute left-2 top-2 rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-semibold text-white">
                  Было (v1)
                </span>
              </div>
            ) : null}

            {/* Clickable Interactive Garment Zones */}
            {showZones && !compareMode ? (
              <div className="absolute inset-0">
                {zones.map((z) => {
                  const isSelected = selectedZoneId === z.id;
                  return (
                    <button
                      key={z.id}
                      type="button"
                      onClick={(ev) => {
                        ev.stopPropagation();
                        onSelectZone(isSelected ? null : z.id);
                      }}
                      style={{
                        left: `${z.x}%`,
                        top: `${z.y}%`,
                        width: `${z.w}%`,
                        height: `${z.h}%`,
                      }}
                      className={`group absolute rounded-xl border transition-all ${
                        isSelected
                          ? 'border-2 border-[#5A1A26] bg-[#5A1A26]/12 shadow-sm'
                          : 'border-dashed border-transparent hover:border-[#5A1A26]/65 hover:bg-[#5A1A26]/8'
                      }`}
                    >
                      <span
                        className={`pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-semibold shadow-xs transition-opacity ${
                          isSelected
                            ? 'bg-[#2B1419] text-white opacity-100'
                            : 'bg-white/90 text-[#2B1D20] opacity-0 group-hover:opacity-100'
                        }`}
                      >
                        {z.labelRu}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>
        ) : (
          /* Clean Luxury Empty Canvas Prompt State (before first AI generation) */
          <div className="mx-auto max-w-md pl-16 pr-4 text-center sm:px-16">
            <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-2xl border border-[#DFD6CC] bg-white/90 text-2xl shadow-xs">
              ✦
            </div>
            <h2 className="font-display text-2xl font-bold text-[#2B1419]">
              Опишите идею — ИИ создаст образ
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[#6E5C60]">
              После генерации вы сможете приблизить любую часть одежды, нажать на рукав, воротник или подол — и точечно добавить, убрать или заменить деталь.
            </p>
            <div className="mt-4 space-y-1.5">
              {STARTER_PROMPTS.map((sp) => (
                <button
                  key={sp}
                  type="button"
                  onClick={() => onQuickStarterPrompt(sp)}
                  className="block w-full rounded-xl border border-[#DFD6CC] bg-white/90 px-3 py-2 text-left text-[11px] font-medium text-[#2B1D20] transition-colors hover:border-[#5A1A26] hover:bg-white"
                >
                  «{sp}»
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Loading overlay during AI generation / targeted edit */}
        {generating ? (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#F4F0EA]/70 backdrop-blur-[2px]">
            <div className="rounded-2xl border border-[#DFD6CC] bg-white px-5 py-3.5 text-center shadow-lg">
              <div className="mx-auto h-6 w-6 animate-spin rounded-full border-2 border-[#5A1A26] border-t-transparent" />
              <p className="mt-2 text-xs font-semibold text-[#2B1419]">
                {generationNote || 'ИИ создаёт графику изделия…'}
              </p>
            </div>
          </div>
        ) : null}
      </div>

      {/* COMPARE SLIDER BAR */}
      {compareMode && canCompare ? (
        <div className="relative z-20 flex items-center gap-3 border-t border-[#E5DDD5] bg-white/95 px-4 py-2 text-xs">
          <span className="font-semibold text-[#6E5C60]">Было (v1)</span>
          <input
            type="range"
            min={0}
            max={100}
            value={compareSplit}
            onChange={(e) => setCompareSplit(Number(e.target.value))}
            aria-label="Сравнение До и После"
            className="flex-1 accent-[#5A1A26]"
          />
          <span className="font-semibold text-[#2B1419]">Стало</span>
        </div>
      ) : null}

      {/* CONTEXTUAL FLOATING ACTION BAR WHEN A GARMENT ZONE IS SELECTED */}
      {selectedZone && currentImageUrl && !compareMode ? (
        <div className="relative z-20 mx-3 mb-3 rounded-2xl border border-[#5A1A26]/30 bg-white/96 p-3 shadow-lg backdrop-blur-md">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-[#5A1A26] px-2.5 py-0.5 text-[11px] font-semibold text-white">
                {selectedZone.labelRu}
              </span>
              <span className="text-[11px] text-[#6E5C60]">Изменится только эта область</span>
            </div>
            <button
              type="button"
              onClick={() => onSelectZone(null)}
              className="text-xs text-[#6E5C60] hover:text-[#2B1419]"
            >
              ✕
            </button>
          </div>

          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onZoneAdd(selectedZone)}
              className="rounded-xl bg-[#2B1419] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#5A1A26]"
            >
              + ДОБАВИТЬ
            </button>
            <button
              type="button"
              onClick={() => onZoneRemove(selectedZone)}
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
            >
              ✕ УБРАТЬ ({selectedZone.removeAction.label})
            </button>
            <button
              type="button"
              onClick={() => setReplaceMenuOpen((v) => !v)}
              className={`rounded-xl border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                replaceMenuOpen
                  ? 'border-[#5A1A26] bg-[#5A1A26]/10 text-[#5A1A26]'
                  : 'border-[#DFD6CC] bg-[#FAF7F4] text-[#2B1D20] hover:border-[#2B1419]'
              }`}
            >
              ↻ ЗАМЕНИТЬ ▾
            </button>
          </div>

          {replaceMenuOpen ? (
            <div className="mt-2 flex flex-wrap gap-1.5 border-t border-[#EEE7DF] pt-2">
              {selectedZone.replaceOptions.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    onZoneReplace(selectedZone, opt);
                    setReplaceMenuOpen(false);
                  }}
                  className="rounded-lg border border-[#DFD6CC] bg-[#FAF7F4] px-2.5 py-1 text-[11px] font-medium text-[#2B1D20] hover:border-[#5A1A26] hover:bg-white"
                >
                  {opt.label}
                </button>
              ))}
            </div>
          ) : null}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!zonePromptText.trim()) return;
              onZoneCustomPrompt(selectedZone, zonePromptText.trim());
              setZonePromptText('');
            }}
            className="mt-2 flex gap-1.5"
          >
            <input
              value={zonePromptText}
              onChange={(e) => setZonePromptText(e.target.value)}
              placeholder={`Напишите, что изменить в зоне «${selectedZone.labelRu}»…`}
              className="min-w-0 flex-1 rounded-xl border border-[#DFD6CC] bg-[#FAF7F4] px-3 py-1.5 text-xs text-[#2B1D20] outline-none focus:border-[#5A1A26]"
            />
            <button
              type="submit"
              disabled={!zonePromptText.trim() || generating}
              className="rounded-xl bg-[#5A1A26] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#3F101A] disabled:opacity-40"
            >
              Применить
            </button>
          </form>
        </div>
      ) : null}
    </div>
  );
}
