"use client";

import { useEffect, useRef } from "react";
import { gameStore, useGameStore } from "@/store/gameStore";
import { LEVELS, MAIN_LEVEL_COUNT } from "@/content/levels";
import { goalLabel } from "@/game/core/goals";
import {
  drawDungeonTour,
  SPLASH_CANVAS_H,
  SPLASH_CANVAS_W,
} from "@/components/screens/levelSplashTour";

export const LEVEL_SPLASH_MS = 10000;

export default function LevelSplash() {
  const game = useGameStore((s) => s.game);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const startRef = useRef(0);
  const rafRef = useRef(0);
  const durationRef = useRef(LEVEL_SPLASH_MS);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    durationRef.current = reduced ? 1200 : LEVEL_SPLASH_MS;
    const timer = window.setTimeout(() => {
      gameStore.getState().finishLevelSplash();
    }, durationRef.current);
    return () => clearTimeout(timer);
  }, [game?.currentLevel]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !game) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const cfg = LEVELS[game.currentLevel];
    startRef.current = performance.now();
    ctx.imageSmoothingEnabled = false;

    const tick = (now: number) => {
      const t = (now - startRef.current) / 1000;
      drawDungeonTour(
        ctx,
        cfg.biome,
        game.currentLevel,
        SPLASH_CANVAS_W,
        SPLASH_CANVAS_H,
        t,
        durationRef.current / 1000
      );
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [game?.currentLevel, game]);

  if (!game) return null;
  const cfg = LEVELS[game.currentLevel];

  return (
    <div
      className="level-splash absolute inset-0 z-30 flex items-center justify-center bg-ink"
      aria-live="polite"
      aria-label={`Entering ${cfg.title}`}
    >
      <div className="level-splash__curtain level-splash__curtain--left" />
      <div className="level-splash__curtain level-splash__curtain--right" />

      <div className="level-splash__content flex w-full max-w-2xl flex-col items-center gap-3 px-4 text-center sm:px-6">
        {/* Full-width cinematic 3D viewport */}
        <div className="pixel-frame relative w-full overflow-hidden border-4 border-edge bg-black shadow-[0_0_0_2px_#0d0d0d,0_0_32px_rgba(255,157,60,0.15)]">
          <canvas
            ref={canvasRef}
            width={SPLASH_CANVAS_W}
            height={SPLASH_CANVAS_H}
            className="block aspect-[16/10] w-full image-pixelated"
          />
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_40%,rgba(0,0,0,0.55)_100%)]" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-ink/90 via-ink/50 to-transparent" />

          {/* Subtitle overlay on the 3D view */}
          <div className="absolute inset-x-0 bottom-0 px-4 pb-3 pt-8 text-center">
            <div className="pixel-text text-[8px] uppercase tracking-[0.35em] text-dim">
              STAGE {game.currentLevel + 1} / {MAIN_LEVEL_COUNT}
            </div>
            <h2
              className="pixel-text mt-1 text-xs uppercase leading-relaxed tracking-wide sm:text-sm"
              style={{ color: cfg.palette.accent }}
            >
              {cfg.title}
            </h2>
          </div>
        </div>

        <p className="pixel-text text-[8px] uppercase tracking-widest text-magic">
          ✦ {goalLabel(game)}
        </p>

        <div className="pixel-text flex gap-1 text-[8px] text-dim">
          <span className="level-splash__blink">▶</span>
          <span>ENTERING DUNGEON...</span>
        </div>
      </div>
    </div>
  );
}
