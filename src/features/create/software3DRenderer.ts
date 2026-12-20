import * as THREE from 'three';

interface CachedMorphData {
  weights: number[];
  positions: Float32Array;
  normals: Float32Array;
}

interface CachedTexturePixels {
  data: Uint8ClampedArray;
  width: number;
  height: number;
  version: number;
}

const morphCache = new WeakMap<THREE.BufferGeometry, CachedMorphData>();
const skinCache = new WeakMap<THREE.SkinnedMesh, { positions: Float32Array; normals: Float32Array }>();
const textureCache = new WeakMap<THREE.Texture, CachedTexturePixels>();

// Pre-normalized 3-point studio directional lights matching ThreeGarmentViewer WebGL rig
const KEY_DIR = new THREE.Vector3(2.4, 3.6, 2.8).normalize();
const FILL_DIR = new THREE.Vector3(-2.6, 1.8, 1.8).normalize();
const RIM_DIR = new THREE.Vector3(0.0, 2.5, -3.2).normalize();

function clamp255(v: number): number {
  return v <= 0 ? 0 : v >= 255 ? 255 : v | 0;
}

function linearToSrgb(c: number): number {
  if (c <= 0) return 0;
  if (c >= 1) return 1;
  return c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
}

function packRgba(r: number, g: number, b: number, a = 255): number {
  // Little-endian ABGR for Uint32Array view over ImageData.data
  return ((a & 255) << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255);
}

function getTexturePixels(tex: THREE.Texture | null | undefined): CachedTexturePixels | null {
  if (!tex) return null;
  const cached = textureCache.get(tex);
  if (cached && cached.version === tex.version) return cached;

  const img = tex.image as
    | HTMLCanvasElement
    | HTMLImageElement
    | ImageBitmap
    | { width?: number; height?: number; data?: Uint8ClampedArray }
    | undefined;
  if (!img) return null;

  if ('data' in img && img.data instanceof Uint8ClampedArray && img.width && img.height) {
    const entry: CachedTexturePixels = {
      data: img.data,
      width: img.width,
      height: img.height,
      version: tex.version,
    };
    textureCache.set(tex, entry);
    return entry;
  }

  if (typeof HTMLCanvasElement !== 'undefined' && img instanceof HTMLCanvasElement) {
    const ctx = img.getContext('2d');
    if (!ctx || img.width <= 0 || img.height <= 0) return null;
    const id = ctx.getImageData(0, 0, img.width, img.height);
    const entry: CachedTexturePixels = {
      data: id.data,
      width: img.width,
      height: img.height,
      version: tex.version,
    };
    textureCache.set(tex, entry);
    return entry;
  }

  return null;
}

function computeSmoothNormals(
  positions: Float32Array,
  index: THREE.BufferAttribute | null,
  count: number,
  outNormals?: Float32Array,
): Float32Array {
  const normals = outNormals && outNormals.length === count * 3 ? outNormals : new Float32Array(count * 3);
  normals.fill(0);
  const triCount = index ? Math.floor(index.count / 3) : Math.floor(count / 3);
  const idxArr = index ? index.array : null;

  for (let t = 0; t < triCount; t++) {
    const i0 = idxArr ? idxArr[t * 3]! : t * 3;
    const i1 = idxArr ? idxArr[t * 3 + 1]! : t * 3 + 1;
    const i2 = idxArr ? idxArr[t * 3 + 2]! : t * 3 + 2;
    const p0 = i0 * 3;
    const p1 = i1 * 3;
    const p2 = i2 * 3;
    const ax = positions[p1]! - positions[p0]!;
    const ay = positions[p1 + 1]! - positions[p0 + 1]!;
    const az = positions[p1 + 2]! - positions[p0 + 2]!;
    const bx = positions[p2]! - positions[p0]!;
    const by = positions[p2 + 1]! - positions[p0 + 1]!;
    const bz = positions[p2 + 2]! - positions[p0 + 2]!;
    const nx = ay * bz - az * by;
    const ny = az * bx - ax * bz;
    const nz = ax * by - ay * bx;
    normals[p0] = normals[p0]! + nx;
    normals[p0 + 1] = normals[p0 + 1]! + ny;
    normals[p0 + 2] = normals[p0 + 2]! + nz;
    normals[p1] = normals[p1]! + nx;
    normals[p1 + 1] = normals[p1 + 1]! + ny;
    normals[p1 + 2] = normals[p1 + 2]! + nz;
    normals[p2] = normals[p2]! + nx;
    normals[p2 + 1] = normals[p2 + 1]! + ny;
    normals[p2 + 2] = normals[p2 + 2]! + nz;
  }

  for (let i = 0; i < count; i++) {
    const o = i * 3;
    const nx = normals[o]!;
    const ny = normals[o + 1]!;
    const nz = normals[o + 2]!;
    const len = Math.hypot(nx, ny, nz);
    if (len > 1e-6) {
      normals[o] = nx / len;
      normals[o + 1] = ny / len;
      normals[o + 2] = nz / len;
    } else {
      normals[o + 1] = 1;
    }
  }
  return normals;
}

function getEvaluatedGeometry(mesh: THREE.Mesh): {
  positions: Float32Array;
  normals: Float32Array | null;
} {
  const geom = mesh.geometry;
  const posAttr = geom.getAttribute('position') as THREE.BufferAttribute | undefined;
  const normAttr = geom.getAttribute('normal') as THREE.BufferAttribute | undefined;
  if (!posAttr) {
    return { positions: new Float32Array(0), normals: null };
  }

  // Evaluate SkinnedMesh (e.g. xbot.glb skeletal pose) on CPU once and cache
  if (mesh instanceof THREE.SkinnedMesh && mesh.skeleton) {
    const cachedSkin = skinCache.get(mesh);
    if (cachedSkin) return cachedSkin;
    mesh.skeleton.update();
    const count = posAttr.count;
    const positions = new Float32Array(count * 3);
    const v = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      v.fromBufferAttribute(posAttr, i);
      mesh.applyBoneTransform(i, v);
      positions[i * 3] = v.x;
      positions[i * 3 + 1] = v.y;
      positions[i * 3 + 2] = v.z;
    }
    const normals = computeSmoothNormals(positions, geom.getIndex(), count);
    const entry = { positions, normals };
    skinCache.set(mesh, entry);
    return entry;
  }

  const influences = mesh.morphTargetInfluences;
  const morphPositions = geom.morphAttributes?.position as THREE.BufferAttribute[] | undefined;

  if (!influences || !morphPositions || morphPositions.length === 0) {
    return {
      positions: posAttr.array as Float32Array,
      normals: normAttr ? (normAttr.array as Float32Array) : null,
    };
  }

  const cached = morphCache.get(geom);
  if (
    cached &&
    cached.weights.length === influences.length &&
    cached.weights.every((w, idx) => Math.abs(w - (influences[idx] ?? 0)) < 1e-4)
  ) {
    return { positions: cached.positions, normals: cached.normals };
  }

  const count = posAttr.count;
  const positions = cached?.positions.length === count * 3 ? cached.positions : new Float32Array(count * 3);

  const basePos = posAttr.array as Float32Array;
  positions.set(basePos);

  for (let m = 0; m < morphPositions.length; m++) {
    const w = influences[m] ?? 0;
    if (Math.abs(w) < 1e-5) continue;
    const mArr = morphPositions[m]!.array as Float32Array;
    for (let i = 0; i < count * 3; i++) {
      positions[i] = positions[i]! + mArr[i]! * w;
    }
  }

  const normals = computeSmoothNormals(positions, geom.getIndex(), count, cached?.normals);

  morphCache.set(geom, {
    weights: influences.slice(),
    positions,
    normals,
  });
  return { positions, normals };
}

function buildStudioBgRows(rh: number): Uint32Array<ArrayBuffer> {
  const rows = new Uint32Array(new ArrayBuffer(rh * 4));
  for (let y = 0; y < rh; y++) {
    const t = rh > 1 ? y / (rh - 1) : 0;
    let r: number;
    let g: number;
    let b: number;
    if (t < 0.5) {
      const u = t * 2;
      r = 250 + (246 - 250) * u;
      g = 249 + (245 - 249) * u;
      b = 246 + (241 - 246) * u;
    } else {
      const u = (t - 0.5) * 2;
      r = 246 + (236 - 246) * u;
      g = 245 + (234 - 245) * u;
      b = 241 + (228 - 241) * u;
    }
    rows[y] = packRgba(r | 0, g | 0, b | 0, 255);
  }
  return rows;
}

/**
 * Pure TypeScript Z-buffered textured 3D software rasterizer implementing the
 * Three.js renderer contract (`domElement`, `setSize`, `render`, `dispose`)
 * with vertex-color support (`COLOR_0`), bilinear texture filtering, and an
 * automatic 2× Supersampled Anti-Aliased (SSAA) HD pass when settled.
 */
export class Software3DRenderer {
  public readonly domElement: HTMLCanvasElement;
  public readonly isSoftware = true;

  private ctx: CanvasRenderingContext2D | null;
  private width = 420;
  private height = 520;
  private imageData: ImageData | null = null;
  private pixels32 = new Uint32Array(0);
  private bgRowColors = new Uint32Array(0);
  private zBuf = new Float32Array(0);

  // Active target buffers (points to 1× canvas buffers OR 2× SSAA buffers during HD pass)
  private rtW = 420;
  private rtH = 520;
  private rtPixels = new Uint32Array(0);
  private rtZBuf = new Float32Array(0);
  private ssaaPixels = new Uint32Array(0);
  private ssaaZBuf = new Float32Array(0);
  private ssaaBgRows = new Uint32Array(0);
  private useBilinear = false;

  // Reusable per-vertex projection scratch buffers
  private vCap = 0;
  private sx = new Float32Array(0);
  private sy = new Float32Array(0);
  private sz = new Float32Array(0);
  private sw = new Float32Array(0);
  private vlr = new Float32Array(0);
  private vlg = new Float32Array(0);
  private vlb = new Float32Array(0);
  private vsr = new Float32Array(0);
  private vu = new Float32Array(0);
  private vv = new Float32Array(0);

  private vpMatrix = new THREE.Matrix4();
  private mvpMatrix = new THREE.Matrix4();
  private instWorld = new THREE.Matrix4();
  private instLocal = new THREE.Matrix4();
  private normalMat = new THREE.Matrix3();
  private camPos = new THREE.Vector3();

  constructor() {
    this.domElement = document.createElement('canvas');
    this.domElement.style.width = '100%';
    this.domElement.style.height = '100%';
    this.domElement.style.display = 'block';
    this.ctx = this.domElement.getContext('2d', { alpha: false });
    this.setSize(420, 520, false);
  }

  public setSize(cssW: number, cssH: number, updateStyle = true): void {
    const safeW = Math.max(200, cssW || 420);
    const safeH = Math.max(240, cssH || 520);
    const scale = Math.min(1.25, 480 / safeW, 600 / safeH);
    const rw = Math.max(220, Math.round(safeW * scale));
    const rh = Math.max(260, Math.round(safeH * scale));

    if (rw !== this.width || rh !== this.height || this.pixels32.length !== rw * rh) {
      this.width = rw;
      this.height = rh;
      this.domElement.width = rw;
      this.domElement.height = rh;
      this.zBuf = new Float32Array(rw * rh);
      this.bgRowColors = buildStudioBgRows(rh);

      if (this.ctx) {
        this.imageData = this.ctx.createImageData(rw, rh);
        this.pixels32 = new Uint32Array(this.imageData.data.buffer);
      } else {
        this.imageData = null;
        this.pixels32 = new Uint32Array(rw * rh);
      }
      // Clear SSAA buffers so they reallocate lazily on next HD pass
      this.ssaaPixels = new Uint32Array(0);
      this.ssaaZBuf = new Float32Array(0);
    }

    if (updateStyle) {
      this.domElement.style.width = `${safeW}px`;
      this.domElement.style.height = `${safeH}px`;
    }
  }

  private ensureVertexCapacity(count: number): void {
    if (count <= this.vCap) return;
    const next = Math.max(count, this.vCap * 2, 1024);
    this.vCap = next;
    this.sx = new Float32Array(next);
    this.sy = new Float32Array(next);
    this.sz = new Float32Array(next);
    this.sw = new Float32Array(next);
    this.vlr = new Float32Array(next);
    this.vlg = new Float32Array(next);
    this.vlb = new Float32Array(next);
    this.vsr = new Float32Array(next);
    this.vu = new Float32Array(next);
    this.vv = new Float32Array(next);
  }

  public render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, highQuality = false): void {
    const outW = this.width;
    const outH = this.height;
    if (outW <= 0 || outH <= 0) return;

    scene.updateMatrixWorld(true);
    camera.updateMatrixWorld(true);
    this.vpMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.camPos.setFromMatrixPosition(camera.matrixWorld);

    let bgRows: Uint32Array;
    if (highQuality) {
      const sw = outW * 2;
      const sh = outH * 2;
      if (this.ssaaPixels.length !== sw * sh) {
        this.ssaaPixels = new Uint32Array(sw * sh);
        this.ssaaZBuf = new Float32Array(sw * sh);
        this.ssaaBgRows = buildStudioBgRows(sh);
      }
      this.rtW = sw;
      this.rtH = sh;
      this.rtPixels = this.ssaaPixels;
      this.rtZBuf = this.ssaaZBuf;
      bgRows = this.ssaaBgRows;
      this.useBilinear = true;
    } else {
      this.rtW = outW;
      this.rtH = outH;
      this.rtPixels = this.pixels32;
      this.rtZBuf = this.zBuf;
      bgRows = this.bgRowColors;
      this.useBilinear = false;
    }

    const rw = this.rtW;
    const rh = this.rtH;
    const pix = this.rtPixels;
    for (let y = 0; y < rh; y++) {
      pix.fill(bgRows[y]!, y * rw, (y + 1) * rw);
    }
    this.rtZBuf.fill(1e9);

    const opaqueMeshes: THREE.Mesh[] = [];
    const transparentMeshes: THREE.Mesh[] = [];

    scene.traverse((obj) => {
      if (!obj.visible) return;
      if (obj instanceof THREE.Mesh) {
        const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
        if (!mat || !mat.visible) return;
        if (mat.transparent && !(mat.alphaTest && mat.alphaTest > 0.05)) {
          transparentMeshes.push(obj);
        } else {
          opaqueMeshes.push(obj);
        }
      }
    });

    for (let i = 0; i < opaqueMeshes.length; i++) {
      this.drawMesh(opaqueMeshes[i]!, false);
    }
    for (let i = 0; i < transparentMeshes.length; i++) {
      this.drawMesh(transparentMeshes[i]!, true);
    }

    // 2×2 box-filter downsample from SSAA buffer into crisp anti-aliased output framebuffer
    if (highQuality) {
      const dst = this.pixels32;
      const src = this.ssaaPixels;
      for (let y = 0; y < outH; y++) {
        const sy0 = y * 2 * rw;
        const sy1 = sy0 + rw;
        const dy = y * outW;
        for (let x = 0; x < outW; x++) {
          const sx0 = x * 2;
          const p00 = src[sy0 + sx0]!;
          const p10 = src[sy0 + sx0 + 1]!;
          const p01 = src[sy1 + sx0]!;
          const p11 = src[sy1 + sx0 + 1]!;
          const r = ((p00 & 255) + (p10 & 255) + (p01 & 255) + (p11 & 255)) >> 2;
          const g = (((p00 >> 8) & 255) + ((p10 >> 8) & 255) + ((p01 >> 8) & 255) + ((p11 >> 8) & 255)) >> 2;
          const b = (((p00 >> 16) & 255) + ((p10 >> 16) & 255) + ((p01 >> 16) & 255) + ((p11 >> 16) & 255)) >> 2;
          dst[dy + x] = (255 << 24) | (b << 16) | (g << 8) | r;
        }
      }
    }

    if (this.ctx && this.imageData) {
      this.ctx.putImageData(this.imageData, 0, 0);
    }
  }

  private drawMesh(mesh: THREE.Mesh, isTransparentPass: boolean): void {
    const mat = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as
      | THREE.MeshStandardMaterial
      | THREE.MeshPhysicalMaterial
      | THREE.MeshBasicMaterial
      | undefined;
    if (!mat) return;

    const geom = mesh.geometry;
    if (!geom) return;

    const { positions, normals } = getEvaluatedGeometry(mesh);
    const vCount = Math.floor(positions.length / 3);
    if (vCount === 0) return;

    const uvAttr = geom.getAttribute('uv') as THREE.BufferAttribute | undefined;
    const uvs = uvAttr ? (uvAttr.array as Float32Array) : null;
    const colorAttr = mat.vertexColors
      ? (geom.getAttribute('color') as THREE.BufferAttribute | undefined)
      : undefined;
    const vColors = colorAttr ? (colorAttr.array as Float32Array) : null;
    const colorStride = colorAttr ? colorAttr.itemSize : 3;
    const index = geom.getIndex();

    const isBasic = mat instanceof THREE.MeshBasicMaterial;
    const rawColor = mat.color ?? new THREE.Color(0xffffff);
    const srgbColor = { r: 1, g: 1, b: 1 };
    rawColor.getRGB(srgbColor, THREE.SRGBColorSpace);
    const baseR = srgbColor.r;
    const baseG = srgbColor.g;
    const baseB = srgbColor.b;
    const opacity = typeof mat.opacity === 'number' ? mat.opacity : 1;
    const alphaTest = typeof mat.alphaTest === 'number' ? mat.alphaTest : 0;
    const depthWrite = mat.depthWrite !== false;
    const doubleSided = mat.side === THREE.DoubleSide;
    const roughness = 'roughness' in mat && typeof mat.roughness === 'number' ? mat.roughness : 0.65;
    const metalness = 'metalness' in mat && typeof mat.metalness === 'number' ? mat.metalness : 0.04;
    const specStrength = Math.max(0.04, (1 - roughness) * 0.48 + metalness * 0.42);
    const specPower = Math.max(6, Math.round((1 - roughness) * 32) + 6);

    const tex = 'map' in mat ? mat.map : null;
    const texPixels = getTexturePixels(tex);
    const texRepeatX = tex ? tex.repeat.x : 1;
    const texRepeatY = tex ? tex.repeat.y : 1;
    const texFlipY = tex ? tex.flipY !== false : true;
    const bilinear = this.useBilinear;

    const renderInstance = (worldMat: THREE.Matrix4) => {
      this.mvpMatrix.multiplyMatrices(this.vpMatrix, worldMat);
      this.normalMat.getNormalMatrix(worldMat);

      this.ensureVertexCapacity(vCount);
      const m = this.mvpMatrix.elements;
      const wm = worldMat.elements;
      const nm = this.normalMat.elements;

      const w = this.rtW;
      const h = this.rtH;
      const halfW = w * 0.5;
      const halfH = h * 0.5;

      const sx = this.sx;
      const sy = this.sy;
      const sz = this.sz;
      const sw = this.sw;
      const vlr = this.vlr;
      const vlg = this.vlg;
      const vlb = this.vlb;
      const vsr = this.vsr;
      const vu = this.vu;
      const vv = this.vv;

      const camX = this.camPos.x;
      const camY = this.camPos.y;
      const camZ = this.camPos.z;

      for (let i = 0; i < vCount; i++) {
        const o3 = i * 3;
        const px = positions[o3]!;
        const py = positions[o3 + 1]!;
        const pz = positions[o3 + 2]!;

        const cw = m[3]! * px + m[7]! * py + m[11]! * pz + m[15]!;
        sw[i] = cw;
        if (cw <= 0.05) {
          sz[i] = 1e9;
          continue;
        }
        const invW = 1 / cw;
        const cx = (m[0]! * px + m[4]! * py + m[8]! * pz + m[12]!) * invW;
        const cy = (m[1]! * px + m[5]! * py + m[9]! * pz + m[13]!) * invW;
        const cz = (m[2]! * px + m[6]! * py + m[10]! * pz + m[14]!) * invW;

        sx[i] = (cx + 1) * halfW;
        sy[i] = (1 - cy) * halfH;
        sz[i] = cz;

        if (uvs) {
          const o2 = i * 2;
          vu[i] = uvs[o2]! * texRepeatX;
          vv[i] = uvs[o2 + 1]! * texRepeatY;
        }

        let matR = baseR;
        let matG = baseG;
        let matB = baseB;
        if (vColors) {
          const oc = i * colorStride;
          matR *= linearToSrgb(vColors[oc]!);
          matG *= linearToSrgb(vColors[oc + 1]!);
          matB *= linearToSrgb(vColors[oc + 2]!);
        }

        if (isBasic) {
          vlr[i] = matR;
          vlg[i] = matG;
          vlb[i] = matB;
          vsr[i] = 0;
        } else {
          let wnx = 0;
          let wny = 1;
          let wnz = 0;
          if (normals) {
            const nx = normals[o3]!;
            const ny = normals[o3 + 1]!;
            const nz = normals[o3 + 2]!;
            wnx = nm[0]! * nx + nm[3]! * ny + nm[6]! * nz;
            wny = nm[1]! * nx + nm[4]! * ny + nm[7]! * nz;
            wnz = nm[2]! * nx + nm[5]! * ny + nm[8]! * nz;
            const nLen = Math.hypot(wnx, wny, wnz);
            if (nLen > 1e-5) {
              wnx /= nLen;
              wny /= nLen;
              wnz /= nLen;
            }
          }

          const wx = wm[0]! * px + wm[4]! * py + wm[8]! * pz + wm[12]!;
          const wy = wm[1]! * px + wm[5]! * py + wm[9]! * pz + wm[13]!;
          const wz = wm[2]! * px + wm[6]! * py + wm[10]! * pz + wm[14]!;
          let vx = camX - wx;
          let vy = camY - wy;
          let vz = camZ - wz;
          const vLen = Math.hypot(vx, vy, vz);
          if (vLen > 1e-5) {
            vx /= vLen;
            vy /= vLen;
            vz /= vLen;
          }

          const ndotvRaw = wnx * vx + wny * vy + wnz * vz;
          if (doubleSided && ndotvRaw < 0) {
            wnx = -wnx;
            wny = -wny;
            wnz = -wnz;
          }
          const ndotv = Math.max(0, wnx * vx + wny * vy + wnz * vz);

          // Soft editorial 3-point studio lighting
          const hemiT = wny * 0.5 + 0.5;
          let lr = 0.35 + 0.24 * hemiT;
          let lg = 0.34 + 0.24 * hemiT;
          let lb = 0.33 + 0.25 * hemiT;

          const dKey = Math.max(0, (wnx * KEY_DIR.x + wny * KEY_DIR.y + wnz * KEY_DIR.z + 0.16) / 1.16);
          const dFill = Math.max(0, wnx * FILL_DIR.x + wny * FILL_DIR.y + wnz * FILL_DIR.z);
          const dRim = Math.max(0, wnx * RIM_DIR.x + wny * RIM_DIR.y + wnz * RIM_DIR.z);

          lr += dKey * 0.62 + dFill * 0.22 + dRim * 0.26;
          lg += dKey * 0.60 + dFill * 0.21 + dRim * 0.26;
          lb += dKey * 0.58 + dFill * 0.24 + dRim * 0.28;

          const fresnel = (1 - ndotv) * (1 - ndotv) * 0.12;
          lr += fresnel;
          lg += fresnel;
          lb += fresnel * 1.03;

          const hx = KEY_DIR.x + vx;
          const hy = KEY_DIR.y + vy;
          const hz = KEY_DIR.z + vz;
          const hLen = Math.hypot(hx, hy, hz);
          let spec = 0;
          if (hLen > 1e-5) {
            const ndoth = Math.max(0, (wnx * hx + wny * hy + wnz * hz) / hLen);
            if (ndoth > 0.2) {
              spec = Math.pow(ndoth, specPower) * specStrength;
            }
          }

          vlr[i] = matR * lr;
          vlg[i] = matG * lg;
          vlb[i] = matB * lb;
          vsr[i] = spec;
        }
      }

      const idxArr = index ? index.array : null;
      const triCount = idxArr ? Math.floor(idxArr.length / 3) : Math.floor(vCount / 3);
      const pix = this.rtPixels;
      const zBuf = this.rtZBuf;

      const tData = texPixels ? texPixels.data : null;
      const tW = texPixels ? texPixels.width : 0;
      const tH = texPixels ? texPixels.height : 0;
      const useTex = tData !== null && uvs !== null;

      for (let t = 0; t < triCount; t++) {
        const i0 = idxArr ? idxArr[t * 3]! : t * 3;
        const i1 = idxArr ? idxArr[t * 3 + 1]! : t * 3 + 1;
        const i2 = idxArr ? idxArr[t * 3 + 2]! : t * 3 + 2;

        if (sw[i0]! <= 0.05 || sw[i1]! <= 0.05 || sw[i2]! <= 0.05) continue;

        const x0 = sx[i0]!;
        const y0 = sy[i0]!;
        const x1 = sx[i1]!;
        const y1 = sy[i1]!;
        const x2 = sx[i2]!;
        const y2 = sy[i2]!;

        const area = (x1 - x0) * (y2 - y0) - (y1 - y0) * (x2 - x0);
        if (!doubleSided && area >= 0) continue;
        if (Math.abs(area) < 0.08) continue;

        const minX = Math.max(0, Math.floor(Math.min(x0, x1, x2)));
        const maxX = Math.min(w - 1, Math.ceil(Math.max(x0, x1, x2)));
        const minY = Math.max(0, Math.floor(Math.min(y0, y1, y2)));
        const maxY = Math.min(h - 1, Math.ceil(Math.max(y0, y1, y2)));
        if (minX > maxX || minY > maxY) continue;

        const invArea = 1 / area;
        const z0 = sz[i0]!;
        const z1 = sz[i1]!;
        const z2 = sz[i2]!;

        const r0 = vlr[i0]!;
        const g0 = vlg[i0]!;
        const b0 = vlb[i0]!;
        const s0 = vsr[i0]!;
        const r1 = vlr[i1]!;
        const g1 = vlg[i1]!;
        const b1 = vlb[i1]!;
        const s1 = vsr[i1]!;
        const r2 = vlr[i2]!;
        const g2 = vlg[i2]!;
        const b2 = vlb[i2]!;
        const s2 = vsr[i2]!;

        const u0 = useTex ? vu[i0]! : 0;
        const v0 = useTex ? vv[i0]! : 0;
        const u1 = useTex ? vu[i1]! : 0;
        const v1 = useTex ? vv[i1]! : 0;
        const u2 = useTex ? vu[i2]! : 0;
        const v2 = useTex ? vv[i2]! : 0;

        for (let py = minY; py <= maxY; py++) {
          const fy = py + 0.5;
          const rowOff = py * w;
          for (let px = minX; px <= maxX; px++) {
            const fx = px + 0.5;
            const w0 = ((x1 - fx) * (y2 - fy) - (y1 - fy) * (x2 - fx)) * invArea;
            const w1 = ((x2 - fx) * (y0 - fy) - (y2 - fy) * (x0 - fx)) * invArea;
            const w2 = 1 - w0 - w1;
            if (w0 < -0.001 || w1 < -0.001 || w2 < -0.001) continue;

            const z = w0 * z0 + w1 * z1 + w2 * z2;
            const pIdx = rowOff + px;
            if (z >= zBuf[pIdx]!) continue;

            let cr = w0 * r0 + w1 * r1 + w2 * r2;
            let cg = w0 * g0 + w1 * g1 + w2 * g2;
            let cb = w0 * b0 + w1 * b1 + w2 * b2;
            const cs = w0 * s0 + w1 * s1 + w2 * s2;
            let alpha = opacity;

            if (useTex) {
              const u = w0 * u0 + w1 * u1 + w2 * u2;
              const v = w0 * v0 + w1 * v1 + w2 * v2;
              const uf = u - Math.floor(u);
              const vf = v - Math.floor(v);
              const fyTex = texFlipY ? 1 - vf : vf;

              if (bilinear) {
                const txF = uf * (tW - 1);
                const tyF = fyTex * (tH - 1);
                const xA = Math.min(tW - 1, Math.max(0, txF | 0));
                const yA = Math.min(tH - 1, Math.max(0, tyF | 0));
                const xB = (xA + 1) % tW;
                const yB = Math.min(tH - 1, yA + 1);
                const fxB = txF - xA;
                const fyB = tyF - yA;
                const o00 = (yA * tW + xA) << 2;
                const o10 = (yA * tW + xB) << 2;
                const o01 = (yB * tW + xA) << 2;
                const o11 = (yB * tW + xB) << 2;
                const b00 = (1 - fxB) * (1 - fyB);
                const b10 = fxB * (1 - fyB);
                const b01 = (1 - fxB) * fyB;
                const b11 = fxB * fyB;
                const ta = (tData![o00 + 3]! * b00 + tData![o10 + 3]! * b10 + tData![o01 + 3]! * b01 + tData![o11 + 3]! * b11) / 255;
                if (alphaTest > 0 && ta < alphaTest) continue;
                alpha *= ta;
                if (alpha < 0.04) continue;
                const tr = (tData![o00]! * b00 + tData![o10]! * b10 + tData![o01]! * b01 + tData![o11]! * b11) / 255;
                const tg = (tData![o00 + 1]! * b00 + tData![o10 + 1]! * b10 + tData![o01 + 1]! * b01 + tData![o11 + 1]! * b11) / 255;
                const tb = (tData![o00 + 2]! * b00 + tData![o10 + 2]! * b10 + tData![o01 + 2]! * b01 + tData![o11 + 2]! * b11) / 255;
                cr *= tr;
                cg *= tg;
                cb *= tb;
              } else {
                const tx = Math.min(tW - 1, Math.max(0, (uf * tW) | 0));
                const ty = Math.min(tH - 1, Math.max(0, (fyTex * tH) | 0));
                const to = (ty * tW + tx) << 2;
                const ta = tData![to + 3]! / 255;
                if (alphaTest > 0 && ta < alphaTest) continue;
                alpha *= ta;
                if (alpha < 0.04) continue;
                cr *= tData![to]! / 255;
                cg *= tData![to + 1]! / 255;
                cb *= tData![to + 2]! / 255;
              }
            }

            const fr = clamp255((cr + cs) * 255);
            const fg = clamp255((cg + cs) * 255);
            const fb = clamp255((cb + cs) * 255);

            if (isTransparentPass || alpha < 0.96) {
              const dst = pix[pIdx]!;
              const dr = dst & 255;
              const dg = (dst >> 8) & 255;
              const db = (dst >> 16) & 255;
              const invA = 1 - alpha;
              pix[pIdx] = packRgba(
                clamp255(fr * alpha + dr * invA),
                clamp255(fg * alpha + dg * invA),
                clamp255(fb * alpha + db * invA),
                255,
              );
              if (depthWrite && alpha > 0.45) {
                zBuf[pIdx] = z;
              }
            } else {
              pix[pIdx] = packRgba(fr, fg, fb, 255);
              if (depthWrite) {
                zBuf[pIdx] = z;
              }
            }
          }
        }
      }
    };

    if (mesh instanceof THREE.InstancedMesh) {
      const count = mesh.count;
      for (let i = 0; i < count; i++) {
        mesh.getMatrixAt(i, this.instLocal);
        this.instWorld.multiplyMatrices(mesh.matrixWorld, this.instLocal);
        renderInstance(this.instWorld);
      }
    } else {
      renderInstance(mesh.matrixWorld);
    }
  }

  public dispose(): void {
    this.imageData = null;
    this.pixels32 = new Uint32Array(0);
    this.zBuf = new Float32Array(0);
    this.ssaaPixels = new Uint32Array(0);
    this.ssaaZBuf = new Float32Array(0);
    this.ctx = null;
  }
}
