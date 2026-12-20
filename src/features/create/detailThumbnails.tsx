import type { PlacedDetailKind } from '@/features/platform/types';

function adjustHex(hex: string, factor: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const r = Math.min(255, Math.max(0, Math.round(parseInt(clean.slice(0, 2), 16) * factor)));
  const g = Math.min(255, Math.max(0, Math.round(parseInt(clean.slice(2, 4), 16) * factor)));
  const b = Math.min(255, Math.max(0, Math.round(parseInt(clean.slice(4, 6), 16) * factor)));
  return `rgb(${r},${g},${b})`;
}

function isDark(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return 0.299 * r + 0.587 * g + 0.114 * b < 115;
}

/**
 * Renders a crisp studio-lit macro product thumbnail for every 3D fashion detail (ZERO emojis).
 * Dynamically reflects the user's currently selected detail color (or garment fabric color).
 */
export function DetailStudioThumbnail({ kind, colorHex }: { kind: PlacedDetailKind; colorHex: string }) {
  const base = colorHex.startsWith('#') ? colorHex : '#27272A';
  const hi = adjustHex(base, 1.38);
  const mid = base;
  const lo = adjustHex(base, 0.62);
  const deep = adjustHex(base, 0.38);
  const stitch = isDark(base) ? 'rgba(255,255,255,0.55)' : 'rgba(20,20,24,0.45)';
  const holeFill = isDark(base) ? '#09090B' : '#3F3F46';
  const gid = `det-${kind}-${base.replace(/[^a-z0-9]/gi, '')}`;

  return (
    <svg
      viewBox="0 0 64 64"
      className="h-11 w-11 shrink-0 rounded-sm bg-gradient-to-br from-[#FAF9F6] to-[#EAE7DF] p-0.5 shadow-inner"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={`${gid}-rad`} cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor={hi} />
          <stop offset="55%" stopColor={mid} />
          <stop offset="100%" stopColor={lo} />
        </radialGradient>
        <linearGradient id={`${gid}-lin`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={hi} />
          <stop offset="50%" stopColor={mid} />
          <stop offset="100%" stopColor={lo} />
        </linearGradient>
        <filter id={`${gid}-sh`} x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="2" stdDeviation="2" floodColor="#111114" floodOpacity="0.22" />
        </filter>
      </defs>

      <g filter={`url(#${gid}-sh)`}>
        {/* BUTTONS (12 realistic product macros) */}
        {kind === 'button_classic' || kind === 'button_pearl' || kind === 'button_gold' ? (
          <>
            <circle cx="32" cy="32" r="21" fill={`url(#${gid}-rad)`} stroke={lo} strokeWidth="1.2" />
            <circle cx="32" cy="32" r="16.5" fill="none" stroke={hi} strokeWidth="1.4" opacity="0.7" />
            {kind === 'button_pearl' ? (
              <ellipse cx="25" cy="24" rx="7" ry="4" fill="#FFFFFF" opacity="0.55" transform="rotate(-25 25 24)" />
            ) : null}
            <circle cx="27.5" cy="27.5" r="2.2" fill={holeFill} />
            <circle cx="36.5" cy="27.5" r="2.2" fill={holeFill} />
            <circle cx="27.5" cy="36.5" r="2.2" fill={holeFill} />
            <circle cx="36.5" cy="36.5" r="2.2" fill={holeFill} />
            <path d="M27.5 27.5 L36.5 36.5 M36.5 27.5 L27.5 36.5" stroke={stitch} strokeWidth="1.1" />
          </>
        ) : kind === 'button_wood' ? (
          <>
            <circle cx="32" cy="32" r="21" fill={`url(#${gid}-rad)`} stroke={deep} strokeWidth="1.3" />
            <path d="M14 25 Q32 21 50 26 M13 33 Q32 30 51 35 M16 41 Q32 38 48 42" fill="none" stroke={deep} strokeWidth="1.1" opacity="0.45" />
            <circle cx="32" cy="32" r="16" fill="none" stroke={hi} strokeWidth="0.9" opacity="0.4" />
            <circle cx="27.5" cy="27.5" r="2.1" fill={deep} />
            <circle cx="36.5" cy="27.5" r="2.1" fill={deep} />
            <circle cx="27.5" cy="36.5" r="2.1" fill={deep} />
            <circle cx="36.5" cy="36.5" r="2.1" fill={deep} />
          </>
        ) : kind === 'button_square' ? (
          <>
            <rect x="12" y="12" width="40" height="40" rx="6" fill={`url(#${gid}-lin)`} stroke={lo} strokeWidth="1.4" />
            <rect x="16.5" y="16.5" width="31" height="31" rx="3.5" fill="none" stroke={hi} strokeWidth="1.1" opacity="0.65" />
            <circle cx="27" cy="27" r="2.1" fill={holeFill} />
            <circle cx="37" cy="27" r="2.1" fill={holeFill} />
            <circle cx="27" cy="37" r="2.1" fill={holeFill} />
            <circle cx="37" cy="37" r="2.1" fill={holeFill} />
          </>
        ) : kind === 'button_diamond' ? (
          <>
            <polygon points="32,8 56,32 32,56 8,32" fill={`url(#${gid}-lin)`} stroke={lo} strokeWidth="1.4" />
            <polygon points="32,14 50,32 32,50 14,32" fill="none" stroke={hi} strokeWidth="1.2" opacity="0.7" />
            <circle cx="32" cy="26.5" r="2.1" fill={holeFill} />
            <circle cx="32" cy="37.5" r="2.1" fill={holeFill} />
          </>
        ) : kind === 'button_oval' ? (
          <>
            <ellipse cx="32" cy="32" rx="15" ry="23" fill={`url(#${gid}-rad)`} stroke={lo} strokeWidth="1.4" />
            <ellipse cx="32" cy="32" rx="11.5" ry="19" fill="none" stroke={hi} strokeWidth="1.1" opacity="0.65" />
            <circle cx="32" cy="26" r="2.1" fill={holeFill} />
            <circle cx="32" cy="38" r="2.1" fill={holeFill} />
          </>
        ) : kind === 'button_hex' ? (
          <>
            <polygon points="32,9 52,20.5 52,43.5 32,55 12,43.5 12,20.5" fill={`url(#${gid}-lin)`} stroke={lo} strokeWidth="1.4" />
            <polygon points="32,14 47.5,23 47.5,41 32,50 16.5,41 16.5,23" fill="none" stroke={hi} strokeWidth="1.1" opacity="0.6" />
            <circle cx="27" cy="32" r="2.1" fill={holeFill} />
            <circle cx="37" cy="32" r="2.1" fill={holeFill} />
          </>
        ) : kind === 'button_flower' ? (
          <>
            {[0, 72, 144, 216, 288].map((deg) => (
              <circle
                key={deg}
                cx={32 + Math.cos(((deg - 90) * Math.PI) / 180) * 11.5}
                cy={32 + Math.sin(((deg - 90) * Math.PI) / 180) * 11.5}
                r="10"
                fill={`url(#${gid}-rad)`}
                stroke={lo}
                strokeWidth="0.9"
              />
            ))}
            <circle cx="32" cy="32" r="7" fill={hi} stroke={lo} strokeWidth="1" />
            <circle cx="30" cy="32" r="1.4" fill={holeFill} />
            <circle cx="34" cy="32" r="1.4" fill={holeFill} />
          </>
        ) : kind === 'button_heart' ? (
          <>
            <path
              d="M32 51 C16 40 10 30 14 21 C17 14 26 14 32 21 C38 14 47 14 50 21 C54 30 48 40 32 51 Z"
              fill={`url(#${gid}-rad)`}
              stroke={lo}
              strokeWidth="1.3"
            />
            <ellipse cx="23" cy="22" rx="4.5" ry="2.2" fill="#FFFFFF" opacity="0.4" transform="rotate(-30 23 22)" />
            <circle cx="29" cy="32" r="1.7" fill={holeFill} />
            <circle cx="35" cy="32" r="1.7" fill={holeFill} />
          </>
        ) : kind === 'toggle_horn' ? (
          <>
            <rect x="8" y="25" width="13" height="14" rx="2.5" fill="#27272A" stroke="#111114" strokeWidth="1" />
            <path d="M18 32 Q26 24 34 32 Q26 40 18 32" fill="none" stroke="#3F3F46" strokeWidth="2.8" />
            <path d="M27 25 L54 29 Q58 32 54 35 L27 39 Q23 32 27 25 Z" fill={`url(#${gid}-lin)`} stroke={deep} strokeWidth="1.2" />
          </>
        ) : kind === 'snap_button' ? (
          <>
            <circle cx="32" cy="32" r="19" fill={`url(#${gid}-rad)`} stroke={lo} strokeWidth="1.5" />
            <circle cx="32" cy="32" r="12" fill="none" stroke={deep} strokeWidth="1.5" opacity="0.55" />
            <circle cx="32" cy="32" r="5" fill={hi} stroke={lo} strokeWidth="1" />
          </>
        ) : /* BOWS (6 distinct couture styles) */ kind === 'bow_ribbon' ? (
          <>
            <path d="M30 34 L20 55 L26 52 L31 36 Z" fill={lo} />
            <path d="M34 34 L44 55 L38 52 L33 36 Z" fill={lo} />
            <path d="M31 30 C16 14 7 22 10 32 C12 40 22 39 31 33 Z" fill={`url(#${gid}-lin)`} stroke={lo} strokeWidth="1" />
            <path d="M33 30 C48 14 57 22 54 32 C52 40 42 39 33 33 Z" fill={`url(#${gid}-lin)`} stroke={lo} strokeWidth="1" />
            <rect x="27.5" y="26.5" width="9" height="10" rx="3.5" fill={hi} stroke={lo} strokeWidth="1" />
          </>
        ) : kind === 'bow_butterfly' ? (
          <>
            <path d="M29 36 L17 57 L24 53 L31 38 Z" fill={lo} />
            <path d="M35 36 L47 57 L40 53 L33 38 Z" fill={lo} />
            <path d="M31 30 C13 7 4 17 6 33 C8 46 21 44 31 34 Z" fill={`url(#${gid}-rad)`} stroke={lo} strokeWidth="1.1" />
            <path d="M33 30 C51 7 60 17 58 33 C56 46 43 44 33 34 Z" fill={`url(#${gid}-rad)`} stroke={lo} strokeWidth="1.1" />
            <path d="M14 27 Q22 29 29 31 M50 27 Q42 29 35 31" stroke={deep} strokeWidth="1.1" opacity="0.35" />
            <ellipse cx="32" cy="32" rx="6" ry="7" fill={hi} stroke={lo} strokeWidth="1" />
          </>
        ) : kind === 'bow_minimal' ? (
          <>
            <path d="M31 28 C20 19 13 24 16 30 C19 35 26 32 31 29" fill="none" stroke={mid} strokeWidth="3.2" strokeLinecap="round" />
            <path d="M33 28 C44 19 51 24 48 30 C45 35 38 32 33 29" fill="none" stroke={mid} strokeWidth="3.2" strokeLinecap="round" />
            <path d="M31 30 Q25 43 21 56 M33 30 Q39 43 43 56" fill="none" stroke={mid} strokeWidth="2.8" strokeLinecap="round" />
            <circle cx="32" cy="29" r="3.5" fill={lo} />
          </>
        ) : kind === 'bow_double' ? (
          <>
            <path d="M31 32 C12 19 6 28 9 38 C12 45 24 42 31 35 Z" fill={lo} />
            <path d="M33 32 C52 19 58 28 55 38 C52 45 40 42 33 35 Z" fill={lo} />
            <path d="M31 29 C16 12 9 18 12 28 C14 35 23 35 31 31 Z" fill={`url(#${gid}-lin)`} stroke={deep} strokeWidth="0.9" />
            <path d="M33 29 C48 12 55 18 52 28 C50 35 41 35 33 31 Z" fill={`url(#${gid}-lin)`} stroke={deep} strokeWidth="0.9" />
            <path d="M29 35 L21 56 L27 53 L32 37 Z M35 35 L43 56 L37 53 L32 37 Z" fill={deep} />
            <rect x="27" y="25" width="10" height="10" rx="3" fill={hi} stroke={lo} strokeWidth="1" />
          </>
        ) : kind === 'bow_long_tails' ? (
          <>
            <path d="M28 28 L19 60 L26 57 L31 30 Z" fill={`url(#${gid}-lin)`} stroke={lo} strokeWidth="0.9" />
            <path d="M36 28 L45 60 L38 57 L33 30 Z" fill={`url(#${gid}-lin)`} stroke={lo} strokeWidth="0.9" />
            <path d="M31 24 C17 11 10 17 12 25 C14 31 22 31 31 26 Z" fill={`url(#${gid}-rad)`} stroke={lo} strokeWidth="1" />
            <path d="M33 24 C47 11 54 17 52 25 C50 31 42 31 33 26 Z" fill={`url(#${gid}-rad)`} stroke={lo} strokeWidth="1" />
            <rect x="28" y="20" width="8" height="9" rx="3" fill={hi} stroke={lo} strokeWidth="1" />
          </>
        ) : kind === 'bow_pearl' ? (
          <>
            <path d="M30 35 L21 54 L27 51 L31 37 Z M34 35 L43 54 L37 51 L33 37 Z" fill={lo} />
            <path d="M31 30 C16 14 8 22 11 32 C13 40 23 39 31 33 Z" fill={`url(#${gid}-lin)`} stroke={lo} strokeWidth="1" />
            <path d="M33 30 C48 14 56 22 53 32 C51 40 41 39 33 33 Z" fill={`url(#${gid}-lin)`} stroke={lo} strokeWidth="1" />
            <circle cx="32" cy="31" r="6.8" fill="#FAF7EF" stroke="#D6D3CB" strokeWidth="1.2" />
            <ellipse cx="29.8" cy="28.6" rx="2.5" ry="1.5" fill="#FFFFFF" opacity="0.85" />
          </>
        ) : /* POCKETS (5 stitched tailoring shapes) */ kind === 'pocket_patch' ? (
          <>
            <path d="M15 14 H49 V40 Q49 51 32 52 Q15 51 15 40 Z" fill={`url(#${gid}-lin)`} stroke={lo} strokeWidth="1.3" />
            <path d="M18 18 H46 V39 Q46 47 32 48 Q18 47 18 39 Z" fill="none" stroke={stitch} strokeWidth="1.1" strokeDasharray="3 2" />
            <line x1="15" y1="22" x2="49" y2="22" stroke={stitch} strokeWidth="1.1" strokeDasharray="3 2" />
          </>
        ) : kind === 'pocket_cargo' ? (
          <>
            <rect x="14" y="13" width="36" height="40" rx="2" fill={`url(#${gid}-lin)`} stroke={lo} strokeWidth="1.3" />
            <rect x="12" y="12" width="40" height="14" rx="2" fill={hi} stroke={lo} strokeWidth="1.3" />
            <line x1="32" y1="26" x2="32" y2="53" stroke={deep} strokeWidth="1.2" opacity="0.45" />
            <circle cx="32" cy="21" r="2.6" fill="#D4D4D8" stroke="#52525B" strokeWidth="0.9" />
          </>
        ) : kind === 'pocket_welt' ? (
          <>
            <rect x="9" y="25" width="46" height="14" rx="2" fill={`url(#${gid}-lin)`} stroke={lo} strokeWidth="1.3" />
            <line x1="12" y1="29" x2="52" y2="29" stroke="#09090B" strokeWidth="2.4" />
            <line x1="12" y1="35" x2="52" y2="35" stroke={stitch} strokeWidth="1" strokeDasharray="3 2" />
          </>
        ) : kind === 'pocket_zip' ? (
          <>
            <rect x="8" y="25" width="48" height="14" rx="2" fill="#27272A" />
            <line x1="11" y1="32" x2="53" y2="32" stroke={`url(#${gid}-lin)`} strokeWidth="4.5" strokeDasharray="2.5 1.8" />
            <rect x="44" y="29" width="11" height="6" rx="1.5" fill={hi} stroke={lo} strokeWidth="1" />
          </>
        ) : kind === 'pocket_heart' ? (
          <>
            <path d="M32 52 C14 40 9 28 13 19 C17 12 26 12 32 19 C38 12 47 12 51 19 C55 28 50 40 32 52 Z" fill={`url(#${gid}-lin)`} stroke={lo} strokeWidth="1.3" />
            <path d="M32 47 C18 37 14 28 17 21 C19.5 16 26 16 32 22 C38 16 44.5 16 47 21 C50 28 46 37 32 47 Z" fill="none" stroke={stitch} strokeWidth="1.1" strokeDasharray="3 2" />
          </>
        ) : /* HARDWARE (6 metallic details) */ kind === 'zipper_silver' ? (
          <>
            <rect x="23" y="6" width="18" height="52" rx="2" fill="#27272A" />
            <line x1="32" y1="8" x2="32" y2="56" stroke={`url(#${gid}-lin)`} strokeWidth="6" strokeDasharray="2.4 1.8" />
            <rect x="27" y="13" width="10" height="15" rx="2.5" fill={hi} stroke={lo} strokeWidth="1.2" />
            <circle cx="32" cy="24" r="1.8" fill="#27272A" />
          </>
        ) : kind === 'belt_buckle' ? (
          <>
            <rect x="6" y="23" width="52" height="18" rx="2" fill="#27272A" />
            <rect x="18" y="16" width="28" height="32" rx="4" fill="none" stroke={`url(#${gid}-lin)`} strokeWidth="5.5" />
            <line x1="18" y1="32" x2="38" y2="32" stroke={hi} strokeWidth="3.5" strokeLinecap="round" />
          </>
        ) : kind === 'stud_metal' ? (
          <>
            <polygon points="32,10 54,32 32,54 10,32" fill={`url(#${gid}-lin)`} stroke={lo} strokeWidth="1.2" />
            <line x1="32" y1="10" x2="32" y2="54" stroke={hi} strokeWidth="1.2" opacity="0.7" />
            <line x1="10" y1="32" x2="54" y2="32" stroke={lo} strokeWidth="1.2" opacity="0.6" />
            <circle cx="32" cy="32" r="3" fill="#FFFFFF" opacity="0.65" />
          </>
        ) : kind === 'grommet_eyelet' ? (
          <>
            <circle cx="32" cy="32" r="20" fill={`url(#${gid}-rad)`} stroke={lo} strokeWidth="1.4" />
            <circle cx="32" cy="32" r="10.5" fill="#18181B" stroke={deep} strokeWidth="1.2" />
          </>
        ) : kind === 'chain_accent' ? (
          <>
            {[-2, -1, 0, 1, 2].map((i) => (
              <ellipse
                key={i}
                cx={32 + i * 10}
                cy={30 + (4 - i * i) * 2.2}
                rx="6.5"
                ry="4"
                fill="none"
                stroke={`url(#${gid}-lin)`}
                strokeWidth="3.2"
                transform={`rotate(${i * 12} ${32 + i * 10} ${30 + (4 - i * i) * 2.2})`}
              />
            ))}
          </>
        ) : kind === 'safety_pin' ? (
          <>
            <line x1="16" y1="25" x2="48" y2="25" stroke={`url(#${gid}-lin)`} strokeWidth="3" strokeLinecap="round" />
            <line x1="16" y1="39" x2="48" y2="39" stroke={`url(#${gid}-lin)`} strokeWidth="3" strokeLinecap="round" />
            <circle cx="15" cy="32" r="7" fill="none" stroke={hi} strokeWidth="3" />
            <rect x="44" y="21" width="12" height="22" rx="4" fill={`url(#${gid}-lin)`} stroke={lo} strokeWidth="1.2" />
          </>
        ) : /* DECOR & COUTURE (5 sculptural accents) */ kind === 'patch_sammi' ? (
          <>
            <rect x="8" y="19" width="48" height="26" rx="3" fill="#141417" stroke={`url(#${gid}-lin)`} strokeWidth="3.2" />
            <text x="32" y="36" textAnchor="middle" fill="#FAF9F6" fontSize="11" fontWeight="700" letterSpacing="2">
              SAMMI
            </text>
          </>
        ) : kind === 'rhinestone_star' ? (
          <>
            <polygon
              points="32,7 38,24 56,24 41,35 47,53 32,42 17,53 23,35 8,24 26,24"
              fill={`url(#${gid}-rad)`}
              stroke={lo}
              strokeWidth="1.1"
            />
            <polygon points="32,14 36,26 47,26 38,34 41,45 32,38 23,45 26,34 17,26 28,26" fill="#FFFFFF" opacity="0.48" />
          </>
        ) : kind === 'flower_rosette' ? (
          <>
            {[0, 60, 120, 180, 240, 300].map((deg) => (
              <ellipse
                key={deg}
                cx={32 + Math.cos((deg * Math.PI) / 180) * 12}
                cy={32 + Math.sin((deg * Math.PI) / 180) * 12}
                rx="11"
                ry="8.5"
                fill={`url(#${gid}-rad)`}
                stroke={lo}
                strokeWidth="0.9"
                transform={`rotate(${deg} ${32 + Math.cos((deg * Math.PI) / 180) * 12} ${32 + Math.sin((deg * Math.PI) / 180) * 12})`}
              />
            ))}
            <circle cx="32" cy="32" r="8.5" fill={lo} stroke={deep} strokeWidth="0.9" />
            <circle cx="31" cy="31" r="4" fill={hi} opacity="0.65" />
          </>
        ) : kind === 'ribbon_lace' ? (
          <>
            {[16, 32, 48].map((y) => (
              <g key={y}>
                <circle cx="16" cy={y} r="3.2" fill="none" stroke="#A1A1AA" strokeWidth="1.8" />
                <circle cx="48" cy={y} r="3.2" fill="none" stroke="#A1A1AA" strokeWidth="1.8" />
              </g>
            ))}
            <path d="M16 16 L48 32 M48 16 L16 32 M16 32 L48 48 M48 32 L16 48" stroke={mid} strokeWidth="3.2" strokeLinecap="round" />
          </>
        ) : (
          /* epaulette_strap */
          <>
            <path d="M9 22 H44 L55 32 L44 42 H9 Z" fill={`url(#${gid}-lin)`} stroke={lo} strokeWidth="1.3" />
            <path d="M12 25 H42 L50 32 L42 39 H12 Z" fill="none" stroke={stitch} strokeWidth="1" strokeDasharray="3 2" />
            <circle cx="42" cy="32" r="5" fill="#D4AF37" stroke="#92701A" strokeWidth="1" />
          </>
        )}
      </g>
    </svg>
  );
}
