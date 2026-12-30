import { useState } from 'react';
import type { AtelierOrganization, FabricItem } from '@/features/platform/types';
import {
  STUDIO_COLORS_AND_PRINTS,
  STUDIO_ELEMENTS,
  STUDIO_FABRIC_TYPES,
  STUDIO_LIBRARY_TABS,
  STUDIO_VISUAL_TEXTURES,
  type StudioColorOrPrintItem,
  type StudioElementItem,
  type StudioFabricTypeItem,
  type StudioLibraryTab,
  type StudioTextureFinishItem,
  type StudioZoneId,
} from './graphicStudioCatalog';

function ElementVisualIcon({ visual, accentHex }: { visual: StudioElementItem['visual']; accentHex: string }) {
  const stroke = '#2B1419';
  const fill = accentHex || '#5D1725';
  return (
    <svg viewBox="0 0 48 48" className="h-10 w-10" aria-hidden="true">
      {visual === 'sleeve' ? (
        <path d="M18 8 C12 14, 9 28, 12 38 L22 40 C24 30, 26 20, 32 14 Z" fill={fill} stroke={stroke} strokeWidth="1.4" />
      ) : visual === 'collar' ? (
        <path d="M8 14 L24 26 L40 14 L34 32 L24 24 L14 32 Z" fill={fill} stroke={stroke} strokeWidth="1.4" />
      ) : visual === 'skirt' ? (
        <path d="M16 10 L32 10 L40 39 Q24 43 8 39 Z" fill={fill} stroke={stroke} strokeWidth="1.4" />
      ) : visual === 'trouser' ? (
        <path d="M14 8 L34 8 L38 40 L26 40 L24 22 L22 40 L10 40 Z" fill={fill} stroke={stroke} strokeWidth="1.4" />
      ) : visual === 'pocket' ? (
        <g>
          <path d="M12 13 L36 13 L36 31 Q36 37 24 37 Q12 37 12 31 Z" fill={fill} stroke={stroke} strokeWidth="1.4" />
          <path d="M12 18 L24 24 L36 18" fill="none" stroke="#F5EFE8" strokeWidth="1.4" />
        </g>
      ) : visual === 'belt' || visual === 'bow' ? (
        <g>
          <path d="M10 18 Q24 24 10 30 Z M38 18 Q24 24 38 30 Z" fill={fill} stroke={stroke} strokeWidth="1.3" />
          <circle cx="24" cy="24" r="4" fill={fill} stroke={stroke} strokeWidth="1.3" />
          <path d="M21 27 L17 39 M27 27 L31 39" stroke={fill} strokeWidth="3.2" strokeLinecap="round" />
        </g>
      ) : visual === 'lining' || visual === 'interfacing' ? (
        <g>
          <rect x="9" y="10" width="30" height="28" rx="4" fill="#D8B4C8" stroke={stroke} strokeWidth="1.3" />
          <path d="M9 22 L24 10 M14 38 L39 16 M26 38 L39 27" stroke="#FFF" strokeWidth="1.4" opacity="0.65" />
        </g>
      ) : visual === 'button' || visual === 'snap' ? (
        <g>
          <circle cx="24" cy="24" r="12" fill={fill} stroke={stroke} strokeWidth="1.5" />
          <circle cx="20.5" cy="20.5" r="1.6" fill="#FAF7F4" />
          <circle cx="27.5" cy="20.5" r="1.6" fill="#FAF7F4" />
          <circle cx="20.5" cy="27.5" r="1.6" fill="#FAF7F4" />
          <circle cx="27.5" cy="27.5" r="1.6" fill="#FAF7F4" />
        </g>
      ) : visual === 'zipper' ? (
        <g>
          <line x1="24" y1="8" x2="24" y2="40" stroke={stroke} strokeWidth="2" strokeDasharray="3 2" />
          <rect x="20" y="14" width="8" height="10" rx="2" fill="#B89B5E" stroke={stroke} strokeWidth="1.2" />
        </g>
      ) : visual === 'lace' || visual === 'embroidery' ? (
        <g fill="none" stroke={fill} strokeWidth="1.6">
          <path d="M8 28 Q14 14 20 28 T32 28 T40 28" />
          <circle cx="14" cy="23" r="3" />
          <circle cx="26" cy="23" r="3" />
          <circle cx="36" cy="23" r="3" />
        </g>
      ) : visual === 'rhinestones' || visual === 'beads' || visual === 'ornament' ? (
        <g fill="#B89B5E" stroke={stroke} strokeWidth="1">
          <polygon points="24,8 27,20 39,23 27,26 24,38 21,26 9,23 21,20" />
          <circle cx="35" cy="13" r="2.2" />
          <circle cx="13" cy="34" r="2.2" />
        </g>
      ) : (
        <g>
          <rect x="11" y="11" width="26" height="26" rx="6" fill={fill} opacity="0.22" stroke={stroke} strokeWidth="1.4" />
          <path d="M16 24 L32 24 M24 16 L24 32" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" />
        </g>
      )}
    </svg>
  );
}

export interface StudioElementLibraryProps {
  activeTab: StudioLibraryTab;
  onChangeTab: (tab: StudioLibraryTab) => void;
  selectedZoneId: StudioZoneId | null;
  selectedFabric: FabricItem;
  ateliers: AtelierOrganization[];
  materialCatalogRequestsCount: number;
  onApplyElement: (item: StudioElementItem) => void;
  onSelectFabricType: (item: StudioFabricTypeItem) => void;
  onSelectTexture: (item: StudioTextureFinishItem) => void;
  onSelectColorOrPrint: (item: StudioColorOrPrintItem) => void;
  onRequestAtelierCatalog: () => void;
  catalogNotice?: string | null;
  onClose?: () => void;
}

export function StudioElementLibrary({
  activeTab,
  onChangeTab,
  selectedZoneId,
  selectedFabric,
  ateliers,
  materialCatalogRequestsCount,
  onApplyElement,
  onSelectFabricType,
  onSelectTexture,
  onSelectColorOrPrint,
  onRequestAtelierCatalog,
  catalogNotice,
  onClose,
}: StudioElementLibraryProps) {
  const [search, setSearch] = useState('');
  const q = search.trim().toLowerCase();

  const filteredElements = STUDIO_ELEMENTS.filter(
    (el) =>
      el.tab === activeTab &&
      (!q || el.label.toLowerCase().includes(q) || el.subtitle.toLowerCase().includes(q)),
  );

  const approvedAteliers = ateliers.filter((a) => a.verificationStatus === 'approved');
  const realStock = approvedAteliers.flatMap((at) =>
    (at.materials ?? [])
      .filter((m) => m.inStock)
      .map((m) => ({ ...m, atelierName: at.name, atelierCity: at.city })),
  );

  return (
    <div className="flex h-full flex-col rounded-2xl border border-[#E5DDD5] bg-[#FCFBF9] p-4 shadow-xs">
      <div className="flex items-center justify-between gap-2 pb-2.5">
        <div>
          <h2 className="font-display text-lg font-bold text-[#2B1419]">Добавить элемент</h2>
          {selectedZoneId ? (
            <p className="text-[11px] font-medium text-[#5A1A26]">
              Активная зона выбрана — элемент применится точечно
            </p>
          ) : (
            <p className="text-[11px] text-[#6E5C60]">6 категорий · визуальный выбор</p>
          )}
        </div>
        {onClose ? (
          <button
            type="button"
            onClick={onClose}
            className="flex h-7 w-7 items-center justify-center rounded-full border border-[#E5DDD5] text-xs text-[#6E5C60] hover:text-[#2B1419]"
          >
            ✕
          </button>
        ) : null}
      </div>

      {/* 6 Category Tabs */}
      <div className="flex flex-wrap gap-1 border-b border-[#ECE5DD] pb-2.5">
        {STUDIO_LIBRARY_TABS.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChangeTab(tab.id)}
              className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                active
                  ? 'bg-[#2B1419] text-white'
                  : 'bg-[#F4F0EA] text-[#4C3B3F] hover:bg-[#EAE2D9]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {activeTab !== 'fabrics' && activeTab !== 'colors_prints' ? (
        <div className="pt-2.5">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Поиск элемента…"
            className="w-full rounded-xl border border-[#E5DDD5] bg-white px-3 py-1.5 text-xs text-[#2B1D20] outline-none focus:border-[#5A1A26]"
          />
        </div>
      ) : null}

      {/* Scrollable Content */}
      <div className="mt-3 min-h-0 flex-1 space-y-4 overflow-y-auto pr-0.5">
        {/* Categories A, B, C, D */}
        {activeTab !== 'fabrics' && activeTab !== 'colors_prints' ? (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3">
            {filteredElements.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onApplyElement(item)}
                className="group flex flex-col items-center rounded-xl border border-[#EAE3DB] bg-white p-2.5 text-center transition-all hover:border-[#5A1A26] hover:shadow-sm"
              >
                <div className="flex h-12 w-full items-center justify-center rounded-lg bg-[#F7F3EE]">
                  <ElementVisualIcon visual={item.visual} accentHex={selectedFabric.hex} />
                </div>
                <span className="mt-1.5 text-[11px] font-semibold text-[#2B1419] group-hover:text-[#5A1A26]">
                  {item.label}
                </span>
                <span className="mt-0.5 line-clamp-1 text-[9px] text-[#7A686C]">{item.subtitle}</span>
              </button>
            ))}
          </div>
        ) : null}

        {/* Category E: Fabrics (Fabric Type + Visual Texture + Real Atelier Stock) */}
        {activeTab === 'fabrics' ? (
          <div className="space-y-4">
            <div>
              <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[#6E5C60]">
                Тип ткани (15)
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                {STUDIO_FABRIC_TYPES.map((ft) => {
                  const isActive = selectedFabric.materialType === ft.mappedMaterial;
                  return (
                    <button
                      key={ft.id}
                      type="button"
                      onClick={() => onSelectFabricType(ft)}
                      className={`overflow-hidden rounded-xl border text-left transition-all ${
                        isActive ? 'border-[#5A1A26] ring-1 ring-[#5A1A26]' : 'border-[#EAE3DB] hover:border-[#5A1A26]'
                      }`}
                    >
                      <div
                        className="h-10 w-full"
                        style={{
                          backgroundImage:
                            ft.patternCss !== 'none'
                              ? `${ft.patternCss}, ${ft.swatchGradient}`
                              : ft.swatchGradient,
                        }}
                      />
                      <div className="bg-white px-2 py-1.5">
                        <p className="truncate text-[11px] font-semibold text-[#2B1419]">{ft.label}</p>
                        <p className="truncate text-[9px] text-[#7A686C]">{ft.description}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[#6E5C60]">
                Визуальная текстура (10)
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {STUDIO_VISUAL_TEXTURES.map((tx) => (
                  <button
                    key={tx.id}
                    type="button"
                    onClick={() => onSelectTexture(tx)}
                    className="flex items-center gap-2 rounded-xl border border-[#EAE3DB] bg-white p-1.5 text-left hover:border-[#5A1A26]"
                  >
                    <span
                      className="h-7 w-7 shrink-0 rounded-lg border border-black/10"
                      style={{ background: tx.swatchCss }}
                    />
                    <span className="text-[11px] font-semibold text-[#2B1419]">{tx.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Real Atelier Material Stock */}
            <div className="rounded-xl border border-[#E5DDD5] bg-[#F6F2EC] p-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#2B1419]">📦 Материалы ателье</span>
                <span className="text-[10px] text-[#6E5C60]">Реальный сток</span>
              </div>
              {catalogNotice ? (
                <p className="mt-1.5 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-[11px] text-emerald-800">
                  {catalogNotice}
                </p>
              ) : null}
              {realStock.length > 0 ? (
                <div className="mt-2 grid grid-cols-2 gap-1.5">
                  {realStock.slice(0, 4).map((m) => (
                    <div key={m.id} className="rounded-lg border border-[#E5DDD5] bg-white p-1.5">
                      <p className="truncate text-[11px] font-semibold text-[#2B1419]">{m.name}</p>
                      <p className="truncate text-[10px] text-[#6E5C60]">{m.atelierName}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-1 text-[11px] text-[#6E5C60]">
                  Запросите актуальный каталог тканей, которые есть в наличии у партнёрских ателье.
                </p>
              )}
              <button
                type="button"
                onClick={onRequestAtelierCatalog}
                className="mt-2 w-full rounded-xl bg-[#2B1419] py-2 text-[11px] font-semibold text-white hover:bg-[#5A1A26]"
              >
                📦 Запросить каталог ателье
                {materialCatalogRequestsCount > 0 ? ` (${materialCatalogRequestsCount})` : ''}
              </button>
            </div>
          </div>
        ) : null}

        {/* Category F: Solid Colors, Gradients & Prints */}
        {activeTab === 'colors_prints' ? (
          <div className="space-y-4">
            <p className="rounded-xl bg-[#F6F2EC] px-2.5 py-1.5 text-[11px] text-[#5C4B4F]">
              Изменение цвета или принта сохраняет фасон, крой и детали изделия.
            </p>
            <div>
              <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[#6E5C60]">
                Однотонные цвета
              </p>
              <div className="grid grid-cols-5 gap-2">
                {STUDIO_COLORS_AND_PRINTS.filter((c) => c.kind === 'solid').map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onSelectColorOrPrint(c)}
                    title={c.label}
                    className="flex flex-col items-center gap-1"
                  >
                    <span
                      className="h-9 w-9 rounded-full border border-black/15 shadow-xs transition-transform hover:scale-110"
                      style={{ backgroundColor: c.hex }}
                    />
                    <span className="max-w-full truncate text-[9px] text-[#5C4B4F]">{c.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[#6E5C60]">
                Градиенты
              </p>
              <div className="grid grid-cols-3 gap-2">
                {STUDIO_COLORS_AND_PRINTS.filter((c) => c.kind === 'gradient').map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onSelectColorOrPrint(c)}
                    className="overflow-hidden rounded-xl border border-[#EAE3DB] bg-white text-left hover:border-[#5A1A26]"
                  >
                    <div className="h-9 w-full" style={{ background: c.gradientCss }} />
                    <p className="truncate px-2 py-1 text-[10px] font-medium text-[#2B1419]">{c.label}</p>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[#6E5C60]">
                Принты и узоры
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {STUDIO_COLORS_AND_PRINTS.filter((c) => c.kind === 'print').map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onSelectColorOrPrint(c)}
                    className="rounded-xl border border-[#EAE3DB] bg-white px-3 py-2 text-left text-[11px] font-semibold text-[#2B1419] hover:border-[#5A1A26]"
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
