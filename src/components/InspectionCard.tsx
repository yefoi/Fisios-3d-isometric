import { useEffect, useState } from 'react';
import {
  BatteryCharging,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  ClipboardCheck,
  Droplets,
  Euro,
  Lock,
  ShieldAlert,
  Terminal,
  X,
} from 'lucide-react';
import { getFindingChecklist } from '../engine/missions';
import { HotspotDef } from '../game/rooms';
import { ExamInterventionRecord, VirtualState } from '../types/game';

export type PhysicalActionKind =
  | 'toggle_rj45'
  | 'close_window'
  | 'remove_postit'
  | 'segment_wifi'
  | 'install_sai';

interface ExamInterventionPrompt {
  question: string;
  options: Array<{ id: string; label: string }>;
  correctOptionId: string;
}

const EXAM_PROMPTS_BY_FINDING: Record<number, ExamInterventionPrompt> = {
  1: {
    question: '¿Qué intervención priorizas frente al termo junto al rack?',
    options: [
      {
        id: 'relocate_isolate',
        label: 'Reubicar el rack o aislar conducciones, bandeja estanca y sensor de humedad',
      },
      {
        id: 'plastic_cover',
        label: 'Cubrir la parte superior del armario con una lona impermeable y mantenerlo en su sitio',
      },
      {
        id: 'lower_temp',
        label: 'Bajar la temperatura del termo para reducir vapor y revisar visualmente cada mes',
      },
    ],
    correctOptionId: 'relocate_isolate',
  },
  2: {
    question: '¿Qué medida física corresponde en la ventana del almacén?',
    options: [
      {
        id: 'lock_grille',
        label: 'Cerrar con bloqueo seguro, añadir reja física y controlar el acceso a la sala',
      },
      {
        id: 'blind_only',
        label: 'Bajar la persiana interior para ocultar los servidores sin modificar el cierre',
      },
      {
        id: 'mesh_screen',
        label: 'Colocar mosquitera fina para frenar el polvo manteniendo ventilación natural',
      },
    ],
    correctOptionId: 'lock_grille',
  },
  3: {
    question: '¿Cómo mitigas los cortes eléctricos en los servidores?',
    options: [
      {
        id: 'ups_sai',
        label: 'Instalar un SAI dimensionado para apagado ordenado y continuidad breve',
      },
      {
        id: 'surge_strip',
        label: 'Sustituir la regleta por una con protector de sobretensiones y fusible térmico',
      },
      {
        id: 'auto_boot',
        label: 'Activar encendido automático tras fallo eléctrico en la BIOS de ambos equipos',
      },
    ],
    correctOptionId: 'ups_sai',
  },
  4: {
    question: '¿Qué control resulta más proporcional para la toma RJ45 de espera?',
    options: [
      {
        id: 'disable_switch_port',
        label: 'Deshabilitar/desconectar el puerto en el switch sin coste directo',
      },
      {
        id: 'buy_nac',
        label: 'Mantener la toma activa y desplegar equipamiento NAC 802.1X de pago anual',
      },
      {
        id: 'mac_filter',
        label: 'Dejarla conectada aplicando solo un listado estático de direcciones MAC',
      },
    ],
    correctOptionId: 'disable_switch_port',
  },
  5: {
    question: '¿Qué medida arquitectónica corrige la Wi-Fi única compartida?',
    options: [
      {
        id: 'vlan_guest',
        label: 'Separar pacientes en VLAN/SSID de invitados aislada de la red clínica interna',
      },
      {
        id: 'hide_ssid',
        label: 'Ocultar el nombre del SSID principal y cambiar la clave una vez al trimestre',
      },
      {
        id: 'bandwidth_cap',
        label: 'Limitar el ancho de banda de pacientes manteniendo el mismo rango de red',
      },
    ],
    correctOptionId: 'vlan_guest',
  },
  6: {
    question: '¿Qué combinación corrige completamente el pósit de recepción?',
    options: [
      {
        id: 'remove_and_nominal',
        label: 'Retirar la nota y migrar a cuentas individuales con grupo de recepción',
      },
      {
        id: 'drawer_note',
        label: 'Retirar el pósit del monitor y guardar la clave compartida dentro de un cajón',
      },
      {
        id: 'rotate_shared',
        label: 'Mantener la cuenta única de recepción cambiando su contraseña cada lunes',
      },
    ],
    correctOptionId: 'remove_and_nominal',
  },
  7: {
    question: '¿Cómo asegurar el envío de informes desde la multifunción?',
    options: [
      {
        id: 'sftp_restricted',
        label: 'Migrar a SFTP/SMB cifrado con cuenta dedicada de solo escritura en carpeta aislada',
      },
      {
        id: 'ftp_high_port',
        label: 'Mantener FTP cambiando el puerto 21 por un puerto alto no estándar',
      },
      {
        id: 'ftp_shared_admin',
        label: 'Configurar FTP activo usando credenciales de administración del servidor',
      },
    ],
    correctOptionId: 'sftp_restricted',
  },
  8: {
    question: '¿Qué control organizativo exige el RGPD sobre esos papeles?',
    options: [
      {
        id: 'clean_desk_lock',
        label: 'Aplicar política de mesa limpia y custodiar consentimientos en archivador con llave',
      },
      {
        id: 'face_down',
        label: 'Colocar los informes boca abajo en el mostrador durante el horario de consultas',
      },
      {
        id: 'behind_screen',
        label: 'Apilar las carpetas detrás del monitor sin cerrar con llave hasta el cierre diario',
      },
    ],
    correctOptionId: 'clean_desk_lock',
  },
  9: {
    question: '¿Cómo reducir el radio de impacto de la carpeta "Todo"?',
    options: [
      {
        id: 'least_privilege_groups',
        label: 'Segmentar carpetas por rol/grupo con permisos de mínimo privilegio (750/770)',
      },
      {
        id: 'hide_share',
        label: 'Ocultar el recurso compartido con signo $ manteniendo permisos de escritura globales',
      },
      {
        id: 'antivirus_only',
        label: 'Mantener la estructura compartida añadiendo análisis programado semanal',
      },
    ],
    correctOptionId: 'least_privilege_groups',
  },
  10: {
    question: '¿Qué estrategia sustituye al pendrive USB FAT32 semanal?',
    options: [
      {
        id: 'backup_321_encrypted',
        label: 'Copia diaria automatizada, cifrada y probada (3-2-1) para cumplir RPO ≤ 1 día',
      },
      {
        id: 'ext4_usb',
        label: 'Formatear el mismo pendrive en ext4 y confiar en los permisos POSIX al sacarlo',
      },
      {
        id: 'weekly_zip',
        label: 'Seguir copiando cada viernes a dos pendrives distintos guardados en recepción',
      },
    ],
    correctOptionId: 'backup_321_encrypted',
  },
};

function getExamPromptForFinding(findingId: number): ExamInterventionPrompt {
  return (
    EXAM_PROMPTS_BY_FINDING[findingId] ?? {
      question: '¿Qué criterio técnico debes aplicar para mitigar este hallazgo?',
      options: [
        {
          id: 'hardening_least_priv',
          label: 'Aplicar endurecimiento, mínimo privilegio, trazabilidad y verificación técnica real',
        },
        {
          id: 'obscurity_only',
          label: 'Cambiar nombres o puertos visibles sin restringir permisos ni auditar accesos',
        },
        {
          id: 'defer_incident',
          label: 'Documentar el estado actual y actuar únicamente si se materializa un incidente',
        },
      ],
      correctOptionId: 'hardening_least_priv',
    }
  );
}

interface InspectionCardProps {
  hotspot: HotspotDef;
  state: VirtualState;
  onClose: () => void;
  onAuditFinding: (findingId: number) => void;
  onSubmitExamIntervention: (
    findingId: number,
    record: ExamInterventionRecord
  ) => void;
  onPhysicalAction: (action: PhysicalActionKind) => void;
  onTermoIntervention?: (safe: boolean) => void;
  onJumpToPanel: (panel: 'terminal' | 'dossier' | 'budget', prefill?: string) => void;
}

export default function InspectionCard({
  hotspot,
  state,
  onClose,
  onAuditFinding,
  onSubmitExamIntervention,
  onPhysicalAction,
  onTermoIntervention,
  onJumpToPanel,
}: InspectionCardProps) {
  const [showCriteria, setShowCriteria] = useState(false);
  const [confirmRj45Revert, setConfirmRj45Revert] = useState(false);
  const [examChoice, setExamChoice] = useState('');
  const [examJustification, setExamJustification] = useState('');
  const [examError, setExamError] = useState<string | null>(null);

  const finding = hotspot.findingId
    ? state.findings.find((f) => f.id === hotspot.findingId)
    : undefined;
  const resolved = hotspot.isResolved ? hotspot.isResolved(state) : false;
  const subChecks = finding ? getFindingChecklist(state, finding.id) : [];
  const existingExamRecord = finding
    ? state.examInterventions?.[finding.id]
    : undefined;
  const examNeedsSubmission =
    Boolean(state.examMode) &&
    Boolean(finding) &&
    !existingExamRecord;

  useEffect(() => {
    setShowCriteria(false);
    setConfirmRj45Revert(false);
    setExamChoice(existingExamRecord?.choiceId ?? '');
    setExamJustification(existingExamRecord?.justification ?? '');
    setExamError(null);
  }, [hotspot.id, existingExamRecord?.choiceId, existingExamRecord?.justification]);

  const examPrompt = finding ? getExamPromptForFinding(finding.id) : null;

  const handleSubmitExam = () => {
    if (!finding || !examPrompt) return;
    if (!examChoice) {
      setExamError('Selecciona primero una propuesta de intervención.');
      return;
    }
    if (examJustification.trim().length < 10) {
      setExamError('Añade una justificación técnica breve (mínimo 10 caracteres).');
      return;
    }
    setExamError(null);
    const isCorrect = examChoice === examPrompt.correctOptionId;
    onSubmitExamIntervention(finding.id, {
      choiceId: examChoice,
      justification: examJustification.trim(),
      correct: isCorrect,
      submittedAt: new Date().toISOString(),
    });
    if (finding.id === 1 && onTermoIntervention) {
      onTermoIntervention(isCorrect);
    }
  };

  return (
    <section
      aria-label={`Inspección de ${hotspot.label}`}
      data-testid={`inspection-card-${hotspot.id}`}
      className="pixel-panel w-full max-w-[400px] max-h-[78vh] flex flex-col text-[#E9EFF7] font-mono-ui text-xs overflow-hidden"
    >
      {/* Header */}
      <div className="px-3 py-2 bg-[#171923] border-b border-[#3D4862] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          {resolved ? (
            <CheckCircle2 className="w-4 h-4 text-[#3FB892] shrink-0" aria-hidden="true" />
          ) : (
            <ShieldAlert className="w-4 h-4 text-[#F2B84B] shrink-0" aria-hidden="true" />
          )}
          <span className="font-pixel text-[11px] truncate">
            {hotspot.inspectTitle}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar ficha de inspección"
          className="p-1 text-[#A4B4CC] hover:text-[#E9EFF7] hover:bg-[#2B3347] cursor-pointer shrink-0"
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* Body (lean & scannable — no command spoilers) */}
      <div className="p-3 space-y-2.5 overflow-y-auto fisios-scroll">
        <p className="text-[#CFD9E8] leading-relaxed text-[11.5px]">
          {hotspot.inspectDetail}
        </p>

        {hotspot.toolClue && (
          <div className="text-[10.5px] text-[#A4B4CC] bg-[#171923] border border-[#2B3347] px-2.5 py-1.5">
            <span className="text-[#3FB892]">Área técnica:</span> {hotspot.toolClue}
          </div>
        )}

        {/* Composite finding explicit sub-checks (e.g., #6 Post-It + individual accounts) */}
        {subChecks.length > 0 && (
          <div
            data-testid={`finding-subchecks-${finding?.id}`}
            className="bg-[#171923] border border-[#3D4862] p-2 space-y-1"
          >
            <div className="font-pixel text-[9.5px] text-[#A4B4CC] uppercase">
              Requisitos para cerrar hallazgo ({subChecks.filter((c) => c.done).length}/{subChecks.length})
            </div>
            <ul className="space-y-1 text-[11px]">
              {subChecks.map((sc) => (
                <li
                  key={sc.id}
                  className={`flex items-center gap-1.5 ${
                    sc.done ? 'text-[#3FB892]' : 'text-[#CFD9E8]'
                  }`}
                >
                  {sc.done ? (
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  ) : (
                    <Circle className="w-3.5 h-3.5 text-[#556482] shrink-0" aria-hidden="true" />
                  )}
                  <span>{sc.label}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Exam Mode: hide technical recommendation upfront and require student intervention decision */}
        {finding && examNeedsSubmission && examPrompt && (
          <div
            data-testid={`exam-intervention-form-${finding.id}`}
            className="bg-[#171923] border border-[#C77D26] p-2.5 space-y-2"
          >
            <div className="flex items-center gap-1.5 font-pixel text-[10px] text-[#F2B84B]">
              <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>Modo Examen · Propón intervención antes de auditar</span>
            </div>
            <p className="text-[11px] text-[#E9EFF7] leading-snug">
              {examPrompt.question}
            </p>
            <div className="space-y-1">
              {examPrompt.options.map((opt) => (
                <label
                  key={opt.id}
                  className={`flex items-start gap-2 p-1.5 border cursor-pointer text-[11px] ${
                    examChoice === opt.id
                      ? 'border-[#3FB892] bg-[#2B3347] text-[#E9EFF7]'
                      : 'border-[#2B3347] text-[#CFD9E8] hover:border-[#556482]'
                  }`}
                >
                  <input
                    type="radio"
                    name={`exam-int-${finding.id}`}
                    checked={examChoice === opt.id}
                    onChange={() => setExamChoice(opt.id)}
                    className="mt-0.5 accent-[#3FB892]"
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
            <div>
              <label
                htmlFor={`exam-just-${finding.id}`}
                className="block text-[10.5px] text-[#A4B4CC] mb-1"
              >
                Justificación breve:
              </label>
              <textarea
                id={`exam-just-${finding.id}`}
                rows={2}
                value={examJustification}
                onChange={(e) => setExamJustification(e.target.value)}
                placeholder="Explica por qué esa medida reduce el riesgo..."
                className="w-full bg-[#1F2433] border border-[#3D4862] px-2 py-1 text-[11px] text-[#E9EFF7] focus:border-[#3FB892] focus:outline-none resize-none"
              />
            </div>
            {examError && (
              <div className="text-[10.5px] text-[#E85656]">{examError}</div>
            )}
            <button
              type="button"
              onClick={handleSubmitExam}
              data-testid={`exam-submit-btn-${finding.id}`}
              className="pixel-btn px-3 py-1.5 bg-[#F2B84B] text-[#171923] font-pixel text-[10px] cursor-pointer"
            >
              Registrar dictamen y auditar
            </button>
          </div>
        )}

        {/* Standard Mode (or after Exam Mode submission): collapsible technical criteria */}
        {finding && !examNeedsSubmission && (
          <div>
            {existingExamRecord && (
              <div
                className={`mb-1.5 px-2 py-1 border text-[10.5px] ${
                  existingExamRecord.correct
                    ? 'border-[#2A6B5C] bg-[#2A6B5C]/20 text-[#3FB892]'
                    : 'border-[#C77D26] bg-[#C77D26]/20 text-[#F2B84B]'
                }`}
              >
                {existingExamRecord.correct
                  ? '✓ Dictamen de examen correcto registrado.'
                  : 'Dictamen registrado (revisa el criterio técnico recomendado).'}
              </div>
            )}
            <button
              type="button"
              onClick={() => setShowCriteria((v) => !v)}
              aria-expanded={showCriteria}
              className="inline-flex items-center gap-1 text-[10.5px] text-[#A4B4CC] hover:text-[#E9EFF7] cursor-pointer"
            >
              <span>
                {showCriteria ? 'Ocultar criterio técnico' : 'Ver criterio técnico'}
              </span>
              {showCriteria ? (
                <ChevronUp className="w-3 h-3" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-3 h-3" aria-hidden="true" />
              )}
            </button>
            {showCriteria && (
              <div className="mt-1.5 bg-[#171923] border border-[#3D4862] p-2 text-[11px] text-[#CFD9E8] leading-relaxed">
                {finding.recommendation}
              </div>
            )}
          </div>
        )}

        {/* Termo (#1) physical intervention chooser + visual water-leak consequence */}
        {hotspot.id === 'termo' && !examNeedsSubmission && onTermoIntervention && (
          <div
            data-testid="termo-intervention-box"
            className="bg-[#171923] border border-[#3D4862] p-2.5 space-y-2"
          >
            <div className="flex items-center gap-1.5 font-pixel text-[10px] text-[#3FB892]">
              <Droplets className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Intervención física · Prueba de fuga de agua</span>
            </div>
            <p className="text-[11px] text-[#A4B4CC] leading-snug">
              Elige cómo proteger el rack junto al termo para comprobar qué ocurre con la agenda de Recepción si aparece una fuga:
            </p>
            <div className="flex flex-col gap-1.5">
              <button
                type="button"
                data-testid="termo-action-safe"
                onClick={() => onTermoIntervention(true)}
                className="pixel-btn text-left px-2.5 py-1.5 bg-[#2A6B5C]/40 hover:bg-[#3FB892] hover:text-[#171923] border-[#3FB892] text-[#E9EFF7] text-[10.5px] cursor-pointer"
              >
                Reubicar rack / instalar bandeja estanca y sensor de humedad
              </button>
              <button
                type="button"
                data-testid="termo-action-unsafe"
                onClick={() => onTermoIntervention(false)}
                className="pixel-btn text-left px-2.5 py-1.5 bg-[#2B3347] hover:bg-[#C77D26] hover:text-[#171923] border-[#556482] text-[#CFD9E8] text-[10.5px] cursor-pointer"
              >
                Cubrir la parte superior del rack con lona y dejar el termo igual
              </button>
            </div>
          </div>
        )}

        {/* Contextual Action Buttons */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {hotspot.id === 'toma_rj45' && (
            <>
              {!state.flags.rj45Disabled ? (
                <button
                  type="button"
                  onClick={() => onPhysicalAction('toggle_rj45')}
                  data-testid="action-toggle-rj45"
                  className="pixel-btn px-3 py-1.5 font-pixel text-[10.5px] cursor-pointer bg-[#3FB892] text-[#171923]"
                >
                  Deshabilitar toma (0 €)
                </button>
              ) : !confirmRj45Revert ? (
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    data-testid="rj45-resolved-badge"
                    className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#2A6B5C]/30 border border-[#3FB892] text-[#3FB892] font-pixel text-[10px]"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Toma deshabilitada (0 €)</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => onJumpToPanel('dossier')}
                    data-testid="rj45-open-dossier"
                    className="pixel-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-[#2B3347] hover:bg-[#3D4862] text-[#E9EFF7] font-pixel text-[10px] cursor-pointer"
                  >
                    <ClipboardCheck className="w-3.5 h-3.5 text-[#3FB892]" aria-hidden="true" />
                    <span>Abrir Dossier</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmRj45Revert(true)}
                    data-testid="rj45-request-revert"
                    className="text-[10.5px] text-[#A4B4CC] hover:text-[#F2B84B] underline cursor-pointer"
                  >
                    Reactivar toma...
                  </button>
                </div>
              ) : (
                <div className="w-full bg-[#9E3232]/25 border border-[#E85656] p-2 space-y-1.5">
                  <div className="text-[10.5px] text-[#E9EFF7]">
                    ¿Seguro que quieres reactivar la toma RJ45 vulnerable en la sala de espera?
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmRj45Revert(false);
                        onPhysicalAction('toggle_rj45');
                      }}
                      data-testid="action-toggle-rj45"
                      className="pixel-btn px-2.5 py-1 bg-[#E85656] text-[#171923] font-pixel text-[10px] cursor-pointer"
                    >
                      Sí, reactivar
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmRj45Revert(false)}
                      className="pixel-btn px-2.5 py-1 bg-[#2B3347] text-[#E9EFF7] font-pixel text-[10px] cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              )}
            </>
          )}

          {hotspot.id === 'enchufe_sin_sai' && (
            <button
              type="button"
              onClick={() => onPhysicalAction('install_sai')}
              disabled={Boolean(state.flags.saiInstalled)}
              data-testid="action-install-sai"
              className={`pixel-btn inline-flex items-center gap-1.5 px-3 py-1.5 font-pixel text-[10.5px] cursor-pointer disabled:opacity-60 ${
                state.flags.saiInstalled
                  ? 'bg-[#2B3347] text-[#3FB892]'
                  : 'bg-[#3FB892] text-[#171923]'
              }`}
            >
              <BatteryCharging className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {state.flags.saiInstalled
                  ? 'SAI instalado (protegido)'
                  : state.blackoutActive
                  ? 'Instalar SAI y restablecer luz'
                  : 'Instalar SAI de protección'}
              </span>
            </button>
          )}

          {hotspot.id === 'ventana' && (
            <button
              type="button"
              onClick={() => onPhysicalAction('close_window')}
              disabled={state.flags.windowClosed}
              data-testid="action-close-window"
              className="pixel-btn px-3 py-1.5 bg-[#3FB892] text-[#171923] font-pixel text-[10.5px] cursor-pointer disabled:opacity-60"
            >
              {state.flags.windowClosed ? 'Ventana cerrada ✓' : 'Cerrar y bloquear'}
            </button>
          )}

          {hotspot.id === 'monitor_posit' && (
            <button
              type="button"
              onClick={() => onPhysicalAction('remove_postit')}
              disabled={state.flags.postitRemoved}
              data-testid="action-remove-postit"
              className="pixel-btn px-3 py-1.5 bg-[#F2B84B] text-[#171923] font-pixel text-[10.5px] cursor-pointer disabled:opacity-60"
            >
              {state.flags.postitRemoved ? 'Pósit retirado ✓' : 'Retirar pósit'}
            </button>
          )}

          {hotspot.id === 'router_wifi' && (
            <button
              type="button"
              onClick={() => onPhysicalAction('segment_wifi')}
              disabled={state.flags.wifiSegmented}
              data-testid="action-segment-wifi"
              className="pixel-btn px-3 py-1.5 bg-[#3FB892] text-[#171923] font-pixel text-[10.5px] cursor-pointer disabled:opacity-60"
            >
              {state.flags.wifiSegmented ? 'Wi-Fi aislada ✓' : 'Aislar Wi-Fi invitados'}
            </button>
          )}

          {finding && finding.status === 'pendiente' && !examNeedsSubmission && (
            <button
              type="button"
              onClick={() => onAuditFinding(finding.id)}
              className="pixel-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-[#2B3347] hover:bg-[#3D4862] text-[#E9EFF7] font-pixel text-[10.5px] cursor-pointer"
            >
              <ClipboardCheck className="w-3.5 h-3.5 text-[#3FB892]" aria-hidden="true" />
              <span>Anotar en Dossier</span>
            </button>
          )}

          {hotspot.openModal === 'terminal' && (
            <button
              type="button"
              onClick={() => onJumpToPanel('terminal')}
              className="pixel-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-[#3FB892] text-[#171923] font-pixel text-[10.5px] cursor-pointer"
            >
              <Terminal className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Abrir V1-Terminal</span>
            </button>
          )}

          {hotspot.openModal === 'presupuesto' && (
            <button
              type="button"
              onClick={() => onJumpToPanel('budget')}
              className="pixel-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-[#F2B84B] text-[#171923] font-pixel text-[10.5px] cursor-pointer"
            >
              <Euro className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Ir a Presupuesto</span>
            </button>
          )}

          {hotspot.openModal === 'dossier' && (
            <button
              type="button"
              onClick={() => onJumpToPanel('dossier')}
              className="pixel-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-[#2B3347] hover:bg-[#3D4862] text-[#E9EFF7] font-pixel text-[10.5px] cursor-pointer"
            >
              <ClipboardCheck className="w-3.5 h-3.5 text-[#3FB892]" aria-hidden="true" />
              <span>Abrir Dossier</span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
