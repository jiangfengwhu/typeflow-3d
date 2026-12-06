import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Droplet,
  LampDesk,
  Palette,
  Play,
  Share,
  Smile,
  Square,
  Type,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  FontOption,
  InkColorId,
  PaperTheme,
  PaperThemeId,
  SoundProfileId,
  TypewriterSettings,
} from '../types/typewriter';
import {
  DEMO_SCRIPT_TEXT,
  FIRST_LINE_PROMPTS,
  FONT_OPTIONS,
  INK_OPTIONS,
  INLINE_EMOJIS,
  MAX_CHAR_LIMIT,
  PAPER_THEMES,
  SOUND_PROFILES,
  getInkById,
} from '../utils/typewriterConfig';
import {
  clampNoteText,
  estimateTextWidth,
  formatCharCounter,
  layoutVisualLines,
  resolveCaretPosition,
  resolveClickCaretOffset,
  resolveClickLineIndex,
  splitGraphemes,
} from '../utils/typewriterEngine';
import { formatPinyinDisplay, lookupPinyinCandidates } from '../utils/pinyinEngine';
import { soundEngine } from '../utils/soundEngine';
import { triggerKeyHaptic } from '../utils/xhsBridge';
import {
  Paper3DCanvas,
  type Paper3DCanvasHandle,
  type PaperStageMetrics,
} from './Paper3DCanvas';
import { TypewriterRail } from './TypewriterRail';
import { TactileKeyboard } from './TactileKeyboard';

type ActiveTray = null | 'ink' | 'fonts' | 'emoji' | 'paper' | 'sound';

interface EditorViewProps {
  content: string;
  font: FontOption;
  paper: PaperTheme;
  settings: TypewriterSettings;
  onChangeContent: (next: string) => void;
  onUpdateSettings: (patch: Partial<TypewriterSettings>) => void;
  onBackHome: () => void;
  onOpenExport: () => void;
}

const RAINBOW_SWATCH_BG =
  'linear-gradient(135deg, #e05a6d 0%, #e5a93c 28%, #3ea68c 54%, #3b6fb8 78%, #9c52b8 100%)';
const EMOJI_FONT_FALLBACK = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji"';

export const EditorView: React.FC<EditorViewProps> = ({
  content,
  font,
  paper,
  settings,
  onChangeContent,
  onUpdateSettings,
  onBackHome,
  onOpenExport,
}) => {
  const paper3DRef = useRef<Paper3DCanvasHandle | null>(null);
  const beamLayerRef = useRef<HTMLDivElement | null>(null);
  const measureCtxRef = useRef<CanvasRenderingContext2D | null>(null);
  const replayTimerRef = useRef<number | null>(null);
  const replaySnapshotRef = useRef<string | null>(null);
  const prevLineIndexRef = useRef<number>(0);
  const initialFeedSyncedRef = useRef<boolean>(false);
  const feedPxRef = useRef<number>(0);
  const feedAnimRafRef = useRef<number | null>(null);

  const [stageMetrics, setStageMetrics] = useState<PaperStageMetrics>({
    sheetLeftPx: 6,
    sheetRightPx: 374,
    sheetWidthPx: 368,
    textPadXPx: 32,
    activeLineScreenYPx: 324,
    railScreenYPx: 369,
  });
  const [caretOffset, setCaretOffset] = useState<number>(content.length);
  const [feedPx, setFeedPx] = useState<number>(0);
  const [caretVisible, setCaretVisible] = useState<boolean>(true);
  const [lampNormX, setLampNormX] = useState<number>(0.25);
  const [strikeNonce, setStrikeNonce] = useState<number>(0);
  const [activeTray, setActiveTray] = useState<ActiveTray>(null);
  const [activePhysicalKey, setActivePhysicalKey] = useState<string | null>(null);
  const [pinyinBuffer, setPinyinBuffer] = useState<string>('');
  const [isReplaying, setIsReplaying] = useState<boolean>(false);
  const [paperJolt, setPaperJolt] = useState<boolean>(false);
  const [lampIgniteKey, setLampIgniteKey] = useState<number>(0);
  const [promptIndex] = useState<number>(0);

  useEffect(() => {
    setCaretOffset((prev) => Math.min(prev, content.length));
  }, [content.length]);

  useEffect(() => {
    if (isReplaying || content.length === 0) {
      setCaretVisible(true);
      return;
    }
    setCaretVisible(true);
    const id = window.setInterval(() => {
      setCaretVisible((v) => !v);
    }, 530);
    return () => window.clearInterval(id);
  }, [caretOffset, content.length, isReplaying]);

  useEffect(() => {
    return () => {
      if (replayTimerRef.current !== null) {
        window.clearTimeout(replayTimerRef.current);
      }
      if (feedAnimRafRef.current !== null) {
        window.cancelAnimationFrame(feedAnimRafRef.current);
      }
    };
  }, []);

  const measureText = useCallback(
    (str: string): number => {
      if (!str) return 0;
      if (typeof document === 'undefined') {
        return estimateTextWidth(str, font);
      }
      if (!measureCtxRef.current) {
        const c = document.createElement('canvas');
        measureCtxRef.current = c.getContext('2d');
      }
      const ctx = measureCtxRef.current;
      if (!ctx) return estimateTextWidth(str, font);
      ctx.font = `${font.fontWeight} ${font.fontSizePx}px ${font.family}, ${EMOJI_FONT_FALLBACK}`;
      return ctx.measureText(str).width;
    },
    [font]
  );

  const textColWidth = Math.max(180, stageMetrics.sheetWidthPx - stageMetrics.textPadXPx * 2);
  const lineHeightPx = Math.round(font.fontSizePx * font.lineHeight);

  const visualLines = useMemo(
    () => layoutVisualLines(content, textColWidth, measureText),
    [content, textColWidth, measureText]
  );

  const caretPos = useMemo(
    () => resolveCaretPosition(visualLines, caretOffset, measureText),
    [visualLines, caretOffset, measureText]
  );

  // Virtual inline Chinese IME pre-edit state rendered directly on 3D paper without mutating saved content
  const composingDisplay = useMemo(
    () => (settings.keyboardLang === 'zh' && pinyinBuffer ? formatPinyinDisplay(pinyinBuffer) : ''),
    [settings.keyboardLang, pinyinBuffer]
  );

  const displayContent = useMemo(
    () =>
      composingDisplay
        ? content.slice(0, caretOffset) + composingDisplay + content.slice(caretOffset)
        : content,
    [content, caretOffset, composingDisplay]
  );

  const composingRange = useMemo(
    () =>
      composingDisplay
        ? { start: caretOffset, end: caretOffset + composingDisplay.length }
        : null,
    [caretOffset, composingDisplay]
  );

  const displayVisualLines = useMemo(
    () => layoutVisualLines(displayContent, textColWidth, measureText),
    [displayContent, textColWidth, measureText]
  );

  const displayCaretOffset = caretOffset + composingDisplay.length;

  const displayCaretPos = useMemo(
    () => resolveCaretPosition(displayVisualLines, displayCaretOffset, measureText),
    [displayVisualLines, displayCaretOffset, measureText]
  );

  // Smoothly roll the platen so the active caret/IME line stays locked directly above the T-striker
  useEffect(() => {
    const targetFeed = displayCaretPos.lineIndex * lineHeightPx;
    if (!initialFeedSyncedRef.current) {
      initialFeedSyncedRef.current = true;
      feedPxRef.current = targetFeed;
      setFeedPx(targetFeed);
      return;
    }

    if (feedAnimRafRef.current !== null) {
      window.cancelAnimationFrame(feedAnimRafRef.current);
      feedAnimRafRef.current = null;
    }

    if (Math.abs(targetFeed - feedPxRef.current) < 0.7) {
      feedPxRef.current = targetFeed;
      setFeedPx(targetFeed);
      return;
    }

    let lastTs = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      const diff = targetFeed - feedPxRef.current;
      if (Math.abs(diff) < 0.6) {
        feedPxRef.current = targetFeed;
        setFeedPx(targetFeed);
        feedAnimRafRef.current = null;
        return;
      }
      const factor = 1 - Math.exp(-18 * dt);
      const next = feedPxRef.current + diff * factor;
      feedPxRef.current = next;
      setFeedPx(next);
      feedAnimRafRef.current = window.requestAnimationFrame(step);
    };
    feedAnimRafRef.current = window.requestAnimationFrame(step);
  }, [displayCaretPos.lineIndex, lineHeightPx]);

  const fireMechanicalFeedback = useCallback(
    (kind: 'char' | 'space' | 'backspace' | 'return', nextLineIdx?: number) => {
      soundEngine.unlock();
      if (kind === 'return') {
        soundEngine.play('return', settings.soundProfile, settings.soundVolume);
        triggerKeyHaptic('heavy', settings.hapticsEnabled);
      } else {
        soundEngine.play(kind, settings.soundProfile, settings.soundVolume);
        triggerKeyHaptic(kind === 'space' ? 'medium' : 'light', settings.hapticsEnabled);
        if (
          typeof nextLineIdx === 'number' &&
          nextLineIdx > prevLineIndexRef.current &&
          kind === 'char'
        ) {
          soundEngine.play('bell', settings.soundProfile, settings.soundVolume * 0.72);
        }
      }

      setStrikeNonce((n) => n + 1);
      setPaperJolt(true);
      window.setTimeout(() => setPaperJolt(false), 78);
    },
    [settings.soundProfile, settings.soundVolume, settings.hapticsEnabled]
  );

  useEffect(() => {
    prevLineIndexRef.current = caretPos.lineIndex;
  }, [caretPos.lineIndex]);

  const stopReplay = useCallback(
    (restoreOriginal = true) => {
      if (replayTimerRef.current !== null) {
        window.clearTimeout(replayTimerRef.current);
        replayTimerRef.current = null;
      }
      if (restoreOriginal && replaySnapshotRef.current !== null) {
        const orig = replaySnapshotRef.current;
        replaySnapshotRef.current = null;
        onChangeContent(orig);
        setCaretOffset(orig.length);
      } else {
        replaySnapshotRef.current = null;
      }
      setIsReplaying(false);
    },
    [onChangeContent]
  );

  const insertAtCaret = useCallback(
    (snippet: string, isSpace = false) => {
      const before = content.slice(0, caretOffset);
      const after = content.slice(caretOffset);
      const combined = clampNoteText(before + snippet + after, MAX_CHAR_LIMIT);
      if (combined === content) return;

      const nextPos = Math.min(combined.length, before.length + snippet.length);
      const nextLines = layoutVisualLines(combined, textColWidth, measureText);
      const nextCaret = resolveCaretPosition(nextLines, nextPos, measureText);

      onChangeContent(combined);
      setCaretOffset(nextPos);

      fireMechanicalFeedback(
        snippet === '\n' ? 'return' : isSpace ? 'space' : 'char',
        nextCaret.lineIndex
      );
    },
    [content, caretOffset, textColWidth, measureText, onChangeContent, fireMechanicalFeedback]
  );

  const handleBackspace = useCallback(() => {
    if (caretOffset <= 0 || content.length === 0) return;
    const before = content.slice(0, caretOffset);
    const glyphs = splitGraphemes(before);
    const removed = glyphs.pop() || '';
    const nextBefore = glyphs.join('');
    const nextContent = nextBefore + content.slice(caretOffset);
    const nextPos = Math.max(0, caretOffset - removed.length);

    onChangeContent(nextContent);
    setCaretOffset(nextPos);
    fireMechanicalFeedback('backspace');
  }, [content, caretOffset, onChangeContent, fireMechanicalFeedback]);

  // Listen directly to physical desktop keyboard WITHOUT ever focusing a <textarea>
  useEffect(() => {
    const handleWindowKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const key = e.key;
      if (key.length === 1 || key === 'Backspace' || key === 'Enter' || key === 'Escape') {
        setActivePhysicalKey(key);
        window.setTimeout(() => {
          setActivePhysicalKey((curr) => (curr === key ? null : curr));
        }, 120);
      }

      if (key === 'ArrowLeft') {
        e.preventDefault();
        setCaretOffset((prev) => Math.max(0, prev - 1));
        return;
      }
      if (key === 'ArrowRight') {
        e.preventDefault();
        setCaretOffset((prev) => Math.min(content.length, prev + 1));
        return;
      }
      if (key === 'ArrowUp') {
        e.preventDefault();
        const targetLine = Math.max(0, caretPos.lineIndex - 1);
        const nextPos = resolveClickCaretOffset(visualLines[targetLine], caretPos.xPx, measureText);
        setCaretOffset(nextPos);
        return;
      }
      if (key === 'ArrowDown') {
        e.preventDefault();
        const targetLine = Math.min(visualLines.length - 1, caretPos.lineIndex + 1);
        const nextPos = resolveClickCaretOffset(visualLines[targetLine], caretPos.xPx, measureText);
        setCaretOffset(nextPos);
        return;
      }

      if (key === 'Escape') {
        if (pinyinBuffer) {
          e.preventDefault();
          setPinyinBuffer('');
        }
        return;
      }

      if (key === 'Backspace') {
        e.preventDefault();
        if (isReplaying) stopReplay(true);
        if (pinyinBuffer.length > 0) {
          setPinyinBuffer((b) => b.slice(0, -1));
          soundEngine.play('ui', settings.soundProfile, settings.soundVolume * 0.7);
        } else {
          handleBackspace();
        }
        return;
      }

      if (key === 'Enter') {
        e.preventDefault();
        if (isReplaying) stopReplay(true);
        if (pinyinBuffer.length > 0) {
          insertAtCaret(pinyinBuffer, false);
          setPinyinBuffer('');
        } else {
          insertAtCaret('\n', false);
        }
        return;
      }

      if (key === ' ') {
        e.preventDefault();
        if (isReplaying) stopReplay(true);
        if (settings.keyboardLang === 'zh' && pinyinBuffer.length > 0) {
          const cands = lookupPinyinCandidates(pinyinBuffer, 8);
          if (cands.length > 0) {
            insertAtCaret(cands[0].text, false);
            setPinyinBuffer(pinyinBuffer.slice(cands[0].consumedLength));
          } else {
            insertAtCaret(pinyinBuffer, false);
            setPinyinBuffer('');
          }
        } else {
          insertAtCaret(' ', true);
        }
        return;
      }

      if (settings.keyboardLang === 'zh' && pinyinBuffer.length > 0 && /^[1-5]$/.test(key)) {
        e.preventDefault();
        const idx = Number(key) - 1;
        const cands = lookupPinyinCandidates(pinyinBuffer, 8);
        if (cands[idx]) {
          insertAtCaret(cands[idx].text, false);
          setPinyinBuffer(pinyinBuffer.slice(cands[idx].consumedLength));
        }
        return;
      }

      if (key.length === 1) {
        e.preventDefault();
        if (isReplaying) stopReplay(true);
        if (settings.keyboardLang === 'zh' && /^[a-z]$/.test(key)) {
          soundEngine.unlock();
          soundEngine.play('ui', settings.soundProfile, settings.soundVolume * 0.7);
          setPinyinBuffer((b) => (b + key).slice(0, 24));
          setStrikeNonce((n) => n + 1);
        } else {
          if (pinyinBuffer.length > 0) {
            const cands = lookupPinyinCandidates(pinyinBuffer, 4);
            if (cands.length > 0) {
              insertAtCaret(cands[0].text, false);
            }
            setPinyinBuffer('');
          }
          insertAtCaret(key, false);
        }
      }
    };

    window.addEventListener('keydown', handleWindowKeyDown);
    return () => window.removeEventListener('keydown', handleWindowKeyDown);
  }, [
    content.length,
    isReplaying,
    pinyinBuffer,
    settings.keyboardLang,
    settings.soundProfile,
    settings.soundVolume,
    insertAtCaret,
    handleBackspace,
    stopReplay,
    visualLines,
    caretPos.lineIndex,
    caretPos.xPx,
    measureText,
  ]);

  // Sync SVG wide/short flashlight beam AND Three.js 3D SpotLight horizontally with carriage X
  const handleCarriageXChange = useCallback((centerX: number, normX: number) => {
    if (beamLayerRef.current) {
      beamLayerRef.current.style.setProperty('--lamp-x', `${centerX.toFixed(1)}px`);
    }
    setLampNormX((prev) => (Math.abs(prev - normX) > 0.01 ? normX : prev));
  }, []);

  const handleMetricsChange = useCallback((m: PaperStageMetrics) => {
    setStageMetrics(m);
  }, []);

  // Tap/click any line on the 3D curved paper -> raycast onto UV surface and jump caret + align platen there
  const handlePaperClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const targetEl = e.target as HTMLElement | null;
    if (targetEl && (targetEl.closest('.tw-editor-rail-slot') || targetEl.closest('button'))) {
      return;
    }

    setActiveTray(null);
    if (isReplaying) stopReplay(true);
    if (pinyinBuffer.length > 0) {
      setPinyinBuffer('');
    }

    const hit = paper3DRef.current?.hitTestClientPoint(e.clientX, e.clientY);
    if (hit && hit.hit && content.length > 0 && visualLines.length > 0) {
      const lineIndex = resolveClickLineIndex(
        hit.offsetFromActiveBaselinePx + font.fontSizePx * 0.35,
        feedPxRef.current,
        lineHeightPx,
        visualLines.length
      );
      const nextOffset = resolveClickCaretOffset(
        visualLines[lineIndex],
        Math.max(0, hit.localXPx),
        measureText
      );
      setCaretOffset(nextOffset);
      soundEngine.unlock();
      soundEngine.play('ui', settings.soundProfile, settings.soundVolume * 0.65);
      triggerKeyHaptic('light', settings.hapticsEnabled);
    }
  };

  // Toolbar Play button replays ALREADY WRITTEN content (falls back to sample only when empty)
  const toggleReplayTypedContent = () => {
    if (isReplaying) {
      stopReplay(true);
      return;
    }

    const sourceText = content.trim().length > 0 ? content : DEMO_SCRIPT_TEXT;
    replaySnapshotRef.current = sourceText;

    soundEngine.unlock();
    setActiveTray(null);
    setPinyinBuffer('');
    setIsReplaying(true);

    const glyphs = splitGraphemes(sourceText);
    let idx = 0;
    let built = '';
    onChangeContent('');
    setCaretOffset(0);

    const step = () => {
      if (idx >= glyphs.length) {
        replaySnapshotRef.current = null;
        setIsReplaying(false);
        replayTimerRef.current = null;
        return;
      }
      const ch = glyphs[idx];
      idx += 1;
      built += ch;
      const nextPos = built.length;
      const nextLines = layoutVisualLines(built, textColWidth, measureText);
      const nextCaret = resolveCaretPosition(nextLines, nextPos, measureText);

      onChangeContent(built);
      setCaretOffset(nextPos);

      if (ch === '\n') {
        fireMechanicalFeedback('return', nextCaret.lineIndex);
      } else if (ch === ' ') {
        fireMechanicalFeedback('space', nextCaret.lineIndex);
      } else {
        fireMechanicalFeedback('char', nextCaret.lineIndex);
      }

      const delay = ch === '\n' ? 360 : ch === ' ' ? 95 : 75 + Math.round(Math.random() * 55);
      replayTimerRef.current = window.setTimeout(step, delay);
    };

    replayTimerRef.current = window.setTimeout(step, 160);
  };

  const toggleNightLamp = () => {
    soundEngine.unlock();
    soundEngine.play('lamp', settings.soundProfile, settings.soundVolume);
    triggerKeyHaptic('medium', settings.hapticsEnabled);
    const turningOn = !settings.nightLamp;
    if (turningOn) {
      setLampIgniteKey((k) => k + 1);
    }
    onUpdateSettings({ nightLamp: turningOn });
  };

  const toggleTray = (tray: ActiveTray) => {
    soundEngine.unlock();
    soundEngine.play('ui', settings.soundProfile, settings.soundVolume);
    setActiveTray((curr) => (curr === tray ? null : tray));
  };

  const isEmpty = displayContent.length === 0;
  const nightLamp = settings.nightLamp;
  const activeInk = getInkById(settings.inkId);

  return (
    <div
      className={`tw-editor-shell ${nightLamp ? 'tw-editor-night' : ''}`}
      data-testid="editor-view"
      data-night-lamp={nightLamp ? 'on' : 'off'}
      data-paper-texture={paper.texture}
      data-ink={settings.inkId}
    >
      {/* Top dark bezel row: Back button on left, top-right kept CLEAR for Xiaohongshu mini-app capsule! */}
      <header className="tw-editor-topbar">
        <button
          type="button"
          className="tw-topbar-icon-btn"
          onClick={() => {
            if (isReplaying) stopReplay(true);
            onBackHome();
          }}
          aria-label="保存并返回首页"
        >
          <ArrowLeft size={20} strokeWidth={1.9} />
        </button>

        <div className="tw-capsule-safe-spacer" aria-hidden="true" />
      </header>

      {/* Dedicated Lower Sub-Bar for Char Counter + Share/Live Export */}
      <div className="tw-editor-subbar" data-testid="editor-subbar">
        <span className="tw-char-counter" data-testid="char-counter">
          {formatCharCounter(content, MAX_CHAR_LIMIT)}
        </span>
        <button
          type="button"
          className="tw-subbar-share-btn"
          onClick={() => {
            if (isReplaying) stopReplay(true);
            onOpenExport();
          }}
          aria-label="导出图文或 Live 打字动画"
          data-testid="export-btn"
        >
          <Share size={14} strokeWidth={2} />
          <span>导出 / Live</span>
        </button>
      </div>

      {/* Real Three.js 3D Z-Axis Curved Paper Stage with Fused Ink & Platen-Locked Baseline */}
      <div
        className={`tw-paper-stage-3d ${nightLamp ? 'tw-paper-stage-night' : ''}`}
        style={{
          color: nightLamp ? '#181217' : activeInk.color,
        }}
        onClick={handlePaperClick}
        data-testid="paper-stage-3d"
      >
        {/* Accessible mirror of typed content + caret & inline IME state */}
        <div
          className="tw-sr-only"
          data-testid="paper-text-mirror"
          data-caret-offset={caretOffset}
          data-caret-line={displayCaretPos.lineIndex}
          data-total-lines={displayVisualLines.length}
          data-composing={composingDisplay}
        >
          {content}
        </div>

        <Paper3DCanvas
          ref={paper3DRef}
          paper={paper}
          font={font}
          inkId={settings.inkId}
          nightLamp={nightLamp}
          visualLines={displayVisualLines}
          isEmpty={isEmpty}
          promptText={FIRST_LINE_PROMPTS[promptIndex]}
          caretLineIndex={displayCaretPos.lineIndex}
          caretXPx={displayCaretPos.xPx}
          caretVisible={caretVisible}
          composingRange={composingRange}
          feedPx={feedPx}
          lineHeightPx={lineHeightPx}
          lampNormX={lampNormX}
          paperJolt={paperJolt}
          measureText={measureText}
          onMetricsChange={handleMetricsChange}
        />

        {/* Wider, Shorter Volumetric Night Lamp Flashlight Cone + Turn-On Ignition */}
        <div
          ref={beamLayerRef}
          className={`tw-flashlight-stage ${nightLamp ? 'tw-flashlight-on' : ''}`}
          aria-hidden="true"
          data-testid="night-lamp-beam"
        >
          <div
            key={lampIgniteKey}
            className={`tw-flashlight-rig ${nightLamp ? 'tw-flashlight-ignite' : ''}`}
          >
            <svg
              className="tw-flashlight-svg"
              viewBox="0 0 540 290"
              preserveAspectRatio="none"
            >
              <defs>
                <filter id="twBeamBlurWide" x="-25%" y="-25%" width="150%" height="150%">
                  <feGaussianBlur stdDeviation="20" />
                </filter>
                <filter id="twBeamBlurCore" x="-25%" y="-25%" width="150%" height="150%">
                  <feGaussianBlur stdDeviation="10" />
                </filter>
                <linearGradient id="twBeamGradOuter" x1="50%" y1="100%" x2="50%" y2="0%">
                  <stop offset="0%" stopColor="#fde3d6" stopOpacity="0.96" />
                  <stop offset="35%" stopColor="#ecc6b8" stopOpacity="0.72" />
                  <stop offset="72%" stopColor="#b59092" stopOpacity="0.26" />
                  <stop offset="100%" stopColor="#4c3b45" stopOpacity="0" />
                </linearGradient>
                <linearGradient id="twBeamGradCore" x1="50%" y1="100%" x2="50%" y2="0%">
                  <stop offset="0%" stopColor="#fff5ec" stopOpacity="0.98" />
                  <stop offset="42%" stopColor="#f6d5c4" stopOpacity="0.68" />
                  <stop offset="82%" stopColor="#cda7a0" stopOpacity="0.14" />
                  <stop offset="100%" stopColor="#cda7a0" stopOpacity="0" />
                </linearGradient>
              </defs>

              <polygon
                points="244,284 18,18 522,18 296,284"
                fill="url(#twBeamGradOuter)"
                filter="url(#twBeamBlurWide)"
              />

              <polygon
                points="250,284 108,34 432,34 290,284"
                fill="url(#twBeamGradCore)"
                filter="url(#twBeamBlurCore)"
              />

              <ellipse
                cx="270"
                cy="276"
                rx="54"
                ry="22"
                fill="#fff6ee"
                opacity="0.86"
                filter="url(#twBeamBlurCore)"
              />
            </svg>
          </div>
          <div className="tw-lamp-vignette" />
        </div>

        <div className="tw-paper-writing-area" />

        {/* Glazed Ceramic Carriage + Flush Slot & Glass T-Striker */}
        <div className="tw-editor-rail-slot">
          <TypewriterRail
            paper={paper}
            inkId={settings.inkId}
            nightLamp={nightLamp}
            caretXPx={displayCaretPos.xPx}
            textPaddingLeftPx={stageMetrics.sheetLeftPx + stageMetrics.textPadXPx}
            strikeNonce={strikeNonce}
            onCarriageXChange={handleCarriageXChange}
          />
        </div>

        <div className="tw-paper-lower-apron" aria-hidden="true" />
      </div>

      {/* Inline Floating Trays (Ink Ribbon / Fonts / Inline Emoji / Paper Texture / Sound) */}
      {activeTray !== null && (
        <div
          className={`tw-inline-tray ${nightLamp ? 'tw-inline-tray-night' : ''}`}
          style={{
            backgroundColor: nightLamp ? '#201b22' : paper.toolbarBg,
            color: nightLamp ? '#f2e6ec' : paper.paperInk,
          }}
          role="region"
          aria-label="打字机快捷设置面板"
        >
          {activeTray === 'ink' && (
            <div className="tw-tray-chips">
              {INK_OPTIONS.map((ink) => {
                const active = ink.id === settings.inkId;
                const swatchBg = ink.isRainbow ? RAINBOW_SWATCH_BG : ink.color;
                return (
                  <button
                    key={ink.id}
                    type="button"
                    className={`tw-tray-chip ${active ? 'tw-tray-chip-active' : ''}`}
                    onClick={() => {
                      onUpdateSettings({ inkId: ink.id as InkColorId });
                      soundEngine.play('ui', settings.soundProfile, settings.soundVolume);
                    }}
                  >
                    <span
                      className="tw-mini-swatch"
                      style={{ background: swatchBg }}
                      aria-hidden="true"
                    />
                    {ink.name}
                  </button>
                );
              })}
            </div>
          )}

          {activeTray === 'fonts' && (
            <div className="tw-tray-chips">
              {FONT_OPTIONS.map((f) => {
                const active = f.id === settings.fontId;
                return (
                  <button
                    key={f.id}
                    type="button"
                    className={`tw-tray-chip ${active ? 'tw-tray-chip-active' : ''}`}
                    style={{ fontFamily: f.family }}
                    onClick={() => {
                      onUpdateSettings({ fontId: f.id });
                      soundEngine.play('ui', settings.soundProfile, settings.soundVolume);
                    }}
                  >
                    {f.nativeName}
                  </button>
                );
              })}
            </div>
          )}

          {activeTray === 'emoji' && (
            <div className="tw-tray-chips">
              {INLINE_EMOJIS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="tw-tray-emoji-btn"
                  onClick={() => {
                    if (isReplaying) stopReplay(true);
                    insertAtCaret(item.emoji, false);
                  }}
                  aria-label={`输入 Emoji ${item.name}`}
                  title={item.name}
                  data-testid={`inline-emoji-${item.id}`}
                >
                  <span className="tw-tray-emoji-glyph">{item.emoji}</span>
                </button>
              ))}
            </div>
          )}

          {activeTray === 'paper' && (
            <div className="tw-tray-chips">
              {PAPER_THEMES.map((pt) => {
                const active = pt.id === settings.paperId;
                return (
                  <button
                    key={pt.id}
                    type="button"
                    className={`tw-tray-chip ${active ? 'tw-tray-chip-active' : ''}`}
                    onClick={() => {
                      onUpdateSettings({ paperId: pt.id as PaperThemeId });
                      soundEngine.play('ui', settings.soundProfile, settings.soundVolume);
                    }}
                  >
                    <span
                      className="tw-mini-swatch"
                      style={{ background: pt.paperBg }}
                      aria-hidden="true"
                    />
                    {pt.name}
                  </button>
                );
              })}
            </div>
          )}

          {activeTray === 'sound' && (
            <div className="tw-tray-chips">
              {SOUND_PROFILES.map((sp) => {
                const active = sp.id === settings.soundProfile;
                return (
                  <button
                    key={sp.id}
                    type="button"
                    className={`tw-tray-chip ${active ? 'tw-tray-chip-active' : ''}`}
                    onClick={() => {
                      onUpdateSettings({ soundProfile: sp.id as SoundProfileId });
                      soundEngine.unlock();
                      soundEngine.play('char', sp.id, settings.soundVolume);
                    }}
                  >
                    {sp.name}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Accessory Toolbar directly above the Mechanical Keyboard */}
      <div
        className={`tw-accessory-bar ${nightLamp ? 'tw-accessory-bar-night' : ''}`}
        style={{
          backgroundColor: nightLamp ? '#161318' : paper.keyboardBg,
          color: nightLamp ? '#d9ced6' : '#3a363c',
        }}
        role="toolbar"
        aria-label="打字机工具栏"
      >
        <button
          type="button"
          className={`tw-tool-btn ${activeTray === 'ink' ? 'tw-tool-btn-active' : ''}`}
          onClick={() => toggleTray('ink')}
          aria-label="切换打字机油墨颜色"
          data-testid="ink-picker-btn"
        >
          <span
            className="tw-tool-ink-badge"
            style={{
              background: activeInk.isRainbow ? RAINBOW_SWATCH_BG : activeInk.color,
            }}
          >
            <Droplet size={11} color="#ffffff" strokeWidth={2.4} />
          </span>
        </button>

        <button
          type="button"
          className={`tw-tool-btn ${activeTray === 'fonts' ? 'tw-tool-btn-active' : ''}`}
          onClick={() => toggleTray('fonts')}
          aria-label="切换中英文字体"
          data-testid="font-picker-btn"
        >
          <Type size={17} />
        </button>

        <button
          type="button"
          className={`tw-tool-btn ${activeTray === 'emoji' ? 'tw-tool-btn-active' : ''}`}
          onClick={() => toggleTray('emoji')}
          aria-label="输入随行 Emoji 表情"
          data-testid="emoji-picker-btn"
        >
          <Smile size={17} />
        </button>

        <button
          type="button"
          className={`tw-tool-btn ${activeTray === 'paper' ? 'tw-tool-btn-active' : ''}`}
          onClick={() => toggleTray('paper')}
          aria-label="切换纸张材质"
        >
          <Palette size={17} />
        </button>

        <button
          type="button"
          className={`tw-tool-btn ${activeTray === 'sound' ? 'tw-tool-btn-active' : ''}`}
          onClick={() => toggleTray('sound')}
          aria-label="切换机械打字音效"
        >
          {settings.soundProfile === 'silent' ? <VolumeX size={17} /> : <Volume2 size={17} />}
        </button>

        <button
          type="button"
          className={`tw-tool-btn ${isReplaying ? 'tw-tool-btn-active' : ''}`}
          onClick={toggleReplayTypedContent}
          aria-label={isReplaying ? '停止回放已写内容' : '回放已写内容打字过程'}
          data-testid="demo-type-btn"
        >
          {isReplaying ? <Square size={15} /> : <Play size={16} />}
        </button>

        <button
          type="button"
          className={`tw-tool-btn tw-lamp-toggle-btn ${nightLamp ? 'tw-lamp-toggle-active' : ''}`}
          onClick={toggleNightLamp}
          aria-label={nightLamp ? '关闭暗夜台灯模式' : '开启暗夜台灯模式'}
          aria-pressed={nightLamp}
          data-testid="night-lamp-btn"
        >
          <LampDesk size={18} />
        </button>
      </div>

      {/* Mechanical Vintage Typewriter Keyboard + Built-in Chinese Pinyin IME */}
      <TactileKeyboard
        paper={paper}
        nightLamp={nightLamp}
        lang={settings.keyboardLang}
        pinyinBuffer={pinyinBuffer}
        activePhysicalKey={activePhysicalKey}
        onToggleLang={() => {
          soundEngine.play('ui', settings.soundProfile, settings.soundVolume);
          if (pinyinBuffer) setPinyinBuffer('');
          onUpdateSettings({
            keyboardLang: settings.keyboardLang === 'zh' ? 'en' : 'zh',
          });
        }}
        onPinyinChange={(next) => {
          soundEngine.unlock();
          if (next.length > pinyinBuffer.length) {
            soundEngine.play('ui', settings.soundProfile, settings.soundVolume * 0.72);
            triggerKeyHaptic('light', settings.hapticsEnabled);
            setStrikeNonce((n) => n + 1);
          }
          setPinyinBuffer(next);
        }}
        onInsertText={(txt, isSp) => {
          if (isReplaying) stopReplay(true);
          insertAtCaret(txt, isSp);
        }}
        onBackspace={() => {
          if (isReplaying) stopReplay(true);
          handleBackspace();
        }}
        onReturn={() => {
          if (isReplaying) stopReplay(true);
          insertAtCaret('\n', false);
        }}
      />
    </div>
  );
};
