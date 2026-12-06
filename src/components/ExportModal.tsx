import React, { useEffect, useRef, useState } from 'react';
import { Download, Film, ImageDown, Play, RotateCcw, Send, Video, X } from 'lucide-react';
import type {
  FontOption,
  InkColorId,
  PaperTheme,
} from '../types/typewriter';
import {
  renderLiveTypingFrame,
  renderNoteCardDataUrl,
} from '../utils/cardExporter';
import { getNoteHeadline, splitGraphemes } from '../utils/typewriterEngine';
import {
  isXhsContainer,
  postLiveNoteXhs,
  postNoteXhs,
  saveCardToAlbumXhs,
} from '../utils/xhsBridge';

interface ExportModalProps {
  content: string;
  font: FontOption;
  paper: PaperTheme;
  inkId: InkColorId;
  nightLamp: boolean;
  onClose: () => void;
}

type ExportTab = 'photo' | 'live';

function pickSupportedRecorderMime(): string {
  if (typeof window === 'undefined' || typeof MediaRecorder === 'undefined') return '';
  const isSafari =
    typeof navigator !== 'undefined' &&
    /Safari/i.test(navigator.userAgent) &&
    !/Chrome|Chromium|Edg/i.test(navigator.userAgent);
  const preferMp4 = isXhsContainer() || isSafari;
  const candidates = preferMp4
    ? [
        'video/mp4;codecs=avc1.42E01E',
        'video/mp4;codecs=avc1',
        'video/mp4',
        'video/webm;codecs=vp9',
        'video/webm;codecs=vp8',
        'video/webm',
      ]
    : [
        'video/webm;codecs=vp9',
        'video/webm;codecs=vp8',
        'video/webm',
        'video/mp4;codecs=avc1',
        'video/mp4',
      ];
  for (let i = 0; i < candidates.length; i += 1) {
    if (
      typeof MediaRecorder.isTypeSupported === 'function' &&
      MediaRecorder.isTypeSupported(candidates[i])
    ) {
      return candidates[i];
    }
  }
  return '';
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Failed to read blob as data URL'));
    };
    reader.onerror = () => reject(reader.error || new Error('FileReader error'));
    reader.readAsDataURL(blob);
  });
}

export const ExportModal: React.FC<ExportModalProps> = ({
  content,
  font,
  paper,
  inkId,
  nightLamp,
  onClose,
}) => {
  const [tab, setTab] = useState<ExportTab>('photo');
  const [cardUrl, setCardUrl] = useState<string>('');
  const [noteTitle, setNoteTitle] = useState<string>(() => {
    const h = getNoteHeadline(content);
    return Array.from(h === 'Untitled page' ? 'BOX 复古打字机纸笺' : h)
      .slice(0, 20)
      .join('');
  });
  const [statusMsg, setStatusMsg] = useState<string>('');
  const [busy, setBusy] = useState<boolean>(false);

  // Live typing animation & MediaRecorder state
  const liveCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewRafRef = useRef<number | null>(null);
  const recordRafRef = useRef<number | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const stopTimeoutRef = useRef<number | null>(null);
  const recordedVideoUrlRef = useRef<string>('');
  const recordedVideoBlobRef = useRef<Blob | null>(null);
  const recordedMimeRef = useRef<string>('video/webm');

  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [recordProgress, setRecordProgress] = useState<number>(0);
  const [recordedVideoUrl, setRecordedVideoUrl] = useState<string>('');
  const [recordedCoverUrl, setRecordedCoverUrl] = useState<string>('');

  const inXhs = isXhsContainer();
  const effectiveText = content.trim()
    ? content
    : 'This App is so cool! ✨\n机械打字机的一页灵感。';
  const shareCaption = `${content.trim() || '今晚在复古打字机上敲下的一页灵感。'}\n\n#BOX机械打字机 #手账灵感 #治愈系文具 #复古打字机`;

  // Render pure content-only 3:4 photo card (no typewriter)
  useEffect(() => {
    const url = renderNoteCardDataUrl({
      content,
      font,
      paper,
      inkId,
      nightLamp,
      dateTimestamp: Date.now(),
    });
    setCardUrl(url);
  }, [content, font, paper, inkId, nightLamp]);

  // Unmount-only cleanup (never tied to recordedVideoUrl or isRecording state!)
  useEffect(() => {
    return () => {
      if (previewRafRef.current !== null) window.cancelAnimationFrame(previewRafRef.current);
      if (recordRafRef.current !== null) window.cancelAnimationFrame(recordRafRef.current);
      if (stopTimeoutRef.current !== null) window.clearTimeout(stopTimeoutRef.current);
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        try {
          recorderRef.current.stop();
        } catch (_err) {
          // Ignore
        }
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      if (recordedVideoUrlRef.current) {
        URL.revokeObjectURL(recordedVideoUrlRef.current);
        recordedVideoUrlRef.current = '';
      }
    };
  }, []);

  // Live animated preview loop on Live tab when not viewing finished recording
  useEffect(() => {
    if (tab !== 'live' || recordedVideoUrl || isRecording) return;
    const canvas = liveCanvasRef.current;
    if (!canvas) return;

    const glyphs = splitGraphemes(effectiveText);
    const total = Math.max(1, glyphs.length);
    const charsPerSec = Math.max(6, Math.min(14, total / 3.2));
    const startTs = performance.now();

    const loop = (now: number) => {
      const elapsedSec = (now - startTs) / 1000;
      const cycleSec = total / charsPerSec + 1.2;
      const tInCycle = elapsedSec % cycleSec;
      const floatCount = Math.min(total, tInCycle * charsPerSec);
      const visibleCount = Math.floor(floatCount);
      const frac = floatCount - visibleCount;
      const activeChar = visibleCount > 0 && visibleCount <= total ? glyphs[visibleCount - 1] : '';
      const strikePhase = visibleCount < total && frac < 0.35 ? 1 - frac / 0.35 : 0;

      renderLiveTypingFrame({
        canvas,
        fullText: effectiveText,
        visibleCount,
        font,
        paper,
        inkId,
        nightLamp,
        activeKeyChar: strikePhase > 0.15 ? activeChar : '',
        strikePhase,
        timeSec: elapsedSec,
      });

      previewRafRef.current = window.requestAnimationFrame(loop);
    };

    previewRafRef.current = window.requestAnimationFrame(loop);
    return () => {
      if (previewRafRef.current !== null) {
        window.cancelAnimationFrame(previewRafRef.current);
        previewRafRef.current = null;
      }
    };
  }, [tab, recordedVideoUrl, isRecording, effectiveText, font, paper, inkId, nightLamp]);

  const handleStartLiveRecord = () => {
    const canvas = liveCanvasRef.current;
    if (!canvas || isRecording) return;

    if (previewRafRef.current !== null) {
      window.cancelAnimationFrame(previewRafRef.current);
      previewRafRef.current = null;
    }
    if (recordRafRef.current !== null) {
      window.cancelAnimationFrame(recordRafRef.current);
      recordRafRef.current = null;
    }
    if (stopTimeoutRef.current !== null) {
      window.clearTimeout(stopTimeoutRef.current);
      stopTimeoutRef.current = null;
    }

    if (recordedVideoUrlRef.current) {
      URL.revokeObjectURL(recordedVideoUrlRef.current);
      recordedVideoUrlRef.current = '';
      setRecordedVideoUrl('');
    }
    recordedVideoBlobRef.current = null;
    setRecordedCoverUrl('');
    setStatusMsg('');

    const glyphs = splitGraphemes(effectiveText);
    const total = Math.max(1, glyphs.length);
    const charsPerSec = Math.max(8, Math.min(18, total / 3.2));
    const totalDurationSec = total / charsPerSec + 0.75;

    // Paint frame 0 cleanly BEFORE captureStream(30)
    renderLiveTypingFrame({
      canvas,
      fullText: effectiveText,
      visibleCount: 0,
      font,
      paper,
      inkId,
      nightLamp,
      activeKeyChar: '',
      strikePhase: 0,
      timeSec: 0,
    });

    const canRecordVideo =
      typeof canvas.captureStream === 'function' && typeof MediaRecorder !== 'undefined';

    let recorder: MediaRecorder | null = null;
    let stream: MediaStream | null = null;
    const chunks: Blob[] = [];
    let finalized = false;

    const finalizeRecording = (failed = false) => {
      if (finalized) return;
      finalized = true;
      if (stopTimeoutRef.current !== null) {
        window.clearTimeout(stopTimeoutRef.current);
        stopTimeoutRef.current = null;
      }
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
      if (streamRef.current === stream) {
        streamRef.current = null;
      }
      recorderRef.current = null;

      if (!failed && chunks.length > 0) {
        const finalMime =
          recorder && recorder.mimeType ? recorder.mimeType : recordedMimeRef.current || 'video/webm';
        recordedMimeRef.current = finalMime;
        const blob = new Blob(chunks, { type: finalMime });
        if (blob.size > 0) {
          const url = URL.createObjectURL(blob);
          recordedVideoBlobRef.current = blob;
          recordedVideoUrlRef.current = url;
          setRecordedVideoUrl(url);
          setIsRecording(false);
          setRecordProgress(100);
          setStatusMsg('Live 打字动画录制完成，可预览播放、下载视频或发小红书实况。');
          return;
        }
      }

      setIsRecording(false);
      setRecordProgress(100);
      setStatusMsg('当前环境视频流不可用，已为您生成含打字机与键盘的完整实况高清帧。');
    };

    if (canRecordVideo) {
      try {
        stream = canvas.captureStream(30);
        streamRef.current = stream;
        const mime = pickSupportedRecorderMime();
        if (mime) recordedMimeRef.current = mime;
        recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) chunks.push(ev.data);
        };
        recorder.onerror = () => {
          finalizeRecording(true);
        };
        recorder.onstop = () => {
          finalizeRecording(false);
        };
        recorderRef.current = recorder;
        recorder.start(100);
      } catch (_err) {
        if (stream) {
          stream.getTracks().forEach((t) => t.stop());
          stream = null;
        }
        streamRef.current = null;
        recorder = null;
      }
    }

    setIsRecording(true);
    setRecordProgress(1);
    const startTs = performance.now();

    const recordStep = (now: number) => {
      const elapsedSec = (now - startTs) / 1000;
      const pct = Math.min(1, elapsedSec / totalDurationSec);
      const floatCount = Math.min(total, elapsedSec * charsPerSec);
      const visibleCount = Math.floor(floatCount);
      const frac = floatCount - visibleCount;
      const activeChar = visibleCount > 0 && visibleCount <= total ? glyphs[visibleCount - 1] : '';
      const strikePhase = visibleCount < total && frac < 0.35 ? 1 - frac / 0.35 : 0;

      renderLiveTypingFrame({
        canvas,
        fullText: effectiveText,
        visibleCount,
        font,
        paper,
        inkId,
        nightLamp,
        activeKeyChar: strikePhase > 0.15 ? activeChar : '',
        strikePhase,
        timeSec: elapsedSec,
      });

      if (elapsedSec < totalDurationSec) {
        setRecordProgress(Math.max(1, Math.min(99, Math.round(pct * 100))));
        recordRafRef.current = window.requestAnimationFrame(recordStep);
      } else {
        recordRafRef.current = null;
        renderLiveTypingFrame({
          canvas,
          fullText: effectiveText,
          visibleCount: total,
          font,
          paper,
          inkId,
          nightLamp,
          activeKeyChar: '',
          strikePhase: 0,
          timeSec: elapsedSec,
        });
        setRecordedCoverUrl(canvas.toDataURL('image/png'));

        if (recorder && recorder.state !== 'inactive') {
          try {
            if (typeof recorder.requestData === 'function') {
              recorder.requestData();
            }
            recorder.stop();
            stopTimeoutRef.current = window.setTimeout(() => {
              finalizeRecording(false);
            }, 1500);
          } catch (_err) {
            finalizeRecording(true);
          }
        } else {
          finalizeRecording(true);
        }
      }
    };

    recordRafRef.current = window.requestAnimationFrame(recordStep);
  };

  const handleDownloadVideo = () => {
    if (!recordedVideoUrl) return;
    const ext = recordedMimeRef.current.indexOf('mp4') !== -1 ? 'mp4' : 'webm';
    const link = document.createElement('a');
    link.href = recordedVideoUrl;
    link.download = `box-typewriter-live.${ext}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setStatusMsg('已开始下载 Live 打字实况视频。');
  };

  const handleSaveAlbum = async () => {
    const targetUrl = tab === 'live' && recordedCoverUrl ? recordedCoverUrl : cardUrl;
    if (!targetUrl || busy) return;
    setBusy(true);
    const res = await saveCardToAlbumXhs(targetUrl);
    setStatusMsg(res.message);
    setBusy(false);
  };

  const handlePostNote = async () => {
    const targetUrl = tab === 'live' && recordedCoverUrl ? recordedCoverUrl : cardUrl;
    if (!targetUrl || busy) return;
    setBusy(true);
    const res = await postNoteXhs(targetUrl, noteTitle, shareCaption);
    setStatusMsg(res.message);
    setBusy(false);
  };

  const handlePostLiveNote = async () => {
    const coverDataUrl = recordedCoverUrl || cardUrl;
    if (!coverDataUrl || busy) return;
    setBusy(true);
    try {
      let videoDataUrl: string | undefined;
      if (recordedVideoBlobRef.current) {
        videoDataUrl = await blobToDataUrl(recordedVideoBlobRef.current);
      }
      const res = await postLiveNoteXhs({
        coverDataUrl,
        videoDataUrl,
        title: noteTitle,
        content: shareCaption,
      });
      setStatusMsg(res.message);
    } catch (_err) {
      setStatusMsg('实况媒体转换未完成，请先保存或下载视频后再发布');
    }
    setBusy(false);
  };

  return (
    <div
      className="tw-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="导出纯净图文与 Live 打字动画"
      data-testid="export-modal"
    >
      <div className="tw-modal-card">
        <div className="tw-modal-header">
          <div className="tw-export-tabs" role="tablist" aria-label="导出模式切换">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'photo'}
              className={`tw-export-tab ${tab === 'photo' ? 'tw-export-tab-active' : ''}`}
              onClick={() => {
                setTab('photo');
                setStatusMsg('');
              }}
              data-testid="export-tab-photo"
            >
              <ImageDown size={13} />
              <span>纯净图文</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'live'}
              className={`tw-export-tab ${tab === 'live' ? 'tw-export-tab-active' : ''}`}
              onClick={() => {
                setTab('live');
                setStatusMsg('');
              }}
              data-testid="export-tab-live"
            >
              <Film size={13} />
              <span>Live 实况录制</span>
            </button>
          </div>
          <button
            type="button"
            className="tw-modal-close"
            onClick={onClose}
            aria-label="关闭导出窗口"
          >
            <X size={18} />
          </button>
        </div>

        {/* Tab 1: Pure Content 3:4 Photo Card (NO typewriter / keyboard) */}
        {tab === 'photo' && (
          <>
            <div className="tw-modal-preview">
              {cardUrl ? (
                <img
                  src={cardUrl}
                  alt="纯净内容 3:4 图文预览"
                  className="tw-modal-img"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="tw-modal-loading">正在渲染纯净图文纸笺…</div>
              )}
            </div>

            <div className="tw-modal-field-wrap">
              <label className="tw-modal-selectable-label" htmlFor="xhs-note-title-input">
                笔记标题（仅导出纯净纸面与内容，不含打字机）
              </label>
              <input
                id="xhs-note-title-input"
                type="text"
                maxLength={20}
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                className="tw-modal-title-input"
              />
            </div>

            <div className="tw-modal-selectable-wrap">
              <div className="tw-modal-selectable-label">图文配文与话题（长按可选中复制）：</div>
              <div className="tw-modal-selectable-text">{shareCaption}</div>
            </div>

            {statusMsg && (
              <p className="tw-modal-status" role="status">
                {statusMsg}
              </p>
            )}

            <div className="tw-modal-actions">
              <button
                type="button"
                className="tw-modal-btn-secondary"
                onClick={handleSaveAlbum}
                disabled={busy}
              >
                <ImageDown size={15} />
                <span>{inXhs ? '保存相册' : '保存纯净图'}</span>
              </button>
              <button
                type="button"
                className="tw-modal-btn-xhs"
                onClick={handlePostNote}
                disabled={busy}
                data-testid="share-xhs-btn"
              >
                <Send size={15} />
                <span>发小红书图文</span>
              </button>
            </div>
          </>
        )}

        {/* Tab 2: Live Typing Animation Recorder (WITH 3D paper + ceramic carriage + 1:1 keyboard!) */}
        {tab === 'live' && (
          <>
            <div className="tw-modal-preview tw-live-preview-box">
              {recordedVideoUrl ? (
                <video
                  src={recordedVideoUrl}
                  controls
                  autoPlay
                  loop
                  playsInline
                  className="tw-modal-video"
                  data-testid="live-recorded-video"
                />
              ) : (
                <canvas
                  ref={liveCanvasRef}
                  width={720}
                  height={960}
                  className="tw-live-canvas"
                  data-testid="live-preview-canvas"
                />
              )}
            </div>

            <div className="tw-live-meta">
              <span className="tw-live-badge">LIVE · 含 3D 纸张 + 打字机 + 机械键盘</span>
              {isRecording && (
                <span className="tw-live-progress-text">录制中 {recordProgress}%</span>
              )}
            </div>

            {isRecording && (
              <div className="tw-live-progress-track">
                <div
                  className="tw-live-progress-fill"
                  style={{ width: `${recordProgress}%` }}
                />
              </div>
            )}

            {statusMsg && (
              <p className="tw-modal-status" role="status">
                {statusMsg}
              </p>
            )}

            <div className="tw-modal-actions">
              {recordedVideoUrl ? (
                <>
                  <button
                    type="button"
                    className="tw-modal-btn-secondary"
                    onClick={() => {
                      if (recordedVideoUrlRef.current) {
                        URL.revokeObjectURL(recordedVideoUrlRef.current);
                        recordedVideoUrlRef.current = '';
                      }
                      recordedVideoBlobRef.current = null;
                      setRecordedVideoUrl('');
                      setRecordProgress(0);
                      setStatusMsg('');
                    }}
                  >
                    <RotateCcw size={15} />
                    <span>重新录制</span>
                  </button>
                  {!inXhs && (
                    <button
                      type="button"
                      className="tw-modal-btn-secondary"
                      onClick={handleDownloadVideo}
                      data-testid="download-live-video-btn"
                    >
                      <Download size={15} />
                      <span>下载视频</span>
                    </button>
                  )}
                  <button
                    type="button"
                    className="tw-modal-btn-xhs"
                    onClick={handlePostLiveNote}
                    disabled={busy}
                    data-testid="post-live-xhs-btn"
                  >
                    <Send size={15} />
                    <span>发小红书实况</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="tw-modal-btn-xhs tw-modal-btn-full"
                  onClick={handleStartLiveRecord}
                  disabled={isRecording}
                  data-testid="record-live-btn"
                >
                  {isRecording ? <Video size={15} /> : <Play size={15} />}
                  <span>{isRecording ? `正在录制打字过程 (${recordProgress}%)` : '开始录制 Live 打字动画'}</span>
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
