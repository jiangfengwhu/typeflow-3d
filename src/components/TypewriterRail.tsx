import React, { useEffect, useRef } from 'react';
import type { InkColorId, PaperTheme } from '../types/typewriter';
import {
  computeCarriageTargetX,
  getCarriageDotColors,
  stepCarriageSpring,
} from '../utils/typewriterEngine';

interface TypewriterRailProps {
  paper: PaperTheme;
  inkId: InkColorId;
  nightLamp: boolean;
  caretXPx: number;
  textPaddingLeftPx: number;
  strikeNonce: number;
  isHomeDemo?: boolean;
  onCarriageXChange?: (xPx: number, normX: number) => void;
  onRailClick?: () => void;
}

const CARRIAGE_WIDTH = 86;

export const TypewriterRail: React.FC<TypewriterRailProps> = ({
  paper,
  inkId,
  nightLamp,
  caretXPx,
  textPaddingLeftPx,
  strikeNonce,
  isHomeDemo = false,
  onCarriageXChange,
  onRailClick,
}) => {
  const railRef = useRef<HTMLDivElement | null>(null);
  const carriageRef = useRef<HTMLDivElement | null>(null);
  const strikerRef = useRef<HTMLDivElement | null>(null);
  const impactRef = useRef<HTMLDivElement | null>(null);

  const animRef = useRef<{
    currentX: number;
    velocity: number;
    targetX: number;
    railWidth: number;
    rafId: number | null;
    lastTime: number;
    initialized: boolean;
  }>({
    currentX: 160,
    velocity: 0,
    targetX: 160,
    railWidth: 360,
    rafId: null,
    lastTime: 0,
    initialized: false,
  });

  const onCarriageXChangeRef = useRef(onCarriageXChange);
  onCarriageXChangeRef.current = onCarriageXChange;

  const applyCarriageDOM = (centerX: number, railW: number) => {
    if (carriageRef.current) {
      carriageRef.current.style.transform = `translate3d(${(centerX - CARRIAGE_WIDTH / 2).toFixed(2)}px, -50%, 0)`;
    }
    if (onCarriageXChangeRef.current) {
      onCarriageXChangeRef.current(centerX, railW > 0 ? centerX / railW : 0.5);
    }
  };

  useEffect(() => {
    const updateTarget = (instant: boolean) => {
      const el = railRef.current;
      if (!el) return;
      const railWidth = el.clientWidth || 360;
      const target = isHomeDemo
        ? railWidth / 2
        : computeCarriageTargetX(caretXPx, textPaddingLeftPx, railWidth, CARRIAGE_WIDTH);

      const state = animRef.current;
      state.targetX = target;
      state.railWidth = railWidth;

      if (!state.initialized || instant) {
        state.initialized = true;
        state.currentX = target;
        state.velocity = 0;
        applyCarriageDOM(target, railWidth);
        return;
      }

      if (state.rafId === null) {
        state.lastTime = performance.now();
        const tick = (now: number) => {
          const dt = (now - state.lastTime) / 1000;
          state.lastTime = now;
          const next = stepCarriageSpring(
            state.currentX,
            state.velocity,
            state.targetX,
            dt,
            390,
            30
          );
          state.currentX = next.x;
          state.velocity = next.velocity;
          applyCarriageDOM(next.x, state.railWidth);

          if (next.settled) {
            state.rafId = null;
          } else {
            state.rafId = window.requestAnimationFrame(tick);
          }
        };
        state.rafId = window.requestAnimationFrame(tick);
      }
    };

    updateTarget(false);
    const handleResize = () => updateTarget(true);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [caretXPx, textPaddingLeftPx, isHomeDemo]);

  useEffect(() => {
    return () => {
      if (animRef.current.rafId !== null) {
        window.cancelAnimationFrame(animRef.current.rafId);
        animRef.current.rafId = null;
      }
    };
  }, []);

  useEffect(() => {
    if (strikeNonce <= 0) return;
    const striker = strikerRef.current;
    const impact = impactRef.current;
    if (striker) {
      striker.classList.remove('striker-punch');
      void striker.offsetWidth;
      striker.classList.add('striker-punch');
    }
    if (impact) {
      impact.classList.remove('impact-flash');
      void impact.offsetWidth;
      impact.classList.add('impact-flash');
    }
  }, [strikeNonce]);

  const dotColors = getCarriageDotColors(inkId, strikeNonce, nightLamp);

  // 1:1 Image 3 Glazed Porcelain Ceramic Pill Carriage
  const carriageBg = nightLamp
    ? 'radial-gradient(ellipse 92% 72% at 50% 22%, #594e57 0%, #2d262e 48%, #151217 100%)'
    : `radial-gradient(ellipse 90% 65% at 50% 18%, #ffffff 0%, ${paper.carriageTop} 36%, ${paper.carriageBottom} 88%, ${paper.carriageBorder} 100%)`;

  const carriageShadow = nightLamp
    ? '0 11px 22px rgba(0, 0, 0, 0.78), 0 3px 6px rgba(0, 0, 0, 0.6), inset 0 1.5px 2px rgba(255, 224, 206, 0.38), inset 0 -4px 6px rgba(0, 0, 0, 0.72)'
    : '0 10px 20px rgba(42, 24, 34, 0.28), 0 3px 6px rgba(42, 24, 34, 0.2), inset 0 2px 2.5px rgba(255, 255, 255, 0.95), inset 0 -4px 7px rgba(102, 74, 88, 0.28)';

  return (
    <div
      ref={railRef}
      className="tw-rail-assembly"
      data-testid="typewriter-rail"
      onClick={onRailClick}
    >
      <div className="tw-rail-shadow" aria-hidden="true" />

      <div className="tw-rail-clamp tw-rail-clamp-left" aria-hidden="true">
        <span className="tw-rail-rivet" />
      </div>

      <div className={`tw-rail-rod ${nightLamp ? 'tw-rail-rod-night' : ''}`} aria-hidden="true">
        <div className="tw-rail-specular" />
        <div className="tw-rail-groove" />
      </div>

      <div className="tw-rail-clamp tw-rail-clamp-right" aria-hidden="true">
        <span className="tw-rail-rivet" />
      </div>

      {/* 1:1 Image 3 Glazed Ceramic Carriage Shuttle + Flush Slot & Translucent Glass Striker */}
      <div
        ref={carriageRef}
        className="tw-carriage-wrap"
        data-testid="typewriter-carriage"
        data-ink={inkId}
        style={{ width: `${CARRIAGE_WIDTH}px` }}
      >
        <div
          ref={impactRef}
          className="tw-strike-impact"
          style={{
            background: nightLamp
              ? 'radial-gradient(circle, rgba(255, 232, 212, 0.65) 0%, rgba(255, 224, 198, 0) 74%)'
              : `radial-gradient(circle, ${dotColors[0]}55 0%, rgba(35, 24, 32, 0) 74%)`,
          }}
          aria-hidden="true"
        />

        {/* 1:1 Image 3 Translucent Frosted-Glass Stem + Glossy Black-Chrome T-Head */}
        <div
          ref={strikerRef}
          className={`tw-striker ${nightLamp ? 'tw-striker-night' : ''}`}
          aria-hidden="true"
        >
          <span className="tw-striker-head" />
          <span className="tw-striker-glass-stem" />
        </div>

        {/* Slim dark-anodized aperture slot seated flush into the ceramic pill top rim */}
        <div
          className={`tw-striker-slot ${nightLamp ? 'tw-striker-slot-night' : ''}`}
          aria-hidden="true"
        />

        {/* Glowing warm flashlight optic lens in Night Lamp mode */}
        {nightLamp && <div className="tw-carriage-lamp-lens" aria-hidden="true" />}

        {/* Smooth Glazed Porcelain Ceramic Pill Body (NO right-side horizontal bar!) */}
        <div
          className="tw-carriage-body"
          style={{
            background: carriageBg,
            boxShadow: carriageShadow,
            borderColor: nightLamp ? 'rgba(255, 212, 190, 0.22)' : 'rgba(255, 255, 255, 0.72)',
          }}
        >
          {/* Glazed ceramic specular arc */}
          <div
            className="tw-carriage-sheen"
            style={{ opacity: nightLamp ? 0.36 : 0.88 }}
            aria-hidden="true"
          />

          {/* Three left-aligned recessed ceramic jewel dots (reflecting active ink / rainbow!) */}
          <div className="tw-carriage-dots" aria-hidden="true">
            {dotColors.map((col, idx) => (
              <span
                key={idx}
                className={`tw-carriage-dot ${nightLamp ? 'tw-carriage-dot-glow' : ''}`}
                style={{
                  backgroundColor: col,
                  boxShadow: nightLamp
                    ? `0 0 7px ${col}, 0 0 2px #fff5eb`
                    : 'inset 0 1.2px 1.6px rgba(0, 0, 0, 0.52), 0 0.8px 0 rgba(255, 255, 255, 0.75)',
                }}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
