import { useEffect, useState } from 'react';
import { Award, Play, RotateCcw } from 'lucide-react';
import { getMissionSummary } from '../engine/missions';
import { getRoomById } from '../game/rooms';
import { RoomId, VirtualState } from '../types/game';
import RoomCanvas from './RoomCanvas';

interface TitleScreenProps {
  previewState: VirtualState;
  hasSavedGame: boolean;
  savedRoomId?: RoomId;
  onStartNew: (examMode: boolean) => void;
  onContinue: () => void;
}

function isInteractiveElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (
    tag === 'BUTTON' ||
    tag === 'INPUT' ||
    tag === 'A' ||
    tag === 'SELECT' ||
    tag === 'TEXTAREA' ||
    tag === 'LABEL'
  ) {
    return true;
  }
  return Boolean(target.closest('button, a, input, select, textarea, [role="button"]'));
}

export default function TitleScreen({
  previewState,
  hasSavedGame,
  savedRoomId = 'almacen',
  onStartNew,
  onContinue,
}: TitleScreenProps) {
  const [examMode, setExamMode] = useState(false);
  const summary = getMissionSummary(previewState);
  const savedRoom = getRoomById(savedRoomId);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isInteractiveElement(e.target)) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (hasSavedGame) {
          onContinue();
        } else {
          onStartNew(examMode);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [examMode, hasSavedGame, onContinue, onStartNew]);

  return (
    <main className="relative w-full h-full bg-[#171923] overflow-hidden select-none">
      {/* Live illuminated isometric Almacén canvas backdrop */}
      <div className="absolute inset-0">
        <RoomCanvas
          roomId="almacen"
          state={previewState}
          selectedHotspotId={null}
          onSelectHotspot={() => {}}
          interactive={false}
        />
      </div>

      {/* Measured dark vignette scrim preserving live illuminated server room on the right */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(90deg, rgba(23,25,35,0.94) 0%, rgba(23,25,35,0.82) 38%, rgba(23,25,35,0.14) 72%, rgba(23,25,35,0.35) 100%)',
        }}
      />

      {/* Asymmetric left title lockup over calm negative space */}
      <div className="relative z-10 h-full max-w-[1280px] mx-auto px-6 sm:px-14 flex flex-col justify-between py-8 sm:py-10">
        <div />

        <div className="max-w-xl space-y-5">
          {/* Bespoke pixel-styled clinical shield SVG emblem */}
          <div className="flex items-center gap-4">
            <svg
              viewBox="0 0 32 32"
              className="w-14 h-14 shrink-0 pixelated"
              shapeRendering="crispEdges"
              aria-hidden="true"
            >
              <rect x="4" y="2" width="24" height="28" fill="#171923" />
              <rect x="6" y="4" width="20" height="22" fill="#2B3347" />
              <rect x="8" y="6" width="16" height="18" fill="#3FB892" />
              {/* Clinical cross */}
              <rect x="14" y="9" width="4" height="12" fill="#E9EFF7" />
              <rect x="10" y="13" width="12" height="4" fill="#E9EFF7" />
              {/* Corner accent pixels */}
              <rect x="6" y="4" width="4" height="2" fill="#E9EFF7" />
              <rect x="22" y="24" width="4" height="2" fill="#F2B84B" />
            </svg>
            <div>
              <h1 className="font-pixel-title text-2xl sm:text-3xl text-[#E9EFF7] leading-tight tracking-tight">
                FISIOS
              </h1>
              <p className="font-pixel text-sm sm:text-base text-[#3FB892] mt-1">
                Auditoría N0 · Ciberseguridad Clínica
              </p>
            </div>
          </div>

          <p className="font-mono-ui text-sm text-[#CFD9E8] leading-relaxed max-w-md">
            Recorre las 5 salas de la clínica de fisioterapia, asegura el servidor{' '}
            <span className="text-[#3FB892]">srv-fisios</span> en tu portátil V1 y resuelve con Marta el plan de protección con 700 € de presupuesto.
          </p>

          {/* Exam mode (No Hints) selector */}
          <label className="inline-flex items-center gap-2.5 cursor-pointer font-mono-ui text-xs text-[#CFD9E8] hover:text-[#E9EFF7]">
            <input
              type="checkbox"
              checked={examMode}
              onChange={(e) => setExamMode(e.target.checked)}
              data-testid="exam-mode-toggle"
              className="w-4 h-4 accent-[#F2B84B] cursor-pointer"
            />
            <Award className="w-4 h-4 text-[#F2B84B] shrink-0" aria-hidden="true" />
            <span>
              <strong className="text-[#F2B84B]">Modo Examen (Sin pistas)</strong> ·
              Medalla dorada en el informe final
            </span>
          </label>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              data-start="true"
              onClick={() => onStartNew(examMode)}
              className="pixel-btn inline-flex items-center gap-2.5 px-6 py-3 bg-[#3FB892] text-[#171923] hover:bg-[#E9EFF7] font-pixel text-xs sm:text-sm cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E9EFF7]"
            >
              <Play className="w-4 h-4 fill-current" aria-hidden="true" />
              <span>Iniciar Auditoría</span>
            </button>

            {hasSavedGame && (
              <button
                type="button"
                data-testid="title-continue-btn"
                onClick={onContinue}
                className="pixel-btn inline-flex items-center gap-2 px-5 py-3 bg-[#2B3347] text-[#E9EFF7] hover:bg-[#3D4862] font-pixel text-xs sm:text-sm cursor-pointer focus-visible:outline-2 focus-visible:outline-[#3FB892]"
              >
                <RotateCcw className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  Continuar · {savedRoom.shortName} · {summary.requiredDone}/{summary.requiredTotal} objetivos
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Single flat borderless control hint */}
        <p className="font-mono-ui text-xs text-[#A4B4CC]">
          Enter / Espacio Iniciar · Teclas 1–5 cambiar sala · Esc cerrar paneles
        </p>
      </div>
    </main>
  );
}
