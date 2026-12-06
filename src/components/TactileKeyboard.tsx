import React, { useMemo, useState } from 'react';
import { ArrowUp, CornerDownLeft, Delete } from 'lucide-react';
import type { PaperTheme } from '../types/typewriter';
import {
  QUICK_CN_PUNCTUATION,
  formatPinyinDisplay,
  lookupPinyinCandidates,
} from '../utils/pinyinEngine';

interface TactileKeyboardProps {
  paper: PaperTheme;
  nightLamp: boolean;
  lang: 'zh' | 'en';
  pinyinBuffer: string;
  activePhysicalKey: string | null;
  onToggleLang: () => void;
  onPinyinChange: (nextBuffer: string) => void;
  onInsertText: (text: string, isSpace?: boolean) => void;
  onBackspace: () => void;
  onReturn: () => void;
}

const ALPHA_ROW_1 = ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'];
const ALPHA_ROW_2 = ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'];
const ALPHA_ROW_3 = ['z', 'x', 'c', 'v', 'b', 'n', 'm'];

const NUM_ROW_1 = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];
const NUM_ROW_2 = ['，', '。', '？', '！', '、', '“', '”', '(', ')'];
const NUM_ROW_3 = ['.', ',', ':', ';', '-', '!', '?'];

// Horizontal centers (%) of the 10 exposed mechanical steel key-lever rods behind Row 1
const TOP_LEVER_POSITIONS = [5, 15, 25, 35, 45, 55, 65, 75, 85, 95];

export const TactileKeyboard: React.FC<TactileKeyboardProps> = ({
  paper,
  nightLamp,
  lang,
  pinyinBuffer,
  activePhysicalKey,
  onToggleLang,
  onPinyinChange,
  onInsertText,
  onBackspace,
  onReturn,
}) => {
  const [shifted, setShifted] = useState(false);
  const [symbolMode, setSymbolMode] = useState(false);
  const [pressedKey, setPressedKey] = useState<string | null>(null);

  const candidates = useMemo(
    () => (lang === 'zh' && pinyinBuffer ? lookupPinyinCandidates(pinyinBuffer, 18) : []),
    [lang, pinyinBuffer]
  );

  const displayPinyin = useMemo(
    () => formatPinyinDisplay(pinyinBuffer),
    [pinyinBuffer]
  );

  const triggerVisualPress = (id: string) => {
    setPressedKey(id);
    window.setTimeout(() => {
      setPressedKey((curr) => (curr === id ? null : curr));
    }, 115);
  };

  const handleSelectCandidate = (text: string, consumedLength: number) => {
    onInsertText(text, false);
    const remaining = pinyinBuffer.slice(consumedLength);
    onPinyinChange(remaining);
  };

  const handleCharTap = (raw: string) => {
    triggerVisualPress(raw);

    if (!symbolMode && lang === 'zh' && !shifted && /^[a-z]$/.test(raw)) {
      onPinyinChange((pinyinBuffer + raw).slice(0, 24));
      return;
    }

    if (pinyinBuffer) {
      if (candidates.length > 0) {
        onInsertText(candidates[0].text, false);
      }
      onPinyinChange('');
    }

    const out = !symbolMode && shifted ? raw.toUpperCase() : raw;
    onInsertText(out, false);
    if (shifted) {
      setShifted(false);
    }
  };

  const handleBackspaceTap = () => {
    triggerVisualPress('Backspace');
    if (pinyinBuffer.length > 0) {
      onPinyinChange(pinyinBuffer.slice(0, -1));
      return;
    }
    onBackspace();
  };

  const handleSpaceTap = () => {
    triggerVisualPress(' ');
    if (lang === 'zh' && pinyinBuffer.length > 0) {
      if (candidates.length > 0) {
        handleSelectCandidate(candidates[0].text, candidates[0].consumedLength);
      } else {
        onInsertText(pinyinBuffer, false);
        onPinyinChange('');
      }
      return;
    }
    onInsertText(' ', true);
  };

  const handleReturnTap = () => {
    triggerVisualPress('Enter');
    if (lang === 'zh' && pinyinBuffer.length > 0) {
      onInsertText(pinyinBuffer, false);
      onPinyinChange('');
      return;
    }
    onReturn();
  };

  const isKeyDown = (k: string): boolean => {
    if (pressedKey === k) return true;
    if (!activePhysicalKey) return false;
    return activePhysicalKey.toLowerCase() === k.toLowerCase();
  };

  const row1 = symbolMode ? NUM_ROW_1 : ALPHA_ROW_1;
  const row2 = symbolMode ? NUM_ROW_2 : ALPHA_ROW_2;
  const row3 = symbolMode ? NUM_ROW_3 : ALPHA_ROW_3;

  return (
    <div
      className={`tw-mech-kb ${nightLamp ? 'tw-mech-kb-night' : ''}`}
      data-testid="tactile-keyboard"
      style={{
        backgroundColor: nightLamp ? '#161318' : paper.keyboardBg,
      }}
      role="group"
      aria-label="1:1 复古机械打字机拟物键盘"
    >
      {/* Floating minimal Pinyin IME Strip (zero heavy system border) */}
      {lang === 'zh' && (
        <div
          className={`tw-ime-bar ${nightLamp ? 'tw-ime-bar-night' : ''}`}
          data-testid="pinyin-ime-bar"
        >
          {pinyinBuffer ? (
            <>
              <span className="tw-ime-pinyin-tag" data-testid="pinyin-buffer">
                {displayPinyin}
              </span>
              <div className="tw-ime-candidates" role="listbox" aria-label="中文候选词">
                {candidates.length > 0 ? (
                  candidates.map((cand, idx) => (
                    <button
                      key={`${cand.text}-${idx}`}
                      type="button"
                      className={`tw-ime-cand-btn ${idx === 0 ? 'tw-ime-cand-first' : ''}`}
                      onPointerDown={(e) => {
                        e.preventDefault();
                        handleSelectCandidate(cand.text, cand.consumedLength);
                      }}
                    >
                      {idx < 5 && <span className="tw-ime-cand-num">{idx + 1}</span>}
                      <span>{cand.text}</span>
                    </button>
                  ))
                ) : (
                  <button
                    type="button"
                    className="tw-ime-cand-btn"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      onInsertText(pinyinBuffer, false);
                      onPinyinChange('');
                    }}
                  >
                    {pinyinBuffer}
                  </button>
                )}
              </div>
            </>
          ) : (
            <div className="tw-ime-punct-row" aria-label="常用中文标点">
              <span className="tw-ime-mode-hint">拼音</span>
              {QUICK_CN_PUNCTUATION.map((p) => (
                <button
                  key={p}
                  type="button"
                  className="tw-ime-punct-btn"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    onInsertText(p, false);
                  }}
                  aria-label={`输入中文标点 ${p}`}
                >
                  {p}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Mechanical Keybed Stage (NO outer system box — exposed steel levers & linkages like Image 2) */}
      <div className="tw-mech-stage">
        {/* Exposed Brushed-Steel Vertical Key-Lever Rods & Spacebar Stabilizers */}
        <div className="tw-mech-levers" aria-hidden="true">
          {TOP_LEVER_POSITIONS.map((pct, idx) => (
            <span
              key={idx}
              className="tw-mech-lever-rod"
              style={{ left: `${pct}%` }}
            >
              <span className="tw-mech-lever-slot" />
            </span>
          ))}
          <span className="tw-mech-space-link tw-mech-space-link-l" />
          <span className="tw-mech-space-link tw-mech-space-link-r" />
        </div>

        {/* Row 1: 10 Dark Charcoal Round Steel-Ringed Keycaps */}
        <div className="tw-vkb-row">
          {row1.map((k) => {
            const label = !symbolMode ? k.toUpperCase() : k;
            const down = isKeyDown(k);
            return (
              <button
                key={k}
                type="button"
                className={`tw-mkey tw-mkey-round ${down ? 'tw-mkey-down' : ''}`}
                onPointerDown={(e) => {
                  e.preventDefault();
                  handleCharTap(k);
                }}
                aria-label={`键帽 ${k}`}
              >
                <span className="tw-mkey-dish">{label}</span>
              </button>
            );
          })}
        </div>

        {/* Row 2: 9 Staggered Dark Charcoal Round Keycaps */}
        <div className="tw-vkb-row tw-vkb-row-inset">
          {row2.map((k) => {
            const label = !symbolMode ? k.toUpperCase() : k;
            const down = isKeyDown(k);
            return (
              <button
                key={k}
                type="button"
                className={`tw-mkey tw-mkey-round ${down ? 'tw-mkey-down' : ''}`}
                onPointerDown={(e) => {
                  e.preventDefault();
                  handleCharTap(k);
                }}
                aria-label={`键帽 ${k}`}
              >
                <span className="tw-mkey-dish">{label}</span>
              </button>
            );
          })}
        </div>

        {/* Row 3: Dark Pill Shift + 7 Round Keycaps + Signature Burgundy Backspace (Image 2 1:1!) */}
        <div className="tw-vkb-row">
          <button
            type="button"
            className={`tw-mkey tw-mkey-pill tw-mkey-mod ${shifted ? 'tw-mkey-toggled' : ''}`}
            onPointerDown={(e) => {
              e.preventDefault();
              if (symbolMode) {
                setSymbolMode(false);
              } else {
                setShifted((v) => !v);
              }
            }}
            aria-label="切换大写"
          >
            <span className="tw-mkey-dish">
              <ArrowUp size={15} strokeWidth={2.2} />
            </span>
          </button>

          {row3.map((k) => {
            const label = !symbolMode ? k.toUpperCase() : k;
            const down = isKeyDown(k);
            return (
              <button
                key={k}
                type="button"
                className={`tw-mkey tw-mkey-round ${down ? 'tw-mkey-down' : ''}`}
                onPointerDown={(e) => {
                  e.preventDefault();
                  handleCharTap(k);
                }}
                aria-label={`键帽 ${k}`}
              >
                <span className="tw-mkey-dish">{label}</span>
              </button>
            );
          })}

          <button
            type="button"
            className={`tw-mkey tw-mkey-pill tw-mkey-mod tw-mkey-crimson ${
              isKeyDown('Backspace') ? 'tw-mkey-down' : ''
            }`}
            onPointerDown={(e) => {
              e.preventDefault();
              handleBackspaceTap();
            }}
            aria-label="退格删除"
          >
            <span className="tw-mkey-dish">
              <Delete size={16} strokeWidth={2} />
            </span>
          </button>
        </div>

        {/* Row 4: 123 + 中/EN Round Key + Matte Charcoal Spacebar + Return */}
        <div className="tw-vkb-row tw-vkb-row-bottom">
          <button
            type="button"
            className="tw-mkey tw-mkey-pill tw-mkey-fn"
            onPointerDown={(e) => {
              e.preventDefault();
              setSymbolMode((v) => !v);
            }}
            aria-label={symbolMode ? '切换字母键' : '切换数字符号键'}
          >
            <span className="tw-mkey-dish">{symbolMode ? 'ABC' : '123'}</span>
          </button>

          <button
            type="button"
            className={`tw-mkey tw-mkey-round tw-mkey-lang ${
              lang === 'zh' ? 'tw-mkey-lang-zh' : ''
            }`}
            onPointerDown={(e) => {
              e.preventDefault();
              if (pinyinBuffer) onPinyinChange('');
              onToggleLang();
            }}
            aria-label={lang === 'zh' ? '切换英文输入' : '切换中文拼音输入'}
            data-testid="kb-lang-toggle"
          >
            <span className="tw-mkey-dish">{lang === 'zh' ? '中' : 'EN'}</span>
          </button>

          <button
            type="button"
            className={`tw-mkey tw-mkey-space ${isKeyDown(' ') ? 'tw-mkey-down' : ''}`}
            onPointerDown={(e) => {
              e.preventDefault();
              handleSpaceTap();
            }}
            aria-label={lang === 'zh' && pinyinBuffer ? '确认首个中文候选词' : '空格键'}
          >
            <span className="tw-mkey-dish tw-mkey-space-dish">
              {lang === 'zh' && pinyinBuffer ? '选词' : ''}
            </span>
          </button>

          <button
            type="button"
            className={`tw-mkey tw-mkey-pill tw-mkey-return ${
              isKeyDown('Enter') ? 'tw-mkey-down' : ''
            }`}
            onPointerDown={(e) => {
              e.preventDefault();
              handleReturnTap();
            }}
            aria-label="换行回滚"
          >
            <span className="tw-mkey-dish">
              <CornerDownLeft size={16} strokeWidth={2.1} />
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
