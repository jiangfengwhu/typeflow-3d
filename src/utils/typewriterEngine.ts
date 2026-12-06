import type {
  CaretVisualPosition,
  CharPhysicalInk,
  FontOption,
  InkColorId,
  TypewriterNote,
  VisualLine,
} from '../types/typewriter';
import {
  MAX_CHAR_LIMIT,
  RAINBOW_RIBBON_COLORS,
  getInkById,
} from './typewriterConfig';

/**
 * Split text into user-perceived grapheme clusters (handles surrogate-pair emojis,
 * variation selectors like U+FE0F, and ZWJ sequences cleanly in Chrome 61+).
 */
export function splitGraphemes(text: string): string[] {
  if (!text) return [];
  const cps = Array.from(text);
  const clusters: string[] = [];
  let i = 0;
  while (i < cps.length) {
    let cluster = cps[i];
    i += 1;
    while (i < cps.length) {
      const next = cps[i];
      const code = next.codePointAt(0) || 0;
      if (code === 0xfe0f || code === 0xfe0e || (code >= 0x1f3fb && code <= 0x1f3ff)) {
        cluster += next;
        i += 1;
      } else if (code === 0x200d && i + 1 < cps.length) {
        cluster += next + cps[i + 1];
        i += 2;
      } else {
        break;
      }
    }
    clusters.push(cluster);
  }
  return clusters;
}

/**
 * Detect whether a grapheme is a color emoji (so canvas renderer preserves natural color).
 */
export function isEmojiChar(glyph: string): boolean {
  if (!glyph) return false;
  const code = glyph.codePointAt(0) || 0;
  if (
    code >= 0x1f300 ||
    (code >= 0x2600 && code <= 0x27bf) ||
    code === 0x231a ||
    code === 0x231b ||
    code === 0x2b50 ||
    code === 0x2764
  ) {
    return true;
  }
  return glyph.indexOf('\uFE0F') !== -1 || glyph.indexOf('\u200D') !== -1;
}

/**
 * Determine whether a Unicode code point is wide (CJK, full-width punctuation, emoji).
 */
export function isWideChar(char: string): boolean {
  if (!char) return false;
  if (isEmojiChar(char)) return true;
  const code = char.codePointAt(0) || 0;
  if (
    (code >= 0x2600 && code <= 0x27bf) ||
    (code >= 0x2e80 && code <= 0x9fff) ||
    (code >= 0xac00 && code <= 0xd7af) ||
    (code >= 0xf900 && code <= 0xfaff) ||
    (code >= 0xfe30 && code <= 0xfe6f) ||
    (code >= 0xff00 && code <= 0xffef) ||
    (code >= 0x3000 && code <= 0x303f) ||
    code >= 0x1f300
  ) {
    return true;
  }
  return false;
}

/**
 * Deterministic fallback character width estimator (used in pure logic/tests & when canvas is absent).
 */
export function estimateTextWidth(text: string, font: FontOption): number {
  let width = 0;
  const base = font.fontSizePx;
  const chars = splitGraphemes(text);
  for (let i = 0; i < chars.length; i += 1) {
    const ch = chars[i];
    if (ch === ' ') {
      width += base * (font.latinWidthFactor * 0.9);
    } else if (isWideChar(ch)) {
      width += base * font.cjkWidthFactor;
    } else if (ch === 'i' || ch === 'l' || ch === 'I' || ch === '.' || ch === ',' || ch === '!') {
      width += base * (font.category === 'en' && font.id.indexOf('mono') !== -1 || font.id === 'courier-type'
        ? font.latinWidthFactor
        : font.latinWidthFactor * 0.65);
    } else if (ch === 'm' || ch === 'w' || ch === 'M' || ch === 'W') {
      width += base * (font.id === 'courier-type' || font.id === 'monaco-mono'
        ? font.latinWidthFactor
        : font.latinWidthFactor * 1.35);
    } else {
      width += base * font.latinWidthFactor;
    }
  }
  return width;
}

export type TextMeasureFn = (text: string) => number;

/**
 * Break text into visual lines fitting `maxWidthPx`, respecting explicit `\n`,
 * word boundaries for Latin words, and character boundaries for CJK/long tokens.
 * Tracks exact UTF-16 code-unit offsets (`startIndex`, `endIndex`) so caret placement
 * stays accurate for both English and Chinese / emoji input.
 */
export function layoutVisualLines(
  text: string,
  maxWidthPx: number,
  measure: TextMeasureFn
): VisualLine[] {
  const safeMaxWidth = Math.max(80, maxWidthPx);
  const lines: VisualLine[] = [];

  if (text.length === 0) {
    return [{ text: '', startIndex: 0, endIndex: 0, widthPx: 0 }];
  }

  let cursor = 0;
  const paragraphs = text.split('\n');

  for (let p = 0; p < paragraphs.length; p += 1) {
    const para = paragraphs[p];
    const paraStart = cursor;

    if (para.length === 0) {
      lines.push({
        text: '',
        startIndex: paraStart,
        endIndex: paraStart,
        widthPx: 0,
      });
      cursor = paraStart + 1; // skip '\n'
      continue;
    }

    const glyphs = splitGraphemes(para);
    let lineText = '';
    let lineStart = paraStart;
    let offsetInPara = 0;

    for (let i = 0; i < glyphs.length; i += 1) {
      const ch = glyphs[i];
      const candidate = lineText + ch;
      const candidateWidth = measure(candidate);

      if (candidateWidth > safeMaxWidth && lineText.length > 0) {
        // Attempt clean Latin word wrap if we're in the middle of an ASCII word
        let breakIndex = -1;
        if (!isWideChar(ch) && ch !== ' ') {
          const lastSpace = lineText.lastIndexOf(' ');
          if (lastSpace > 0 && lastSpace >= lineText.length - 14) {
            breakIndex = lastSpace + 1;
          }
        }

        if (breakIndex > 0) {
          const head = lineText.slice(0, breakIndex);
          const tail = lineText.slice(breakIndex);
          lines.push({
            text: head,
            startIndex: lineStart,
            endIndex: lineStart + head.length,
            widthPx: measure(head),
          });
          lineStart = lineStart + head.length;
          lineText = tail + ch;
        } else {
          lines.push({
            text: lineText,
            startIndex: lineStart,
            endIndex: paraStart + offsetInPara,
            widthPx: measure(lineText),
          });
          lineStart = paraStart + offsetInPara;
          lineText = ch;
        }
      } else {
        lineText = candidate;
      }

      offsetInPara += ch.length;
    }

    lines.push({
      text: lineText,
      startIndex: lineStart,
      endIndex: paraStart + para.length,
      widthPx: measure(lineText),
    });

    cursor = paraStart + para.length + 1;
  }

  return lines;
}

/**
 * Resolve the visual line index and exact X pixel coordinate for a given UTF-16 caret offset.
 */
export function resolveCaretPosition(
  lines: VisualLine[],
  caretOffset: number,
  measure: TextMeasureFn
): CaretVisualPosition {
  if (lines.length === 0) {
    return { lineIndex: 0, xPx: 0, totalLines: 1 };
  }

  const clamped = Math.max(0, caretOffset);

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const isLast = i === lines.length - 1;
    const nextLine = !isLast ? lines[i + 1] : null;

    // If caret sits right at a soft-wrap boundary, place it at start of next line when typing forward
    const isSoftBoundary =
      nextLine !== null &&
      line.endIndex === nextLine.startIndex &&
      clamped === line.endIndex;

    if (!isSoftBoundary && clamped >= line.startIndex && clamped <= line.endIndex) {
      const localSlice = line.text.slice(0, clamped - line.startIndex);
      return {
        lineIndex: i,
        xPx: measure(localSlice),
        totalLines: lines.length,
      };
    }
  }

  const last = lines[lines.length - 1];
  return {
    lineIndex: lines.length - 1,
    xPx: last.widthPx,
    totalLines: lines.length,
  };
}

/**
 * Convert caret X position within text column into carriage center X on the rail,
 * safely clamped between the rail's physical left/right end stops.
 */
export function computeCarriageTargetX(
  caretXPx: number,
  textPaddingLeftPx: number,
  railWidthPx: number,
  carriageWidthPx: number
): number {
  const halfCarriage = carriageWidthPx / 2;
  const minCenter = halfCarriage + 14;
  const maxCenter = Math.max(minCenter, railWidthPx - halfCarriage - 14);
  const rawCenter = textPaddingLeftPx + caretXPx;
  return Math.max(minCenter, Math.min(maxCenter, rawCenter));
}

/**
 * Critically/under-damped spring physics step for the sliding 3D carriage shuttle.
 */
export function stepCarriageSpring(
  currentX: number,
  velocity: number,
  targetX: number,
  dtSec: number,
  stiffness = 340,
  damping = 28
): { x: number; velocity: number; settled: boolean } {
  const safeDt = Math.min(0.05, Math.max(0.001, dtSec));
  const displacement = currentX - targetX;
  const force = -stiffness * displacement - damping * velocity;
  const nextVelocity = velocity + force * safeDt;
  const nextX = currentX + nextVelocity * safeDt;

  const settled =
    Math.abs(nextX - targetX) < 0.25 && Math.abs(nextVelocity) < 0.8;

  if (settled) {
    return { x: targetX, velocity: 0, settled: true };
  }
  return { x: nextX, velocity: nextVelocity, settled: false };
}

/**
 * Format character counter exactly like the reference video: e.g. `21 / 3,000`.
 */
export function formatCharCounter(text: string, limit = MAX_CHAR_LIMIT): string {
  const count = splitGraphemes(text).length;
  const formatNum = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${formatNum(count)} / ${formatNum(limit)}`;
}

/**
 * Clamp input text to the maximum character limit without splitting grapheme clusters.
 */
export function clampNoteText(text: string, limit = MAX_CHAR_LIMIT): string {
  const glyphs = splitGraphemes(text);
  if (glyphs.length <= limit) return text;
  return glyphs.slice(0, limit).join('');
}

/**
 * Extract a crisp single-line preview title from a note's body text.
 */
export function getNoteHeadline(content: string): string {
  const trimmed = content.trim();
  if (!trimmed) return 'Untitled page';
  const firstLine = trimmed.split('\n')[0].trim();
  const glyphs = Array.from(firstLine);
  if (glyphs.length > 34) {
    return glyphs.slice(0, 34).join('') + '…';
  }
  return firstLine || 'Untitled page';
}

/**
 * Upsert a note into the notes list, sorted by updatedAt descending.
 */
export function upsertNote(
  notes: TypewriterNote[],
  draft: TypewriterNote
): TypewriterNote[] {
  const filtered = notes.filter((item) => item.id !== draft.id);
  const next = [draft, ...filtered];
  next.sort((a, b) => b.updatedAt - a.updatedAt);
  return next;
}

/**
 * Compute deterministic per-character ink opacity & slight baseline jitter
 * to simulate authentic mechanical letterpress ribbon impression.
 */
export function getCharInkStyle(
  globalIndex: number,
  enabled: boolean
): { opacity: number; offsetY: number } {
  if (!enabled) {
    return { opacity: 1, offsetY: 0 };
  }
  const hash = Math.sin(globalIndex * 12.9898 + 78.233) * 43758.5453;
  const frac = hash - Math.floor(hash);
  const opacity = 0.8 + frac * 0.2;
  const offsetY = (frac - 0.5) * 0.85;
  return {
    opacity: Math.round(opacity * 100) / 100,
    offsetY: Math.round(offsetY * 100) / 100,
  };
}

function hash01(seed: number): number {
  const v = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return v - Math.floor(v);
}

/**
 * Resolve crisp uniform typewriter ink color per character (no pressure/bleed distortion).
 * Supports single-color ribbons and deterministic Rainbow Ribbon cycling.
 */
export function getCharPhysicalInk(
  globalIndex: number,
  inkId: InkColorId,
  nightLamp: boolean,
  _inkVariation = false
): CharPhysicalInk {
  const ink = getInkById(inkId);
  let color = nightLamp ? ink.nightColor : ink.color;

  if (ink.isRainbow) {
    const pick = Math.floor(hash01(globalIndex * 3.17 + 11.4) * RAINBOW_RIBBON_COLORS.length);
    color = RAINBOW_RIBBON_COLORS[pick % RAINBOW_RIBBON_COLORS.length];
  }

  return {
    color,
    opacity: 1,
    offsetY: 0,
    rotateDeg: 0,
    scale: 1,
    bleedAlpha: 0,
  };
}

/**
 * Resolve exact UTF-16 caret offset within a visual line when the user clicks at `clickLocalX` px.
 */
export function resolveClickCaretOffset(
  line: VisualLine,
  clickLocalX: number,
  measure: TextMeasureFn
): number {
  if (!line.text || clickLocalX <= 0) {
    return line.startIndex;
  }
  const glyphs = splitGraphemes(line.text);
  let runningText = '';
  let prevWidth = 0;
  let offset = line.startIndex;

  for (let i = 0; i < glyphs.length; i += 1) {
    const ch = glyphs[i];
    runningText += ch;
    const nextWidth = measure(runningText);
    const mid = (prevWidth + nextWidth) / 2;
    if (clickLocalX < mid) {
      return offset;
    }
    prevWidth = nextWidth;
    offset += ch.length;
  }

  return line.endIndex;
}

/**
 * Compute the 3 physical ink-indicator jewel colors shown on the sliding 3D ceramic carriage.
 * In Rainbow mode, the 3 jewels cycle across the rainbow ribbon as you type.
 */
export function getCarriageDotColors(
  inkId: InkColorId,
  strikeNonce: number,
  nightLamp: boolean
): [string, string, string] {
  const ink = getInkById(inkId);
  if (ink.isRainbow) {
    const len = RAINBOW_RIBBON_COLORS.length;
    const base = Math.max(0, strikeNonce) % len;
    return [
      RAINBOW_RIBBON_COLORS[base],
      RAINBOW_RIBBON_COLORS[(base + 2) % len],
      RAINBOW_RIBBON_COLORS[(base + 4) % len],
    ];
  }
  if (nightLamp && ink.id === 'carbon') {
    return ['#7ec845', '#ffd1b3', '#e05a6d'];
  }
  return ink.dotColors;
}

/**
 * Compute a visual line's vertical offset relative to the active typing baseline above the T-striker.
 * 0 = sits at active typing baseline; negative = higher up on the curving paper; positive = below rail.
 */
export function computeLineOffsetFromBaselinePx(
  lineIndex: number,
  feedPx: number,
  lineHeightPx: number
): number {
  return lineIndex * lineHeightPx - feedPx;
}

/**
 * Resolve which visual line index was clicked given its vertical offset from the active typing baseline.
 */
export function resolveClickLineIndex(
  offsetFromActiveBaselinePx: number,
  feedPx: number,
  lineHeightPx: number,
  totalLines: number
): number {
  const safeTotal = Math.max(1, totalLines);
  const safeLineH = Math.max(1, lineHeightPx);
  const rawDocY = feedPx + offsetFromActiveBaselinePx;
  const idx = Math.round(rawDocY / safeLineH);
  return Math.max(0, Math.min(safeTotal - 1, idx));
}

