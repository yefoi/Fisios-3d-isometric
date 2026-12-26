import { useState } from 'react';
import {
  Award,
  CheckCircle2,
  Circle,
  Lock,
  MapPin,
  MessageSquare,
  ShieldAlert,
  Terminal,
  X,
  XCircle,
} from 'lucide-react';
import {
  computeAuditIndex,
  getDialogueStats,
  REVIEW_DIALOGUES,
  ReviewDialogueDef,
} from '../data/dialogues';
import { FISIOS_STAFF, MARTA_REQUIREMENTS } from '../data/seedData';
import {
  AuthLogFieldKey,
  evaluateAuthLogFieldFeedback,
  evaluateAuthLogQuiz,
  getFindingChecklist,
} from '../engine/missions';
import { getRoomById } from '../game/rooms';
import { RoomId, VirtualState } from '../types/game';
import PixelPortrait from './PixelPortrait';

interface DossierModalProps {
  state: VirtualState;
  onStateChange: (next: VirtualState) => void;
  onNavigateRoom: (room: RoomId, hotspotId?: string) => void;
  onOpenDialogue: (dialogueId: ReviewDialogueDef['id']) => void;
  onOpenTerminal?: () => void;
  onClose: () => void;
}

type DossierTab = 'situaciones' | 'sellos' | 'clinica' | 'authlog';

export default function DossierModal({
  state,
  onStateChange,
  onNavigateRoom,
  onOpenDialogue,
  onOpenTerminal,
  onClose,
}: DossierModalProps) {
  const [tab, setTab] = useState<DossierTab>('situaciones');
  const [filter, setFilter] = useState<'all' | 'pendiente' | 'done'>('all');
  const [quizFeedback, setQuizFeedback] = useState<string | null>(null);
  const [authSubmitted, setAuthSubmitted] = useState(false);
  const auditIndex = computeAuditIndex(state);
  const dialogueStats = getDialogueStats(state);
  const authFieldEval = evaluateAuthLogFieldFeedback(state.authLogQuiz);
  const showAuthFieldStatus = authSubmitted || state.authLogQuiz.solved;

  const auditedOrFixed = state.findings.filter(
    (f) => f.status !== 'pendiente'
  ).length;
  const fixedCount = state.findings.filter(
    (f) => f.status === 'corregido'
  ).length;

  const filteredFindings = state.findings.filter((f) => {
    if (filter === 'pendiente') return f.status === 'pendiente';
    if (filter === 'done') return f.status !== 'pendiente';
    return true;
  });

  const handleAuditMark = (id: number) => {
    const target = state.findings.find((f) => f.id === id);
    const nextFindings = state.findings.map((f) =>
      f.id === id && f.status === 'pendiente'
        ? { ...f, status: 'auditado' as const }
        : f
    );
    onStateChange({
      ...state,
      findings: nextFindings,
      lastScoredAction: target
        ? `Hallazgo #${id} (${target.title}) registrado en Dossier`
        : state.lastScoredAction,
    });
  };

  const updateAuthQuiz = (
    field: 'rootAttempts' | 'attackerIp' | 'internalUser' | 'internalIp',
    value: string
  ) => {
    onStateChange({
      ...state,
      authLogQuiz: {
        ...state.authLogQuiz,
        [field]: value,
      },
    });
  };

  const handleValidateAuthQuiz = (e: React.FormEvent) => {
    e.preventDefault();
    setAuthSubmitted(true);
    const q = state.authLogQuiz;
    const res = evaluateAuthLogQuiz(
      q.rootAttempts,
      q.attackerIp,
      q.internalUser,
      q.internalIp
    );
    onStateChange({
      ...state,
      authLogQuiz: {
        ...q,
        solved: res.solved,
      },
      lastScoredAction: res.solved
        ? 'Informe forense auth.log validado (+misión Acto 2)'
        : state.lastScoredAction,
    });
    if (res.solved) {
      setQuizFeedback(
        'Informe validado: 12 intentos externos contra root desde 198.51.100.23 frente al despiste interno de lucia (192.168.10.41, 2 fallos seguidos de acceso válido).'
      );
    } else {
      const okCount = [
        res.validRootAttempts,
        res.validAttackerIp,
        res.validInternalUser,
        res.validInternalIp,
      ].filter(Boolean).length;
      setQuizFeedback(
        `${okCount}/4 evidencias correctas. Revisa las casillas marcadas en rojo contrastando /usr/local/share/fisios-retos/a07/auth.log en V1-Terminal.`
      );
    }
  };

  const getAuthInputClass = (key: AuthLogFieldKey) => {
    const ok = authFieldEval[key].ok;
    const borderCls = !showAuthFieldStatus
      ? 'border-[#3D4862] focus:border-[#3FB892]'
      : ok
      ? 'border-[#3FB892] bg-[#2A6B5C]/15'
      : 'border-[#E85656] bg-[#9E3232]/15';
    return `w-full bg-[#171923] border ${borderCls} px-2.5 py-1.5 text-[#E9EFF7] focus:outline-none`;
  };

  const renderAuthFieldStatus = (key: AuthLogFieldKey, value: string) => {
    if (!showAuthFieldStatus) return null;
    const check = authFieldEval[key];
    if (check.ok) {
      return (
        <div
          data-testid={`authlog-ok-${key}`}
          className="text-[10.5px] text-[#3FB892] flex items-center gap-1 mt-1"
        >
          <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
          <span>Evidencia correcta</span>
        </div>
      );
    }
    return (
      <div
        data-testid={`authlog-hint-${key}`}
        className="text-[10.5px] text-[#F2B84B] bg-[#9E3232]/20 border border-[#E85656]/60 px-2 py-1 mt-1 flex items-start gap-1.5 leading-snug"
      >
        <XCircle className="w-3.5 h-3.5 text-[#E85656] shrink-0 mt-0.5" aria-hidden="true" />
        <span>
          {value.trim() ? '' : 'Campo vacío · '}
          {state.examMode
            ? 'Contrasta este campo directamente en /usr/local/share/fisios-retos/a07/auth.log desde V1-Terminal.'
            : check.hint}
        </span>
      </div>
    );
  };

  const tabBtn = (id: DossierTab, label: string) => (
    <button
      key={id}
      id={`dossier-tab-${id}`}
      role="tab"
      type="button"
      aria-selected={tab === id}
      aria-controls={`dossier-panel-${id}`}
      onClick={() => setTab(id)}
      className={`px-3 py-2 text-[11px] font-pixel whitespace-nowrap cursor-pointer border-b-2 transition-colors ${
        tab === id
          ? 'border-[#3FB892] text-[#E9EFF7] bg-[#2B3347]'
          : 'border-transparent text-[#A4B4CC] hover:text-[#E9EFF7]'
      }`}
    >
      {label}
    </button>
  );

  return (
    <section
      aria-label="Dossier de Auditoría N0"
      className="w-full h-full flex flex-col bg-[#1F2433] border-l-2 border-[#3D4862] font-mono-ui text-xs overflow-hidden"
    >
      {/* Header */}
      <div className="px-4 py-3 bg-[#171923] border-b border-[#3D4862] flex items-center justify-between gap-2 shrink-0">
        <div>
          <h2 className="font-pixel text-xs text-[#E9EFF7]">
            Dossier · Índice {auditIndex}/100
          </h2>
          <p className="text-[11px] text-[#A4B4CC] mt-0.5">
            Situaciones: {auditedOrFixed}/14 ({fixedCount} corregidas) · Sellos:{' '}
            {dialogueStats.completedDialogues}/{dialogueStats.totalDialogues}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar Dossier"
          className="p-1.5 text-[#A4B4CC] hover:text-[#E9EFF7] hover:bg-[#2B3347] cursor-pointer"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Secciones del Dossier"
        className="flex items-center bg-[#171923] border-b border-[#3D4862] px-2 shrink-0 overflow-x-auto"
      >
        {tabBtn('situaciones', '14 Situaciones')}
        {tabBtn('sellos', `Sellos (${dialogueStats.completedDialogues}/3)`)}
        {tabBtn('clinica', 'Marta y Personal')}
        {tabBtn('authlog', state.authLogQuiz.solved ? 'auth.log ✓' : 'auth.log')}
      </div>

      {/* Content */}
      <div
        id={`dossier-panel-${tab}`}
        role="tabpanel"
        aria-labelledby={`dossier-tab-${tab}`}
        className="flex-1 overflow-y-auto p-4 fisios-scroll space-y-4"
      >
        {tab === 'situaciones' && (
          <>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1 bg-[#171923] p-1 border border-[#3D4862]">
                {(
                  [
                    ['all', 'Todas (14)'],
                    ['pendiente', 'Pendientes'],
                    ['done', 'Auditadas'],
                  ] as const
                ).map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setFilter(k)}
                    className={`px-2.5 py-1 text-[11px] cursor-pointer ${
                      filter === k
                        ? 'bg-[#3D4862] text-[#E9EFF7] font-semibold'
                        : 'text-[#A4B4CC] hover:text-[#E9EFF7]'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            <div className="divide-y divide-[#2B3347] border border-[#3D4862] bg-[#171923]">
              {filteredFindings.map((f) => {
                const room = getRoomById(f.room);
                const inspected =
                  !f.hotspotId || state.inspectedHotspots.includes(f.hotspotId);
                const subChecks = getFindingChecklist(state, f.id);
                const examSubmitted = Boolean(state.examInterventions?.[f.id]);
                const canShowRecommendation =
                  !state.examMode || examSubmitted || f.status !== 'pendiente';
                const canMarkAudited =
                  inspected && (!state.examMode || examSubmitted);
                const statusLabel =
                  f.status === 'corregido'
                    ? 'CORREGIDO'
                    : f.status === 'auditado'
                    ? 'AUDITADO'
                    : 'PENDIENTE';
                const statusClr =
                  f.status === 'corregido'
                    ? 'text-[#3FB892]'
                    : f.status === 'auditado'
                    ? 'text-[#F2B84B]'
                    : 'text-[#E85656]';

                return (
                  <div
                    key={f.id}
                    data-testid={`dossier-finding-${f.id}`}
                    className="p-3 space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[11px] text-[#798AA8] flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold text-[#CFD9E8]">
                            #{String(f.id).padStart(2, '0')}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{room.shortName}</span>
                          <span aria-hidden="true">·</span>
                          <span className={statusClr}>{statusLabel}</span>
                        </div>
                        <h3 className="text-[#E9EFF7] font-semibold text-xs mt-0.5">
                          {f.title}
                        </h3>
                      </div>
                      <button
                        type="button"
                        data-testid={`dossier-goto-${f.id}`}
                        onClick={() => onNavigateRoom(f.room, f.hotspotId)}
                        aria-label={`Ir a ${room.shortName} para situación ${f.id}`}
                        className="px-2 py-1 bg-[#2B3347] hover:bg-[#3D4862] text-[#CFD9E8] text-[10px] inline-flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        <MapPin className="w-3 h-3" aria-hidden="true" />
                        <span>Ir</span>
                      </button>
                    </div>
                    <p className="text-[11.5px] text-[#A4B4CC] leading-relaxed">
                      {f.summary}
                    </p>

                    {subChecks.length > 0 && (
                      <ul
                        aria-label={`Sub-controles de situación ${f.id}`}
                        className="space-y-1 bg-[#1F2433] border border-[#2B3347] px-2.5 py-1.5 text-[11px]"
                      >
                        {subChecks.map((sc) => (
                          <li
                            key={sc.id}
                            className={`flex items-center gap-1.5 ${
                              sc.done ? 'text-[#3FB892]' : 'text-[#A4B4CC]'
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
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      {canShowRecommendation ? (
                        <span className="text-[11px] text-[#798AA8]">
                          Acción: {f.recommendation}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] text-[#F2B84B]">
                          <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
                          <span>
                            Modo Examen: inspecciona en {room.shortName} y registra tu dictamen.
                          </span>
                        </span>
                      )}
                      {f.status === 'pendiente' && (
                        <button
                          type="button"
                          disabled={!canMarkAudited}
                          data-testid={`dossier-audit-btn-${f.id}`}
                          title={
                            !inspected
                              ? `Inspecciona primero el objeto en ${room.shortName}`
                              : state.examMode && !examSubmitted
                              ? 'Registra primero tu dictamen en la ficha de inspección'
                              : 'Marcar situación como auditada'
                          }
                          onClick={() => handleAuditMark(f.id)}
                          className={`inline-flex items-center gap-1 text-[11px] shrink-0 ${
                            canMarkAudited
                              ? 'text-[#3FB892] hover:underline cursor-pointer'
                              : 'text-[#798AA8] cursor-not-allowed opacity-75'
                          }`}
                        >
                          {!canMarkAudited && (
                            <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
                          )}
                          <span>
                            {!inspected
                              ? 'Inspecciona en sala'
                              : state.examMode && !examSubmitted
                              ? 'Dictamina en sala'
                              : 'Marcar auditada'}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}

        {tab === 'sellos' && (
          <div className="space-y-3" data-testid="dossier-seals-panel">
            <div className="bg-[#171923] border border-[#3D4862] p-3 flex items-center justify-between gap-3">
              <div>
                <div className="font-pixel text-[11px] text-[#3FB892]">
                  Índice de Auditoría · {auditIndex}/100
                </div>
                <p className="text-[11px] text-[#A4B4CC] mt-0.5">
                  Completa los diálogos de criterio técnico con Lucía, Elena y Marta para sumar puntos y sellar el dossier.
                </p>
              </div>
              <Award className="w-6 h-6 text-[#3FB892] shrink-0" aria-hidden="true" />
            </div>

            <div className="space-y-2.5">
              {REVIEW_DIALOGUES.map((d) => {
                const unlocked = d.isUnlocked(state);
                const prog = state.dialogueProgress?.[d.id];
                const sealed = Boolean(prog?.completed);
                const correct = prog?.correctCount ?? 0;
                const room = getRoomById(d.room);

                return (
                  <div
                    key={d.id}
                    className={`border p-3 bg-[#171923] space-y-2 ${
                      sealed ? 'border-[#3FB892]' : 'border-[#3D4862]'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <PixelPortrait character={d.character} size={44} />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="font-pixel text-[11px] text-[#E9EFF7]">
                            {d.speakerName}
                          </span>
                          {sealed ? (
                            <span
                              data-testid={`seal-green-${d.id}`}
                              className="px-1.5 py-0.5 bg-[#2A6B5C] border border-[#3FB892] text-[#E9EFF7] font-pixel text-[9.5px]"
                            >
                              SELLO VERDE ✓
                            </span>
                          ) : unlocked ? (
                            <span className="text-[10.5px] text-[#F2B84B]">
                              Disponible en {room.shortName}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[10.5px] text-[#798AA8]">
                              <Lock className="w-3 h-3" aria-hidden="true" />
                              <span>Bloqueado</span>
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-[#A4B4CC] mt-0.5">
                          {d.title}
                        </div>
                        <div className="text-[10.5px] text-[#798AA8] mt-1">
                          {unlocked
                            ? `Aciertos: ${correct}/${d.questions.length}`
                            : d.unlockSummary}
                        </div>
                      </div>
                    </div>

                    {unlocked && (
                      <div className="flex items-center justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => onOpenDialogue(d.id)}
                          className="pixel-btn inline-flex items-center gap-1.5 px-3 py-1 bg-[#2B3347] hover:bg-[#3FB892] hover:text-[#171923] text-[#E9EFF7] font-pixel text-[10px] cursor-pointer"
                        >
                          <MessageSquare className="w-3 h-3" aria-hidden="true" />
                          <span>{sealed ? 'Revisar respuestas' : 'Responder repaso'}</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {tab === 'clinica' && (
          <>
            <div className="space-y-2">
              <h3 className="font-pixel text-[11px] text-[#3FB892]">
                4 Exigencias de la directora Marta
              </h3>
              <div className="divide-y divide-[#2B3347] border border-[#3D4862] bg-[#171923]">
                {MARTA_REQUIREMENTS.map((req, idx) => (
                  <div key={req.id} className="p-3">
                    <div className="text-[#E9EFF7] font-semibold">
                      {idx + 1}. {req.title}
                    </div>
                    <p className="text-[#A4B4CC] text-[11.5px] mt-1">
                      {req.detail}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="font-pixel text-[11px] text-[#F2B84B]">
                Plantilla de Clínica Fisios ({FISIOS_STAFF.length} personas)
              </h3>
              <div className="border border-[#3D4862] bg-[#171923] overflow-x-auto">
                <table className="w-full text-left border-collapse text-[11px]">
                  <thead>
                    <tr className="border-b border-[#3D4862] text-[#798AA8]">
                      <th className="py-2 px-2.5">Usuario</th>
                      <th className="py-2 px-2.5">Nombre</th>
                      <th className="py-2 px-2.5">Rol / Grupo</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#2B3347]">
                    {FISIOS_STAFF.map((p) => (
                      <tr key={p.username}>
                        <td className="py-1.5 px-2.5 text-[#3FB892] font-semibold">
                          {p.username}
                        </td>
                        <td className="py-1.5 px-2.5 text-[#E9EFF7]">
                          {p.fullName}
                        </td>
                        <td className="py-1.5 px-2.5 text-[#A4B4CC]">
                          {p.role}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}

        {tab === 'authlog' && (
          <form onSubmit={handleValidateAuthQuiz} className="space-y-4">
            <div className="bg-[#171923] border border-[#3D4862] p-3 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 text-[#F2B84B] font-semibold">
                  <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Acto 2 · Auditoría de /usr/local/share/fisios-retos/a07/auth.log</span>
                </div>
                {onOpenTerminal && (
                  <button
                    type="button"
                    data-testid="authlog-open-terminal"
                    onClick={onOpenTerminal}
                    className="pixel-btn inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#2B3347] hover:bg-[#3FB892] hover:text-[#171923] text-[#E9EFF7] font-pixel text-[9.5px] shrink-0 cursor-pointer"
                  >
                    <Terminal className="w-3 h-3" aria-hidden="true" />
                    <span>Abrir V1-Terminal</span>
                  </button>
                )}
              </div>
              <p className="text-[#A4B4CC] text-[11.5px] leading-relaxed">
                Inspecciona el fichero desde V1-Terminal con <code className="text-[#3FB892]">grep</code> y <code className="text-[#3FB892]">wc -l</code> para distinguir el ataque externo de fuerza bruta frente al despiste interno de personal.
              </p>
            </div>

            <div className="space-y-3">
              <div>
                <label
                  htmlFor="auth-root-attempts"
                  className="block text-[#CFD9E8] mb-1"
                >
                  1. ¿Cuántos intentos fallidos <code className="text-[#3FB892]">for root</code> registra auth.log?
                </label>
                <input
                  id="auth-root-attempts"
                  type="text"
                  value={state.authLogQuiz.rootAttempts}
                  onChange={(e) => updateAuthQuiz('rootAttempts', e.target.value)}
                  placeholder="Ej. 0"
                  className={getAuthInputClass('rootAttempts')}
                />
                {renderAuthFieldStatus('rootAttempts', state.authLogQuiz.rootAttempts)}
              </div>

              <div>
                <label
                  htmlFor="auth-attacker-ip"
                  className="block text-[#CFD9E8] mb-1"
                >
                  2. ¿Desde qué IP externa se lanzaron los intentos contra root?
                </label>
                <input
                  id="auth-attacker-ip"
                  type="text"
                  value={state.authLogQuiz.attackerIp}
                  onChange={(e) => updateAuthQuiz('attackerIp', e.target.value)}
                  placeholder="Ej. 203.0.113.X"
                  className={getAuthInputClass('attackerIp')}
                />
                {renderAuthFieldStatus('attackerIp', state.authLogQuiz.attackerIp)}
              </div>

              <div>
                <label
                  htmlFor="auth-internal-user"
                  className="block text-[#CFD9E8] mb-1"
                >
                  3. ¿Qué usuario interno falló 2 veces y luego accedió correctamente?
                </label>
                <input
                  id="auth-internal-user"
                  type="text"
                  value={state.authLogQuiz.internalUser}
                  onChange={(e) => updateAuthQuiz('internalUser', e.target.value)}
                  placeholder="Ej. usuario"
                  className={getAuthInputClass('internalUser')}
                />
                {renderAuthFieldStatus('internalUser', state.authLogQuiz.internalUser)}
              </div>

              <div>
                <label
                  htmlFor="auth-internal-ip"
                  className="block text-[#CFD9E8] mb-1"
                >
                  4. ¿Desde qué IP interna accedió esa persona?
                </label>
                <input
                  id="auth-internal-ip"
                  type="text"
                  value={state.authLogQuiz.internalIp}
                  onChange={(e) => updateAuthQuiz('internalIp', e.target.value)}
                  placeholder="Ej. 192.168.10.X"
                  className={getAuthInputClass('internalIp')}
                />
                {renderAuthFieldStatus('internalIp', state.authLogQuiz.internalIp)}
              </div>
            </div>

            {quizFeedback && (
              <div
                className={`p-3 border text-[11.5px] leading-relaxed ${
                  state.authLogQuiz.solved
                    ? 'bg-[#2A6B5C]/25 border-[#3FB892] text-[#E9EFF7]'
                    : 'bg-[#9E3232]/25 border-[#E85656] text-[#E9EFF7]'
                }`}
              >
                {quizFeedback}
              </div>
            )}

            <button
              type="submit"
              className="pixel-btn inline-flex items-center gap-2 px-4 py-2 bg-[#3FB892] text-[#171923] font-pixel text-[11px] cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              <span>Validar informe auth.log</span>
            </button>
          </form>
        )}
      </div>
    </section>
  );
}
