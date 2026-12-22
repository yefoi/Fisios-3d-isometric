import { computeAuditIndex, getDialogueStats, REVIEW_DIALOGUES } from '../data/dialogues';
import { getMissionSummary } from './missions';
import { VirtualState } from '../types/game';

export interface AuditReportData {
  generatedAt: string;
  auditIndex: number;
  goldMedal: boolean;
  examMode: boolean;
  requiredDone: number;
  requiredTotal: number;
  bonusDone: boolean;
  findingsAudited: number;
  findingsFixed: number;
  findingsTotal: number;
  dialogueCorrect: number;
  dialogueTotal: number;
  dialogueCompleted: number;
  snapshotsUsed: number;
  hintsUsed: number;
  banditSolvedCount: number;
  budgetPlanLabel: string;
  rj45DecisionLabel: string;
}

export function buildAuditReportData(
  state: VirtualState,
  now = new Date()
): AuditReportData {
  const missionSummary = getMissionSummary(state);
  const dStats = getDialogueStats(state);
  const auditIndex = computeAuditIndex(state);
  const findingsFixed = state.findings.filter((f) => f.status === 'corregido').length;
  const findingsAudited = state.findings.filter((f) => f.status !== 'pendiente').length;
  const goldMedal = Boolean(state.examMode) && (state.hintsUsed ?? 0) === 0;

  const budgetPlanLabel =
    state.budgetQuiz.selectedBudgetPlan === 'backup_only'
      ? 'Copias diarias cifradas (560 €/año · sobran 140 €; reduce ALE ransomware de 2.800 € a 560 €/año)'
      : state.budgetQuiz.selectedBudgetPlan || 'Pendiente de selección';

  const rj45DecisionLabel =
    state.budgetQuiz.rj45Decision === 'disable_port_free'
      ? 'Deshabilitar puerto RJ45 en switch (0 €/año frente a 1.100 €/año de NAC)'
      : state.budgetQuiz.rj45Decision || 'Pendiente de decisión';

  return {
    generatedAt: now.toLocaleString('es-ES', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }),
    auditIndex,
    goldMedal,
    examMode: Boolean(state.examMode),
    requiredDone: missionSummary.requiredDone,
    requiredTotal: missionSummary.requiredTotal,
    bonusDone: missionSummary.completedIds.has('a1-7-bonus-sara'),
    findingsAudited,
    findingsFixed,
    findingsTotal: state.findings.length,
    dialogueCorrect: dStats.correctAnswers,
    dialogueTotal: dStats.totalQuestions,
    dialogueCompleted: dStats.completedDialogues,
    snapshotsUsed: state.snapshotsUsed ?? 0,
    hintsUsed: state.hintsUsed ?? 0,
    banditSolvedCount: state.banditSolvedLevels?.length ?? 0,
    budgetPlanLabel,
    rj45DecisionLabel,
  };
}

export function buildAuditReportMarkdown(
  state: VirtualState,
  now = new Date()
): string {
  const data = buildAuditReportData(state, now);
  const lines: string[] = [
    '# FISIOS · INFORME TÉCNICO DE AUDITORÍA N0',
    '',
    `- **Fecha de emisión:** ${data.generatedAt}`,
    `- **Clínica auditada:** Clínica de Fisioterapia Fisios (\`srv-fisios\` / puesto \`V1\`)`,
    `- **Índice de Auditoría:** **${data.auditIndex}/100**`,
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
    '',
    '## 2. Decisiones Presupuestarias (Presupuesto anual: 700 €)',
    `- **Coste de parada clínica:** 2.400 €/día · 200 €/hora · 500 €/media mañana (2,5 h)`,
    `- **ALE Ransomware sin copias diarias:** 2.800 €/año (14.000 € cada 5 años)`,
    `- **ALE Cortes eléctricos sin SAI:** 1.500 €/año (500 € × 3 veces/año)`,
    `- **Asignación aprobada (700 €):** ${data.budgetPlanLabel}`,
    `- **Decisión Toma RJ45 (Sala de espera):** ${data.rj45DecisionLabel}`,
    '',
    '## 3. Diálogos de Criterio Técnico',
  ];

  for (const d of REVIEW_DIALOGUES) {
    const prog = state.dialogueProgress?.[d.id];
    const score = prog
      ? `${prog.correctCount}/${d.questions.length} (${prog.completed ? 'SELLADO' : 'EN CURSO'})`
      : `0/${d.questions.length} (PENDIENTE)`;
    lines.push(`- **${d.speakerName}** (${d.title}): ${score}`);
  }

  lines.push('', '## 4. Inventario de las 14 Situaciones');
  for (const f of state.findings) {
    const tag =
      f.status === 'corregido'
        ? '[CORREGIDO]'
        : f.status === 'auditado'
        ? '[AUDITADO]'
        : '[PENDIENTE]';
    lines.push(`- **#${String(f.id).padStart(2, '0')}** ${tag} ${f.title}`);
  }

  lines.push('', '---', 'Generado automáticamente por FISIOS · Auditoría N0.');
  return lines.join('\n') + '\n';
}

export function buildAuditReportText(
  state: VirtualState,
  now = new Date()
): string {
  const data = buildAuditReportData(state, now);
  const hr = '='.repeat(68);
  const sub = '-'.repeat(68);
  const lines: string[] = [
    hr,
    '          FISIOS · INFORME TECNICO DE AUDITORIA N0 (FICHA A4)',
    hr,
    `Fecha de emision   : ${data.generatedAt}`,
    `Indice de Auditoria: ${data.auditIndex}/100`,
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
    `   - Dialogos de repaso    : ${data.dialogueCorrect}/${data.dialogueTotal} aciertos (${data.dialogueCompleted}/3 sellos)`,
    `   - Instantaneas usadas   : ${data.snapshotsUsed}`,
    `   - Pistas consultadas    : ${data.hintsUsed}`,
    `   - Reto Local (post-game): ${data.banditSolvedCount}/8 niveles`,
    sub,
    '2. DECISIONES PRESUPUESTARIAS (700 EUR)',
    `   - Plan elegido : ${data.budgetPlanLabel}`,
    `   - Toma RJ45    : ${data.rj45DecisionLabel}`,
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
