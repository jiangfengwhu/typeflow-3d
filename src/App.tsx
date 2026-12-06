import React, { useCallback, useEffect, useState } from 'react';
import {
  LampDesk,
  Plus,
  Sliders,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  InkColorId,
  PaperThemeId,
  ScreenView,
  SoundProfileId,
  TypewriterNote,
  TypewriterSettings,
} from './types/typewriter';
import {
  DEFAULT_SETTINGS,
  FONT_OPTIONS,
  INK_OPTIONS,
  PAPER_THEMES,
  SOUND_PROFILES,
  getFontById,
  getPaperById,
} from './utils/typewriterConfig';
import {
  formatCharCounter,
  getNoteHeadline,
  upsertNote,
} from './utils/typewriterEngine';
import {
  loadPersistedState,
  savePersistedState,
} from './utils/xhsBridge';
import { soundEngine } from './utils/soundEngine';
import { HomeView } from './components/HomeView';
import { EditorView } from './components/EditorView';
import { StudioView } from './components/StudioView';
import { ExportModal } from './components/ExportModal';

const NOTES_STORAGE_KEY = 'box_typewriter_notes_v3';
const SETTINGS_STORAGE_KEY = 'box_typewriter_settings_v3';
const RAINBOW_SWATCH_BG =
  'linear-gradient(135deg, #e05a6d 0%, #e5a93c 28%, #3ea68c 54%, #3b6fb8 78%, #9c52b8 100%)';

function createBlankNote(settings: TypewriterSettings): TypewriterNote {
  const now = Date.now();
  return {
    id: `note-${now}-${Math.floor(Math.random() * 10000)}`,
    content: '',
    createdAt: now,
    updatedAt: now,
    fontId: settings.fontId,
    paperId: settings.paperId,
    inkId: settings.inkId,
    nightLamp: settings.nightLamp,
  };
}

function getInitialAutostart(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.search.indexOf('autostart=1') !== -1;
}

export default function App() {
  const [settings, setSettings] = useState<TypewriterSettings>(DEFAULT_SETTINGS);
  const [notes, setNotes] = useState<TypewriterNote[]>([]);
  const [screen, setScreen] = useState<ScreenView>(() =>
    getInitialAutostart() ? 'editor' : 'home'
  );
  const [activeNote, setActiveNote] = useState<TypewriterNote>(() =>
    createBlankNote(DEFAULT_SETTINGS)
  );
  const [exportOpen, setExportOpen] = useState<boolean>(false);
  const [hydrated, setHydrated] = useState<boolean>(false);

  // Hydrate persisted notes & settings on mount
  useEffect(() => {
    let active = true;
    async function hydrate() {
      const savedSettings = await loadPersistedState<Partial<TypewriterSettings>>(
        SETTINGS_STORAGE_KEY
      );
      const savedNotes = await loadPersistedState<TypewriterNote[]>(
        NOTES_STORAGE_KEY
      );
      if (!active) return;

      if (savedSettings && typeof savedSettings === 'object') {
        setSettings((prev) => Object.assign({}, prev, savedSettings));
      }
      if (Array.isArray(savedNotes)) {
        setNotes(savedNotes);
      }
      setHydrated(true);
    }
    hydrate();
    return () => {
      active = false;
    };
  }, []);

  // Persist settings after hydration
  useEffect(() => {
    if (!hydrated) return;
    savePersistedState(SETTINGS_STORAGE_KEY, settings);
  }, [settings, hydrated]);

  // Persist notes after hydration
  useEffect(() => {
    if (!hydrated) return;
    savePersistedState(NOTES_STORAGE_KEY, notes);
  }, [notes, hydrated]);

  const activePaper = getPaperById(settings.paperId);
  const activeFont = getFontById(settings.fontId);

  // Dynamically sync browser theme-color, bottom system bar, and root body background with active screen
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const syncedBg =
      screen === 'editor'
        ? settings.nightLamp
          ? '#18141a'
          : activePaper.keyboardBg
        : activePaper.navBg;

    document.documentElement.style.backgroundColor = syncedBg;
    document.body.style.backgroundColor = syncedBg;

    let meta = document.querySelector('meta[name="theme-color"]') as HTMLMetaElement | null;
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'theme-color';
      document.head.appendChild(meta);
    }
    meta.content = syncedBg;
  }, [screen, settings.nightLamp, activePaper.keyboardBg, activePaper.navBg]);

  const handleUpdateSettings = useCallback(
    (patch: Partial<TypewriterSettings>) => {
      setSettings((prev) => Object.assign({}, prev, patch));
    },
    []
  );

  const commitActiveNote = useCallback(
    (draft: TypewriterNote) => {
      if (draft.content.trim().length === 0) {
        return;
      }
      const stamped: TypewriterNote = Object.assign({}, draft, {
        updatedAt: Date.now(),
        fontId: settings.fontId,
        paperId: settings.paperId,
        inkId: settings.inkId,
        nightLamp: settings.nightLamp,
      });
      setNotes((prev) => upsertNote(prev, stamped));
    },
    [settings.fontId, settings.paperId, settings.inkId, settings.nightLamp]
  );

  const handleCreateNote = useCallback(() => {
    soundEngine.unlock();
    soundEngine.play('ui', settings.soundProfile, settings.soundVolume);
    const blank = createBlankNote(settings);
    setActiveNote(blank);
    setScreen('editor');
  }, [settings]);

  const handleOpenNote = useCallback(
    (note: TypewriterNote) => {
      soundEngine.unlock();
      soundEngine.play('ui', settings.soundProfile, settings.soundVolume);
      setActiveNote(Object.assign({}, note));
      setSettings((prev) =>
        Object.assign({}, prev, {
          fontId: note.fontId || prev.fontId,
          paperId: note.paperId || prev.paperId,
          inkId: note.inkId || prev.inkId,
          nightLamp: typeof note.nightLamp === 'boolean' ? note.nightLamp : prev.nightLamp,
        })
      );
      setScreen('editor');
    },
    [settings.soundProfile, settings.soundVolume]
  );

  const handleDeleteNote = useCallback(
    (noteId: string) => {
      soundEngine.play('ui', settings.soundProfile, settings.soundVolume);
      setNotes((prev) => prev.filter((n) => n.id !== noteId));
      if (activeNote.id === noteId) {
        setActiveNote(createBlankNote(settings));
      }
    },
    [activeNote.id, settings]
  );

  const handleContentChange = useCallback(
    (nextContent: string) => {
      setActiveNote((prev) => {
        const updated: TypewriterNote = Object.assign({}, prev, {
          content: nextContent,
          updatedAt: Date.now(),
          fontId: settings.fontId,
          paperId: settings.paperId,
          inkId: settings.inkId,
          nightLamp: settings.nightLamp,
        });
        if (nextContent.trim().length > 0) {
          setNotes((list) => upsertNote(list, updated));
        }
        return updated;
      });
    },
    [settings.fontId, settings.paperId, settings.inkId, settings.nightLamp]
  );

  const handleBackHome = useCallback(() => {
    commitActiveNote(activeNote);
    soundEngine.play('ui', settings.soundProfile, settings.soundVolume);
    setScreen('home');
  }, [activeNote, commitActiveNote, settings.soundProfile, settings.soundVolume]);

  return (
    <div className={`tw-app-viewport ${settings.nightLamp && screen === 'editor' ? 'tw-viewport-night' : ''}`}>
      {/* Desktop Studio Sidebar (hidden on mobile / XHS mini-tool WebView so mobile is 100% 1:1 edge-to-edge) */}
      <aside className="tw-desktop-sidebar" aria-label="桌面写作工坊侧栏">
        <div className="tw-desk-brand-block">
          <div className="tw-desk-logo">BŌX</div>
          <p className="tw-desk-tagline">机械打字机灵感便签</p>
        </div>

        <button
          type="button"
          className="tw-desk-new-btn"
          onClick={handleCreateNote}
        >
          <Plus size={16} />
          <span>新建空白纸笺</span>
        </button>

        {/* Quick Night Lamp + Sound toggles */}
        <div className="tw-desk-quick-row">
          <button
            type="button"
            className={`tw-desk-chip-btn ${settings.nightLamp ? 'tw-desk-chip-active' : ''}`}
            onClick={() => {
              soundEngine.unlock();
              soundEngine.play('lamp', settings.soundProfile, settings.soundVolume);
              handleUpdateSettings({ nightLamp: !settings.nightLamp });
            }}
          >
            <LampDesk size={15} />
            <span>{settings.nightLamp ? '暗夜台灯开' : '暗夜台灯'}</span>
          </button>

          <button
            type="button"
            className={`tw-desk-chip-btn ${settings.soundProfile !== 'silent' ? 'tw-desk-chip-active' : ''}`}
            onClick={() => {
              const nextProfile: SoundProfileId =
                settings.soundProfile === 'silent' ? 'typewriter' : 'silent';
              handleUpdateSettings({ soundProfile: nextProfile });
              if (nextProfile !== 'silent') {
                soundEngine.unlock();
                soundEngine.play('char', nextProfile, settings.soundVolume);
              }
            }}
          >
            {settings.soundProfile === 'silent' ? <VolumeX size={15} /> : <Volume2 size={15} />}
            <span>{settings.soundProfile === 'silent' ? '已静音' : '打字音效'}</span>
          </button>
        </div>

        {/* Quick Ink Ribbon Swatches */}
        <div className="tw-desk-group">
          <div className="tw-desk-group-label">油墨色带（同步滑块）</div>
          <div className="tw-desk-swatches">
            {INK_OPTIONS.map((ink) => (
              <button
                key={ink.id}
                type="button"
                className={`tw-desk-swatch tw-desk-ink-swatch ${
                  ink.id === settings.inkId ? 'tw-desk-swatch-active' : ''
                }`}
                style={{
                  background: ink.isRainbow ? RAINBOW_SWATCH_BG : ink.color,
                }}
                onClick={() => {
                  handleUpdateSettings({ inkId: ink.id as InkColorId });
                  soundEngine.play('ui', settings.soundProfile, settings.soundVolume);
                }}
                aria-label={`选择${ink.name}`}
                title={ink.name}
              />
            ))}
          </div>
        </div>

        {/* Quick Font selector */}
        <div className="tw-desk-group">
          <div className="tw-desk-group-label">中英文字体</div>
          <div className="tw-desk-font-list">
            {FONT_OPTIONS.map((f) => {
              const active = f.id === settings.fontId;
              return (
                <button
                  key={f.id}
                  type="button"
                  className={`tw-desk-font-item ${active ? 'tw-desk-font-item-active' : ''}`}
                  style={{ fontFamily: f.family }}
                  onClick={() => {
                    handleUpdateSettings({ fontId: f.id });
                    soundEngine.play('ui', settings.soundProfile, settings.soundVolume);
                  }}
                >
                  <span>{f.nativeName}</span>
                  <span className="tw-desk-font-tag">{f.category === 'zh' ? '中' : 'EN'}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Quick Paper swatches */}
        <div className="tw-desk-group">
          <div className="tw-desk-group-label">纸张材质与音效</div>
          <div className="tw-desk-swatches">
            {PAPER_THEMES.map((pt) => (
              <button
                key={pt.id}
                type="button"
                className={`tw-desk-swatch ${pt.id === settings.paperId ? 'tw-desk-swatch-active' : ''}`}
                style={{ background: pt.paperGradient }}
                onClick={() => handleUpdateSettings({ paperId: pt.id as PaperThemeId })}
                aria-label={`选择${pt.name}`}
                title={`${pt.name} · ${pt.textureLabel}`}
              />
            ))}
          </div>
          <div className="tw-desk-sound-pills">
            {SOUND_PROFILES.slice(0, 3).map((sp) => (
              <button
                key={sp.id}
                type="button"
                className={`tw-desk-sound-btn ${sp.id === settings.soundProfile ? 'tw-desk-sound-active' : ''}`}
                onClick={() => {
                  handleUpdateSettings({ soundProfile: sp.id as SoundProfileId });
                  soundEngine.unlock();
                  soundEngine.play('char', sp.id, settings.soundVolume);
                }}
              >
                {sp.name.replace('复古机械', '').replace('客制化', '').replace('清脆机械', '')}
              </button>
            ))}
          </div>
        </div>

        {/* Saved notes archive */}
        <div className="tw-desk-group tw-desk-notes-group">
          <div className="tw-desk-group-label">已保存纸笺 ({notes.length})</div>
          <div className="tw-desk-notes-scroll">
            {notes.map((n) => {
              const isCurrent = screen === 'editor' && activeNote.id === n.id;
              return (
                <div
                  key={n.id}
                  className={`tw-desk-note-row ${isCurrent ? 'tw-desk-note-active' : ''}`}
                >
                  <button
                    type="button"
                    className="tw-desk-note-btn"
                    onClick={() => handleOpenNote(n)}
                  >
                    <span className="tw-desk-note-title">{getNoteHeadline(n.content)}</span>
                    <span className="tw-desk-note-count">
                      {formatCharCounter(n.content).split(' / ')[0]} 字
                    </span>
                  </button>
                  <button
                    type="button"
                    className="tw-desk-note-del"
                    onClick={() => handleDeleteNote(n.id)}
                    aria-label={`删除 ${getNoteHeadline(n.content)}`}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          className="tw-desk-studio-link"
          onClick={() => setScreen(screen === 'studio' ? 'editor' : 'studio')}
        >
          <Sliders size={14} />
          <span>{screen === 'studio' ? '返回打字机' : '打开完整 Studio 工坊'}</span>
        </button>
      </aside>

      {/* Primary Interactive Typewriter Canvas (Edge-to-edge on Mobile, Sculpted Device on Desktop) */}
      <main className="tw-device-stage">
        <div className="tw-device-frame">
          {screen === 'home' && (
            <HomeView
              paper={activePaper}
              inkId={settings.inkId}
              notes={notes}
              onCreateNote={handleCreateNote}
              onOpenNote={handleOpenNote}
              onDeleteNote={handleDeleteNote}
              onNavigateStudio={() => setScreen('studio')}
            />
          )}

          {screen === 'editor' && (
            <EditorView
              content={activeNote.content}
              font={activeFont}
              paper={activePaper}
              settings={settings}
              onChangeContent={handleContentChange}
              onUpdateSettings={handleUpdateSettings}
              onBackHome={handleBackHome}
              onOpenExport={() => setExportOpen(true)}
            />
          )}

          {screen === 'studio' && (
            <StudioView
              paper={activePaper}
              settings={settings}
              onUpdateSettings={handleUpdateSettings}
              onNavigateHome={() => setScreen('home')}
              onStartWriting={handleCreateNote}
            />
          )}
        </div>
      </main>

      {exportOpen && (
        <ExportModal
          content={activeNote.content}
          font={activeFont}
          paper={activePaper}
          inkId={settings.inkId}
          nightLamp={settings.nightLamp}
          onClose={() => setExportOpen(false)}
        />
      )}
    </div>
  );
}
