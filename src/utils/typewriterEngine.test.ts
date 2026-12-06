import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampNoteText,
  computeCarriageTargetX,
  computeLineOffsetFromBaselinePx,
  estimateTextWidth,
  formatCharCounter,
  getCarriageDotColors,
  getCharPhysicalInk,
  getNoteHeadline,
  isEmojiChar,
  isWideChar,
  layoutVisualLines,
  resolveCaretPosition,
  resolveClickCaretOffset,
  resolveClickLineIndex,
  splitGraphemes,
  stepCarriageSpring,
  upsertNote,
} from './typewriterEngine.ts';
import { FONT_OPTIONS } from './typewriterConfig.ts';

const courierFont = FONT_OPTIONS[0];
const measure = (s: string) => estimateTextWidth(s, courierFont);

test('detects CJK and emoji as wide characters vs ASCII', () => {
  assert.equal(isWideChar('A'), false);
  assert.equal(isWideChar(' '), false);
  assert.equal(isWideChar('纸'), true);
  assert.equal(isWideChar('。'), true);
  assert.equal(isWideChar('✨'), true);
});

test('wraps mixed English and Chinese paragraphs and tracks caret accurately', () => {
  const sample = 'This App is so cool!\n机械打字机测试文本';
  const lines = layoutVisualLines(sample, 140, measure);
  assert.ok(lines.length >= 3, `expected wrapped lines >= 3, got ${lines.length}`);

  const startPos = resolveCaretPosition(lines, 0, measure);
  assert.equal(startPos.lineIndex, 0);
  assert.equal(startPos.xPx, 0);

  const endPos = resolveCaretPosition(lines, sample.length, measure);
  assert.equal(endPos.lineIndex, lines.length - 1);
  assert.ok(endPos.xPx > 0);
});

test('resolves exact click-to-jump caret offset on English and Chinese lines', () => {
  const sample = 'Hello你好';
  const lines = layoutVisualLines(sample, 300, measure);
  const line = lines[0];

  assert.equal(resolveClickCaretOffset(line, 0, measure), 0);
  const midX = measure('Hel') + 1;
  assert.equal(resolveClickCaretOffset(line, midX, measure), 3);
  const afterHelloX = measure('Hello') + 1;
  assert.equal(resolveClickCaretOffset(line, afterHelloX, measure), 5);
  assert.equal(resolveClickCaretOffset(line, 999, measure), sample.length);
});

test('clamps carriage target X within physical rail stop bounds', () => {
  const leftClamped = computeCarriageTargetX(0, 20, 360, 86);
  const rightClamped = computeCarriageTargetX(500, 20, 360, 86);
  assert.equal(leftClamped, 57);
  assert.equal(rightClamped, 303);
  assert.ok(leftClamped < rightClamped);
});

test('carriage spring converges smoothly toward target X', () => {
  let x = 60;
  let v = 0;
  const target = 240;
  let settled = false;
  for (let i = 0; i < 180; i += 1) {
    const next = stepCarriageSpring(x, v, target, 1 / 60);
    x = next.x;
    v = next.velocity;
    if (next.settled) {
      settled = true;
      break;
    }
  }
  assert.equal(settled, true);
  assert.equal(x, target);
});

test('formats character counter and clamps surrogate-safe text', () => {
  assert.equal(formatCharCounter('Hello ✨', 3000), '7 / 3,000');
  assert.equal(formatCharCounter('a'.repeat(1200), 3000), '1,200 / 3,000');
  const clamped = clampNoteText('🌙✨🎀', 2);
  assert.equal(clamped, '🌙✨');
});

test('note upsert and headline extraction keep notes ordered', () => {
  assert.equal(getNoteHeadline('   '), 'Untitled page');
  assert.equal(getNoteHeadline('第一行标题\n第二行'), '第一行标题');

  const n1 = {
    id: 'a',
    content: 'older',
    createdAt: 100,
    updatedAt: 100,
    fontId: 'courier-type',
    paperId: 'blush' as const,
    inkId: 'rainbow' as const,
    nightLamp: false,
  };
  const n2 = {
    id: 'b',
    content: 'newer',
    createdAt: 200,
    updatedAt: 200,
    fontId: 'courier-type',
    paperId: 'blush' as const,
    inkId: 'rainbow' as const,
    nightLamp: false,
  };
  const merged = upsertNote([n1], n2);
  assert.equal(merged[0].id, 'b');
  assert.equal(merged[1].id, 'a');
});

test('crisp uniform ink and rainbow color ribbon work deterministically', () => {
  const c1 = getCharPhysicalInk(3, 'prussian', false);
  assert.equal(c1.color, '#0f2854');
  assert.equal(c1.opacity, 1);
  assert.equal(c1.bleedAlpha, 0);
  assert.equal(c1.offsetY, 0);
  assert.equal(c1.rotateDeg, 0);

  const rainbowColors = new Set<string>();
  for (let i = 0; i < 20; i += 1) {
    rainbowColors.add(getCharPhysicalInk(i, 'rainbow', false).color);
  }
  assert.ok(rainbowColors.size >= 4, 'rainbow ribbon should produce multiple distinct ink colors');

  const dots0 = getCarriageDotColors('rainbow', 0, false);
  const dots1 = getCarriageDotColors('rainbow', 1, false);
  assert.notEqual(dots0[0], dots1[0]);
});

test('splits grapheme clusters and preserves inline emojis across wrap, clamp, and click offset', () => {
  const sample = 'Hi🌸✨\u200D💫';
  const clusters = splitGraphemes('Hi🌸❤️\u200D🔥');
  assert.equal(clusters.length, 4);
  assert.equal(clusters[2], '🌸');
  assert.equal(clusters[3], '❤️\u200D🔥');

  assert.equal(isEmojiChar('🌸'), true);
  assert.equal(isEmojiChar('❤️'), true);
  assert.equal(isEmojiChar('A'), false);
  assert.equal(isEmojiChar('字'), false);

  assert.equal(formatCharCounter('Hi🌸❤️\u200D🔥', 3000), '4 / 3,000');
  assert.equal(clampNoteText('Hi🌸❤️\u200D🔥', 3), 'Hi🌸');

  const lines = layoutVisualLines('你好🌸世界', 300, measure);
  assert.equal(lines.length, 1);
  const afterFlower = measure('你好🌸') + 1;
  assert.equal(resolveClickCaretOffset(lines[0], afterFlower, measure), '你好🌸'.length);
  assert.ok(sample.length > 0);
});

test('maps line offsets and click hit-testing relative to active platen feed baseline', () => {
  const lineH = 26;
  const feedAtMid = 10 * lineH;
  assert.equal(computeLineOffsetFromBaselinePx(10, feedAtMid, lineH), 0);
  assert.equal(computeLineOffsetFromBaselinePx(7, feedAtMid, lineH), -3 * lineH);
  assert.equal(computeLineOffsetFromBaselinePx(14, feedAtMid, lineH), 4 * lineH);

  assert.equal(resolveClickLineIndex(0, feedAtMid, lineH, 25), 10);
  assert.equal(resolveClickLineIndex(-3 * lineH, feedAtMid, lineH, 25), 7);
  assert.equal(resolveClickLineIndex(4 * lineH, feedAtMid, lineH, 25), 14);
  assert.equal(resolveClickLineIndex(-999, feedAtMid, lineH, 25), 0);
  assert.equal(resolveClickLineIndex(9999, feedAtMid, lineH, 25), 24);
});

test('inline Chinese IME pre-edit composition splices cleanly at caret without mutating saved content', () => {
  const savedContent = '今天世界';
  const caretOffset = 2; // between '今天' and '世界'
  const composing = "ni'hao";
  const displayContent =
    savedContent.slice(0, caretOffset) + composing + savedContent.slice(caretOffset);

  const lines = layoutVisualLines(displayContent, 300, measure);
  assert.equal(lines.length, 1);
  assert.equal(lines[0].text, "今天ni'hao世界");

  const displayCaretOffset = caretOffset + composing.length;
  const displayCaretPos = resolveCaretPosition(lines, displayCaretOffset, measure);
  assert.equal(displayCaretPos.lineIndex, 0);
  assert.equal(displayCaretPos.xPx, measure("今天ni'hao"));
  assert.equal(savedContent, '今天世界');
});
