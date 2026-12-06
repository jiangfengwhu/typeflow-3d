import React, { useState } from 'react';
import { Home, Sliders, Volume2, Sparkles, Check, Droplet } from 'lucide-react';
import type {
  InkColorId,
  PaperTheme,
  PaperThemeId,
  SoundProfileId,
  TypewriterSettings,
} from '../types/typewriter';
import {
  FONT_OPTIONS,
  INK_OPTIONS,
  PAPER_THEMES,
  RAINBOW_RIBBON_COLORS,
  SOUND_PROFILES,
  getFontById,
  getInkById,
} from '../utils/typewriterConfig';
import { soundEngine } from '../utils/soundEngine';
import { getLitPaperTileDataUrl } from '../utils/paperTexture';
import { triggerKeyHaptic } from '../utils/xhsBridge';

interface StudioViewProps {
  paper: PaperTheme;
  settings: TypewriterSettings;
  onUpdateSettings: (patch: Partial<TypewriterSettings>) => void;
  onNavigateHome: () => void;
  onStartWriting: () => void;
}

const RAINBOW_SWATCH_BG =
  'linear-gradient(135deg, #e05a6d 0%, #e5a93c 28%, #3ea68c 54%, #3b6fb8 78%, #9c52b8 100%)';

export const StudioView: React.FC<StudioViewProps> = ({
  paper,
  settings,
  onUpdateSettings,
  onNavigateHome,
  onStartWriting,
}) => {
  const [fontTab, setFontTab] = useState<'all' | 'zh' | 'en'>('all');
  const [testDown, setTestDown] = useState(false);

  const activeFont = getFontById(settings.fontId);
  const activeInk = getInkById(settings.inkId);
  const filteredFonts = FONT_OPTIONS.filter((f) =>
    fontTab === 'all' ? true : f.category === fontTab
  );

  const handleTestKey = () => {
    setTestDown(true);
    soundEngine.unlock();
    soundEngine.play('char', settings.soundProfile, settings.soundVolume);
    triggerKeyHaptic('medium', settings.hapticsEnabled);
    window.setTimeout(() => setTestDown(false), 120);
  };

  const tileUrl = getLitPaperTileDataUrl(paper);

  return (
    <div
      className={`tw-studio-sheet tw-paper-tex-${paper.texture}`}
      data-testid="studio-view"
      style={{
        backgroundColor: paper.paperBg,
        color: paper.paperInk,
      }}
    >
      <div
        className="tw-paper-synced-tex"
        style={{ backgroundImage: tileUrl ? `url("${tileUrl}")` : undefined }}
        aria-hidden="true"
      />
      <div className="tw-paper-lighting-wash" aria-hidden="true" />

      <header className="tw-studio-header">
        <div>
          <h1 className="tw-studio-title">Studio</h1>
          <p className="tw-studio-sub" style={{ color: paper.paperMuted }}>
            油墨色带 · 纸张材质 · 字体与声效工坊
          </p>
        </div>
        <button
          type="button"
          className="tw-studio-write-btn"
          onClick={onStartWriting}
        >
          去打字
        </button>
      </header>

      <div className="tw-studio-scroll">
        {/* Ink Ribbon Color Selector (including Rainbow mode) */}
        <section className="tw-studio-section">
          <h2 className="tw-studio-label">
            <Droplet size={14} className="tw-inline-icon" /> 油墨色带 ({activeInk.name})
          </h2>
          <div className="tw-ink-swatches">
            {INK_OPTIONS.map((ink) => {
              const selected = ink.id === settings.inkId;
              return (
                <button
                  key={ink.id}
                  type="button"
                  className={`tw-ink-swatch-btn ${selected ? 'tw-ink-swatch-active' : ''}`}
                  onClick={() => {
                    onUpdateSettings({ inkId: ink.id as InkColorId });
                    soundEngine.play('ui', settings.soundProfile, settings.soundVolume);
                  }}
                >
                  <span
                    className="tw-ink-swatch-dot"
                    style={{
                      background: ink.isRainbow ? RAINBOW_SWATCH_BG : ink.color,
                    }}
                    aria-hidden="true"
                  />
                  <span className="tw-ink-swatch-name">{ink.name}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Live typography preview tinted with active ink */}
        <section className="tw-studio-section">
          <div className="tw-studio-section-head">
            <h2 className="tw-studio-label">中英文字体库 ({FONT_OPTIONS.length} 款内置)</h2>
            <div className="tw-segmented" role="tablist" aria-label="字体分类筛选">
              <button
                type="button"
                role="tab"
                aria-selected={fontTab === 'all'}
                className={`tw-seg-btn ${fontTab === 'all' ? 'tw-seg-active' : ''}`}
                onClick={() => setFontTab('all')}
              >
                全部
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={fontTab === 'zh'}
                className={`tw-seg-btn ${fontTab === 'zh' ? 'tw-seg-active' : ''}`}
                onClick={() => setFontTab('zh')}
              >
                中文
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={fontTab === 'en'}
                className={`tw-seg-btn ${fontTab === 'en' ? 'tw-seg-active' : ''}`}
                onClick={() => setFontTab('en')}
              >
                English
              </button>
            </div>
          </div>

          <div
            className="tw-font-specimen"
            style={{
              fontFamily: activeFont.family,
              letterSpacing: activeFont.letterSpacing,
              fontWeight: activeFont.fontWeight,
              color: activeInk.color,
            }}
          >
            {activeInk.isRainbow
              ? Array.from(activeFont.previewText).map((ch, idx) => (
                  <span
                    key={idx}
                    style={{
                      color: RAINBOW_RIBBON_COLORS[idx % RAINBOW_RIBBON_COLORS.length],
                    }}
                  >
                    {ch}
                  </span>
                ))
              : activeFont.previewText}
          </div>

          <div className="tw-font-grid">
            {filteredFonts.map((font) => {
              const selected = font.id === settings.fontId;
              return (
                <button
                  key={font.id}
                  type="button"
                  className={`tw-font-card ${selected ? 'tw-font-card-active' : ''}`}
                  onClick={() => {
                    onUpdateSettings({ fontId: font.id });
                    soundEngine.play('ui', settings.soundProfile, settings.soundVolume);
                  }}
                >
                  <span className="tw-font-card-top">
                    <span
                      className="tw-font-card-sample"
                      style={{ fontFamily: font.family, fontWeight: font.fontWeight }}
                    >
                      {font.nativeName}
                    </span>
                    {selected && <Check size={14} />}
                  </span>
                  <span className="tw-font-card-en" style={{ color: paper.paperMuted }}>
                    {font.name} · {font.category === 'zh' ? '中文' : 'EN'}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Paper Stock Selector with tactile texture descriptions */}
        <section className="tw-studio-section">
          <h2 className="tw-studio-label">纸张材质 ({paper.textureLabel})</h2>
          <div className="tw-paper-swatches">
            {PAPER_THEMES.map((theme) => {
              const selected = theme.id === settings.paperId;
              return (
                <button
                  key={theme.id}
                  type="button"
                  className={`tw-paper-swatch-btn ${selected ? 'tw-paper-swatch-active' : ''}`}
                  onClick={() => {
                    onUpdateSettings({ paperId: theme.id as PaperThemeId });
                    soundEngine.play('ui', settings.soundProfile, settings.soundVolume);
                  }}
                >
                  <span
                    className={`tw-paper-swatch-chip tw-swatch-tex-${theme.texture}`}
                    style={{ background: theme.paperGradient }}
                    aria-hidden="true"
                  />
                  <span className="tw-paper-swatch-name">{theme.name}</span>
                  <span className="tw-paper-swatch-sub" style={{ color: paper.paperMuted }}>
                    {theme.textureLabel.slice(0, 4)}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Mechanical Sound Profiles + Interactive Test Key */}
        <section className="tw-studio-section">
          <div className="tw-studio-section-head">
            <h2 className="tw-studio-label">
              <Volume2 size={14} className="tw-inline-icon" /> 机械音效
            </h2>
            <button
              type="button"
              className={`tw-test-keycap ${testDown ? 'tw-test-keycap-down' : ''}`}
              onPointerDown={(e) => {
                e.preventDefault();
                handleTestKey();
              }}
            >
              试敲一下
            </button>
          </div>

          <div className="tw-sound-list">
            {SOUND_PROFILES.map((prof) => {
              const selected = prof.id === settings.soundProfile;
              return (
                <button
                  key={prof.id}
                  type="button"
                  className={`tw-sound-row ${selected ? 'tw-sound-row-active' : ''}`}
                  onClick={() => {
                    onUpdateSettings({ soundProfile: prof.id as SoundProfileId });
                    soundEngine.unlock();
                    soundEngine.play('char', prof.id, settings.soundVolume);
                  }}
                >
                  <div className="tw-sound-row-text">
                    <span className="tw-sound-name">{prof.name}</span>
                    <span className="tw-sound-desc" style={{ color: paper.paperMuted }}>
                      {prof.description}
                    </span>
                  </div>
                  {selected && <Check size={15} />}
                </button>
              );
            })}
          </div>

          <label className="tw-slider-row">
            <span className="tw-slider-label">音量强度</span>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(settings.soundVolume * 100)}
              onChange={(e) =>
                onUpdateSettings({ soundVolume: Number(e.target.value) / 100 })
              }
              className="tw-range-input"
              aria-label="打字音效音量"
            />
            <span className="tw-slider-val">{Math.round(settings.soundVolume * 100)}%</span>
          </label>
        </section>

        {/* Tactile Feel Preferences */}
        <section className="tw-studio-section tw-studio-section-last">
          <h2 className="tw-studio-label">
            <Sparkles size={14} className="tw-inline-icon" /> 拟物细节
          </h2>

          <div className="tw-toggle-list">
            <button
              type="button"
              className="tw-toggle-row"
              onClick={() => onUpdateSettings({ hapticsEnabled: !settings.hapticsEnabled })}
              aria-pressed={settings.hapticsEnabled}
            >
              <div>
                <div className="tw-toggle-title">真机微震动反馈</div>
                <div className="tw-toggle-sub" style={{ color: paper.paperMuted }}>
                  敲击与换行时触发机械震感（小红书客户端支持）
                </div>
              </div>
              <span className={`tw-switch ${settings.hapticsEnabled ? 'tw-switch-on' : ''}`}>
                <span className="tw-switch-knob" />
              </span>
            </button>
          </div>
        </section>
      </div>

      {/* Bottom 2-tab bar seamlessly matching the textured paper sheet */}
      <nav
        className="tw-bottom-nav"
        aria-label="主导航"
      >
        <button
          type="button"
          className="tw-nav-tab"
          style={{ color: paper.paperMuted }}
          onClick={onNavigateHome}
          aria-label="返回 Home 首页"
        >
          <Home size={19} strokeWidth={1.7} />
          <span>Home</span>
        </button>

        <button
          type="button"
          className="tw-nav-tab tw-nav-tab-active"
          style={{ color: paper.paperInk }}
          aria-current="page"
        >
          <Sliders size={19} strokeWidth={1.9} />
          <span>Studio</span>
        </button>
      </nav>
    </div>
  );
};
