import React from 'react';
import { Home, Plus, Sliders, Trash2 } from 'lucide-react';
import type { InkColorId, PaperTheme, TypewriterNote } from '../types/typewriter';
import { formatCharCounter, getNoteHeadline } from '../utils/typewriterEngine';
import { getLitPaperTileDataUrl } from '../utils/paperTexture';
import { TypewriterRail } from './TypewriterRail';

interface HomeViewProps {
  paper: PaperTheme;
  inkId: InkColorId;
  notes: TypewriterNote[];
  onCreateNote: () => void;
  onOpenNote: (note: TypewriterNote) => void;
  onDeleteNote: (noteId: string) => void;
  onNavigateStudio: () => void;
}

function formatShortDate(ts: number): string {
  const d = new Date(ts);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${mm}/${dd}`;
}

export const HomeView: React.FC<HomeViewProps> = ({
  paper,
  inkId,
  notes,
  onCreateNote,
  onOpenNote,
  onDeleteNote,
  onNavigateStudio,
}) => {
  const tileUrl = getLitPaperTileDataUrl(paper);

  return (
    <div
      className={`tw-home-sheet tw-paper-tex-${paper.texture}`}
      data-testid="home-view"
      style={{
        backgroundColor: paper.paperBg,
        color: paper.paperInk,
      }}
    >
      {/* Synced procedural paper stock texture matching Editor 3D paper */}
      <div
        className="tw-paper-synced-tex"
        style={{ backgroundImage: tileUrl ? `url("${tileUrl}")` : undefined }}
        aria-hidden="true"
      />
      <div className="tw-paper-lighting-wash" aria-hidden="true" />

      {/* Top brand lockup matching 00:00 frame */}
      <header className="tw-home-header">
        <div className="tw-brand-wordmark" aria-label="BOX">
          <span>B</span>
          <span className="tw-brand-o-wrap">
            <span className="tw-brand-macron" aria-hidden="true" />
            O
          </span>
          <span>X</span>
        </div>
        <p className="tw-home-subtitle" style={{ color: paper.paperMuted }}>
          A blank page is waiting.
        </p>
      </header>

      {/* Saved notes shelf (clean unboxed paper slips) */}
      <section className="tw-home-notes" aria-label="已保存便签">
        {notes.length > 0 && (
          <div className="tw-notes-list">
            {notes.slice(0, 4).map((note) => (
              <div key={note.id} className="tw-note-row">
                <button
                  type="button"
                  className="tw-note-open-btn"
                  onClick={() => onOpenNote(note)}
                  style={{ color: paper.paperInk }}
                >
                  <span className="tw-note-headline">{getNoteHeadline(note.content)}</span>
                  <span className="tw-note-meta" style={{ color: paper.paperMuted }}>
                    {formatShortDate(note.updatedAt)} · {formatCharCounter(note.content).split(' / ')[0]} 字
                  </span>
                </button>
                <button
                  type="button"
                  className="tw-note-delete-btn"
                  onClick={() => onDeleteNote(note.id)}
                  style={{ color: paper.paperMuted }}
                  aria-label={`删除便签 ${getNoteHeadline(note.content)}`}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Center focal anchor: '+' trigger right above the 3D typewriter rail */}
      <div className="tw-home-center-stage">
        <button
          type="button"
          className="tw-new-page-plus"
          onClick={onCreateNote}
          style={{ color: paper.paperInk }}
          aria-label="新建空白打字页"
          data-testid="new-note-btn"
        >
          <Plus size={24} strokeWidth={1.6} />
        </button>

        <TypewriterRail
          paper={paper}
          inkId={inkId}
          nightLamp={false}
          caretXPx={0}
          textPaddingLeftPx={28}
          strikeNonce={0}
          isHomeDemo={true}
          onRailClick={onCreateNote}
        />

        <p className="tw-home-hint" style={{ color: paper.paperMuted }}>
          轻点 + 或导轨开始敲击
        </p>
      </div>

      {/* Bottom 2-tab bar seamlessly matching the textured paper sheet */}
      <nav
        className="tw-bottom-nav"
        aria-label="主导航"
        data-testid="bottom-nav"
      >
        <button
          type="button"
          className="tw-nav-tab tw-nav-tab-active"
          style={{ color: paper.paperInk }}
          aria-current="page"
        >
          <Home size={19} strokeWidth={1.9} />
          <span>Home</span>
        </button>

        <button
          type="button"
          className="tw-nav-tab"
          style={{ color: paper.paperMuted }}
          onClick={onNavigateStudio}
          aria-label="打开 Studio 工坊设置"
        >
          <Sliders size={19} strokeWidth={1.7} />
          <span>Studio</span>
        </button>
      </nav>
    </div>
  );
};
