import type { CreateGarmentDetails, CreateGarmentType, FabricItem } from '@/features/platform/types';

export type PreviewAngle = 'front' | 'back' | 'side';

interface Props {
  garmentType: CreateGarmentType;
  fabric: FabricItem;
  details: CreateGarmentDetails;
  angle: PreviewAngle;
  bodyType?: 'female' | 'male' | 'neutral';
  heightCm?: number;
  weightKg?: number;
  aiGeneratedImageUrl?: string | null;
  showAiRender?: boolean;
  hideBadges?: boolean;
}

const REFERENCE_MODEL_BY_GARMENT: Record<CreateGarmentType, string> = {
  tshirt: '/images/garment-tshirt.jpg',
  hoodie: '/images/garment-hoodie.jpg',
  shirt: '/images/garment-shirt.jpg',
  trousers: '/images/garment-trousers.jpg',
  jeans: '/images/garment-jeans.jpg',
  skirt: '/images/garment-skirt.jpg',
  dress: '/images/garment-dress.jpg',
  jacket: '/images/garment-jacket.jpg',
  coat: '/images/garment-coat.jpg',
};

function isBottomGarment(g: CreateGarmentType): boolean {
  return g === 'trousers' || g === 'jeans' || g === 'skirt';
}

function isLightHex(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return 0.299 * r + 0.587 * g + 0.114 * b > 175;
}

/**
 * Editorial 2D fashion croquis visualizer (also serves as graceful fallback when WebGL is unavailable).
 * Uses contoured anatomical cubic Bézier silhouettes and reacts live to garment type, fabric,
 * details, bodyType, heightCm, and weightKg.
 */
export function GarmentModelPreview({
  garmentType,
  fabric,
  details,
  angle,
  bodyType = 'female',
  heightCm = 168,
  weightKg = 56,
  aiGeneratedImageUrl,
  showAiRender = false,
  hideBadges = false,
}: Props) {
  if (showAiRender && aiGeneratedImageUrl) {
    return (
      <div className="relative overflow-hidden border border-gray-200 bg-paper">
        <img
          src={aiGeneratedImageUrl}
          alt="AI-визуализация дизайна на модели"
          className="aspect-[3/4] w-full object-cover"
        />
        <span className="absolute bottom-3 left-3 bg-ink/85 px-3 py-1 text-[11px] font-medium uppercase tracking-[0.14em] text-paper">
          AI Render · {fabric.shadeName}
        </span>
      </div>
    );
  }

  const lightFabric = isLightHex(fabric.hex);
  const strokeColor = lightFabric ? '#18181B' : 'rgba(255,255,255,0.45)';
  const hardwareColor = lightFabric ? '#27272A' : '#E4E4E7';
  const textInk = lightFabric ? '#141417' : '#FAF9F6';

  const bmi = weightKg / Math.pow(Math.max(1.45, heightCm / 100), 2);
  const weightDelta = Math.max(-7, Math.min(12, (bmi - 20.5) * 1.1));
  const genderSpread = bodyType === 'male' ? 6 : bodyType === 'female' ? -2 : 2;
  const heightScaleY = Math.max(0.92, Math.min(1.06, heightCm / 170));

  const fitSpread =
    (details.fit === 'oversized' ? 12 : details.fit === 'relaxed' ? 6 : details.fit === 'slim' ? -4 : 1) +
    weightDelta * 0.55;
  const lengthOffset =
    details.length === 'cropped'
      ? -34
      : details.length === 'elongated'
        ? 44
        : details.length === 'midi'
          ? 70
          : details.length === 'maxi'
            ? 112
            : 0;

  const isSide = angle === 'side';
  const isBack = angle === 'back';
  const bottomOnly = isBottomGarment(garmentType);
  const isFullBody = garmentType === 'dress' || garmentType === 'coat';

  const shoulderHalf = isSide ? 24 + fitSpread * 0.35 : 46 + genderSpread + fitSpread * 0.55;
  const waistHalf = isSide
    ? 22 + fitSpread * 0.35
    : (details.fit === 'oversized' ? 44 : details.fit === 'slim' ? 31 : 36) + weightDelta * 0.6 + (bodyType === 'male' ? 4 : 0);
  const hemHalf = isSide
    ? 26 + fitSpread * 0.4
    : (garmentType === 'dress' ? 58 : garmentType === 'coat' ? 52 : 41) + fitSpread * 0.65;

  const bodyLeft = 150 - shoulderHalf;
  const bodyRight = 150 + shoulderHalf;
  const bodyTop = 104;
  const bodyBottom = isFullBody
    ? Math.min(394, 308 + lengthOffset * 0.62)
    : Math.min(312, 248 + lengthOffset * 0.52);

  const sleeveEndY =
    details.sleeves === 'short' ? 172 : details.sleeves === 'sleeveless' ? 112 : 246;
  const sleeveOuterOffset =
    details.sleeves === 'dropped' || details.fit === 'oversized' ? 36 : 28;

  const patternId = `fabric-pat-${fabric.id}-${angle}`;
  const refPhoto = REFERENCE_MODEL_BY_GARMENT[garmentType];

  // Smooth contoured cubic Bézier torso/coat/dress path (never a sharp rectangle)
  const midY = bodyTop + (bodyBottom - bodyTop) * 0.42;
  const torsoPath = isSide
    ? `M${150 - shoulderHalf * 0.85},${bodyTop + 4} Q150,${bodyTop - 2} ${150 + shoulderHalf * 0.85},${bodyTop + 4} C${150 + shoulderHalf},${midY} ${150 + hemHalf},${bodyBottom - 26} ${150 + hemHalf},${bodyBottom} Q150,${bodyBottom + 5} ${150 - hemHalf},${bodyBottom} C${150 - hemHalf},${bodyBottom - 26} ${150 - shoulderHalf},${midY} ${150 - shoulderHalf * 0.85},${bodyTop + 4} Z`
    : `M133,${bodyTop - 4} Q150,${bodyTop + 2} 167,${bodyTop - 4} C${150 + shoulderHalf * 0.72},${bodyTop - 1} ${bodyRight - 4},${bodyTop + 4} ${bodyRight},${bodyTop + 14} C${bodyRight - 2},${midY - 12} ${150 + waistHalf},${midY + 6} ${150 + waistHalf},${midY + 18} C${150 + waistHalf + 4},${midY + 46} ${150 + hemHalf},${bodyBottom - 28} ${150 + hemHalf},${bodyBottom} Q150,${bodyBottom + 6} ${150 - hemHalf},${bodyBottom} C${150 - hemHalf},${bodyBottom - 28} ${150 - waistHalf - 4},${midY + 46} ${150 - waistHalf},${midY + 18} C${150 - waistHalf},${midY + 6} ${bodyLeft + 2},${midY - 12} ${bodyLeft},${bodyTop + 14} C${bodyLeft + 4},${bodyTop + 4} ${150 - shoulderHalf * 0.72},${bodyTop - 1} 133,${bodyTop - 4} Z`;

  return (
    <div className="relative overflow-hidden border border-gray-200 bg-gradient-to-b from-[#FAF9F6] via-[#F5F4F0] to-[#EAE7E0]">
      {/* Subtle studio mood thumbnail in top-right corner */}
      <div className="absolute right-3 top-3 z-10 hidden w-16 overflow-hidden border border-gray-200 bg-paper shadow-sm sm:block">
        <img
          src={refPhoto}
          alt="Референс силуэта"
          className="aspect-[3/4] w-full object-cover opacity-90"
        />
      </div>

      {/* Angle & fabric pill */}
      {!hideBadges ? (
        <div className="absolute left-3 top-3 z-10 flex flex-wrap items-center gap-2">
          <span className="border border-gray-200 bg-paper/95 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-ink">
            {angle === 'front' ? 'Спереди' : angle === 'back' ? 'Сзади' : 'Сбоку'}
          </span>
          <span className="inline-flex items-center gap-1.5 border border-gray-200 bg-paper/95 px-2.5 py-1 text-[11px] font-medium text-gray-800">
            <span
              className="h-2.5 w-2.5 rounded-full border border-gray-300"
              style={{ backgroundColor: fabric.hex }}
            />
            {fabric.materialType} · {fabric.shadeName}
          </span>
        </div>
      ) : null}

      <svg
        viewBox="0 0 300 440"
        role="img"
        aria-label={`Превью изделия: ${garmentType}, ткань ${fabric.name}, ракурс ${angle}`}
        className="mx-auto block h-auto w-full max-w-[350px] py-4"
      >
        <defs>
          <linearGradient id={`${patternId}-shade`} x1="0" y1="0" x2="1" y2="0.8">
            <stop offset="0%" stopColor={fabric.hex} />
            <stop offset="55%" stopColor={fabric.hex} />
            <stop offset="100%" stopColor={fabric.secondaryHex} />
          </linearGradient>

          <linearGradient id={`${patternId}-drape`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#000000" stopOpacity="0.16" />
            <stop offset="28%" stopColor="#FFFFFF" stopOpacity="0.09" />
            <stop offset="55%" stopColor="#000000" stopOpacity="0.02" />
            <stop offset="82%" stopColor="#FFFFFF" stopOpacity="0.06" />
            <stop offset="100%" stopColor="#000000" stopOpacity="0.18" />
          </linearGradient>

          <linearGradient id={`${patternId}-body`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#CFCBC4" />
            <stop offset="45%" stopColor="#E5E2DC" />
            <stop offset="100%" stopColor="#C4C0B8" />
          </linearGradient>

          <pattern id={patternId} width="10" height="10" patternUnits="userSpaceOnUse">
            <rect width="10" height="10" fill={`url(#${patternId}-shade)`} />
            {fabric.texturePattern === 'twill' ? (
              <path d="M-2,10 L10,-2 M0,12 L12,0" stroke={strokeColor} strokeWidth="0.9" opacity="0.22" />
            ) : fabric.texturePattern === 'linen' ? (
              <>
                <line x1="0" y1="5" x2="10" y2="5" stroke={strokeColor} strokeWidth="0.6" opacity="0.18" />
                <line x1="5" y1="0" x2="5" y2="10" stroke={strokeColor} strokeWidth="0.6" opacity="0.16" />
              </>
            ) : fabric.texturePattern === 'satin' ? (
              <rect x="0" y="0" width="10" height="4" fill="#FFFFFF" opacity="0.10" />
            ) : fabric.texturePattern === 'fleece' || fabric.texturePattern === 'boucle' ? (
              <>
                <circle cx="3" cy="3" r="0.9" fill={strokeColor} opacity="0.18" />
                <circle cx="8" cy="7" r="0.9" fill="#FFFFFF" opacity="0.14" />
              </>
            ) : null}
          </pattern>
        </defs>

        {/* Studio floor shadow */}
        <ellipse cx="150" cy="422" rx="64" ry="8" fill="#18181B" opacity="0.11" />

        <g transform={`translate(150, 420) scale(1, ${heightScaleY.toFixed(3)}) translate(-150, -420)`}>
          {/* Sculpted anatomical fashion figure */}
          <g>
            {/* Head */}
            <path
              d={
                isSide
                  ? 'M140,28 C154,24 166,34 166,48 C166,61 158,72 148,72 C139,72 135,62 136,48 C136,36 135,30 140,28 Z'
                  : 'M150,24 C162,24 168,35 167,48 C166,62 159,72 150,72 C141,72 134,62 133,48 C132,35 138,24 150,24 Z'
              }
              fill={`url(#${patternId}-body)`}
              stroke="#B5B0A8"
              strokeWidth="0.9"
            />
            {/* Neck */}
            <path d="M142,70 L158,70 L161,99 L139,99 Z" fill={`url(#${patternId}-body)`} />

            {/* Sculpted arms */}
            {!isSide ? (
              <>
                <path
                  d={`M${bodyLeft + 6},110 C${bodyLeft - 8},142 ${bodyLeft - 18},198 ${bodyLeft - 24},252 C${bodyLeft - 24},261 ${bodyLeft - 14},262 ${bodyLeft - 12},252 C${bodyLeft - 6},206 ${bodyLeft + 2},162 ${bodyLeft + 12},134 Z`}
                  fill={`url(#${patternId}-body)`}
                />
                <path
                  d={`M${bodyRight - 6},110 C${bodyRight + 8},142 ${bodyRight + 18},198 ${bodyRight + 24},252 C${bodyRight + 24},261 ${bodyRight + 14},262 ${bodyRight + 12},252 C${bodyRight + 6},206 ${bodyRight - 2},162 ${bodyRight - 12},134 Z`}
                  fill={`url(#${patternId}-body)`}
                />
              </>
            ) : (
              <path
                d="M142,114 C138,162 134,210 136,254 C138,262 148,262 149,254 C150,210 154,162 157,124 Z"
                fill={`url(#${patternId}-body)`}
              />
            )}

            {/* Base anatomical torso (visible when bottom-only garment) */}
            <path
              d={
                isSide
                  ? 'M132,99 C152,96 168,108 168,142 C168,176 160,204 166,238 L134,238 C130,204 134,172 130,140 Z'
                  : `M138,98 C122,102 108,106 ${bodyLeft + 6},114 C${bodyLeft + 10},152 122,178 122,196 C122,216 114,228 114,242 L186,242 C186,228 178,216 178,196 C178,178 190,152 ${bodyRight - 6},114 C192,106 178,102 162,98 Z`
              }
              fill={bottomOnly ? '#E6E4DF' : `url(#${patternId}-body)`}
              stroke={bottomOnly ? '#C9C5BD' : 'none'}
            />

            {/* Sculpted legs */}
            {!isSide ? (
              <>
                <path
                  d="M118,238 L146,238 C146,294 142,354 138,412 L126,412 C122,354 116,294 118,238 Z"
                  fill={`url(#${patternId}-body)`}
                />
                <path
                  d="M154,238 L182,238 C184,294 178,354 174,412 L162,412 C158,354 154,294 154,238 Z"
                  fill={`url(#${patternId}-body)`}
                />
              </>
            ) : (
              <path
                d="M134,238 L166,238 C164,296 160,356 156,412 L142,412 C138,356 134,296 134,238 Z"
                fill={`url(#${patternId}-body)`}
              />
            )}

            {/* Minimalist studio footwear */}
            {!isSide ? (
              <>
                <path d="M123,410 C123,406 141,406 141,410 L142,418 L121,418 Z" fill="#27272A" />
                <path d="M159,410 C159,406 177,406 177,410 L179,418 L158,418 Z" fill="#27272A" />
              </>
            ) : (
              <path d="M140,410 C140,406 168,408 172,415 L172,418 L138,418 Z" fill="#27272A" />
            )}
          </g>

          {/* GARMENT LAYER */}
          {bottomOnly ? (
            <g>
              {garmentType === 'skirt' ? (
                <>
                  <path
                    d={`M${116 - fitSpread * 0.3},232 Q150,236 ${184 + fitSpread * 0.3},232 C${192 + fitSpread * 0.7},278 ${198 + fitSpread},${Math.min(402, 345 + lengthOffset * 0.5)} ${198 + fitSpread},${Math.min(402, 345 + lengthOffset * 0.5)} Q150,${Math.min(408, 351 + lengthOffset * 0.5)} ${102 - fitSpread},${Math.min(402, 345 + lengthOffset * 0.5)} C${102 - fitSpread},${Math.min(402, 345 + lengthOffset * 0.5)} ${108 - fitSpread * 0.7},278 ${116 - fitSpread * 0.3},232 Z`}
                    fill={`url(#${patternId})`}
                    stroke={strokeColor}
                    strokeWidth="1.2"
                  />
                  <path
                    d={`M${116 - fitSpread * 0.3},232 Q150,236 ${184 + fitSpread * 0.3},232 C${192 + fitSpread * 0.7},278 ${198 + fitSpread},${Math.min(402, 345 + lengthOffset * 0.5)} ${198 + fitSpread},${Math.min(402, 345 + lengthOffset * 0.5)} Q150,${Math.min(408, 351 + lengthOffset * 0.5)} ${102 - fitSpread},${Math.min(402, 345 + lengthOffset * 0.5)} Z`}
                    fill={`url(#${patternId}-drape)`}
                  />
                </>
              ) : (
                <>
                  <rect
                    x={isSide ? 128 : 114 - fitSpread * 0.35}
                    y="228"
                    width={isSide ? 44 : 72 + fitSpread * 0.7}
                    height="15"
                    rx="2"
                    fill={`url(#${patternId})`}
                    stroke={strokeColor}
                    strokeWidth="1.2"
                  />
                  {!isSide ? (
                    <>
                      <path
                        d={`M${114 - fitSpread * 0.35},243 L150,243 L147,${Math.min(406, 396 + lengthOffset * 0.18)} L${116 - fitSpread * 0.5},${Math.min(406, 396 + lengthOffset * 0.18)} Z`}
                        fill={`url(#${patternId})`}
                        stroke={strokeColor}
                        strokeWidth="1.2"
                      />
                      <path
                        d={`M150,243 L${186 + fitSpread * 0.35},243 L${184 + fitSpread * 0.5},${Math.min(406, 396 + lengthOffset * 0.18)} L153,${Math.min(406, 396 + lengthOffset * 0.18)} Z`}
                        fill={`url(#${patternId})`}
                        stroke={strokeColor}
                        strokeWidth="1.2"
                      />
                    </>
                  ) : (
                    <path
                      d={`M128,243 L172,243 L168,${Math.min(406, 396 + lengthOffset * 0.18)} L132,${Math.min(406, 396 + lengthOffset * 0.18)} Z`}
                      fill={`url(#${patternId})`}
                      stroke={strokeColor}
                      strokeWidth="1.2"
                    />
                  )}
                </>
              )}

              {details.pockets !== 'none' && !isSide ? (
                <>
                  <rect x="120" y="256" width="20" height="22" rx="3" fill="none" stroke={strokeColor} strokeWidth="1.1" />
                  <rect x="160" y="256" width="20" height="22" rx="3" fill="none" stroke={strokeColor} strokeWidth="1.1" />
                  {details.pockets === 'cargo' ? (
                    <>
                      <rect x="116" y="308" width="22" height="28" rx="2" fill={`url(#${patternId})`} stroke={strokeColor} strokeWidth="1.2" />
                      <rect x="162" y="308" width="22" height="28" rx="2" fill={`url(#${patternId})`} stroke={strokeColor} strokeWidth="1.2" />
                    </>
                  ) : null}
                </>
              ) : null}
            </g>
          ) : (
            <g>
              {/* Hood behind / over neck */}
              {details.hood || details.collar === 'hood' ? (
                <path
                  d={
                    isBack
                      ? 'M122,98 C122,56 178,56 178,98 L170,124 L130,124 Z'
                      : 'M124,100 C126,68 174,68 176,100 L166,112 L134,112 Z'
                  }
                  fill={`url(#${patternId})`}
                  stroke={strokeColor}
                  strokeWidth="1.2"
                />
              ) : null}

              {/* Contoured sleeves */}
              {!isSide && details.sleeves !== 'sleeveless' ? (
                <>
                  <path
                    d={`M${bodyLeft + 4},${bodyTop + 12} C${bodyLeft - 10},${bodyTop + 42} ${bodyLeft - sleeveOuterOffset + 2},${sleeveEndY - 36} ${bodyLeft - sleeveOuterOffset},${sleeveEndY} L${bodyLeft - sleeveOuterOffset + 20},${sleeveEndY + 5} C${bodyLeft - 6},${bodyTop + 86} ${bodyLeft + 4},${bodyTop + 56} ${bodyLeft + 10},${bodyTop + 46} Z`}
                    fill={`url(#${patternId})`}
                    stroke={strokeColor}
                    strokeWidth="1.1"
                  />
                  <path
                    d={`M${bodyRight - 4},${bodyTop + 12} C${bodyRight + 10},${bodyTop + 42} ${bodyRight + sleeveOuterOffset - 2},${sleeveEndY - 36} ${bodyRight + sleeveOuterOffset},${sleeveEndY} L${bodyRight + sleeveOuterOffset - 20},${sleeveEndY + 5} C${bodyRight + 6},${bodyTop + 86} ${bodyRight - 4},${bodyTop + 56} ${bodyRight - 10},${bodyTop + 46} Z`}
                    fill={`url(#${patternId})`}
                    stroke={strokeColor}
                    strokeWidth="1.1"
                  />
                  {details.cuffs !== 'none' && details.sleeves !== 'short' ? (
                    <>
                      <rect
                        x={bodyLeft - sleeveOuterOffset - 1}
                        y={sleeveEndY - 7}
                        width="21"
                        height="12"
                        rx="2"
                        transform={`rotate(10 ${bodyLeft - sleeveOuterOffset} ${sleeveEndY})`}
                        fill={fabric.secondaryHex}
                        stroke={strokeColor}
                        strokeWidth="1"
                      />
                      <rect
                        x={bodyRight + sleeveOuterOffset - 20}
                        y={sleeveEndY - 7}
                        width="21"
                        height="12"
                        rx="2"
                        transform={`rotate(-10 ${bodyRight + sleeveOuterOffset} ${sleeveEndY})`}
                        fill={fabric.secondaryHex}
                        stroke={strokeColor}
                        strokeWidth="1"
                      />
                    </>
                  ) : null}
                </>
              ) : null}

              {/* Contoured main garment body + soft 3D drapery shading */}
              <path d={torsoPath} fill={`url(#${patternId})`} stroke={strokeColor} strokeWidth="1.2" />
              <path d={torsoPath} fill={`url(#${patternId}-drape)`} />

              {/* Side sleeve overlay */}
              {isSide && details.sleeves !== 'sleeveless' ? (
                <path
                  d={`M138,112 C136,158 134,204 136,${sleeveEndY} L156,${sleeveEndY} C158,204 160,158 160,112 Z`}
                  fill={`url(#${patternId})`}
                  stroke={strokeColor}
                  strokeWidth="1.1"
                />
              ) : null}

              {/* Patterns */}
              {details.pattern === 'minimal_stripe' ? (
                <g opacity="0.35">
                  <line x1={150 - waistHalf + 6} y1="150" x2={150 + waistHalf - 6} y2="150" stroke={hardwareColor} strokeWidth="3" />
                  <line x1={150 - waistHalf + 6} y1="162" x2={150 + waistHalf - 6} y2="162" stroke="#7C3AED" strokeWidth="2.5" />
                </g>
              ) : details.pattern === 'geometric' ? (
                <g opacity="0.32" stroke={hardwareColor} fill="none" strokeWidth="1.5">
                  <polygon points="150,132 174,172 126,172" />
                  <line x1="122" y1="182" x2="178" y2="182" stroke="#7C3AED" strokeWidth="2" />
                </g>
              ) : details.pattern === 'monogram' ? (
                <text
                  x="150"
                  y="164"
                  textAnchor="middle"
                  fill={textInk}
                  opacity="0.45"
                  fontSize="20"
                  fontFamily="Cormorant Garamond, serif"
                  letterSpacing="5"
                >
                  SAMMI
                </text>
              ) : null}

              {/* Collar / Lapels */}
              {!isBack && !isSide ? (
                details.collar === 'v_neck' ? (
                  <path d="M134,102 L150,132 L166,102" fill="#E5E2DC" stroke={strokeColor} strokeWidth="1.2" />
                ) : details.collar === 'lapel' ? (
                  <g stroke={strokeColor} strokeWidth="1.1">
                    <polygon points="135,102 150,148 128,136" fill={fabric.secondaryHex} />
                    <polygon points="165,102 150,148 172,136" fill={fabric.secondaryHex} />
                    <line x1="137" y1="104" x2="150" y2="146" stroke="#7C3AED" strokeWidth="1.5" />
                  </g>
                ) : details.collar === 'classic' ? (
                  <g fill={fabric.secondaryHex} stroke={strokeColor} strokeWidth="1.1">
                    <polygon points="135,99 150,115 128,117" />
                    <polygon points="165,99 150,115 172,117" />
                  </g>
                ) : details.collar === 'stand' ? (
                  <rect x="135" y="91" width="30" height="13" rx="3" fill={fabric.secondaryHex} stroke={strokeColor} strokeWidth="1.1" />
                ) : (
                  <path d="M134,102 Q150,118 166,102" fill="none" stroke={strokeColor} strokeWidth="1.5" />
                )
              ) : null}

              {/* Zipper */}
              {!isBack && !isSide && details.zipper !== 'none' ? (
                <line
                  x1="150"
                  y1="108"
                  x2="150"
                  y2={details.zipper === 'half_zip' ? 174 : bodyBottom - 4}
                  stroke={hardwareColor}
                  strokeWidth="2.1"
                  strokeDasharray="3 2"
                />
              ) : null}

              {/* Buttons */}
              {!isBack && !isSide && details.buttons !== 'none' && details.buttons !== 'concealed' ? (
                <g fill={details.buttons === 'metal' ? '#D4D4D8' : details.buttons === 'horn' ? '#78350F' : hardwareColor}>
                  {[134, 164, 194, 224].filter((y) => y < bodyBottom - 14).map((y) => (
                    <circle key={y} cx="150" cy={y} r="3" stroke={strokeColor} strokeWidth="0.7" />
                  ))}
                </g>
              ) : null}

              {/* Pockets */}
              {!isBack && !isSide && details.pockets !== 'none' ? (
                details.pockets === 'kangaroo' ? (
                  <path
                    d={`M120,${bodyBottom - 54} L180,${bodyBottom - 54} L185,${bodyBottom - 16} L115,${bodyBottom - 16} Z`}
                    fill={fabric.secondaryHex}
                    fillOpacity="0.45"
                    stroke={strokeColor}
                    strokeWidth="1.2"
                  />
                ) : details.pockets === 'patch' ? (
                  <>
                    <rect x="118" y="138" width="22" height="24" rx="3" fill={fabric.secondaryHex} fillOpacity="0.35" stroke={strokeColor} strokeWidth="1.1" />
                    <rect x="160" y="138" width="22" height="24" rx="3" fill={fabric.secondaryHex} fillOpacity="0.35" stroke={strokeColor} strokeWidth="1.1" />
                  </>
                ) : details.pockets === 'cargo' ? (
                  <>
                    <rect x="112" y={bodyBottom - 62} width="28" height="32" rx="3" fill={fabric.secondaryHex} fillOpacity="0.45" stroke={strokeColor} strokeWidth="1.2" />
                    <rect x="160" y={bodyBottom - 62} width="28" height="32" rx="3" fill={fabric.secondaryHex} fillOpacity="0.45" stroke={strokeColor} strokeWidth="1.2" />
                  </>
                ) : (
                  <>
                    <line x1="114" y1={bodyBottom - 48} x2="136" y2={bodyBottom - 48} stroke={strokeColor} strokeWidth="2.1" />
                    <line x1="164" y1={bodyBottom - 48} x2="186" y2={bodyBottom - 48} stroke={strokeColor} strokeWidth="2.1" />
                  </>
                )
              ) : null}

              {/* Custom print / text */}
              {details.printText.trim() !== '' && !isSide ? (
                <text
                  x="150"
                  y={isBack ? 172 : 162}
                  textAnchor="middle"
                  fill={textInk}
                  fontSize="13"
                  fontWeight="600"
                  letterSpacing="1.6"
                >
                  {details.printText.trim().slice(0, 22)}
                </text>
              ) : null}

              {/* Back center seam */}
              {isBack ? (
                <line x1="150" y1={bodyTop + 6} x2="150" y2={bodyBottom - 6} stroke={strokeColor} strokeWidth="1" strokeDasharray="4 4" opacity="0.55" />
              ) : null}
            </g>
          )}
        </g>
      </svg>
    </div>
  );
}
