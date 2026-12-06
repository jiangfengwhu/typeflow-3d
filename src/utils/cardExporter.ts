import type {
  FontOption,
  InkColorId,
  PaperTheme,
} from '../types/typewriter';
import {
  computeCarriageTargetX,
  getCarriageDotColors,
  getCharPhysicalInk,
  isEmojiChar,
  layoutVisualLines,
  resolveCaretPosition,
  splitGraphemes,
} from './typewriterEngine';
import { getNightCardInkColor } from './typewriterConfig';
import {
  getLitNightPaperTileCanvas,
  getLitPaperTileCanvas,
} from './paperTexture';

export interface RenderCardOptions {
  content: string;
  font: FontOption;
  paper: PaperTheme;
  inkId: InkColorId;
  nightLamp: boolean;
  dateTimestamp: number;
}

export interface LiveFrameOptions {
  canvas: HTMLCanvasElement;
  fullText: string;
  visibleCount: number;
  font: FontOption;
  paper: PaperTheme;
  inkId: InkColorId;
  nightLamp: boolean;
  activeKeyChar: string;
  strikePhase: number; // 0..1 strike animation impulse
  timeSec: number;
}

const EMOJI_FONT_FALLBACK = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji"';

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function drawTiledPaperBase(
  ctx: CanvasRenderingContext2D,
  paper: PaperTheme,
  x: number,
  y: number,
  w: number,
  h: number,
  tileSizePx: number,
  nightMode = false
): void {
  const tile = nightMode ? getLitNightPaperTileCanvas(paper) : getLitPaperTileCanvas(paper);
  ctx.fillStyle = nightMode ? '#1e1620' : paper.paperBg;
  ctx.fillRect(x, y, w, h);
  for (let ty = y; ty < y + h; ty += tileSizePx) {
    for (let tx = x; tx < x + w; tx += tileSizePx) {
      ctx.drawImage(tile, tx, ty, tileSizePx + 0.6, tileSizePx + 0.6);
    }
  }
}

/**
 * Static Photo Card (3:4 900x1200):
 * Pure textured paper sheet + crisp typed content & inline emojis (NO typewriter, NO center halo).
 */
export function renderNoteCardDataUrl(options: RenderCardOptions): string {
  const { content, font, paper, inkId, nightLamp, dateTimestamp } = options;
  const width = 900;
  const height = 1200;
  const innerPadX = 82;
  const textMaxWidth = width - innerPadX * 2;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const exportFontSize = Math.round(font.fontSizePx * 1.72);
  const lineHeightPx = Math.round(exportFontSize * font.lineHeight);
  const canvasFont = `${font.fontWeight} ${exportFontSize}px ${font.family}, ${EMOJI_FONT_FALLBACK}`;

  const measureFn = (str: string): number => {
    ctx.font = canvasFont;
    return ctx.measureText(str).width;
  };

  const displayContent = content.trim() ? content : 'A blank page is waiting.';
  const lines = layoutVisualLines(displayContent, textMaxWidth, measureFn).slice(0, 20);

  // 1. Edge-to-edge ACES-lit textured paper surface (matches Editor & Home 1:1, NO bright center halo!)
  if (nightLamp) {
    drawTiledPaperBase(ctx, paper, 0, 0, width, height, 740, true);
    const nightDepth = ctx.createLinearGradient(0, 0, 0, height);
    nightDepth.addColorStop(0, 'rgba(14, 9, 16, 0.08)');
    nightDepth.addColorStop(0.5, 'rgba(0, 0, 0, 0)');
    nightDepth.addColorStop(1, 'rgba(10, 6, 12, 0.14)');
    ctx.fillStyle = nightDepth;
    ctx.fillRect(0, 0, width, height);
  } else {
    drawTiledPaperBase(ctx, paper, 0, 0, width, height, 740, false);
    const edgeDepth = ctx.createLinearGradient(0, 0, 0, height);
    edgeDepth.addColorStop(0, 'rgba(38, 18, 30, 0.03)');
    edgeDepth.addColorStop(0.5, 'rgba(0, 0, 0, 0)');
    edgeDepth.addColorStop(1, 'rgba(24, 14, 20, 0.04)');
    ctx.fillStyle = edgeDepth;
    ctx.fillRect(0, 0, width, height);
  }

  // 2. Clean subtle date header
  const d = new Date(dateTimestamp);
  const dateLabel = `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
  ctx.font = '500 22px "Courier New", Courier, monospace';
  ctx.fillStyle = nightLamp ? 'rgba(232, 212, 206, 0.52)' : paper.paperMuted;
  ctx.fillText(dateLabel, innerPadX, 88);

  // 3. Crisp typed content + inline emojis
  ctx.font = canvasFont;
  ctx.lineJoin = 'round';
  ctx.lineWidth = 0.7;
  const startY = 190 + exportFontSize;

  for (let l = 0; l < lines.length; l += 1) {
    const line = lines[l];
    const chars = splitGraphemes(line.text);
    let penX = innerPadX;
    let runningOffset = line.startIndex;
    const baseY = startY + l * lineHeightPx;

    for (let c = 0; c < chars.length; c += 1) {
      const ch = chars[c];
      const charIdx = runningOffset;
      runningOffset += ch.length;

      if (ch !== ' ') {
        if (isEmojiChar(ch)) {
          ctx.fillText(ch, penX, baseY);
        } else {
          const color = nightLamp
            ? getNightCardInkColor(charIdx, inkId)
            : getCharPhysicalInk(charIdx, inkId, false).color;
          ctx.fillStyle = color;
          ctx.strokeStyle = color;
          ctx.strokeText(ch, penX, baseY);
          ctx.fillText(ch, penX, baseY);
        }
      }
      penX += ctx.measureText(ch).width;
    }
  }

  return canvas.toDataURL('image/png');
}

const KB_ROW_1 = ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'];
const KB_ROW_2 = ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'];
const KB_ROW_3 = ['Z', 'X', 'C', 'V', 'B', 'N', 'M'];

/**
 * Live Typing Animation Frame (720x960):
 * 3D curved paper + crisp dark ink & inline emojis + ceramic carriage + 1:1 mechanical keyboard.
 */
export function renderLiveTypingFrame(opts: LiveFrameOptions): void {
  const {
    canvas,
    fullText,
    visibleCount,
    font,
    paper,
    inkId,
    nightLamp,
    activeKeyChar,
    strikePhase,
  } = opts;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const W = canvas.width; // 720
  const H = canvas.height; // 960
  const paperAreaH = 605;
  const railY = 548;
  const padX = 58;

  // 1. Dark machine chassis background
  ctx.fillStyle = '#0e0c10';
  ctx.fillRect(0, 0, W, paperAreaH);

  // 2. 3D Z-Axis Top-Droop Tapered Paper Silhouette
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(10, paperAreaH);
  ctx.lineTo(10, 260);
  ctx.quadraticCurveTo(16, 118, 44, 52);
  ctx.quadraticCurveTo(56, 20, 102, 16);
  ctx.quadraticCurveTo(W / 2, 12, W - 102, 16);
  ctx.quadraticCurveTo(W - 56, 20, W - 44, 52);
  ctx.quadraticCurveTo(W - 16, 118, W - 10, 260);
  ctx.lineTo(W - 10, paperAreaH);
  ctx.closePath();
  ctx.clip();

  if (nightLamp) {
    drawTiledPaperBase(ctx, paper, 0, 0, W, paperAreaH, 590, true);
  } else {
    drawTiledPaperBase(ctx, paper, 0, 0, W, paperAreaH, 590, false);
  }

  // Subtle side-edge cylindrical depth & top rim roll-off
  const topShadow = ctx.createLinearGradient(0, 12, 0, 180);
  topShadow.addColorStop(0, 'rgba(30, 14, 24, 0.22)');
  topShadow.addColorStop(1, 'rgba(30, 14, 24, 0)');
  ctx.fillStyle = topShadow;
  ctx.fillRect(0, 0, W, 180);

  const sideShadeL = ctx.createLinearGradient(10, 0, 44, 0);
  sideShadeL.addColorStop(0, 'rgba(20, 12, 18, 0.12)');
  sideShadeL.addColorStop(1, 'rgba(20, 12, 18, 0)');
  ctx.fillStyle = sideShadeL;
  ctx.fillRect(10, 0, 34, paperAreaH);

  const sideShadeR = ctx.createLinearGradient(W - 10, 0, W - 44, 0);
  sideShadeR.addColorStop(0, 'rgba(20, 12, 18, 0.12)');
  sideShadeR.addColorStop(1, 'rgba(20, 12, 18, 0)');
  ctx.fillStyle = sideShadeR;
  ctx.fillRect(W - 44, 0, 34, paperAreaH);

  // Compute current typed slice, visual lines, and carriage position
  const glyphs = splitGraphemes(fullText);
  const typedText = glyphs.slice(0, visibleCount).join('');
  const liveFontSize = Math.round(font.fontSizePx * 1.48);
  const lineH = Math.round(liveFontSize * font.lineHeight);
  const canvasFont = `${font.fontWeight} ${liveFontSize}px ${font.family}, ${EMOJI_FONT_FALLBACK}`;
  const measureFn = (s: string) => {
    ctx.font = canvasFont;
    return ctx.measureText(s).width;
  };
  const lines = layoutVisualLines(typedText, W - padX * 2, measureFn);
  const caret = resolveCaretPosition(lines, typedText.length, measureFn);
  const carriageCenterX = computeCarriageTargetX(caret.xPx, padX, W, 114);

  // Wide, shorter Night Lamp conical flashlight beam tracking the carriage
  if (nightLamp) {
    ctx.save();
    const coneH = 335;
    const beamTopY = railY - coneH;
    const coneGrad = ctx.createLinearGradient(carriageCenterX, railY - 14, carriageCenterX, beamTopY);
    coneGrad.addColorStop(0, 'rgba(255, 245, 236, 0.94)');
    coneGrad.addColorStop(0.4, 'rgba(244, 206, 192, 0.68)');
    coneGrad.addColorStop(0.8, 'rgba(182, 146, 148, 0.20)');
    coneGrad.addColorStop(1, 'rgba(54, 42, 50, 0)');
    ctx.fillStyle = coneGrad;
    ctx.filter = 'blur(20px)';
    ctx.beginPath();
    ctx.moveTo(carriageCenterX - 30, railY - 14);
    ctx.lineTo(carriageCenterX - 305, beamTopY);
    ctx.lineTo(carriageCenterX + 305, beamTopY);
    ctx.lineTo(carriageCenterX + 30, railY - 14);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Platen-anchored typed lines fused onto the 3D curved paper (aligned cleanly above T-striker)
  ctx.font = canvasFont;
  ctx.lineJoin = 'round';
  ctx.lineWidth = 0.6;
  const activeBaselineY = railY - 52;
  for (let l = 0; l < lines.length; l += 1) {
    const line = lines[l];
    const distAbove = (lines.length - 1 - l) * lineH;
    const rawY = activeBaselineY - distAbove;
    let y = rawY;
    let horizScale = 1;
    let vertScale = 1;
    if (rawY < 290) {
      const droopT = Math.min(1, (290 - rawY) / 270);
      y = 290 - (290 - rawY) * (1 - 0.14 * droopT);
      horizScale = 1 - 0.17 * Math.pow(droopT, 1.35);
      vertScale = 1 - 0.18 * Math.pow(droopT, 1.45);
    }
    if (y < 24) continue;

    ctx.save();
    ctx.translate(W / 2, y);
    ctx.scale(horizScale, vertScale);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 0.98;
    const lineChars = splitGraphemes(line.text);
    let penX = padX - W / 2;
    let runningOffset = line.startIndex;
    for (let c = 0; c < lineChars.length; c += 1) {
      const ch = lineChars[c];
      const charIdx = runningOffset;
      runningOffset += ch.length;
      if (ch !== ' ') {
        if (isEmojiChar(ch)) {
          ctx.fillText(ch, penX, 0);
        } else {
          const phys = getCharPhysicalInk(charIdx, inkId, nightLamp);
          ctx.fillStyle = phys.color;
          ctx.strokeStyle = phys.color;
          ctx.strokeText(ch, penX, 0);
          ctx.fillText(ch, penX, 0);
        }
      }
      penX += ctx.measureText(ch).width;
    }
    ctx.restore();
  }

  // Rail contact shadow across paper
  const railShadow = ctx.createLinearGradient(0, railY - 12, 0, railY + 24);
  railShadow.addColorStop(0, 'rgba(14, 8, 12, 0)');
  railShadow.addColorStop(0.35, 'rgba(14, 8, 12, 0.28)');
  railShadow.addColorStop(1, 'rgba(14, 8, 12, 0)');
  ctx.fillStyle = railShadow;
  ctx.fillRect(0, railY - 12, W, 36);

  // 3. Typewriter Rail & Glazed Ceramic Carriage + Glass T-Striker
  const railGrad = ctx.createLinearGradient(0, railY - 8, 0, railY + 9);
  railGrad.addColorStop(0, '#625b64');
  railGrad.addColorStop(0.5, '#1d1a1f');
  railGrad.addColorStop(1, '#09080b');
  ctx.fillStyle = railGrad;
  ctx.fillRect(0, railY - 8, W, 16);

  const carW = 114;
  const carH = 42;
  const carX = carriageCenterX - carW / 2;
  const carY = railY - carH / 2;

  // Translucent glass stem + glossy black-chrome T-head
  const punchY = -strikePhase * 11;
  ctx.fillStyle = 'rgba(205, 198, 208, 0.72)';
  ctx.fillRect(carriageCenterX - 2.5, carY - 22 + punchY, 5, 22);
  ctx.fillStyle = '#18151a';
  drawRoundedRect(ctx, carriageCenterX - 10, carY - 25 + punchY, 20, 5.5, 2);
  ctx.fill();
  ctx.fillStyle = '#1e191f';
  drawRoundedRect(ctx, carriageCenterX - 10, carY - 2, 20, 4.5, 2);
  ctx.fill();

  // Smooth glazed ceramic pill body
  ctx.save();
  ctx.shadowColor = 'rgba(24, 14, 20, 0.35)';
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 8;
  const carGrad = ctx.createLinearGradient(0, carY, 0, carY + carH);
  if (nightLamp) {
    carGrad.addColorStop(0, '#50454e');
    carGrad.addColorStop(1, '#1a161c');
  } else {
    carGrad.addColorStop(0, '#ffffff');
    carGrad.addColorStop(0.35, paper.carriageTop);
    carGrad.addColorStop(1, paper.carriageBottom);
  }
  ctx.fillStyle = carGrad;
  drawRoundedRect(ctx, carX, carY, carW, carH, 21);
  ctx.fill();
  ctx.restore();

  // Left-aligned 3 ceramic jewel dots
  const dotColors = getCarriageDotColors(inkId, visibleCount, nightLamp);
  for (let d = 0; d < 3; d += 1) {
    ctx.beginPath();
    ctx.fillStyle = dotColors[d];
    ctx.arc(carX + 24 + d * 14, railY, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore(); // end paper clip

  // 4. Mechanical Vintage Typewriter Keyboard Deck (Bottom 355px)
  const kbTop = paperAreaH;
  ctx.fillStyle = nightLamp ? '#161318' : paper.keyboardBg;
  ctx.fillRect(0, kbTop, W, H - kbTop);

  const leverStartY = kbTop + 26;
  for (let i = 0; i < 10; i += 1) {
    const lx = 44 + i * 70;
    ctx.fillStyle = nightLamp ? '#09080b' : '#2a2c30';
    drawRoundedRect(ctx, lx - 5, leverStartY - 8, 10, 14, 4);
    ctx.fill();
    ctx.fillStyle = nightLamp ? '#4e4852' : '#9ca0a7';
    ctx.fillRect(lx - 2.5, leverStartY, 5, 220);
  }
  ctx.fillStyle = nightLamp ? '#4e4852' : '#9ca0a7';
  ctx.fillRect(W * 0.34, kbTop + 290, 7, 36);
  ctx.fillRect(W * 0.66 - 7, kbTop + 290, 7, 36);

  const upperActive = activeKeyChar.toUpperCase();

  const drawRoundKey = (cx: number, cy: number, r: number, label: string, pressed: boolean, crimson = false) => {
    const yOff = pressed ? 4 : 0;
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.38)';
    ctx.shadowBlur = pressed ? 4 : 9;
    ctx.shadowOffsetY = pressed ? 2 : 6;
    const ringGrad = ctx.createLinearGradient(cx, cy - r + yOff, cx, cy + r + yOff);
    ringGrad.addColorStop(0, '#d7dbe0');
    ringGrad.addColorStop(0.5, '#6e727a');
    ringGrad.addColorStop(1, '#26282c');
    ctx.fillStyle = ringGrad;
    ctx.beginPath();
    ctx.arc(cx, cy + yOff, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowColor = 'transparent';

    ctx.fillStyle = crimson ? '#631822' : pressed ? '#35373d' : '#222428';
    ctx.beginPath();
    ctx.arc(cx, cy + yOff, r - 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#eeece7';
    ctx.font = '600 22px Georgia, "Times New Roman", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, cx, cy + yOff + 1);
    ctx.restore();
  };

  const drawPillKey = (
    x: number,
    y: number,
    w: number,
    h: number,
    label: string,
    pressed: boolean,
    crimson = false
  ) => {
    const yOff = pressed ? 4 : 0;
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.38)';
    ctx.shadowBlur = pressed ? 4 : 9;
    ctx.shadowOffsetY = pressed ? 2 : 6;
    const ringGrad = ctx.createLinearGradient(x, y + yOff, x, y + h + yOff);
    ringGrad.addColorStop(0, '#d7dbe0');
    ringGrad.addColorStop(0.5, '#6e727a');
    ringGrad.addColorStop(1, '#26282c');
    ctx.fillStyle = ringGrad;
    drawRoundedRect(ctx, x, y + yOff, w, h, h / 2);
    ctx.fill();
    ctx.shadowColor = 'transparent';

    ctx.fillStyle = crimson ? '#631822' : pressed ? '#35373d' : '#222428';
    drawRoundedRect(ctx, x + 4, y + 4 + yOff, w - 8, h - 8, (h - 8) / 2);
    ctx.fill();

    if (label) {
      ctx.fillStyle = '#eeece7';
      ctx.font = '600 20px Georgia, "Times New Roman", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, x + w / 2, y + h / 2 + yOff + 1);
    }
    ctx.restore();
  };

  for (let i = 0; i < KB_ROW_1.length; i += 1) {
    const k = KB_ROW_1[i];
    drawRoundKey(44 + i * 70, kbTop + 70, 29, k, upperActive === k);
  }
  for (let i = 0; i < KB_ROW_2.length; i += 1) {
    const k = KB_ROW_2[i];
    drawRoundKey(79 + i * 70, kbTop + 144, 29, k, upperActive === k);
  }
  drawPillKey(16, kbTop + 189, 86, 58, '⇧', false);
  for (let i = 0; i < KB_ROW_3.length; i += 1) {
    const k = KB_ROW_3[i];
    drawRoundKey(149 + i * 70, kbTop + 218, 29, k, upperActive === k);
  }
  drawPillKey(618, kbTop + 189, 86, 58, '⌫', false, true);

  drawPillKey(16, kbTop + 264, 86, 56, '123', false);
  drawRoundKey(142, kbTop + 292, 28, '中', false);
  drawPillKey(184, kbTop + 264, 386, 56, '', activeKeyChar === ' ');
  drawPillKey(584, kbTop + 264, 120, 56, '↵', activeKeyChar === '\n');
}
