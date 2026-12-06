import React, { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import {
  ACESFilmicToneMapping,
  CanvasTexture,
  Color,
  DirectionalLight,
  DoubleSide,
  HemisphereLight,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshStandardMaterial,
  PMREMGenerator,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  Raycaster,
  RepeatWrapping,
  SRGBColorSpace,
  Scene,
  SpotLight,
  Vector2,
  WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type {
  FontOption,
  InkColorId,
  PaperTheme,
  VisualLine,
} from '../types/typewriter';
import {
  computeLineOffsetFromBaselinePx,
  getCharPhysicalInk,
  isEmojiChar,
  splitGraphemes,
} from '../utils/typewriterEngine';
import { getPaperTextureSet } from '../utils/paperTexture';

export interface PaperStageMetrics {
  sheetLeftPx: number;
  sheetRightPx: number;
  sheetWidthPx: number;
  textPadXPx: number;
  activeLineScreenYPx: number;
  railScreenYPx: number;
}

export interface PaperHitResult {
  hit: boolean;
  localXPx: number;
  offsetFromActiveBaselinePx: number;
  uvX: number;
  uvY: number;
}

export interface Paper3DCanvasHandle {
  hitTestClientPoint: (clientX: number, clientY: number) => PaperHitResult;
}

export interface Paper3DCanvasProps {
  paper: PaperTheme;
  font: FontOption;
  inkId: InkColorId;
  nightLamp: boolean;
  visualLines: VisualLine[];
  isEmpty: boolean;
  promptText: string;
  caretLineIndex: number;
  caretXPx: number;
  caretVisible: boolean;
  composingRange?: { start: number; end: number } | null;
  feedPx: number;
  lineHeightPx: number;
  lampNormX: number;
  paperJolt: boolean;
  measureText: (text: string) => number;
  onMetricsChange?: (metrics: PaperStageMetrics) => void;
}

interface ProceduralPaperSurfaceMaps {
  albedoCanvas: HTMLCanvasElement;
  normal: CanvasTexture;
  roughness: CanvasTexture;
}

interface PaperCurveLayout {
  sheetW: number;
  sheetH: number;
  meshPosY: number;
  camZ: number;
  visW: number;
  visH: number;
  pxPerWorldUnit: number;
  sheetLeftPx: number;
  sheetRightPx: number;
  sheetWidthPx: number;
  textPadXPx: number;
  activeLineScreenYPx: number;
  railScreenYPx: number;
  activeLineV: number;
  railV: number;
  flatEndV: number;
}

const SHEET_TEX_WIDTH = 1280;
const SHEET_TEX_WIDTH_SW = 960;
const PAPER_WORLD_W = 4.0;
const PAPER_WIDTH_RATIO = 0.965;
const CAMERA_FOV_DEG = 38;
const FLAT_END_V = 0.42;
const BEND_MAX_RAD = 1.18;
const PROFILE_STEPS = 200;
const EMOJI_FONT_FALLBACK = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji"';

/**
 * Consume shared heightfield-derived normal & roughness maps paired with the raw albedo tile.
 */
function buildPaperSurfaceMaps(
  paper: PaperTheme,
  maxAnisotropy: number
): ProceduralPaperSurfaceMaps {
  const texSet = getPaperTextureSet(paper);

  const normal = new CanvasTexture(texSet.normalCanvas);
  normal.wrapS = RepeatWrapping;
  normal.wrapT = RepeatWrapping;
  normal.repeat.set(1.2, 1.65);
  normal.anisotropy = maxAnisotropy;

  const roughness = new CanvasTexture(texSet.roughnessCanvas);
  roughness.wrapS = RepeatWrapping;
  roughness.wrapT = RepeatWrapping;
  roughness.repeat.set(1.2, 1.65);

  return {
    albedoCanvas: texSet.rawAlbedoCanvas,
    normal,
    roughness,
  };
}

function buildNormalizedProfile(): { yTable: Float32Array; zTable: Float32Array } {
  const yTable = new Float32Array(PROFILE_STEPS + 1);
  const zTable = new Float32Array(PROFILE_STEPS + 1);
  const ds = 1 / PROFILE_STEPS;

  yTable[0] = 0;
  zTable[0] = 0;

  for (let i = 1; i <= PROFILE_STEPS; i += 1) {
    const vMid = (i - 0.5) / PROFILE_STEPS;
    let theta = 0;
    if (vMid > FLAT_END_V) {
      const t = (vMid - FLAT_END_V) / (1 - FLAT_END_V);
      theta = BEND_MAX_RAD * Math.pow(t, 1.55);
    }
    yTable[i] = yTable[i - 1] + Math.cos(theta) * ds;
    zTable[i] = zTable[i - 1] - Math.sin(theta) * ds;
  }

  return { yTable, zTable };
}

const UNIT_PROFILE = buildNormalizedProfile();

function sampleProfile(v: number, sheetH: number): { y: number; z: number } {
  const vc = Math.max(0, Math.min(1, v));
  const fIdx = vc * PROFILE_STEPS;
  const i0 = Math.min(PROFILE_STEPS - 1, Math.floor(fIdx));
  const alpha = fIdx - i0;
  const uy = UNIT_PROFILE.yTable[i0] * (1 - alpha) + UNIT_PROFILE.yTable[i0 + 1] * alpha;
  const uz = UNIT_PROFILE.zTable[i0] * (1 - alpha) + UNIT_PROFILE.zTable[i0 + 1] * alpha;

  let z = uz * sheetH;
  if (vc < 0.1) {
    const tb = (0.1 - vc) / 0.1;
    z -= 0.06 * tb * tb;
  }

  return { y: uy * sheetH, z };
}

function computePaperCurveLayout(stageW: number, stageH: number): PaperCurveLayout {
  const safeW = Math.max(120, stageW);
  const safeH = Math.max(180, stageH);
  const aspect = safeW / safeH;

  const sheetW = PAPER_WORLD_W;
  const visW = sheetW / PAPER_WIDTH_RATIO;
  const visH = visW / aspect;
  const tanHalfFov = Math.tan((CAMERA_FOV_DEG * Math.PI) / 360);
  const halfVisH = visH / 2;
  const camZ = halfVisH / tanHalfFov;
  const pxPerWorldUnit = safeW / visW;

  const meshPosY = -halfVisH - 0.08;
  const topTargetNdc = 1 - 2 * 0.085;
  const tableYEnd = UNIT_PROFILE.yTable[PROFILE_STEPS];
  const tableZEnd = UNIT_PROFILE.zTable[PROFILE_STEPS];

  const denom = tableYEnd + topTargetNdc * tableZEnd * tanHalfFov;
  const sheetH = Math.max(
    1.2,
    (topTargetNdc * halfVisH - meshPosY) / Math.max(0.25, denom)
  );

  // Rail center sits at safeH - 71; resting T-striker head top sits at safeH - 108.
  // Placing activeLineScreenYPx at safeH - 116 keeps text crisp 8px above the T-striker!
  const railScreenYPx = Math.max(60, safeH - 71);
  const activeLineScreenYPx = Math.max(40, safeH - 116);

  const screenYToV = (screenY: number) => {
    const ndcY = 1 - (2 * screenY) / safeH;
    const worldY = ndcY * halfVisH;
    return Math.max(0.02, Math.min(FLAT_END_V - 0.015, (worldY - meshPosY) / sheetH));
  };

  const railV = screenYToV(railScreenYPx);
  const activeLineV = screenYToV(activeLineScreenYPx);

  const sheetWidthPx = sheetW * pxPerWorldUnit;
  const sheetLeftPx = (safeW - sheetWidthPx) / 2;
  const sheetRightPx = sheetLeftPx + sheetWidthPx;
  const textPadXPx = Math.round(sheetWidthPx * 0.086);

  return {
    sheetW,
    sheetH,
    meshPosY,
    camZ,
    visW,
    visH,
    pxPerWorldUnit,
    sheetLeftPx,
    sheetRightPx,
    sheetWidthPx,
    textPadXPx,
    activeLineScreenYPx,
    railScreenYPx,
    activeLineV,
    railV,
    flatEndV: FLAT_END_V,
  };
}

function buildCurvedPaperGeometry(sheetW: number, sheetH: number): PlaneGeometry {
  const geo = new PlaneGeometry(sheetW, sheetH, 64, 96);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;

  const rU = 0.16;
  const rV = 0.11;

  for (let i = 0; i < pos.count; i += 1) {
    const rawU = uv.getX(i) * 2 - 1;
    const rawV = uv.getY(i);

    let u = rawU;
    let v = rawV;

    if (Math.abs(rawU) > 1 - rU && rawV > 1 - rV) {
      const sU = Math.sign(rawU);
      const du = Math.min(1, Math.max(0, (Math.abs(rawU) - (1 - rU)) / rU));
      const dv = Math.min(1, Math.max(0, (rawV - (1 - rV)) / rV));
      const duMapped = du * Math.sqrt(Math.max(0, 1 - 0.5 * dv * dv));
      const dvMapped = dv * Math.sqrt(Math.max(0, 1 - 0.5 * du * du));
      u = sU * (1 - rU + rU * duMapped);
      v = 1 - rV + rV * dvMapped;
    }

    const x = (sheetW * 0.5) * u;
    const prof = sampleProfile(v, sheetH);

    const t = v > FLAT_END_V ? (v - FLAT_END_V) / (1 - FLAT_END_V) : 0;
    let z = prof.z + 0.032 * Math.cos(u * Math.PI * 0.5);
    z -= 0.1 * Math.pow(Math.abs(u), 2.3) * Math.pow(t, 1.2);

    pos.setXYZ(i, x, prof.y, z);
    uv.setXY(i, 0.5 + 0.5 * u, v);
  }

  pos.needsUpdate = true;
  uv.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeTangents();
  return geo;
}

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    const lose = gl.getExtension('WEBGL_lose_context');
    if (lose) lose.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch (_err) {
    return true;
  }
}

export const Paper3DCanvas = forwardRef<Paper3DCanvasHandle, Paper3DCanvasProps>(
  (
    {
      paper,
      font,
      inkId,
      nightLamp,
      visualLines,
      isEmpty,
      promptText,
      caretLineIndex,
      caretXPx,
      caretVisible,
      composingRange = null,
      feedPx,
      lineHeightPx,
      lampNormX,
      paperJolt,
      measureText,
      onMetricsChange,
    },
    ref
  ) => {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const onMetricsChangeRef = useRef(onMetricsChange);
    onMetricsChangeRef.current = onMetricsChange;

    const latestPropsRef = useRef({
      paper,
      font,
      inkId,
      nightLamp,
      visualLines,
      isEmpty,
      promptText,
      caretLineIndex,
      caretXPx,
      caretVisible,
      composingRange,
      feedPx,
      lineHeightPx,
      measureText,
    });
    latestPropsRef.current = {
      paper,
      font,
      inkId,
      nightLamp,
      visualLines,
      isEmpty,
      promptText,
      caretLineIndex,
      caretXPx,
      caretVisible,
      composingRange,
      feedPx,
      lineHeightPx,
      measureText,
    };

    const stateRef = useRef<{
      renderer: WebGLRenderer | null;
      scene: Scene | null;
      camera: PerspectiveCamera | null;
      mesh: Mesh | null;
      geometry: PlaneGeometry | null;
      material: MeshStandardMaterial | null;
      keyLight: DirectionalLight | null;
      rimLight: DirectionalLight | null;
      hemiLight: HemisphereLight | null;
      spotLight: SpotLight | null;
      lampPoint: PointLight | null;
      tile: ProceduralPaperSurfaceMaps | null;
      sheetCanvas: HTMLCanvasElement | null;
      sheetTexture: CanvasTexture | null;
      layout: PaperCurveLayout;
      raycaster: Raycaster;
      isSoftwareGl: boolean;
      maxAniso: number;
      requestRender: () => void;
      paintCompositeSheet: () => void;
      dispose: () => void;
    }>({
      renderer: null,
      scene: null,
      camera: null,
      mesh: null,
      geometry: null,
      material: null,
      keyLight: null,
      rimLight: null,
      hemiLight: null,
      spotLight: null,
      lampPoint: null,
      tile: null,
      sheetCanvas: null,
      sheetTexture: null,
      layout: computePaperCurveLayout(380, 440),
      raycaster: new Raycaster(),
      isSoftwareGl: false,
      maxAniso: 1,
      requestRender: () => {},
      paintCompositeSheet: () => {},
      dispose: () => {},
    });

    useImperativeHandle(
      ref,
      () => ({
        hitTestClientPoint: (clientX: number, clientY: number): PaperHitResult => {
          const st = stateRef.current;
          if (!st.renderer || !st.camera || !st.mesh) {
            return { hit: false, localXPx: 0, offsetFromActiveBaselinePx: 0, uvX: 0.5, uvY: 0.2 };
          }
          const rect = st.renderer.domElement.getBoundingClientRect();
          if (rect.width <= 0 || rect.height <= 0) {
            return { hit: false, localXPx: 0, offsetFromActiveBaselinePx: 0, uvX: 0.5, uvY: 0.2 };
          }
          const ndc = new Vector2(
            ((clientX - rect.left) / rect.width) * 2 - 1,
            -((clientY - rect.top) / rect.height) * 2 + 1
          );
          st.raycaster.setFromCamera(ndc, st.camera);
          const hits = st.raycaster.intersectObject(st.mesh, false);
          if (!hits || hits.length === 0 || !hits[0].uv) {
            return { hit: false, localXPx: 0, offsetFromActiveBaselinePx: 0, uvX: 0.5, uvY: 0.2 };
          }
          const uvHit = hits[0].uv;
          const lay = st.layout;
          const localXPx = uvHit.x * lay.sheetWidthPx - lay.textPadXPx;
          const sheetCssH = lay.sheetH * lay.pxPerWorldUnit;
          const hitCssY = (1 - uvHit.y) * sheetCssH;
          const activeBaselineCssY = (1 - lay.activeLineV) * sheetCssH;
          return {
            hit: true,
            localXPx,
            offsetFromActiveBaselinePx: hitCssY - activeBaselineCssY,
            uvX: uvHit.x,
            uvY: uvHit.y,
          };
        },
      }),
      []
    );

    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      const isSoftwareGl = detectSoftwareWebGL();
      let renderer: WebGLRenderer;
      try {
        renderer = new WebGLRenderer({
          antialias: !isSoftwareGl,
          alpha: true,
          powerPreference: 'high-performance',
        });
      } catch (_err) {
        return;
      }

      renderer.outputColorSpace = SRGBColorSpace;
      renderer.toneMapping = ACESFilmicToneMapping;
      renderer.toneMappingExposure = 0.88;
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
      renderer.setClearColor(0x000000, 0);

      const w = Math.max(120, container.clientWidth || 380);
      const h = Math.max(180, container.clientHeight || 440);
      renderer.setSize(w, h, false);
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.display = 'block';
      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      const scene = new Scene();
      const pmrem = new PMREMGenerator(renderer);
      const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
      scene.environment = envTarget.texture;
      pmrem.dispose();

      const layout = computePaperCurveLayout(w, h);
      const camera = new PerspectiveCamera(CAMERA_FOV_DEG, w / h, 0.1, 30);
      camera.position.set(0, 0, layout.camZ);
      camera.lookAt(0, 0, 0);

      const maxAniso = renderer.capabilities.getMaxAnisotropy();
      const geometry = buildCurvedPaperGeometry(layout.sheetW, layout.sheetH);
      const tile = buildPaperSurfaceMaps(latestPropsRef.current.paper, maxAniso);

      const createSheetTexture = (canvasEl: HTMLCanvasElement): CanvasTexture => {
        const tex = new CanvasTexture(canvasEl);
        tex.colorSpace = SRGBColorSpace;
        tex.minFilter = LinearMipmapLinearFilter;
        tex.magFilter = LinearFilter;
        tex.anisotropy = maxAniso;
        return tex;
      };

      const sheetCanvas = document.createElement('canvas');
      const texW = isSoftwareGl ? SHEET_TEX_WIDTH_SW : SHEET_TEX_WIDTH;
      sheetCanvas.width = texW;
      sheetCanvas.height = Math.round(texW * (layout.sheetH / layout.sheetW));

      const sheetTexture = createSheetTexture(sheetCanvas);

      const material = new MeshStandardMaterial({
        color: new Color('#ffffff'),
        map: sheetTexture,
        normalMap: tile.normal,
        normalScale: new Vector2(1.05, 1.05),
        roughnessMap: tile.roughness,
        roughness: 0.93,
        metalness: 0.0,
        envMapIntensity: 0.06,
        side: DoubleSide,
      });

      const paperMesh = new Mesh(geometry, material);
      paperMesh.position.set(0, layout.meshPosY, 0);
      scene.add(paperMesh);

      const hemiLight = new HemisphereLight('#a88f9e', '#3d2b36', 0.28);
      scene.add(hemiLight);

      const keyLight = new DirectionalLight('#fff8f3', 1.22);
      keyLight.position.set(-1.6, -1.2, 4.2);
      scene.add(keyLight);

      const rimLight = new DirectionalLight('#ffeef6', 0.3);
      rimLight.position.set(2.8, 0.2, 2.0);
      scene.add(rimLight);

      const spotLight = new SpotLight('#ffe1c6', 0, 5.2, Math.PI * 0.3, 0.8, 1.9);
      spotLight.position.set(0, -1.35, 1.38);
      spotLight.target.position.set(0, 0.1, -0.35);
      scene.add(spotLight);
      scene.add(spotLight.target);

      const lampPoint = new PointLight('#ffd4b2', 0, 2.8, 2.1);
      lampPoint.position.set(0, -1.1, 0.85);
      scene.add(lampPoint);

      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }

      let frameId = 0;
      let renderBusy = false;
      let renderDirty = false;
      let disposed = false;

      const afterDraw = (cb: () => void) => {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (gl && typeof gl.fenceSync === 'function') {
          const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
          gl.flush();
          const poll = () => {
            if (disposed) return;
            const st = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.ALREADY_SIGNALED;
            if (st === gl.UNSIGNALED) {
              frameId = window.setTimeout(poll, 5);
            } else {
              if (sync) gl.deleteSync(sync);
              frameId = window.setTimeout(cb, 45);
            }
          };
          frameId = window.setTimeout(poll, 5);
        } else {
          frameId = window.setTimeout(cb, 45);
        }
      };

      const requestRender = () => {
        if (disposed) return;
        if (renderBusy) {
          renderDirty = true;
          return;
        }
        renderBusy = true;
        frameId = window.requestAnimationFrame(() => {
          if (disposed) return;
          renderDirty = false;
          renderer.render(scene, camera);
          const done = () => {
            renderBusy = false;
            if (renderDirty && !disposed) requestRender();
          };
          if (isSoftwareGl) afterDraw(done);
          else done();
        });
      };

      const paintCompositeSheet = () => {
        const st = stateRef.current;
        if (disposed || !st.sheetCanvas || !st.sheetTexture || !st.tile) return;

        const p = latestPropsRef.current;
        const lay = st.layout;
        const canvas = st.sheetCanvas;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const CW = canvas.width;
        const CH = canvas.height;
        const scale = CW / Math.max(120, lay.sheetWidthPx);

        // 1. Tile seamless paper albedo synced vertically with platen feedPx
        const tileW = CW / 1.2;
        const tileH = CH / 1.65;
        const feedTexPx = p.feedPx * scale;
        const offsetPx = ((-feedTexPx % tileH) + tileH) % tileH;

        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
        ctx.fillStyle = p.paper.paperBg;
        ctx.fillRect(0, 0, CW, CH);

        for (let ty = offsetPx - tileH; ty < CH; ty += tileH) {
          for (let tx = 0; tx < CW; tx += tileW) {
            ctx.drawImage(st.tile.albedoCanvas, tx, ty, tileW + 0.6, tileH + 0.6);
          }
        }

        const normalOffsetY = (-(p.feedPx * scale) / CH) * 1.65;
        st.tile.normal.offset.y = normalOffsetY;
        st.tile.roughness.offset.y = normalOffsetY;

        // 2. Fuse crisp, high-contrast typed ink & inline emojis onto the 3D paper canvas
        const activeBaselineY = (1 - lay.activeLineV) * CH;
        const padX = lay.textPadXPx * scale;
        const fontSizeTex = p.font.fontSizePx * scale;
        const lineHeightTex = p.lineHeightPx * scale;

        ctx.save();
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 0.98;
        ctx.font = `${p.font.fontWeight} ${fontSizeTex.toFixed(2)}px ${p.font.family}, ${EMOJI_FONT_FALLBACK}`;
        ctx.textBaseline = 'alphabetic';
        ctx.lineJoin = 'round';
        ctx.lineWidth = Math.max(0.45, 0.44 * scale);

        if (p.isEmpty) {
          ctx.fillStyle = p.paper.paperMuted;
          ctx.save();
          ctx.globalAlpha = 0.84;
          ctx.font = `500 ${(13 * scale).toFixed(2)}px "Courier New", Courier, "Songti SC", monospace`;
          ctx.textAlign = 'center';
          ctx.fillText(p.promptText, CW * 0.5, CH * 0.44);
          ctx.restore();

          ctx.fillStyle = p.paper.paperMuted;
          ctx.globalAlpha = 0.78;
          ctx.fillText('Begin here.', padX, activeBaselineY);

          if (p.caretVisible) {
            ctx.fillStyle = p.nightLamp ? 'rgba(255, 226, 200, 0.9)' : 'rgba(20, 12, 18, 0.84)';
            ctx.fillRect(
              padX,
              activeBaselineY - fontSizeTex * 0.88,
              Math.max(1.8, 1.9 * scale),
              fontSizeTex * 0.98
            );
          }
        } else {
          for (let lIdx = 0; lIdx < p.visualLines.length; lIdx += 1) {
            const line = p.visualLines[lIdx];
            const offsetCssY = computeLineOffsetFromBaselinePx(
              lIdx,
              p.feedPx,
              p.lineHeightPx
            );
            const baselineY = activeBaselineY + offsetCssY * scale;
            if (baselineY < -lineHeightTex * 1.5 || baselineY > CH + lineHeightTex * 1.5) {
              continue;
            }

            const chars = splitGraphemes(line.text);
            let runningOffset = line.startIndex;
            let charOffsetInLine = 0;

            for (let cIdx = 0; cIdx < chars.length; cIdx += 1) {
              const ch = chars[cIdx];
              const charGlobalIdx = runningOffset;
              runningOffset += ch.length;

              const prefixCss = p.measureText(line.text.slice(0, charOffsetInLine));
              charOffsetInLine += ch.length;

              const isComposing = Boolean(
                p.composingRange &&
                  charGlobalIdx >= p.composingRange.start &&
                  charGlobalIdx < p.composingRange.end
              );

              if (ch !== ' ') {
                const drawX = padX + prefixCss * scale;
                if (isEmojiChar(ch)) {
                  ctx.save();
                  ctx.globalAlpha = isComposing ? 0.78 : 0.98;
                  ctx.fillText(ch, drawX, baselineY);
                  ctx.restore();
                } else {
                  const phys = getCharPhysicalInk(charGlobalIdx, p.inkId, p.nightLamp);
                  ctx.save();
                  ctx.globalAlpha = isComposing ? 0.74 : 0.98;
                  ctx.fillStyle = phys.color;
                  ctx.strokeStyle = phys.color;
                  if (!isComposing) {
                    ctx.strokeText(ch, drawX, baselineY);
                  }
                  ctx.fillText(ch, drawX, baselineY);
                  ctx.restore();
                }
              }

              if (isComposing) {
                const drawX = padX + prefixCss * scale;
                const charW = Math.max(2 * scale, p.measureText(ch) * scale);
                const ulColor = p.nightLamp
                  ? 'rgba(255, 224, 198, 0.88)'
                  : getCharPhysicalInk(charGlobalIdx, p.inkId, false).color;
                ctx.save();
                ctx.globalAlpha = 0.82;
                ctx.fillStyle = ulColor;
                ctx.fillRect(
                  drawX,
                  baselineY + 3.4 * scale,
                  charW,
                  Math.max(1.5, 1.6 * scale)
                );
                ctx.restore();
              }
            }
          }

          // Crisp hairline caret locked right on the active line above the T-striker
          if (p.caretVisible) {
            const caretOffsetY = computeLineOffsetFromBaselinePx(
              p.caretLineIndex,
              p.feedPx,
              p.lineHeightPx
            );
            const caretBaseY = activeBaselineY + caretOffsetY * scale;
            if (caretBaseY >= -lineHeightTex && caretBaseY <= CH + lineHeightTex) {
              const caretX = padX + p.caretXPx * scale;
              ctx.fillStyle = p.nightLamp
                ? 'rgba(255, 226, 200, 0.92)'
                : 'rgba(20, 12, 18, 0.86)';
              ctx.fillRect(
                caretX,
                caretBaseY - fontSizeTex * 0.88,
                Math.max(1.8, 1.9 * scale),
                fontSizeTex * 0.98
              );
            }
          }
        }
        ctx.restore();

        // 3. Subtle 3D cardstock edge depth + platen rail contact shadow
        ctx.save();
        ctx.globalCompositeOperation = 'source-over';

        const topRim = ctx.createLinearGradient(0, 0, 0, CH * 0.18);
        topRim.addColorStop(0, 'rgba(38, 18, 30, 0.24)');
        topRim.addColorStop(0.45, 'rgba(38, 18, 30, 0.1)');
        topRim.addColorStop(1, 'rgba(38, 18, 30, 0)');
        ctx.fillStyle = topRim;
        ctx.fillRect(0, 0, CW, CH * 0.18);

        const sideL = ctx.createLinearGradient(0, 0, CW * 0.035, 0);
        sideL.addColorStop(0, 'rgba(24, 14, 20, 0.1)');
        sideL.addColorStop(1, 'rgba(24, 14, 20, 0)');
        ctx.fillStyle = sideL;
        ctx.fillRect(0, 0, CW * 0.035, CH);

        const sideR = ctx.createLinearGradient(CW, 0, CW * 0.965, 0);
        sideR.addColorStop(0, 'rgba(24, 14, 20, 0.1)');
        sideR.addColorStop(1, 'rgba(24, 14, 20, 0)');
        ctx.fillStyle = sideR;
        ctx.fillRect(CW * 0.965, 0, CW * 0.035, CH);

        const railCanvasY = (1 - lay.railV) * CH;
        const railShadow = ctx.createLinearGradient(
          0,
          railCanvasY - 12 * scale,
          0,
          railCanvasY + 26 * scale
        );
        railShadow.addColorStop(0, 'rgba(14, 8, 12, 0)');
        railShadow.addColorStop(0.32, 'rgba(14, 8, 12, 0.28)');
        railShadow.addColorStop(0.55, 'rgba(14, 8, 12, 0.2)');
        railShadow.addColorStop(1, 'rgba(14, 8, 12, 0)');
        ctx.fillStyle = railShadow;
        ctx.fillRect(0, railCanvasY - 12 * scale, CW, 38 * scale);
        ctx.restore();

        st.sheetTexture.needsUpdate = true;
        requestRender();
      };

      const handleResize = () => {
        if (!mountRef.current || disposed) return;
        const rw = Math.max(120, mountRef.current.clientWidth || 380);
        const rh = Math.max(180, mountRef.current.clientHeight || 440);

        const nextLayout = computePaperCurveLayout(rw, rh);
        stateRef.current.layout = nextLayout;

        camera.aspect = rw / rh;
        camera.fov = CAMERA_FOV_DEG;
        camera.position.set(0, 0, nextLayout.camZ);
        camera.lookAt(0, 0, 0);
        camera.updateProjectionMatrix();
        renderer.setSize(rw, rh, false);

        const nextGeo = buildCurvedPaperGeometry(nextLayout.sheetW, nextLayout.sheetH);
        const prevGeo = stateRef.current.geometry;
        paperMesh.geometry = nextGeo;
        paperMesh.position.set(0, nextLayout.meshPosY, 0);
        stateRef.current.geometry = nextGeo;
        if (prevGeo) prevGeo.dispose();

        const nextTexH = Math.round(texW * (nextLayout.sheetH / nextLayout.sheetW));
        if (sheetCanvas.height !== nextTexH) {
          sheetCanvas.height = nextTexH;
          const oldTex = stateRef.current.sheetTexture;
          const nextTex = createSheetTexture(sheetCanvas);
          stateRef.current.sheetTexture = nextTex;
          material.map = nextTex;
          material.needsUpdate = true;
          if (oldTex) oldTex.dispose();
        }

        if (onMetricsChangeRef.current) {
          onMetricsChangeRef.current({
            sheetLeftPx: nextLayout.sheetLeftPx,
            sheetRightPx: nextLayout.sheetRightPx,
            sheetWidthPx: nextLayout.sheetWidthPx,
            textPadXPx: nextLayout.textPadXPx,
            activeLineScreenYPx: nextLayout.activeLineScreenYPx,
            railScreenYPx: nextLayout.railScreenYPx,
          });
        }

        paintCompositeSheet();
      };

      stateRef.current = {
        renderer,
        scene,
        camera,
        mesh: paperMesh,
        geometry,
        material,
        keyLight,
        rimLight,
        hemiLight,
        spotLight,
        lampPoint,
        tile,
        sheetCanvas,
        sheetTexture,
        layout,
        raycaster: new Raycaster(),
        isSoftwareGl,
        maxAniso,
        requestRender,
        paintCompositeSheet,
        dispose: () => {
          disposed = true;
          window.removeEventListener('resize', handleResize);
          window.cancelAnimationFrame(frameId);
          window.clearTimeout(frameId);
          if (stateRef.current.geometry) stateRef.current.geometry.dispose();
          material.dispose();
          if (stateRef.current.sheetTexture) stateRef.current.sheetTexture.dispose();
          envTarget.dispose();
          if (stateRef.current.tile) {
            stateRef.current.tile.normal.dispose();
            stateRef.current.tile.roughness.dispose();
          }
          renderer.dispose();
        },
      };

      window.addEventListener('resize', handleResize);
      let resizeObs: ResizeObserver | null = null;
      if (typeof ResizeObserver !== 'undefined') {
        resizeObs = new ResizeObserver(() => handleResize());
        resizeObs.observe(container);
      }
      handleResize();

      return () => {
        if (resizeObs) resizeObs.disconnect();
        stateRef.current.dispose();
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
      const st = stateRef.current;
      if (!st.material || !st.renderer) return;
      const oldTile = st.tile;
      const nextTile = buildPaperSurfaceMaps(paper, st.maxAniso);
      st.tile = nextTile;
      st.material.normalMap = nextTile.normal;
      st.material.roughnessMap = nextTile.roughness;
      st.material.needsUpdate = true;
      if (oldTile) {
        oldTile.normal.dispose();
        oldTile.roughness.dispose();
      }
      st.paintCompositeSheet();
    }, [paper]);

    useEffect(() => {
      stateRef.current.paintCompositeSheet();
    }, [
      font,
      inkId,
      nightLamp,
      visualLines,
      isEmpty,
      promptText,
      caretLineIndex,
      caretXPx,
      caretVisible,
      composingRange,
      feedPx,
      lineHeightPx,
      measureText,
    ]);

    useEffect(() => {
      const st = stateRef.current;
      if (
        !st.keyLight ||
        !st.rimLight ||
        !st.hemiLight ||
        !st.spotLight ||
        !st.lampPoint ||
        !st.material ||
        !st.mesh
      ) {
        return;
      }

      const lay = st.layout;
      const worldX = (Math.max(0.08, Math.min(0.92, lampNormX)) - 0.5) * (lay.sheetW * 0.92);
      const railWorldY = lay.meshPosY + lay.railV * lay.sheetH;

      st.mesh.position.y = lay.meshPosY + (paperJolt ? -0.012 : 0);

      if (nightLamp) {
        st.material.color.set('#96808e');
        st.hemiLight.intensity = 0.035;
        st.hemiLight.color.set('#281c2b');
        st.hemiLight.groundColor.set('#050307');
        st.keyLight.intensity = 0.01;
        st.rimLight.intensity = 0.01;
        st.material.envMapIntensity = 0.008;

        st.spotLight.intensity = 18.5;
        st.spotLight.position.set(worldX, railWorldY + 0.05, 1.35);
        st.spotLight.target.position.set(worldX, railWorldY + 1.15, -0.25);
        st.spotLight.target.updateMatrixWorld();

        st.lampPoint.intensity = 2.6;
        st.lampPoint.position.set(worldX, railWorldY + 0.25, 0.78);
      } else {
        st.material.color.set('#ffffff');
        st.hemiLight.intensity = 0.28;
        st.hemiLight.color.set('#a88f9e');
        st.hemiLight.groundColor.set('#3d2b36');
        st.keyLight.intensity = 1.22;
        st.rimLight.intensity = 0.3;
        st.material.envMapIntensity = 0.06;
        st.spotLight.intensity = 0;
        st.lampPoint.intensity = 0;
      }

      st.requestRender();
    }, [nightLamp, lampNormX, paperJolt]);

    return (
      <div
        ref={mountRef}
        className="tw-paper-3d-canvas"
        aria-hidden="true"
        data-testid="paper-3d-canvas"
      />
    );
  }
);

Paper3DCanvas.displayName = 'Paper3DCanvas';
