import type {
  CreateGarmentDetails,
  CreateGarmentType,
  CustomMeasurements,
  FabricItem,
  GarmentInsideSpecs,
  PlacedGarmentDetail,
} from '@/features/platform/types';

export interface TechSketchInput {
  title: string;
  garmentType: CreateGarmentType;
  fabric: FabricItem;
  details: CreateGarmentDetails;
  placedDetails?: PlacedGarmentDetail[];
  measurements?: CustomMeasurements;
  bodyType?: 'female' | 'male' | 'neutral';
}

const LINING_LABELS: Record<NonNullable<GarmentInsideSpecs['liningFabric']>, string> = {
  none: 'Без подкладки (открытая изнанка)',
  viscose: 'Вискозная дышащая подкладка',
  silk_satin: 'Шёлковый атлас (премиум изнанка)',
  cotton_batiste: 'Хлопковый батист (100% хлопок)',
  fleece_warm: 'Тёплая флисовая / утеплённая изнанка',
  contrast_custom: 'Контрастная ткань на изнаночной стороне',
};

const INNER_POCKET_LABELS: Record<NonNullable<GarmentInsideSpecs['innerPocket']>, string> = {
  none: 'Без внутренних карманов',
  chest_button: '1 внутренний нагрудный карман на пуговице',
  chest_zip: '1 внутренний карман на потайной молнии',
  double_hidden: '2 потайных внутренних кармана (слева + справа)',
};

const LABEL_TYPE_LABELS: Record<NonNullable<GarmentInsideSpecs['labelType']>, string> = {
  sammi_standard: 'Фирменная жаккардовая бирка SAMMI + составник',
  custom_name: 'Персональная именная бирка клиента',
  care_side_only: 'Только бирка по уходу в левом боковом шве',
  none: 'Без бирки',
};

const SEAM_FINISH_LABELS: Record<NonNullable<GarmentInsideSpecs['seamFinish']>, string> = {
  french_luxury: 'Закрытые французские швы (люкс-обработка)',
  overlock_topstitch: 'Оверлок + декоративная отстрочка',
  bias_bound: 'Окантовка швов косой бейкой по изнанке',
};

function escXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function drawScallopedLace(x1: number, y: number, x2: number, color = '#6D214F'): string {
  const steps = Math.max(4, Math.floor((x2 - x1) / 8));
  const dx = (x2 - x1) / steps;
  let d = `M ${x1.toFixed(1)} ${y.toFixed(1)}`;
  for (let i = 0; i < steps; i++) {
    const sx = x1 + i * dx;
    const mx = sx + dx * 0.5;
    const ex = sx + dx;
    d += ` Q ${mx.toFixed(1)} ${(y + 6).toFixed(1)} ${ex.toFixed(1)} ${y.toFixed(1)}`;
  }
  return `<path d="${d}" fill="none" stroke="${color}" stroke-width="1.35" stroke-dasharray="2 1"/>`;
}

function renderGarmentOutline(
  garmentType: CreateGarmentType,
  details: CreateGarmentDetails,
  view: 'front' | 'back' | 'inside',
  fillHex: string,
  ox: number,
  oy: number,
): string {
  const stroke = '#18181B';
  const stitch = '#52525B';
  const lace = details.laceZones ?? [];
  const isSkort =
    garmentType === 'skirt' &&
    (details.skirtSilhouette === 'skort' || /skort|юбк[а-яё]*[\s-]*шорт/i.test(details.styleName ?? ''));
  const isShorts =
    (garmentType === 'trousers' || garmentType === 'jeans') &&
    ['shorts', 'bermuda', 'micro_shorts', 'biker_shorts'].includes(details.garmentForm ?? 'standard');
  const isFlare = ['flare', 'bell_bottom', 'bootcut', 'kick_flare'].includes(details.legStyle ?? '');
  const isWide = ['wide', 'extra_wide', 'baggy', 'balloon', 'culotte'].includes(details.legStyle ?? '');
  const isCropped = details.length === 'cropped';
  const isMaxi = details.length === 'maxi';
  const isMidi = details.length === 'midi';
  const longSleeves = details.sleeves === 'long' || details.sleeves === 'dropped' || details.sleeves === 'raglan';
  const sleeveless = details.sleeves === 'sleeveless';

  const parts: string[] = [];
  const insideFill =
    view === 'inside'
      ? details.insideSpecs?.liningFabric && details.insideSpecs.liningFabric !== 'none'
        ? details.insideSpecs.liningColorHex || '#E7D8C9'
        : '#F4F1EA'
      : fillHex;
  const fillOpacity = view === 'inside' ? '0.92' : '0.18';

  // Full lace texture hatch overlay on front/back when surfaceFinish === 'lace'
  const lacePatternFill =
    view !== 'inside' && details.surfaceFinish === 'lace'
      ? `<g opacity="0.32" stroke="#6D214F" stroke-width="0.7" fill="none">
          <circle cx="${ox + 70}" cy="${oy + 100}" r="6"/><circle cx="${ox + 95}" cy="${oy + 100}" r="6"/><circle cx="${ox + 120}" cy="${oy + 100}" r="6"/>
          <circle cx="${ox + 82}" cy="${oy + 130}" r="6"/><circle cx="${ox + 108}" cy="${oy + 130}" r="6"/>
          <circle cx="${ox + 70}" cy="${oy + 160}" r="6"/><circle cx="${ox + 95}" cy="${oy + 160}" r="6"/><circle cx="${ox + 120}" cy="${oy + 160}" r="6"/>
        </g>`
      : '';

  if (isSkort) {
    // Wrap Skort: Back shows 2 distinct tailored short legs; Front shows flat straight wrap skirt panel + button!
    if (view === 'back') {
      parts.push(
        `<path d="M ${ox + 52} ${oy + 60} L ${ox + 138} ${oy + 60} L ${ox + 148} ${oy + 165} L ${ox + 102} ${oy + 165} L ${ox + 95} ${oy + 128} L ${ox + 88} ${oy + 165} L ${ox + 42} ${oy + 165} Z" fill="${insideFill}" fill-opacity="${fillOpacity}" stroke="${stroke}" stroke-width="1.8"/>`,
        `<line x1="${ox + 52}" y1="${oy + 74}" x2="${ox + 138}" y2="${oy + 74}" stroke="${stroke}" stroke-width="1.2"/>`,
        `<line x1="${ox + 95}" y1="${oy + 74}" x2="${ox + 95}" y2="${oy + 128}" stroke="${stitch}" stroke-width="1" stroke-dasharray="3 2"/>`,
      );
    } else {
      // Underlying shorts outline (dashed) + crisp straight front wrap panel + button
      parts.push(
        `<path d="M ${ox + 52} ${oy + 60} L ${ox + 138} ${oy + 60} L ${ox + 146} ${oy + 164} L ${ox + 101} ${oy + 164} L ${ox + 95} ${oy + 130} L ${ox + 89} ${oy + 164} L ${ox + 44} ${oy + 164} Z" fill="${insideFill}" fill-opacity="${fillOpacity}" stroke="${stitch}" stroke-width="1.1" stroke-dasharray="3 2"/>`,
        `<path d="M ${ox + 52} ${oy + 60} L ${ox + 138} ${oy + 60} L ${ox + 144} ${oy + 164} L ${ox + 46} ${oy + 164} Z" fill="${insideFill}" fill-opacity="${view === 'inside' ? '0.88' : '0.26'}" stroke="${stroke}" stroke-width="1.8"/>`,
        `<line x1="${ox + 52}" y1="${oy + 74}" x2="${ox + 138}" y2="${oy + 74}" stroke="${stroke}" stroke-width="1.3"/>`,
        `<line x1="${ox + 122}" y1="${oy + 74}" x2="${ox + 126}" y2="${oy + 164}" stroke="${stroke}" stroke-width="1.3"/>`,
        `<circle cx="${ox + 124}" cy="${oy + 67}" r="4.2" fill="#18181B"/>`,
      );
    }
  } else if (garmentType === 'skirt') {
    const botY = isCropped ? oy + 150 : isMaxi ? oy + 255 : isMidi ? oy + 215 : oy + 178;
    const flare = details.fit === 'slim' ? 10 : 28;
    parts.push(
      `<path d="M ${ox + 56} ${oy + 55} L ${ox + 134} ${oy + 55} L ${ox + 134 + flare} ${botY} L ${ox + 56 - flare} ${botY} Z" fill="${insideFill}" fill-opacity="${fillOpacity}" stroke="${stroke}" stroke-width="1.8"/>`,
      `<line x1="${ox + 56}" y1="${oy + 70}" x2="${ox + 134}" y2="${oy + 70}" stroke="${stroke}" stroke-width="1.2"/>`,
    );
    if (lace.includes('hem') && view !== 'inside') {
      parts.push(drawScallopedLace(ox + 56 - flare, botY, ox + 134 + flare));
    }
  } else if (garmentType === 'jeans' || garmentType === 'trousers') {
    const botY = isShorts ? oy + 155 : isCropped ? oy + 225 : oy + 260;
    const hemSpread = isFlare ? 16 : isWide ? 12 : 2;
    parts.push(
      `<path d="M ${ox + 52} ${oy + 45} L ${ox + 138} ${oy + 45} L ${ox + 144 + hemSpread} ${botY} L ${ox + 102 - hemSpread * 0.3} ${botY} L ${ox + 95} ${oy + 115} L ${ox + 88 + hemSpread * 0.3} ${botY} L ${ox + 46 - hemSpread} ${botY} Z" fill="${insideFill}" fill-opacity="${fillOpacity}" stroke="${stroke}" stroke-width="1.8"/>`,
      `<line x1="${ox + 52}" y1="${oy + 60}" x2="${ox + 138}" y2="${oy + 60}" stroke="${stroke}" stroke-width="1.3"/>`,
    );
    if (view === 'front') {
      parts.push(
        `<line x1="${ox + 95}" y1="${oy + 60}" x2="${ox + 95}" y2="${oy + 102}" stroke="${stroke}" stroke-width="1.2"/>`,
        `<circle cx="${ox + 95}" cy="${oy + 52}" r="3.2" fill="${stroke}"/>`,
      );
    }
  } else {
    // Upper garments & dresses & coats
    const isDressOrCoat = garmentType === 'dress' || garmentType === 'coat';
    const hemY = isDressOrCoat
      ? isCropped
        ? oy + 185
        : isMaxi
          ? oy + 258
          : isMidi
            ? oy + 225
            : oy + 205
      : isCropped
        ? oy + 140
        : details.length === 'elongated'
          ? oy + 190
          : oy + 165;
    const hemW = isDressOrCoat ? (details.fit === 'slim' ? 14 : 32) : details.fit === 'oversized' ? 14 : 4;

    // Torso
    parts.push(
      `<path d="M ${ox + 58} ${oy + 45} Q ${ox + 95} ${oy + (view === 'front' ? 62 : 52)} ${ox + 132} ${oy + 45} L ${ox + 145} ${oy + 62} L ${ox + 136} ${oy + 108} L ${ox + 136 + hemW} ${hemY} L ${ox + 54 - hemW} ${hemY} L ${ox + 54} ${oy + 108} L ${ox + 45} ${oy + 62} Z" fill="${insideFill}" fill-opacity="${fillOpacity}" stroke="${stroke}" stroke-width="1.8"/>`,
    );

    // Sleeves
    if (!sleeveless) {
      const slvEndY = longSleeves ? oy + 168 : oy + 105;
      const slvOutX = longSleeves ? 24 : 18;
      parts.push(
        `<path d="M ${ox + 45} ${oy + 62} L ${ox + 45 - slvOutX} ${slvEndY} L ${ox + 60 - slvOutX} ${slvEndY + 4} L ${ox + 54} ${oy + 102}" fill="${insideFill}" fill-opacity="${fillOpacity}" stroke="${stroke}" stroke-width="1.7"/>`,
        `<path d="M ${ox + 145} ${oy + 62} L ${ox + 145 + slvOutX} ${slvEndY} L ${ox + 130 + slvOutX} ${slvEndY + 4} L ${ox + 136} ${oy + 102}" fill="${insideFill}" fill-opacity="${fillOpacity}" stroke="${stroke}" stroke-width="1.7"/>`,
      );
      if (lace.includes('sleeves') && view !== 'inside') {
        parts.push(drawScallopedLace(ox + 45 - slvOutX, slvEndY + 2, ox + 60 - slvOutX));
        parts.push(drawScallopedLace(ox + 130 + slvOutX, slvEndY + 2, ox + 145 + slvOutX));
      }
    }

    // Collar / Lapels / Closure on front
    if (view === 'front') {
      if (details.collar === 'lapel' || garmentType === 'coat' || details.garmentForm === 'blazer') {
        parts.push(
          `<path d="M ${ox + 72} ${oy + 48} L ${ox + 95} ${oy + 102} L ${ox + 118} ${oy + 48}" fill="none" stroke="${stroke}" stroke-width="1.4"/>`,
          `<line x1="${ox + 95}" y1="${oy + 102}" x2="${ox + 95}" y2="${hemY}" stroke="${stroke}" stroke-width="1.2"/>`,
        );
      } else if (details.zipper === 'front_full') {
        parts.push(`<line x1="${ox + 95}" y1="${oy + 56}" x2="${ox + 95}" y2="${hemY}" stroke="${stroke}" stroke-width="1.5" stroke-dasharray="3 2"/>`);
      }
      if (details.buttons !== 'none') {
        const count = details.doubleBreasted ? 6 : 4;
        for (let b = 0; b < count; b++) {
          const bx = details.doubleBreasted ? ox + (b % 2 === 0 ? 87 : 103) : ox + 95;
          const by = oy + 86 + Math.floor(b / (details.doubleBreasted ? 2 : 1)) * 20;
          if (by < hemY - 12) {
            parts.push(`<circle cx="${bx}" cy="${by}" r="2.8" fill="${stroke}"/>`);
          }
        }
      }
    }

    if (lace.includes('neckline') && view !== 'inside') {
      parts.push(drawScallopedLace(ox + 64, oy + 54, ox + 126));
    }
    if (lace.includes('hem') && view !== 'inside') {
      parts.push(drawScallopedLace(ox + 54 - hemW, hemY, ox + 136 + hemW));
    }
    if (lacePatternFill) parts.push(lacePatternFill);
  }

  // INSIDE VIEW SPECIFIC CALLOUTS: Lining swatch, Inner Pocket, Neck/Side Label, Seam Finish!
  if (view === 'inside') {
    const inside = details.insideSpecs;
    // Center seam finish dashed line
    parts.push(
      `<line x1="${ox + 58}" y1="${oy + 78}" x2="${ox + 58}" y2="${oy + 158}" stroke="#6D214F" stroke-width="1.2" stroke-dasharray="4 3"/>`,
      `<line x1="${ox + 132}" y1="${oy + 78}" x2="${ox + 132}" y2="${oy + 158}" stroke="#6D214F" stroke-width="1.2" stroke-dasharray="4 3"/>`,
    );
    // Sewn Label (Бирка)
    if (inside?.labelType && inside.labelType !== 'none') {
      const labelText =
        inside.labelType === 'custom_name' && inside.labelCustomText?.trim()
          ? inside.labelCustomText.trim().slice(0, 12)
          : inside.labelType === 'care_side_only'
            ? 'CARE'
            : 'SAMMI';
      const lx = inside.labelType === 'care_side_only' ? ox + 56 : ox + 78;
      const ly = inside.labelType === 'care_side_only' ? oy + 128 : oy + 58;
      parts.push(
        `<rect x="${lx}" y="${ly}" width="34" height="14" rx="1.5" fill="#18181B" stroke="#FFFFFF" stroke-width="0.8"/>`,
        `<text x="${lx + 17}" y="${ly + 9.5}" text-anchor="middle" font-size="6.5" font-weight="700" fill="#FFFFFF" font-family="sans-serif">${escXml(labelText)}</text>`,
      );
    }
    // Inner Pocket (Внутренний карман)
    if (inside?.innerPocket && inside.innerPocket !== 'none') {
      parts.push(
        `<rect x="${ox + 64}" y="${oy + 94}" width="24" height="28" fill="#FFFFFF" fill-opacity="0.7" stroke="#6D214F" stroke-width="1.3" stroke-dasharray="2.5 1.5"/>`,
        `<line x1="${ox + 64}" y1="${oy + 99}" x2="${ox + 88}" y2="${oy + 99}" stroke="#6D214F" stroke-width="1.5"/>`,
      );
      if (inside.innerPocket === 'double_hidden') {
        parts.push(
          `<rect x="${ox + 102}" y="${oy + 94}" width="24" height="28" fill="#FFFFFF" fill-opacity="0.7" stroke="#6D214F" stroke-width="1.3" stroke-dasharray="2.5 1.5"/>`,
          `<line x1="${ox + 102}" y1="${oy + 99}" x2="${ox + 126}" y2="${oy + 99}" stroke="#6D214F" stroke-width="1.5"/>`,
        );
      }
    }
  }

  return parts.join('\n');
}

/**
 * Generates a production-grade 3-view SVG Technical Atelier Flat Sketch (Tech Pack):
 * Front View + Back View + Inside / Lining / Inner Pocket / Label View + Measurements & Materials Spec.
 */
export function generateAtelierTechSketchSvg(input: TechSketchInput): string {
  const { title, garmentType, fabric, details, placedDetails = [], measurements } = input;
  const inside = details.insideSpecs ?? {};

  const liningDesc = LINING_LABELS[inside.liningFabric ?? 'none'];
  const pocketDesc = INNER_POCKET_LABELS[inside.innerPocket ?? 'none'];
  const labelDesc =
    inside.labelType === 'custom_name' && inside.labelCustomText?.trim()
      ? `${LABEL_TYPE_LABELS.custom_name}: «${inside.labelCustomText.trim()}»`
      : LABEL_TYPE_LABELS[inside.labelType ?? 'sammi_standard'];
  const seamDesc = SEAM_FINISH_LABELS[inside.seamFinish ?? 'french_luxury'];

  const measureBits: string[] = [];
  if (measurements?.heightCm) measureBits.push(`Рост ${measurements.heightCm} см`);
  if (measurements?.chestCm) measureBits.push(`Грудь ${measurements.chestCm} см`);
  if (measurements?.waistCm) measureBits.push(`Талия ${measurements.waistCm} см`);
  if (measurements?.hipsCm) measureBits.push(`Бёдра ${measurements.hipsCm} см`);
  if (measurements?.shoulderWidthCm) measureBits.push(`Плечи ${measurements.shoulderWidthCm} см`);
  if (measurements?.sleeveLengthCm) measureBits.push(`Рукав ${measurements.sleeveLengthCm} см`);
  if (measurements?.garmentLengthCm) measureBits.push(`Длина ${measurements.garmentLengthCm} см`);

  const frontSvg = renderGarmentOutline(garmentType, details, 'front', fabric.hex, 20, 72);
  const backSvg = renderGarmentOutline(garmentType, details, 'back', fabric.hex, 240, 72);
  const insideSvg = renderGarmentOutline(garmentType, details, 'inside', fabric.hex, 460, 72);

  // Plot user-placed 3D details (buttons/bows/pockets) onto Front or Back sketch panels
  const placedMarkers = placedDetails
    .slice(0, 16)
    .map((d) => {
      const isBack = d.nz < -0.25;
      const baseX = isBack ? 240 : 20;
      const px = baseX + 95 + Math.max(-42, Math.min(42, d.x * 260));
      const py = 72 + 230 - Math.max(30, Math.min(185, (d.y - 0.35) * 165));
      const dotColor = d.colorHex && d.colorHex !== 'fabric' ? d.colorHex : '#6D214F';
      return `<g>
        <circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="4.5" fill="${escXml(dotColor)}" stroke="#FFFFFF" stroke-width="1"/>
      </g>`;
    })
    .join('\n');

  const extraSpecs = [
    details.styleName ? `Фасон: ${details.styleName}` : '',
    details.laceZones?.length ? `Кружево: ${details.laceZones.join(', ')}` : '',
    details.surfaceFinish && details.surfaceFinish !== 'standard' ? `Фактура: ${details.surfaceFinish}` : '',
    details.pattern !== 'solid' ? `Узор: ${details.pattern}` : '',
    placedDetails.length > 0 ? `Фурнитура на изделии: ${placedDetails.length} шт.` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 680 485" width="680" height="485">
  <rect width="680" height="485" fill="#FAF8F5"/>
  <rect x="10" y="10" width="660" height="465" fill="#FFFFFF" stroke="#D4D4D8" stroke-width="1"/>

  <!-- Header -->
  <rect x="10" y="10" width="660" height="48" fill="#18181B"/>
  <text x="24" y="31" font-size="11" font-weight="700" letter-spacing="2.5" fill="#F5F2EC" font-family="sans-serif">SAMMI · ТЕХНИЧЕСКИЙ ЭСКИЗ ДЛЯ АТЕЛЬЕ (TECH PACK)</text>
  <text x="24" y="47" font-size="10.5" fill="#D4D4D8" font-family="sans-serif">${escXml(title)} · ${escXml(fabric.name)} (${escXml(fabric.composition)}, ${fabric.weightGsm} gsm)</text>
  <rect x="618" y="21" width="38" height="26" fill="${escXml(fabric.hex)}" stroke="#FFFFFF" stroke-width="1.2"/>

  <!-- 3 Panels: Front / Back / Inside -->
  <rect x="20" y="68" width="200" height="278" fill="#FAF8F5" stroke="#E4E4E7" stroke-width="1"/>
  <rect x="240" y="68" width="200" height="278" fill="#FAF8F5" stroke="#E4E4E7" stroke-width="1"/>
  <rect x="460" y="68" width="200" height="278" fill="#FAF8F5" stroke="#E4E4E7" stroke-width="1"/>

  <text x="120" y="85" text-anchor="middle" font-size="9.5" font-weight="700" letter-spacing="1.2" fill="#18181B" font-family="sans-serif">ВИД СПЕРЕДИ (0°)</text>
  <text x="340" y="85" text-anchor="middle" font-size="9.5" font-weight="700" letter-spacing="1.2" fill="#18181B" font-family="sans-serif">ВИД СЗАДИ (180°)</text>
  <text x="560" y="85" text-anchor="middle" font-size="9.5" font-weight="700" letter-spacing="1.2" fill="#6D214F" font-family="sans-serif">ИЗНАНКА / ПОДКЛАДКА</text>

  ${frontSvg}
  ${backSvg}
  ${insideSvg}
  ${placedMarkers}

  <!-- Spec Footer Table -->
  <rect x="20" y="356" width="640" height="108" fill="#FAF8F5" stroke="#D4D4D8" stroke-width="1"/>
  <text x="32" y="374" font-size="9.5" font-weight="700" fill="#18181B" font-family="sans-serif">ТЕХНИЧЕСКАЯ КАРТА ИЗНАНКИ И ПОШИВА:</text>
  <text x="32" y="391" font-size="9" fill="#3F3F46" font-family="sans-serif">• Изнанка / подкладка: ${escXml(liningDesc)}${inside.liningNotes ? ` (${escXml(inside.liningNotes)})` : ''}</text>
  <text x="32" y="406" font-size="9" fill="#3F3F46" font-family="sans-serif">• Внутренние карманы: ${escXml(pocketDesc)}   |   • Швы: ${escXml(seamDesc)}</text>
  <text x="32" y="421" font-size="9" fill="#3F3F46" font-family="sans-serif">• Бирка / этикетка: ${escXml(labelDesc)}</text>
  <text x="32" y="437" font-size="9" fill="#6D214F" font-weight="600" font-family="sans-serif">• Конструкция: ${escXml(extraSpecs || 'Базовый минималистичный крой SAMMI')}</text>
  <text x="32" y="453" font-size="9" fill="#18181B" font-weight="600" font-family="sans-serif">• Мерки клиента: ${escXml(measureBits.length > 0 ? measureBits.join(' · ') : 'Уточняются при подтверждении заказа')}</text>
</svg>`;
}
