import { useState } from 'react';
import { Calculator, CheckCircle2, X } from 'lucide-react';
import { ECONOMICS_PARAMS } from '../data/seedData';
import { evaluateBudgetQuiz } from '../engine/missions';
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
  const q = state.budgetQuiz;

  const updateField = <K extends keyof BudgetQuizState>(
    key: K,
    value: BudgetQuizState[K]
  ) => {
    const updated: BudgetQuizState = { ...q, [key]: value };
    const evalRes = evaluateBudgetQuiz(updated);
    onStateChange({
      ...state,
      budgetQuiz: {
        ...updated,
        ...evalRes,
      },
    });
  };

  const handleCheckTab = () => {
    const evalRes = evaluateBudgetQuiz(q);
    onStateChange({
      ...state,
      budgetQuiz: {
        ...q,
        ...evalRes,
      },
    });

    if (tab === 1) {
      setFeedback(
        evalRes.section1Solved
          ? 'Bloque 1 correcto: 60 × 40 € = 2.400 €/día · 2.400 / 12 h = 200 €/h · 2,5 h = 500 €.'
          : 'Revisa los cálculos: 60 sesiones × 40 €/sesión al día; clínica abierta 12 h/día (9:00–21:00); media mañana = 2,5 h.'
      );
    } else if (tab === 2) {
      setFeedback(
        evalRes.section2Solved
          ? 'Bloque 2 correcto: Riesgo A (ransomware) = 14.000 €/incidente (2.800 €/año); Riesgo B (cortes) = 500 €/incidente (1.500 €/año).'
          : 'Revisa Riesgo A (5 días parada + 40 h × 50 €; ÷ 5 años) y Riesgo B (2 h parada + 2 h × 50 €; × 3 veces/año).'
      );
    } else if (tab === 3) {
      setFeedback(
        evalRes.section3Solved
          ? 'Bloque 3 correcto: Copia diaria (correctiva) ahorra 2.240 €/año; SAI (preventiva) cuesta 40 €/año; seguro sin copia = 960 €/año y con copia = 512 €/año.'
          : 'Revisa: Copia reduce Riesgo A a 1 día + 8 h técnico (2.800 € -> 560 €/año); SAI = 200 €/5 años; seguro cubre 80% + 400 € de prima.'
      );
    } else {
      setFeedback(
        evalRes.section4Solved
          ? 'Bloque 4 correcto: con 700 € prioriza Copia diaria (600 €) por datos de salud, RPO <= 1 día y mayor ahorro ALE. En la sala de espera, deshabilitar la toma cuesta 0 € frente a 1.100 €/año de NAC.'
          : 'Revisa: 700 € -> prioriza Copia diaria (600 €) para proteger datos de salud y evitar la mayor pérdida esperada (el seguro no cubre sanciones, reputación ni datos borrados). Toma RJ45: 2.800 €/10 = 280 €/año vs Opción A (1.900/5 + 60×12 = 1.100 €/año) -> deshabilitar gratis.'
      );
    }
  };

  const tabButton = (id: BudgetTab, label: string, solved: boolean) => (
    <button
      type="button"
      onClick={() => {
        setTab(id);
        setFeedback(null);
      }}
      className={`px-2.5 py-2 text-[10.5px] font-pixel whitespace-nowrap cursor-pointer border-b-2 transition-colors ${
        tab === id
          ? 'border-[#3FB892] text-[#E9EFF7] bg-[#2B3347]'
          : 'border-transparent text-[#A4B4CC] hover:text-[#E9EFF7]'
      }`}
    >
      {solved ? `✓ ${label}` : label}
    </button>
  );

  const inputCls =
    'w-28 bg-[#171923] border border-[#3D4862] px-2 py-1 text-right text-[#E9EFF7] font-mono-ui focus:border-[#3FB892] focus:outline-none';

  return (
    <section
      aria-label="Despacho de Marta · Presupuesto y Riesgo"
      className="w-full h-full flex flex-col bg-[#1F2433] border-l-2 border-[#3D4862] font-mono-ui text-xs overflow-hidden"
    >
      {/* Header */}
      <div className="px-4 py-3 bg-[#171923] border-b border-[#3D4862] flex items-center justify-between gap-2 shrink-0">
        <div>
          <h2 className="font-pixel text-xs text-[#E9EFF7]">
            Despacho · Presupuesto (700 €)
          </h2>
          <p className="text-[11px] text-[#A4B4CC] mt-0.5">
            {ECONOMICS_PARAMS.sessionsPerDay} sesiones/día × {ECONOMICS_PARAMS.pricePerSession} € · {ECONOMICS_PARAMS.hoursOpenPerDay} h/día ({ECONOMICS_PARAMS.openRange}) · Técnico {ECONOMICS_PARAMS.techHourlyRate} €/h
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar Presupuesto"
          className="p-1.5 text-[#A4B4CC] hover:text-[#E9EFF7] hover:bg-[#2B3347] cursor-pointer"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Tabs */}
      <div className="flex items-center bg-[#171923] border-b border-[#3D4862] px-2 shrink-0 overflow-x-auto">
        {tabButton(1, '1. Parada', q.section1Solved)}
        {tabButton(2, '2. Riesgos A/B', q.section2Solved)}
        {tabButton(3, '3. Salvaguardas', q.section3Solved)}
        {tabButton(4, '4. 700 € + RJ45', q.section4Solved)}
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-4 fisios-scroll space-y-4">
        {tab === 1 && (
          <div className="space-y-3">
            <div className="bg-[#171923] border border-[#3D4862] p-3 text-[#CFD9E8] leading-relaxed">
              <div className="font-pixel text-[11px] text-[#3FB892] mb-1">
                Parámetros de facturación de Fisios
              </div>
              <p className="text-[11.5px] text-[#A4B4CC]">
                60 sesiones/día a 40 €/sesión · Abierto 12 h/día (09:00–21:00) · Soporte técnico externo: 50 €/hora.
              </p>
            </div>

            <div className="space-y-2.5 bg-[#171923] border border-[#3D4862] p-3">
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
                  className={inputCls}
                />
              </div>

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
                  className={inputCls}
                />
              </div>

              <div className="flex items-center justify-between gap-2">
                <label htmlFor="b-cost-half" className="text-[#CFD9E8]">
                  Coste de media mañana / 2,5 h (€)
                </label>
                <input
                  id="b-cost-half"
                  type="text"
                  value={q.costHalfMorning}
                  onChange={(e) => updateField('costHalfMorning', e.target.value)}
                  placeholder="€"
                  className={inputCls}
                />
              </div>
            </div>
          </div>
        )}

        {tab === 2 && (
          <div className="space-y-3">
            <div className="bg-[#171923] border border-[#3D4862] p-3 space-y-2.5">
              <div className="font-pixel text-[11px] text-[#E85656]">
                Riesgo A · Ransomware sin copia (1 vez cada 5 años)
              </div>
              <p className="text-[11.5px] text-[#A4B4CC]">
                Impacto: 5 días de parada + 40 horas de técnico (50 €/h).
              </p>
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
                  className={inputCls}
                />
              </div>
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
                  className={inputCls}
                />
              </div>
            </div>

            <div className="bg-[#171923] border border-[#3D4862] p-3 space-y-2.5">
              <div className="font-pixel text-[11px] text-[#F2B84B]">
                Riesgo B · Cortes de luz sin SAI (3 veces al año)
              </div>
              <p className="text-[11.5px] text-[#A4B4CC]">
                Impacto: 2 h de parada + 2 h de técnico cada corte.
              </p>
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
                  className={inputCls}
                />
              </div>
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
                  className={inputCls}
                />
              </div>
            </div>
          </div>
        )}

        {tab === 3 && (
          <div className="space-y-3">
            {/* Daily backup */}
            <div className="bg-[#171923] border border-[#3D4862] p-3 space-y-2">
              <div className="font-pixel text-[11px] text-[#3FB892]">
                Salvaguarda 1 · Copia diaria cifrada (600 €/año)
              </div>
              <p className="text-[11.5px] text-[#A4B4CC]">
                Reduce Riesgo A a 1 día de parada + 8 h de técnico (1 vez cada 5 años).
              </p>
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="b-bk-inc">Nuevo coste por incidente (€)</label>
                <input
                  id="b-bk-inc"
                  type="text"
                  value={q.backupIncident}
                  onChange={(e) => updateField('backupIncident', e.target.value)}
                  placeholder="€"
                  className={inputCls}
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="b-bk-ale">Nueva ALE con copia (€/año)</label>
                <input
                  id="b-bk-ale"
                  type="text"
                  value={q.backupAnnual}
                  onChange={(e) => updateField('backupAnnual', e.target.value)}
                  placeholder="€/año"
                  className={inputCls}
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="b-bk-sav">Ahorro anual bruto en ALE (€/año)</label>
                <input
                  id="b-bk-sav"
                  type="text"
                  value={q.backupSavings}
                  onChange={(e) => updateField('backupSavings', e.target.value)}
                  placeholder="€/año"
                  className={inputCls}
                />
              </div>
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
            </div>

            {/* SAI */}
            <div className="bg-[#171923] border border-[#3D4862] p-3 space-y-2">
              <div className="font-pixel text-[11px] text-[#F2B84B]">
                Salvaguarda 2 · SAI (200 €, vida útil 5 años, elimina Riesgo B)
              </div>
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="b-sai-yr">Coste amortizado anual (€/año)</label>
                <input
                  id="b-sai-yr"
                  type="text"
                  value={q.saiAnnualCost}
                  onChange={(e) => updateField('saiAnnualCost', e.target.value)}
                  placeholder="€/año"
                  className={inputCls}
                />
              </div>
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
            </div>

            {/* Cyber Insurance */}
            <div className="bg-[#171923] border border-[#3D4862] p-3 space-y-2">
              <div className="font-pixel text-[11px] text-[#A4B4CC]">
                Ciberseguro (400 €/año · cubre el 80 % de pérdidas de Riesgo A)
              </div>
              <p className="text-[11px] text-[#798AA8]">
                Coste anual total = 20 % residual de ALE + 400 € de prima anual.
              </p>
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
                  className={inputCls}
                />
              </div>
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
                  className={inputCls}
                />
              </div>
            </div>
          </div>
        )}

        {tab === 4 && (
          <div className="space-y-3">
            {/* 700 EUR Budget Decision */}
            <div className="bg-[#171923] border border-[#3D4862] p-3 space-y-2.5">
              <div className="font-pixel text-[11px] text-[#3FB892]">
                Decisión con 700 € de presupuesto este año
              </div>
              <p className="text-[11.5px] text-[#A4B4CC]">
                Opciones que caben en 700 €: Copia diaria (600 €) vs. SAI (200 €) + Ciberseguro (400 €).
              </p>
              <div className="space-y-1.5">
                {(
                  [
                    [
                      'backup_only',
                      'Priorizar Copia diaria cifrada (600 €) — sobran 100 €',
                    ],
                    [
                      'sai_and_insurance',
                      'Comprar SAI (200 €) + Ciberseguro (400 €) — sin copia diaria',
                    ],
                    ['insurance_only', 'Solo Ciberseguro (400 €)'],
                  ] as const
                ).map(([val, text]) => (
                  <label
                    key={val}
                    className={`flex items-start gap-2 p-2 border cursor-pointer ${
                      q.selectedBudgetPlan === val
                        ? 'border-[#3FB892] bg-[#2B3347]'
                        : 'border-[#2B3347] hover:border-[#556482]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="budget-plan"
                      checked={q.selectedBudgetPlan === val}
                      onChange={() => updateField('selectedBudgetPlan', val)}
                      className="mt-0.5 accent-[#3FB892]"
                    />
                    <span className="text-[#E9EFF7] text-[11.5px]">{text}</span>
                  </label>
                ))}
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
                  <option value="data_health_and_ale">
                    Protege historias clínicas (RPO ≤ 1 día / RGPD) y evita el mayor riesgo (2.240 €/año); el seguro NO cubre reputación, sanciones ni datos irrecuperables.
                  </option>
                  <option value="cheaper_hardware">
                    Porque el hardware siempre se amortiza más rápido que el software.
                  </option>
                  <option value="insurance_covers_all">
                    Porque el ciberseguro reconstruye historias perdidas y paga multas RGPD.
                  </option>
                </select>
              </div>
            </div>

            {/* Waiting Room RJ45 Analysis */}
            <div className="bg-[#171923] border border-[#3D4862] p-3 space-y-2">
              <div className="font-pixel text-[11px] text-[#F2B84B]">
                Toma de red RJ45 de la Sala de espera
              </div>
              <p className="text-[11.5px] text-[#A4B4CC]">
                Con copia activa, un ataque físico desde la toma ocurre 1 vez cada 10 años (impacto 2.800 €). Un proveedor ofrece Opción A (NAC): 1.900 € cada 5 años + 60 €/mes.
              </p>
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="b-rj-ale">Pérdida anual esperada toma RJ45 (€/año)</label>
                <input
                  id="b-rj-ale"
                  type="text"
                  value={q.rj45AnnualLoss}
                  onChange={(e) => updateField('rj45AnnualLoss', e.target.value)}
                  placeholder="€/año"
                  className={inputCls}
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="b-rj-opt">Coste anual de Opción A (€/año)</label>
                <input
                  id="b-rj-opt"
                  type="text"
                  value={q.rj45OptionACost}
                  onChange={(e) => updateField('rj45OptionACost', e.target.value)}
                  placeholder="€/año"
                  className={inputCls}
                />
              </div>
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
                  <option value="buy_nac">Contratar Opción A (1.100 €/año)</option>
                  <option value="disable_port_free">
                    No compensa: desconectar/deshabilitar toma (0 €)
                  </option>
                </select>
              </div>
            </div>
          </div>
        )}

        {feedback && (
          <div
            className={`p-3 border text-[11.5px] leading-relaxed ${
              feedback.includes('correcto')
                ? 'bg-[#2A6B5C]/25 border-[#3FB892] text-[#E9EFF7]'
                : 'bg-[#9E3232]/25 border-[#E85656] text-[#E9EFF7]'
            }`}
          >
            {feedback}
          </div>
        )}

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
      </div>
    </section>
  );
}
