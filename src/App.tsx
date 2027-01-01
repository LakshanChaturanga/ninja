import { useEffect, useRef, useState } from 'react';
import {
  Bone,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Crown,
  Music,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Sword,
  Video,
  Volume2,
  VolumeX,
  Wind,
} from 'lucide-react';
import { GameEngine } from './game/engine';
import type { HudSnapshot } from './game/types';

const TITLE_ART_SRC = '/src/assets/images/title_key_art_1798724336322.jpg';

const INITIAL_HUD: HudSnapshot = {
  state: 'TITLE_MENU',
  act: 'city',
  progress: 0,
  hp: 4,
  maxHp: 4,
  shurikens: 6,
  maxShurikens: 6,
  dashReady: 1,
  grappleReady: 1,
  skyLeapReady: 1,
  canGrapple: false,
  distance: 0,
  score: 0,
  combo: 1,
  comboTimer: 0,
  defeats: 0,
  deflects: 0,
  clashes: 0,
  objectsBroken: 0,
  pursuers: 3,
  nearestPursuerDist: 200,
  hasCrown: false,
  bossActive: false,
  bossDefeated: false,
  bossHp: 16,
  bossMaxHp: 16,
  isOnLadder: false,
  nearLadder: false,
  bestDistance: 0,
  bestScore: 0,
  bestDefeats: 0,
  muted: false,
  musicMuted: false,
  quality: 'ultra',
  cameraMode: 'sekiro',
  showSkeleton: false,
  isNewBest: false,
  runTimeSec: 0,
  lockedTarget: null,
  pointerLocked: false,
};

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const tenths = Math.floor((sec % 1) * 10);
  return `${m}:${s.toString().padStart(2, '0')}.${tenths}`;
}

const ACT_LABELS: Array<{ id: HudSnapshot['act']; label: string }> = [
  { id: 'city', label: 'City' },
  { id: 'bridge', label: 'Bridge' },
  { id: 'palace', label: 'Palace' },
  { id: 'escape', label: 'River' },
];

function ShurikenIcon({ active }: { active: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={`w-3.5 h-3.5 transition-all duration-150 ${
        active ? 'text-[#f2c879] opacity-100 scale-100' : 'text-slate-600 opacity-35 scale-75'
      }`}
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M12 1l2.8 7.2L22 12l-7.2 2.8L12 22l-2.8-7.2L2 12l7.2-3.8L12 1zm0 8.5a2.5 2.5 0 100 5 2.5 2.5 0 000-5z" />
    </svg>
  );
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const [titleArtFailed, setTitleArtFailed] = useState(false);

  useEffect(() => {
    setIsTouchDevice(
      typeof window !== 'undefined' &&
        (window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window)
    );
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = new GameEngine(canvas, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const bindTouch = (
    control: 'left' | 'right' | 'up' | 'down' | 'jump' | 'dash' | 'slash' | 'throw' | 'grapple' | 'skyleap'
  ) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      engineRef.current?.setTouchInput(control, true);
    },
    onPointerUp: (e: React.PointerEvent) => {
      e.preventDefault();
      engineRef.current?.setTouchInput(control, false);
    },
    onPointerCancel: () => {
      engineRef.current?.setTouchInput(control, false);
    },
    onPointerLeave: () => {
      engineRef.current?.setTouchInput(control, false);
    },
  });

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#080c14] text-slate-100">
      {/* Live high-DPI game canvas */}
      <canvas
        ref={canvasRef}
        className={`block w-full h-full ${hud.state === 'PLAYING' ? 'cursor-crosshair' : 'cursor-default'}`}
      />

      {/* TITLE MENU */}
      {hud.state === 'TITLE_MENU' && (
        <div className="absolute inset-0 z-20 flex flex-col justify-between overflow-hidden">
          {/* Cinematic key art backdrop with measured dark scrim */}
          {!titleArtFailed ? (
            <img
              src={TITLE_ART_SRC}
              alt="Shinobi leaping across moonlit rain-slicked rooftops while pursued by ninjas"
              referrerPolicy="no-referrer"
              onError={() => setTitleArtFailed(true)}
              className="absolute inset-0 w-full h-full object-cover animate-slow-drift pointer-events-none"
            />
          ) : (
            <div className="absolute inset-0 bg-gradient-to-br from-[#0b1220] via-[#131d32] to-[#080c14] pointer-events-none" />
          )}

          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'linear-gradient(90deg, rgba(6,9,16,0.92) 0%, rgba(7,11,20,0.68) 44%, rgba(7,11,20,0.28) 100%), linear-gradient(180deg, rgba(6,9,16,0.52) 0%, rgba(6,9,16,0.08) 45%, rgba(6,9,16,0.88) 100%)',
            }}
          />

          {/* Top quiet action controls */}
          <div className="relative z-10 flex items-center justify-between px-6 sm:px-10 pt-6">
            <span className="font-mono text-xs tracking-wider text-slate-300/90 tabular-nums whitespace-nowrap">
              {hud.bestScore > 0 ? (
                <>
                  Best {hud.bestDistance}m <span aria-hidden="true" className="mx-1.5 text-slate-500">·</span> High Score {hud.bestScore.toLocaleString()}
                </>
              ) : (
                <>Nocturnal Rooftop Chase</>
              )}
            </span>

            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => engineRef.current?.toggleQuality()}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e0523d]"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#f2c879]" />
                {hud.quality === 'ultra' ? 'Ultra Graphics' : 'High Graphics'}
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.toggleMusicMute()}
                aria-label={hud.musicMuted ? 'Unmute music' : 'Mute music'}
                title={hud.musicMuted ? 'Unmute music (N)' : 'Mute music (N)'}
                className={`p-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e0523d] ${
                  hud.musicMuted ? 'text-slate-500 hover:text-slate-200' : 'text-[#f2c879] hover:text-white'
                }`}
              >
                <Music className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.toggleMute()}
                aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
                className="p-2 text-slate-200 hover:text-white transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e0523d]"
              >
                {hud.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Focal hero block */}
          <div className="relative z-10 flex flex-col items-start px-6 sm:px-12 lg:px-16 max-w-2xl my-auto">
            <p className="text-xs font-medium tracking-[0.22em] text-[#e8795f] mb-3">
              Sword · Shuriken · Crown Heist
            </p>
            <h1
              className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-slate-50 leading-[1.15] drop-shadow-[0_6px_28px_rgba(0,0,0,0.65)]"
              style={{ fontFamily: "'Noto Sans Sinhala', var(--font-display), sans-serif", textWrap: 'balance' }}
            >
              මං කැරියෙක් හුත්තෝ!
            </h1>
            <p className="mt-4 text-sm sm:text-base text-slate-200/90 leading-relaxed max-w-lg">
              Race across rain-slicked rooftops and a shattered gorge bridge to infiltrate the enemy
              palace. Clash steel with the Samurai Captain, smash through the throne hall, reclaim
              your crown, and leap into the moonlit river.
            </p>

            <div className="mt-8 flex items-center gap-5">
              <button
                type="button"
                onClick={() => engineRef.current?.startGame()}
                className="group inline-flex items-center gap-2.5 px-8 py-3.5 bg-[#c9382e] hover:bg-[#dc453a] active:scale-[0.98] text-white text-sm font-semibold tracking-wide rounded-sm shadow-[0_8px_28px_rgba(201,56,46,0.42)] transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f2c879]"
              >
                <Play className="w-4 h-4 fill-current transition-transform group-hover:translate-x-0.5" />
                Play Game
              </button>
              <span className="text-xs text-slate-400 hidden sm:inline">
                Press Enter or Space
              </span>
            </div>
          </div>

          {/* Bottom compact control reference */}
          <div className="relative z-10 px-6 sm:px-12 lg:px-16 pb-6 pt-4">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-300/85 border-t border-white/10 pt-4">
              <span>
                <kbd className="font-mono text-slate-100">W A S D</kbd> 3D Move &amp; Climb
              </span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span>
                <kbd className="font-mono text-slate-100">Mouse / Arrows</kbd> Look Orbit
              </span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span>
                <kbd className="font-mono text-slate-100">Tab / R / Mid-Click</kbd> Lock-On
              </span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span>
                <kbd className="font-mono text-slate-100">Space</kbd> Jump / Double Jump
              </span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span>
                <kbd className="font-mono text-slate-100">Ctrl / X</kbd> Slide &amp; Air Dive
              </span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span>
                <kbd className="font-mono text-slate-100">Click / J</kbd> Katana Combo
              </span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span>
                <kbd className="font-mono text-slate-100">F</kbd> Blade Parry
              </span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span>
                <kbd className="font-mono text-slate-100">Right Click / K</kbd> Shuriken
              </span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span>
                <kbd className="font-mono text-slate-100">Shift</kbd> Dash / Backflip
              </span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span>
                <kbd className="font-mono text-slate-100">Q</kbd> Grapple · <kbd className="font-mono text-slate-100">C</kbd> Sky Leap
              </span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span>
                <kbd className="font-mono text-slate-100">V</kbd> Rig · <kbd className="font-mono text-slate-100">T</kbd> Camera
              </span>
            </div>
          </div>
        </div>
      )}

      {/* ACTIVE PLAYING HUD */}
      {hud.state === 'PLAYING' && (
        <>
          <div
            className="absolute top-0 inset-x-0 z-10 pointer-events-none flex items-start justify-between px-5 sm:px-7 pt-4 pb-10"
            style={{
              background:
                'linear-gradient(180deg, rgba(6,10,18,0.72) 0%, rgba(6,10,18,0.28) 65%, rgba(6,10,18,0) 100%)',
            }}
          >
            {/* Left: Vitality, Shurikens, Dash meter */}
            <div className="flex flex-col gap-2 min-w-[140px]">
              <div className="flex items-center gap-2.5">
                <div className="flex items-center gap-1" aria-label={`Vitality ${hud.hp} of ${hud.maxHp}`}>
                  {Array.from({ length: hud.maxHp }).map((_, i) => (
                    <span
                      key={i}
                      className={`block h-2.5 w-6 -skew-x-12 transition-all duration-150 ${
                        i < hud.hp
                          ? 'bg-[#dc463a] shadow-[0_0_8px_rgba(220,70,58,0.55)]'
                          : 'bg-slate-800/80 border border-slate-700/60'
                      }`}
                    />
                  ))}
                </div>
                <span className="font-mono text-xs tabular-nums text-slate-200/90">
                  {hud.hp}/{hud.maxHp}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1" aria-label={`Shurikens ${hud.shurikens} of ${hud.maxShurikens}`}>
                  {Array.from({ length: hud.maxShurikens }).map((_, i) => (
                    <ShurikenIcon key={i} active={i < hud.shurikens} />
                  ))}
                </div>
                <span className="font-mono text-[11px] tabular-nums text-slate-300/85">
                  {hud.shurikens}/{hud.maxShurikens}
                </span>
              </div>

              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-2">
                  <div className="w-24 h-1 bg-slate-800/80 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-75 ${
                        hud.dashReady >= 1 ? 'bg-slate-200' : 'bg-[#f2c879]/80'
                      }`}
                      style={{ width: `${Math.round(hud.dashReady * 100)}%` }}
                    />
                  </div>
                  <span className="text-[10px] font-mono text-slate-400">
                    Dash <span className="text-slate-600">Shift</span>
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-24 h-1 bg-slate-800/80 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-75 ${
                        hud.grappleReady >= 1
                          ? hud.canGrapple
                            ? 'bg-[#ffe17d]'
                            : 'bg-slate-400'
                          : 'bg-[#f2c879]/60'
                      }`}
                      style={{ width: `${Math.round(hud.grappleReady * 100)}%` }}
                    />
                  </div>
                  <span
                    className={`text-[10px] font-mono ${
                      hud.canGrapple && hud.grappleReady >= 1 ? 'text-[#ffe17d]' : 'text-slate-400'
                    }`}
                  >
                    Grapple <span className="text-slate-600">Q</span>
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-24 h-1 bg-slate-800/80 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-75 ${
                        hud.skyLeapReady >= 1 ? 'bg-[#9bd3f7]' : 'bg-[#9bd3f7]/50'
                      }`}
                      style={{ width: `${Math.round(hud.skyLeapReady * 100)}%` }}
                    />
                  </div>
                  <span className="text-[10px] font-mono text-slate-400">
                    Sky Leap <span className="text-slate-600">C</span>
                  </span>
                </div>
              </div>
            </div>

            {/* Center: Distance, Score, Combo, Pursuers */}
            <div className="flex flex-col items-center">
              <div className="flex items-baseline gap-4 sm:gap-6 font-mono tabular-nums">
                <div className="text-center">
                  <div className="text-2xl sm:text-3xl font-semibold text-slate-50 leading-none">
                    {hud.distance}
                    <span className="text-xs font-normal text-slate-400 ml-0.5">m</span>
                  </div>
                </div>
                <span className="text-slate-600" aria-hidden="true">/</span>
                <div className="text-center">
                  <div className="text-2xl sm:text-3xl font-semibold text-[#f2c879] leading-none">
                    {hud.score.toLocaleString()}
                  </div>
                </div>
              </div>

              <div className="mt-1.5 flex items-center gap-2.5 text-xs text-slate-300/90 font-mono tabular-nums">
                <span>
                  Hunters: <strong className="text-slate-100">{hud.pursuers}</strong>
                </span>
                {hud.hasCrown && (
                  <>
                    <span aria-hidden="true" className="text-slate-600">·</span>
                    <span className="inline-flex items-center gap-1 text-[#ffe17d] font-semibold">
                      <Crown className="w-3.5 h-3.5" />
                      Crown
                    </span>
                  </>
                )}
                {hud.combo > 1 && (
                  <>
                    <span aria-hidden="true" className="text-slate-600">·</span>
                    <span className="text-[#f2c879] font-semibold">
                      {hud.combo}x Flow
                    </span>
                  </>
                )}
              </div>

              {/* Full-length journey progress bar */}
              <div className="mt-2 w-48 sm:w-64 flex flex-col gap-1">
                <div className="relative h-0.5 bg-slate-700/70">
                  <div
                    className="h-full bg-[#f2c879] transition-all duration-100"
                    style={{ width: `${Math.round(hud.progress * 100)}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[9px] font-mono tracking-wider uppercase text-slate-400">
                  {ACT_LABELS.map((item) => (
                    <span
                      key={item.id}
                      className={hud.act === item.id ? 'text-[#f2c879] font-semibold' : 'text-slate-500'}
                    >
                      {item.label}
                    </span>
                  ))}
                </div>
              </div>

              {hud.combo > 1 && (
                <div className="mt-1 w-28 h-0.5 bg-slate-800/80 overflow-hidden">
                  <div
                    className="h-full bg-[#f2c879]"
                    style={{ width: `${Math.round(hud.comboTimer * 100)}%` }}
                  />
                </div>
              )}
            </div>

            {/* Right: Rig, Graphics Quality, Audio, Pause */}
            <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2 min-w-[140px] justify-end">
              <button
                type="button"
                onClick={() => engineRef.current?.cycleCameraMode()}
                className="inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-mono text-[#9bd3f7] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f2c879]"
                title="Cycle 3D camera angle (T)"
              >
                <Video className="w-3.5 h-3.5" />
                <span>
                  {hud.cameraMode === 'sekiro' ? 'Sekiro' : hud.cameraMode === 'side' ? 'Side' : '3/4'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.toggleSkeleton()}
                className={`inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-mono transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f2c879] ${
                  hud.showSkeleton ? 'text-[#f2c879]' : 'text-slate-300 hover:text-white'
                }`}
                title="Toggle skeleton bone rig overlay (V)"
                aria-pressed={hud.showSkeleton}
              >
                <Bone className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Rig</span>
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.toggleQuality()}
                className="hidden sm:inline-flex items-center px-2 py-1.5 text-[11px] font-mono text-slate-300 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f2c879]"
                title="Toggle graphics quality"
              >
                {hud.quality === 'ultra' ? 'Ultra' : 'High'}
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.toggleMusicMute()}
                aria-label={hud.musicMuted ? 'Unmute music' : 'Mute music'}
                title={hud.musicMuted ? 'Unmute music (N)' : 'Mute music (N)'}
                className={`p-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f2c879] ${
                  hud.musicMuted ? 'text-slate-500 hover:text-slate-200' : 'text-[#f2c879] hover:text-white'
                }`}
              >
                <Music className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.toggleMute()}
                aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
                className="p-2 text-slate-200 hover:text-white transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f2c879]"
              >
                {hud.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.togglePause()}
                aria-label="Pause game"
                className="p-2 text-slate-200 hover:text-white transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f2c879]"
              >
                <Pause className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Samurai Boss Health Bar */}
          {hud.bossActive && !hud.bossDefeated && (
            <div className="absolute bottom-14 left-1/2 -translate-x-1/2 z-10 pointer-events-none w-[min(420px,82vw)] flex flex-col items-center gap-1.5">
              <div className="w-full flex items-baseline justify-between font-mono text-xs tracking-wider uppercase text-slate-100 drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]">
                <span className="text-[#f28272] font-semibold">Palace Samurai Captain</span>
                <span className="text-slate-300 tabular-nums">
                  {hud.bossHp}/{hud.bossMaxHp}
                </span>
              </div>
              <div className="w-full h-2 bg-slate-950/85 border border-[#f2c879]/35 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#8f1f18] via-[#d43c2f] to-[#f2b35e] transition-all duration-100"
                  style={{ width: `${Math.round((hud.bossHp / hud.bossMaxHp) * 100)}%` }}
                />
              </div>
              <span className="text-[10px] font-mono text-slate-300/80">
                Slash during his golden wind-up to clash blades
              </span>
            </div>
          )}

          {/* Contextual objective cue after boss falls or crown reclaimed */}
          {hud.bossDefeated && !hud.hasCrown && (
            <div className="absolute top-28 left-1/2 -translate-x-1/2 z-10 pointer-events-none inline-flex items-center gap-2 font-mono text-xs tracking-wider text-[#ffe17d] drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)]">
              <Crown className="w-4 h-4" />
              Claim Your Crown on the Pedestal
            </div>
          )}
          {hud.isSwimming && (
            <div className="absolute top-28 left-1/2 -translate-x-1/2 z-10 pointer-events-none inline-flex items-center gap-2 font-mono text-xs tracking-wider text-[#d8f1ff] drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)]">
              {hud.hasCrown
                ? 'Swim to the trees (W A S D Swim · Ctrl Dive · Space Breach) →'
                : 'Swimming in River (W A S D Swim · Ctrl Dive · Space Leap Out)'}
            </div>
          )}
          {hud.hasCrown && !hud.isSwimming && (
            <div className="absolute top-28 left-1/2 -translate-x-1/2 z-10 pointer-events-none inline-flex items-center gap-2 font-mono text-xs tracking-wider text-[#d8f1ff] drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)]">
              Climb the Palace Roof & Leap into the Moonlit River →
            </div>
          )}

          {/* Sekiro-style 3D Lock-On Diamond Reticle */}
          {hud.lockedTarget && hud.lockedTarget.active && (
            <div
              className="absolute z-10 pointer-events-none -translate-x-1/2 -translate-y-1/2"
              style={{
                left: `${hud.lockedTarget.x}px`,
                top: `${hud.lockedTarget.y}px`,
              }}
            >
              <div
                className={`relative flex items-center justify-center w-8 h-8 rotate-45 border ${
                  hud.lockedTarget.isBoss
                    ? 'border-[#ff7b6b]/85 shadow-[0_0_16px_rgba(255,100,80,0.75)]'
                    : 'border-[#ffe28a]/85 shadow-[0_0_14px_rgba(255,226,138,0.7)]'
                }`}
              >
                <div
                  className={`w-2.5 h-2.5 ${
                    hud.lockedTarget.isBoss ? 'bg-[#ff9485]' : 'bg-[#fff7d6]'
                  } shadow-[0_0_10px_#ffffff]`}
                />
              </div>
            </div>
          )}

          {/* Contextual quiet prompt when beside a climbable ladder */}
          {(hud.nearLadder || hud.isOnLadder) && !isTouchDevice && (
            <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-10 pointer-events-none font-mono text-xs text-[#f5d28f] tracking-wide drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)]">
              {hud.isOnLadder ? 'W / S Climb · Space Jump Off' : 'Hold W or S to Climb Ladder'}
            </div>
          )}

          {/* Responsive touch controls (only rendered on touch devices) */}
          {isTouchDevice && (
            <div className="absolute inset-x-0 bottom-0 z-20 flex items-end justify-between px-4 pb-5 pointer-events-none">
              {/* Directional Pad */}
              <div className="grid grid-cols-3 gap-1.5 pointer-events-auto">
                <div />
                <button
                  type="button"
                  aria-label="Climb up"
                  {...bindTouch('up')}
                  className="w-12 h-12 rounded-sm bg-slate-950/65 border border-white/15 flex items-center justify-center text-slate-100 active:bg-slate-800/80"
                >
                  <ChevronUp className="w-5 h-5" />
                </button>
                <div />
                <button
                  type="button"
                  aria-label="Move left"
                  {...bindTouch('left')}
                  className="w-12 h-12 rounded-sm bg-slate-950/65 border border-white/15 flex items-center justify-center text-slate-100 active:bg-slate-800/80"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  aria-label="Slide or climb down"
                  {...bindTouch('down')}
                  className="w-12 h-12 rounded-sm bg-slate-950/65 border border-white/15 flex items-center justify-center text-slate-100 active:bg-slate-800/80"
                >
                  <ChevronDown className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  aria-label="Move right"
                  {...bindTouch('right')}
                  className="w-12 h-12 rounded-sm bg-slate-950/65 border border-white/15 flex items-center justify-center text-slate-100 active:bg-slate-800/80"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </div>

              {/* Action Pad */}
              <div className="grid grid-cols-3 gap-2 pointer-events-auto">
                <button
                  type="button"
                  aria-label="Grapple hook"
                  {...bindTouch('grapple')}
                  className={`w-12 h-12 rounded-sm bg-slate-950/65 border flex flex-col items-center justify-center active:bg-slate-800/80 text-[9px] font-mono gap-0.5 ${
                    hud.canGrapple && hud.grappleReady >= 1
                      ? 'border-[#ffe17d]/70 text-[#ffe17d]'
                      : 'border-white/15 text-slate-400'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Hook</span>
                </button>
                <button
                  type="button"
                  aria-label="Throw shuriken"
                  {...bindTouch('throw')}
                  className="w-12 h-12 rounded-sm bg-slate-950/65 border border-[#f2c879]/35 flex flex-col items-center justify-center text-[#f2c879] active:bg-slate-800/80 text-[9px] font-mono gap-0.5"
                >
                  <ShurikenIcon active={hud.shurikens > 0} />
                  <span>Throw</span>
                </button>
                <button
                  type="button"
                  aria-label="Katana slash"
                  {...bindTouch('slash')}
                  className="w-12 h-12 rounded-sm bg-[#c9382e]/85 border border-[#f28272]/40 flex flex-col items-center justify-center text-white active:bg-[#dc453a] text-[9px] font-mono gap-0.5"
                >
                  <Sword className="w-4 h-4" />
                  <span>Slash</span>
                </button>
                <button
                  type="button"
                  aria-label="Sky leap"
                  {...bindTouch('skyleap')}
                  className="w-12 h-12 rounded-sm bg-slate-950/65 border border-[#9bd3f7]/35 flex flex-col items-center justify-center text-[#9bd3f7] active:bg-slate-800/80 text-[9px] font-mono gap-0.5"
                >
                  <ChevronUp className="w-4 h-4" />
                  <span>Sky</span>
                </button>
                <button
                  type="button"
                  aria-label="Shadow dash"
                  {...bindTouch('dash')}
                  className="w-12 h-12 rounded-sm bg-slate-950/65 border border-white/20 flex flex-col items-center justify-center text-slate-100 active:bg-slate-800/80 text-[9px] font-mono gap-0.5"
                >
                  <Wind className="w-4 h-4" />
                  <span>Dash</span>
                </button>
                <button
                  type="button"
                  aria-label="Jump"
                  {...bindTouch('jump')}
                  className="w-12 h-12 rounded-sm bg-slate-900/80 border border-white/30 flex flex-col items-center justify-center text-white active:bg-slate-700 text-[9px] font-mono gap-0.5"
                >
                  <ChevronUp className="w-5 h-5" />
                  <span>Jump</span>
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* PAUSED OVERLAY */}
      {hud.state === 'PAUSED' && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-[#060a12]/88 px-6">
          <h2
            className="text-4xl font-bold tracking-wider text-slate-50"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Paused
          </h2>
          <p className="mt-2 font-mono text-xs text-slate-400 tabular-nums">
            {hud.distance}m · {hud.score.toLocaleString()} pts · {hud.defeats} defeated
          </p>

          <div className="mt-8 flex flex-col gap-3 w-56">
            <button
              type="button"
              onClick={() => engineRef.current?.togglePause()}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-[#c9382e] hover:bg-[#dc453a] text-white text-sm font-semibold rounded-sm transition-colors cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              Resume
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.startGame()}
              className="inline-flex items-center justify-center gap-2 px-6 py-2.5 bg-slate-900/80 hover:bg-slate-800 border border-white/15 text-slate-100 text-sm font-medium rounded-sm transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Restart
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.goToTitle()}
              className="px-6 py-2.5 text-slate-400 hover:text-slate-100 text-sm font-medium transition-colors cursor-pointer"
            >
              Title Menu
            </button>
          </div>
        </div>
      )}

      {/* GAME OVER OVERLAY */}
      {hud.state === 'GAME_OVER' && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-[#060a12]/90 px-6">
          {hud.isNewBest && (
            <p className="text-xs font-mono tracking-[0.2em] text-[#f2c879] mb-2">
              New Best Run
            </p>
          )}
          <h2
            className="text-4xl sm:text-5xl font-bold tracking-wide text-slate-50"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Pursuit Ended
          </h2>

          <div className="mt-8 grid grid-cols-2 sm:grid-cols-4 gap-x-10 gap-y-5 text-center border-y border-white/10 py-6 font-mono tabular-nums">
            <div>
              <div className="text-[11px] text-slate-400">Distance</div>
              <div className="text-2xl font-semibold text-slate-50 mt-1">{hud.distance}m</div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">Score</div>
              <div className="text-2xl font-semibold text-[#f2c879] mt-1">{hud.score.toLocaleString()}</div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">Defeated</div>
              <div className="text-2xl font-semibold text-slate-50 mt-1">{hud.defeats}</div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">Deflects</div>
              <div className="text-2xl font-semibold text-slate-50 mt-1">{hud.deflects}</div>
            </div>
          </div>

          <p className="mt-4 font-mono text-xs text-slate-400 tabular-nums">
            Best Distance {hud.bestDistance}m · High Score {hud.bestScore.toLocaleString()}
          </p>

          <div className="mt-7 flex items-center gap-4">
            <button
              type="button"
              onClick={() => engineRef.current?.startGame()}
              className="inline-flex items-center gap-2 px-8 py-3 bg-[#c9382e] hover:bg-[#dc453a] active:scale-[0.98] text-white text-sm font-semibold rounded-sm shadow-[0_8px_24px_rgba(201,56,46,0.38)] transition-all cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Play Again
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.goToTitle()}
              className="px-5 py-3 text-slate-300 hover:text-white text-sm font-medium transition-colors cursor-pointer"
            >
              Title Menu
            </button>
          </div>
        </div>
      )}
      {/* VICTORY ENDING OVERLAY */}
      {hud.state === 'VICTORY' && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-[#060d18]/90 px-6">
          <div className="inline-flex items-center gap-2 text-xs font-mono tracking-[0.22em] uppercase text-[#ffe17d] mb-2">
            <Crown className="w-4 h-4" />
            Crown Reclaimed
          </div>
          <h2
            className="text-4xl sm:text-5xl font-bold tracking-wide text-slate-50 text-center"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Escape Complete
          </h2>
          <p className="mt-2 text-sm text-slate-300 text-center max-w-md">
            You shattered the palace guard, struck down the Samurai Captain, and plunged into the
            moonlit river with your crown intact.
          </p>

          <div className="mt-7 grid grid-cols-2 sm:grid-cols-3 gap-x-10 gap-y-5 text-center border-y border-white/10 py-6 font-mono tabular-nums">
            <div>
              <div className="text-[11px] text-slate-400">Score</div>
              <div className="text-2xl font-semibold text-[#f2c879] mt-1">
                {hud.score.toLocaleString()}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">Time</div>
              <div className="text-2xl font-semibold text-slate-50 mt-1">
                {formatTime(hud.runTimeSec)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">Distance</div>
              <div className="text-2xl font-semibold text-slate-50 mt-1">{hud.distance}m</div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">Defeated</div>
              <div className="text-2xl font-semibold text-slate-50 mt-1">{hud.defeats}</div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">Sword Clashes</div>
              <div className="text-2xl font-semibold text-[#ffe394] mt-1">{hud.clashes}</div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">Objects Smashed</div>
              <div className="text-2xl font-semibold text-slate-50 mt-1">{hud.objectsBroken}</div>
            </div>
          </div>

          <p className="mt-4 font-mono text-xs text-slate-400 tabular-nums">
            {hud.isNewBest ? 'New Best Record · ' : ''}High Score {hud.bestScore.toLocaleString()}
          </p>

          <div className="mt-7 flex items-center gap-4">
            <button
              type="button"
              onClick={() => engineRef.current?.startGame()}
              className="inline-flex items-center gap-2 px-8 py-3 bg-[#c9382e] hover:bg-[#dc453a] active:scale-[0.98] text-white text-sm font-semibold rounded-sm shadow-[0_8px_24px_rgba(201,56,46,0.38)] transition-all cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Play Again
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.goToTitle()}
              className="px-5 py-3 text-slate-300 hover:text-white text-sm font-medium transition-colors cursor-pointer"
            >
              Title Menu
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
