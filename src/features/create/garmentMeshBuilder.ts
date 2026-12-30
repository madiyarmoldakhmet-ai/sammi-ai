import * as THREE from 'three';
import type { CreateGarmentDetails, CreateGarmentType, FabricItem } from '@/features/platform/types';
import {
  getClothPhysicsProfile,
  VerletClothSimulation,
  type ClothMaterialPhysics,
} from './clothPhysics';

export interface LimbEnvelope {
  start: THREE.Vector3;
  mid: THREE.Vector3;
  end: THREE.Vector3;
  rings: number;
  segs: number;
  radii: Float32Array;
}

export interface BakedBodyShell {
  /** Flat posed triangles [x0,y0,z0, x1,y1,z1, x2,y2,z2, ...] of torso, shoulders, waist, pelvis & upper thighs */
  positions: Float32Array;
  /** Matching smooth outward vertex normals [nx0,ny0,nz0, ...] */
  normals: Float32Array;
  /** Per-triangle source: 0 = Beta_Surface (outer sculpted shell), 1 = Beta_Joints (inner joint fill) */
  sourceKind: Uint8Array;
  /** Per-triangle region: 0 = torso/shoulders/hips, 1 = upper legs */
  regionKind: Uint8Array;
}

export interface BodyEnvelope {
  yMin: number;
  yMax: number;
  rings: number;
  segs: number;
  /** C1-smooth, max-clamped outermost radial envelope of xbot.glb torso & pelvis */
  torsoR: Float32Array;
  neckY: number;
  shoulderY: number;
  chestY: number;
  waistY: number;
  hipsY: number;
  leftArm: LimbEnvelope;
  rightArm: LimbEnvelope;
  leftLeg: LimbEnvelope;
  rightLeg: LimbEnvelope;
  /** Exact posed xbot.glb torso/pelvis/thigh triangles for anatomical second-skin basewear clipping */
  bakedBasewearShell?: BakedBodyShell;
}

const TORSO_RINGS = 56;
const TORSO_SEGS = 56;
const LIMB_RINGS = 28;
const LIMB_SEGS = 28;

function isLightHex(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return 0.299 * r + 0.587 * g + 0.114 * b > 175;
}

/**
 * Generates paired PBR Albedo + Woven Micro-Bump textures for MeshPhysicalMaterial cloth shading,
 * including authentic 3x1 indigo denim weave, lush floral botanical prints, sparkling rhinestone maps,
 * plaid, polka dot, and leopard editorial prints.
 */
/**
 * Removes bright uniform studio/paper white backgrounds from uploaded illustrations/drawings
 * so the artwork prints cleanly onto any fabric color like real DTG / screenprint ink.
 */
function drawArtworkWithAutoBgRemoval(
  targetCtx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  cx: number,
  cy: number,
  boxSize: number,
) {
  const natW = img.naturalWidth || img.width || 1;
  const natH = img.naturalHeight || img.height || 1;
  const aspect = natW / natH;
  const drawW = aspect >= 1 ? boxSize : boxSize * aspect;
  const drawH = aspect >= 1 ? boxSize / aspect : boxSize;

  const off = document.createElement('canvas');
  const pxW = Math.max(32, Math.round(drawW * 2));
  const pxH = Math.max(32, Math.round(drawH * 2));
  off.width = pxW;
  off.height = pxH;
  const oCtx = off.getContext('2d');
  if (!oCtx) {
    targetCtx.drawImage(img, cx - drawW / 2, cy - drawH / 2, drawW, drawH);
    return;
  }
  oCtx.drawImage(img, 0, 0, pxW, pxH);
  try {
    const imgData = oCtx.getImageData(0, 0, pxW, pxH);
    const d = imgData.data;
    // Check if corners are near-white paper/studio background
    const corners = [
      0,
      (pxW - 1) * 4,
      (pxH - 1) * pxW * 4,
      ((pxH - 1) * pxW + (pxW - 1)) * 4,
    ];
    let whiteCorners = 0;
    for (const idx of corners) {
      const r = d[idx] ?? 0;
      const g = d[idx + 1] ?? 0;
      const b = d[idx + 2] ?? 0;
      const a = d[idx + 3] ?? 255;
      if (a < 200 || (r > 232 && g > 232 && b > 232)) whiteCorners++;
    }
    if (whiteCorners >= 3) {
      for (let i = 0; i < d.length; i += 4) {
        const r = d[i]!;
        const g = d[i + 1]!;
        const b = d[i + 2]!;
        const minC = Math.min(r, g, b);
        const maxC = Math.max(r, g, b);
        const sat = maxC - minC;
        if (minC > 240 && sat < 18) {
          d[i + 3] = 0;
        } else if (minC > 218 && sat < 24) {
          // Smooth anti-aliased edge feathering
          const keep = Math.max(0, Math.min(1, (242 - minC) / 24));
          d[i + 3] = Math.round((d[i + 3] ?? 255) * keep);
        }
      }
      oCtx.putImageData(imgData, 0, 0);
    }
  } catch {
    // Tainted cross-origin image fallback: draw directly without pixel access
  }
  targetCtx.save();
  targetCtx.drawImage(off, cx - drawW / 2, cy - drawH / 2, drawW, drawH);
  targetCtx.restore();
}

export function buildFabricPbrMaps(
  fabric: FabricItem,
  details: CreateGarmentDetails,
  garmentType?: CreateGarmentType,
  graphicImageUrl?: string | null,
  onTextureUpdated?: () => void,
): { map: THREE.CanvasTexture; plainMap: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 256;
  bumpCanvas.height = 256;
  const bCtx = bumpCanvas.getContext('2d');

  const isDenimLook = fabric.materialType === 'Деним' || garmentType === 'jeans';

  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 512, 512);
    grad.addColorStop(0, fabric.hex);
    grad.addColorStop(1, fabric.secondaryHex);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    const light = isLightHex(fabric.hex);
    const lineTone = light ? 'rgba(0,0,0,0.048)' : 'rgba(255,255,255,0.055)';

    if (isDenimLook) {
      // Authentic indigo/ecru 3x1 diagonal denim twill + organic vertical slub + subtle vintage thigh fade
      for (let i = -512; i < 1024; i += 4) {
        ctx.strokeStyle = i % 8 === 0 ? 'rgba(235,240,250,0.16)' : 'rgba(10,16,32,0.14)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + 512, 512);
        ctx.stroke();
      }
      // Vertical cotton slub yarn variation
      for (let x = 0; x < 512; x += 3) {
        const seed = Math.sin(x * 12.9898) * 43758.5453;
        const frac = seed - Math.floor(seed);
        ctx.fillStyle = frac > 0.55 ? 'rgba(255,255,255,0.075)' : 'rgba(0,0,0,0.065)';
        ctx.fillRect(x, 0, 1.5, 512);
      }
      // Subtle washed denim center-thigh fade & whisker sheen
      const wash = ctx.createRadialGradient(256, 260, 28, 256, 260, 235);
      wash.addColorStop(0, 'rgba(225,236,255,0.18)');
      wash.addColorStop(0.55, 'rgba(210,224,248,0.06)');
      wash.addColorStop(1, 'rgba(8,14,28,0.16)');
      ctx.fillStyle = wash;
      ctx.fillRect(0, 0, 512, 512);
    } else {
      for (let x = 0; x < 512; x += 48) {
        const fold = ctx.createLinearGradient(x, 0, x + 48, 0);
        fold.addColorStop(0, 'rgba(0,0,0,0.032)');
        fold.addColorStop(0.5, 'rgba(255,255,255,0.038)');
        fold.addColorStop(1, 'rgba(0,0,0,0.032)');
        ctx.fillStyle = fold;
        ctx.fillRect(x, 0, 48, 512);
      }

      if (fabric.texturePattern === 'twill') {
        ctx.strokeStyle = lineTone;
        ctx.lineWidth = 1.4;
        for (let i = -512; i < 1024; i += 10) {
          ctx.beginPath();
          ctx.moveTo(i, 0);
          ctx.lineTo(i + 512, 512);
          ctx.stroke();
        }
      } else if (fabric.texturePattern === 'linen') {
        ctx.strokeStyle = lineTone;
        ctx.lineWidth = 1;
        for (let i = 0; i < 512; i += 5) {
          ctx.beginPath();
          ctx.moveTo(0, i);
          ctx.lineTo(512, i);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(i, 0);
          ctx.lineTo(i, 512);
          ctx.stroke();
        }
      } else if (fabric.texturePattern === 'satin') {
        const sheen = ctx.createLinearGradient(0, 0, 512, 0);
        sheen.addColorStop(0, 'rgba(255,255,255,0.02)');
        sheen.addColorStop(0.5, 'rgba(255,255,255,0.18)');
        sheen.addColorStop(1, 'rgba(0,0,0,0.06)');
        ctx.fillStyle = sheen;
        ctx.fillRect(0, 0, 512, 512);
      } else if (fabric.texturePattern === 'fleece' || fabric.texturePattern === 'boucle') {
        ctx.fillStyle = lineTone;
        for (let x = 3; x < 512; x += 7) {
          for (let y = 3; y < 512; y += 7) {
            ctx.beginPath();
            ctx.arc(x + (y % 14 ? 2 : 0), y, 1.1, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      } else {
        ctx.fillStyle = lineTone;
        for (let x = 0; x < 512; x += 4) {
          ctx.fillRect(x, 0, 1, 512);
        }
      }
    }

    // Surface finish procedural micro-details (cable knit, ribbed, quilted, distressed/ripped, patchwork, mesh, embroidered)
    const surf = details.surfaceFinish;
    if (surf === 'cable_knit') {
      for (let x = 16; x < 512; x += 44) {
        ctx.strokeStyle = light ? 'rgba(15,15,20,0.14)' : 'rgba(255,255,255,0.15)';
        ctx.lineWidth = 5;
        ctx.beginPath();
        for (let y = 0; y <= 512; y += 16) {
          const ox = Math.sin((y / 512) * Math.PI * 12) * 8;
          if (y === 0) ctx.moveTo(x + ox, y);
          else ctx.lineTo(x + ox, y);
        }
        ctx.stroke();
      }
    } else if (surf === 'ribbed') {
      for (let x = 0; x < 512; x += 8) {
        ctx.fillStyle = x % 16 === 0 ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.07)';
        ctx.fillRect(x, 0, 4, 512);
      }
    } else if (surf === 'quilted') {
      ctx.strokeStyle = light ? 'rgba(15,15,20,0.16)' : 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 2;
      for (let y = 32; y < 512; y += 64) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(512, y);
        ctx.stroke();
      }
    } else if (surf === 'patchwork') {
      const shades = ['rgba(255,255,255,0.14)', 'rgba(15,23,42,0.18)', 'rgba(180,205,240,0.16)', 'rgba(0,0,0,0.10)'];
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
          ctx.fillStyle = shades[(r * 3 + c) % shades.length]!;
          ctx.fillRect(c * 128, r * 128, 128, 128);
          ctx.strokeStyle = 'rgba(217,155,67,0.45)';
          ctx.setLineDash([5, 4]);
          ctx.strokeRect(c * 128 + 2, r * 128 + 2, 124, 124);
          ctx.setLineDash([]);
        }
      }
    } else if (surf === 'ripped' || surf === 'distressed') {
      const rips = surf === 'ripped' ? [140, 240, 340] : [180, 310];
      for (const ry of rips) {
        ctx.fillStyle = 'rgba(244,244,246,0.34)';
        ctx.fillRect(108, ry - 9, 108, 18);
        ctx.fillRect(296, ry + 16, 104, 16);
        ctx.strokeStyle = 'rgba(255,255,255,0.72)';
        ctx.lineWidth = 1.4;
        for (let line = -6; line <= 6; line += 3) {
          ctx.beginPath();
          ctx.moveTo(110, ry + line);
          ctx.lineTo(214, ry + line);
          ctx.moveTo(298, ry + 24 + line * 0.8);
          ctx.lineTo(398, ry + 24 + line * 0.8);
          ctx.stroke();
        }
      }
    } else if (surf === 'mesh' || surf === 'sheer') {
      ctx.strokeStyle = light ? 'rgba(15,15,20,0.16)' : 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 1;
      for (let i = 0; i < 512; i += 10) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, 512);
        ctx.moveTo(0, i);
        ctx.lineTo(512, i);
        ctx.stroke();
      }
    } else if (surf === 'lace') {
      // Full intricate floral openwork lace mesh across the entire garment
      const laceStroke = light ? 'rgba(25,20,30,0.22)' : 'rgba(255,255,255,0.28)';
      const laceHighlight = light ? 'rgba(255,255,255,0.34)' : 'rgba(255,255,255,0.42)';
      ctx.strokeStyle = laceStroke;
      ctx.lineWidth = 1.1;
      for (let i = -512; i < 1024; i += 14) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + 512, 512);
        ctx.moveTo(i + 512, 0);
        ctx.lineTo(i, 512);
        ctx.stroke();
      }
      for (let y = 24; y < 512; y += 56) {
        for (let x = 24; x < 512; x += 56) {
          const ox = (Math.floor(y / 56) % 2) * 28;
          ctx.strokeStyle = laceHighlight;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(x + ox, y, 14, 0, Math.PI * 2);
          ctx.stroke();
          for (let p = 0; p < 6; p++) {
            const ang = (p / 6) * Math.PI * 2;
            ctx.beginPath();
            ctx.arc(x + ox + Math.cos(ang) * 9, y + Math.sin(ang) * 9, 4.2, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
      }
    } else if (surf === 'embroidered') {
      ctx.strokeStyle = 'rgba(218,175,78,0.62)';
      ctx.lineWidth = 2.2;
      for (let x = 24; x < 512; x += 64) {
        ctx.beginPath();
        ctx.moveTo(x, 452);
        ctx.lineTo(x + 20, 428);
        ctx.lineTo(x + 40, 452);
        ctx.lineTo(x + 20, 476);
        ctx.closePath();
        ctx.stroke();
      }
    }

    if (details.pattern === 'floral') {
      // Lush editorial botanical floral fabric print (roses, blossoms, leaves & delicate stems)
      const flowerPalettes = light
        ? ['#E11D48', '#EC4899', '#7C3AED', '#F59E0B', '#FB7185']
        : ['#FBCFE8', '#FFF1F2', '#FDE68A', '#DDD6FE', '#FDA4AF'];
      const leafColor = light ? 'rgba(34, 96, 62, 0.72)' : 'rgba(110, 210, 155, 0.52)';
      const stemColor = light ? 'rgba(28, 82, 52, 0.55)' : 'rgba(134, 239, 172, 0.42)';

      const blossoms: Array<{ x: number; y: number; r: number; c: number; rot: number }> = [
        { x: 64, y: 68, r: 24, c: 0, rot: 0.2 },
        { x: 196, y: 52, r: 19, c: 1, rot: 0.9 },
        { x: 336, y: 84, r: 26, c: 2, rot: 0.5 },
        { x: 454, y: 64, r: 18, c: 3, rot: 1.4 },
        { x: 122, y: 178, r: 27, c: 4, rot: 0.7 },
        { x: 266, y: 168, r: 22, c: 0, rot: 1.1 },
        { x: 416, y: 192, r: 25, c: 1, rot: 0.3 },
        { x: 58, y: 294, r: 21, c: 2, rot: 1.6 },
        { x: 188, y: 312, r: 26, c: 3, rot: 0.4 },
        { x: 328, y: 292, r: 24, c: 4, rot: 1.2 },
        { x: 462, y: 318, r: 20, c: 0, rot: 0.8 },
        { x: 108, y: 428, r: 25, c: 1, rot: 0.6 },
        { x: 248, y: 442, r: 22, c: 2, rot: 1.5 },
        { x: 388, y: 424, r: 27, c: 0, rot: 0.1 },
        { x: 486, y: 460, r: 17, c: 3, rot: 1.0 },
      ];

      for (const f of blossoms) {
        // Curved botanical stem + twin leaves
        ctx.strokeStyle = stemColor;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(f.x, f.y + f.r * 0.4);
        ctx.quadraticCurveTo(f.x + 12, f.y + f.r * 1.4, f.x - 4, f.y + f.r * 2.1);
        ctx.stroke();

        ctx.fillStyle = leafColor;
        for (const side of [-1, 1]) {
          ctx.save();
          ctx.translate(f.x + side * f.r * 0.85, f.y + f.r * 0.72);
          ctx.rotate(side * 0.62);
          ctx.beginPath();
          ctx.ellipse(0, 0, f.r * 0.56, f.r * 0.24, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        // Layered 5-petal blossom
        const petalHex = flowerPalettes[f.c % flowerPalettes.length]!;
        ctx.fillStyle = petalHex;
        for (let p = 0; p < 5; p++) {
          const a = f.rot + (p * Math.PI * 2) / 5;
          ctx.save();
          ctx.translate(f.x + Math.cos(a) * f.r * 0.55, f.y + Math.sin(a) * f.r * 0.55);
          ctx.rotate(a);
          ctx.beginPath();
          ctx.ellipse(0, 0, f.r * 0.52, f.r * 0.36, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        // Soft inner petal highlight + golden stamen center
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r * 0.28, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#F59E0B';
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r * 0.16, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (details.pattern === 'rhinestones') {
      // Sparkling crystal micro-glint scatter on albedo texture (paired with real 3D crystals!)
      for (let i = 0; i < 95; i++) {
        const sx = ((i * 73 + 29) % 484) + 14;
        const sy = ((i * 137 + 41) % 484) + 14;
        const sr = i % 3 === 0 ? 5.2 : 3.4;

        // Soft crystal halo glow
        const glow = ctx.createRadialGradient(sx, sy, 0.5, sx, sy, sr * 2.4);
        glow.addColorStop(0, 'rgba(255,255,255,0.95)');
        glow.addColorStop(0.4, 'rgba(224,242,254,0.55)');
        glow.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(sx, sy, sr * 2.4, 0, Math.PI * 2);
        ctx.fill();

        // Crisp 4-point diamond star glint
        ctx.strokeStyle = 'rgba(255,255,255,0.92)';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(sx - sr * 1.9, sy);
        ctx.lineTo(sx + sr * 1.9, sy);
        ctx.moveTo(sx, sy - sr * 1.9);
        ctx.lineTo(sx, sy + sr * 1.9);
        ctx.stroke();

        // Bright faceted crystal core
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(sx, sy, sr * 0.72, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (details.pattern === 'plaid') {
      const bandA = light ? 'rgba(24,24,27,0.24)' : 'rgba(248,246,242,0.22)';
      const bandB = light ? 'rgba(153,27,27,0.34)' : 'rgba(205,48,48,0.42)';
      const bandC = light ? 'rgba(120,113,108,0.18)' : 'rgba(250,245,235,0.30)';
      for (let i = 0; i < 512; i += 64) {
        ctx.fillStyle = bandA;
        ctx.fillRect(i, 0, 14, 512);
        ctx.fillRect(0, i, 512, 14);
        ctx.fillStyle = bandB;
        ctx.fillRect(i + 26, 0, 5, 512);
        ctx.fillRect(0, i + 26, 512, 5);
        ctx.fillStyle = bandC;
        ctx.fillRect(i + 44, 0, 2, 512);
        ctx.fillRect(0, i + 44, 512, 2);
      }
    } else if (details.pattern === 'polka_dot') {
      ctx.fillStyle = light ? 'rgba(20,20,24,0.72)' : 'rgba(250,248,244,0.82)';
      for (let y = 24; y < 512; y += 56) {
        const offset = Math.floor(y / 56) % 2 === 0 ? 0 : 28;
        for (let x = 24 + offset; x < 512; x += 56) {
          ctx.beginPath();
          ctx.arc(x, y, 9.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (details.pattern === 'leopard') {
      for (let i = 0; i < 42; i++) {
        const lx = ((i * 89 + 22) % 472) + 20;
        const ly = ((i * 131 + 35) % 472) + 20;
        const rx = 14 + (i % 5) * 3;
        const ry = 10 + (i % 4) * 2.5;
        ctx.fillStyle = 'rgba(161, 98, 7, 0.55)';
        ctx.beginPath();
        ctx.ellipse(lx, ly, rx * 0.72, ry * 0.72, (i % 6) * 0.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(24, 20, 16, 0.78)';
        ctx.lineWidth = 4.2;
        ctx.beginPath();
        ctx.ellipse(lx, ly, rx, ry, (i % 6) * 0.5, 0.3, Math.PI * 1.65);
        ctx.stroke();
      }
    } else if (details.pattern === 'minimal_stripe') {
      ctx.fillStyle = light ? 'rgba(12,12,15,0.28)' : 'rgba(255,255,255,0.28)';
      ctx.fillRect(0, 220, 512, 8);
      ctx.fillStyle = light ? 'rgba(12,12,15,0.18)' : 'rgba(250,248,244,0.22)';
      ctx.fillRect(0, 232, 512, 4);
    } else if (details.pattern === 'geometric') {
      ctx.strokeStyle = light ? 'rgba(12,12,15,0.38)' : 'rgba(255,255,255,0.42)';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(256, 175);
      ctx.lineTo(298, 245);
      ctx.lineTo(214, 245);
      ctx.closePath();
      ctx.stroke();
    } else if (details.pattern === 'monogram') {
      ctx.fillStyle = light ? 'rgba(12,12,15,0.38)' : 'rgba(255,255,255,0.44)';
      ctx.font = '600 28px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('SAMMI', 256, 220);
    }
  }

  const hasGraphic = Boolean(graphicImageUrl && details.graphicPlacement && details.graphicPlacement !== 'none');
  const hasTorsoPrint = hasGraphic || Boolean(details.printText.trim());

  // Clone clean plain fabric BEFORE drawing torso lettering or uploaded graphics so sleeves/cuffs/pockets NEVER echo the torso print!
  let plainMap: THREE.CanvasTexture | null = null;
  if (hasTorsoPrint) {
    const plainCanvas = document.createElement('canvas');
    plainCanvas.width = 512;
    plainCanvas.height = 512;
    const pCtx = plainCanvas.getContext('2d');
    if (pCtx) {
      pCtx.drawImage(canvas, 0, 0);
    }
    plainMap = new THREE.CanvasTexture(plainCanvas);
    plainMap.colorSpace = THREE.SRGBColorSpace;
    plainMap.wrapS = THREE.RepeatWrapping;
    plainMap.wrapT =
      details.pattern === 'floral' || details.pattern === 'plaid' || details.pattern === 'polka_dot' || details.pattern === 'leopard' || details.pattern === 'rhinestones'
        ? THREE.RepeatWrapping
        : THREE.ClampToEdgeWrapping;
    if (details.pattern === 'floral' || details.pattern === 'polka_dot' || details.pattern === 'leopard') {
      plainMap.repeat.set(2, 2);
    }
    plainMap.needsUpdate = true;
  }

  if (ctx && details.printText.trim()) {
    ctx.fillStyle = isLightHex(fabric.hex) ? '#141417' : '#FAF9F6';
    ctx.font = '700 30px Manrope, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(details.printText.trim().slice(0, 22), 256, 158);
  }

  if (bCtx) {
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, 256, 256);

    if (isDenimLook || fabric.texturePattern === 'twill') {
      bCtx.strokeStyle = isDenimLook ? '#cccccc' : '#b8b8b8';
      bCtx.lineWidth = isDenimLook ? 2.4 : 2;
      for (let i = -256; i < 512; i += 4) {
        bCtx.beginPath();
        bCtx.moveTo(i, 0);
        bCtx.lineTo(i + 256, 256);
        bCtx.stroke();
      }
    } else if (fabric.texturePattern === 'fleece' || fabric.texturePattern === 'boucle') {
      for (let x = 2; x < 256; x += 5) {
        for (let y = 2; y < 256; y += 5) {
          bCtx.fillStyle = (x + y) % 2 === 0 ? '#a8a8a8' : '#5e5e5e';
          bCtx.beginPath();
          bCtx.arc(x, y, 1.5, 0, Math.PI * 2);
          bCtx.fill();
        }
      }
    } else {
      bCtx.strokeStyle = '#9c9c9c';
      bCtx.lineWidth = 1;
      for (let i = 0; i < 256; i += 4) {
        bCtx.beginPath();
        bCtx.moveTo(0, i);
        bCtx.lineTo(256, i);
        bCtx.stroke();
        bCtx.beginPath();
        bCtx.moveTo(i, 0);
        bCtx.lineTo(i, 256);
        bCtx.stroke();
      }
    }

    if (details.pattern === 'rhinestones') {
      bCtx.fillStyle = '#ffffff';
      for (let i = 0; i < 95; i++) {
        const sx = (((i * 73 + 29) % 484) + 14) * 0.5;
        const sy = (((i * 137 + 41) % 484) + 14) * 0.5;
        bCtx.beginPath();
        bCtx.arc(sx, sy, 2.2, 0, Math.PI * 2);
        bCtx.fill();
      }
    }
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT =
    !hasGraphic &&
    (details.pattern === 'floral' || details.pattern === 'plaid' || details.pattern === 'polka_dot' || details.pattern === 'leopard' || details.pattern === 'rhinestones')
      ? THREE.RepeatWrapping
      : THREE.ClampToEdgeWrapping;
  if (!hasGraphic && (details.pattern === 'floral' || details.pattern === 'polka_dot' || details.pattern === 'leopard')) {
    map.repeat.set(2, 2);
  }
  map.needsUpdate = true;

  // Composite real user-uploaded artwork / kitten / logo directly onto the 3D garment albedo canvas!
  if (hasGraphic && ctx && graphicImageUrl && typeof Image !== 'undefined') {
    const placement = details.graphicPlacement!;
    const artImg = new Image();
    if (!graphicImageUrl.startsWith('data:')) {
      artImg.crossOrigin = 'anonymous';
    }
    artImg.onload = () => {
      // UV coordinates on buildContouredTorsoMesh:
      // u = 0.5 (x = 256) is front center; u < 0.5 is viewer's LEFT (-X); u > 0.5 is viewer's RIGHT (+X)
      // Canvas y = 0 is top collar, y = 512 is bottom hem
      if (placement === 'bottom_left') {
        drawArtworkWithAutoBgRemoval(ctx, artImg, 210, 395, 76);
      } else if (placement === 'bottom_right') {
        drawArtworkWithAutoBgRemoval(ctx, artImg, 302, 395, 76);
      } else if (placement === 'left_chest') {
        drawArtworkWithAutoBgRemoval(ctx, artImg, 218, 172, 62);
      } else if (placement === 'right_chest') {
        drawArtworkWithAutoBgRemoval(ctx, artImg, 294, 172, 62);
      } else if (placement === 'back_center') {
        drawArtworkWithAutoBgRemoval(ctx, artImg, 0, 195, 108);
        drawArtworkWithAutoBgRemoval(ctx, artImg, 512, 195, 108);
      } else {
        drawArtworkWithAutoBgRemoval(ctx, artImg, 256, 196, 106);
      }
      map.needsUpdate = true;
      onTextureUpdated?.();
    };
    artImg.src = graphicImageUrl;
  }

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(isDenimLook ? 7 : 5, isDenimLook ? 7 : 5);
  bumpMap.needsUpdate = true;

  return { map, plainMap: plainMap ?? map, bumpMap };
}

/**
 * Generates a delicate scalloped guipure floral lace RGBA texture with genuine transparent eyelets
 * and scalloped picot edge for collarbone necklines, sleeve cuffs, and dress/skirt hems.
 */
function buildScallopedLaceTexture(fabricHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.clearRect(0, 0, 256, 128);
    // Harmonious lace tint: slightly lighter ivory/blush or deep tonal black/burgundy lace
    const c = new THREE.Color(fabricHex);
    const hsl = { h: 0, s: 0, l: 0 };
    c.getHSL(hsl);
    const laceColor =
      hsl.l < 0.25
        ? new THREE.Color().setHSL(hsl.h, Math.min(1, hsl.s * 0.9), Math.min(0.32, hsl.l + 0.14))
        : new THREE.Color().setHSL(hsl.h, hsl.s * 0.45, Math.min(0.95, hsl.l + 0.22));
    const strokeHex = `#${laceColor.getHexString()}`;

    // 1. Delicate tulle diamond net background inside scalloped band
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(256, 0);
    ctx.lineTo(256, 86);
    for (let x = 256; x > 0; x -= 32) {
      ctx.quadraticCurveTo(x - 16, 124, x - 32, 86);
    }
    ctx.closePath();
    ctx.clip();

    ctx.fillStyle = `${strokeHex}2e`;
    ctx.fillRect(0, 0, 256, 128);

    // Fine hexagonal/diamond mesh net
    ctx.strokeStyle = `${strokeHex}88`;
    ctx.lineWidth = 1.1;
    for (let i = -128; i < 384; i += 10) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 128, 128);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(i + 128, 0);
      ctx.lineTo(i, 128);
      ctx.stroke();
    }

    // 2. Repeating floral filigree medallions inside each scallop
    ctx.strokeStyle = strokeHex;
    ctx.fillStyle = `${strokeHex}cc`;
    for (let cx = 16; cx < 256; cx += 32) {
      // 5-petal lace rosette
      for (let p = 0; p < 5; p++) {
        const a = (p * Math.PI * 2) / 5;
        ctx.beginPath();
        ctx.ellipse(cx + Math.cos(a) * 7, 56 + Math.sin(a) * 7, 4.6, 2.8, a, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(cx, 56, 2.8, 0, Math.PI * 2);
      ctx.fill();

      // Upper embroidered scroll & eyelet
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.arc(cx, 22, 7.5, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    // 3. Thick scalloped picot hem border + top stitched seam
    ctx.strokeStyle = strokeHex;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(0, 4);
    ctx.lineTo(256, 4);
    ctx.stroke();

    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(0, 86);
    for (let x = 0; x < 256; x += 32) {
      ctx.quadraticCurveTo(x + 16, 122, x + 32, 86);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(5, 1);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Scatters real 3D faceted rhinestone crystals (InstancedMesh) flush across any garment mesh surface.
 */
function addRhinestoneScatter(targetGroup: THREE.Group, sourceMesh: THREE.Mesh, maxCount = 150) {
  const posAttr = sourceMesh.geometry.getAttribute('position');
  const normAttr = sourceMesh.geometry.getAttribute('normal');
  if (!posAttr || !normAttr || posAttr.count < 12) return;

  const totalVerts = posAttr.count;
  const stride = Math.max(7, Math.floor(totalVerts / maxCount));
  const indices: number[] = [];
  for (let i = 11; i < totalVerts && indices.length < maxCount; i += stride) {
    indices.push(i);
  }
  if (indices.length === 0) return;

  const gemGeom = new THREE.OctahedronGeometry(0.0048, 0);
  gemGeom.scale(1.0, 1.0, 0.52);
  const gemMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    metalness: 0.78,
    roughness: 0.04,
    clearcoat: 1.0,
    reflectivity: 1.0,
    emissive: 0xe0f2fe,
    emissiveIntensity: 0.28,
  });

  const inst = new THREE.InstancedMesh(gemGeom, gemMat, indices.length);
  const dummy = new THREE.Object3D();
  const zAxis = new THREE.Vector3(0, 0, 1);
  const normal = new THREE.Vector3();

  for (let k = 0; k < indices.length; k++) {
    const vi = indices[k]!;
    const px = posAttr.getX(vi);
    const py = posAttr.getY(vi);
    const pz = posAttr.getZ(vi);
    normal.set(normAttr.getX(vi), normAttr.getY(vi), normAttr.getZ(vi));
    if (normal.lengthSq() < 0.0001) normal.set(0, 0, 1);
    normal.normalize();

    dummy.position.set(px, py, pz).addScaledVector(normal, 0.0028);
    dummy.quaternion.setFromUnitVectors(zAxis, normal);
    const s = 0.78 + ((k * 37) % 10) * 0.055;
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    inst.setMatrixAt(k, dummy.matrix);
  }
  inst.instanceMatrix.needsUpdate = true;
  targetGroup.add(inst);
}

/**
 * Builds a C1-smooth, outer-guaranteed (zero poke-through!) envelope from raw max samples:
 * 1. Fills any unpopulated cells from angular/vertical neighbors
 * 2. Performs 3x3 morphological max dilation (ensures convex coverage across triangle spans)
 * 3. Runs multi-pass Gaussian smoothing while strictly clamping >= rawMax so cloth NEVER dips inside the body!
 */
function buildOuterGuaranteedEnvelope(
  grid: Float32Array,
  rings: number,
  segs: number,
  smoothPasses: number,
  minVal: number,
) {
  // 1. Fill missing angular cells
  for (let r = 0; r < rings; r++) {
    let sum = 0;
    let cnt = 0;
    for (let s = 0; s < segs; s++) {
      const v = grid[r * segs + s]!;
      if (v > 0) {
        sum += v;
        cnt++;
      }
    }
    const rowAvg = cnt > 0 ? sum / cnt : minVal;
    for (let s = 0; s < segs; s++) {
      if (grid[r * segs + s]! <= 0) {
        let found = rowAvg;
        for (let d = 1; d <= 8; d++) {
          const left = grid[r * segs + ((s - d + segs) % segs)]!;
          const right = grid[r * segs + ((s + d) % segs)]!;
          if (left > 0 && right > 0) {
            found = Math.max(left, right);
            break;
          }
          if (left > 0) {
            found = left;
            break;
          }
          if (right > 0) {
            found = right;
            break;
          }
        }
        grid[r * segs + s] = found;
      }
    }
  }

  // Fill completely missing top/bottom rows
  for (let r = 1; r < rings; r++) {
    for (let s = 0; s < segs; s++) {
      if (grid[r * segs + s]! <= minVal * 0.5 && grid[(r - 1) * segs + s]! > minVal * 0.5) {
        grid[r * segs + s] = grid[(r - 1) * segs + s]!;
      }
    }
  }
  for (let r = rings - 2; r >= 0; r--) {
    for (let s = 0; s < segs; s++) {
      if (grid[r * segs + s]! <= minVal * 0.5 && grid[(r + 1) * segs + s]! > minVal * 0.5) {
        grid[r * segs + s] = grid[(r + 1) * segs + s]!;
      }
    }
  }

  // Keep hard lower bound = raw outer body max
  const hardFloor = new Float32Array(grid);

  // 2. Mild 3x3 morphological max dilation (covers curvature between triangle vertices!)
  const dilated = new Float32Array(grid.length);
  for (let r = 0; r < rings; r++) {
    const r0 = Math.max(0, r - 1);
    const r1 = Math.min(rings - 1, r + 1);
    for (let s = 0; s < segs; s++) {
      const s0 = (s - 1 + segs) % segs;
      const s1 = (s + 1) % segs;
      let m = grid[r * segs + s]!;
      m = Math.max(m, grid[r * segs + s0]!, grid[r * segs + s1]!);
      m = Math.max(m, grid[r0 * segs + s]!, grid[r1 * segs + s]!);
      // Blend 70% dilated max + 30% center for smooth expansion without bloating
      dilated[r * segs + s] = Math.max(hardFloor[r * segs + s]!, m * 0.72 + grid[r * segs + s]! * 0.28);
    }
  }
  grid.set(dilated);

  // 3. Multi-pass Gaussian smoothing, clamped >= hardFloor so cloth NEVER dips inside any vertex!
  const tmp = new Float32Array(grid.length);
  for (let pass = 0; pass < smoothPasses; pass++) {
    for (let r = 0; r < rings; r++) {
      const rUp = Math.min(rings - 1, r + 1);
      const rDn = Math.max(0, r - 1);
      for (let s = 0; s < segs; s++) {
        const sL = (s - 1 + segs) % segs;
        const sR = (s + 1) % segs;
        const avg =
          grid[r * segs + s]! * 0.36 +
          (grid[r * segs + sL]! + grid[r * segs + sR]!) * 0.20 +
          (grid[rUp * segs + s]! + grid[rDn * segs + s]!) * 0.12;
        tmp[r * segs + s] = Math.max(avg, hardFloor[r * segs + s]!);
      }
    }
    grid.set(tmp);
  }
}

/**
 * Evaluates a point and orthogonal frame (uAxis, vAxis) along a 2-segment limb centerline.
 */
function sampleLimbCenterline(
  start: THREE.Vector3,
  mid: THREE.Vector3,
  end: THREE.Vector3,
  t: number,
): { center: THREE.Vector3; tangent: THREE.Vector3; uAxis: THREE.Vector3; vAxis: THREE.Vector3 } {
  const len1 = start.distanceTo(mid);
  const len2 = mid.distanceTo(end);
  const split = len1 / Math.max(0.001, len1 + len2);

  const center = new THREE.Vector3();
  const tangent = new THREE.Vector3();

  if (t <= split) {
    const localT = THREE.MathUtils.clamp(t / Math.max(0.001, split), -0.18, 1);
    center.lerpVectors(start, mid, localT);
    tangent.subVectors(mid, start).normalize();
  } else {
    const localT = THREE.MathUtils.clamp((t - split) / Math.max(0.001, 1 - split), 0, 1);
    center.lerpVectors(mid, end, localT);
    tangent.subVectors(end, mid).normalize();
  }

  const blendDist = Math.abs(t - split);
  if (blendDist < 0.12) {
    const t1 = new THREE.Vector3().subVectors(mid, start).normalize();
    const t2 = new THREE.Vector3().subVectors(end, mid).normalize();
    const w = (t - (split - 0.12)) / 0.24;
    tangent.lerpVectors(t1, t2, THREE.MathUtils.clamp(w, 0, 1)).normalize();
  }

  const refFwd = new THREE.Vector3(0, 0, 1);
  if (Math.abs(tangent.dot(refFwd)) > 0.92) refFwd.set(1, 0, 0);
  const uAxis = new THREE.Vector3().crossVectors(refFwd, tangent).normalize();
  const vAxis = new THREE.Vector3().crossVectors(tangent, uAxis).normalize();

  return { center, tangent, uAxis, vAxis };
}

/**
 * Poses Mixamo xbot.glb into a symmetrical editorial A-pose and bakes its exact outer triangle surface
 * (vertices + triangle edge midpoints!) into C1-smooth, outer-guaranteed BodyEnvelopes.
 */
export function poseAndExtractBodyEnvelope(model: THREE.Object3D): BodyEnvelope {
  const bones = new Map<string, THREE.Object3D>();
  model.traverse((node) => {
    if (node.name) {
      bones.set(node.name.replace(/[^a-z0-9]/gi, '').toLowerCase(), node);
    }
  });

  const findBone = (suffix: string): THREE.Object3D | undefined => {
    const k = suffix.toLowerCase();
    for (const [name, obj] of bones.entries()) {
      if (name === k || name.endsWith(k)) return obj;
    }
    return undefined;
  };

  const setQuat = (suffix: string, x: number, y: number, z: number, w: number) => {
    const b = findBone(suffix);
    if (b) b.quaternion.set(x, y, z, w).normalize();
  };

  // Symmetrical editorial fashion A-pose (arms gently angled ~17 deg from hips)
  setQuat('mixamorigleftshoulder', 0.02, -0.09, -0.08, 0.99);
  setQuat('mixamorigrightshoulder', 0.02, 0.09, 0.08, 0.99);
  setQuat('mixamorigleftarm', 0.03, -0.04, -0.515, 0.855);
  setQuat('mixamorigrightarm', 0.03, 0.04, 0.515, 0.855);
  setQuat('mixamorigleftforearm', 0.0, -0.08, 0.04, 0.996);
  setQuat('mixamorigrightforearm', 0.0, 0.08, -0.04, 0.996);

  model.updateMatrixWorld(true);

  const skinnedMeshes: THREE.SkinnedMesh[] = [];
  model.traverse((node) => {
    if (node instanceof THREE.SkinnedMesh) {
      node.skeleton.update();
      skinnedMeshes.push(node);
    }
  });

  const rawMin = new THREE.Vector3(Infinity, Infinity, Infinity);
  const rawMax = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
  const tmpV = new THREE.Vector3();

  for (const sm of skinnedMeshes) {
    const posAttr = sm.geometry.getAttribute('position');
    for (let i = 0; i < posAttr.count; i += 4) {
      tmpV.fromBufferAttribute(posAttr, i);
      sm.applyBoneTransform(i, tmpV);
      tmpV.applyMatrix4(sm.matrixWorld);
      rawMin.min(tmpV);
      rawMax.max(tmpV);
    }
  }

  const rawH = rawMax.y - rawMin.y;
  if (rawH > 0.01) {
    const normScale = 1.70 / rawH;
    const cx = (rawMin.x + rawMax.x) * 0.5;
    const cz = (rawMin.z + rawMax.z) * 0.5;
    model.scale.setScalar(normScale);
    model.position.set(-cx * normScale, -rawMin.y * normScale, -cz * normScale);
    model.updateMatrixWorld(true);
    for (const sm of skinnedMeshes) sm.skeleton.update();
  }

  const getBonePos = (suffix: string, fallback: THREE.Vector3): THREE.Vector3 => {
    const b = findBone(suffix);
    if (!b) return fallback.clone();
    const out = new THREE.Vector3();
    b.getWorldPosition(out);
    return out;
  };

  const neckPos = getBonePos('mixamorigneck', new THREE.Vector3(0, 1.40, 0));
  const spine2Pos = getBonePos('mixamorigspine2', new THREE.Vector3(0, 1.24, 0));
  const spinePos = getBonePos('mixamorigspine', new THREE.Vector3(0, 1.04, 0));
  const hipsPos = getBonePos('mixamorighips', new THREE.Vector3(0, 0.90, 0));

  const leftShoulder = getBonePos('mixamorigleftarm', new THREE.Vector3(0.17, 1.34, 0));
  const leftElbow = getBonePos('mixamorigleftforearm', new THREE.Vector3(0.25, 1.10, 0));
  const leftWrist = getBonePos('mixamoriglefthand', new THREE.Vector3(0.32, 0.87, 0.02));

  const rightShoulder = getBonePos('mixamorigrightarm', new THREE.Vector3(-0.17, 1.34, 0));
  const rightElbow = getBonePos('mixamorigrightforearm', new THREE.Vector3(-0.25, 1.10, 0));
  const rightWrist = getBonePos('mixamorigrighthand', new THREE.Vector3(-0.32, 0.87, 0.02));

  const leftHip = getBonePos('mixamorigleftupleg', new THREE.Vector3(0.09, 0.87, 0));
  const leftKnee = getBonePos('mixamorigleftleg', new THREE.Vector3(0.095, 0.48, 0));
  const leftAnkle = getBonePos('mixamorigleftfoot', new THREE.Vector3(0.098, 0.09, 0));

  const rightHip = getBonePos('mixamorigrightupleg', new THREE.Vector3(-0.09, 0.87, 0));
  const rightKnee = getBonePos('mixamorigrightleg', new THREE.Vector3(-0.095, 0.48, 0));
  const rightAnkle = getBonePos('mixamorigrightfoot', new THREE.Vector3(-0.098, 0.09, 0));

  const shoulderY = (leftShoulder.y + rightShoulder.y) * 0.5;
  // Extend yMin below full glute/upper-thigh curve (~0.71m) so coats/dresses/skirts/trousers clear hips cleanly!
  const yMin = hipsPos.y - 0.19;
  const yMax = neckPos.y + 0.025;

  const torsoR = new Float32Array(TORSO_RINGS * TORSO_SEGS);
  const leftArmR = new Float32Array(LIMB_RINGS * LIMB_SEGS);
  const rightArmR = new Float32Array(LIMB_RINGS * LIMB_SEGS);
  const leftLegR = new Float32Array(LIMB_RINGS * LIMB_SEGS);
  const rightLegR = new Float32Array(LIMB_RINGS * LIMB_SEGS);

  type Region = 'torso' | 'leftArm' | 'rightArm' | 'leftLeg' | 'rightLeg' | 'other';
  const classifyBoneName = (rawName: string): Region => {
    const n = rawName.replace(/[^a-z0-9]/gi, '').toLowerCase();
    if (n.includes('leftarm') || n.includes('leftforearm')) return 'leftArm';
    if (n.includes('rightarm') || n.includes('rightforearm')) return 'rightArm';
    if (n.includes('leftupleg') || n.includes('leftleg')) return 'leftLeg';
    if (n.includes('rightupleg') || n.includes('rightleg')) return 'rightLeg';
    if (n.includes('hips') || n.includes('spine') || n.includes('neck') || n.includes('shoulder')) return 'torso';
    return 'other';
  };

  const recordTorsoPoint = (x: number, y: number, z: number) => {
    if (y < yMin || y > yMax) return;
    const rad = Math.hypot(x, z);
    if (rad > 0.275) return;
    const tY = (y - yMin) / (yMax - yMin);
    const ring = Math.min(TORSO_RINGS - 1, Math.max(0, Math.round(tY * (TORSO_RINGS - 1))));
    const theta = Math.atan2(x, z);
    const normT = (theta + Math.PI) / (Math.PI * 2);
    const seg = ((Math.round(normT * TORSO_SEGS) % TORSO_SEGS) + TORSO_SEGS) % TORSO_SEGS;
    const idx = ring * TORSO_SEGS + seg;
    if (rad > torsoR[idx]!) torsoR[idx] = rad;
  };

  const recordLimbSample = (
    p: THREE.Vector3,
    start: THREE.Vector3,
    mid: THREE.Vector3,
    end: THREE.Vector3,
    grid: Float32Array,
  ) => {
    const v1 = new THREE.Vector3().subVectors(mid, start);
    const v2 = new THREE.Vector3().subVectors(end, mid);
    const l1 = Math.max(0.001, v1.length());
    const l2 = Math.max(0.001, v2.length());
    const total = l1 + l2;

    const proj1 = THREE.MathUtils.clamp(new THREE.Vector3().subVectors(p, start).dot(v1) / (l1 * l1), 0, 1);
    const pt1 = start.clone().addScaledVector(v1, proj1);
    const d1 = p.distanceTo(pt1);

    const proj2 = THREE.MathUtils.clamp(new THREE.Vector3().subVectors(p, mid).dot(v2) / (l2 * l2), 0, 1);
    const pt2 = mid.clone().addScaledVector(v2, proj2);
    const d2 = p.distanceTo(pt2);

    const t = d1 <= d2 ? (proj1 * l1) / total : (l1 + proj2 * l2) / total;
    const ring = Math.min(LIMB_RINGS - 1, Math.max(0, Math.round(t * (LIMB_RINGS - 1))));
    const frame = sampleLimbCenterline(start, mid, end, t);
    const rel = new THREE.Vector3().subVectors(p, frame.center);
    const u = rel.dot(frame.uAxis);
    const v = rel.dot(frame.vAxis);
    const rad = Math.hypot(u, v);
    if (rad > 0.22) return;
    const phi = Math.atan2(v, u);
    const normPhi = (phi + Math.PI) / (Math.PI * 2);
    const seg = ((Math.round(normPhi * LIMB_SEGS) % LIMB_SEGS) + LIMB_SEGS) % LIMB_SEGS;
    const idx = ring * LIMB_SEGS + seg;
    if (rad > grid[idx]!) grid[idx] = rad;
  };

  // Collect posed non-arm, non-head triangles directly from xbot.glb for razor-clean anatomical basewear
  const shellPositions: number[] = [];
  const shellNormals: number[] = [];
  const shellSourceKind: number[] = [];
  const shellRegionKind: number[] = [];

  // Bake posed vertices + triangle edge midpoints so NO triangle span is ever missed!
  for (const sm of skinnedMeshes) {
    const posAttr = sm.geometry.getAttribute('position');
    const skinIdx = sm.geometry.getAttribute('skinIndex');
    const skinW = sm.geometry.getAttribute('skinWeight');
    const boneRegions: Region[] = sm.skeleton.bones.map((b) => classifyBoneName(b.name));
    const isJointMesh = (sm.name || '').toLowerCase().includes('joint') ? 1 : 0;

    const bakedCoords = new Float32Array(posAttr.count * 3);
    const vertIsTorso = new Uint8Array(posAttr.count);
    const vertRegion = new Uint8Array(posAttr.count); // 0=other/arm, 1=torso, 2=leg

    for (let i = 0; i < posAttr.count; i++) {
      let bestW = -1;
      let bestBone = 0;
      for (let k = 0; k < 4; k++) {
        const w =
          k === 0
            ? skinW.getX(i)
            : k === 1
              ? skinW.getY(i)
              : k === 2
                ? skinW.getZ(i)
                : skinW.getW(i);
        if (w > bestW) {
          bestW = w;
          bestBone =
            k === 0
              ? skinIdx.getX(i)
              : k === 1
                ? skinIdx.getY(i)
                : k === 2
                  ? skinIdx.getZ(i)
                  : skinIdx.getW(i);
        }
      }
      const region = boneRegions[bestBone] ?? 'other';
      if (region === 'torso') vertRegion[i] = 1;
      else if (region === 'leftLeg' || region === 'rightLeg') vertRegion[i] = 2;

      tmpV.fromBufferAttribute(posAttr, i);
      sm.applyBoneTransform(i, tmpV);
      tmpV.applyMatrix4(sm.matrixWorld);
      bakedCoords[i * 3] = tmpV.x;
      bakedCoords[i * 3 + 1] = tmpV.y;
      bakedCoords[i * 3 + 2] = tmpV.z;

      if (region === 'other') continue;

      const belongsToTorsoShell =
        region === 'torso' ||
        ((region === 'leftLeg' || region === 'rightLeg') && tmpV.y >= yMin) ||
        ((region === 'leftArm' || region === 'rightArm') && tmpV.y >= shoulderY - 0.10 && Math.abs(tmpV.x) <= 0.215);

      if (belongsToTorsoShell) {
        vertIsTorso[i] = 1;
        recordTorsoPoint(tmpV.x, tmpV.y, tmpV.z);
      }

      if (region === 'leftArm') recordLimbSample(tmpV, leftShoulder, leftElbow, leftWrist, leftArmR);
      else if (region === 'rightArm') recordLimbSample(tmpV, rightShoulder, rightElbow, rightWrist, rightArmR);
      else if (region === 'leftLeg') recordLimbSample(tmpV, leftHip, leftKnee, leftAnkle, leftLegR);
      else if (region === 'rightLeg') recordLimbSample(tmpV, rightHip, rightKnee, rightAnkle, rightLegR);
    }

    // Compute smooth posed per-vertex outward normals for anatomical second-skin basewear clipping
    const indexAttr = sm.geometry.getIndex();
    const bakedNorms = new Float32Array(posAttr.count * 3);
    if (indexAttr) {
      for (let t = 0; t < indexAttr.count; t += 3) {
        const i0 = indexAttr.getX(t);
        const i1 = indexAttr.getX(t + 1);
        const i2 = indexAttr.getX(t + 2);
        const x0 = bakedCoords[i0 * 3]!;
        const y0 = bakedCoords[i0 * 3 + 1]!;
        const z0 = bakedCoords[i0 * 3 + 2]!;
        const ax = bakedCoords[i1 * 3]! - x0;
        const ay = bakedCoords[i1 * 3 + 1]! - y0;
        const az = bakedCoords[i1 * 3 + 2]! - z0;
        const bx = bakedCoords[i2 * 3]! - x0;
        const by = bakedCoords[i2 * 3 + 1]! - y0;
        const bz = bakedCoords[i2 * 3 + 2]! - z0;
        const nx = ay * bz - az * by;
        const ny = az * bx - ax * bz;
        const nz = ax * by - ay * bx;
        bakedNorms[i0 * 3] = bakedNorms[i0 * 3]! + nx;
        bakedNorms[i0 * 3 + 1] = bakedNorms[i0 * 3 + 1]! + ny;
        bakedNorms[i0 * 3 + 2] = bakedNorms[i0 * 3 + 2]! + nz;
        bakedNorms[i1 * 3] = bakedNorms[i1 * 3]! + nx;
        bakedNorms[i1 * 3 + 1] = bakedNorms[i1 * 3 + 1]! + ny;
        bakedNorms[i1 * 3 + 2] = bakedNorms[i1 * 3 + 2]! + nz;
        bakedNorms[i2 * 3] = bakedNorms[i2 * 3]! + nx;
        bakedNorms[i2 * 3 + 1] = bakedNorms[i2 * 3 + 1]! + ny;
        bakedNorms[i2 * 3 + 2] = bakedNorms[i2 * 3 + 2]! + nz;
      }
      for (let i = 0; i < posAttr.count; i++) {
        const o = i * 3;
        const len = Math.hypot(bakedNorms[o]!, bakedNorms[o + 1]!, bakedNorms[o + 2]!);
        if (len > 1e-6) {
          bakedNorms[o] = bakedNorms[o]! / len;
          bakedNorms[o + 1] = bakedNorms[o + 1]! / len;
          bakedNorms[o + 2] = bakedNorms[o + 2]! / len;
        }
      }

      for (let t = 0; t < indexAttr.count; t += 3) {
        const i0 = indexAttr.getX(t);
        const i1 = indexAttr.getX(t + 1);
        const i2 = indexAttr.getX(t + 2);

        const x0 = bakedCoords[i0 * 3]!;
        const y0 = bakedCoords[i0 * 3 + 1]!;
        const z0 = bakedCoords[i0 * 3 + 2]!;
        const x1 = bakedCoords[i1 * 3]!;
        const y1 = bakedCoords[i1 * 3 + 1]!;
        const z1 = bakedCoords[i1 * 3 + 2]!;
        const x2 = bakedCoords[i2 * 3]!;
        const y2 = bakedCoords[i2 * 3 + 1]!;
        const z2 = bakedCoords[i2 * 3 + 2]!;

        if (vertIsTorso[i0] || vertIsTorso[i1] || vertIsTorso[i2]) {
          recordTorsoPoint((x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5);
          recordTorsoPoint((x1 + x2) * 0.5, (y1 + y2) * 0.5, (z1 + z2) * 0.5);
          recordTorsoPoint((x2 + x0) * 0.5, (y2 + y0) * 0.5, (z2 + z0) * 0.5);
          recordTorsoPoint((x0 + x1 + x2) / 3, (y0 + y1 + y2) / 3, (z0 + z1 + z2) / 3);
        }

        // Keep strictly torso/hips/upper-leg triangles (ZERO arm/hand/head triangles!) for second-skin basewear
        const r0 = vertRegion[i0]!;
        const r1 = vertRegion[i1]!;
        const r2 = vertRegion[i2]!;
        if (r0 > 0 && r1 > 0 && r2 > 0) {
          const maxTriY = Math.max(y0, y1, y2);
          const minTriY = Math.min(y0, y1, y2);
          if (maxTriY >= 0.70 && minTriY <= 1.46) {
            shellPositions.push(x0, y0, z0, x1, y1, z1, x2, y2, z2);
            shellNormals.push(
              bakedNorms[i0 * 3]!, bakedNorms[i0 * 3 + 1]!, bakedNorms[i0 * 3 + 2]!,
              bakedNorms[i1 * 3]!, bakedNorms[i1 * 3 + 1]!, bakedNorms[i1 * 3 + 2]!,
              bakedNorms[i2 * 3]!, bakedNorms[i2 * 3 + 1]!, bakedNorms[i2 * 3 + 2]!,
            );
            shellSourceKind.push(isJointMesh);
            shellRegionKind.push(r0 === 2 || r1 === 2 || r2 === 2 ? 1 : 0);
          }
        }
      }
    }
  }

  buildOuterGuaranteedEnvelope(torsoR, TORSO_RINGS, TORSO_SEGS, 6, 0.085);
  buildOuterGuaranteedEnvelope(leftArmR, LIMB_RINGS, LIMB_SEGS, 4, 0.038);
  buildOuterGuaranteedEnvelope(rightArmR, LIMB_RINGS, LIMB_SEGS, 4, 0.038);
  buildOuterGuaranteedEnvelope(leftLegR, LIMB_RINGS, LIMB_SEGS, 4, 0.048);
  buildOuterGuaranteedEnvelope(rightLegR, LIMB_RINGS, LIMB_SEGS, 4, 0.048);

  return {
    yMin,
    yMax,
    rings: TORSO_RINGS,
    segs: TORSO_SEGS,
    torsoR,
    neckY: neckPos.y,
    shoulderY,
    chestY: spine2Pos.y + 0.04,
    waistY: spinePos.y,
    hipsY: hipsPos.y,
    leftArm: { start: leftShoulder, mid: leftElbow, end: leftWrist, rings: LIMB_RINGS, segs: LIMB_SEGS, radii: leftArmR },
    rightArm: { start: rightShoulder, mid: rightElbow, end: rightWrist, rings: LIMB_RINGS, segs: LIMB_SEGS, radii: rightArmR },
    leftLeg: { start: leftHip, mid: leftKnee, end: leftAnkle, rings: LIMB_RINGS, segs: LIMB_SEGS, radii: leftLegR },
    rightLeg: { start: rightHip, mid: rightKnee, end: rightAnkle, rings: LIMB_RINGS, segs: LIMB_SEGS, radii: rightLegR },
    bakedBasewearShell:
      shellPositions.length > 0
        ? {
            positions: new Float32Array(shellPositions),
            normals: new Float32Array(shellNormals),
            sourceKind: new Uint8Array(shellSourceKind),
            regionKind: new Uint8Array(shellRegionKind),
          }
        : undefined,
  };
}

export interface OrganicLandmarks {
  head: [number, number, number];
  neck: [number, number, number];
  leftShoulder: [number, number, number];
  leftElbow: [number, number, number];
  leftHand: [number, number, number];
  rightShoulder: [number, number, number];
  rightElbow: [number, number, number];
  rightHand: [number, number, number];
  chest: [number, number, number];
  waist: [number, number, number];
  pelvis: [number, number, number];
  leftHip: [number, number, number];
  leftKnee: [number, number, number];
  leftAnkle: [number, number, number];
  rightHip: [number, number, number];
  rightKnee: [number, number, number];
  rightAnkle: [number, number, number];
}

/**
 * Applies smooth GPU morph targets (female / male / heavy / slim) to the CC0 MakeHuman organic 3D figure.
 */
export function applyOrganicHumanMorphs(
  mesh: THREE.Mesh,
  bodyType: 'female' | 'male' | 'neutral',
  heightCm: number,
  weightKg: number,
): void {
  const infl = mesh.morphTargetInfluences;
  if (!infl || infl.length < 4) return;

  // Target indices baked in sammi-human.glb: 0=female, 1=male, 2=heavy, 3=slim
  infl[0] = bodyType === 'female' ? 1.0 : 0.0;
  infl[1] = bodyType === 'male' ? 1.0 : 0.0;

  const hM = Math.max(1.4, Math.min(2.1, heightCm / 100));
  const bmi = weightKg / (hM * hM);
  const baseBmi = bodyType === 'male' ? 23.0 : bodyType === 'female' ? 20.5 : 21.8;
  const diff = bmi - baseBmi;

  infl[2] = diff > 0 ? THREE.MathUtils.clamp(diff / 11.0, 0, 0.85) : 0;
  infl[3] = diff < 0 ? THREE.MathUtils.clamp(-diff / 6.5, 0, 0.70) : 0;
}

/**
 * Extracts a C1-smooth, outer-guaranteed BodyEnvelope directly from the live-morphed
 * CC0 MakeHuman organic human mesh (sammi-human.glb) so all 9 garments shrinkwrap cleanly
 * onto Female, Male, and Neutral anatomical silhouettes with zero robot joints and zero clipping.
 */
export function extractOrganicHumanEnvelope(
  mesh: THREE.Mesh,
  bodyType: 'female' | 'male' | 'neutral',
): BodyEnvelope {
  const allLm = (mesh.userData?.landmarks ?? {}) as Record<string, OrganicLandmarks>;
  const lm = allLm[bodyType] ?? allLm.neutral;
  const v3 = (arr: [number, number, number] | undefined, fb: [number, number, number]) =>
    new THREE.Vector3(...(arr ?? fb));

  const neckPos = v3(lm?.neck, [0, 1.43, 0]);
  const chestPos = v3(lm?.chest, [0, 1.15, 0]);
  const waistPos = v3(lm?.waist, [0, 0.99, 0]);
  const hipsPos = v3(lm?.pelvis, [0, 0.89, 0]);

  const leftShoulder = v3(lm?.leftShoulder, [0.165, 1.35, 0]);
  const leftElbow = v3(lm?.leftElbow, [0.285, 1.14, 0.01]);
  const leftWrist = v3(lm?.leftHand, [0.43, 1.01, 0.08]);

  const rightShoulder = v3(lm?.rightShoulder, [-0.165, 1.35, 0]);
  const rightElbow = v3(lm?.rightElbow, [-0.285, 1.14, 0.01]);
  const rightWrist = v3(lm?.rightHand, [-0.43, 1.01, 0.08]);

  const leftHip = v3(lm?.leftHip, [0.095, 0.88, 0]);
  const leftKnee = v3(lm?.leftKnee, [0.115, 0.49, 0.03]);
  const leftAnkle = v3(lm?.leftAnkle, [0.125, 0.07, 0.01]);

  const rightHip = v3(lm?.rightHip, [-0.095, 0.88, 0]);
  const rightKnee = v3(lm?.rightKnee, [-0.115, 0.49, 0.03]);
  const rightAnkle = v3(lm?.rightAnkle, [-0.125, 0.07, 0.01]);

  const shoulderY = (leftShoulder.y + rightShoulder.y) * 0.5;
  const yMin = hipsPos.y - 0.19;
  const yMax = neckPos.y + 0.02;

  const torsoR = new Float32Array(TORSO_RINGS * TORSO_SEGS);
  const leftArmR = new Float32Array(LIMB_RINGS * LIMB_SEGS);
  const rightArmR = new Float32Array(LIMB_RINGS * LIMB_SEGS);
  const leftLegR = new Float32Array(LIMB_RINGS * LIMB_SEGS);
  const rightLegR = new Float32Array(LIMB_RINGS * LIMB_SEGS);

  const posAttr = mesh.geometry.getAttribute('position');
  const morphPos = (mesh.geometry.morphAttributes.position ?? []) as THREE.BufferAttribute[];
  const infl = mesh.morphTargetInfluences ?? [];

  const baked = new Float32Array(posAttr.count * 3);
  const vertIsTorso = new Uint8Array(posAttr.count);

  const distToChain = (p: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3): { d: number; t: number } => {
    const ab = new THREE.Vector3().subVectors(b, a);
    const bc = new THREE.Vector3().subVectors(c, b);
    const l1 = Math.max(0.001, ab.length());
    const l2 = Math.max(0.001, bc.length());
    const t1 = THREE.MathUtils.clamp(new THREE.Vector3().subVectors(p, a).dot(ab) / (l1 * l1), 0, 1);
    const d1 = p.distanceTo(a.clone().addScaledVector(ab, t1));
    const t2 = THREE.MathUtils.clamp(new THREE.Vector3().subVectors(p, b).dot(bc) / (l2 * l2), 0, 1);
    const d2 = p.distanceTo(b.clone().addScaledVector(bc, t2));
    return d1 <= d2
      ? { d: d1, t: (t1 * l1) / (l1 + l2) }
      : { d: d2, t: (l1 + t2 * l2) / (l1 + l2) };
  };

  const recordTorsoPoint = (x: number, y: number, z: number) => {
    if (y < yMin || y > yMax) return;
    const rad = Math.hypot(x, z);
    if (rad > 0.285) return;
    const tY = (y - yMin) / (yMax - yMin);
    const ring = Math.min(TORSO_RINGS - 1, Math.max(0, Math.round(tY * (TORSO_RINGS - 1))));
    const theta = Math.atan2(x, z);
    const normT = (theta + Math.PI) / (Math.PI * 2);
    const seg = ((Math.round(normT * TORSO_SEGS) % TORSO_SEGS) + TORSO_SEGS) % TORSO_SEGS;
    const idx = ring * TORSO_SEGS + seg;
    if (rad > torsoR[idx]!) torsoR[idx] = rad;
  };

  const recordLimbPoint = (
    p: THREE.Vector3,
    t: number,
    start: THREE.Vector3,
    mid: THREE.Vector3,
    end: THREE.Vector3,
    grid: Float32Array,
  ) => {
    const ring = Math.min(LIMB_RINGS - 1, Math.max(0, Math.round(t * (LIMB_RINGS - 1))));
    const frame = sampleLimbCenterline(start, mid, end, t);
    const rel = new THREE.Vector3().subVectors(p, frame.center);
    const u = rel.dot(frame.uAxis);
    const v = rel.dot(frame.vAxis);
    const rad = Math.hypot(u, v);
    if (rad > 0.22) return;
    const phi = Math.atan2(v, u);
    const normPhi = (phi + Math.PI) / (Math.PI * 2);
    const seg = ((Math.round(normPhi * LIMB_SEGS) % LIMB_SEGS) + LIMB_SEGS) % LIMB_SEGS;
    const idx = ring * LIMB_SEGS + seg;
    if (rad > grid[idx]!) grid[idx] = rad;
  };

  const tmp = new THREE.Vector3();
  const shAbsX = Math.max(Math.abs(leftShoulder.x), Math.abs(rightShoulder.x));

  for (let i = 0; i < posAttr.count; i++) {
    let x = posAttr.getX(i);
    let y = posAttr.getY(i);
    let z = posAttr.getZ(i);
    for (let m = 0; m < morphPos.length; m++) {
      const w = infl[m] ?? 0;
      if (Math.abs(w) > 0.0001) {
        const attr = morphPos[m]!;
        x += attr.getX(i) * w;
        y += attr.getY(i) * w;
        z += attr.getZ(i) * w;
      }
    }
    baked[i * 3] = x;
    baked[i * 3 + 1] = y;
    baked[i * 3 + 2] = z;
    tmp.set(x, y, z);

    // Classify arms
    let isArmVert = false;
    if (x > leftShoulder.x - 0.02 && y > hipsPos.y - 0.08 && y < neckPos.y + 0.04) {
      const la = distToChain(tmp, leftShoulder, leftElbow, leftWrist);
      if (la.d < 0.095) {
        recordLimbPoint(tmp, la.t, leftShoulder, leftElbow, leftWrist, leftArmR);
        if (x > shAbsX + 0.015) isArmVert = true;
      }
    } else if (x < rightShoulder.x + 0.02 && y > hipsPos.y - 0.08 && y < neckPos.y + 0.04) {
      const ra = distToChain(tmp, rightShoulder, rightElbow, rightWrist);
      if (ra.d < 0.095) {
        recordLimbPoint(tmp, ra.t, rightShoulder, rightElbow, rightWrist, rightArmR);
        if (x < -(shAbsX + 0.015)) isArmVert = true;
      }
    }

    // Classify legs
    if (y < hipsPos.y + 0.04) {
      if (x >= -0.015) {
        const ll = distToChain(tmp, leftHip, leftKnee, leftAnkle);
        if (ll.d < 0.145) recordLimbPoint(tmp, ll.t, leftHip, leftKnee, leftAnkle, leftLegR);
      }
      if (x <= 0.015) {
        const rl = distToChain(tmp, rightHip, rightKnee, rightAnkle);
        if (rl.d < 0.145) recordLimbPoint(tmp, rl.t, rightHip, rightKnee, rightAnkle, rightLegR);
      }
    }

    // Classify torso + upper pelvis shell (excluding extended arm vertices!)
    if (y >= yMin && y <= yMax && !isArmVert) {
      const maxTorsoX = y > hipsPos.y + 0.08 ? shAbsX + 0.025 : 0.25;
      if (Math.abs(x) <= maxTorsoX) {
        vertIsTorso[i] = 1;
        recordTorsoPoint(x, y, z);
      }
    }
  }

  // Sample triangle midpoints & centroids on torso so curved chest/hips never dip under cloth
  const indexAttr = mesh.geometry.getIndex();
  if (indexAttr) {
    for (let t = 0; t < indexAttr.count; t += 3) {
      const i0 = indexAttr.getX(t);
      const i1 = indexAttr.getX(t + 1);
      const i2 = indexAttr.getX(t + 2);
      if (!vertIsTorso[i0] || !vertIsTorso[i1] || !vertIsTorso[i2]) continue;

      const x0 = baked[i0 * 3]!, y0 = baked[i0 * 3 + 1]!, z0 = baked[i0 * 3 + 2]!;
      const x1 = baked[i1 * 3]!, y1 = baked[i1 * 3 + 1]!, z1 = baked[i1 * 3 + 2]!;
      const x2 = baked[i2 * 3]!, y2 = baked[i2 * 3 + 1]!, z2 = baked[i2 * 3 + 2]!;

      recordTorsoPoint((x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5);
      recordTorsoPoint((x1 + x2) * 0.5, (y1 + y2) * 0.5, (z1 + z2) * 0.5);
      recordTorsoPoint((x2 + x0) * 0.5, (y2 + y0) * 0.5, (z2 + z0) * 0.5);
      recordTorsoPoint((x0 + x1 + x2) / 3, (y0 + y1 + y2) / 3, (z0 + z1 + z2) / 3);
    }
  }

  buildOuterGuaranteedEnvelope(torsoR, TORSO_RINGS, TORSO_SEGS, 6, 0.082);
  buildOuterGuaranteedEnvelope(leftArmR, LIMB_RINGS, LIMB_SEGS, 4, 0.036);
  buildOuterGuaranteedEnvelope(rightArmR, LIMB_RINGS, LIMB_SEGS, 4, 0.036);
  buildOuterGuaranteedEnvelope(leftLegR, LIMB_RINGS, LIMB_SEGS, 4, 0.048);
  buildOuterGuaranteedEnvelope(rightLegR, LIMB_RINGS, LIMB_SEGS, 4, 0.048);

  return {
    yMin,
    yMax,
    rings: TORSO_RINGS,
    segs: TORSO_SEGS,
    torsoR,
    neckY: neckPos.y,
    shoulderY,
    chestY: chestPos.y + 0.05,
    waistY: waistPos.y + 0.03,
    hipsY: hipsPos.y,
    leftArm: { start: leftShoulder, mid: leftElbow, end: leftWrist, rings: LIMB_RINGS, segs: LIMB_SEGS, radii: leftArmR },
    rightArm: { start: rightShoulder, mid: rightElbow, end: rightWrist, rings: LIMB_RINGS, segs: LIMB_SEGS, radii: rightArmR },
    leftLeg: { start: leftHip, mid: leftKnee, end: leftAnkle, rings: LIMB_RINGS, segs: LIMB_SEGS, radii: leftLegR },
    rightLeg: { start: rightHip, mid: rightKnee, end: rightAnkle, rings: LIMB_RINGS, segs: LIMB_SEGS, radii: rightLegR },
  };
}

function sampleTorsoBodyR(env: BodyEnvelope, y: number, theta: number): number {
  const clampedY = THREE.MathUtils.clamp(y, env.yMin, env.yMax);
  const fR = ((clampedY - env.yMin) / (env.yMax - env.yMin)) * (env.rings - 1);
  const r0 = Math.floor(fR);
  const r1 = Math.min(env.rings - 1, r0 + 1);
  const ty = fR - r0;

  let a = theta;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  const fS = ((a + Math.PI) / (Math.PI * 2)) * env.segs;
  const s0 = ((Math.floor(fS) % env.segs) + env.segs) % env.segs;
  const s1 = (s0 + 1) % env.segs;
  const ts = fS - Math.floor(fS);

  const v00 = env.torsoR[r0 * env.segs + s0]!;
  const v01 = env.torsoR[r0 * env.segs + s1]!;
  const v10 = env.torsoR[r1 * env.segs + s0]!;
  const v11 = env.torsoR[r1 * env.segs + s1]!;

  return (v00 * (1 - ts) + v01 * ts) * (1 - ty) + (v10 * (1 - ts) + v11 * ts) * ty;
}

function sampleLimbBodyR(limb: LimbEnvelope, t: number, phi: number): number {
  const fR = THREE.MathUtils.clamp(t, 0, 1) * (limb.rings - 1);
  const r0 = Math.floor(fR);
  const r1 = Math.min(limb.rings - 1, r0 + 1);
  const tr = fR - r0;

  let a = phi;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  const fS = ((a + Math.PI) / (Math.PI * 2)) * limb.segs;
  const s0 = ((Math.floor(fS) % limb.segs) + limb.segs) % limb.segs;
  const s1 = (s0 + 1) % limb.segs;
  const ts = fS - Math.floor(fS);

  const v00 = limb.radii[r0 * limb.segs + s0]!;
  const v01 = limb.radii[r0 * limb.segs + s1]!;
  const v10 = limb.radii[r1 * limb.segs + s0]!;
  const v11 = limb.radii[r1 * limb.segs + s1]!;

  return (v00 * (1 - ts) + v01 * ts) * (1 - tr) + (v10 * (1 - ts) + v11 * ts) * tr;
}

/**
 * Circular angular low-pass filter on a ring of radii so borders (necklines, hems, waistbands)
 * are razor-crisp, smooth, designer-grade curves with ZERO jagged teeth!
 */
function smoothRadiusRing(radii: Float32Array, passes: number, preserveMax = true) {
  const n = radii.length;
  const floor = new Float32Array(radii);
  const tmp = new Float32Array(n);
  for (let p = 0; p < passes; p++) {
    for (let j = 0; j < n; j++) {
      const l = radii[(j - 1 + n) % n]!;
      const c = radii[j]!;
      const r = radii[(j + 1) % n]!;
      const avg = c * 0.5 + (l + r) * 0.25;
      tmp[j] = preserveMax ? Math.max(avg, floor[j]!) : avg;
    }
    radii.set(tmp);
  }
}

function buildShrinkwrappedLimbMesh(
  limb: LimbEnvelope,
  tStart: number,
  tEnd: number,
  easeStart: number,
  easeEnd: number,
  drapeStraightness: number,
  creaseAmp: number,
  rings: number,
  segs: number,
  material: THREE.Material,
  cuffColorMat?: THREE.Material | null,
  cuffRatio = 0.0,
): THREE.Group {
  const grp = new THREE.Group();

  const buildSpan = (aStart: number, aEnd: number, mat: THREE.Material, extraEase: number, spanRings: number, capStart: boolean) => {
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    let topAvgR = 0;
    for (let s = 0; s < segs; s++) {
      topAvgR += sampleLimbBodyR(limb, Math.max(0.06, aStart), (s / segs) * Math.PI * 2 - Math.PI);
    }
    topAvgR /= segs;

    const ringRadii = new Float32Array(segs);

    for (let i = 0; i <= spanRings; i++) {
      const f = i / spanRings;
      const t = THREE.MathUtils.lerp(aStart, aEnd, f);
      const frame = sampleLimbCenterline(limb.start, limb.mid, limb.end, t);
      const baseEase = THREE.MathUtils.lerp(easeStart, easeEnd, (t - tStart) / Math.max(0.01, tEnd - tStart)) + extraEase;
      const capTaper = capStart && i === 0 ? 0.55 : capStart && i === 1 ? 0.90 : 1.0;

      for (let j = 0; j < segs; j++) {
        const phi = (j / segs) * Math.PI * 2 - Math.PI;
        const bodyR = sampleLimbBodyR(limb, THREE.MathUtils.clamp(t, 0, 1), phi);
        const relaxed = Math.max(
          bodyR + baseEase,
          THREE.MathUtils.lerp(bodyR + baseEase, topAvgR * 0.90 + baseEase, drapeStraightness * f),
        );
        const fold = Math.sin(phi * 5 + t * 8) * creaseAmp * Math.sin(f * Math.PI);
        ringRadii[j] = (relaxed + fold) * capTaper;
      }

      // Smooth cuff / opening ring cleanly
      if (i === spanRings) smoothRadiusRing(ringRadii, 4, true);

      for (let j = 0; j <= segs; j++) {
        const u = j / segs;
        const phi = u * Math.PI * 2 - Math.PI;
        const r = ringRadii[j % segs]!;
        const vx = frame.center.x + (frame.uAxis.x * Math.cos(phi) + frame.vAxis.x * Math.sin(phi)) * r;
        const vy = frame.center.y + (frame.uAxis.y * Math.cos(phi) + frame.vAxis.y * Math.sin(phi)) * r;
        const vz = frame.center.z + (frame.uAxis.z * Math.cos(phi) + frame.vAxis.z * Math.sin(phi)) * r;
        positions.push(vx, vy, vz);
        uvs.push(u, f);
      }
    }

    const stride = segs + 1;
    for (let i = 0; i < spanRings; i++) {
      for (let j = 0; j < segs; j++) {
        const a = i * stride + j;
        const b = a + 1;
        const c = (i + 1) * stride + j;
        const d = c + 1;
        indices.push(a, b, c);
        indices.push(b, d, c);
      }
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geom.setIndex(indices);
    geom.computeVertexNormals();
    grp.add(new THREE.Mesh(geom, mat));
  };

  if (cuffColorMat && cuffRatio > 0) {
    const splitT = THREE.MathUtils.lerp(tStart, tEnd, 1 - cuffRatio);
    buildSpan(tStart, splitT, material, 0, Math.max(8, rings - 4), true);
    buildSpan(splitT - 0.015, tEnd, cuffColorMat, -0.003, 6, false);
  } else {
    buildSpan(tStart, tEnd, material, 0, rings, true);
  }

  return grp;
}

/**
 * Generates a Blender-grade shrinkwrapped & cloth-draped 3D garment directly from xbot.glb's
 * outer-guaranteed BodyEnvelope, with zero poke-through, razor-smooth hems/necklines,
 * sculpted continuous coat lapels, and PBR cloth sheen + micro-weave bump maps!
 */
export function buildShrinkwrappedGarment(
  garmentType: CreateGarmentType,
  fabric: FabricItem,
  details: CreateGarmentDetails,
  env: BodyEnvelope,
  bodyType: 'female' | 'male' | 'neutral' = 'female',
  basewearOnly = false,
  graphicImageUrl?: string | null,
  onTextureUpdated?: () => void,
): {
  group: THREE.Group;
  textures: THREE.Texture[];
  clothSims: VerletClothSimulation[];
  physicsProfile: ClothMaterialPhysics;
} {
  const group = new THREE.Group();
  const clothSims: VerletClothSimulation[] = [];
  const physicsProfile = getClothPhysicsProfile(fabric.materialType, fabric.texturePattern, fabric.weightGsm);
  const { map, plainMap, bumpMap } = buildFabricPbrMaps(fabric, details, garmentType, graphicImageUrl, onTextureUpdated);

  const isSatin = fabric.texturePattern === 'satin';
  const isFleece = fabric.texturePattern === 'fleece' || fabric.texturePattern === 'boucle';
  const isDenim = fabric.materialType === 'Деним' || garmentType === 'jeans';

  // Clean plain fabric (NO torso graphic/text print) for sleeves, cuffs, lapels, pockets, and trim bands
  const fabricMat = new THREE.MeshPhysicalMaterial({
    map: plainMap,
    bumpMap,
    bumpScale: isDenim ? 0.0048 : isSatin ? 0.0012 : isFleece ? 0.0052 : 0.0030,
    roughness: isDenim ? 0.86 : isSatin ? 0.30 : isFleece ? 0.90 : 0.76,
    metalness: isSatin ? 0.08 : 0.0,
    sheen: isDenim ? 0.24 : isSatin ? 0.35 : 0.62,
    sheenRoughness: isDenim ? 0.85 : isSatin ? 0.40 : 0.72,
    sheenColor: new THREE.Color(fabric.hex).lerp(new THREE.Color(0xffffff), isDenim ? 0.18 : 0.35),
    side: THREE.DoubleSide,
  });

  // Torso/skirt/coat material with per-vertex Blender-style fold-valley Ambient Occlusion shading + torso print/graphic
  const clothAoMat = fabricMat.clone();
  clothAoMat.map = map;
  clothAoMat.vertexColors = true;

  const trimMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(fabric.secondaryHex),
    bumpMap,
    bumpScale: 0.0024,
    roughness: isSatin ? 0.34 : 0.80,
    sheen: 0.45,
    sheenRoughness: 0.75,
    sheenColor: new THREE.Color(fabric.secondaryHex).lerp(new THREE.Color(0xffffff), 0.25),
    side: THREE.DoubleSide,
  });

  const hardwareMat = new THREE.MeshStandardMaterial({
    color: isLightHex(fabric.hex) ? 0x27272a : 0xe4e4e7,
    roughness: 0.26,
    metalness: 0.78,
  });

  const accentMat = new THREE.MeshStandardMaterial({
    color: fabric.materialType === 'Деним' ? 0xc89b55 : new THREE.Color(fabric.secondaryHex),
    roughness: 0.48,
  });

  const laceZones = details.laceZones ?? [];
  const hasLace = laceZones.length > 0;
  const laceTex = hasLace ? buildScallopedLaceTexture(fabric.hex) : null;
  const laceMat = laceTex
    ? new THREE.MeshPhysicalMaterial({
        map: laceTex,
        transparent: true,
        alphaTest: 0.14,
        roughness: 0.62,
        sheen: 0.5,
        side: THREE.DoubleSide,
      })
    : null;
  const allTextures: THREE.Texture[] = [map, bumpMap];
  if (plainMap !== map) allTextures.push(plainMap);
  if (laceTex) allTextures.push(laceTex);

  // UV-mapped scalloped lace border hanging below any hem (v=1 top stitched seam, v=0 scalloped bottom)
  const buildHemLaceBand = (
    sampleR: (y: number, theta: number) => number,
    yAttach: number,
    height: number,
    flareOut: number,
    segs: number,
    mat: THREE.Material,
  ) => {
    const pos: number[] = [];
    const uvs: number[] = [];
    const idx: number[] = [];
    const yBot = Math.max(0.05, yAttach - height);
    for (let i = 0; i <= 1; i++) {
      const y = i === 0 ? yBot : yAttach + 0.008;
      const v = i; // 0 = scalloped bottom edge, 1 = top stitched edge
      for (let j = 0; j <= segs; j++) {
        const u = j / segs;
        const theta = u * Math.PI * 2 - Math.PI;
        const r = sampleR(yAttach, theta) + 0.0045 + (i === 0 ? flareOut : 0);
        pos.push(Math.sin(theta) * r, y, Math.cos(theta) * r);
        uvs.push(u, v);
      }
    }
    const stride = segs + 1;
    for (let j = 0; j < segs; j++) {
      idx.push(j, j + 1, j + stride, j + 1, j + stride + 1, j + stride);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return new THREE.Mesh(g, mat);
  };

  // UV-mapped scalloped lace trim hugging the collarbone / neckline
  const buildNecklineLaceBand = (
    sampleCollar: (theta: number) => { r: number; y: number },
    dropH: number,
    segs: number,
    mat: THREE.Material,
  ) => {
    const pos: number[] = [];
    const uvs: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i <= 1; i++) {
      const v = i; // 1 = top edge along collarbone, 0 = scalloped drop onto upper chest
      for (let j = 0; j <= segs; j++) {
        const u = j / segs;
        const theta = u * Math.PI * 2 - Math.PI;
        const c = sampleCollar(theta);
        const y = i === 1 ? c.y - 0.003 : c.y - dropH;
        const r = c.r + (i === 1 ? 0.0025 : 0.016);
        pos.push(Math.sin(theta) * r, y, Math.cos(theta) * r);
        uvs.push(u, v);
      }
    }
    const stride = segs + 1;
    for (let j = 0; j < segs; j++) {
      idx.push(j, j + 1, j + stride, j + 1, j + stride + 1, j + stride);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return new THREE.Mesh(g, mat);
  };

  // UV-mapped scalloped lace flounce cuff around sleeve openings
  const buildSleeveLaceCuff = (
    arm: LimbEnvelope,
    endT: number,
    ease: number,
    mat: THREE.Material,
  ) => {
    const segs = 28;
    const pos: number[] = [];
    const uvs: number[] = [];
    const idx: number[] = [];
    const tTop = Math.max(0.05, endT - 0.02);
    const tBot = Math.min(0.99, endT + 0.068);
    for (let i = 0; i <= 1; i++) {
      const t = i === 1 ? tTop : tBot;
      const fr = sampleLimbCenterline(arm.start, arm.mid, arm.end, Math.min(1, t));
      const extraLen = t > 1 ? (t - 1) * arm.mid.distanceTo(arm.end) : 0;
      const center = fr.center.clone().addScaledVector(fr.tangent, extraLen);
      for (let j = 0; j <= segs; j++) {
        const u = j / segs;
        const phi = u * Math.PI * 2 - Math.PI;
        const r = sampleLimbBodyR(arm, Math.min(1, t), phi) + ease + (i === 0 ? 0.007 : 0.002);
        pos.push(
          center.x + (fr.uAxis.x * Math.cos(phi) + fr.vAxis.x * Math.sin(phi)) * r,
          center.y + (fr.uAxis.y * Math.cos(phi) + fr.vAxis.y * Math.sin(phi)) * r,
          center.z + (fr.uAxis.z * Math.cos(phi) + fr.vAxis.z * Math.sin(phi)) * r,
        );
        uvs.push(u, i);
      }
    }
    const stride = segs + 1;
    for (let j = 0; j < segs; j++) {
      idx.push(j, j + 1, j + stride, j + 1, j + stride + 1, j + stride);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return new THREE.Mesh(g, mat);
  };

  const fitAdd =
    details.fit === 'oversized'
      ? 0.022
      : details.fit === 'relaxed'
        ? 0.012
        : details.fit === 'slim'
          ? 0.002
          : 0.006;

  const lengthAdjustM = THREE.MathUtils.clamp((details.lengthAdjustCm ?? 0) * 0.01, -0.24, 0.24);
  const lenDelta =
    details.length === 'cropped'
      ? -0.18
      : details.length === 'elongated'
        ? 0.14
        : details.length === 'midi'
          ? 0.28
          : details.length === 'maxi'
            ? 0.44
            : 0;

  const isBottom = garmentType === 'trousers' || garmentType === 'jeans' || garmentType === 'skirt';

  // Builds a smooth, outer-guaranteed torso/skirt/coat shell with pinned smooth border rings
  const buildContouredTorsoMesh = (opts: {
    yBottom: number;
    yTopBack: number;
    neckDropFront: number;
    baseEase: number;
    drapeFromChest: number;
    hemFlare: number;
    pleatAmp: number;
    foldAmp: number;
    rings: number;
    segs: number;
    skipClothSim?: boolean;
    silhouette?: string;
    isPuffer?: boolean;
    isPeplum?: boolean;
    isCape?: boolean;
    hemMode?: 'standard' | 'high_low' | 'asymmetric';
  }): { mesh: THREE.Mesh; sampleR: (y: number, theta: number) => number; sampleCollar: (theta: number) => { r: number; y: number } } => {
    const {
      yBottom,
      yTopBack,
      neckDropFront,
      baseEase,
      drapeFromChest,
      hemFlare,
      pleatAmp,
      foldAmp,
      rings,
      segs,
      silhouette,
      isPuffer,
      isPeplum,
      isCape,
      hemMode,
    } = opts;

    const anchorY = Math.max(env.yMin + 0.04, env.hipsY - 0.035);
    const chestRef = new Float32Array(segs);
    const hipRef = new Float32Array(segs);
    const anchorRef = new Float32Array(segs);
    for (let j = 0; j < segs; j++) {
      const theta = (j / segs) * Math.PI * 2 - Math.PI;
      chestRef[j] = sampleTorsoBodyR(env, env.chestY, theta);
      hipRef[j] = sampleTorsoBodyR(env, env.hipsY, theta);
    }
    smoothRadiusRing(hipRef, 4, true);

    const evalUpperRadius = (y: number, theta: number, segIdx: number): number => {
      const chestR = chestRef[segIdx]!;
      const hipR = hipRef[segIdx]!;
      const hipZone = isBottom ? 0 : Math.exp(-Math.pow((y - (env.hipsY - 0.02)) / 0.14, 2));
      const upperZone = isBottom ? 0 : Math.exp(-Math.pow((y - (env.shoulderY - 0.02)) / 0.10, 2));
      const zoneMargin = hipZone * 0.007 + upperZone * 0.005;
      const bodyR = sampleTorsoBodyR(env, y, theta);
      const belowChest = THREE.MathUtils.clamp((env.chestY - y) / Math.max(0.15, env.chestY - yBottom), 0, 1);
      const relaxedBody = Math.max(
        bodyR,
        THREE.MathUtils.lerp(bodyR, Math.max(chestR * 0.96, hipR * 0.98), drapeFromChest * belowChest),
      );
      const topFactor = THREE.MathUtils.clamp((yTopBack - y) / 0.08, 0.85, 1.0);
      return relaxedBody + baseEase * topFactor + zoneMargin;
    };

    // Exact C0/C1-continuous gravity-drape anchor ring at widest hip/glute contour (ZERO butt shelf!)
    for (let j = 0; j < segs; j++) {
      const theta = (j / segs) * Math.PI * 2 - Math.PI;
      const hipVal = evalUpperRadius(env.hipsY, theta, j);
      const anchorVal = evalUpperRadius(anchorY, theta, j);
      anchorRef[j] = Math.max(hipVal, anchorVal);
    }
    smoothRadiusRing(anchorRef, 5, true);

    const evalRadius = (y: number, theta: number): number => {
      const normTheta = ((theta + Math.PI) / (Math.PI * 2) + 10) % 1;
      const segIdx = ((Math.round(normTheta * segs) % segs) + segs) % segs;

      let r: number;
      if (y >= anchorY) {
        r = evalUpperRadius(y, theta, segIdx);
      } else {
        // True Blender-style gravity drape: hang smoothly from hip/glute anchor contour without caving under glutes
        const belowHipFrac = THREE.MathUtils.clamp((anchorY - y) / Math.max(0.18, anchorY - yBottom), 0, 1);
        const smoothFlare = Math.pow(belowHipFrac, 1.25);
        const startR = anchorRef[segIdx]!;
        const bodyFloorR = y >= env.yMin ? sampleTorsoBodyR(env, y, theta) + baseEase * 0.9 : 0;
        const baseDrapeR = Math.max(startR, bodyFloorR);

        let extraSilhouetteR = 0;
        let localFlare = hemFlare;
        let pleat = 0;

        if (silhouette === 'pencil') {
          localFlare = -0.04;
          pleat = Math.sin(theta * 6) * 0.002 * smoothFlare;
        } else if (silhouette === 'circle') {
          localFlare = Math.max(hemFlare, 0.56);
          pleat = (Math.sin(theta * 10) * 0.55 + Math.sin(theta * 15) * 0.45) * 0.026 * smoothFlare;
        } else if (silhouette === 'pleated') {
          localFlare = Math.max(hemFlare, 0.36);
          pleat = Math.sin(theta * 26) * 0.013 * Math.pow(belowHipFrac, 0.85);
        } else if (silhouette === 'mermaid') {
          if (belowHipFrac < 0.56) {
            localFlare = -0.02;
          } else {
            const tailFrac = (belowHipFrac - 0.56) / 0.44;
            localFlare = Math.pow(tailFrac, 1.3) * 0.52;
            pleat = Math.sin(theta * 9) * 0.020 * tailFrac;
          }
        } else if (silhouette === 'bubble' || silhouette === 'tulip') {
          localFlare = 0.04;
          extraSilhouetteR = Math.sin(belowHipFrac * Math.PI) * (silhouette === 'bubble' ? 0.068 : 0.042);
        } else if (silhouette === 'tiered') {
          localFlare = Math.max(hemFlare, 0.42);
          extraSilhouetteR = Math.abs(Math.sin(belowHipFrac * 3 * Math.PI)) * 0.020;
          pleat = Math.sin(theta * 12) * 0.014 * smoothFlare;
        } else {
          const pleatWave =
            Math.sin(theta * 8) * 0.50 +
            Math.sin(theta * 13 + 0.7) * 0.32 +
            Math.sin(theta * 5 - 0.5) * 0.18;
          pleat = pleatWave * pleatAmp * smoothFlare;
        }

        const flaredR = baseDrapeR * (1 + localFlare * smoothFlare) + extraSilhouetteR;
        r = Math.max(bodyFloorR, flaredR + pleat);
      }

      // Structured garment modifiers: puffer quilted baffles, peplum waist flare, cape/poncho sweep
      const heightFrac = THREE.MathUtils.clamp((yTopBack - y) / Math.max(0.2, yTopBack - yBottom), 0, 1);
      if (isPuffer) {
        r += 0.020 + Math.abs(Math.sin(heightFrac * 6 * Math.PI)) * 0.016;
      }
      if (isPeplum && heightFrac > 0.68) {
        const pepFrac = (heightFrac - 0.68) / 0.32;
        r += Math.pow(pepFrac, 1.15) * 0.056 + Math.sin(theta * 9) * 0.009 * pepFrac;
      }
      if (isCape) {
        r += Math.pow(heightFrac, 0.9) * 0.135;
      }

      const borderFade = Math.sin(heightFrac * Math.PI);
      const subtleFolds =
        (Math.sin(theta * 7 + y * 5) * 0.6 + Math.sin(theta * 13 - y * 3) * 0.4) * foldAmp * borderFade;
      return r + subtleFolds;
    };

    // Precompute vertical body rings + (for tops) 5 domed shoulder-yoke rings closing cleanly onto the neck base!
    const hasShoulderYoke = !isBottom && yTopBack > env.shoulderY;
    const yokeRings = hasShoulderYoke ? 5 : 0;
    const totalRings = rings + yokeRings;
    const gridR: Float32Array[] = [];
    const gridY: Float32Array[] = [];

    for (let i = 0; i <= rings; i++) {
      const v = i / rings;
      const rRow = new Float32Array(segs);
      const yRow = new Float32Array(segs);
      for (let j = 0; j < segs; j++) {
        const theta = (j / segs) * Math.PI * 2 - Math.PI;
        const frontMask = Math.pow(Math.max(0, Math.cos(theta)), 1.6);
        const yTopAtAngle = yTopBack - neckDropFront * frontMask;
        let yBottomAtAngle = yBottom;
        if (hemMode === 'high_low') {
          yBottomAtAngle = yBottom + Math.max(0, Math.cos(theta)) * 0.15;
        } else if (hemMode === 'asymmetric') {
          yBottomAtAngle = yBottom + Math.sin(theta) * 0.075;
        }
        const y = THREE.MathUtils.lerp(yBottomAtAngle, yTopAtAngle, v);
        yRow[j] = y;
        rRow[j] = evalRadius(y, theta);
      }
      const passes = i <= 3 || i >= rings - 2 ? 6 : 2;
      smoothRadiusRing(rRow, passes, true);
      gridR.push(rRow);
      gridY.push(yRow);
    }

    // 5-pass vertical C2 smoothing across body rings (guaranteeing silky silhouette with zero hip/butt kinks!)
    const tmpCol = new Float32Array(rings + 1);
    for (let pass = 0; pass < 5; pass++) {
      for (let j = 0; j < segs; j++) {
        const theta = (j / segs) * Math.PI * 2 - Math.PI;
        for (let i = 0; i <= rings; i++) tmpCol[i] = gridR[i]![j]!;
        for (let i = 1; i < rings; i++) {
          const smoothed = tmpCol[i - 1]! * 0.25 + tmpCol[i]! * 0.5 + tmpCol[i + 1]! * 0.25;
          const y = gridY[i]![j]!;
          const minBody = y >= env.yMin ? sampleTorsoBodyR(env, y, theta) + 0.008 : 0;
          gridR[i]![j] = Math.max(smoothed, minBody);
        }
      }
    }

    // REAL BLENDER SHOULDER YOKE: 5 rings curving UP & INWARD over the trapezius/deltoid tops
    // directly into a snug anatomical circular neckline hugging the base of the neck!
    if (hasShoulderYoke) {
      const baseRRow = gridR[rings]!;
      const baseYRow = gridY[rings]!;
      for (let k = 1; k <= yokeRings; k++) {
        const t = k / yokeRings; // 0 -> 1 from outer shoulder ridge to snug neck collar
        // Arch gently UP over the trapezius (sin arch + subtle rise toward neck base)
        const riseT = Math.pow(t, 0.72);
        // Pull radius smoothly inward ONLY as we clear the top of the shoulders (concavely domed over deltoid!)
        const inwardT = Math.pow(t, 1.35);
        const rRow = new Float32Array(segs);
        const yRow = new Float32Array(segs);
        for (let j = 0; j < segs; j++) {
          const theta = (j / segs) * Math.PI * 2 - Math.PI;
          const frontMask = Math.pow(Math.max(0, Math.cos(theta)), 1.6);
          const sideMask = Math.abs(Math.sin(theta));
          // True circular neck base (~8.2cm radius)
          const neckR = 0.080 + sideMask * 0.008 + Math.max(0, Math.cos(theta)) * 0.004;
          const startR = baseRRow[j]!;
          rRow[j] = THREE.MathUtils.lerp(startR, Math.min(startR, neckR), inwardT);

          // Smoothly follow trapezius/deltoid tops (~+2.2cm at sides/back, curving cleanly down at front neckline)
          const shoulderClearance = 0.022 * (1 - frontMask * 0.65);
          const arch = Math.sin(t * Math.PI) * 0.008 * (0.35 + sideMask * 0.65);
          yRow[j] = baseYRow[j]! + shoulderClearance * riseT + arch;
        }
        smoothRadiusRing(rRow, 6, false);
        gridR.push(rRow);
        gridY.push(yRow);
      }
    }

    const positions: number[] = [];
    const uvs: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];

    // Compute per-vertex Blender-style fold-valley Ambient Occlusion & tailored contact shadows
    for (let i = 0; i <= totalRings; i++) {
      const v = i / totalRings;
      const rRow = gridR[i]!;
      const yRow = gridY[i]!;
      // Ring baseline for measuring local fold crevices vs outward light-catching ridges
      const baseRow = new Float32Array(rRow);
      smoothRadiusRing(baseRow, 10, true);

      for (let j = 0; j <= segs; j++) {
        const u = j / segs;
        const theta = u * Math.PI * 2 - Math.PI;
        const idxJ = j % segs;
        const r = rRow[idxJ]!;
        const y = yRow[idxJ]!;
        positions.push(Math.sin(theta) * r, y, Math.cos(theta) * r);
        uvs.push(u, v);

        // Crevice AO: inward cloth valleys darken realistically, outward fold ridges catch soft studio sheen
        const foldDelta = r - baseRow[idxJ]!;
        const foldAo = THREE.MathUtils.clamp(1.0 + foldDelta * 14.0, 0.76, 1.07);
        // Subtle under-bust & waist contact occlusion + crisp hem weight shadow
        const underBustShadow = Math.exp(-Math.pow((y - (env.chestY - 0.09)) / 0.05, 2)) * 0.06;
        const underArmShadow =
          Math.exp(-Math.pow((y - (env.shoulderY - 0.11)) / 0.07, 2)) *
          Math.pow(Math.abs(Math.sin(theta)), 4) *
          0.09;
        const ao = THREE.MathUtils.clamp(foldAo * (1 - underBustShadow - underArmShadow), 0.72, 1.08);
        // Linear RGB vertex color (multiply with sRGB texture smoothly)
        const linAo = Math.pow(ao, 2.2);
        colors.push(linAo, linAo, linAo);
      }
    }

    const stride = segs + 1;
    for (let i = 0; i < totalRings; i++) {
      for (let j = 0; j < segs; j++) {
        const a = i * stride + j;
        const b = a + 1;
        const c = (i + 1) * stride + j;
        const d = c + 1;
        indices.push(a, b, c);
        indices.push(b, d, c);
      }
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geom.setIndex(indices);
    geom.computeVertexNormals();

    // Expose top collar ring (actual snug neckline!) so collar rib trims hug the neck directly!
    const topCollarR = gridR[totalRings]!;
    const topCollarY = gridY[totalRings]!;
    const sampleCollar = (theta: number) => {
      const normT = ((theta + Math.PI) / (Math.PI * 2) + 10) % 1;
      const idx = ((Math.round(normT * segs) % segs) + segs) % segs;
      return { r: topCollarR[idx]!, y: topCollarY[idx]! };
    };

    // Per-vertex hard body collision radius for real-time Verlet cloth physics (zero skin poke-through during spin/wind!)
    const minRadiusPerVert = new Float32Array((totalRings + 1) * stride);
    for (let i = 0; i <= totalRings; i++) {
      const yRow = gridY[i]!;
      const rRow = gridR[i]!;
      for (let j = 0; j <= segs; j++) {
        const theta = (j / segs) * Math.PI * 2 - Math.PI;
        const y = yRow[j % segs]!;
        const bodyR = y >= env.yMin ? sampleTorsoBodyR(env, y, theta) + 0.011 : 0.14;
        // Never allow cloth to shrink closer than body + 11mm (and keep natural rest clearance below hips)
        minRadiusPerVert[i * stride + j] = Math.min(rRow[j % segs]! * 0.985, Math.max(bodyR, 0.12));
      }
    }

    const mesh = new THREE.Mesh(geom, clothAoMat);
    const isLongDrape = garmentType === 'coat' || garmentType === 'dress' || garmentType === 'skirt';
    const pinTopRings = isBottom
      ? 4
      : Math.max(yokeRings + Math.round(rings * (isLongDrape ? 0.34 : 0.44)), yokeRings + 6);

    if (!opts.skipClothSim) {
      clothSims.push(
        new VerletClothSimulation({
          geometry: geom,
          rings: totalRings,
          segs,
          pinTopRings,
          pinBottomRings: garmentType === 'hoodie' || garmentType === 'jacket' ? 4 : 0,
          profile: physicsProfile,
          minRadiusPerVert,
          isLongDrape,
        }),
      );
    }

    return { mesh, sampleR: evalRadius, sampleCollar };
  };

  // Builds a crisp 3D rolled collar rib hugging the exact snug top collar ring of the shoulder yoke
  const buildCollarRingBand = (
    sampleCollar: (theta: number) => { r: number; y: number },
    bandHeight: number,
    radialOffset: number,
    segs: number,
    mat: THREE.Material,
  ): THREE.Mesh => {
    const positions: number[] = [];
    const indices: number[] = [];
    const subRings = 4;

    for (let i = 0; i <= subRings; i++) {
      const f = i / subRings;
      const bulge = Math.sin(f * Math.PI) * 0.003;
      for (let j = 0; j <= segs; j++) {
        const theta = (j / segs) * Math.PI * 2 - Math.PI;
        const c = sampleCollar(theta);
        const r = c.r + radialOffset + bulge;
        const y = c.y - (1 - f) * bandHeight + bandHeight * 0.35;
        positions.push(Math.sin(theta) * r, y, Math.cos(theta) * r);
      }
    }

    const stride = segs + 1;
    for (let i = 0; i < subRings; i++) {
      for (let j = 0; j < segs; j++) {
        const a = i * stride + j;
        const b = a + 1;
        const c = (i + 1) * stride + j;
        const d = c + 1;
        indices.push(a, b, c);
        indices.push(b, d, c);
      }
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setIndex(indices);
    geom.computeVertexNormals();
    return new THREE.Mesh(geom, mat);
  };

  // Builds a crisp, smooth 3D rolled collar / waistband / hem rib directly aligned to the contoured ring (with UVs so textured fabricMat never renders white!)
  const buildTrimBand = (
    sampleR: (y: number, theta: number) => number,
    yTopBack: number,
    neckDropFront: number,
    bandHeight: number,
    radialOffset: number,
    segs: number,
    mat: THREE.Material,
  ): THREE.Mesh => {
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    const subRings = 4;

    for (let i = 0; i <= subRings; i++) {
      const f = i / subRings;
      const bulge = Math.sin(f * Math.PI) * 0.003;
      const row = new Float32Array(segs);
      const yRow = new Float32Array(segs);
      for (let j = 0; j < segs; j++) {
        const theta = (j / segs) * Math.PI * 2 - Math.PI;
        const frontMask = Math.pow(Math.max(0, Math.cos(theta)), 1.6);
        const y = yTopBack - neckDropFront * frontMask - (1 - f) * bandHeight;
        yRow[j] = y;
        row[j] = sampleR(y, theta) + radialOffset + bulge;
      }
      smoothRadiusRing(row, 6, true);
      for (let j = 0; j <= segs; j++) {
        const theta = (j / segs) * Math.PI * 2 - Math.PI;
        const r = row[j % segs]!;
        const y = yRow[j % segs]!;
        positions.push(Math.sin(theta) * r, y, Math.cos(theta) * r);
        uvs.push(j / segs, f);
      }
    }

    const stride = segs + 1;
    for (let i = 0; i < subRings; i++) {
      for (let j = 0; j < segs; j++) {
        const a = i * stride + j;
        const b = a + 1;
        const c = (i + 1) * stride + j;
        const d = c + 1;
        indices.push(a, b, c);
        indices.push(b, d, c);
      }
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geom.setIndex(indices);
    geom.computeVertexNormals();
    return new THREE.Mesh(geom, mat);
  };

  // Helper: builds sleek, flush, surface-conforming folded lapels (ZERO floating rectangular tabs!)
  const buildFlushLapels = (
    sampleR: (y: number, theta: number) => number,
    yTop: number,
    yEnd: number,
    maxArc: number,
    withAccentPiping: boolean,
  ) => {
    for (const side of [-1, 1]) {
      const rows = 10;
      const cols = 6;
      const pos: number[] = [];
      const idx: number[] = [];

      for (let r = 0; r <= rows; r++) {
        const vf = r / rows; // 0 = bottom button point, 1 = collar top
        const y = THREE.MathUtils.lerp(yEnd, yTop, vf);
        // Lapel widens from center button up to notch peak at ~65%, then curves into neck collar
        const innerArc = THREE.MathUtils.lerp(0.02, 0.24, Math.pow(vf, 1.2));
        const widthArc = Math.sin(Math.pow(vf, 0.72) * Math.PI * 0.92) * maxArc;
        const outerArc = innerArc + widthArc;

        for (let c = 0; c <= cols; c++) {
          const cf = c / cols;
          const theta = side * THREE.MathUtils.lerp(innerArc, outerArc, cf);
          // Slight 3D lifted fold along the outer lapel edge
          const lift = 0.0055 + Math.sin(cf * Math.PI) * 0.0045;
          const rad = sampleR(y, theta) + lift;
          pos.push(Math.sin(theta) * rad, y, Math.cos(theta) * rad);
        }
      }

      const st = cols + 1;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const a = r * st + c;
          const b = a + 1;
          const d = (r + 1) * st + c;
          if (side > 0) idx.push(a, b, d, b, d + 1, d);
          else idx.push(a, d, b, b, d, d + 1);
        }
      }

      const geom = new THREE.BufferGeometry();
      geom.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geom.setIndex(idx);
      geom.computeVertexNormals();
      group.add(new THREE.Mesh(geom, trimMat));
    }

    if (withAccentPiping) {
      for (const side of [-1, 1] as const) {
        const pts: THREE.Vector3[] = [];
        for (let k = 0; k <= 10; k++) {
          const vf = k / 10;
          const y = THREE.MathUtils.lerp(yEnd, yTop - 0.01, vf);
          const theta = side * THREE.MathUtils.lerp(0.02, 0.24, Math.pow(vf, 1.2));
          const rad = sampleR(y, theta) + 0.0082;
          pts.push(new THREE.Vector3(Math.sin(theta) * rad, y, Math.cos(theta) * rad));
        }
        const curve = new THREE.CatmullRomCurve3(pts);
        group.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.0024, 8, false), accentMat));
      }
    }
  };

  // Exact Sutherland-Hodgman polygon clipper on posed xbot.glb triangles:
  // produces razor-smooth analytical necklines, curved sleeveless armholes, over-the-shoulder straps,
  // waistbands, and short-shorts thigh hems that hug xbot.glb's REAL 3D anatomy at 0°, 90°, 180°, 270°!
  const buildClippedBodyShellMesh = (
    shell: BakedBodyShell,
    opts: {
      clipFns: Array<(x: number, y: number, z: number) => number>;
      includeLegs: boolean;
      offsetSurface: number;
      offsetJoint: number;
      material: THREE.Material;
    },
  ): THREE.Mesh => {
    interface ClipVert {
      x: number;
      y: number;
      z: number;
      nx: number;
      ny: number;
      nz: number;
    }

    const { positions, normals, sourceKind, regionKind } = shell;
    const triCount = sourceKind.length;
    const outPos: number[] = [];
    const outNorm: number[] = [];

    for (let t = 0; t < triCount; t++) {
      if (!opts.includeLegs && regionKind[t] === 1) continue;
      const base = t * 9;
      let poly: ClipVert[] = [
        {
          x: positions[base]!,
          y: positions[base + 1]!,
          z: positions[base + 2]!,
          nx: normals[base]!,
          ny: normals[base + 1]!,
          nz: normals[base + 2]!,
        },
        {
          x: positions[base + 3]!,
          y: positions[base + 4]!,
          z: positions[base + 5]!,
          nx: normals[base + 3]!,
          ny: normals[base + 4]!,
          nz: normals[base + 5]!,
        },
        {
          x: positions[base + 6]!,
          y: positions[base + 7]!,
          z: positions[base + 8]!,
          nx: normals[base + 6]!,
          ny: normals[base + 7]!,
          nz: normals[base + 8]!,
        },
      ];

      for (let c = 0; c < opts.clipFns.length && poly.length >= 3; c++) {
        const fn = opts.clipFns[c]!;
        const nextPoly: ClipVert[] = [];
        const n = poly.length;
        for (let i = 0; i < n; i++) {
          const curr = poly[i]!;
          const next = poly[(i + 1) % n]!;
          const dCurr = fn(curr.x, curr.y, curr.z);
          const dNext = fn(next.x, next.y, next.z);
          const inCurr = dCurr <= 0;
          const inNext = dNext <= 0;
          if (inCurr) nextPoly.push(curr);
          if (inCurr !== inNext) {
            const denom = dCurr - dNext;
            const frac = Math.abs(denom) > 1e-7 ? THREE.MathUtils.clamp(dCurr / denom, 0, 1) : 0.5;
            const nx = curr.nx + (next.nx - curr.nx) * frac;
            const ny = curr.ny + (next.ny - curr.ny) * frac;
            const nz = curr.nz + (next.nz - curr.nz) * frac;
            const nLen = Math.hypot(nx, ny, nz) || 1;
            nextPoly.push({
              x: curr.x + (next.x - curr.x) * frac,
              y: curr.y + (next.y - curr.y) * frac,
              z: curr.z + (next.z - curr.z) * frac,
              nx: nx / nLen,
              ny: ny / nLen,
              nz: nz / nLen,
            });
          }
        }
        poly = nextPoly;
      }

      if (poly.length < 3) continue;
      const off = sourceKind[t] === 1 ? opts.offsetJoint : opts.offsetSurface;
      const p0 = poly[0]!;
      for (let i = 1; i + 1 < poly.length; i++) {
        const p1 = poly[i]!;
        const p2 = poly[i + 1]!;
        outPos.push(
          p0.x + p0.nx * off, p0.y + p0.ny * off, p0.z + p0.nz * off,
          p1.x + p1.nx * off, p1.y + p1.ny * off, p1.z + p1.nz * off,
          p2.x + p2.nx * off, p2.y + p2.ny * off, p2.z + p2.nz * off,
        );
        outNorm.push(
          p0.nx, p0.ny, p0.nz,
          p1.nx, p1.ny, p1.nz,
          p2.nx, p2.ny, p2.nz,
        );
      }
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(outPos, 3));
    geom.setAttribute('normal', new THREE.Float32BufferAttribute(outNorm, 3));
    return new THREE.Mesh(geom, opts.material);
  };

  // Shared anatomical second-skin fitted short black shorts:
  // Clipped directly from posed xbot.glb hips/glutes/upper-thighs so it hugs EVERY curve tightly
  // from 0°, 90°, 180°, 270° with ZERO duck-tail butt fin, ZERO skirt cone, and ZERO white crotch gap!
  const addFittedBlackBaseShorts = (topY: number) => {
    const shortsMat = new THREE.MeshStandardMaterial({
      color: 0x111114,
      roughness: 0.68,
      metalness: 0.05,
      side: THREE.DoubleSide,
    });
    const waistbandMat = new THREE.MeshStandardMaterial({
      color: 0x26262d,
      roughness: 0.72,
      metalness: 0.04,
      side: THREE.DoubleSide,
    });
    const safeTopY = Math.min(1.024, topY);
    const shortHemY = 0.742;

    if (env.bakedBasewearShell) {
      group.add(
        buildClippedBodyShellMesh(env.bakedBasewearShell, {
          clipFns: [
            (_x, y) => y - safeTopY,
            (_x, y) => shortHemY - y,
          ],
          includeLegs: true,
          offsetSurface: 0.0030,
          offsetJoint: 0.0034,
          material: shortsMat,
        }),
      );
      // Crisp 1.6cm athletic waistband trim dividing the shorts cleanly from the tank top (or bare male torso)
      group.add(
        buildClippedBodyShellMesh(env.bakedBasewearShell, {
          clipFns: [
            (_x, y) => y - (safeTopY + 0.002),
            (_x, y) => safeTopY - 0.016 - y,
          ],
          includeLegs: true,
          offsetSurface: 0.0038,
          offsetJoint: 0.0040,
          material: waistbandMat,
        }),
      );
      return;
    }

    // Synthetic unit-test fallback when bakedBasewearShell is absent
    for (const leg of [env.leftLeg, env.rightLeg]) {
      group.add(
        buildShrinkwrappedLimbMesh(leg, 0.0, 0.20, 0.0042, 0.0038, 0.0, 0.00015, 12, 28, shortsMat, null, 0),
      );
    }
  };

  // Shared anatomical second-skin fitted black tank top (чёрная приталенная майка):
  // One single continuous garment clipped directly from posed xbot.glb torso & shoulders with
  // real curved scoop neckline, sculpted sleeveless armholes, and continuous 3D straps wrapping
  // seamlessly over the shoulders at 0°, 90°, 180°, and 270°!
  const addFittedBlackTankTop = (bottomY: number) => {
    const tankMat = new THREE.MeshStandardMaterial({
      color: 0x1e1e24,
      roughness: 0.84,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    const yBottom = THREE.MathUtils.clamp(bottomY, 1.00, 1.18);

    if (env.bakedBasewearShell) {
      // 1. Upper tank top (bust, collarbone, curved sleeveless armholes, continuous over-shoulder straps & U-back)
      // clipped directly from posed xbot.glb Beta_Surface so straps wrap 100% anatomically over the real shoulders!
      group.add(
        buildClippedBodyShellMesh(env.bakedBasewearShell, {
          clipFns: [
            (_x, y) => Math.max(yBottom, 1.155) - y,
            (_x, y) => y - 1.434,
            (x, y) => {
              const t = THREE.MathUtils.clamp((y - 1.21) / (1.35 - 1.21), 0, 1);
              const s = t * t * (3 - 2 * t);
              const xMax = THREE.MathUtils.lerp(0.155, 0.106, s);
              return Math.abs(x) - xMax;
            },
            (x, y, z) => {
              const frontWeight = THREE.MathUtils.smoothstep(z, -0.085, 0.005);
              const neckLowY = THREE.MathUtils.lerp(1.320, 1.292, frontWeight);
              const neckHalfW = THREE.MathUtils.lerp(0.058, 0.062, frontWeight);
              const scoopDepth = THREE.MathUtils.lerp(0.105, 0.122, frontWeight);
              const u = Math.abs(x) / neckHalfW;
              return y - (neckLowY + u * u * scoopDepth);
            },
          ],
          includeLegs: false,
          offsetSurface: 0.0034,
          offsetJoint: 0.0038,
          material: tankMat,
        }),
      );

      // 2. Sleek anatomical waist bridge (yBottom .. 1.198) matched strictly to xbot's true waist cross-section
      // (rx ~0.095m at waist, rz ~0.092m front / 0.088m back — ZERO bloated pear bulge or back hump!)
      if (yBottom < 1.190) {
        const yTopBridge = 1.198;
        const rings = 18;
        const segs = 48;
        const pos: number[] = [];
        const idx: number[] = [];
        for (let i = 0; i <= rings; i++) {
          const f = i / rings; // 0 = bottom waist hem (yBottom), 1 = lower ribcage (1.198)
          const y = THREE.MathUtils.lerp(yBottom, yTopBridge, f);
          const waistIndent = Math.sin(f * Math.PI);
          const rx = THREE.MathUtils.lerp(0.114, 0.104, f) - waistIndent * 0.018;
          const rzFront = THREE.MathUtils.lerp(0.098, 0.116, f) - waistIndent * 0.012;
          const rzBack = THREE.MathUtils.lerp(0.098, 0.096, f) - waistIndent * 0.012;
          const cz = THREE.MathUtils.lerp(0.002, 0.008, f);

          for (let j = 0; j <= segs; j++) {
            const theta = (j / segs) * Math.PI * 2 - Math.PI;
            const sinT = Math.sin(theta);
            const cosT = Math.cos(theta);
            const rz = cosT >= 0 ? rzFront : rzBack;
            const px = sinT * rx;
            const pz = cz + cosT * rz;
            pos.push(px, y, pz);
          }
        }
        const stride = segs + 1;
        for (let i = 0; i < rings; i++) {
          for (let j = 0; j < segs; j++) {
            const a = i * stride + j;
            const b = a + 1;
            const c = (i + 1) * stride + j;
            const d = c + 1;
            idx.push(a, b, c, b, d, c);
          }
        }
        const bridgeGeom = new THREE.BufferGeometry();
        bridgeGeom.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        bridgeGeom.setIndex(idx);
        bridgeGeom.computeVertexNormals();
        group.add(new THREE.Mesh(bridgeGeom, tankMat));
      }
      return;
    }

    // Synthetic unit-test fallback when bakedBasewearShell is absent
    const tankTopY = Math.min(env.chestY + 0.008, env.shoulderY - 0.04);
    const { mesh: fallbackTank } = buildContouredTorsoMesh({
      yBottom,
      yTopBack: tankTopY,
      neckDropFront: 0.03,
      baseEase: 0.004,
      drapeFromChest: 0.0,
      hemFlare: 0,
      pleatAmp: 0,
      foldAmp: 0.0001,
      rings: 18,
      segs: 36,
      skipClothSim: true,
    });
    fallbackTank.material = tankMat;
    group.add(fallbackTank);
  };

  // =========================================================================
  // 0. INITIAL MANNEQUIN BASEWEAR ONLY (before user creates any garment in CREATE)
  // Female: anatomical fitted black tank top (real curved over-shoulder straps!) + tight short black shorts
  // Male: anatomical tight short black shorts ONLY (bare torso)
  // =========================================================================
  if (basewearOnly) {
    addFittedBlackBaseShorts(1.022);
    if (bodyType !== 'male') {
      addFittedBlackTankTop(1.022);
    }
    return { group, textures: allTextures, clothSims, physicsProfile };
  }

  // =========================================================================
  // 1. BOTTOMS: TROUSERS, JEANS, SKIRT, SHORTS, LEGGINGS & ONE-PIECE JUMPSUITS
  // =========================================================================
  const gForm = details.garmentForm ?? 'standard';
  const isOnePieceLegged =
    gForm === 'jumpsuit' || gForm === 'romper' || gForm === 'overalls' || gForm === 'catsuit';

  if (isBottom) {
    const waistRiseOffset =
      details.waistRise === 'ultra_low'
        ? -0.118
        : details.waistRise === 'low'
          ? -0.095 // True low-rise sitting low on hip bones (~9.5cm below natural waist)
          : details.waistRise === 'high'
            ? 0.045 // True high-rise above natural waist
            : details.waistRise === 'ultra_high'
              ? 0.075
              : 0;
    const waistTopY = env.waistY + 0.005 + (isOnePieceLegged ? 0.025 : waistRiseOffset);

    const isSkort =
      garmentType === 'skirt' &&
      (details.skirtSilhouette === 'skort' || /skort|юбк[а-яё]*[\s-]*шорт|шорт[а-яё]*[\s-]*юбк/i.test(details.styleName ?? ''));

    if (isSkort) {
      // TRUE 3D WRAP SKORT (юбка-шорты):
      // 1. Tailored straight shorts visible from the back (180°) & sides (90°/270°)
      const skortEase = 0.011 + fitAdd * 0.45;
      const skortWaistSampleR = (y: number, theta: number) => sampleTorsoBodyR(env, y, theta) + skortEase;
      const skortLegEndT = THREE.MathUtils.clamp(0.26 + lengthAdjustM * 0.8, 0.18, 0.38);
      const crotchY = env.hipsY - 0.125;
      for (const limb of [env.leftLeg, env.rightLeg]) {
        const legMesh = buildShrinkwrappedLimbMesh(
          limb,
          0.0,
          skortLegEndT,
          skortEase,
          skortEase + 0.008,
          0.22,
          0.001,
          14,
          32,
          fabricMat,
          null,
          0,
        );
        group.add(legMesh);
      }
      const { mesh: pelvisMesh } = buildContouredTorsoMesh({
        yBottom: crotchY,
        yTopBack: waistTopY,
        neckDropFront: 0,
        baseEase: skortEase,
        drapeFromChest: 0,
        hemFlare: 0.01,
        pleatAmp: 0,
        foldAmp: 0.0005,
        rings: 18,
        segs: 48,
        skipClothSim: true,
      });
      group.add(pelvisMesh);

      // 2. Straight flat tailored front wrap skirt panel overlapping the front of the shorts + fastening button!
      const panelBottomY = Math.min(env.hipsY - 0.185, Math.max(0.56, waistTopY - 0.34 - lengthAdjustM));
      const pRings = 20;
      const pSegs = 28;
      const pPos: number[] = [];
      const pUv: number[] = [];
      const pIdx: number[] = [];
      for (let i = 0; i <= pRings; i++) {
        const f = i / pRings; // 0 = bottom straight hem, 1 = waist
        const y = THREE.MathUtils.lerp(panelBottomY, waistTopY, f);
        const flareOut = (1 - f) * 0.014;
        for (let j = 0; j <= pSegs; j++) {
          const u = j / pSegs;
          // Front wrap arc from right side seam (-0.42π) cleanly across front to left side (+0.38π)
          const theta = THREE.MathUtils.lerp(-Math.PI * 0.42, Math.PI * 0.38, u);
          const baseR = skortWaistSampleR(Math.max(y, crotchY), theta) + 0.0085 + flareOut;
          pPos.push(Math.sin(theta) * baseR, y, Math.cos(theta) * baseR);
          pUv.push(u, f);
        }
      }
      const pStride = pSegs + 1;
      for (let i = 0; i < pRings; i++) {
        for (let j = 0; j < pSegs; j++) {
          const a = i * pStride + j;
          const b = a + 1;
          const c = (i + 1) * pStride + j;
          const d = c + 1;
          pIdx.push(a, b, c, b, d, c);
        }
      }
      const panelGeom = new THREE.BufferGeometry();
      panelGeom.setAttribute('position', new THREE.Float32BufferAttribute(pPos, 3));
      panelGeom.setAttribute('uv', new THREE.Float32BufferAttribute(pUv, 2));
      panelGeom.setIndex(pIdx);
      panelGeom.computeVertexNormals();
      const panelMesh = new THREE.Mesh(panelGeom, fabricMat);
      group.add(panelMesh);

      // Tailored waistband + visible fastening button holding the front wrap flap at the upper-right waist
      group.add(buildTrimBand(skortWaistSampleR, waistTopY + 0.004, 0, 0.034, 0.004, 56, trimMat));
      const btnTheta = 0.30;
      const btnY = waistTopY - 0.018;
      const btnR = skortWaistSampleR(btnY, btnTheta) + 0.013;
      const wrapBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.010, 0.004, 20), hardwareMat);
      wrapBtn.rotation.x = Math.PI / 2;
      wrapBtn.rotation.z = -btnTheta;
      wrapBtn.position.set(Math.sin(btnTheta) * btnR, btnY, Math.cos(btnTheta) * btnR);
      group.add(wrapBtn);
    } else if (garmentType === 'skirt') {
      const baseSkirtLen =
        details.length === 'cropped'
          ? 0.33 // True mini skirt (mid-thigh, ~33cm from waist)
          : details.length === 'regular'
            ? 0.45 // Classic above-knee
            : details.length === 'elongated'
              ? 0.55 // Knee length
              : details.length === 'midi'
                ? 0.70 // Mid-calf midi
                : 0.88; // Floor maxi
      const skirtLen = THREE.MathUtils.clamp(baseSkirtLen + lengthAdjustM, 0.24, 0.92);
      // Even a high-waisted mini skirt stays modestly below the glute line (~16.5cm below hip bone)
      const yBottom = Math.min(env.hipsY - 0.165, Math.max(0.11, waistTopY - skirtLen));
      const { mesh, sampleR } = buildContouredTorsoMesh({
        yBottom,
        yTopBack: waistTopY,
        neckDropFront: 0,
        baseEase: 0.018 + fitAdd,
        drapeFromChest: 0.20,
        hemFlare: details.fit === 'slim' ? 0.12 : 0.32,
        pleatAmp: 0.014,
        foldAmp: 0.0022,
        rings: 42,
        segs: 64,
        silhouette: details.skirtSilhouette,
        isPeplum: details.hemline === 'peplum',
        hemMode:
          details.hemline === 'high_low' || details.skirtSilhouette === 'high_low'
            ? 'high_low'
            : details.hemline === 'asymmetric' || details.skirtSilhouette === 'asymmetric'
              ? 'asymmetric'
              : 'standard',
      });
      group.add(mesh);
      if (details.pattern === 'rhinestones') addRhinestoneScatter(group, mesh, 140);
      if (laceMat && laceZones.includes('hem')) {
        group.add(buildHemLaceBand(sampleR, yBottom, 0.068, 0.016, 64, laceMat));
      }
      group.add(buildTrimBand(sampleR, waistTopY + 0.004, 0, 0.036, 0.003, 56, trimMat));
      if (details.belted) {
        group.add(buildTrimBand(sampleR, waistTopY - 0.010, 0, 0.032, 0.007, 56, trimMat));
        const buckleR = sampleR(waistTopY - 0.026, 0) + 0.010;
        const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.036, 0.008), hardwareMat);
        buckle.position.set(0, waistTopY - 0.026, buckleR);
        group.add(buckle);
      }
    } else {
      // TRUE REAL-WORLD TAILORED TROUSERS, JEANS, SHORTS, LEGGINGS & ONE-PIECE LEGS:
      const isJeans = garmentType === 'jeans';
      const legStyle = details.legStyle ?? 'straight';
      const isTightLeg =
        legStyle === 'skinny' ||
        legStyle === 'super_skinny' ||
        gForm === 'leggings' ||
        gForm === 'biker_shorts' ||
        gForm === 'catsuit';
      const isFlaredLeg =
        legStyle === 'flare' ||
        legStyle === 'bell_bottom' ||
        legStyle === 'bootcut' ||
        legStyle === 'kick_flare';
      const isWideLeg = legStyle === 'wide' || legStyle === 'extra_wide' || legStyle === 'baggy' || legStyle === 'culotte';
      const ease = (isFlaredLeg || isTightLeg ? 0.0055 : 0.011) + fitAdd * (isTightLeg ? 0.25 : 0.6);
      const crotchY = env.hipsY - 0.125;

      let baseLegEndT = details.length === 'cropped' ? 0.72 : 0.99;
      if (gForm === 'micro_shorts') baseLegEndT = 0.16;
      else if (gForm === 'shorts' || gForm === 'romper') baseLegEndT = 0.24;
      else if (gForm === 'biker_shorts') baseLegEndT = 0.36;
      else if (gForm === 'bermuda') baseLegEndT = 0.48;
      else if (legStyle === 'capri') baseLegEndT = 0.66;
      else if (legStyle === 'culotte') baseLegEndT = 0.72;
      else if (legStyle === 'cropped_leg' || legStyle === 'kick_flare') baseLegEndT = 0.84;

      const legEndT = THREE.MathUtils.clamp(baseLegEndT + lengthAdjustM * 1.1, 0.15, 0.995);
      const straightness =
        isTightLeg
          ? 0.03
          : isFlaredLeg
            ? 0.10
            : isWideLeg
              ? 0.88
              : legStyle === 'tapered' || legStyle === 'slim'
                ? 0.12
                : isJeans
                  ? details.fit === 'slim'
                    ? 0.14
                    : 0.34
                  : 0.30;

      const waistSampleR = (y: number, theta: number) => sampleTorsoBodyR(env, y, theta) + ease;

      const legList: { limb: LimbEnvelope; side: 1 | -1 }[] = [
        { limb: env.leftLeg, side: 1 },
        { limb: env.rightLeg, side: -1 },
      ];

      for (const { limb, side } of legList) {
        const legRings = 24;
        const hipRings = 16;
        const totalR = legRings + hipRings;
        const segs = 32;

        // Precompute each ring's (x, y, z) coordinates from ankle (i=0) -> crotch (i=legRings) -> waist (i=totalR)
        const ringPts: Float32Array[] = [];

        // Reference top-of-thigh radius for smooth straight-leg trouser drape
        let thighAvgR = 0;
        for (let j = 0; j < segs; j++) {
          thighAvgR += sampleLimbBodyR(limb, 0.08, (j / segs) * Math.PI * 2 - Math.PI);
        }
        thighAvgR /= segs;

        // Evaluate the exact cross-section at crotchY so leg->hip is C1 continuous
        const frameCrotch = sampleLimbCenterline(limb.start, limb.mid, limb.end, 0.06);
        const crotchPts = new Float32Array(segs * 3);

        // 1. Lower leg rings: ankle (i=0) up to crotch (i=legRings)
        for (let i = 0; i <= legRings; i++) {
          const fracFromAnkle = i / legRings; // 0 = ankle, 1 = crotch
          const t = THREE.MathUtils.lerp(legEndT, 0.06, fracFromAnkle);
          const frame = sampleLimbCenterline(limb.start, limb.mid, limb.end, t);
          const localEase = THREE.MathUtils.lerp(ease + (isJeans ? 0.003 : 0.010), ease + 0.002, fracFromAnkle);
          const radii = new Float32Array(segs);

          for (let j = 0; j < segs; j++) {
            const phi = (j / segs) * Math.PI * 2 - Math.PI;
            const bodyR = sampleLimbBodyR(limb, THREE.MathUtils.clamp(t, 0, 1), phi);
            let targetR = Math.max(
              bodyR + localEase,
              THREE.MathUtils.lerp(bodyR + localEase, thighAvgR * 0.88 + localEase, straightness * (1 - fracFromAnkle)),
            );
            // TRUE SILHOUETTE GEOMETRY FOR ALL 20 JEANS & TROUSERS CUTS
            if (isFlaredLeg && fracFromAnkle < 0.52) {
              const flareFrac = 1 - fracFromAnkle / 0.52; // 0 at knee -> 1 at ankle hem
              const bellAmp =
                legStyle === 'bell_bottom'
                  ? 0.104
                  : legStyle === 'bootcut'
                    ? 0.038
                    : legStyle === 'kick_flare'
                      ? 0.054
                      : 0.078;
              const flareBell = Math.pow(flareFrac, 1.36) * bellAmp;
              const flareWave = Math.sin(phi * 5) * 0.0055 * flareFrac;
              targetR += flareBell + flareWave;
            } else if (legStyle === 'extra_wide' || legStyle === 'baggy') {
              targetR += (1 - fracFromAnkle * 0.55) * 0.068;
            } else if (isWideLeg) {
              targetR += (1 - fracFromAnkle * 0.65) * 0.044;
            } else if (legStyle === 'barrel' || legStyle === 'balloon') {
              // Bowed sculptural mid-calf/knee curve tapering cleanly back toward ankle
              const bow = Math.sin(fracFromAnkle * Math.PI);
              targetR += bow * (legStyle === 'balloon' ? 0.066 : 0.052);
            } else if (legStyle === 'jogger' || legStyle === 'parachute') {
              // Relaxed volume tapering into snug cuffed ankle
              const puff = Math.sin(Math.pow(fracFromAnkle, 0.72) * Math.PI);
              targetR += puff * (legStyle === 'parachute' ? 0.056 : 0.028);
            } else if (legStyle === 'tapered') {
              targetR += fracFromAnkle * 0.016;
            }
            const fold = Math.sin(phi * 4 + t * 7) * 0.0014 * Math.sin(fracFromAnkle * Math.PI);
            radii[j] = targetR + fold;
          }
          smoothRadiusRing(radii, i <= 2 || i >= legRings - 2 ? 5 : 2, true);

          const pts = new Float32Array(segs * 3);
          for (let j = 0; j < segs; j++) {
            const phi = (j / segs) * Math.PI * 2 - Math.PI;
            const r = radii[j]!;
            const vx = frame.center.x + (frame.uAxis.x * Math.cos(phi) + frame.vAxis.x * Math.sin(phi)) * r;
            const vy = i === legRings ? crotchY : frame.center.y + (frame.uAxis.y * Math.cos(phi) + frame.vAxis.y * Math.sin(phi)) * r;
            const vz = frame.center.z + (frame.uAxis.z * Math.cos(phi) + frame.vAxis.z * Math.sin(phi)) * r;
            // Prevent inner leg from crossing x = 0 midline cleanly
            const clampedX = side > 0 ? Math.max(-0.004, vx) : Math.min(0.004, vx);
            pts[j * 3] = clampedX;
            pts[j * 3 + 1] = vy;
            pts[j * 3 + 2] = vz;
          }
          if (i === legRings) crotchPts.set(pts);
          ringPts.push(pts);
        }

        // 2. Upper pelvis/hip rings: crotch (k=1) continuously up to waistTopY (k=hipRings)
        // Maps each angle smoothly onto the exact half-body torso/pelvis surface (outer/front/back) and center seam (x = 0)
        for (let k = 1; k <= hipRings; k++) {
          const vf = k / hipRings; // 0 = crotch, 1 = waistTopY
          const smoothV = vf * vf * (3 - 2 * vf);
          const y = THREE.MathUtils.lerp(crotchY, waistTopY, vf);
          const pts = new Float32Array(segs * 3);

          // Center of this half-panel shifts smoothly from thigh center toward (side * 0.045, y, 0)
          const halfCx = THREE.MathUtils.lerp(frameCrotch.center.x, side * 0.03, smoothV);

          for (let j = 0; j < segs; j++) {
            const cx0 = crotchPts[j * 3]!;
            const cz0 = crotchPts[j * 3 + 2]!;
            // Direction from panel center determines whether this vertex is outer-hip, front, back, or inner fly seam
            const dirX = cx0 - frameCrotch.center.x;
            const dirZ = cz0 - frameCrotch.center.z;

            // Compute target point on the true body pelvis/waist half-contour at height y
            const isInner = side * dirX < -0.012;
            let targetX: number;
            let targetZ: number;

            if (isInner) {
              // Inner thigh seamlessly rises up into the center front fly & center back seat seam at x = 0!
              const seamSignZ = dirZ >= 0 ? 1 : -1;
              const seamTheta = seamSignZ > 0 ? 0 : Math.PI;
              const seamZ = seamSignZ * (sampleTorsoBodyR(env, y, seamTheta) + ease);
              targetX = -side * 0.002; // slight 2mm overlap at x = 0 seals center seam 100% watertight
              // Smoothly place inner vertices along the front/back profile from crotch center out to front/back fly
              const zFrac = THREE.MathUtils.clamp(Math.abs(dirZ) / Math.max(0.03, thighAvgR), 0, 1);
              targetZ = THREE.MathUtils.lerp(seamZ * 0.65, seamZ, zFrac);
            } else {
              // Outer, front, and back vertices map directly onto the true body pelvis/waist envelope at height y!
              const bodyTheta = Math.atan2(halfCx + dirX * 1.4, dirZ * 1.35);
              const bodyR = sampleTorsoBodyR(env, y, bodyTheta) + ease;
              targetX = Math.sin(bodyTheta) * bodyR;
              targetZ = Math.cos(bodyTheta) * bodyR;
              // Keep strictly on this panel's side of x = 0
              targetX = side > 0 ? Math.max(-0.002, targetX) : Math.min(0.002, targetX);
            }

            // Smoothly morph from crotch ring to pelvis/waist half-ring; pull inner seam to x = 0 rapidly so fly closes cleanly
            const seamBlend = isInner ? Math.pow(vf, 0.38) : smoothV;
            const vx = THREE.MathUtils.lerp(cx0, targetX, seamBlend);
            const vz = THREE.MathUtils.lerp(cz0, targetZ, smoothV);

            // Guarantee vertex never dips inside real body torso/pelvis surface at height y
            const outTheta = Math.atan2(vx, vz);
            const minBodyR = sampleTorsoBodyR(env, y, outTheta) + ease * 0.85;
            const curR = Math.hypot(vx, vz);
            if (!isInner && curR < minBodyR && curR > 0.01) {
              const boost = minBodyR / curR;
              pts[j * 3] = vx * boost;
              pts[j * 3 + 1] = y;
              pts[j * 3 + 2] = vz * boost;
            } else {
              pts[j * 3] = vx;
              pts[j * 3 + 1] = y;
              pts[j * 3 + 2] = vz;
            }
          }
          ringPts.push(pts);
        }

        // 3. Vertical 3-pass smoothing across the crotch/hip transition zone (rings legRings-4 .. legRings+6)
        // Melts away ANY remaining transition crease between upper thigh and hip!
        for (let pass = 0; pass < 4; pass++) {
          for (let i = Math.max(2, legRings - 4); i <= Math.min(totalR - 2, legRings + 7); i++) {
            const prev = ringPts[i - 1]!;
            const curr = ringPts[i]!;
            const next = ringPts[i + 1]!;
            for (let j = 0; j < segs; j++) {
              const sx = curr[j * 3]! * 0.5 + (prev[j * 3]! + next[j * 3]!) * 0.25;
              const sz = curr[j * 3 + 2]! * 0.5 + (prev[j * 3 + 2]! + next[j * 3 + 2]!) * 0.25;
              // Preserve outer clearance
              const y = curr[j * 3 + 1]!;
              if (y >= crotchY) {
                const th = Math.atan2(sx, sz);
                const minR = sampleTorsoBodyR(env, y, th) + ease * 0.78;
                const curR = Math.hypot(sx, sz);
                const isInner = side * sx < 0.015;
                if (!isInner && curR < minR && curR > 0.01) {
                  const sc = minR / curR;
                  curr[j * 3] = sx * sc;
                  curr[j * 3 + 2] = sz * sc;
                  continue;
                }
              }
              curr[j * 3] = sx;
              curr[j * 3 + 2] = sz;
            }
          }
        }

        // 4. Build single continuous BufferGeometry for this trouser leg+hip panel
        const positions: number[] = [];
        const uvs: number[] = [];
        const indices: number[] = [];

        for (let i = 0; i <= totalR; i++) {
          const pts = ringPts[i]!;
          const v = i / totalR;
          for (let j = 0; j <= segs; j++) {
            const idx = (j % segs) * 3;
            positions.push(pts[idx]!, pts[idx + 1]!, pts[idx + 2]!);
            uvs.push(j / segs, v);
          }
        }

        const stride = segs + 1;
        for (let i = 0; i < totalR; i++) {
          for (let j = 0; j < segs; j++) {
            const a = i * stride + j;
            const b = a + 1;
            const c = (i + 1) * stride + j;
            const d = c + 1;
            indices.push(a, c, b, b, c, d);
          }
        }

        const geom = new THREE.BufferGeometry();
        geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        geom.setIndex(indices);
        geom.computeVertexNormals();
        const legMesh = new THREE.Mesh(geom, fabricMat);
        group.add(legMesh);
        if (details.pattern === 'rhinestones') addRhinestoneScatter(group, legMesh, 95);
      }

      // Watertight center front fly + crotch under-arch + center back seat bridge
      // (tucked cleanly inside the left/right trouser panels so outer silhouette stays 100% sleek with ZERO keyhole split!)
      {
        const bCols = 14;
        const bRows = 16;
        const bPos: number[] = [];
        const bUvs: number[] = [];
        const bIdx: number[] = [];

        // Continuous U-shaped strip: front waistband -> lower crotch under-arch -> back waistband
        // Taper radial offset inward at left/right edges so bridge blends invisibly into both leg panels!
        const arcHalf = 0.72;
        const bridgeBottomY = crotchY - (legStyle === 'wide' ? 0.018 : 0.030);
        for (let r = 0; r <= bRows; r++) {
          const rf = r / bRows;
          const isFront = rf < 0.44;
          const isBack = rf > 0.56;

          for (let c = 0; c <= bCols; c++) {
            const cf = c / bCols;
            const sNorm = cf * 2 - 1; // -1 .. +1
            // Smoothly feather the bridge's side margins slightly inward so it never casts a hard step crease
            const edgeFeather = 1 - Math.pow(Math.abs(sNorm), 2.4) * 0.35;
            const localEase = (ease + (legStyle === 'wide' ? 0.012 : 0)) * (0.80 + 0.20 * edgeFeather);
            let x: number;
            let y: number;
            let z: number;

            if (isFront) {
              const vf = 1 - rf / 0.44;
              y = THREE.MathUtils.lerp(bridgeBottomY, waistTopY, vf);
              const theta = sNorm * arcHalf;
              const rad = sampleTorsoBodyR(env, y, theta) + localEase;
              x = Math.sin(theta) * rad;
              z = Math.cos(theta) * rad;
            } else if (isBack) {
              const vf = (rf - 0.56) / 0.44;
              y = THREE.MathUtils.lerp(bridgeBottomY, waistTopY, vf);
              const theta = Math.PI - sNorm * arcHalf;
              const rad = sampleTorsoBodyR(env, y, theta) + localEase;
              x = Math.sin(theta) * rad;
              z = Math.cos(theta) * rad;
            } else {
              const uf = (rf - 0.44) / 0.12;
              const rFront = sampleTorsoBodyR(env, bridgeBottomY, sNorm * arcHalf) + localEase;
              const rBack = sampleTorsoBodyR(env, bridgeBottomY, Math.PI - sNorm * arcHalf) + localEase;
              x = THREE.MathUtils.lerp(Math.sin(sNorm * arcHalf) * rFront, Math.sin(Math.PI - sNorm * arcHalf) * rBack, uf);
              z = THREE.MathUtils.lerp(Math.cos(sNorm * arcHalf) * rFront, Math.cos(Math.PI - sNorm * arcHalf) * rBack, uf);
              y = bridgeBottomY - Math.sin(uf * Math.PI) * 0.016;
            }

            bPos.push(x, y, z);
            bUvs.push(cf, rf);
          }
        }

        const bst = bCols + 1;
        for (let r = 0; r < bRows; r++) {
          for (let c = 0; c < bCols; c++) {
            const a = r * bst + c;
            const b = a + 1;
            const d = (r + 1) * bst + c;
            bIdx.push(a, d, b, b, d, d + 1);
          }
        }

        const bridgeGeom = new THREE.BufferGeometry();
        bridgeGeom.setAttribute('position', new THREE.Float32BufferAttribute(bPos, 3));
        bridgeGeom.setAttribute('uv', new THREE.Float32BufferAttribute(bUvs, 2));
        bridgeGeom.setIndex(bIdx);
        bridgeGeom.computeVertexNormals();
        group.add(new THREE.Mesh(bridgeGeom, fabricMat));
      }

      // Crisp tailored waistband sitting cleanly at waistTopY
      group.add(buildTrimBand(waistSampleR, waistTopY + 0.005, 0, isJeans ? 0.044 : 0.036, isJeans ? 0.0045 : 0.003, 56, trimMat));

      // ===== AUTHENTIC 5-POCKET DENIM JEANS ARCHITECTURE =====
      // Belt loops, ochre contrast topstitching, brass shank button, J-stitch fly, curved scoop front pockets,
      // coin pocket, copper rivets, back V-yoke, twin 5-pointed back patch pockets & cuffed hem stitching!
      if (isJeans) {
        const stitchMat = new THREE.MeshStandardMaterial({
          color: 0xd99b43, // Classic golden-ochre denim topstitch thread
          roughness: 0.65,
          metalness: 0.05,
        });
        const brassMat = new THREE.MeshStandardMaterial({
          color: 0xc89b3c,
          metalness: 0.85,
          roughness: 0.24,
        });
        const copperMat = new THREE.MeshStandardMaterial({
          color: 0xb87333,
          metalness: 0.85,
          roughness: 0.25,
        });
        const denimPatchMat = new THREE.MeshPhysicalMaterial({
          map,
          bumpMap,
          bumpScale: 0.0052,
          roughness: 0.88,
          sheen: 0.2,
          color: new THREE.Color(0xf2f2f2),
          side: THREE.DoubleSide,
        });

        const addSurfaceStitchCurve = (pts: THREE.Vector3[], radius = 0.0018) => {
          if (pts.length < 2) return;
          const curve = new THREE.CatmullRomCurve3(pts);
          group.add(new THREE.Mesh(new THREE.TubeGeometry(curve, Math.max(10, pts.length * 3), radius, 6, false), stitchMat));
        };

        const surfPt = (y: number, theta: number, lift = 0.0038) => {
          const r = waistSampleR(y, theta) + lift;
          return new THREE.Vector3(Math.sin(theta) * r, y, Math.cos(theta) * r);
        };

        // 1. Double golden topstitch rings along waistband top & bottom
        for (const dy of [-0.002, -0.033]) {
          const ringPts: THREE.Vector3[] = [];
          for (let s = 0; s <= 48; s++) {
            const th = (s / 48) * Math.PI * 2;
            ringPts.push(surfPt(waistTopY + dy, th, 0.0058));
          }
          addSurfaceStitchCurve(ringPts, 0.0016);
        }

        // 2. Five sculpted denim belt loops (шлёвки) around waistband
        const loopAngles = [-0.52, 0.52, -Math.PI * 0.52, Math.PI * 0.52, Math.PI];
        for (const th of loopAngles) {
          const midY = waistTopY - 0.017;
          const r = waistSampleR(midY, th) + 0.0072;
          const loopMesh = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.048, 0.0065), trimMat);
          loopMesh.position.set(Math.sin(th) * r, midY, Math.cos(th) * r);
          loopMesh.rotation.y = th;
          group.add(loopMesh);
        }

        // 3. Center-front brass jeans shank button + curved J-stitch fly placket
        {
          const btnY = waistTopY - 0.017;
          const btnR = waistSampleR(btnY, 0) + 0.0085;
          const shankBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.0105, 0.011, 0.0055, 18), brassMat);
          shankBtn.rotation.x = Math.PI / 2;
          shankBtn.position.set(0, btnY, btnR);
          group.add(shankBtn);

          // Center fly overlap seam
          const flyTopY = waistTopY - 0.036;
          const flyBotY = crotchY + 0.025;
          const flyLine: THREE.Vector3[] = [];
          const jStitch: THREE.Vector3[] = [];
          for (let k = 0; k <= 10; k++) {
            const f = k / 10;
            const y = THREE.MathUtils.lerp(flyTopY, flyBotY, f);
            flyLine.push(surfPt(y, 0.0, 0.0042));
            // Classic curved J-stitch flanking the front fly
            const jTheta = f < 0.78 ? 0.14 : THREE.MathUtils.lerp(0.14, 0.0, (f - 0.78) / 0.22);
            jStitch.push(surfPt(y, jTheta, 0.0044));
          }
          addSurfaceStitchCurve(flyLine, 0.0017);
          addSurfaceStitchCurve(jStitch, 0.0018);
        }

        // 4. Curved front scoop pockets + right coin pocket + 4 metallic copper rivets
        for (const side of [-1, 1] as const) {
          const scoopPts: THREE.Vector3[] = [];
          for (let k = 0; k <= 10; k++) {
            const f = k / 10;
            const th = side * THREE.MathUtils.lerp(0.46, 1.32, f);
            const y = THREE.MathUtils.lerp(waistTopY - 0.038, waistTopY - 0.128, Math.pow(f, 0.72));
            scoopPts.push(surfPt(y, th, 0.0042));
          }
          addSurfaceStitchCurve(scoopPts, 0.0021);

          // Twin copper rivets at pocket stress corners
          for (const [thR, yR] of [
            [side * 0.48, waistTopY - 0.044],
            [side * 1.28, waistTopY - 0.124],
          ] as const) {
            const rivet = new THREE.Mesh(new THREE.CylinderGeometry(0.0042, 0.0046, 0.0038, 12), copperMat);
            const p = surfPt(yR, thR, 0.0055);
            rivet.position.copy(p);
            rivet.quaternion.setFromUnitVectors(
              new THREE.Vector3(0, 1, 0),
              new THREE.Vector3(Math.sin(thR), 0, Math.cos(thR)).normalize(),
            );
            group.add(rivet);
          }
        }
        // Right mini watch / coin pocket
        {
          const coinTop: THREE.Vector3[] = [];
          const coinSide: THREE.Vector3[] = [];
          for (let k = 0; k <= 6; k++) {
            const f = k / 6;
            coinTop.push(surfPt(waistTopY - 0.058, THREE.MathUtils.lerp(0.68, 1.06, f), 0.0045));
            coinSide.push(surfPt(THREE.MathUtils.lerp(waistTopY - 0.058, waistTopY - 0.098, f), 0.68, 0.0045));
          }
          addSurfaceStitchCurve(coinTop, 0.0017);
          addSurfaceStitchCurve(coinSide, 0.0017);
        }

        // 5. Back V-yoke seam + Twin 5-pointed sculpted denim back patch pockets with arcuate stitch
        {
          const yokePts: THREE.Vector3[] = [];
          for (let k = 0; k <= 14; k++) {
            const f = k / 14;
            const sNorm = f * 2 - 1; // -1 .. +1
            const th = Math.PI - sNorm * 1.32;
            const yDip = waistTopY - 0.068 - (1 - Math.abs(sNorm)) * 0.032;
            yokePts.push(surfPt(yDip, th, 0.0042));
          }
          addSurfaceStitchCurve(yokePts, 0.0020);

          for (const side of [-1, 1] as const) {
            const pTopY = Math.max(env.hipsY - 0.02, waistTopY - 0.082);
            const pMidY = Math.max(env.hipsY - 0.115, pTopY - 0.105);
            const pTipY = Math.max(env.hipsY - 0.132, pMidY - 0.024);
            const thIn = Math.PI - side * 0.14;
            const thMid = Math.PI - side * 0.56;
            const thOut = Math.PI - side * 0.98;

            // Curved flush denim back pocket surface mesh (4x4 grid conformed to rear hip radius!)
            const pPos: number[] = [];
            const pUv: number[] = [];
            const pIdx: number[] = [];
            const pRows = 5;
            const pCols = 5;
            for (let r = 0; r <= pRows; r++) {
              const vf = r / pRows;
              for (let c = 0; c <= pCols; c++) {
                const cf = c / pCols;
                const th = THREE.MathUtils.lerp(thIn, thOut, cf);
                const centerV = 1 - Math.abs(cf * 2 - 1); // 1 at pocket center, 0 at left/right edge
                const bottomY = THREE.MathUtils.lerp(pMidY, pTipY, centerV);
                const y = THREE.MathUtils.lerp(pTopY, bottomY, vf);
                const pt = surfPt(y, th, 0.0046);
                pPos.push(pt.x, pt.y, pt.z);
                pUv.push(cf, vf);
              }
            }
            const ps = pCols + 1;
            for (let r = 0; r < pRows; r++) {
              for (let c = 0; c < pCols; c++) {
                const a = r * ps + c;
                const b = a + 1;
                const d = (r + 1) * ps + c;
                if (side > 0) pIdx.push(a, b, d, b, d + 1, d);
                else pIdx.push(a, d, b, b, d, d + 1);
              }
            }
            const pGeom = new THREE.BufferGeometry();
            pGeom.setAttribute('position', new THREE.Float32BufferAttribute(pPos, 3));
            pGeom.setAttribute('uv', new THREE.Float32BufferAttribute(pUv, 2));
            pGeom.setIndex(pIdx);
            pGeom.computeVertexNormals();
            group.add(new THREE.Mesh(pGeom, denimPatchMat));

            // Golden-ochre 5-sided border stitching around each back pocket + V-arcuate stitch
            const border = [
              surfPt(pTopY, thIn, 0.0062),
              surfPt(pTopY, thMid, 0.0062),
              surfPt(pTopY, thOut, 0.0062),
              surfPt(pMidY, thOut, 0.0062),
              surfPt(pTipY, thMid, 0.0062),
              surfPt(pMidY, thIn, 0.0062),
              surfPt(pTopY, thIn, 0.0062),
            ];
            addSurfaceStitchCurve(border, 0.0018);

            const arcuate = [
              surfPt(pTopY - 0.044, thIn, 0.0062),
              surfPt(pTopY - 0.068, thMid, 0.0062),
              surfPt(pTopY - 0.044, thOut, 0.0062),
            ];
            addSurfaceStitchCurve(arcuate, 0.0017);
          }
        }

        // 6. Outer leg contrast topstitching + crisp cuffed denim ankle hem bands (strictly matching flare/wide bell-bottom radius!)
        for (const { limb, side } of legList) {
          const outseamPts: THREE.Vector3[] = [];
          const outPhi = side > 0 ? 0 : Math.PI;
          for (let k = 0; k <= 14; k++) {
            const fracFromCrotch = k / 14;
            const fracFromAnkle = 1 - fracFromCrotch;
            const t = THREE.MathUtils.lerp(0.06, legEndT, fracFromCrotch);
            const fr = sampleLimbCenterline(limb.start, limb.mid, limb.end, t);
            let r = sampleLimbBodyR(limb, THREE.MathUtils.clamp(t, 0, 1), outPhi) + ease + 0.0075;
            if (legStyle === 'flare' && fracFromAnkle < 0.52) {
              const flareFrac = 1 - fracFromAnkle / 0.52;
              r += Math.pow(flareFrac, 1.38) * 0.078;
            } else if (legStyle === 'wide') {
              r += (1 - fracFromAnkle * 0.65) * 0.044;
            }
            outseamPts.push(
              new THREE.Vector3(
                fr.center.x + (fr.uAxis.x * Math.cos(outPhi) + fr.vAxis.x * Math.sin(outPhi)) * r,
                fr.center.y + (fr.uAxis.y * Math.cos(outPhi) + fr.vAxis.y * Math.sin(outPhi)) * r,
                fr.center.z + (fr.uAxis.z * Math.cos(outPhi) + fr.vAxis.z * Math.sin(outPhi)) * r,
              ),
            );
          }
          addSurfaceStitchCurve(outseamPts, 0.0017);

          // Structured turned-up denim ankle hem stitch ring
          const hemFrame = sampleLimbCenterline(limb.start, limb.mid, limb.end, legEndT);
          const hemPts: THREE.Vector3[] = [];
          const hemExtraR = legStyle === 'flare' ? 0.078 : legStyle === 'wide' ? 0.044 : 0;
          for (let s = 0; s <= 24; s++) {
            const phi = (s / 24) * Math.PI * 2 - Math.PI;
            const wave = legStyle === 'flare' ? Math.sin(phi * 5) * 0.0055 : 0;
            const r = sampleLimbBodyR(limb, THREE.MathUtils.clamp(legEndT, 0, 1), phi) + ease + 0.009 + hemExtraR + wave;
            hemPts.push(
              new THREE.Vector3(
                hemFrame.center.x + (hemFrame.uAxis.x * Math.cos(phi) + hemFrame.vAxis.x * Math.sin(phi)) * r,
                hemFrame.center.y + 0.016,
                hemFrame.center.z + (hemFrame.uAxis.z * Math.cos(phi) + hemFrame.vAxis.z * Math.sin(phi)) * r,
              ),
            );
          }
          addSurfaceStitchCurve(hemPts, 0.0019);
        }
      }

      if (details.pockets === 'cargo') {
        for (const leg of [env.leftLeg, env.rightLeg]) {
          const midFrame = sampleLimbCenterline(leg.start, leg.mid, leg.end, 0.30);
          const sideSign = leg.start.x >= 0 ? 1 : -1;
          const rOut = sampleLimbBodyR(leg, 0.30, sideSign > 0 ? 0 : Math.PI) + ease + 0.010;
          const cargo = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.11, 0.082), trimMat);
          cargo.position.set(midFrame.center.x + sideSign * rOut, midFrame.center.y, midFrame.center.z);
          group.add(cargo);
        }
      }
    }

    // ONE-PIECE JUMPSUIT / ROMPER / OVERALLS / CATSUIT: render matching fabric upper bodice seamlessly!
    if (isOnePieceLegged) {
      const isStraplessJump = details.neckline === 'strapless';
      const jumpTopY = isStraplessJump ? env.chestY + 0.032 : env.neckY + 0.002;
      const jumpNeckDrop =
        details.neckline === 'v_neck' || details.collar === 'v_neck'
          ? 0.095
          : details.neckline === 'halter'
            ? 0.025
            : 0.045;
      const { mesh: jumpTorso, sampleR: jumpSampleR, sampleCollar: jumpCollar } = buildContouredTorsoMesh({
        yBottom: waistTopY - 0.035,
        yTopBack: jumpTopY,
        neckDropFront: isStraplessJump ? 0 : jumpNeckDrop,
        baseEase: gForm === 'catsuit' ? 0.005 : 0.010 + fitAdd * 0.6,
        drapeFromChest: gForm === 'catsuit' ? 0.02 : 0.14,
        hemFlare: 0,
        pleatAmp: 0,
        foldAmp: 0.0014,
        rings: 32,
        segs: 56,
      });
      group.add(jumpTorso);
      if (!isStraplessJump && gForm !== 'overalls') {
        group.add(buildCollarRingBand(jumpCollar, details.collar === 'stand' ? 0.042 : 0.018, 0.003, 56, trimMat));
      }
      if (details.sleeves !== 'sleeveless' && !isStraplessJump && gForm !== 'overalls') {
        const isShort = details.sleeves === 'short';
        const endT = isShort ? 0.36 : 0.90;
        for (const arm of [env.leftArm, env.rightArm]) {
          group.add(
            buildShrinkwrappedLimbMesh(arm, 0.02, endT, 0.011, 0.009, 0.05, 0.002, isShort ? 14 : 24, 24, fabricMat, null, 0),
          );
        }
      }
      if (details.belted) {
        group.add(buildTrimBand(jumpSampleR, waistTopY + 0.006, 0, 0.034, 0.007, 56, trimMat));
        const buckleR = jumpSampleR(waistTopY - 0.011, 0) + 0.010;
        const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.040, 0.038, 0.008), hardwareMat);
        buckle.position.set(0, waistTopY - 0.011, buckleR);
        group.add(buckle);
      }
      return { group, textures: allTextures, clothSims, physicsProfile };
    }

    // Female mannequin: clean fitted black tank top WITH visible vertical straps (NOT a bandeau crop top, NO cap-sleeve wings!).
    // Male mannequin: bare torso (fitted black shorts only when no top is worn).
    if (bodyType !== 'male') {
      const tankBottomY =
        details.waistRise === 'low' || details.waistRise === 'ultra_low'
          ? env.waistY + 0.015
          : Math.max(waistTopY - 0.012, env.waistY - 0.025);
      addFittedBlackTankTop(tankBottomY);
    }

    return { group, textures: allTextures, clothSims, physicsProfile };
  }

  // =========================================================================
  // 2. TOPS, OUTERWEAR, DRESSES, CORSETS, BODYSUITS, SWIMSUITS & TRADITIONAL
  // =========================================================================
  const isTshirt = garmentType === 'tshirt';
  const isHoodie = garmentType === 'hoodie';
  const isShirt = garmentType === 'shirt';
  const isJacket = garmentType === 'jacket';
  const isCoat = garmentType === 'coat';
  const isDress = garmentType === 'dress';
  const isStraplessTop =
    details.neckline === 'strapless' || gForm === 'corset' || gForm === 'bustier';
  const isOffShoulder = details.neckline === 'off_shoulder';
  const isBodysuitOrSwim = gForm === 'bodysuit' || gForm === 'swimsuit';
  const isPuffer = gForm === 'puffer' || gForm === 'quilted' || details.surfaceFinish === 'quilted';
  const isCapeOrPoncho = gForm === 'cape' || gForm === 'poncho';
  const isShrug = gForm === 'shrug';
  const isSportsBra = gForm === 'sports_bra';

  // Tailored, body-hugging ease by default so garments conform cleanly to bust, waist, and hips
  const baseEase =
    (isBodysuitOrSwim || isSportsBra || gForm === 'corset' || gForm === 'bustier'
      ? 0.0045
      : isTshirt
        ? 0.0075
        : isShirt
          ? 0.009
          : isDress
            ? 0.007
            : isHoodie
              ? 0.013
              : isJacket
                ? 0.0105
                : 0.016) +
    fitAdd * (isBodysuitOrSwim ? 0.25 : 0.75);

  const yBottom = isBodysuitOrSwim
    ? env.hipsY - 0.125
    : isShrug
      ? env.chestY + 0.015
      : isSportsBra
        ? env.chestY - 0.055
        : isDress
          ? THREE.MathUtils.clamp(
              (details.length === 'cropped'
                ? 0.70 // True mini dress (mid-thigh)
                : details.length === 'regular'
                  ? 0.57 // Above-knee
                  : details.length === 'elongated'
                    ? 0.48 // Knee length
                    : details.length === 'midi'
                      ? 0.33 // Midi
                      : 0.15) - lengthAdjustM,
              0.13,
              0.80,
            )
          : isCoat
            ? THREE.MathUtils.clamp(
                (details.length === 'cropped'
                  ? 0.70
                  : details.length === 'regular'
                    ? 0.52
                    : details.length === 'elongated'
                      ? 0.38
                      : details.length === 'midi'
                        ? 0.30
                        : 0.18) - lengthAdjustM,
                0.16,
                0.86,
              )
            : isJacket
              ? THREE.MathUtils.clamp(
                  (details.length === 'cropped'
                    ? env.waistY + 0.015 // True cropped waist-length jacket ending cleanly above hips!
                    : details.length === 'elongated'
                      ? env.hipsY - 0.14
                      : env.hipsY - 0.02) - lengthAdjustM,
                  0.55,
                  1.14,
                )
              : THREE.MathUtils.clamp(
                  (isHoodie ? 0.84 : 0.88) - lenDelta * 0.65 - lengthAdjustM,
                  0.52,
                  1.12,
                );
  const yTopBack = isStraplessTop
    ? env.chestY + 0.032
    : isOffShoulder
      ? env.shoulderY - 0.042
      : env.neckY + 0.002;
  const neckDropFront = isStraplessTop || isOffShoulder
    ? 0.008
    : details.neckline === 'v_neck' || details.collar === 'v_neck'
      ? 0.092
      : details.neckline === 'scoop'
        ? 0.074
        : details.neckline === 'square'
          ? 0.068
          : details.neckline === 'boat'
            ? 0.032
            : details.collar === 'lapel'
              ? 0.068
              : details.neckline === 'turtleneck' || details.neckline === 'mock_neck' || details.collar === 'stand' || details.collar === 'hood' || details.hood
                ? 0.018
                : 0.042;

  const { mesh: torsoMesh, sampleR, sampleCollar } = buildContouredTorsoMesh({
    yBottom,
    yTopBack,
    neckDropFront,
    baseEase,
    drapeFromChest:
      isBodysuitOrSwim || gForm === 'corset' || gForm === 'bustier'
        ? 0.0
        : details.fit === 'oversized'
          ? isCoat
            ? 0.82
            : 0.62
          : isTshirt
            ? 0.14
            : isShirt
              ? 0.18
              : isDress
                ? 0.06
                : isHoodie
                  ? 0.36
                  : isJacket
                    ? 0.18
                    : 0.55,
    hemFlare: isDress ? 0.38 : isCoat ? 0.22 : 0.0,
    pleatAmp: isDress ? 0.022 : isCoat ? 0.010 : 0.0,
    foldAmp: isTshirt || isShirt ? 0.0016 : 0.0024,
    rings: isCoat || isDress ? 56 : 44,
    segs: 64,
    silhouette: details.skirtSilhouette,
    isPuffer,
    isPeplum: details.hemline === 'peplum',
    isCape: isCapeOrPoncho,
    hemMode:
      details.hemline === 'high_low' || details.skirtSilhouette === 'high_low'
        ? 'high_low'
        : details.hemline === 'asymmetric' || details.skirtSilhouette === 'asymmetric'
          ? 'asymmetric'
          : 'standard',
  });
  group.add(torsoMesh);
  if (details.pattern === 'rhinestones') addRhinestoneScatter(group, torsoMesh, 170);
  if (laceMat && laceZones.includes('hem')) {
    group.add(buildHemLaceBand(sampleR, yBottom, isDress ? 0.072 : 0.052, isDress ? 0.018 : 0.008, 64, laceMat));
  }
  if (laceMat && laceZones.includes('neckline')) {
    group.add(buildNecklineLaceBand(sampleCollar, 0.062, 64, laceMat));
  }

  // Crisp stitched hem / waistband finish (flush knitted rib on hoodies/sweaters so there is ZERO protruding shadow shelf!)
  if (isHoodie) {
    group.add(buildTrimBand(sampleR, yBottom + 0.042, 0, 0.044, 0.0006, 64, fabricMat));
  } else if (isJacket) {
    const isDenimJacket = fabric.materialType === 'Деним';
    const isBlazerJacket =
      (details.collar === 'lapel' ||
        gForm === 'blazer' ||
        gForm === 'tuxedo' ||
        details.neckline === 'collarless') &&
      !isDenimJacket;
    if (!isBlazerJacket) {
      const hemH = isDenimJacket ? 0.026 : 0.036;
      group.add(buildTrimBand(sampleR, yBottom + hemH, 0, hemH + 0.002, 0.0012, 64, isDenimJacket ? fabricMat : trimMat));
    }
  } else if (isTshirt || isShirt) {
    // Clean thin folded bottom hem band so T-shirt/shirt hem looks tailored and razor straight!
    group.add(buildTrimBand(sampleR, yBottom + 0.018, 0, 0.020, 0.0015, 64, fabricMat));
  }

  // ===== SHRINKWRAPPED ANATOMICAL SLEEVES (including puff, bishop, kimono, puffer & one-sleeve) =====
  if (details.sleeves !== 'sleeveless' && !isStraplessTop && !isCapeOrPoncho && gForm !== 'vest') {
    const isShort = details.sleeves === 'short';
    const sleeveEndT = isShort ? 0.36 : 0.90;
    const isPuff = details.sleeveStyle === 'puff';
    const isBishopOrKimono = details.sleeveStyle === 'bishop' || details.sleeveStyle === 'bell' || gForm === 'kimono';
    const sleeveEaseTop = baseEase + (isPuff ? 0.036 : isPuffer ? 0.026 : 0.002);
    const sleeveEaseBot = isShort
      ? baseEase + (isPuff ? 0.012 : 0.005)
      : baseEase * 0.72 + (isBishopOrKimono ? 0.038 : isPuffer ? 0.022 : details.cuffs === 'ribbed' ? -0.001 : 0.003);
    const hasCuff = !isShort && details.cuffs !== 'none' && !(laceMat && laceZones.includes('sleeves'));
    const sleeveArms = details.sleeveStyle === 'one_sleeve' ? [env.rightArm] : [env.leftArm, env.rightArm];

    for (const arm of sleeveArms) {
      group.add(
        buildShrinkwrappedLimbMesh(
          arm,
          0.02,
          sleeveEndT,
          sleeveEaseTop,
          sleeveEaseBot,
          isShort ? 0.06 : 0.05,
          0.0022,
          isShort ? 14 : 26,
          26,
          fabricMat,
          hasCuff ? trimMat : null,
          hasCuff ? 0.12 : 0,
        ),
      );
      if (laceMat && laceZones.includes('sleeves')) {
        group.add(buildSleeveLaceCuff(arm, sleeveEndT, sleeveEaseBot, laceMat));
      }
    }
  }

  // ===== REAL CONTOURED COLLAR / TURTLENECK / OFF-SHOULDER BARDOT / FLUSH LAPELS / HOOD =====
  if (isStraplessTop) {
    // Sleek straight strapless bustline edge (no neck collar)
    group.add(buildTrimBand(sampleR, yTopBack + 0.002, 0, 0.018, 0.0025, 64, trimMat));
  } else if (isOffShoulder) {
    // Draped off-shoulder bardot collar band
    group.add(buildTrimBand(sampleR, yTopBack + 0.010, 0, 0.048, 0.008, 64, trimMat));
  } else if (details.hood || details.collar === 'hood') {
    const hood = new THREE.Mesh(
      new THREE.SphereGeometry(0.135 + fitAdd * 0.6, 26, 20, 0, Math.PI * 2, 0, Math.PI * 0.66),
      trimMat,
    );
    hood.position.set(0, yTopBack + 0.042, -0.068);
    hood.rotation.x = -0.52;
    group.add(hood);
    group.add(buildCollarRingBand(sampleCollar, 0.022, 0.003, 64, trimMat));
  } else if (details.neckline === 'turtleneck') {
    group.add(buildCollarRingBand(sampleCollar, 0.088, 0.0045, 64, trimMat));
  } else if (details.collar === 'stand' || details.neckline === 'mock_neck' || details.neckline === 'mandarin') {
    group.add(buildCollarRingBand(sampleCollar, 0.052, 0.0035, 64, trimMat));
  } else if (details.neckline === 'collarless') {
    // Ultra-clean minimalist collarless round jewel edge (zero lapels!)
    group.add(buildCollarRingBand(sampleCollar, 0.012, 0.002, 64, trimMat));
  } else if (details.collar === 'lapel' || details.collar === 'classic') {
    group.add(buildCollarRingBand(sampleCollar, 0.024, 0.0035, 64, trimMat));
    buildFlushLapels(
      sampleR,
      yTopBack - neckDropFront * 0.55,
      isShirt ? env.chestY - 0.02 : env.chestY - 0.10,
      isShirt ? 0.22 : 0.34,
      details.collar === 'lapel',
    );
  } else if (!(laceMat && laceZones.includes('neckline'))) {
    // Crisp curved crewneck / V-neck rib band hugging the real neck base (omitted when delicate neckline lace is active)
    group.add(buildCollarRingBand(sampleCollar, 0.016, 0.0025, 64, trimMat));
  }

  // Sculpted waist belt / obi sash when belted (trench coats, wrap dresses, kimono, belted blazers)
  if (details.belted && yBottom < env.waistY - 0.01) {
    const isWideSash =
      gForm === 'kimono' ||
      details.construction?.waistbandType === 'waistband__obi_wrap_sash_belt' ||
      details.construction?.waistbandType === 'waistband__wide_corset_waist_cincher';
    const beltH = isWideSash ? 0.088 : 0.036;
    group.add(buildTrimBand(sampleR, env.waistY + beltH * 0.5, 0, beltH, 0.008, 64, trimMat));
    if (!isWideSash) {
      const buckleR = sampleR(env.waistY, 0) + 0.011;
      const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.044, 0.008), hardwareMat);
      buckle.position.set(0, env.waistY, buckleR);
      group.add(buckle);
    }
  }

  // Visible tailored slit / vent seam marker on hems & skirts when slit/split-hem is active
  if (
    (details.hemline === 'split' ||
      details.skirtSilhouette === 'slit' ||
      (details.construction?.slitType && details.construction.slitType !== 'slit__closed_no_slits_vents')) &&
    yBottom < env.hipsY - 0.05
  ) {
    const slitId = details.construction?.slitType ?? '';
    const isBackVent = /back_vent/.test(slitId);
    const slitTheta = isBackVent ? Math.PI : /side/.test(slitId) ? 0.72 : 0;
    const slitH = isDress ? 0.28 : isJacket || isCoat ? 0.14 : 0.20;
    const slitPts: THREE.Vector3[] = [];
    for (let k = 0; k <= 8; k++) {
      const y = THREE.MathUtils.lerp(yBottom + 0.008, Math.min(env.hipsY - 0.02, yBottom + slitH), k / 8);
      const r = sampleR(y, slitTheta) + 0.004;
      slitPts.push(new THREE.Vector3(Math.sin(slitTheta) * r, y, Math.cos(slitTheta) * r));
    }
    const slitCurve = new THREE.CatmullRomCurve3(slitPts);
    const slitShadowMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(fabric.hex).multiplyScalar(0.32),
      roughness: 0.95,
      metalness: 0.0,
    });
    group.add(new THREE.Mesh(new THREE.TubeGeometry(slitCurve, 10, 0.0038, 6, false), slitShadowMat));
  }

  // ===== SURFACE-CONFORMING HARDWARE (ZIPPER, BUTTONS, POCKETS) =====
  const frontTopY = yTopBack - neckDropFront - 0.015;
  const frontBodyH = Math.max(0.18, frontTopY - yBottom);

  // Avoid overlapping front zipper tube right on top of front metal buttons!
  if (details.zipper !== 'none' && details.zipper !== 'hidden_side' && !(isJacket && details.buttons !== 'none' && details.buttons !== 'concealed')) {
    const zipBottomY = details.zipper === 'half_zip' ? frontTopY - frontBodyH * 0.44 : yBottom + 0.02;
    const pts: THREE.Vector3[] = [];
    for (let k = 0; k <= 12; k++) {
      const y = THREE.MathUtils.lerp(zipBottomY, frontTopY, k / 12);
      const r = sampleR(y, 0) + 0.0045;
      pts.push(new THREE.Vector3(0, y, r));
    }
    const zipCurve = new THREE.CatmullRomCurve3(pts);
    group.add(new THREE.Mesh(new THREE.TubeGeometry(zipCurve, 16, 0.0042, 8, false), hardwareMat));
  }

  if (details.buttons !== 'none' && details.buttons !== 'concealed') {
    const isLapelFront = details.collar === 'lapel' || gForm === 'blazer' || gForm === 'tuxedo';
    const startBtnY = isLapelFront ? Math.min(frontTopY - 0.08, env.chestY - 0.115) : frontTopY - 0.08;
    const count = isLapelFront && isJacket ? (details.doubleBreasted ? 3 : 2) : Math.min(5, Math.max(2, Math.floor(frontBodyH * 4.5)));
    const btnMat =
      isLapelFront && isJacket && details.buttons === 'metal' && !isLightHex(fabric.hex)
        ? new THREE.MeshStandardMaterial({ color: 0xd4af37, roughness: 0.24, metalness: 0.86 })
        : hardwareMat;
    const btnCols = details.doubleBreasted ? [-0.24, 0.24] : [0];
    for (const colTheta of btnCols) {
      for (let i = 0; i < count; i++) {
        const btnY = startBtnY - i * 0.095;
        if (btnY < yBottom + 0.06) break;
        const r = sampleR(btnY, colTheta) + 0.0052;
        const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.0095, 0.0095, 0.005, 16), btnMat);
        btn.rotation.x = Math.PI / 2;
        btn.rotation.z = -colTheta;
        btn.position.set(Math.sin(colTheta) * r, btnY, Math.cos(colTheta) * r);
        group.add(btn);
      }
    }
  }

  if (details.pockets !== 'none') {
    if (details.pockets === 'kangaroo') {
      // Positioned neatly ABOVE the ribbed waistband so pocket and hem never clash
      const pBot = yBottom + 0.068;
      const pTop = yBottom + Math.min(0.24, frontBodyH * 0.40);
      const pPositions: number[] = [];
      const pIndices: number[] = [];
      const pCols = 14;
      const pRows = 6;
      for (let r = 0; r <= pRows; r++) {
        const vf = r / pRows;
        const y = THREE.MathUtils.lerp(pBot, pTop, vf);
        const halfArc = THREE.MathUtils.lerp(0.64, 0.44, vf);
        for (let c = 0; c <= pCols; c++) {
          const theta = THREE.MathUtils.lerp(-halfArc, halfArc, c / pCols);
          const rad = sampleR(y, theta) + 0.007;
          pPositions.push(Math.sin(theta) * rad, y, Math.cos(theta) * rad);
        }
      }
      const st = pCols + 1;
      for (let r = 0; r < pRows; r++) {
        for (let c = 0; c < pCols; c++) {
          const a = r * st + c;
          const b = a + 1;
          const d = (r + 1) * st + c;
          pIndices.push(a, b, d, b, d + 1, d);
        }
      }
      const pGeom = new THREE.BufferGeometry();
      pGeom.setAttribute('position', new THREE.Float32BufferAttribute(pPositions, 3));
      pGeom.setIndex(pIndices);
      pGeom.computeVertexNormals();
      group.add(new THREE.Mesh(pGeom, trimMat));
    } else {
      // Matte tonal pocket material (zero overhead specular sheen glare on welt top edges!)
      const pocketMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(fabric.hex).multiplyScalar(isLightHex(fabric.hex) ? 0.88 : 1.28),
        roughness: 0.90,
        metalness: 0.0,
      });
      const isWelt = details.pockets === 'welt';
      const pH = details.pockets === 'cargo' ? 0.105 : isWelt ? 0.009 : 0.088;
      const pW = details.pockets === 'cargo' ? 0.082 : isWelt ? 0.064 : 0.072;
      const pD = isWelt ? 0.0028 : 0.006;
      const pY = details.pockets === 'patch' ? env.chestY - 0.05 : yBottom + Math.min(0.24, frontBodyH * 0.32);
      for (const side of [-1, 1]) {
        const theta = side * 0.46;
        const rad = sampleR(pY, theta) + (isWelt ? 0.0025 : 0.005);
        const pMesh = new THREE.Mesh(new THREE.BoxGeometry(pW, pH, pD), pocketMat);
        pMesh.position.set(Math.sin(theta) * rad, pY, Math.cos(theta) * rad);
        pMesh.rotation.y = theta;
        group.add(pMesh);
      }
    }
  }

  // Fitted short black base shorts for non-dress / non-bodysuit / non-swimsuit tops
  if (garmentType !== 'dress' && !isBodysuitOrSwim) {
    addFittedBlackBaseShorts(Math.min(env.hipsY + 0.068, yBottom + 0.02));
  }

  return { group, textures: allTextures, clothSims, physicsProfile };
}
