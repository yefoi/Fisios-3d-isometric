import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  ChevronDown,
  ClipboardList,
  Euro,
  FileCheck2,
  Menu,
  Terminal,
  Type,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AuditIndexBreakdown } from '../data/dialogues';
import { getRoomById } from '../game/rooms';
import { RoomId } from '../types/game';

export type ActivePanel =
  | null
  | 'terminal'
  | 'snapshots'
  | 'dossier'
  | 'budget';

interface HudBarProps {
  currentRoom: RoomId;
  currentAct: 1 | 2 | 3;
  auditedCount: number;
  totalFindings: number;
  auditIndex: number;
  auditBreakdown: AuditIndexBreakdown;
  lastScoredAction?: string;
  examMode: boolean;
  activePanel: ActivePanel;
  onTogglePanel: (panel: ActivePanel) => void;
  onOpenReport: () => void;
  muted: boolean;
  volume: number;
  onToggleMute: () => void;
  onVolumeChange: (vol: number) => void;
  textSize: 'normal' | 'large';
  onToggleTextSize: () => void;
  sudoBroken: boolean;
}

export default function HudBar({
  currentRoom,
  currentAct,
  auditedCount,
  totalFindings,
  auditIndex,
  auditBreakdown,
  lastScoredAction,
  examMode,
  activePanel,
  onTogglePanel,
  onOpenReport,
  muted,
  volume,
  onToggleMute,
  onVolumeChange,
  textSize,
  onToggleTextSize,
  sudoBroken,
}: HudBarProps) {
  const room = getRoomById(currentRoom);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [volumeOpen, setVolumeOpen] = useState(false);
  const [indexOpen, setIndexOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const volRef = useRef<HTMLDivElement>(null);
  const indexRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOutsideClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMobileMenuOpen(false);
      }
      if (volRef.current && !volRef.current.contains(e.target as Node)) {
        setVolumeOpen(false);
      }
      if (indexRef.current && !indexRef.current.contains(e.target as Node)) {
        setIndexOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutsideClick);
    return () => document.removeEventListener('mousedown', onOutsideClick);
  }, []);

  const navBtnClass = (panel: ActivePanel, highlightDanger = false) => {
    const isActive = activePanel === panel;
    return [
      'pixel-btn inline-flex items-center gap-1.5 px-2 py-1.5 text-[10.5px] font-pixel whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#3FB892]',
      isActive
        ? 'bg-[#3FB892] text-[#171923] border-[#E9EFF7]'
        : highlightDanger
        ? 'bg-[#9E3232] text-[#E9EFF7] hover:bg-[#E85656]'
        : 'bg-[#2B3347] text-[#E9EFF7] hover:bg-[#3D4862]',
    ].join(' ');
  };

  const selectMobilePanel = (panel: ActivePanel) => {
    setMobileMenuOpen(false);
    onTogglePanel(activePanel === panel ? null : panel);
  };

  return (
    <header
      className="no-print h-12 w-full bg-[#171923] border-b-2 border-[#3D4862] px-2.5 sm:px-3 flex items-center justify-between gap-2 shrink-0 z-40 select-none relative"
      aria-label="Barra de control de auditoría"
    >
      {/* Left: Active room title & always-visible Situaciones counter */}
      <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
        <span className="font-pixel text-[11px] sm:text-xs lg:text-sm text-[#E9EFF7] tracking-tight truncate">
          <span className="lg:hidden">{room.shortName}</span>
          <span className="hidden lg:inline">{room.name}</span>
        </span>
        <span className="text-[#556482] shrink-0" aria-hidden="true">
          ·
        </span>
        <span
          className="font-mono-ui text-[11px] sm:text-xs text-[#CFD9E8] whitespace-nowrap shrink-0"
          data-testid="hud-findings-counter"
          title="Situaciones auditadas o corregidas"
        >
          {auditedCount}/{totalFindings}
        </span>
        <span className="hidden lg:inline text-[#556482]" aria-hidden="true">
          ·
        </span>
        <span className="hidden lg:inline font-pixel text-[10.5px] text-[#3FB892] whitespace-nowrap shrink-0">
          Acto {currentAct}/3
        </span>
        <span className="hidden xl:inline text-[#556482]" aria-hidden="true">
          ·
        </span>
        <div ref={indexRef} className="hidden xl:block relative shrink-0">
          <button
            type="button"
            onClick={() => setIndexOpen((v) => !v)}
            aria-expanded={indexOpen}
            data-testid="hud-audit-index"
            className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-[#1F2433] border border-[#2A6B5C] hover:border-[#3FB892] font-mono-ui text-xs text-[#3FB892] whitespace-nowrap cursor-pointer"
            title="Ver desglose del Índice de Auditoría (55 misiones · 20 hallazgos · 25 diálogos)"
          >
            <span>Índice {auditIndex}/100</span>
            <ChevronDown className="w-3 h-3" aria-hidden="true" />
          </button>

          {indexOpen && (
            <div
              data-testid="hud-audit-index-popover"
              className="absolute left-0 top-9 z-50 w-72 pixel-panel bg-[#1F2433] p-3 space-y-2 font-mono-ui text-[11px] text-[#E9EFF7]"
            >
              <div className="font-pixel text-[10px] text-[#3FB892] border-b border-[#2B3347] pb-1.5 flex items-center justify-between">
                <span>Desglose Índice</span>
                <span>{auditIndex}/100</span>
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[#CFD9E8]">Misiones técnicas</span>
                  <strong className="text-[#3FB892]">
                    {auditBreakdown.missionPts}/{auditBreakdown.missionMax}
                  </strong>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#CFD9E8]">Hallazgos Dossier</span>
                  <strong className="text-[#F2B84B]">
                    {auditBreakdown.findingPts}/{auditBreakdown.findingMax}
                  </strong>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#CFD9E8]">Diálogos criterio</span>
                  <strong className="text-[#E9EFF7]">
                    {auditBreakdown.dialoguePts}/{auditBreakdown.dialogueMax}
                  </strong>
                </div>
              </div>
              <div className="pt-1.5 border-t border-[#2B3347] text-[10.5px] text-[#A4B4CC]">
                <span className="text-[#798AA8] block">Última acción puntuada:</span>
                <span className="text-[#E9EFF7]" data-testid="hud-last-scored-action">
                  {lastScoredAction || 'Sin acciones puntuadas todavía'}
                </span>
              </div>
            </div>
          )}
        </div>
        {examMode && (
          <span
            className="px-1.5 py-0.5 bg-[#C77D26]/30 border border-[#F2B84B] font-pixel text-[9px] text-[#F2B84B] whitespace-nowrap shrink-0"
            data-testid="hud-exam-badge"
          >
            EXAMEN
          </span>
        )}
      </div>

      {/* Right: Desktop & Tablet tools (>= md) */}
      <nav
        className="hidden md:flex items-center gap-1.5 shrink-0"
        aria-label="Herramientas de auditoría"
      >
        <button
          type="button"
          onClick={() =>
            onTogglePanel(activePanel === 'terminal' ? null : 'terminal')
          }
          className={navBtnClass('terminal')}
          aria-pressed={activePanel === 'terminal'}
        >
          <Terminal className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>V1-Terminal</span>
        </button>

        <button
          type="button"
          onClick={() =>
            onTogglePanel(activePanel === 'snapshots' ? null : 'snapshots')
          }
          className={navBtnClass('snapshots', sudoBroken)}
          aria-pressed={activePanel === 'snapshots'}
          title="Instantáneas"
        >
          <Camera className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span className="hidden lg:inline">Instantáneas</span>
        </button>

        <button
          type="button"
          onClick={() =>
            onTogglePanel(activePanel === 'dossier' ? null : 'dossier')
          }
          className={navBtnClass('dossier')}
          aria-pressed={activePanel === 'dossier'}
        >
          <ClipboardList className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Dossier</span>
        </button>

        <button
          type="button"
          onClick={() =>
            onTogglePanel(activePanel === 'budget' ? null : 'budget')
          }
          className={navBtnClass('budget')}
          aria-pressed={activePanel === 'budget'}
        >
          <Euro className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Presupuesto</span>
        </button>

        <button
          type="button"
          onClick={onOpenReport}
          data-testid="hud-open-report"
          className="pixel-btn inline-flex items-center gap-1.5 px-2 py-1.5 text-[10.5px] font-pixel whitespace-nowrap shrink-0 cursor-pointer bg-[#2A6B5C] text-[#E9EFF7] hover:bg-[#3FB892] hover:text-[#171923]"
        >
          <FileCheck2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span className="hidden lg:inline">Informe</span>
        </button>

        {/* Reading text size toggle A / A+ */}
        <button
          type="button"
          onClick={onToggleTextSize}
          data-testid="hud-text-size-toggle"
          aria-pressed={textSize === 'large'}
          aria-label={
            textSize === 'large'
              ? 'Cambiar tamaño de lectura a normal'
              : 'Aumentar tamaño de texto de lectura'
          }
          title={textSize === 'large' ? 'Texto grande activo (clic para normal)' : 'Aumentar texto de lectura (A+)'}
          className={`pixel-btn inline-flex items-center gap-1 px-2 py-1.5 text-[10px] font-pixel cursor-pointer shrink-0 ${
            textSize === 'large'
              ? 'bg-[#F2B84B] text-[#171923]'
              : 'bg-[#2B3347] text-[#CFD9E8] hover:bg-[#3D4862]'
          }`}
        >
          <Type className="w-3 h-3 shrink-0" aria-hidden="true" />
          <span>{textSize === 'large' ? 'A+' : 'A'}</span>
        </button>

        {/* Mute + Volume popover */}
        <div ref={volRef} className="relative flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onToggleMute}
            data-testid="hud-mute-btn"
            aria-label={muted ? 'Activar sonido' : 'Silenciar sonido'}
            title={muted ? 'Activar sonido' : `Silenciar sonido (volumen ${Math.round(volume * 100)}%)`}
            className="pixel-btn p-1.5 bg-[#2B3347] text-[#CFD9E8] hover:bg-[#3D4862] cursor-pointer shrink-0"
          >
            {muted || volume === 0 ? (
              <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setVolumeOpen((v) => !v)}
            aria-expanded={volumeOpen}
            aria-label="Ajustar volumen"
            title="Ajustar volumen"
            data-testid="hud-volume-toggle"
            className="hidden xl:inline-flex items-center px-1.5 py-1 bg-[#1F2433] border border-[#3D4862] text-[10px] font-mono-ui text-[#A4B4CC] hover:text-[#E9EFF7] cursor-pointer"
          >
            {muted ? '0%' : `${Math.round(volume * 100)}%`}
          </button>

          {volumeOpen && (
            <div
              data-testid="hud-volume-popover"
              className="absolute right-0 top-10 z-50 pixel-panel p-2.5 w-44 bg-[#1F2433] space-y-1.5"
            >
              <div className="flex items-center justify-between text-[10.5px] font-mono-ui text-[#CFD9E8]">
                <label htmlFor="hud-volume-range">Volumen</label>
                <span className="text-[#3FB892]">{muted ? '0%' : `${Math.round(volume * 100)}%`}</span>
              </div>
              <input
                id="hud-volume-range"
                type="range"
                min={0}
                max={100}
                step={5}
                value={muted ? 0 : Math.round(volume * 100)}
                onChange={(e) => onVolumeChange(Number(e.target.value) / 100)}
                className="w-full accent-[#3FB892] cursor-pointer"
              />
            </div>
          )}
        </div>
      </nav>

      {/* Right: Compact Mobile Controls (< md) — zero clipping at 390px */}
      <div className="flex md:hidden items-center gap-1.5 shrink-0" ref={menuRef}>
        <button
          type="button"
          onClick={() => selectMobilePanel('terminal')}
          aria-label="V1-Terminal"
          aria-pressed={activePanel === 'terminal'}
          className={navBtnClass('terminal')}
        >
          <Terminal className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>V1</span>
        </button>

        <button
          type="button"
          onClick={onToggleMute}
          data-testid="hud-mute-btn-mobile"
          aria-label={muted ? 'Activar sonido' : 'Silenciar sonido'}
          className="pixel-btn p-1.5 bg-[#2B3347] text-[#CFD9E8] hover:bg-[#3D4862] cursor-pointer shrink-0"
        >
          {muted || volume === 0 ? (
            <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
          ) : (
            <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setMobileMenuOpen((v) => !v)}
          aria-expanded={mobileMenuOpen}
          aria-label="Abrir menú de herramientas"
          data-testid="hud-mobile-menu-btn"
          className={`pixel-btn inline-flex items-center gap-1 px-2 py-1.5 text-[10.5px] font-pixel cursor-pointer shrink-0 ${
            mobileMenuOpen || (activePanel && activePanel !== 'terminal')
              ? 'bg-[#3FB892] text-[#171923]'
              : 'bg-[#2B3347] text-[#E9EFF7]'
          }`}
        >
          {mobileMenuOpen ? (
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          ) : (
            <Menu className="w-3.5 h-3.5" aria-hidden="true" />
          )}
          <span>Menú</span>
        </button>

        {mobileMenuOpen && (
          <div
            data-testid="hud-mobile-menu-drawer"
            className="absolute right-2 top-12 z-50 w-56 pixel-panel bg-[#1F2433] p-2 space-y-1.5 font-mono-ui text-xs"
          >
            <div className="px-2 py-1.5 text-[10.5px] text-[#A4B4CC] border-b border-[#2B3347] space-y-1">
              <div className="flex items-center justify-between">
                <span>Acto {currentAct}/3</span>
                <span className="text-[#3FB892] font-bold">Índice {auditIndex}/100</span>
              </div>
              <div className="text-[10px] text-[#798AA8] flex items-center justify-between">
                <span>Misiones {auditBreakdown.missionPts}/55</span>
                <span>Hallaz. {auditBreakdown.findingPts}/20</span>
                <span>Diál. {auditBreakdown.dialoguePts}/25</span>
              </div>
              {lastScoredAction && (
                <div className="text-[10px] text-[#CFD9E8] truncate">
                  Última: {lastScoredAction}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => selectMobilePanel('dossier')}
              className="w-full flex items-center gap-2 px-2.5 py-2 bg-[#2B3347] hover:bg-[#3D4862] text-[#E9EFF7] font-pixel text-[10.5px] cursor-pointer text-left"
            >
              <ClipboardList className="w-3.5 h-3.5 text-[#3FB892]" aria-hidden="true" />
              <span>Dossier ({auditedCount}/{totalFindings})</span>
            </button>

            <button
              type="button"
              onClick={() => selectMobilePanel('budget')}
              className="w-full flex items-center gap-2 px-2.5 py-2 bg-[#2B3347] hover:bg-[#3D4862] text-[#E9EFF7] font-pixel text-[10.5px] cursor-pointer text-left"
            >
              <Euro className="w-3.5 h-3.5 text-[#F2B84B]" aria-hidden="true" />
              <span>Presupuesto (700 €)</span>
            </button>

            <button
              type="button"
              onClick={() => selectMobilePanel('snapshots')}
              className={`w-full flex items-center gap-2 px-2.5 py-2 font-pixel text-[10.5px] cursor-pointer text-left ${
                sudoBroken
                  ? 'bg-[#9E3232] text-[#E9EFF7]'
                  : 'bg-[#2B3347] hover:bg-[#3D4862] text-[#E9EFF7]'
              }`}
            >
              <Camera className="w-3.5 h-3.5 text-[#3FB892]" aria-hidden="true" />
              <span>Instantáneas</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenReport();
              }}
              className="w-full flex items-center gap-2 px-2.5 py-2 bg-[#2A6B5C] hover:bg-[#3FB892] hover:text-[#171923] text-[#E9EFF7] font-pixel text-[10.5px] cursor-pointer text-left"
            >
              <FileCheck2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Informe A4</span>
            </button>

            <div className="pt-1.5 border-t border-[#2B3347] space-y-1.5 px-1">
              <button
                type="button"
                onClick={onToggleTextSize}
                className="w-full flex items-center justify-between px-2 py-1.5 bg-[#171923] border border-[#3D4862] text-[10.5px] text-[#CFD9E8] cursor-pointer"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Type className="w-3 h-3 text-[#3FB892]" aria-hidden="true" />
                  <span>Texto lectura</span>
                </span>
                <strong className="text-[#F2B84B]">
                  {textSize === 'large' ? 'Grande (A+)' : 'Normal (A)'}
                </strong>
              </button>

              <div className="px-2 py-1.5 bg-[#171923] border border-[#3D4862] space-y-1">
                <div className="flex items-center justify-between text-[10px] text-[#A4B4CC]">
                  <label htmlFor="hud-mobile-vol">Volumen</label>
                  <span>{muted ? '0%' : `${Math.round(volume * 100)}%`}</span>
                </div>
                <input
                  id="hud-mobile-vol"
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={muted ? 0 : Math.round(volume * 100)}
                  onChange={(e) => onVolumeChange(Number(e.target.value) / 100)}
                  className="w-full accent-[#3FB892]"
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
