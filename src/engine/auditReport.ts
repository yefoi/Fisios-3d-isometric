import { computeAuditIndex, getDialogueStats, REVIEW_DIALOGUES } from '../data/dialogues';
import { ECONOMICS_PARAMS } from '../data/seedData';
import { getTotalIncidentLosses } from './incidents';
import { getMissionSummary } from './missions';
import { computeSimpleSha256 } from './virtualState';
import { Finding, IncidentDrillBest, VirtualState } from '../types/game';

export interface SavingsLine {
  label: string;
  amountEur: number;
}

export interface BudgetBreakdownSummary {
  approved: boolean;
  measureName: string;
  annualBudgetEur: number;
  measureAnnualCostEur: number;
  remainingBudgetEur: number;
  residualAleEur: number;
  baselineAleEur: number;
  grossAleReductionEur: number;
  netAnnualSavingsEur: number;
}

export interface AuditReportData {
  generatedAt: string;
  verificationCode: string;
  studentName: string;
  auditIndex: number;
  gradeOver10: number;
  gradeFormatted: string;
  gradeLabel: 'Sobresaliente' | 'Notable' | 'Bien' | 'Aprobado' | 'En progreso';
  goldMedal: boolean;
  examMode: boolean;
  requiredDone: number;
  requiredTotal: number;
  bonusDone: boolean;
  findingsAudited: number;
  findingsFixed: number;
  findingsTotal: number;
  pendingRisks: Finding[];
  dialogueCorrect: number;
  dialogueTotal: number;
  dialogueCompleted: number;
  snapshotsUsed: number;
  hintsUsed: number;
  banditSolvedCount: number;
  incidentDrillBest?: IncidentDrillBest;
  budgetPlanLabel: string;
  budgetBreakdown: BudgetBreakdownSummary;
  rj45DecisionLabel: string;
  savingsLines: SavingsLine[];
  eurosSavedGrossAnnual: number;
  incidentLossesEur: number;
  eurosSavedNetAnnual: number;
  incidentsTriggeredCount: number;
}

export function computeTeacherVerificationCode(payload: {
  studentName: string;
  examMode: boolean;
  auditIndex: number;
  gradeOver10: number;
  requiredDone: number;
  findingsFixed: number;
  findingsAudited: number;
  dialogueCorrect: number;
  hintsUsed: number;
  snapshotsUsed: number;
  banditSolvedCount: number;
  eurosSavedNetAnnual: number;
  drillElapsedSec?: number;
  drillLossEur?: number;
}): string {
  const canonical = [
    'FISIOS-N0-V2',
    payload.studentName.trim().toLowerCase(),
    payload.examMode ? 'EXAM' : 'STD',
    payload.auditIndex,
    payload.gradeOver10.toFixed(1),
    payload.requiredDone,
    payload.findingsFixed,
    payload.findingsAudited,
    payload.dialogueCorrect,
    payload.hintsUsed,
    payload.snapshotsUsed,
    payload.banditSolvedCount,
    payload.eurosSavedNetAnnual,
    payload.drillElapsedSec ?? '-',
    payload.drillLossEur ?? '-',
  ].join('|');
  const hex = computeSimpleSha256(canonical).toUpperCase();
  return `FISIOS-${hex.slice(0, 4)}-${hex.slice(4, 8)}`;
}

export function buildAuditReportData(
  state: VirtualState,
  now = new Date()
): AuditReportData {
  const E = ECONOMICS_PARAMS;
  const missionSummary = getMissionSummary(state);
  const dStats = getDialogueStats(state);
  const auditIndex = computeAuditIndex(state);
  const findingsFixed = state.findings.filter((f) => f.status === 'corregido').length;
  const findingsAudited = state.findings.filter((f) => f.status !== 'pendiente').length;
  const pendingRisks = state.findings.filter((f) => f.status === 'pendiente');
  const goldMedal = Boolean(state.examMode) && (state.hintsUsed ?? 0) === 0;
  const bonusDone = missionSummary.completedIds.has('a1-7-bonus-sara');

  const meritBonus = (goldMedal ? 0.3 : 0) + (bonusDone ? 0.2 : 0);
  const gradeOver10 = Math.min(
    10,
    Math.round((auditIndex / 10 + meritBonus) * 10) / 10
  );
  const gradeFormatted = gradeOver10.toFixed(1).replace('.', ',');
  const gradeLabel: AuditReportData['gradeLabel'] =
    gradeOver10 >= 9
      ? 'Sobresaliente'
      : gradeOver10 >= 7
      ? 'Notable'
      : gradeOver10 >= 6
      ? 'Bien'
      : gradeOver10 >= 5
      ? 'Aprobado'
      : 'En progreso';

  const backupApproved =
    state.budgetQuiz.section3Solved ||
    state.budgetQuiz.selectedBudgetPlan === 'backup_only';

  const savingsLines: SavingsLine[] = [];

  if (backupApproved) {
    savingsLines.push({
      label: `Copia diaria cifrada (reducción ALE ${E.backupGrossSavings.toLocaleString('es-ES')} € − coste ${E.backupAnnualCost} €/año)`,
      amountEur: E.backupNetSavings,
    });
  }

  if (state.flags.rj45Disabled) {
    savingsLines.push({
      label: `Toma RJ45 deshabilitada gratis (0 € frente a ${E.rj45NacAnnualCost.toLocaleString('es-ES')} €/año NAC)`,
      amountEur: E.rj45AnnualLoss,
    });
  }

  if (
    state.flags.saiInstalled ||
    state.findings.find((f) => f.id === 3)?.status === 'corregido'
  ) {
    savingsLines.push({
      label: `SAI instalado en Almacén (evita ${E.riskBAnnual.toLocaleString('es-ES')} €/año − ${E.saiAnnualCost} € amortización)`,
      amountEur: E.saiNetSavings,
    });
  }

  if (
    state.flags.postitRemoved &&
    Boolean(state.users.lucia) &&
    Boolean(state.groups.recepcion)
  ) {
    savingsLines.push({
      label: 'Cuentas nominales + retirada de pósit (menos incidentes de acceso)',
      amountEur: E.nominalAccountsSavings,
    });
  }

  if (state.flags.windowClosed) {
    savingsLines.push({
      label: 'Cierre físico del almacén (riesgo de intrusión/polvo reducido)',
      amountEur: E.windowClosedSavings,
    });
  }

  if (state.flags.wifiSegmented) {
    savingsLines.push({
      label: 'Aislamiento Wi-Fi de pacientes (riesgo lateral reducido)',
      amountEur: E.wifiSegmentedSavings,
    });
  }

  const eurosSavedGrossAnnual = savingsLines.reduce((acc, s) => acc + s.amountEur, 0);
  const incidentLossesEur = getTotalIncidentLosses(state);
  const eurosSavedNetAnnual = eurosSavedGrossAnnual - incidentLossesEur;

  const budgetBreakdown: BudgetBreakdownSummary = {
    approved: state.budgetQuiz.selectedBudgetPlan === 'backup_only',
    measureName: 'Copias diarias cifradas',
    annualBudgetEur: E.annualBudget,
    measureAnnualCostEur: E.backupAnnualCost,
    remainingBudgetEur: E.backupBudgetRemaining,
    residualAleEur: E.backupResidualAnnual,
    baselineAleEur: E.riskAAnnual,
    grossAleReductionEur: E.backupGrossSavings,
    netAnnualSavingsEur: E.backupNetSavings,
  };

  const budgetPlanLabel =
    state.budgetQuiz.selectedBudgetPlan === 'backup_only'
      ? `Copias diarias cifradas · Coste de la medida: ${E.backupAnnualCost} €/año · Saldo disponible: ${E.backupBudgetRemaining} € de ${E.annualBudget} € · ALE residual ransomware: ${E.backupResidualAnnual} €/año`
      : state.budgetQuiz.selectedBudgetPlan || 'Pendiente de selección';

  const rj45DecisionLabel =
    state.budgetQuiz.rj45Decision === 'disable_port_free'
      ? `Deshabilitar puerto RJ45 en switch (0 €/año frente a ${E.rj45NacAnnualCost.toLocaleString('es-ES')} €/año de NAC; ALE evitada: ${E.rj45AnnualLoss} €/año)`
      : state.budgetQuiz.rj45Decision || 'Pendiente de decisión';

  const studentName = (state.studentName ?? '').trim();
  const banditSolvedCount = state.banditSolvedLevels?.length ?? 0;
  const hintsUsed = state.hintsUsed ?? 0;
  const snapshotsUsed = state.snapshotsUsed ?? 0;

  const verificationCode = computeTeacherVerificationCode({
    studentName,
    examMode: Boolean(state.examMode),
    auditIndex,
    gradeOver10,
    requiredDone: missionSummary.requiredDone,
    findingsFixed,
    findingsAudited,
    dialogueCorrect: dStats.correctAnswers,
    hintsUsed,
    snapshotsUsed,
    banditSolvedCount,
    eurosSavedNetAnnual,
    drillElapsedSec: state.incidentDrillBest?.elapsedSec,
    drillLossEur: state.incidentDrillBest?.lossEur,
  });

  return {
    generatedAt: now.toLocaleString('es-ES', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }),
    verificationCode,
    studentName,
    auditIndex,
    gradeOver10,
    gradeFormatted,
    gradeLabel,
    goldMedal,
    examMode: Boolean(state.examMode),
    requiredDone: missionSummary.requiredDone,
    requiredTotal: missionSummary.requiredTotal,
    bonusDone,
    findingsAudited,
    findingsFixed,
    findingsTotal: state.findings.length,
    pendingRisks,
    dialogueCorrect: dStats.correctAnswers,
    dialogueTotal: dStats.totalQuestions,
    dialogueCompleted: dStats.completedDialogues,
    snapshotsUsed,
    hintsUsed,
    banditSolvedCount,
    incidentDrillBest: state.incidentDrillBest,
    budgetPlanLabel,
    budgetBreakdown,
    rj45DecisionLabel,
    savingsLines,
    eurosSavedGrossAnnual,
    incidentLossesEur,
    eurosSavedNetAnnual,
    incidentsTriggeredCount: state.incidentHistory?.length ?? 0,
  };
}

/**
 * Compact, copy-paste friendly summary intended for students to submit to
 * Moodle, Google Classroom, or email to their teacher.
 */
export function buildShareableSummaryText(
  state: VirtualState,
  now = new Date()
): string {
  const data = buildAuditReportData(state, now);
  const b = data.budgetBreakdown;
  const studentLine = data.studentName
    ? `Alumno/a: ${data.studentName}`
    : 'Alumno/a: (Sin indicar)';
  const pendingPreview =
    data.pendingRisks.length === 0
      ? 'Ninguno (todas las situaciones registradas)'
      : data.pendingRisks
          .slice(0, 4)
          .map((f) => `#${f.id} ${f.shortLabel}`)
          .join(', ') +
        (data.pendingRisks.length > 4
          ? ` (+${data.pendingRisks.length - 4} más)`
          : '');

  return [
    'FISIOS · AUDITORÍA N0 — RESUMEN PARA ENTREGA',
    `${studentLine} | Fecha: ${data.generatedAt} | Código verificación: ${data.verificationCode}`,
    `Nota final: ${data.gradeFormatted}/10 (${data.gradeLabel}) · Índice: ${data.auditIndex}/100${
      data.goldMedal ? ' · MEDALLA DORADA (Examen sin pistas)' : ''
    }`,
    `Progreso: ${data.requiredDone}/${data.requiredTotal} misiones · ${data.findingsAudited}/${data.findingsTotal} situaciones (${data.findingsFixed} corregidas) · ${data.dialogueCorrect}/${data.dialogueTotal} aciertos repaso`,
    `Impacto económico: ${data.eurosSavedNetAnnual >= 0 ? '+' : ''}${data.eurosSavedNetAnnual.toLocaleString('es-ES')} €/año ahorrados (bruto: ${data.eurosSavedGrossAnnual.toLocaleString('es-ES')} € · incidentes sufridos: −${data.incidentLossesEur.toLocaleString('es-ES')} €)`,
    `Presupuesto (${b.annualBudgetEur} €): Coste medida ${b.approved ? `${b.measureAnnualCostEur} €/año` : 'pendiente'} · Saldo disponible ${b.approved ? `${b.remainingBudgetEur} €` : `${b.annualBudgetEur} €`} · ALE residual ransomware ${b.residualAleEur} €/año`,
    `Riesgos pendientes (${data.pendingRisks.length}): ${pendingPreview}`,
    `Pistas usadas: ${data.hintsUsed} · Instantáneas: ${data.snapshotsUsed} · Reto Local: ${data.banditSolvedCount}/8${
      data.incidentDrillBest
        ? ` · Simulacro: ${data.incidentDrillBest.elapsedSec}s (${data.incidentDrillBest.lossEur} € pérdida)`
        : ''
    }`,
  ].join('\n');
}

export function buildAuditReportMarkdown(
  state: VirtualState,
  now = new Date()
): string {
  const data = buildAuditReportData(state, now);
  const b = data.budgetBreakdown;
  const lines: string[] = [
    '# FISIOS · INFORME TÉCNICO DE AUDITORÍA N0',
    '',
    ...(data.studentName ? [`- **Alumno/a / Grupo:** ${data.studentName}`] : []),
    `- **Fecha de emisión:** ${data.generatedAt}`,
    `- **Código de verificación docente:** \`${data.verificationCode}\``,
    `- **Clínica auditada:** Clínica de Fisioterapia Fisios (\`srv-fisios\` / puesto \`V1\`)`,
    `- **Nota de auditoría:** **${data.gradeFormatted} / 10 (${data.gradeLabel})**`,
    `- **Índice de Auditoría:** **${data.auditIndex}/100**`,
    `- **Ahorro anual estimado:** **${data.eurosSavedNetAnnual >= 0 ? '+' : ''}${data.eurosSavedNetAnnual.toLocaleString('es-ES')} €/año** (ahorro bruto: ${data.eurosSavedGrossAnnual.toLocaleString('es-ES')} € · pérdidas por incidentes: −${data.incidentLossesEur.toLocaleString('es-ES')} €)`,
    `- **Modalidad:** ${
      data.goldMedal
        ? 'Modo Examen (Sin pistas) — MEDALLA DORADA'
        : data.examMode
        ? 'Modo Examen'
        : 'Modo Estándar'
    }`,
    '',
    '## 1. Resumen Ejecutivo',
    `- **Objetivos obligatorios completados:** ${data.requiredDone}/${data.requiredTotal}${
      data.bonusDone ? ' (+ Bonus Sara completado)' : ''
    }`,
    `- **Situaciones del Dossier:** ${data.findingsAudited}/${data.findingsTotal} registradas (${data.findingsFixed} corregidas)`,
    `- **Diálogos técnicos de repaso:** ${data.dialogueCorrect}/${data.dialogueTotal} aciertos (${data.dialogueCompleted}/3 sellos)`,
    `- **Instantáneas usadas:** ${data.snapshotsUsed}`,
    `- **Pistas desbloqueadas:** ${data.hintsUsed}`,
    `- **Post-Game «Reto Local»:** ${data.banditSolvedCount}/8 niveles`,
    ...(data.incidentDrillBest
      ? [
          `- **Simulacro Contrarreloj:** Superado en ${data.incidentDrillBest.elapsedSec} s (impacto contenido en ${data.incidentDrillBest.lossEur} €)`,
        ]
      : []),
    '',
    `## 2. Impacto Económico y Presupuesto (${b.annualBudgetEur} €/año)`,
    `- **Asignación aprobada (${b.annualBudgetEur} €):** ${data.budgetPlanLabel}`,
    ...(b.approved
      ? [
          `- **Coste de la medida:** ${b.measureAnnualCostEur} €/año`,
          `- **Saldo disponible:** ${b.remainingBudgetEur} € de ${b.annualBudgetEur} €`,
          `- **ALE residual (ransomware con copia):** ${b.residualAleEur} €/año (frente a ${b.baselineAleEur.toLocaleString('es-ES')} €/año sin copia)`,
        ]
      : []),
    `- **Decisión Toma RJ45 (Sala de espera):** ${data.rj45DecisionLabel}`,
    ...(data.savingsLines.length > 0
      ? data.savingsLines.map(
          (s) => `- **+${s.amountEur.toLocaleString('es-ES')} €/año** · ${s.label}`
        )
      : ['- Aún no se han aplicado controles con ahorro anual registrado.']),
    ...(data.incidentLossesEur > 0
      ? [
          `- **−${data.incidentLossesEur.toLocaleString('es-ES')} €** · Pérdidas por ${data.incidentsTriggeredCount} incidente(s) ocurridos durante la auditoría`,
        ]
      : []),
    '',
    `## 3. Riesgos Pendientes (${data.pendingRisks.length})`,
    ...(data.pendingRisks.length === 0
      ? ['- Ningún riesgo pendiente sin registrar en el dossier.']
      : data.pendingRisks.map(
          (f) =>
            `- **#${String(f.id).padStart(2, '0')}** [${f.severity.toUpperCase()}] ${f.title}`
        )),
    '',
    '## 4. Diálogos de Criterio Técnico',
  ];

  for (const d of REVIEW_DIALOGUES) {
    const prog = state.dialogueProgress?.[d.id];
    const score = prog
      ? `${prog.correctCount}/${d.questions.length} (${prog.completed ? 'SELLADO' : 'EN CURSO'})`
      : `0/${d.questions.length} (PENDIENTE)`;
    lines.push(`- **${d.speakerName}** (${d.title}): ${score}`);
  }

  lines.push('', '## 5. Inventario de las 14 Situaciones');
  for (const f of state.findings) {
    const tag =
      f.status === 'corregido'
        ? '[CORREGIDO]'
        : f.status === 'auditado'
        ? '[AUDITADO]'
        : '[PENDIENTE]';
    lines.push(`- **#${String(f.id).padStart(2, '0')}** ${tag} ${f.title}`);
  }

  lines.push(
    '',
    '---',
    `Generado automáticamente por FISIOS · Auditoría N0 · Código: ${data.verificationCode}`
  );
  return lines.join('\n') + '\n';
}

export function buildAuditReportText(
  state: VirtualState,
  now = new Date()
): string {
  const data = buildAuditReportData(state, now);
  const b = data.budgetBreakdown;
  const hr = '='.repeat(68);
  const sub = '-'.repeat(68);
  const lines: string[] = [
    hr,
    '          FISIOS · INFORME TECNICO DE AUDITORIA N0 (FICHA A4)',
    hr,
    ...(data.studentName ? [`Alumno/a / Grupo   : ${data.studentName}`] : []),
    `Fecha de emision   : ${data.generatedAt}`,
    `Codigo verificacion: ${data.verificationCode}`,
    `Nota final         : ${data.gradeFormatted}/10 (${data.gradeLabel})`,
    `Indice de Auditoria: ${data.auditIndex}/100`,
    `Ahorro anual neto  : ${data.eurosSavedNetAnnual >= 0 ? '+' : ''}${data.eurosSavedNetAnnual} EUR/ano (bruto: ${data.eurosSavedGrossAnnual} EUR | incidentes: -${data.incidentLossesEur} EUR)`,
    `Modalidad          : ${
      data.goldMedal
        ? 'MODO EXAMEN (SIN PISTAS) - MEDALLA DORADA'
        : data.examMode
        ? 'MODO EXAMEN'
        : 'ESTANDAR'
    }`,
    sub,
    '1. METRICAS DE AUDITORIA',
    `   - Misiones obligatorias : ${data.requiredDone}/${data.requiredTotal}${
      data.bonusDone ? ' (+ Bonus Sara)' : ''
    }`,
    `   - Situaciones dossier   : ${data.findingsAudited}/${data.findingsTotal} (${data.findingsFixed} corregidas)`,
    `   - Riesgos pendientes    : ${data.pendingRisks.length}`,
    `   - Dialogos de repaso    : ${data.dialogueCorrect}/${data.dialogueTotal} aciertos (${data.dialogueCompleted}/3 sellos)`,
    `   - Instantaneas usadas   : ${data.snapshotsUsed}`,
    `   - Pistas consultadas    : ${data.hintsUsed}`,
    `   - Reto Local (post-game): ${data.banditSolvedCount}/8 niveles`,
    ...(data.incidentDrillBest
      ? [
          `   - Simulacro contrarreloj: ${data.incidentDrillBest.elapsedSec}s (perdida ${data.incidentDrillBest.lossEur} EUR)`,
        ]
      : []),
    sub,
    `2. DECISIONES PRESUPUESTARIAS (${b.annualBudgetEur} EUR)`,
    `   - Plan elegido        : ${data.budgetPlanLabel}`,
    ...(b.approved
      ? [
          `   - Coste de la medida  : ${b.measureAnnualCostEur} EUR/ano`,
          `   - Saldo disponible    : ${b.remainingBudgetEur} EUR de ${b.annualBudgetEur} EUR`,
          `   - ALE residual        : ${b.residualAleEur} EUR/ano (sin copia: ${b.baselineAleEur} EUR/ano)`,
        ]
      : []),
    `   - Toma RJ45           : ${data.rj45DecisionLabel}`,
    sub,
    '3. DIALOGOS DE CRITERIO TECNICO',
  ];

  for (const d of REVIEW_DIALOGUES) {
    const prog = state.dialogueProgress?.[d.id];
    const score = prog
      ? `${prog.correctCount}/${d.questions.length} [${prog.completed ? 'SELLADO' : 'EN CURSO'}]`
      : `0/${d.questions.length} [PENDIENTE]`;
    lines.push(`   - ${d.speakerName}: ${score}`);
  }

  lines.push(sub, '4. INVENTARIO DE LAS 14 SITUACIONES');
  for (const f of state.findings) {
    const st = f.status.toUpperCase().padEnd(9, ' ');
    lines.push(`   #${String(f.id).padStart(2, '0')} [${st}] ${f.title}`);
  }
  lines.push(hr);
  return lines.join('\n') + '\n';
}

export function buildAuditReportJson(
  state: VirtualState,
  now = new Date()
): string {
  const data = buildAuditReportData(state, now);
  const payload = {
    schema: 'fisios-auditoria-n0/v2',
    generatedAt: data.generatedAt,
    verificationCode: data.verificationCode,
    studentName: data.studentName || null,
    mode: data.goldMedal ? 'exam_gold' : data.examMode ? 'exam' : 'standard',
    evaluation: {
      gradeOver10: data.gradeOver10,
      gradeLabel: data.gradeLabel,
      auditIndex: data.auditIndex,
      requiredMissionsDone: data.requiredDone,
      requiredMissionsTotal: data.requiredTotal,
      bonusSaraDone: data.bonusDone,
      findingsAudited: data.findingsAudited,
      findingsFixed: data.findingsFixed,
      findingsTotal: data.findingsTotal,
      dialogueCorrect: data.dialogueCorrect,
      dialogueTotal: data.dialogueTotal,
      dialogueCompleted: data.dialogueCompleted,
      hintsUsed: data.hintsUsed,
      snapshotsUsed: data.snapshotsUsed,
      banditSolvedCount: data.banditSolvedCount,
      learnedCommandsCount: state.learnedCommands?.length ?? 0,
      incidentDrillBest: data.incidentDrillBest ?? null,
    },
    economics: {
      annualBudgetEur: data.budgetBreakdown.annualBudgetEur,
      measureApproved: data.budgetBreakdown.approved,
      measureAnnualCostEur: data.budgetBreakdown.measureAnnualCostEur,
      remainingBudgetEur: data.budgetBreakdown.remainingBudgetEur,
      residualAleEur: data.budgetBreakdown.residualAleEur,
      eurosSavedGrossAnnual: data.eurosSavedGrossAnnual,
      incidentLossesEur: data.incidentLossesEur,
      eurosSavedNetAnnual: data.eurosSavedNetAnnual,
    },
    findings: state.findings.map((f) => ({
      id: f.id,
      room: f.room,
      severity: f.severity,
      status: f.status,
      shortLabel: f.shortLabel,
    })),
  };
  return JSON.stringify(payload, null, 2) + '\n';
}

function escapeCsvField(val: string | number | boolean): string {
  const str = String(val);
  if (/[;"\r\n,]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Generates an Excel / Google Sheets friendly CSV (UTF-8 BOM + semicolon separator
 * matching Spanish locale conventions) ready for Moodle / gradebook import.
 */
export function buildAuditReportCsv(
  state: VirtualState,
  now = new Date()
): string {
  const data = buildAuditReportData(state, now);
  const headers = [
    'codigo_verificacion',
    'fecha',
    'alumno',
    'modalidad',
    'nota_sobre_10',
    'calificacion',
    'indice_auditoria',
    'misiones_completadas',
    'misiones_totales',
    'situaciones_corregidas',
    'situaciones_auditadas',
    'riesgos_pendientes',
    'aciertos_dialogo',
    'pistas_usadas',
    'instantaneas_usadas',
    'reto_local_niveles',
    'ahorro_neto_eur_ano',
    'perdidas_incidentes_eur',
    'simulacro_segundos',
    'simulacro_perdida_eur',
  ];
  const row = [
    data.verificationCode,
    data.generatedAt,
    data.studentName || 'Sin indicar',
    data.goldMedal ? 'Examen Medalla Dorada' : data.examMode ? 'Examen' : 'Estandar',
    data.gradeFormatted,
    data.gradeLabel,
    data.auditIndex,
    data.requiredDone,
    data.requiredTotal,
    data.findingsFixed,
    data.findingsAudited,
    data.pendingRisks.length,
    data.dialogueCorrect,
    data.hintsUsed,
    data.snapshotsUsed,
    data.banditSolvedCount,
    data.eurosSavedNetAnnual,
    data.incidentLossesEur,
    data.incidentDrillBest?.elapsedSec ?? '',
    data.incidentDrillBest?.lossEur ?? '',
  ];
  return (
    '\uFEFF' +
    headers.map(escapeCsvField).join(';') +
    '\n' +
    row.map(escapeCsvField).join(';') +
    '\n'
  );
}
