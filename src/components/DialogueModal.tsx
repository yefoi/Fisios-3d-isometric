import { useState } from 'react';
import { Award, CheckCircle2, X, XCircle } from 'lucide-react';
import { computeAuditIndex, ReviewDialogueDef } from '../data/dialogues';
import { soundFx } from '../game/sound';
import { VirtualState } from '../types/game';
import PixelPortrait from './PixelPortrait';

interface DialogueModalProps {
  dialogue: ReviewDialogueDef;
  state: VirtualState;
  onStateChange: (next: VirtualState) => void;
  onClose: () => void;
}

export default function DialogueModal({
  dialogue,
  state,
  onStateChange,
  onClose,
}: DialogueModalProps) {
  const existing = state.dialogueProgress?.[dialogue.id];
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, string>>(
    existing?.answers ?? {}
  );
  const [submitted, setSubmitted] = useState<boolean>(Boolean(existing?.completed));

  const allAnswered = dialogue.questions.every((q) => Boolean(selectedAnswers[q.id]));

  const handleSelect = (questionId: string, optionId: string) => {
    soundFx.playClick();
    setSelectedAnswers((prev) => ({ ...prev, [questionId]: optionId }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!allAnswered) return;

    let correctCount = 0;
    for (const q of dialogue.questions) {
      if (selectedAnswers[q.id] === q.correctOptionId) {
        correctCount++;
      }
    }
    const allCorrect = correctCount === dialogue.questions.length;
    if (allCorrect) {
      soundFx.playMissionFanfare();
    } else if (correctCount > 0) {
      soundFx.playSuccess();
    } else {
      soundFx.playDenied();
    }

    const nextProgress = {
      ...(state.dialogueProgress ?? {}),
      [dialogue.id]: {
        answers: selectedAnswers,
        completed: allCorrect,
        correctCount,
        totalQuestions: dialogue.questions.length,
      },
    };
    onStateChange({
      ...state,
      dialogueProgress: nextProgress,
    });
    setSubmitted(true);
  };

  const liveCorrectCount = dialogue.questions.filter(
    (q) => selectedAnswers[q.id] === q.correctOptionId
  ).length;
  const auditIndex = computeAuditIndex(state);
  const isSealed = Boolean(state.dialogueProgress?.[dialogue.id]?.completed);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={dialogue.title}
      className="fixed inset-0 z-50 bg-[#171923]/80 flex items-center justify-center p-4"
    >
      <div className="pixel-panel max-w-2xl w-full max-h-[88vh] flex flex-col bg-[#1F2433] text-[#E9EFF7] font-mono-ui overflow-hidden">
        {/* Header with 32x32 procedural pixel portrait */}
        <div className="p-4 bg-[#171923] border-b-2 border-[#3D4862] flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3.5 min-w-0">
            <PixelPortrait character={dialogue.character} size={56} />
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-pixel text-xs text-[#3FB892]">
                  {dialogue.speakerName}
                </span>
                <span className="text-[11px] text-[#798AA8]">
                  · {dialogue.speakerRole}
                </span>
              </div>
              <h2 className="font-pixel text-[11.5px] text-[#E9EFF7] mt-1 leading-snug">
                {dialogue.title}
              </h2>
              <div className="text-[11px] text-[#A4B4CC] mt-0.5 flex items-center gap-2">
                <span>Índice de Auditoría: {auditIndex}/100</span>
                {isSealed && (
                  <span className="text-[#3FB892] font-bold">· SELLO VERDE ✓</span>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar diálogo de repaso"
            className="p-1.5 text-[#A4B4CC] hover:text-[#E9EFF7] hover:bg-[#2B3347] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable body */}
        <form
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto p-4 space-y-4 fisios-scroll text-xs"
        >
          <p className="p-3 bg-[#171923] border-l-4 border-[#3FB892] text-[#CFD9E8] leading-relaxed">
            {dialogue.intro}
          </p>

          {dialogue.questions.map((q) => {
            const chosen = selectedAnswers[q.id];
            const isCorrect = chosen === q.correctOptionId;

            return (
              <fieldset
                key={q.id}
                className="border border-[#3D4862] bg-[#171923] p-3.5 space-y-2.5"
              >
                <legend className="text-[#E9EFF7] font-semibold px-1 leading-snug">
                  {q.prompt}
                </legend>
                <div className="space-y-1.5">
                  {q.options.map((opt) => {
                    const active = chosen === opt.id;
                    let borderClass = active
                      ? 'border-[#3FB892] bg-[#2B3347]'
                      : 'border-[#2B3347] bg-[#1F2433] hover:border-[#556482]';

                    if (submitted && active) {
                      borderClass = isCorrect
                        ? 'border-[#3FB892] bg-[#2A6B5C]/30'
                        : 'border-[#E85656] bg-[#9E3232]/30';
                    }

                    return (
                      <label
                        key={opt.id}
                        className={`flex items-start gap-2.5 p-2.5 border cursor-pointer transition-colors ${borderClass}`}
                      >
                        <input
                          type="radio"
                          name={q.id}
                          value={opt.id}
                          checked={active}
                          onChange={() => {
                            if (submitted && isSealed) return;
                            setSubmitted(false);
                            handleSelect(q.id, opt.id);
                          }}
                          className="mt-0.5 accent-[#3FB892]"
                        />
                        <span className="text-[#CFD9E8] leading-relaxed">
                          {opt.label}
                        </span>
                      </label>
                    );
                  })}
                </div>

                {submitted && (
                  <div
                    className={`p-2.5 border text-[11.5px] leading-relaxed flex items-start gap-2 ${
                      isCorrect
                        ? 'border-[#3FB892] bg-[#2A6B5C]/20 text-[#E9EFF7]'
                        : 'border-[#E85656] bg-[#9E3232]/20 text-[#E9EFF7]'
                    }`}
                  >
                    {isCorrect ? (
                      <CheckCircle2
                        className="w-4 h-4 text-[#3FB892] shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                    ) : (
                      <XCircle
                        className="w-4 h-4 text-[#E85656] shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                    )}
                    <span>
                      <strong>{isCorrect ? 'Criterio correcto:' : 'Revisa el criterio:'}</strong>{' '}
                      {isCorrect
                        ? q.explanation
                        : 'Esta respuesta no protege el activo según criterio técnico. Prueba otra opción y vuelve a validar.'}
                    </span>
                  </div>
                )}
              </fieldset>
            );
          })}

          {submitted && (
            <div
              className={`p-3 border flex items-center justify-between gap-3 ${
                isSealed
                  ? 'border-[#3FB892] bg-[#2A6B5C]/25 text-[#E9EFF7]'
                  : 'border-[#F2B84B] bg-[#171923] text-[#F2B84B]'
              }`}
            >
              <div className="flex items-center gap-2">
                <Award className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  {isSealed
                    ? `¡Sello verde registrado en el Dossier! (${liveCorrectCount}/${dialogue.questions.length} aciertos · Índice de Auditoría actualizado)`
                    : `Has acertado ${liveCorrectCount}/${dialogue.questions.length}. Corrige las opciones en rojo para conseguir el sello verde en el Dossier.`}
                </span>
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="pixel-btn px-4 py-2 bg-[#2B3347] text-[#E9EFF7] hover:bg-[#3D4862] font-pixel text-[11px] cursor-pointer"
            >
              {isSealed ? 'Continuar auditoría' : 'Cerrar'}
            </button>
            {!isSealed && (
              <button
                type="submit"
                disabled={!allAnswered}
                className={`pixel-btn px-4 py-2 font-pixel text-[11px] cursor-pointer ${
                  allAnswered
                    ? 'bg-[#3FB892] text-[#171923] hover:bg-[#E9EFF7]'
                    : 'bg-[#2B3347] text-[#798AA8] cursor-not-allowed'
                }`}
              >
                Validar respuestas
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
