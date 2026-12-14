import type { CreateGarmentDetails, CreateGarmentType, FabricItem } from '@/features/platform/types';

export type PreviewAngle = 'front' | 'back' | 'side';

interface Props {
  garmentType: CreateGarmentType;
  fabric: FabricItem;
  details: CreateGarmentDetails;
  angle: PreviewAngle;
  aiGeneratedImageUrl?: string | null;
  showAiRender?: boolean;
  hideBadges?: boolean;
}

const REFERENCE_MODEL_BY_GARMENT: Record<CreateGarmentType, string> = {
  tshirt: '/images/garment-hoodie.jpg',
  hoodie: '/images/create-showcase.jpg',
  shirt: '/images/garment-shirt.jpg',
  trousers: '/images/hero-model.jpg',
  jeans: '/images/garment-denim.jpg',
  skirt: '/images/garment-dress.jpg',
  dress: '/images/garment-dress.jpg',
  jacket: '/images/garment-denim.jpg',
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
 * Interactive Fashion-Tech model & garment visualizer.
 * Renders the selected garment, fabric color + weave texture, and all customizable details
 * (pockets, zipper, buttons, collar, sleeves, cuffs, hood, length, fit, print text, patterns)
 * across Front / Back / Side angles on an editorial fashion figure.
 */
export function GarmentModelPreview({
  garmentType,
  fabric,
  details,
  angle,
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
  const strokeColor = lightFabric ? '#18181B' : 'rgba(255,255,255,0.42)';
  const hardwareColor = lightFabric ? '#27272A' : '#E4E4E7';
  const textInk = lightFabric ? '#141417' : '#FAF9F6';

  const fitSpread =
    details.fit === 'oversized' ? 14 : details.fit === 'relaxed' ? 7 : details.fit === 'slim' ? -6 : 0;
  const lengthOffset =
    details.length === 'cropped'
      ? -36
      : details.length === 'elongated'
        ? 44
        : details.length === 'midi'
          ? 70
          : details.length === 'maxi'
            ? 120
            : 0;

  const isSide = angle === 'side';
  const isBack = angle === 'back';
  const bottomOnly = isBottomGarment(garmentType);
  const isFullBody = garmentType === 'dress' || garmentType === 'coat';

  const bodyLeft = isSide ? 114 - fitSpread * 0.4 : 96 - fitSpread;
  const bodyRight = isSide ? 186 + fitSpread * 0.4 : 204 + fitSpread;
  const bodyTop = 104;
  const bodyBottom = isFullBody
    ? Math.min(400, 310 + lengthOffset * 0.65)
    : Math.min(315, 255 + lengthOffset * 0.55);

  const sleeveEndY =
    details.sleeves === 'short' ? 175 : details.sleeves === 'sleeveless' ? 108 : 254;
  const sleeveOuterOffset =
    details.sleeves === 'dropped' || details.fit === 'oversized' ? 54 : 42;

  const patternId = `fabric-pat-${fabric.id}-${angle}`;
  const refPhoto = REFERENCE_MODEL_BY_GARMENT[garmentType];

  return (
    <div className="relative overflow-hidden border border-gray-200 bg-[#F6F5F1]">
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
          <span className="bg-paper/95 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-ink border border-gray-200">
            {angle === 'front' ? 'Спереди' : angle === 'back' ? 'Сзади' : 'Сбоку'}
          </span>
          <span className="inline-flex items-center gap-1.5 bg-paper/95 px-2.5 py-1 text-[11px] font-medium text-gray-800 border border-gray-200">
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
        className="mx-auto block h-auto w-full max-w-[360px] py-6"
      >
        <defs>
          <linearGradient id={`${patternId}-shade`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={fabric.hex} />
            <stop offset="100%" stopColor={fabric.secondaryHex} />
          </linearGradient>

          <pattern id={patternId} width="10" height="10" patternUnits="userSpaceOnUse">
            <rect width="10" height="10" fill={`url(#${patternId}-shade)`} />
            {fabric.texturePattern === 'twill' ? (
              <path d="M-2,10 L10,-2 M0,12 L12,0" stroke={strokeColor} strokeWidth="0.9" opacity="0.25" />
            ) : fabric.texturePattern === 'linen' ? (
              <>
                <line x1="0" y1="5" x2="10" y2="5" stroke={strokeColor} strokeWidth="0.6" opacity="0.2" />
                <line x1="5" y1="0" x2="5" y2="10" stroke={strokeColor} strokeWidth="0.6" opacity="0.18" />
              </>
            ) : fabric.texturePattern === 'satin' ? (
              <rect x="0" y="0" width="10" height="4" fill="#FFFFFF" opacity="0.09" />
            ) : fabric.texturePattern === 'fleece' || fabric.texturePattern === 'boucle' ? (
              <>
                <circle cx="3" cy="3" r="0.9" fill={strokeColor} opacity="0.2" />
                <circle cx="8" cy="7" r="0.9" fill="#FFFFFF" opacity="0.16" />
              </>
            ) : null}
          </pattern>
        </defs>

        {/* Studio floor shadow */}
        <ellipse cx="150" cy="422" rx="68" ry="8" fill="#000000" opacity="0.08" />

        {/* Realistic minimalist fashion model silhouette */}
        <g opacity="0.95">
          {/* Head & neck */}
          <ellipse cx={isSide ? 152 : 150} cy="48" rx={isSide ? 16 : 18} ry="23" fill="#E6D2C2" stroke="#CDB4A1" strokeWidth="1" />
          {/* Hair cap */}
          <path
            d={
              isBack
                ? 'M131,48 C131,20 169,20 169,48 C169,62 162,72 150,72 C138,72 131,62 131,48 Z'
                : 'M132,42 C132,20 168,20 168,42 C164,31 136,31 132,42 Z'
            }
            fill="#27242A"
          />
          <rect x="142" y="69" width="16" height="24" rx="5" fill="#E0C8B6" />

          {/* Arms */}
          {!isSide ? (
            <>
              <path d="M98,112 L68,258 L80,262 L106,142 Z" fill="#E0C8B6" />
              <path d="M202,112 L232,258 L220,262 L194,142 Z" fill="#E0C8B6" />
            </>
          ) : (
            <path d="M142,116 L132,258 L146,260 L158,136 Z" fill="#D9BFA9" />
          )}

          {/* Base torso (visible if bottom-only garment) */}
          <path
            d={
              isSide
                ? 'M122,98 L178,98 L172,240 L126,240 Z'
                : 'M102,98 L198,98 L188,240 L112,240 Z'
            }
            fill={bottomOnly ? '#E8E6E1' : '#E0C8B6'}
            stroke={bottomOnly ? '#CFCBC2' : 'none'}
          />

          {/* Legs */}
          {!isSide ? (
            <>
              <path d="M114,240 L146,240 L141,412 L122,412 Z" fill="#DFC6B4" />
              <path d="M154,240 L186,240 L178,412 L159,412 Z" fill="#DFC6B4" />
            </>
          ) : (
            <path d="M130,240 L170,240 L162,412 L138,412 Z" fill="#DFC6B4" />
          )}
          {/* Minimalist footwear */}
          {!isSide ? (
            <>
              <rect x="119" y="408" width="24" height="10" rx="3" fill="#18181B" />
              <rect x="157" y="408" width="24" height="10" rx="3" fill="#18181B" />
            </>
          ) : (
            <rect x="136" y="408" width="32" height="10" rx="3" fill="#18181B" />
          )}
        </g>

        {/* GARMENT LAYER */}
        {bottomOnly ? (
          <g>
            {garmentType === 'skirt' ? (
              <path
                d={`M${112 - fitSpread * 0.4},232 L${188 + fitSpread * 0.4},232 L${198 + fitSpread}, ${Math.min(404, 345 + lengthOffset * 0.5)} L${102 - fitSpread}, ${Math.min(404, 345 + lengthOffset * 0.5)} Z`}
                fill={`url(#${patternId})`}
                stroke={strokeColor}
                strokeWidth="1.2"
              />
            ) : (
              <>
                {/* Waistband */}
                <rect
                  x={isSide ? 124 : 108 - fitSpread * 0.4}
                  y="228"
                  width={isSide ? 52 : 84 + fitSpread * 0.8}
                  height="16"
                  fill={`url(#${patternId})`}
                  stroke={strokeColor}
                  strokeWidth="1.2"
                />
                {!isSide ? (
                  <>
                    <path
                      d={`M${108 - fitSpread * 0.4},244 L150,244 L147,${Math.min(408, 396 + lengthOffset * 0.2)} L${112 - fitSpread * 0.6},${Math.min(408, 396 + lengthOffset * 0.2)} Z`}
                      fill={`url(#${patternId})`}
                      stroke={strokeColor}
                      strokeWidth="1.2"
                    />
                    <path
                      d={`M150,244 L${192 + fitSpread * 0.4},244 L${188 + fitSpread * 0.6},${Math.min(408, 396 + lengthOffset * 0.2)} L153,${Math.min(408, 396 + lengthOffset * 0.2)} Z`}
                      fill={`url(#${patternId})`}
                      stroke={strokeColor}
                      strokeWidth="1.2"
                    />
                  </>
                ) : (
                  <path
                    d={`M124,244 L176,244 L172,${Math.min(408, 396 + lengthOffset * 0.2)} L128,${Math.min(408, 396 + lengthOffset * 0.2)} Z`}
                    fill={`url(#${patternId})`}
                    stroke={strokeColor}
                    strokeWidth="1.2"
                  />
                )}
              </>
            )}

            {/* Pockets on bottoms */}
            {details.pockets !== 'none' && !isSide ? (
              <>
                <rect x="116" y="256" width="22" height="24" rx="2" fill="none" stroke={strokeColor} strokeWidth="1.2" />
                <rect x="162" y="256" width="22" height="24" rx="2" fill="none" stroke={strokeColor} strokeWidth="1.2" />
                {details.pockets === 'cargo' ? (
                  <>
                    <rect x="112" y="308" width="24" height="30" rx="2" fill={`url(#${patternId})`} stroke={strokeColor} strokeWidth="1.3" />
                    <rect x="164" y="308" width="24" height="30" rx="2" fill={`url(#${patternId})`} stroke={strokeColor} strokeWidth="1.3" />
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
                    ? 'M116,96 C116,52 184,52 184,96 L176,126 L124,126 Z'
                    : 'M120,98 C122,64 178,64 180,98 L168,112 L132,112 Z'
                }
                fill={`url(#${patternId})`}
                stroke={strokeColor}
                strokeWidth="1.3"
              />
            ) : null}

            {/* Sleeves (front/back) */}
            {!isSide && details.sleeves !== 'sleeveless' ? (
              <>
                <path
                  d={`M${bodyLeft + 4},104 L${bodyLeft - sleeveOuterOffset},${sleeveEndY} L${bodyLeft - sleeveOuterOffset + 24},${sleeveEndY + 6} L${bodyLeft + 10},156 Z`}
                  fill={`url(#${patternId})`}
                  stroke={strokeColor}
                  strokeWidth="1.2"
                />
                <path
                  d={`M${bodyRight - 4},104 L${bodyRight + sleeveOuterOffset},${sleeveEndY} L${bodyRight + sleeveOuterOffset - 24},${sleeveEndY + 6} L${bodyRight - 10},156 Z`}
                  fill={`url(#${patternId})`}
                  stroke={strokeColor}
                  strokeWidth="1.2"
                />
                {/* Cuffs */}
                {details.cuffs !== 'none' && details.sleeves !== 'short' ? (
                  <>
                    <rect
                      x={bodyLeft - sleeveOuterOffset - 1}
                      y={sleeveEndY - 8}
                      width="25"
                      height="14"
                      transform={`rotate(12 ${bodyLeft - sleeveOuterOffset} ${sleeveEndY})`}
                      fill={fabric.secondaryHex}
                      stroke={strokeColor}
                      strokeWidth="1"
                    />
                    <rect
                      x={bodyRight + sleeveOuterOffset - 24}
                      y={sleeveEndY - 8}
                      width="25"
                      height="14"
                      transform={`rotate(-12 ${bodyRight + sleeveOuterOffset} ${sleeveEndY})`}
                      fill={fabric.secondaryHex}
                      stroke={strokeColor}
                      strokeWidth="1"
                    />
                  </>
                ) : null}
              </>
            ) : null}

            {/* Main garment torso / coat / dress body */}
            <path
              d={
                garmentType === 'dress'
                  ? `M${bodyLeft + 10},${bodyTop} L${bodyRight - 10},${bodyTop} L${bodyRight - 4},185 L${bodyRight + 16},${bodyBottom} L${bodyLeft - 16},${bodyBottom} L${bodyLeft + 4},185 Z`
                  : `M${bodyLeft},${bodyTop} L${bodyRight},${bodyTop} L${bodyRight + (details.fit === 'oversized' ? 4 : -2)},${bodyBottom} L${bodyLeft - (details.fit === 'oversized' ? 4 : -2)},${bodyBottom} Z`
              }
              fill={`url(#${patternId})`}
              stroke={strokeColor}
              strokeWidth="1.3"
            />

            {/* Side sleeve overlay */}
            {isSide && details.sleeves !== 'sleeveless' ? (
              <path
                d={`M136,110 L164,110 L158,${sleeveEndY} L134,${sleeveEndY} Z`}
                fill={`url(#${patternId})`}
                stroke={strokeColor}
                strokeWidth="1.2"
              />
            ) : null}

            {/* Patterns overlay */}
            {details.pattern === 'minimal_stripe' ? (
              <g opacity="0.35">
                <line x1={bodyLeft + 8} y1="150" x2={bodyRight - 8} y2="150" stroke={hardwareColor} strokeWidth="3" />
                <line x1={bodyLeft + 8} y1="162" x2={bodyRight - 8} y2="162" stroke="#7C3AED" strokeWidth="2.5" />
              </g>
            ) : details.pattern === 'geometric' ? (
              <g opacity="0.32" stroke={hardwareColor} fill="none" strokeWidth="1.5">
                <polygon points="150,132 176,174 124,174" />
                <line x1="120" y1="184" x2="180" y2="184" stroke="#7C3AED" strokeWidth="2" />
              </g>
            ) : details.pattern === 'monogram' ? (
              <text
                x="150"
                y="164"
                textAnchor="middle"
                fill={textInk}
                opacity="0.45"
                fontSize="22"
                fontFamily="Cormorant Garamond, serif"
                letterSpacing="6"
              >
                SAMMI
              </text>
            ) : null}

            {/* Collar styles (front) */}
            {!isBack && !isSide ? (
              details.collar === 'v_neck' ? (
                <path d="M132,104 L150,132 L168,104" fill="#E0C8B6" stroke={strokeColor} strokeWidth="1.2" />
              ) : details.collar === 'lapel' ? (
                <g stroke={strokeColor} strokeWidth="1.2">
                  <polygon points="134,104 150,148 126,138" fill={fabric.secondaryHex} />
                  <polygon points="166,104 150,148 174,138" fill={fabric.secondaryHex} />
                  {/* Signature violet inner piping hint */}
                  <line x1="136" y1="106" x2="150" y2="146" stroke="#7C3AED" strokeWidth="1.6" />
                </g>
              ) : details.collar === 'classic' ? (
                <g fill={fabric.secondaryHex} stroke={strokeColor} strokeWidth="1.2">
                  <polygon points="134,100 150,116 126,118" />
                  <polygon points="166,100 150,116 174,118" />
                </g>
              ) : details.collar === 'stand' ? (
                <rect x="134" y="92" width="32" height="14" rx="2" fill={fabric.secondaryHex} stroke={strokeColor} strokeWidth="1.2" />
              ) : (
                <path d="M132,104 Q150,120 168,104" fill="none" stroke={strokeColor} strokeWidth="1.6" />
              )
            ) : null}

            {/* Zipper */}
            {!isBack && !isSide && details.zipper !== 'none' ? (
              <line
                x1="150"
                y1="108"
                x2="150"
                y2={details.zipper === 'half_zip' ? 175 : bodyBottom - 4}
                stroke={hardwareColor}
                strokeWidth="2.2"
                strokeDasharray="3 2"
              />
            ) : null}

            {/* Buttons */}
            {!isBack && !isSide && details.buttons !== 'none' && details.buttons !== 'concealed' ? (
              <g fill={details.buttons === 'metal' ? '#D4D4D8' : details.buttons === 'horn' ? '#78350F' : hardwareColor}>
                {[132, 162, 192, 222].filter((y) => y < bodyBottom - 12).map((y) => (
                  <circle key={y} cx="150" cy={y} r="3.2" stroke={strokeColor} strokeWidth="0.7" />
                ))}
              </g>
            ) : null}

            {/* Pockets */}
            {!isBack && !isSide && details.pockets !== 'none' ? (
              details.pockets === 'kangaroo' ? (
                <path
                  d={`M116,${bodyBottom - 54} L184,${bodyBottom - 54} L190,${bodyBottom - 16} L110,${bodyBottom - 16} Z`}
                  fill={fabric.secondaryHex}
                  fillOpacity="0.45"
                  stroke={strokeColor}
                  strokeWidth="1.3"
                />
              ) : details.pockets === 'patch' ? (
                <>
                  <rect x="114" y="138" width="24" height="26" rx="2" fill={fabric.secondaryHex} fillOpacity="0.35" stroke={strokeColor} strokeWidth="1.2" />
                  <rect x="162" y="138" width="24" height="26" rx="2" fill={fabric.secondaryHex} fillOpacity="0.35" stroke={strokeColor} strokeWidth="1.2" />
                </>
              ) : details.pockets === 'cargo' ? (
                <>
                  <rect x="108" y={bodyBottom - 62} width="30" height="34" rx="2" fill={fabric.secondaryHex} fillOpacity="0.45" stroke={strokeColor} strokeWidth="1.3" />
                  <rect x="162" y={bodyBottom - 62} width="30" height="34" rx="2" fill={fabric.secondaryHex} fillOpacity="0.45" stroke={strokeColor} strokeWidth="1.3" />
                </>
              ) : (
                <>
                  <line x1="112" y1={bodyBottom - 46} x2="136" y2={bodyBottom - 46} stroke={strokeColor} strokeWidth="2.2" />
                  <line x1="164" y1={bodyBottom - 46} x2="188" y2={bodyBottom - 46} stroke={strokeColor} strokeWidth="2.2" />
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
      </svg>
    </div>
  );
}
