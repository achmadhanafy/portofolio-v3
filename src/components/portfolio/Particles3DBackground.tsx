"use client";

import { useEffect, useRef } from "react";

export const HORIZONTAL_SCROLL_EVENT = "portfolio:horizontal-scroll";

export interface HorizontalScrollDetail {
  /** Normalized progress from 0 (left) to 1 (right) */
  progress: number;
  /** Signed delta since previous scroll event */
  delta: number;
}

interface GltfAccessor {
  bufferView: number;
  byteOffset?: number;
  componentType: number;
  count: number;
  type: string;
  min?: number[];
  max?: number[];
}

interface GltfBufferView {
  buffer: number;
  byteOffset?: number;
  byteLength: number;
  byteStride?: number;
}

interface GltfPrimitive {
  attributes: Record<string, number>;
  mode?: number;
}

interface GltfMesh {
  primitives: GltfPrimitive[];
}

interface GltfNode {
  children?: number[];
  mesh?: number;
  matrix?: number[];
}

interface GltfJson {
  scenes?: Array<{ nodes?: number[] }>;
  scene?: number;
  nodes?: GltfNode[];
  meshes?: GltfMesh[];
  accessors?: GltfAccessor[];
  bufferViews?: GltfBufferView[];
}

interface DrawBatch {
  posBuffer: WebGLBuffer;
  colBuffer: WebGLBuffer | null;
  posOffset: number;
  colOffset: number;
  posStride: number;
  colStride: number;
  colSize: number;
  count: number;
  nodeMatrix: Float32Array;
}

const VERTEX_SHADER = /* glsl */ `
  attribute vec3 aPosition;
  attribute vec4 aColor;

  uniform mat4 uProjection;
  uniform mat4 uView;
  uniform mat4 uModel;
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uSize;
  uniform float uScrollY;
  uniform float uScrollX;
  uniform float uVelocity;
  uniform float uHasColor;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec3 p = aPosition;

    // Smooth ambient breathing + gentle scroll-reactive wave in 3D space
    float phase = p.x * 0.35 + p.y * 0.25 + p.z * 0.3;
    float s = sin(uTime * 0.42 + phase);
    float c = cos(uTime * 0.35 + phase * 0.8);
    float scrollRipple = sin(uScrollY * 6.28318 + p.y * 0.5) * 0.12;
    float horizShear = (uScrollX - 0.5) * p.y * 0.14;

    p.x += s * 0.08 + horizShear;
    p.y += c * 0.07;
    p.z += scrollRipple;

    // Subtle radial bloom tied to smooth damped scroll velocity
    p *= (1.0 + clamp(uVelocity * 0.12, 0.0, 0.16));

    vec4 mvPosition = uView * uModel * vec4(p, 1.0);
    float dist = max(-mvPosition.z, 0.85);

    float twinkle = 0.80 + 0.20 * sin(uTime * 1.25 + phase * 3.5);
    gl_PointSize = clamp((uSize * uPixelRatio * twinkle) / dist, 1.2, 6.2);

    // Blend vertex color with Obsidian & Burnt Orange palette
    vec3 baseCol = mix(vec3(0.95, 0.90, 0.86), aColor.rgb, uHasColor);
    vec3 warmAccent = vec3(1.0, 0.54, 0.30);
    vec3 softPeach = vec3(1.0, 0.76, 0.62);
    float accentMix = smoothstep(-0.35, 0.95, sin(phase * 1.7 + uScrollY * 3.14));
    vColor = mix(
      baseCol * vec3(0.95, 0.90, 0.87),
      mix(softPeach, warmAccent, accentMix),
      0.40 + 0.22 * accentMix
    );

    float nearFade = smoothstep(0.7, 2.3, dist);
    float farFade = 1.0 - smoothstep(10.5, 26.0, dist);
    vAlpha = nearFade * farFade * (0.42 + 0.34 * twinkle);

    gl_Position = uProjection * mvPosition;
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  precision mediump float;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d2 = dot(uv, uv);
    if (d2 > 0.25) discard;

    // Fast quadratic radial glow (no sqrt/pow) for smooth 60/120fps scrolling
    float core = 1.0 - d2 * 4.0;
    float a = vAlpha * core * core;
    gl_FragColor = vec4(vColor * a, a);
  }
`;

const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
// Frame-rate-independent exponential smoothing (silky at 30/60/120Hz)
const dampFactor = (speed: number, dt: number) => 1 - Math.exp(-speed * dt);

// ── Minimal column-major 4x4 matrix helpers (zero dependencies) ──

function mat4Identity(): Float32Array {
  const m = new Float32Array(16);
  m[0] = m[5] = m[10] = m[15] = 1;
  return m;
}

function mat4Multiply(out: Float32Array, a: Float32Array, b: Float32Array): Float32Array {
  for (let col = 0; col < 4; col++) {
    const b0 = b[col * 4];
    const b1 = b[col * 4 + 1];
    const b2 = b[col * 4 + 2];
    const b3 = b[col * 4 + 3];
    out[col * 4] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3;
    out[col * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3;
    out[col * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
    out[col * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
  }
  return out;
}

function mat4Perspective(
  out: Float32Array,
  fovRad: number,
  aspect: number,
  near: number,
  far: number,
): Float32Array {
  const f = 1 / Math.tan(fovRad / 2);
  const nf = 1 / (near - far);
  out.fill(0);
  out[0] = f / Math.max(aspect, 0.001);
  out[5] = f;
  out[10] = (far + near) * nf;
  out[11] = -1;
  out[14] = 2 * far * near * nf;
  return out;
}

function mat4LookAt(
  out: Float32Array,
  ex: number,
  ey: number,
  ez: number,
  cx: number,
  cy: number,
  cz: number,
): Float32Array {
  let zx = ex - cx;
  let zy = ey - cy;
  let zz = ez - cz;
  let len = Math.hypot(zx, zy, zz) || 1;
  zx /= len;
  zy /= len;
  zz /= len;

  let xx = zz;
  let xy = 0;
  let xz = -zx;
  len = Math.hypot(xx, xy, xz);
  if (len < 1e-6) {
    xx = 1;
    xy = 0;
    xz = 0;
  } else {
    xx /= len;
    xy /= len;
    xz /= len;
  }

  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;

  out[0] = xx;
  out[1] = yx;
  out[2] = zx;
  out[3] = 0;
  out[4] = xy;
  out[5] = yy;
  out[6] = zy;
  out[7] = 0;
  out[8] = xz;
  out[9] = yz;
  out[10] = zz;
  out[11] = 0;
  out[12] = -(xx * ex + xy * ey + xz * ez);
  out[13] = -(yx * ex + yy * ey + yz * ez);
  out[14] = -(zx * ex + zy * ey + zz * ez);
  out[15] = 1;
  return out;
}

function mat4ComposeEulerXYZ(
  out: Float32Array,
  tx: number,
  ty: number,
  tz: number,
  rx: number,
  ry: number,
  rz: number,
  scale: number,
): Float32Array {
  const cx = Math.cos(rx), sx = Math.sin(rx);
  const cy = Math.cos(ry), sy = Math.sin(ry);
  const cz = Math.cos(rz), sz = Math.sin(rz);

  out[0] = cy * cz * scale;
  out[1] = cy * sz * scale;
  out[2] = -sy * scale;
  out[3] = 0;

  out[4] = (sx * sy * cz - cx * sz) * scale;
  out[5] = (sx * sy * sz + cx * cz) * scale;
  out[6] = sx * cy * scale;
  out[7] = 0;

  out[8] = (cx * sy * cz + sx * sz) * scale;
  out[9] = (cx * sy * sz - sx * cz) * scale;
  out[10] = cx * cy * scale;
  out[11] = 0;

  out[12] = tx;
  out[13] = ty;
  out[14] = tz;
  out[15] = 1;
  return out;
}

function transformPoint(m: Float32Array, x: number, y: number, z: number): [number, number, number] {
  return [
    m[0] * x + m[4] * y + m[8] * z + m[12],
    m[1] * x + m[5] * y + m[9] * z + m[13],
    m[2] * x + m[6] * y + m[10] * z + m[14],
  ];
}

function compileShader(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function parseGlbPointCloud(
  gl: WebGLRenderingContext,
  arrayBuffer: ArrayBuffer,
  densityRatio: number,
): { batches: DrawBatch[]; normMatrix: Float32Array; buffers: WebGLBuffer[] } | null {
  if (arrayBuffer.byteLength < 20) return null;
  const view = new DataView(arrayBuffer);
  if (view.getUint32(0, true) !== 0x46546c67 || view.getUint32(4, true) !== 2) {
    return null;
  }

  let json: GltfJson | null = null;
  let binOffset = 0;
  let binLength = 0;
  let offset = 12;

  while (offset + 8 <= arrayBuffer.byteLength) {
    const chunkLen = view.getUint32(offset, true);
    const chunkType = view.getUint32(offset + 4, true);
    const dataStart = offset + 8;
    if (chunkType === 0x4e4f534a) {
      json = JSON.parse(new TextDecoder().decode(new Uint8Array(arrayBuffer, dataStart, chunkLen))) as GltfJson;
    } else if (chunkType === 0x004e4942) {
      binOffset = dataStart;
      binLength = chunkLen;
    }
    offset = dataStart + chunkLen;
  }

  if (!json?.meshes || !json.accessors || !json.bufferViews || !binLength) return null;

  const binBytes = new Uint8Array(arrayBuffer, binOffset, binLength);
  const nodes = json.nodes ?? [];
  const meshes = json.meshes;
  const accessors = json.accessors;
  const bufferViews = json.bufferViews;

  const meshEntries: Array<{ meshIndex: number; worldMatrix: Float32Array }> = [];
  const visitNode = (nodeIdx: number, parentWorld: Float32Array) => {
    const node = nodes[nodeIdx];
    if (!node) return;
    let world = parentWorld;
    if (node.matrix?.length === 16) {
      world = mat4Multiply(new Float32Array(16), parentWorld, new Float32Array(node.matrix));
    }
    if (typeof node.mesh === "number") {
      meshEntries.push({ meshIndex: node.mesh, worldMatrix: world });
    }
    if (node.children) {
      for (const childIdx of node.children) visitNode(childIdx, world);
    }
  };

  const sceneIdx = json.scene ?? 0;
  const rootNodes = json.scenes?.[sceneIdx]?.nodes;
  if (rootNodes?.length) {
    const id = mat4Identity();
    for (const r of rootNodes) visitNode(r, id);
  } else {
    meshes.forEach((_, idx) => meshEntries.push({ meshIndex: idx, worldMatrix: mat4Identity() }));
  }

  const batches: DrawBatch[] = [];
  const buffers: WebGLBuffer[] = [];
  const viewBufferCache = new Map<number, WebGLBuffer>();

  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;

  const getGpuBuffer = (bvIdx: number): WebGLBuffer | null => {
    const existing = viewBufferCache.get(bvIdx);
    if (existing) return existing;
    const bv = bufferViews[bvIdx];
    if (!bv) return null;
    const start = bv.byteOffset ?? 0;
    const buf = gl.createBuffer();
    if (!buf) return null;
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, binBytes.slice(start, start + bv.byteLength), gl.STATIC_DRAW);
    viewBufferCache.set(bvIdx, buf);
    buffers.push(buf);
    return buf;
  };

  for (const entry of meshEntries) {
    const mesh = meshes[entry.meshIndex];
    if (!mesh) continue;
    for (const prim of mesh.primitives) {
      const posIdx = prim.attributes.POSITION;
      if (posIdx === undefined) continue;
      const posAcc = accessors[posIdx];
      if (!posAcc || posAcc.componentType !== 5126 || posAcc.type !== "VEC3") continue;

      const posBv = bufferViews[posAcc.bufferView];
      if (!posBv) continue;
      const posStride = posBv.byteStride ?? 12;
      const posBuffer = getGpuBuffer(posAcc.bufferView);
      if (!posBuffer) continue;

      let colBuffer: WebGLBuffer | null = null;
      let colOffset = 0;
      let colStride = 16;
      let colSize = 4;
      const colIdx = prim.attributes.COLOR_0;
      if (colIdx !== undefined) {
        const colAcc = accessors[colIdx];
        if (colAcc && colAcc.componentType === 5126 && (colAcc.type === "VEC4" || colAcc.type === "VEC3")) {
          const colBv = bufferViews[colAcc.bufferView];
          if (colBv) {
            colSize = colAcc.type === "VEC4" ? 4 : 3;
            colStride = colBv.byteStride ?? colSize * 4;
            colOffset = colAcc.byteOffset ?? 0;
            colBuffer = getGpuBuffer(colAcc.bufferView);
          }
        }
      }

      if (posAcc.min && posAcc.max) {
        for (const x of [posAcc.min[0], posAcc.max[0]]) {
          for (const y of [posAcc.min[1], posAcc.max[1]]) {
            for (const z of [posAcc.min[2], posAcc.max[2]]) {
              const [wx, wy, wz] = transformPoint(entry.worldMatrix, x, y, z);
              if (wx < minX) minX = wx;
              if (wy < minY) minY = wy;
              if (wz < minZ) minZ = wz;
              if (wx > maxX) maxX = wx;
              if (wy > maxY) maxY = wy;
              if (wz > maxZ) maxZ = wz;
            }
          }
        }
      }

      batches.push({
        posBuffer,
        colBuffer,
        posOffset: posAcc.byteOffset ?? 0,
        colOffset,
        posStride,
        colStride,
        colSize,
        count: Math.max(1, Math.floor(posAcc.count * densityRatio)),
        nodeMatrix: entry.worldMatrix,
      });
    }
  }

  if (batches.length === 0) return null;

  const cx = isFinite(minX) ? (minX + maxX) * 0.5 : 0;
  const cy = isFinite(minY) ? (minY + maxY) * 0.5 : 0;
  const cz = isFinite(minZ) ? (minZ + maxZ) * 0.5 : 0;
  const maxDim = Math.max(
    isFinite(maxX - minX) ? maxX - minX : 1,
    isFinite(maxY - minY) ? maxY - minY : 1,
    isFinite(maxZ - minZ) ? maxZ - minZ : 1,
    0.001,
  );
  const targetScale = 9.4 / maxDim;

  const translate = mat4Identity();
  translate[12] = -cx;
  translate[13] = -cy;
  translate[14] = -cz;

  const scaleM = mat4Identity();
  scaleM[0] = scaleM[5] = scaleM[10] = targetScale;

  const normMatrix = mat4Multiply(new Float32Array(16), scaleM, translate);
  return { batches, normMatrix, buffers };
}

/**
 * Scroll-reactive 3D particles background rendered with native WebGL from /3d/particles_3d.glb.
 * Tuned for locked 60/120fps scrolling alongside glassmorphism cards:
 * - Balanced particle overdraw budget (clean starry cloud instead of blown-out fill)
 * - Fast quadratic radial glow fragment shader (no sqrt/pow)
 * - Frame-rate-independent exponential damping + smooth velocity derived from lag
 * - Zero layout reads inside scroll listeners (cached section bounds)
 */
export default function Particles3DBackground() {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    const backdrop = backdropRef.current;
    if (!host || !canvas) return;

    const gl = canvas.getContext("webgl", {
      alpha: true,
      antialias: false,
      powerPreference: "high-performance",
      premultipliedAlpha: true,
      preserveDrawingBuffer: false,
    });
    if (!gl) return;

    const vert = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
    const frag = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    const program = gl.createProgram();
    if (!vert || !frag || !program) return;

    gl.attachShader(program, vert);
    gl.attachShader(program, frag);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      gl.deleteShader(vert);
      gl.deleteShader(frag);
      return;
    }

    gl.useProgram(program);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.disable(gl.DEPTH_TEST);
    gl.clearColor(0, 0, 0, 0);

    const aPosition = gl.getAttribLocation(program, "aPosition");
    const aColor = gl.getAttribLocation(program, "aColor");
    const uProjection = gl.getUniformLocation(program, "uProjection");
    const uView = gl.getUniformLocation(program, "uView");
    const uModel = gl.getUniformLocation(program, "uModel");
    const uTime = gl.getUniformLocation(program, "uTime");
    const uPixelRatio = gl.getUniformLocation(program, "uPixelRatio");
    const uSize = gl.getUniformLocation(program, "uSize");
    const uScrollY = gl.getUniformLocation(program, "uScrollY");
    const uScrollX = gl.getUniformLocation(program, "uScrollX");
    const uVelocity = gl.getUniformLocation(program, "uVelocity");
    const uHasColor = gl.getUniformLocation(program, "uHasColor");

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const isMobileInit = window.innerWidth < 768;
    const isLowPower =
      isMobileInit ||
      Boolean(navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);

    // Balanced density keeps the exact 3D geode cloud crisp & glowing while avoiding
    // heavy GPU overdraw behind glassmorphism backdrop-filter cards (~66k desktop / ~36k mobile).
    const densityRatio = isMobileInit ? 0.12 : isLowPower ? 0.16 : 0.22;

    let pixelRatio = Math.min(window.devicePixelRatio || 1, isMobileInit ? 1.25 : 1.5);
    let viewW = window.innerWidth;
    let viewH = window.innerHeight;
    let hostTopAbs = 0;
    let hostHeight = 1;
    let maxWinScrollX = 0;

    const projection = mat4Identity();
    const view = mat4Identity();
    const groupModel = mat4Identity();
    const tempModel = mat4Identity();
    const finalModel = mat4Identity();

    const measureLayout = () => {
      viewW = window.innerWidth;
      viewH = window.innerHeight;
      const rect = host.getBoundingClientRect();
      hostTopAbs = rect.top + window.scrollY;
      hostHeight = Math.max(rect.height, 1);
      maxWinScrollX = Math.max(document.documentElement.scrollWidth - viewW, 0);
    };

    const setSize = () => {
      measureLayout();
      pixelRatio = Math.min(window.devicePixelRatio || 1, viewW < 768 ? 1.25 : 1.5);
      const cw = Math.max(1, Math.round(viewW * pixelRatio));
      const ch = Math.max(1, Math.round(viewH * pixelRatio));
      if (canvas.width !== cw || canvas.height !== ch) {
        canvas.width = cw;
        canvas.height = ch;
      }
      gl.viewport(0, 0, cw, ch);
      mat4Perspective(projection, (52 * Math.PI) / 180, viewW / Math.max(viewH, 1), 0.1, 80);
    };
    setSize();

    const resizeObserver =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => measureLayout())
        : null;
    resizeObserver?.observe(document.documentElement);

    let disposed = false;
    let batches: DrawBatch[] = [];
    let normMatrix: Float32Array = mat4Identity();
    let gpuBuffers: WebGLBuffer[] = [];

    const controller = new AbortController();
    fetch("/3d/particles_3d.glb", { signal: controller.signal })
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .then((buf) => {
        if (!buf || disposed) return;
        const parsed = parseGlbPointCloud(gl, buf, densityRatio);
        if (!parsed) return;
        batches = parsed.batches;
        normMatrix = parsed.normMatrix;
        gpuBuffers = parsed.buffers;
      })
      .catch(() => {
        // Silent fallback if GLB fails to load or request aborted
      });

    // Scroll & pointer targets (no layout reads inside scroll event!)
    let targetScrollY = 0;
    let currentScrollY = 0;

    let targetReveal = 0;
    let currentReveal = 0;
    let lastAppliedReveal = -1;

    let targetScrollX = 0.5;
    let currentScrollX = 0.5;

    let targetMouseX = 0;
    let targetMouseY = 0;
    let currentMouseX = 0;
    let currentMouseY = 0;

    let isVisible = false;

    const updateScrollMetrics = () => {
      const top = hostTopAbs - window.scrollY;
      const bottom = top + hostHeight;
      const totalSpan = Math.max(hostHeight + viewH * 0.2, 1);

      // Single continuous scroll curve from Hero exit all the way to the footer (no kink at top=0)
      const rawProgress = (viewH * 0.9 - top) / totalSpan;
      targetScrollY = Math.min(Math.max(rawProgress, 0), 1);

      // Parallax reveal stage completes before ChatbotSection content settles into view
      const rawReveal = (viewH - top) / (viewH * 0.85);
      targetReveal = Math.min(Math.max(rawReveal, 0), 1);

      isVisible = top < viewH * 1.1 && bottom > -viewH * 0.1;

      if (maxWinScrollX > 4) {
        targetScrollX = Math.min(Math.max(window.scrollX / maxWinScrollX, 0), 1);
      }
    };

    const onHorizontalScroll = (e: Event) => {
      const custom = e as CustomEvent<HorizontalScrollDetail>;
      if (!custom.detail) return;
      targetScrollX = Math.min(Math.max(custom.detail.progress, 0), 1);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || reducedMotion) return;
      targetMouseX = (e.clientX / Math.max(viewW, 1)) * 2 - 1;
      targetMouseY = (e.clientY / Math.max(viewH, 1)) * 2 - 1;
    };

    updateScrollMetrics();
    currentScrollY = targetScrollY;
    currentReveal = targetReveal;

    window.addEventListener("resize", setSize, { passive: true });
    window.addEventListener("scroll", updateScrollMetrics, { passive: true });
    window.addEventListener(HORIZONTAL_SCROLL_EVENT, onHorizontalScroll);
    window.addEventListener("pointermove", onPointerMove, { passive: true });

    let rafId = 0;
    let lastTs = performance.now();
    const startTs = lastTs;
    let slowTime = 0;

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      if (document.hidden || !isVisible) {
        lastTs = now;
        return;
      }

      const dt = Math.min(Math.max((now - lastTs) / 1000, 0.001), 0.05);
      lastTs = now;
      const elapsed = (now - startTs) / 1000;
      slowTime += dt * 0.12;

      // Frame-rate-independent exponential smoothing — silky at 60Hz and 120Hz ProMotion
      const kScroll = dampFactor(reducedMotion ? 10 : 5.5, dt);
      const kReveal = dampFactor(6.2, dt);
      const kHoriz = dampFactor(6.0, dt);
      const kMouse = dampFactor(3.8, dt);

      currentScrollY += (targetScrollY - currentScrollY) * kScroll;
      currentReveal += (targetReveal - currentReveal) * kReveal;
      currentScrollX += (targetScrollX - currentScrollX) * kHoriz;
      currentMouseX += (targetMouseX - currentMouseX) * kMouse;
      currentMouseY += (targetMouseY - currentMouseY) * kMouse;

      const easedReveal = easeOutCubic(currentReveal);

      // Update DOM styles only when reveal visibly changes (avoids constant style recalc)
      if (Math.abs(easedReveal - lastAppliedReveal) > 0.0005) {
        lastAppliedReveal = easedReveal;
        const parallaxY = (1 - easedReveal) * 96;
        const parallaxScale = 0.9 + easedReveal * 0.1;
        const opacity = Math.min(easedReveal * 1.15, 1);
        canvas.style.opacity = opacity.toFixed(3);
        canvas.style.transform = `translate3d(0, ${parallaxY.toFixed(1)}px, 0) scale(${parallaxScale.toFixed(4)})`;

        if (backdrop) {
          backdrop.style.opacity = Math.min(easedReveal * 1.2, 1).toFixed(3);
          backdrop.style.transform = `translate3d(0, ${(parallaxY * 0.5).toFixed(1)}px, 0)`;
        }
      }

      if (batches.length === 0) return;

      // Smooth damped velocity derived directly from scroll lag (zero wheel-notch spikes!)
      const velY = (targetScrollY - currentScrollY) * 8.0;
      const velX = (targetScrollX - currentScrollX) * 5.0;
      const combinedVelocity = Math.min(Math.hypot(velY, velX), 1.2);

      const hOffset = currentScrollX - 0.5;
      const ambientRotY = reducedMotion ? 0 : elapsed * 0.04;
      const ambientRotX = reducedMotion ? 0 : Math.sin(elapsed * 0.2) * 0.07;

      const entryZoom = (1 - easedReveal) * 3.2;
      const entryDrop = (1 - easedReveal) * -1.2;

      const camX =
        Math.sin(currentScrollY * Math.PI * 2.0) * 1.05 +
        hOffset * 2.2 +
        currentMouseX * 0.4;
      const camY = (0.5 - currentScrollY) * 2.0 - currentMouseY * 0.3 + entryDrop;
      const camZ =
        5.8 +
        entryZoom -
        Math.sin(currentScrollY * Math.PI) * 1.5 -
        Math.abs(hOffset) * 0.5;

      mat4LookAt(
        view,
        camX,
        camY,
        camZ,
        hOffset * 0.55,
        (0.5 - currentScrollY) * 0.35 + entryDrop * 0.25,
        0,
      );

      mat4ComposeEulerXYZ(
        groupModel,
        -hOffset * 1.1,
        (currentScrollY - 0.5) * 0.8 - (1 - easedReveal) * 0.55,
        0,
        currentScrollY * 0.85 - 0.2 + velY * 0.12 + ambientRotX + (1 - easedReveal) * 0.32,
        currentScrollY * Math.PI * 1.75 + hOffset * 1.55 + ambientRotY - (1 - easedReveal) * 0.55,
        Math.sin(currentScrollY * Math.PI * 1.4) * 0.24 - hOffset * 0.32 - velX * 0.16,
        viewW < 768 ? 8.2 / 9.4 : 1.0,
      );

      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(program);

      gl.uniformMatrix4fv(uProjection, false, projection);
      gl.uniformMatrix4fv(uView, false, view);
      gl.uniform1f(uTime, reducedMotion ? slowTime : elapsed);
      gl.uniform1f(uPixelRatio, pixelRatio);
      gl.uniform1f(uSize, viewW < 768 ? 17.5 : 19.5);
      gl.uniform1f(uScrollY, currentScrollY);
      gl.uniform1f(uScrollX, currentScrollX);
      gl.uniform1f(uVelocity, combinedVelocity);

      for (const batch of batches) {
        mat4Multiply(tempModel, normMatrix, batch.nodeMatrix);
        mat4Multiply(finalModel, groupModel, tempModel);
        gl.uniformMatrix4fv(uModel, false, finalModel);

        gl.bindBuffer(gl.ARRAY_BUFFER, batch.posBuffer);
        gl.enableVertexAttribArray(aPosition);
        gl.vertexAttribPointer(aPosition, 3, gl.FLOAT, false, batch.posStride, batch.posOffset);

        if (batch.colBuffer && aColor >= 0) {
          gl.bindBuffer(gl.ARRAY_BUFFER, batch.colBuffer);
          gl.enableVertexAttribArray(aColor);
          gl.vertexAttribPointer(aColor, batch.colSize, gl.FLOAT, false, batch.colStride, batch.colOffset);
          gl.uniform1f(uHasColor, 1.0);
        } else {
          if (aColor >= 0) gl.disableVertexAttribArray(aColor);
          gl.uniform1f(uHasColor, 0.0);
        }

        gl.drawArrays(gl.POINTS, 0, batch.count);
      }
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      disposed = true;
      controller.abort();
      resizeObserver?.disconnect();
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", setSize);
      window.removeEventListener("scroll", updateScrollMetrics);
      window.removeEventListener(HORIZONTAL_SCROLL_EVENT, onHorizontalScroll);
      window.removeEventListener("pointermove", onPointerMove);
      for (const b of gpuBuffers) gl.deleteBuffer(b);
      gl.deleteProgram(program);
      gl.deleteShader(vert);
      gl.deleteShader(frag);
    };
  }, []);

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0"
      style={{ clipPath: "inset(0)" }}
    >
      {/* Fixed 3D viewport strictly clipped to post-hero sections */}
      <div className="fixed inset-0 overflow-hidden">
        {/* Deep obsidian atmospheric base gradient (rises with parallax) */}
        <div
          ref={backdropRef}
          className="absolute inset-0 will-change-transform"
          style={{
            opacity: 0,
            background:
              "radial-gradient(ellipse 80% 60% at 50% 45%, rgba(42, 30, 23, 0.52) 0%, rgba(16, 14, 13, 0.86) 60%, #100f0e 100%)",
          }}
        />
        <canvas
          ref={canvasRef}
          className="absolute inset-0 w-full h-full will-change-transform"
          style={{ opacity: 0 }}
        />
        {/* Subtle vignette to preserve crisp text contrast */}
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 95% 85% at 50% 50%, transparent 45%, rgba(12, 11, 10, 0.52) 100%)",
          }}
        />
      </div>
    </div>
  );
}
