import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Calculator,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Lock,
  Sliders,
  X,
  XCircle,
} from 'lucide-react';
import { shuffleDialogueOptions } from '../data/dialogues';
import { ECONOMICS_PARAMS } from '../data/seedData';
import {
  BudgetFieldKey,
  evaluateBudgetFieldFeedback,
  evaluateBudgetQuiz,
  syncFindingsFromState,
} from '../engine/missions';
import { BudgetQuizState, VirtualState } from '../types/game';

interface BudgetModalProps {
  state: VirtualState;
  onStateChange: (next: VirtualState) => void;
  onClose: () => void;
}

type BudgetTab = 1 | 2 | 3 | 4;

export default function BudgetModal({
  state,
  onStateChange,
  onClose,
}: BudgetModalProps) {
  const [tab, setTab] = useState<BudgetTab>(1);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [showFormulas, setShowFormulas] = useState(false);
  const [checkedTabs, setCheckedTabs] = useState<Record<BudgetTab, boolean>>({
    1: false,
    2: false,
    3: false,
    4: false,
  });

  // Live combinable simulator state for Marta's 700 EUR budget (Tab 4)
  const [simBackup, setSimBackup] = useState(true);
  const [simSai, setSimSai] = useState(false);
  const [simInsurance, setSimInsurance] = useState(false);

  // Shuffle Tab 4 qualitative choices once per modal session and keep balanced phrasing
  const planOptions = useMemo(
    () =>
      shuffleDialogueOptions([
        {
          value: 'sai_and_insurance' as const,
          label:
            'Combinar SAI y ciberseguro este año para evitar cortes eléctricos y transferir parte del impacto',
        },
        {
          value: 'backup_only' as const,
          label:
            'Priorizar la copia diaria cifrada este año y posponer el SAI y el ciberseguro al próximo año',
        },
        {
          value: 'insurance_only' as const,
          label:
            'Contratar únicamente el ciberseguro y reservar el resto como fondo propio de soporte técnico',
        },
      ]),
    []
  );

  const justificationOptions = useMemo(
    () =>
      shuffleDialogueOptions([
        {
          value: 'cheaper_hardware' as const,
          label:
            'Prioriza el SAI preventivo porque evita cortes eléctricos frecuentes y se amortiza a lo largo de varios ejercicios.',
        },
        {
          value: 'data_health_and_ale' as const,
          label:
            'Cumple el RPO máximo en datos de salud (RGPD) y logra la mayor rebaja de ALE; una póliza no recupera historiales.',
        },
        {
          value: 'insurance_covers_all' as const,
          label:
            'Transfiere gran parte del impacto económico del ransomware a la aseguradora y deja margen para soporte técnico.',
        },
      ]),
    []
  );

  const rj45DecisionOptions = useMemo(
    () =>
      shuffleDialogueOptions([
        {
          value: 'buy_nac' as const,
          label:
            'Contratar la solución NAC propuesta para autenticar el puerto activo con control',
        },
        {
          value: 'disable_port_free' as const,
          label:
            'Deshabilitar el puerto en el switch al ser una medida proporcional y sin coste',
        },
      ]),
    []
  );

  const BLOCK_FORMULAS: Record<BudgetTab, { title: string; items: string[] }> = {
    1: {
      title: 'Fórmulas · Bloque 1 (sin cifras)',
      items: [
        'Coste de 1 día = Sesiones/día × Precio por sesión',
        'Coste de 1 hora = Coste de 1 día ÷ Horas de apertura diaria',
        'Coste de un tramo = Coste de 1 hora × Horas de parada',
      ],
    },
    2: {
      title: 'Fórmulas · Bloque 2 (ALE sin cifras)',
      items: [
        'Coste por incidente = (Parada × Coste unidad) + (Horas técnico × Tarifa/h)',
        'ALE (1 vez cada N años) = Coste por incidente ÷ N',
        'ALE (K veces al año) = Coste por incidente × K',
      ],
    },
    3: {
      title: 'Fórmulas · Bloque 3 (Salvaguardas y seguro)',
      items: [
        'Ahorro anual bruto = ALE original − Nueva ALE con salvaguarda',
        'Amortización anual = Coste del equipo ÷ Años de vida útil',
        'Coste anual con seguro = (% no cubierto × ALE del riesgo) + Prima anual',
      ],
    },
    4: {
      title: 'Fórmulas · Bloque 4 (Proporcionalidad y NAC)',
      items: [
        'ALE toma RJ45 = Coste del incidente ÷ Frecuencia en años',
        'Coste anual NAC = (Hardware ÷ Vida útil) + (Cuota mensual × 12)',
        'Criterio: no gastes más al año que la ALE si existe una medida proporcional a 0 €',
      ],
    },
  };

  const E = ECONOMICS_PARAMS;
  const q = state.budgetQuiz;
  const tab4Unlocked = q.section1Solved && q.section2Solved && q.section3Solved;
  const fieldEval = evaluateBudgetFieldFeedback(q);

  const updateField = <K extends keyof BudgetQuizState>(
    key: K,
    value: BudgetQuizState[K]
  ) => {
    const nextQuiz: BudgetQuizState = {
      ...state.budgetQuiz,
      [key]: value,
    };
    const evaluated = evaluateBudgetQuiz(nextQuiz);
    const mergedQuiz: BudgetQuizState = { ...nextQuiz, ...evaluated };
    const nextState = syncFindingsFromState({
      ...state,
      budgetQuiz: mergedQuiz,
      lastScoredAction: evaluated.allSolved
        ? 'Plan económico de 700 € aprobado con Marta'
        : state.lastScoredAction,
    });
    onStateChange(nextState);
    setFeedback(null);
  };

  const handleCheckTab = () => {
    const evaluated = evaluateBudgetQuiz(q);
    setCheckedTabs((prev) => ({ ...prev, [tab]: true }));
    const mergedQuiz: BudgetQuizState = { ...q, ...evaluated };
    const nextState = syncFindingsFromState({
      ...state,
      budgetQuiz: mergedQuiz,
      lastScoredAction: evaluated.allSolved
        ? 'Plan económico de 700 € aprobado con Marta'
        : state.lastScoredAction,
    });
    onStateChange(nextState);

    if (tab === 1) {
      setFeedback(
        evaluated.section1Solved
          ? 'Bloque 1 correcto: ya tienes las referencias base de coste de parada.'
          : 'Algunos campos del Bloque 1 necesitan ajuste. Revisa las pistas específicas junto a cada casilla.'
      );
    } else if (tab === 2) {
      setFeedback(
        evaluated.section2Solved
          ? 'Bloque 2 correcto: pérdidas anuales esperadas (ALE) de Riesgo A y Riesgo B verificadas.'
          : 'Revisa las pistas específicas de cada casilla del Bloque 2 para ajustar tus cálculos de ALE.'
      );
    } else if (tab === 3) {
      setFeedback(
        evaluated.section3Solved
          ? 'Bloque 3 correcto: eficacia de salvaguardas verificada. Ya puedes abrir el simulador del Bloque 4.'
          : 'Revisa los campos marcados en rojo del Bloque 3 con sus pistas individuales.'
      );
    } else {
      setFeedback(
        evaluated.section4Solved
          ? '¡Plan de 700 € y decisión sobre la toma RJ45 validados por Marta!'
          : 'Revisa las casillas marcadas en rojo del Bloque 4 y usa el simulador para comprobar tu decisión.'
      );
    }
  };

  // Live simulator calculations (purely derived from ECONOMICS_PARAMS)
  const simYear1Spend =
    (simBackup ? E.backupAnnualCost : 0) +
    (simSai ? E.saiTotalCost : 0) +
    (simInsurance ? E.insurancePremium : 0);
  const simRemaining = E.annualBudget - simYear1Spend;
  const simOverBudget = simRemaining < 0;

  // Expected annual downtime hours:
  // Risk A: 5 days * 12 h / 5 yrs = 12 h/yr without backup; 1 day * 12 h / 5 yrs = 2.4 h/yr with backup
  const simRiskADowntimeHrs = simBackup
    ? (E.backupResidualDays * E.hoursOpenPerDay) / E.riskAFreqYears
    : (E.riskADays * E.hoursOpenPerDay) / E.riskAFreqYears;
  // Risk B: 2 h * 3/yr = 6 h/yr without SAI; 0 h/yr with SAI
  const simRiskBDowntimeHrs = simSai ? 0 : E.riskBHours * E.riskBFreqPerYear;
  const simTotalDowntimeHrs =
    Math.round((simRiskADowntimeHrs + simRiskBDowntimeHrs) * 10) / 10;

  // Expected annual residual ALE (Risk A + Risk B):
  const baseRiskAAle = simBackup ? E.backupResidualAnnual : E.riskAAnnual;
  const effectiveRiskAAle = simInsurance
    ? Math.round(baseRiskAAle * E.insuranceResidualShare)
    : baseRiskAAle;
  const effectiveRiskBAle = simSai ? 0 : E.riskBAnnual;
  const simResidualAle = effectiveRiskAAle + effectiveRiskBAle;

  const simAnnualizedCost =
    (simBackup ? E.backupAnnualCost : 0) +
    (simSai ? E.saiAnnualCost : 0) +
    (simInsurance ? E.insurancePremium : 0);
  const simTotalEconomicExposure = simResidualAle + simAnnualizedCost;

  const renderInputStatus = (
    key: BudgetFieldKey,
    tabNum: BudgetTab,
    value: string
  ) => {
    const show = checkedTabs[tabNum] || (tabNum === 1 && q.section1Solved) || (tabNum === 2 && q.section2Solved) || (tabNum === 3 && q.section3Solved) || (tabNum === 4 && q.section4Solved);
    if (!show) return null;
    const check = fieldEval[key];
    if (check.ok) {
      return (
        <div
          data-testid={`budget-ok-${key}`}
          className="text-[10.5px] text-[#3FB892] flex items-center gap-1 mt-1"
        >
          <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
          <span>Correcto</span>
        </div>
      );
    }
    return (
      <div
        data-testid={`budget-hint-${key}`}
        className="text-[10.5px] text-[#F2B84B] bg-[#9E3232]/20 border border-[#E85656]/60 px-2 py-1 mt-1 flex items-start gap-1.5 leading-snug"
      >
        <XCircle className="w-3.5 h-3.5 text-[#E85656] shrink-0 mt-0.5" aria-hidden="true" />
        <span>
          {value.trim() ? '' : 'Campo vacío · '}
          {state.examMode
            ? 'Revisa el cálculo de este campo a partir de los parámetros del enunciado.'
            : check.hint}
        </span>
      </div>
    );
  };

  const getInputClass = (key: BudgetFieldKey, tabNum: BudgetTab) => {
    const show = checkedTabs[tabNum];
    const ok = fieldEval[key].ok;
    const borderCls = !show
      ? 'border-[#3D4862] focus:border-[#3FB892]'
      : ok
      ? 'border-[#3FB892] bg-[#2A6B5C]/15'
      : 'border-[#E85656] bg-[#9E3232]/15';
    return `w-28 bg-[#171923] border ${borderCls} px-2 py-1 text-right text-[#E9EFF7] font-mono-ui focus:outline-none`;
  };

  const tabButton = (
    id: BudgetTab,
    label: string,
    solved: boolean,
    locked = false
  ) => (
    <button
      key={id}
      id={`budget-tab-${id}`}
      role="tab"
      type="button"
      aria-selected={tab === id}
      aria-controls={`budget-panel-${id}`}
      aria-disabled={locked && !solved ? true : undefined}
      onClick={() => {
        setTab(id);
        setFeedback(null);
      }}
      className={`flex-1 min-w-0 px-1 py-2 text-[9px] font-pixel text-center truncate cursor-pointer border-b-2 transition-colors inline-flex items-center justify-center gap-1 ${
        tab === id
          ? 'border-[#3FB892] text-[#E9EFF7] bg-[#2B3347]'
          : locked
          ? 'border-transparent text-[#798AA8] hover:text-[#A4B4CC]'
          : 'border-transparent text-[#A4B4CC] hover:text-[#E9EFF7]'
      }`}
    >
      {locked && !solved ? (
        <Lock className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
      ) : null}
      <span className="truncate">{solved ? `✓ ${label}` : label}</span>
    </button>
  );

  return (
    <section
      aria-label="Despacho de Marta · Presupuesto y Riesgo"
      className="w-full h-full flex flex-col bg-[#1F2433] border-l-2 border-[#3D4862] font-mono-ui text-xs overflow-hidden"
    >
      {/* Header */}
      <div className="px-4 py-3 bg-[#171923] border-b border-[#3D4862] flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <h2 className="font-pixel text-xs text-[#E9EFF7] truncate">
            Despacho · Presupuesto ({E.annualBudget} €)
          </h2>
          <p className="text-[11px] text-[#A4B4CC] mt-0.5 truncate">
            {E.sessionsPerDay} sesiones/día × {E.pricePerSession} € · {E.hoursOpenPerDay} h/día ({E.openRange}) · Técnico {E.techHourlyRate} €/h
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar Presupuesto"
          className="p-1.5 text-[#A4B4CC] hover:text-[#E9EFF7] hover:bg-[#2B3347] cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Compact 4-column Tablist with ZERO horizontal overflow */}
      <div
        role="tablist"
        aria-label="Bloques de análisis económico"
        className="grid grid-cols-4 bg-[#171923] border-b border-[#3D4862] px-1 shrink-0"
      >
        {tabButton(1, '1. Parada', q.section1Solved)}
        {tabButton(2, '2. Riesgos', q.section2Solved)}
        {tabButton(3, '3. Medidas', q.section3Solved)}
        {tabButton(4, '4. Plan 700€', q.section4Solved, !tab4Unlocked)}
      </div>

      {/* Body */}
      <div
        id={`budget-panel-${tab}`}
        role="tabpanel"
        aria-labelledby={`budget-tab-${tab}`}
        className="flex-1 overflow-y-auto p-4 fisios-scroll space-y-4"
      >
        {/* Spoiler-free symbolic formula sheet for autonomous learners (Practice Mode only) */}
        {!state.examMode && !(tab === 4 && !tab4Unlocked) && (
          <div className="bg-[#171923] border border-[#3D4862]">
            <button
              type="button"
              data-testid="budget-formulas-toggle"
              aria-expanded={showFormulas}
              onClick={() => setShowFormulas((v) => !v)}
              className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left text-[11px] text-[#CFD9E8] hover:bg-[#2B3347] cursor-pointer"
            >
              <span className="inline-flex items-center gap-1.5 font-pixel text-[10px] text-[#F2B84B]">
                <BookOpen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Fórmulas (sin cifras) · Bloque {tab}</span>
              </span>
              {showFormulas ? (
                <ChevronUp className="w-3.5 h-3.5 text-[#A4B4CC]" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 text-[#A4B4CC]" aria-hidden="true" />
              )}
            </button>
            {showFormulas && (
              <div
                data-testid="budget-formulas-panel"
                className="px-3 pb-2.5 pt-2 border-t border-[#2B3347] text-[11px] text-[#A4B4CC]"
              >
                <ul className="space-y-1">
                  {BLOCK_FORMULAS[tab].items.map((line) => (
                    <li key={line} className="text-[#CFD9E8] leading-snug">
                      • {line}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {tab === 1 && (
          <div className="space-y-3">
            <div className="bg-[#171923] border border-[#3D4862] p-3 text-[#CFD9E8] leading-relaxed">
              <div className="font-pixel text-[10.5px] text-[#3FB892] mb-1">
                Parámetros de facturación de Fisios
              </div>
              {E.sessionsPerDay} sesiones/día a {E.pricePerSession} €/sesión · Abierto {E.hoursOpenPerDay} h/día ({E.openRange}) · Soporte técnico externo: {E.techHourlyRate} €/hora.
            </div>

            <div className="bg-[#171923] border border-[#3D4862] p-3 space-y-3">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="b-cost-day" className="text-[#CFD9E8]">
                    Coste de 1 día completo de parada (€)
                  </label>
                  <input
                    id="b-cost-day"
                    type="text"
                    value={q.costDay}
                    onChange={(e) => updateField('costDay', e.target.value)}
                    placeholder="€"
                    className={getInputClass('costDay', 1)}
                  />
                </div>
                {renderInputStatus('costDay', 1, q.costDay)}
              </div>

              <div>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="b-cost-hour" className="text-[#CFD9E8]">
                    Coste de 1 hora de parada (€)
                  </label>
                  <input
                    id="b-cost-hour"
                    type="text"
                    value={q.costHour}
                    onChange={(e) => updateField('costHour', e.target.value)}
                    placeholder="€"
                    className={getInputClass('costHour', 1)}
                  />
                </div>
                {renderInputStatus('costHour', 1, q.costHour)}
              </div>

              <div>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="b-cost-half" className="text-[#CFD9E8]">
                    Coste de media mañana / {String(E.halfMorningHours).replace('.', ',')} h (€)
                  </label>
                  <input
                    id="b-cost-half"
                    type="text"
                    value={q.costHalfMorning}
                    onChange={(e) => updateField('costHalfMorning', e.target.value)}
                    placeholder="€"
                    className={getInputClass('costHalfMorning', 1)}
                  />
                </div>
                {renderInputStatus('costHalfMorning', 1, q.costHalfMorning)}
              </div>
            </div>
          </div>
        )}

        {tab === 2 && (
          <div className="space-y-3">
            <div className="bg-[#171923] border border-[#3D4862] p-3 space-y-2.5">
              <div className="font-pixel text-[11px] text-[#E85656]">
                Riesgo A · Ransomware sin copia (1 vez cada {E.riskAFreqYears} años)
              </div>
              <p className="text-[11.5px] text-[#A4B4CC]">
                Impacto: {E.riskADays} días de parada + {E.riskATechHours} horas de técnico ({E.techHourlyRate} €/h).
              </p>
              <div>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="b-ra-inc" className="text-[#CFD9E8]">
                    Coste por incidente (€)
                  </label>
                  <input
                    id="b-ra-inc"
                    type="text"
                    value={q.riskAIncident}
                    onChange={(e) => updateField('riskAIncident', e.target.value)}
                    placeholder="€"
                    className={getInputClass('riskAIncident', 2)}
                  />
                </div>
                {renderInputStatus('riskAIncident', 2, q.riskAIncident)}
              </div>
              <div>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="b-ra-ale" className="text-[#CFD9E8]">
                    Pérdida anual esperada · ALE (€/año)
                  </label>
                  <input
                    id="b-ra-ale"
                    type="text"
                    value={q.riskAAnnual}
                    onChange={(e) => updateField('riskAAnnual', e.target.value)}
                    placeholder="€/año"
                    className={getInputClass('riskAAnnual', 2)}
                  />
                </div>
                {renderInputStatus('riskAAnnual', 2, q.riskAAnnual)}
              </div>
            </div>

            <div className="bg-[#171923] border border-[#3D4862] p-3 space-y-2.5">
              <div className="font-pixel text-[11px] text-[#F2B84B]">
                Riesgo B · Cortes de luz sin SAI ({E.riskBFreqPerYear} veces al año)
              </div>
              <p className="text-[11.5px] text-[#A4B4CC]">
                Impacto: {E.riskBHours} h de parada + {E.riskBTechHours} h de técnico cada corte.
              </p>
              <div>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="b-rb-inc" className="text-[#CFD9E8]">
                    Coste por corte (€)
                  </label>
                  <input
                    id="b-rb-inc"
                    type="text"
                    value={q.riskBIncident}
                    onChange={(e) => updateField('riskBIncident', e.target.value)}
                    placeholder="€"
                    className={getInputClass('riskBIncident', 2)}
                  />
                </div>
                {renderInputStatus('riskBIncident', 2, q.riskBIncident)}
              </div>
              <div>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="b-rb-ale" className="text-[#CFD9E8]">
                    Pérdida anual esperada · ALE (€/año)
                  </label>
                  <input
                    id="b-rb-ale"
                    type="text"
                    value={q.riskBAnnual}
                    onChange={(e) => updateField('riskBAnnual', e.target.value)}
                    placeholder="€/año"
                    className={getInputClass('riskBAnnual', 2)}
                  />
                </div>
                {renderInputStatus('riskBAnnual', 2, q.riskBAnnual)}
              </div>
            </div>
          </div>
        )}

        {tab === 3 && (
          <div className="space-y-3">
            {/* Daily backup */}
            <div className="bg-[#171923] border border-[#3D4862] p-3 space-y-2.5">
              <div className="font-pixel text-[11px] text-[#3FB892]">
                Salvaguarda 1 · Copia diaria cifrada ({E.backupAnnualCost} €/año)
              </div>
              <p className="text-[11.5px] text-[#A4B4CC]">
                Reduce Riesgo A a {E.backupResidualDays} día de parada + {E.backupResidualTechHours} h de técnico (1 vez cada {E.riskAFreqYears} años).
              </p>
              <div>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="b-bk-inc">Nuevo coste por incidente (€)</label>
                  <input
                    id="b-bk-inc"
                    type="text"
                    value={q.backupIncident}
                    onChange={(e) => updateField('backupIncident', e.target.value)}
                    placeholder="€"
                    className={getInputClass('backupIncident', 3)}
                  />
                </div>
                {renderInputStatus('backupIncident', 3, q.backupIncident)}
              </div>
              <div>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="b-bk-ale">Nueva ALE con copia (€/año)</label>
                  <input
                    id="b-bk-ale"
                    type="text"
                    value={q.backupAnnual}
                    onChange={(e) => updateField('backupAnnual', e.target.value)}
                    placeholder="€/año"
                    className={getInputClass('backupAnnual', 3)}
                  />
                </div>
                {renderInputStatus('backupAnnual', 3, q.backupAnnual)}
              </div>
              <div>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="b-bk-sav">Ahorro anual bruto en ALE (€/año)</label>
                  <input
                    id="b-bk-sav"
                    type="text"
                    value={q.backupSavings}
                    onChange={(e) => updateField('backupSavings', e.target.value)}
                    placeholder="€/año"
                    className={getInputClass('backupSavings', 3)}
                  />
                </div>
                {renderInputStatus('backupSavings', 3, q.backupSavings)}
              </div>
              <div>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="b-bk-type">Tipo de salvaguarda</label>
                  <select
                    id="b-bk-type"
                    value={q.backupType}
                    onChange={(e) =>
                      updateField(
                        'backupType',
                        e.target.value as BudgetQuizState['backupType']
                      )
                    }
                    className="bg-[#1F2433] border border-[#3D4862] px-2 py-1 text-[#E9EFF7]"
                  >
                    <option value="">Seleccionar...</option>
                    <option value="preventiva">Preventiva</option>
                    <option value="detectiva">Detectiva</option>
                    <option value="correctiva">Correctiva</option>
                  </select>
                </div>
                {renderInputStatus('backupType', 3, q.backupType)}
              </div>
            </div>

            {/* SAI */}
            <div className="bg-[#171923] border border-[#3D4862] p-3 space-y-2.5">
              <div className="font-pixel text-[11px] text-[#F2B84B]">
                Salvaguarda 2 · SAI ({E.saiTotalCost} €, vida útil {E.saiYears} años, elimina Riesgo B)
              </div>
              <div>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="b-sai-yr">Coste amortizado anual (€/año)</label>
                  <input
                    id="b-sai-yr"
                    type="text"
                    value={q.saiAnnualCost}
                    onChange={(e) => updateField('saiAnnualCost', e.target.value)}
                    placeholder="€/año"
                    className={getInputClass('saiAnnualCost', 3)}
                  />
                </div>
                {renderInputStatus('saiAnnualCost', 3, q.saiAnnualCost)}
              </div>
              <div>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="b-sai-type">Tipo de salvaguarda</label>
                  <select
                    id="b-sai-type"
                    value={q.saiType}
                    onChange={(e) =>
                      updateField(
                        'saiType',
                        e.target.value as BudgetQuizState['saiType']
                      )
                    }
                    className="bg-[#1F2433] border border-[#3D4862] px-2 py-1 text-[#E9EFF7]"
                  >
                    <option value="">Seleccionar...</option>
                    <option value="preventiva">Preventiva</option>
                    <option value="detectiva">Detectiva</option>
                    <option value="correctiva">Correctiva</option>
                  </select>
                </div>
                {renderInputStatus('saiType', 3, q.saiType)}
              </div>
            </div>

            {/* Cyber Insurance */}
            <div className="bg-[#171923] border border-[#3D4862] p-3 space-y-2.5">
              <div className="font-pixel text-[11px] text-[#A4B4CC]">
                Ciberseguro ({E.insurancePremium} €/año · cubre el {Math.round(E.insuranceCoverage * 100)} % de pérdidas de Riesgo A)
              </div>
              <p className="text-[11px] text-[#798AA8]">
                Coste anual total = {Math.round(E.insuranceResidualShare * 100)} % residual de ALE + {E.insurancePremium} € de prima anual.
              </p>
              <div>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="b-ins-no">Coste anual SIN copia (€/año)</label>
                  <input
                    id="b-ins-no"
                    type="text"
                    value={q.insuranceWithoutBackup}
                    onChange={(e) =>
                      updateField('insuranceWithoutBackup', e.target.value)
                    }
                    placeholder="€/año"
                    className={getInputClass('insuranceWithoutBackup', 3)}
                  />
                </div>
                {renderInputStatus(
                  'insuranceWithoutBackup',
                  3,
                  q.insuranceWithoutBackup
                )}
              </div>
              <div>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="b-ins-yes">Coste anual CON copia (€/año)</label>
                  <input
                    id="b-ins-yes"
                    type="text"
                    value={q.insuranceWithBackup}
                    onChange={(e) =>
                      updateField('insuranceWithBackup', e.target.value)
                    }
                    placeholder="€/año"
                    className={getInputClass('insuranceWithBackup', 3)}
                  />
                </div>
                {renderInputStatus('insuranceWithBackup', 3, q.insuranceWithBackup)}
              </div>
            </div>
          </div>
        )}

        {tab === 4 && !tab4Unlocked && (
          <div
            data-testid="budget-tab4-locked"
            className="bg-[#171923] border border-[#C77D26] p-4 space-y-3"
          >
            <div className="flex items-center gap-2 font-pixel text-[11px] text-[#F2B84B]">
              <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Bloque 4 bloqueado hasta completar cálculos previos</span>
            </div>
            <p className="text-[11.5px] text-[#CFD9E8] leading-relaxed">
              Para experimentar en el simulador de {E.annualBudget} € de Marta sin adelantar resultados, completa y valida primero los Bloques 1, 2 y 3.
            </p>
            <ul className="space-y-1 text-[11px]">
              <li className={q.section1Solved ? 'text-[#3FB892]' : 'text-[#A4B4CC]'}>
                {q.section1Solved ? '✓' : '○'} Bloque 1 · Coste de parada
              </li>
              <li className={q.section2Solved ? 'text-[#3FB892]' : 'text-[#A4B4CC]'}>
                {q.section2Solved ? '✓' : '○'} Bloque 2 · Pérdidas esperadas (Riesgos A y B)
              </li>
              <li className={q.section3Solved ? 'text-[#3FB892]' : 'text-[#A4B4CC]'}>
                {q.section3Solved ? '✓' : '○'} Bloque 3 · Eficacia de salvaguardas
              </li>
            </ul>
            <button
              type="button"
              onClick={() => {
                setTab(!q.section1Solved ? 1 : !q.section2Solved ? 2 : 3);
                setFeedback(null);
              }}
              className="pixel-btn px-3 py-1.5 bg-[#3FB892] text-[#171923] font-pixel text-[10.5px] cursor-pointer"
            >
              Ir al bloque pendiente
            </button>
          </div>
        )}

        {tab === 4 && tab4Unlocked && (
          <div className="space-y-3">
            {/* Live Interactive Combinable 700 EUR Budget Simulator */}
            <div
              data-testid="budget-simulator"
              className="bg-[#171923] border-2 border-[#2A6B5C] p-3 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-pixel text-[10.5px] text-[#3FB892]">
                  <Sliders className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Simulador combinable · {E.annualBudget} € de Marta</span>
                </div>
                <span className="text-[10px] text-[#798AA8]">En vivo</span>
              </div>

              <div className="grid grid-cols-1 gap-1.5">
                <label className="flex items-center justify-between gap-2 px-2.5 py-1.5 border border-[#3D4862] bg-[#1F2433] cursor-pointer hover:border-[#3FB892]">
                  <span className="flex items-center gap-2 text-[#E9EFF7]">
                    <input
                      type="checkbox"
                      checked={simBackup}
                      onChange={(e) => setSimBackup(e.target.checked)}
                      data-testid="sim-toggle-backup"
                      className="accent-[#3FB892] cursor-pointer"
                    />
                    <span>Copia diaria cifrada</span>
                  </span>
                  <span className="text-[11px] text-[#3FB892] font-bold">
                    {E.backupAnnualCost} € Año 1
                  </span>
                </label>

                <label className="flex items-center justify-between gap-2 px-2.5 py-1.5 border border-[#3D4862] bg-[#1F2433] cursor-pointer hover:border-[#F2B84B]">
                  <span className="flex items-center gap-2 text-[#E9EFF7]">
                    <input
                      type="checkbox"
                      checked={simSai}
                      onChange={(e) => setSimSai(e.target.checked)}
                      data-testid="sim-toggle-sai"
                      className="accent-[#F2B84B] cursor-pointer"
                    />
                    <span>SAI / UPS (elimina Riesgo B)</span>
                  </span>
                  <span className="text-[11px] text-[#F2B84B] font-bold">
                    {E.saiTotalCost} € Año 1 ({E.saiAnnualCost} €/año)
                  </span>
                </label>

                <label className="flex items-center justify-between gap-2 px-2.5 py-1.5 border border-[#3D4862] bg-[#1F2433] cursor-pointer hover:border-[#A4B4CC]">
                  <span className="flex items-center gap-2 text-[#E9EFF7]">
                    <input
                      type="checkbox"
                      checked={simInsurance}
                      onChange={(e) => setSimInsurance(e.target.checked)}
                      data-testid="sim-toggle-insurance"
                      className="accent-[#A4B4CC] cursor-pointer"
                    />
                    <span>Ciberseguro (cubre 80 % Riesgo A)</span>
                  </span>
                  <span className="text-[11px] text-[#A4B4CC] font-bold">
                    {E.insurancePremium} € Año 1
                  </span>
                </label>
              </div>

              {/* Live Metrics Strip */}
              <div className="grid grid-cols-3 gap-2 pt-1">
                <div
                  className={`p-2 border ${
                    simOverBudget
                      ? 'border-[#E85656] bg-[#9E3232]/25'
                      : 'border-[#3D4862] bg-[#1F2433]'
                  }`}
                >
                  <div className="text-[9.5px] uppercase text-[#A4B4CC]">
                    Saldo disponible
                  </div>
                  <div
                    data-testid="sim-remaining-budget"
                    className={`font-pixel text-[11px] mt-0.5 ${
                      simOverBudget ? 'text-[#E85656]' : 'text-[#3FB892]'
                    }`}
                  >
                    {simRemaining} €
                  </div>
                  <div className="text-[9.5px] text-[#798AA8]">
                    Gasto: {simYear1Spend} € / {E.annualBudget} €
                  </div>
                </div>

                <div className="p-2 border border-[#3D4862] bg-[#1F2433]">
                  <div className="text-[9.5px] uppercase text-[#A4B4CC]">
                    Parada estimada
                  </div>
                  <div
                    data-testid="sim-downtime-hours"
                    className="font-pixel text-[11px] text-[#F2B84B] mt-0.5"
                  >
                    {simTotalDowntimeHrs} h/año
                  </div>
                  <div className="text-[9.5px] text-[#798AA8]">
                    Riesgo A + B
                  </div>
                </div>

                <div className="p-2 border border-[#3D4862] bg-[#1F2433]">
                  <div className="text-[9.5px] uppercase text-[#A4B4CC]">
                    ALE residual
                  </div>
                  <div
                    data-testid="sim-residual-ale"
                    className="font-pixel text-[11px] text-[#E9EFF7] mt-0.5"
                  >
                    {simResidualAle.toLocaleString('es-ES')} €/año
                  </div>
                  <div className="text-[9.5px] text-[#798AA8]">
                    Total: {simTotalEconomicExposure.toLocaleString('es-ES')} €/año
                  </div>
                </div>
              </div>

              {simOverBudget && (
                <div className="flex items-center gap-1.5 text-[10.5px] text-[#E85656] bg-[#9E3232]/20 border border-[#E85656]/60 px-2 py-1">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    Esta combinación supera el techo de {E.annualBudget} € del ejercicio actual en {Math.abs(simRemaining)} €.
                  </span>
                </div>
              )}
            </div>

            {/* Final Defense of the Chosen Decision (shuffled, length-balanced qualitative options) */}
            <div className="bg-[#171923] border border-[#3D4862] p-3 space-y-2.5">
              <div className="font-pixel text-[11px] text-[#3FB892]">
                Defensa final de la decisión para Marta
              </div>
              <div className="space-y-1.5">
                {planOptions.map((opt) => (
                  <label
                    key={opt.value}
                    className={`flex items-start gap-2 p-2 border cursor-pointer ${
                      q.selectedBudgetPlan === opt.value
                        ? 'border-[#3FB892] bg-[#2B3347]'
                        : 'border-[#2B3347] hover:border-[#556482]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="budget-plan"
                      checked={q.selectedBudgetPlan === opt.value}
                      onChange={() => updateField('selectedBudgetPlan', opt.value)}
                      className="mt-0.5 accent-[#3FB892]"
                    />
                    <span className="text-[#E9EFF7] text-[11.5px]">{opt.label}</span>
                  </label>
                ))}
                {renderInputStatus('selectedBudgetPlan', 4, q.selectedBudgetPlan)}
              </div>

              <div className="pt-1">
                <label
                  htmlFor="b-just"
                  className="block text-[#CFD9E8] mb-1 text-[11.5px]"
                >
                  Justificación estratégica para Marta:
                </label>
                <select
                  id="b-just"
                  value={q.budgetJustification}
                  onChange={(e) =>
                    updateField(
                      'budgetJustification',
                      e.target.value as BudgetQuizState['budgetJustification']
                    )
                  }
                  className="w-full bg-[#1F2433] border border-[#3D4862] px-2 py-1.5 text-[#E9EFF7] text-[11.5px]"
                >
                  <option value="">Elige la justificación...</option>
                  {justificationOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                {renderInputStatus('budgetJustification', 4, q.budgetJustification)}
              </div>
            </div>

            {/* Waiting Room RJ45 Analysis */}
            <div className="bg-[#171923] border border-[#3D4862] p-3 space-y-2.5">
              <div className="font-pixel text-[11px] text-[#F2B84B]">
                Toma de red RJ45 de la Sala de espera
              </div>
              <p className="text-[11.5px] text-[#A4B4CC]">
                Ataque físico desde la toma: 1 vez/{E.rj45FreqYears} años ({E.rj45Incident.toLocaleString('es-ES')} €). Proveedor ofrece Opción A (NAC): {E.rj45NacHardware.toLocaleString('es-ES')} €/{E.rj45NacYears} años + {E.rj45NacMonthly} €/mes.
              </p>
              <div>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="b-rj-ale">Pérdida anual esperada toma RJ45 (€/año)</label>
                  <input
                    id="b-rj-ale"
                    type="text"
                    value={q.rj45AnnualLoss}
                    onChange={(e) => updateField('rj45AnnualLoss', e.target.value)}
                    placeholder="€/año"
                    className={getInputClass('rj45AnnualLoss', 4)}
                  />
                </div>
                {renderInputStatus('rj45AnnualLoss', 4, q.rj45AnnualLoss)}
              </div>
              <div>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="b-rj-opt">Coste anual de Opción A (€/año)</label>
                  <input
                    id="b-rj-opt"
                    type="text"
                    value={q.rj45OptionACost}
                    onChange={(e) => updateField('rj45OptionACost', e.target.value)}
                    placeholder="€/año"
                    className={getInputClass('rj45OptionACost', 4)}
                  />
                </div>
                {renderInputStatus('rj45OptionACost', 4, q.rj45OptionACost)}
              </div>
              <div>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="b-rj-dec">Decisión recomendada</label>
                  <select
                    id="b-rj-dec"
                    value={q.rj45Decision}
                    onChange={(e) =>
                      updateField(
                        'rj45Decision',
                        e.target.value as BudgetQuizState['rj45Decision']
                      )
                    }
                    className="bg-[#1F2433] border border-[#3D4862] px-2 py-1 text-[#E9EFF7] text-[11px]"
                  >
                    <option value="">Seleccionar...</option>
                    {rj45DecisionOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                {renderInputStatus('rj45Decision', 4, q.rj45Decision)}
              </div>
            </div>
          </div>
        )}

        {feedback && (
          <div
            className={`p-3 border text-[11.5px] leading-relaxed ${
              feedback.includes('correcto') || feedback.includes('validados')
                ? 'bg-[#2A6B5C]/25 border-[#3FB892] text-[#E9EFF7]'
                : 'bg-[#9E3232]/25 border-[#E85656] text-[#E9EFF7]'
            }`}
          >
            {feedback}
          </div>
        )}

        {!(tab === 4 && !tab4Unlocked) && (
          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={handleCheckTab}
              className="pixel-btn inline-flex items-center gap-2 px-4 py-2 bg-[#3FB892] text-[#171923] font-pixel text-[11px] cursor-pointer"
            >
              <Calculator className="w-4 h-4" aria-hidden="true" />
              <span>Comprobar bloque {tab}</span>
            </button>

            {q.allSolved && (
              <span className="inline-flex items-center gap-1 text-[#3FB892] font-pixel text-[11px]">
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                <span>Aprobado por Marta</span>
              </span>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
