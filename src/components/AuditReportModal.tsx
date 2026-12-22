import {
  Award,
  CheckCircle2,
  Download,
  FileText,
  RotateCcw,
  Terminal,
  X,
} from 'lucide-react';
import { REVIEW_DIALOGUES } from '../data/dialogues';
import {
  buildAuditReportData,
  buildAuditReportMarkdown,
  buildAuditReportText,
} from '../engine/auditReport';
import { soundFx } from '../game/sound';
import { VirtualState } from '../types/game';
import PixelPortrait from './PixelPortrait';

interface AuditReportModalProps {
  state: VirtualState;
  onClose: () => void;
  onStartNew: (examMode: boolean) => void;
  onLaunchBandit: () => void;
}

function downloadTextFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export default function AuditReportModal({
  state,
  onClose,
  onStartNew,
  onLaunchBandit,
}: AuditReportModalProps) {
  const data = buildAuditReportData(state);

  const handleExportMd = () => {
    soundFx.playSuccess();
    downloadTextFile(
      'fisios-informe-auditoria-n0.md',
      buildAuditReportMarkdown(state),
      'text/markdown'
    );
  };

  const handleExportTxt = () => {
    soundFx.playSuccess();
    downloadTextFile(
      'fisios-informe-auditoria-n0.txt',
      buildAuditReportText(state),
      'text/plain'
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Informe Final de Auditoría N0"
      data-testid="audit-report-modal"
      className="fixed inset-0 z-50 bg-[#171923]/88 flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
    >
      {/* Retro A4 Printed Technical Sheet */}
      <div className="w-full max-w-[780px] max-h-[92vh] flex flex-col bg-[#F3EFE4] text-[#171923] border-4 border-[#171923] shadow-[8px_8px_0_#0D1017] font-mono-ui overflow-hidden">
        {/* Top perforated / header bar */}
        <div className="bg-[#1F2433] text-[#E9EFF7] px-5 py-3.5 border-b-4 border-[#171923] flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="font-pixel text-xs sm:text-sm text-[#3FB892] tracking-tight">
              FISIOS · INFORME FINAL DE AUDITORÍA N0
            </div>
            <div className="text-[11px] text-[#A4B4CC] mt-0.5">
              Ficha Técnica A4 · Emitido: {data.generatedAt} · Host: srv-fisios / V1
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar informe de auditoría"
            className="p-1.5 text-[#A4B4CC] hover:text-[#E9EFF7] hover:bg-[#2B3347] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable A4 Document Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5 text-xs">
          {/* Executive Stamp & Audit Index Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 border-2 border-[#171923] bg-[#EAE4D3] p-3.5">
            <div className="sm:col-span-2 flex items-center gap-3">
              <div
                className={`w-12 h-12 flex items-center justify-center border-2 border-[#171923] shrink-0 ${
                  data.goldMedal
                    ? 'bg-[#F2B84B] text-[#171923]'
                    : 'bg-[#2A6B5C] text-[#F3EFE4]'
                }`}
              >
                <Award className="w-7 h-7" aria-hidden="true" />
              </div>
              <div>
                <div className="font-pixel text-[11px] uppercase text-[#171923]">
                  {data.goldMedal
                    ? 'MEDALLA DORADA · SIN PISTAS'
                    : data.examMode
                    ? 'AUDITORÍA MODO EXAMEN'
                    : 'AUDITORÍA N0 APROBADA'}
                </div>
                <div className="text-[11px] text-[#2B3347] mt-0.5">
                  Índice de Auditoría:{' '}
                  <strong className="font-pixel text-sm text-[#171923]">
                    {data.auditIndex}/100
                  </strong>
                </div>
              </div>
            </div>

            <div className="border-t sm:border-t-0 sm:border-l border-[#171923]/30 pt-2 sm:pt-0 sm:pl-3">
              <div className="text-[10px] uppercase text-[#3D4862] font-bold">
                Misiones / Dossier
              </div>
              <div className="font-pixel text-xs mt-1">
                {data.requiredDone}/{data.requiredTotal} · {data.findingsAudited}/
                {data.findingsTotal}
              </div>
              <div className="text-[10.5px] text-[#2A6B5C]">
                {data.findingsFixed} corregidas
              </div>
            </div>

            <div className="border-t sm:border-t-0 sm:border-l border-[#171923]/30 pt-2 sm:pt-0 sm:pl-3">
              <div className="text-[10px] uppercase text-[#3D4862] font-bold">
                Instantáneas / Pistas
              </div>
              <div className="font-pixel text-xs mt-1">
                {data.snapshotsUsed} snap · {data.hintsUsed} pistas
              </div>
              <div className="text-[10.5px] text-[#3D4862]">
                Reto Local: {data.banditSolvedCount}/8
              </div>
            </div>
          </div>

          {/* Section 1: Budget & Risk Decisions */}
          <section className="space-y-2">
            <h3 className="font-pixel text-[11px] uppercase border-b-2 border-[#171923] pb-1">
              1. Decisiones de Presupuesto y Riesgo (700 €/año)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11.5px]">
              <div className="border border-[#171923]/40 bg-[#FAF8F2] p-3 space-y-1">
                <div className="font-bold text-[#171923]">
                  Asignación aprobada por Marta
                </div>
                <p className="text-[#2B3347] leading-relaxed">
                  {data.budgetPlanLabel}
                </p>
              </div>
              <div className="border border-[#171923]/40 bg-[#FAF8F2] p-3 space-y-1">
                <div className="font-bold text-[#171923]">
                  Control físico · Toma RJ45 (Espera)
                </div>
                <p className="text-[#2B3347] leading-relaxed">
                  {data.rj45DecisionLabel}
                </p>
              </div>
            </div>
          </section>

          {/* Section 2: Technical Review Dialogues with 32x32 Pixel Portraits */}
          <section className="space-y-2">
            <h3 className="font-pixel text-[11px] uppercase border-b-2 border-[#171923] pb-1">
              2. Diálogos de Criterio Técnico ({data.dialogueCorrect}/{data.dialogueTotal}{' '}
              aciertos · {data.dialogueCompleted}/3 sellos)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {REVIEW_DIALOGUES.map((d) => {
                const prog = state.dialogueProgress?.[d.id];
                const sealed = Boolean(prog?.completed);
                const correct = prog?.correctCount ?? 0;
                return (
                  <div
                    key={d.id}
                    className="border border-[#171923]/50 bg-[#FAF8F2] p-2.5 flex items-center gap-2.5"
                  >
                    <PixelPortrait character={d.character} size={40} />
                    <div className="min-w-0">
                      <div className="font-bold text-[11px] truncate">
                        {d.speakerName}
                      </div>
                      <div className="text-[10.5px] text-[#3D4862]">
                        Aciertos: {correct}/{d.questions.length}
                      </div>
                      <div
                        className={`font-pixel text-[9.5px] mt-0.5 ${
                          sealed ? 'text-[#2A6B5C]' : 'text-[#9E3232]'
                        }`}
                      >
                        {sealed ? 'SELLADO ✓' : 'PENDIENTE'}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Section 3: 14 Situations Compact Table */}
          <section className="space-y-2">
            <h3 className="font-pixel text-[11px] uppercase border-b-2 border-[#171923] pb-1">
              3. Situaciones Resueltas y Auditadas ({data.findingsAudited}/14)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
              {state.findings.map((f) => {
                const badge =
                  f.status === 'corregido'
                    ? 'bg-[#2A6B5C] text-[#F3EFE4]'
                    : f.status === 'auditado'
                    ? 'bg-[#C77D26] text-[#F3EFE4]'
                    : 'bg-[#9E3232] text-[#F3EFE4]';
                return (
                  <div
                    key={f.id}
                    className="flex items-center justify-between gap-2 px-2 py-1 border border-[#171923]/25 bg-[#FAF8F2]"
                  >
                    <span className="truncate">
                      <strong>#{String(f.id).padStart(2, '0')}</strong> {f.shortLabel}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 font-pixel text-[9px] uppercase shrink-0 ${badge}`}
                    >
                      {f.status}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Post-game Bandit teaser */}
          <section className="border-2 border-dashed border-[#2A6B5C] bg-[#EAE4D3] p-3 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5 max-w-md">
              <div className="font-pixel text-[10.5px] text-[#171923] flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#2A6B5C]" aria-hidden="true" />
                <span>Post-Game desbloqueado · «Reto Local» (8 niveles tipo Bandit)</span>
              </div>
              <p className="text-[11px] text-[#2B3347]">
                Practica Linux sin <code className="font-bold">sudo</code> desde V1-Terminal con{' '}
                <code className="font-bold">su - nivel0</code> (clave{' '}
                <code className="font-bold">nivel0</code>) y anota tus avances en{' '}
                <code className="font-bold">~/reto-local.txt</code>.
              </p>
            </div>
            <button
              type="button"
              onClick={onLaunchBandit}
              className="pixel-btn inline-flex items-center gap-1.5 px-3 py-2 bg-[#1F2433] text-[#3FB892] hover:bg-[#2B3347] font-pixel text-[10px] cursor-pointer shrink-0"
            >
              <Terminal className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Entrar a nivel0</span>
            </button>
          </section>
        </div>

        {/* Footer Actions: Export .md / .txt + Continue / Restart */}
        <div className="bg-[#EAE4D3] border-t-2 border-[#171923] px-5 py-3 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportMd}
              data-testid="export-report-md"
              className="pixel-btn inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#1F2433] text-[#E9EFF7] hover:bg-[#2B3347] font-pixel text-[10px] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Exportar .md</span>
            </button>
            <button
              type="button"
              onClick={handleExportTxt}
              data-testid="export-report-txt"
              className="pixel-btn inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#2B3347] text-[#E9EFF7] hover:bg-[#3D4862] font-pixel text-[10px] cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Exportar .txt</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="pixel-btn px-3.5 py-1.5 bg-[#F3EFE4] text-[#171923] hover:bg-[#E9EFF7] font-pixel text-[10px] cursor-pointer"
            >
              Seguir explorando
            </button>
            <button
              type="button"
              data-start="true"
              onClick={() => onStartNew(state.examMode)}
              className="pixel-btn inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#3FB892] text-[#171923] hover:bg-[#E9EFF7] font-pixel text-[10px] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Nueva auditoría</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
