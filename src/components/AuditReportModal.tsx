import { useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Euro,
  FileJson,
  FileSpreadsheet,
  FileText,
  Printer,
  RotateCcw,
  ShieldCheck,
  Siren,
  Terminal,
  X,
} from 'lucide-react';
import { REVIEW_DIALOGUES } from '../data/dialogues';
import {
  buildAuditReportCsv,
  buildAuditReportData,
  buildAuditReportJson,
  buildAuditReportMarkdown,
  buildAuditReportText,
  buildShareableSummaryText,
} from '../engine/auditReport';
import { soundFx } from '../game/sound';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { VirtualState } from '../types/game';
import PixelPortrait from './PixelPortrait';

interface AuditReportModalProps {
  state: VirtualState;
  onUpdateStudentName: (name: string) => void;
  onClose: () => void;
  onStartNew: (examMode: boolean) => void;
  onLaunchBandit: () => void;
  onLaunchDrill?: () => void;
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

async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
    } else {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    return true;
  } catch {
    return false;
  }
}

export default function AuditReportModal({
  state,
  onUpdateStudentName,
  onClose,
  onStartNew,
  onLaunchBandit,
  onLaunchDrill,
}: AuditReportModalProps) {
  const [copied, setCopied] = useState(false);
  const [codeCopied, setCodeCopied] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(dialogRef, true);
  const data = buildAuditReportData(state);

  const handleCopySummary = async () => {
    const ok = await copyTextToClipboard(buildShareableSummaryText(state));
    if (ok) {
      soundFx.playSuccess();
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2600);
    } else {
      soundFx.playDenied();
    }
  };

  const handleCopyCode = async () => {
    const ok = await copyTextToClipboard(data.verificationCode);
    if (ok) {
      soundFx.playSuccess();
      setCodeCopied(true);
      window.setTimeout(() => setCodeCopied(false), 2200);
    } else {
      soundFx.playDenied();
    }
  };

  const handlePrintPdf = () => {
    soundFx.playClick();
    window.print();
  };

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

  const handleExportJson = () => {
    soundFx.playSuccess();
    downloadTextFile(
      'fisios-informe-auditoria-n0.json',
      buildAuditReportJson(state),
      'application/json'
    );
  };

  const handleExportCsv = () => {
    soundFx.playSuccess();
    downloadTextFile(
      'fisios-informe-auditoria-n0.csv',
      buildAuditReportCsv(state),
      'text/csv'
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Informe Final de Auditoría N0"
      data-testid="audit-report-modal"
      className="audit-print-overlay fixed inset-0 z-50 bg-[#171923]/88 flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
    >
      {/* Retro A4 Printed Technical Sheet */}
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="audit-print-sheet w-full max-w-[820px] max-h-[92vh] flex flex-col bg-[#F3EFE4] text-[#171923] border-4 border-[#171923] shadow-[8px_8px_0_#0D1017] font-mono-ui overflow-hidden focus:outline-none"
      >
        {/* Top perforated / header bar */}
        <div className="bg-[#1F2433] text-[#E9EFF7] px-5 py-3.5 border-b-4 border-[#171923] flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="font-pixel text-xs sm:text-sm text-[#3FB892] tracking-tight">
              FISIOS · INFORME COMPARTIBLE DE AUDITORÍA N0
            </div>
            <div className="text-[11px] text-[#A4B4CC] mt-0.5">
              Ficha Técnica A4 · Emitido: {data.generatedAt} · Host: srv-fisios / V1
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar informe de auditoría"
            className="no-print p-1.5 text-[#A4B4CC] hover:text-[#E9EFF7] hover:bg-[#2B3347] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable A4 Document Body */}
        <div className="audit-print-body flex-1 overflow-y-auto p-5 sm:p-6 space-y-5 text-xs">
          {/* Student / Group identification bar + Teacher Verification Code */}
          <div className="space-y-2 border border-[#171923]/30 bg-[#FAF8F2] px-3 py-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="audit-student-name"
                className="text-[11px] font-bold text-[#171923] shrink-0"
              >
                Alumno/a o Grupo:
              </label>
              <input
                id="audit-student-name"
                type="text"
                value={state.studentName}
                onChange={(e) => onUpdateStudentName(e.target.value)}
                placeholder="Ej. Ana López · 1º SMR / ASIR"
                data-testid="report-student-name"
                className="flex-1 min-w-[200px] bg-white border border-[#171923]/40 px-2.5 py-1 text-xs text-[#171923] focus:border-[#2A6B5C] focus:outline-none"
              />
              <span className="text-[10.5px] text-[#3D4862] font-bold shrink-0">
                {data.goldMedal
                  ? 'MEDALLA DORADA · EXAMEN'
                  : data.examMode
                  ? 'MODO EXAMEN'
                  : 'MODO ESTÁNDAR'}
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#171923]/15">
              <div className="flex items-center gap-1.5 text-[11px] text-[#2B3347]">
                <ShieldCheck className="w-3.5 h-3.5 text-[#2A6B5C] shrink-0" aria-hidden="true" />
                <span>Código de verificación docente (SHA-256):</span>
                <code
                  data-testid="report-verification-code"
                  className="px-2 py-0.5 bg-[#1F2433] text-[#3FB892] font-bold tracking-wider"
                >
                  {data.verificationCode}
                </code>
              </div>
              <button
                type="button"
                onClick={handleCopyCode}
                data-testid="copy-verification-code"
                className="no-print inline-flex items-center gap-1 px-2 py-0.5 bg-[#EAE4D3] hover:bg-[#3FB892] text-[#171923] border border-[#171923]/40 font-pixel text-[9.5px] cursor-pointer"
              >
                {codeCopied ? (
                  <Check className="w-3 h-3" aria-hidden="true" />
                ) : (
                  <Copy className="w-3 h-3" aria-hidden="true" />
                )}
                <span>{codeCopied ? 'Copiado' : 'Copiar código'}</span>
              </button>
            </div>
          </div>

          {/* Executive KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 border-2 border-[#171923] bg-[#EAE4D3] p-3.5">
            {/* Grade / 10 */}
            <div className="flex items-center gap-3">
              <div
                className={`w-12 h-12 flex items-center justify-center border-2 border-[#171923] shrink-0 ${
                  data.goldMedal
                    ? 'bg-[#F2B84B] text-[#171923]'
                    : data.gradeOver10 >= 5
                    ? 'bg-[#2A6B5C] text-[#F3EFE4]'
                    : 'bg-[#3D4862] text-[#F3EFE4]'
                }`}
              >
                <Award className="w-7 h-7" aria-hidden="true" />
              </div>
              <div>
                <div className="text-[10px] uppercase text-[#3D4862] font-bold">
                  Nota Final
                </div>
                <div
                  data-testid="report-grade"
                  className="font-mono-ui font-bold text-lg text-[#171923] leading-tight"
                >
                  {data.gradeFormatted} / 10
                </div>
                <div className="text-[10.5px] text-[#2A6B5C] font-bold">
                  {data.gradeLabel} ({data.auditIndex}%)
                </div>
              </div>
            </div>

            {/* Euros saved per year */}
            <div className="border-t sm:border-t-0 sm:border-l border-[#171923]/30 pt-2 sm:pt-0 sm:pl-3">
              <div className="text-[10px] uppercase text-[#3D4862] font-bold flex items-center gap-1">
                <Euro className="w-3 h-3" aria-hidden="true" />
                <span>Ahorro anual neto</span>
              </div>
              <div
                data-testid="report-euros-saved"
                className={`font-mono-ui font-bold text-base mt-0.5 ${
                  data.eurosSavedNetAnnual >= 0 ? 'text-[#2A6B5C]' : 'text-[#9E3232]'
                }`}
              >
                {data.eurosSavedNetAnnual >= 0 ? '+' : ''}
                {data.eurosSavedNetAnnual.toLocaleString('es-ES')} €/año
              </div>
              <div className="text-[10px] text-[#3D4862]">
                Bruto +{data.eurosSavedGrossAnnual.toLocaleString('es-ES')} € · Incidentes −
                {data.incidentLossesEur.toLocaleString('es-ES')} €
              </div>
            </div>

            {/* Pending risks */}
            <div className="border-t sm:border-t-0 sm:border-l border-[#171923]/30 pt-2 sm:pt-0 sm:pl-3">
              <div className="text-[10px] uppercase text-[#3D4862] font-bold">
                Riesgos pendientes
              </div>
              <div
                data-testid="report-pending-risks-count"
                className={`font-mono-ui font-bold text-base mt-0.5 ${
                  data.pendingRisks.length === 0 ? 'text-[#2A6B5C]' : 'text-[#9E3232]'
                }`}
              >
                {data.pendingRisks.length} abiertos
              </div>
              <div className="text-[10px] text-[#3D4862]">
                {data.findingsFixed} corregidas · {data.findingsAudited}/{data.findingsTotal}{' '}
                dossier
              </div>
            </div>

            {/* Audit Discipline */}
            <div className="border-t sm:border-t-0 sm:border-l border-[#171923]/30 pt-2 sm:pt-0 sm:pl-3">
              <div className="text-[10px] uppercase text-[#3D4862] font-bold">
                Ejecución
              </div>
              <div className="font-mono-ui font-bold text-base mt-0.5 text-[#171923]">
                {data.requiredDone}/{data.requiredTotal} misiones
              </div>
              <div className="text-[10px] text-[#3D4862]">
                {data.hintsUsed} pistas · {data.snapshotsUsed} snap · Reto{' '}
                {data.banditSolvedCount}/8
              </div>
              {data.incidentDrillBest && (
                <div className="text-[10px] text-[#2A6B5C] font-bold mt-0.5">
                  Simulacro: {data.incidentDrillBest.elapsedSec}s ({data.incidentDrillBest.lossEur} €)
                </div>
              )}
            </div>
          </div>

          {/* Section 1: Economic Impact & Budget */}
          <section className="space-y-2">
            <h3 className="font-pixel text-[11px] uppercase border-b-2 border-[#171923] pb-1">
              1. Impacto Económico y Euros Ahorrados
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11.5px]">
              <div className="border border-[#171923]/40 bg-[#FAF8F2] p-3 space-y-1.5">
                <div className="font-bold text-[#171923]">
                  Controles que ahorran dinero a Fisios
                </div>
                {data.savingsLines.length === 0 ? (
                  <p className="text-[#3D4862] text-[11px]">
                    Todavía no hay salvaguardas activadas. Deshabilita la toma RJ45 (0 €),
                    instala el SAI o aprueba la copia diaria en Presupuesto.
                  </p>
                ) : (
                  <ul className="space-y-1 text-[11px] text-[#2B3347]">
                    {data.savingsLines.map((line) => (
                      <li key={line.label} className="flex justify-between gap-2">
                        <span>{line.label}</span>
                        <strong className="text-[#2A6B5C] shrink-0">
                          +{line.amountEur.toLocaleString('es-ES')} €
                        </strong>
                      </li>
                    ))}
                    {data.incidentLossesEur > 0 && (
                      <li className="flex justify-between gap-2 pt-1 border-t border-[#171923]/20 text-[#9E3232]">
                        <span>
                          Pérdidas por {data.incidentsTriggeredCount} incidente(s) real(es)
                        </span>
                        <strong className="shrink-0">
                          −{data.incidentLossesEur.toLocaleString('es-ES')} €
                        </strong>
                      </li>
                    )}
                  </ul>
                )}
              </div>

              <div className="border border-[#171923]/40 bg-[#FAF8F2] p-3 space-y-1.5">
                <div className="font-bold text-[#171923]">
                  Decisiones en el Despacho de Marta ({data.budgetBreakdown.annualBudgetEur} €)
                </div>
                {data.budgetBreakdown.approved ? (
                  <div className="space-y-1 text-[11px] text-[#2B3347]">
                    <div>
                      <strong>Medida aprobada:</strong> {data.budgetBreakdown.measureName}
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 pt-1 text-[10.5px]">
                      <div className="border border-[#171923]/25 bg-[#EAE4D3] p-1.5">
                        <div className="text-[9.5px] uppercase text-[#3D4862]">Coste medida</div>
                        <strong className="text-[#171923]">
                          {data.budgetBreakdown.measureAnnualCostEur} €/año
                        </strong>
                      </div>
                      <div className="border border-[#171923]/25 bg-[#EAE4D3] p-1.5">
                        <div className="text-[9.5px] uppercase text-[#3D4862]">Saldo libre</div>
                        <strong className="text-[#2A6B5C]">
                          {data.budgetBreakdown.remainingBudgetEur} € de {data.budgetBreakdown.annualBudgetEur} €
                        </strong>
                      </div>
                      <div className="border border-[#171923]/25 bg-[#EAE4D3] p-1.5">
                        <div className="text-[9.5px] uppercase text-[#3D4862]">ALE residual</div>
                        <strong className="text-[#9E3232]">
                          {data.budgetBreakdown.residualAleEur} €/año
                        </strong>
                      </div>
                    </div>
                  </div>
                ) : (
                  <p className="text-[11px] text-[#2B3347] leading-relaxed">
                    <strong>Plan {data.budgetBreakdown.annualBudgetEur} €:</strong> {data.budgetPlanLabel}
                  </p>
                )}
                <p className="text-[11px] text-[#2B3347] leading-relaxed pt-1 border-t border-[#171923]/15">
                  <strong>Toma RJ45:</strong> {data.rj45DecisionLabel}
                </p>
              </div>
            </div>
          </section>

          {/* Section 2: Pending Risks Highlight */}
          <section className="space-y-2">
            <h3 className="font-pixel text-[11px] uppercase border-b-2 border-[#171923] pb-1">
              2. Riesgos Pendientes en la Clínica ({data.pendingRisks.length})
            </h3>
            {data.pendingRisks.length === 0 ? (
              <div className="border border-[#2A6B5C] bg-[#EAE4D3] px-3 py-2 flex items-center gap-2 text-[#2A6B5C] font-bold text-[11.5px]">
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  Sin riesgos sin registrar: las 14 situaciones están auditadas o corregidas.
                </span>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
                {data.pendingRisks.map((f) => (
                  <div
                    key={f.id}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 border border-[#9E3232]/50 bg-[#FAF8F2]"
                  >
                    <span className="flex items-center gap-1.5 min-w-0">
                      <AlertTriangle
                        className="w-3.5 h-3.5 text-[#9E3232] shrink-0"
                        aria-hidden="true"
                      />
                      <span className="truncate">
                        <strong>#{String(f.id).padStart(2, '0')}</strong> {f.shortLabel}
                      </span>
                    </span>
                    <span className="px-1.5 py-0.5 bg-[#9E3232] text-[#F3EFE4] font-pixel text-[8.5px] uppercase shrink-0">
                      {f.severity}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Section 3: Technical Review Dialogues */}
          <section className="space-y-2">
            <h3 className="font-pixel text-[11px] uppercase border-b-2 border-[#171923] pb-1">
              3. Diálogos de Criterio Técnico ({data.dialogueCorrect}/{data.dialogueTotal}{' '}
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

          {/* Post-game Bandit & Timed Incident Drill teasers */}
          <section className="no-print grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="border-2 border-dashed border-[#2A6B5C] bg-[#EAE4D3] p-3 flex flex-col justify-between gap-2.5">
              <div className="space-y-0.5">
                <div className="font-pixel text-[10px] text-[#171923] flex items-center gap-1.5">
                  <Terminal className="w-3.5 h-3.5 text-[#2A6B5C] shrink-0" aria-hidden="true" />
                  <span>Post-Game · Reto Local (8 niveles)</span>
                </div>
                <p className="text-[11px] text-[#2B3347]">
                  Supera 8 niveles Linux sin sudo con <code className="font-bold">su - nivel0</code>.
                </p>
              </div>
              <button
                type="button"
                onClick={onLaunchBandit}
                className="pixel-btn inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-[#1F2433] text-[#3FB892] hover:bg-[#2B3347] font-pixel text-[10px] cursor-pointer"
              >
                <Terminal className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Entrar a nivel0</span>
              </button>
            </div>

            {onLaunchDrill && (
              <div className="border-2 border-dashed border-[#9E3232] bg-[#EAE4D3] p-3 flex flex-col justify-between gap-2.5">
                <div className="space-y-0.5">
                  <div className="font-pixel text-[10px] text-[#9E3232] flex items-center gap-1.5">
                    <Siren className="w-3.5 h-3.5 text-[#9E3232] shrink-0" aria-hidden="true" />
                    <span>Simulacro Contrarreloj (180 s)</span>
                  </div>
                  <p className="text-[11px] text-[#2B3347]">
                    Contén una intrusión activa y caída de agenda antes de perder 1.500 €. Sin tocar tu campaña.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onLaunchDrill}
                  data-testid="launch-incident-drill-report"
                  className="pixel-btn inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-[#9E3232] text-[#F3EFE4] hover:bg-[#E85656] font-pixel text-[10px] cursor-pointer"
                >
                  <Siren className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Iniciar Simulacro</span>
                </button>
              </div>
            )}
          </section>
        </div>

        {/* Footer Actions: Copy Summary + Print/PDF + Export .md / .txt / .json / .csv + Restart */}
        <div className="no-print bg-[#EAE4D3] border-t-2 border-[#171923] px-5 py-3 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleCopySummary}
              data-testid="copy-report-summary"
              className="pixel-btn inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#2A6B5C] text-[#F3EFE4] hover:bg-[#3FB892] hover:text-[#171923] font-pixel text-[10px] cursor-pointer"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{copied ? '¡Resumen copiado!' : 'Copiar resumen'}</span>
            </button>
            <button
              type="button"
              onClick={handlePrintPdf}
              data-testid="print-report-pdf"
              className="pixel-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-[#1F2433] text-[#E9EFF7] hover:bg-[#2B3347] font-pixel text-[10px] cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              <span>PDF</span>
            </button>
            <button
              type="button"
              onClick={handleExportMd}
              data-testid="export-report-md"
              className="pixel-btn inline-flex items-center gap-1 px-2 py-1.5 bg-[#2B3347] text-[#E9EFF7] hover:bg-[#3D4862] font-pixel text-[10px] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>.md</span>
            </button>
            <button
              type="button"
              onClick={handleExportTxt}
              data-testid="export-report-txt"
              className="pixel-btn inline-flex items-center gap-1 px-2 py-1.5 bg-[#2B3347] text-[#E9EFF7] hover:bg-[#3D4862] font-pixel text-[10px] cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" aria-hidden="true" />
              <span>.txt</span>
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              data-testid="export-report-json"
              className="pixel-btn inline-flex items-center gap-1 px-2 py-1.5 bg-[#2B3347] text-[#E9EFF7] hover:bg-[#3D4862] font-pixel text-[10px] cursor-pointer"
            >
              <FileJson className="w-3.5 h-3.5" aria-hidden="true" />
              <span>.json</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              data-testid="export-report-csv"
              className="pixel-btn inline-flex items-center gap-1 px-2 py-1.5 bg-[#2B3347] text-[#E9EFF7] hover:bg-[#3D4862] font-pixel text-[10px] cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
              <span>.csv</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={onClose}
              className="pixel-btn px-3 py-1.5 bg-[#F3EFE4] text-[#171923] hover:bg-[#E9EFF7] font-pixel text-[10px] cursor-pointer"
            >
              Volver
            </button>
            <button
              type="button"
              data-start="true"
              onClick={() => onStartNew(state.examMode)}
              className="pixel-btn inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#3FB892] text-[#171923] hover:bg-[#E9EFF7] font-pixel text-[10px] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reiniciar</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
