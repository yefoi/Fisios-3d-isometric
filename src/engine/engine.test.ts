import test from 'node:test';
import assert from 'node:assert/strict';
import { BANDIT_FINAL_FLAG, BANDIT_PASSWORDS } from '../data/banditLevels';
import {
  computeAuditIndex,
  computeAuditIndexBreakdown,
  getDialogueForNpc,
  getPendingRoomDialogue,
  REVIEW_DIALOGUES,
  shuffleDialogueOptions,
} from '../data/dialogues';
import { createInitialState, ECONOMICS_PARAMS } from '../data/seedData';
import {
  buildAuditReportCsv,
  buildAuditReportData,
  buildAuditReportJson,
  buildAuditReportMarkdown,
  buildAuditReportText,
  buildShareableSummaryText,
  computeTeacherVerificationCode,
} from './auditReport';
import {
  executeCommand,
  executeCommandInSession,
  extractSessionContext,
  getAutocompleteSuggestions,
  journalEntryMatchesUnit,
  resolveInteractivePrompt,
  resolveInteractivePromptInSession,
} from './commandParser';
import { CHEATSHEET_CATALOG } from './commands/help';
import {
  advanceIncidentDrill,
  DRILL_BASE_EUR_PER_SEC,
  DRILL_LOSS_LIMIT_EUR,
  INCIDENT_DRILL_SCENARIOS,
  startIncidentDrill,
} from './incidentDrill';
import {
  createHintSession,
  formatCountdown,
  getHintAvailability,
  getMissionHintTier,
  getNextHintAvailability,
  NEXT_HINT_DELAY_MS,
  TIER2_HINT_DELAY_MS,
  unlockHintInSession,
  unlockNextHintTierInSession,
} from './hints';
import {
  evaluateAvailableIncidents,
  getTotalIncidentLosses,
  resolveIncidentsFromState,
  triggerIncident,
} from './incidents';
import {
  buildSnapshotEvidence,
  CAMPAIGN_MISSIONS,
  evaluateAuthLogFieldFeedback,
  evaluateAuthLogQuiz,
  evaluateBudgetFieldFeedback,
  evaluateBudgetQuiz,
  getFindingChecklist,
  getMissionSummary,
  syncFindingsFromState,
} from './missions';
import {
  computeSimpleSha256,
  hydrateVirtualState,
  inspectNode,
  isKaliSudoBroken,
  isUserInGroup,
  parseChmodSpec,
  saveAutosave,
} from './virtualState';
import { getRoomById, ROOMS } from '../game/rooms';
import {
  CANVAS_H,
  CANVAS_W,
  getHotspotBadgeVariant,
  hitTestScene,
  mapClientToLogicalCanvas,
} from '../game/isoRenderer';
import { TerminalSessionContext } from '../types/game';

test('POSIX permissions deny /etc/shadow without sudo and allow with sudo', () => {
  const state = createInitialState();
  const resNoSudo = executeCommand(state, 'cat /etc/shadow');
  assert.equal(resNoSudo.exitCode, 1);
  assert.match(resNoSudo.output, /Permiso denegado/);

  // Authenticate sudo with default password 'kali'
  const resSudoPrompt = executeCommand(state, 'sudo cat /etc/shadow');
  assert.ok(resSudoPrompt.prompt);
  assert.equal(resSudoPrompt.prompt.kind, 'sudo_password');
  const resSudoOk = resolveInteractivePrompt(
    resSudoPrompt.state,
    resSudoPrompt.prompt,
    'kali'
  );
  assert.equal(resSudoOk.exitCode, 0);
  assert.match(resSudoOk.output, /kali:/);
});

test('chmod symbolic (-x, -w, +x, u=rw,g=r,o=) and octal enforce dir x and w bits on cd, ls, ls -l, touch, echo, rm', () => {
  let state = createInitialState();

  // Setup directory and file
  let r = executeCommand(state, 'mkdir -p ~/caja && touch ~/caja/nota.txt');
  assert.equal(r.exitCode, 0);
  state = r.state;

  // Remove execute bit (-x) on directory using negative symbolic syntax
  r = executeCommand(state, 'chmod -x ~/caja');
  assert.equal(r.exitCode, 0);
  state = r.state;
  assert.equal((inspectNode(state, '/home/kali/caja')!.mode & 0o777), 0o644);

  // Without x: cd, ls -l, touch, echo >, rm inside dir MUST fail
  assert.equal(executeCommand(state, 'cd ~/caja').exitCode, 1);
  assert.match(executeCommand(state, 'cd ~/caja').output, /Permiso denegado/);

  const lsLongNoX = executeCommand(state, 'ls -l ~/caja');
  assert.equal(lsLongNoX.exitCode, 1);
  assert.match(lsLongNoX.output, /Permiso denegado/);

  const touchNewNoX = executeCommand(state, 'touch ~/caja/nuevo.txt');
  assert.equal(touchNewNoX.exitCode, 1);
  assert.match(touchNewNoX.output, /Permiso denegado/);

  const echoNoX = executeCommand(state, 'echo hola > ~/caja/otro.txt');
  assert.equal(echoNoX.exitCode, 1);
  assert.match(echoNoX.output, /Permiso denegado/);

  const rmNoX = executeCommand(state, 'rm ~/caja/nota.txt');
  assert.equal(rmNoX.exitCode, 1);
  assert.match(rmNoX.output, /Permiso denegado/);

  // Plain ls with r but no x still lists filenames
  const lsPlain = executeCommand(state, 'ls ~/caja');
  assert.equal(lsPlain.exitCode, 0);
  assert.match(lsPlain.output, /nota\.txt/);

  // Restore +x and remove w (mode 555 -> r-xr-xr-x)
  r = executeCommand(state, 'chmod +x ~/caja && chmod -w ~/caja');
  assert.equal(r.exitCode, 0);
  state = r.state;
  assert.equal((inspectNode(state, '/home/kali/caja')!.mode & 0o777), 0o555);

  // With x but without w: cd and ls -l work, creating or deleting inside fails
  assert.equal(executeCommand(state, 'cd ~/caja').exitCode, 0);
  assert.equal(executeCommand(state, 'ls -l ~/caja').exitCode, 0);
  assert.equal(executeCommand(state, 'touch ~/caja/bloqueado.txt').exitCode, 1);
  assert.equal(executeCommand(state, 'rm ~/caja/nota.txt').exitCode, 1);

  // Restore 750 and test file symbolic chmod + recursive chmod -R
  r = executeCommand(state, 'chmod 750 ~/caja && chmod u=rw,g=r,o= ~/caja/nota.txt');
  assert.equal(r.exitCode, 0);
  state = r.state;
  assert.equal((inspectNode(state, '/home/kali/caja')!.mode & 0o777), 0o750);
  assert.equal((inspectNode(state, '/home/kali/caja/nota.txt')!.mode & 0o777), 0o640);
  assert.equal(parseChmodSpec(0o755, 'u=rw,g=r,o='), 0o640);

  // With w+x restored, touch and rm succeed
  r = executeCommand(state, 'touch ~/caja/temporal.txt && rm ~/caja/temporal.txt');
  assert.equal(r.exitCode, 0);
  assert.equal(inspectNode(r.state, '/home/kali/caja/temporal.txt'), null);
});

test('Chained pipes with single and double quotes work accurately (journalctl, ls | head, grep | head -5)', () => {
  let state = createInitialState();
  state.sudoAuthenticated = true;

  // Create lucia and trigger a failed su to generate authentication failure entries in journal
  state = executeCommand(state, 'sudo useradd -m lucia').state;
  let r = executeCommand(state, 'su - lucia');
  r = resolveInteractivePrompt(r.state, r.prompt!, 'clave-incorrecta');
  assert.equal(r.exitCode, 1);
  state = r.state;

  // Double-quoted chained pipe
  const pipeDouble = executeCommand(
    state,
    'journalctl -b | grep "authentication failure" | wc -l'
  );
  assert.equal(pipeDouble.exitCode, 0);
  assert.equal(Number(pipeDouble.output.trim()) >= 1, true);
  assert.equal(pipeDouble.state.flags.journalCheckedWithCount, true);

  // Single-quoted chained pipe
  const pipeSingle = executeCommand(
    state,
    "journalctl -b | grep 'authentication failure' | wc -l"
  );
  assert.equal(pipeSingle.exitCode, 0);
  assert.equal(pipeSingle.output.trim(), pipeDouble.output.trim());

  // Extended regex grep -E pipe
  const pipeExt = executeCommand(
    state,
    'journalctl -b | grep -E "FAILED|authentication failure" | wc -l'
  );
  assert.equal(pipeExt.exitCode, 0);
  assert.equal(Number(pipeExt.output.trim()) >= 2, true);

  // ls /etc | head produces one entry per line (not a single space-joined line!)
  const lsHead = executeCommand(state, 'ls /etc | head');
  assert.equal(lsHead.exitCode, 0);
  const etcLines = lsHead.output.split('\n').filter(Boolean);
  assert.ok(etcLines.length >= 3, `Expected multiple lines from ls /etc | head, got: ${lsHead.output}`);
  assert.equal(lsHead.output.includes('  '), false);

  // ls /etc | head -2 limits strictly to 2 entries
  const lsHead2 = executeCommand(state, 'ls /etc | head -2');
  assert.equal(lsHead2.exitCode, 0);
  assert.equal(lsHead2.output.split('\n').length, 2);

  // grep ... | head -5 with single and double quotes
  const grepHeadDouble = executeCommand(
    state,
    'grep "Failed password for root" /usr/local/share/fisios-retos/a07/auth.log | head -5'
  );
  assert.equal(grepHeadDouble.exitCode, 0);
  assert.equal(grepHeadDouble.output.split('\n').length, 5);

  const grepHeadSingle = executeCommand(
    state,
    "grep 'Failed password for root' /usr/local/share/fisios-retos/a07/auth.log | head -5"
  );
  assert.equal(grepHeadSingle.exitCode, 0);
  assert.equal(grepHeadSingle.output, grepHeadDouble.output);
});

test('adduser, useradd, usermod -aG vs -G (sudo trap), deluser numeric UID orphan, and su - session isolation', () => {
  let state = createInitialState();
  state.sudoAuthenticated = true;

  // Create group recepcion and add lucia interactively via adduser
  state = executeCommand(state, 'sudo addgroup recepcion').state;
  let r = executeCommand(state, 'sudo adduser lucia');
  assert.equal(r.prompt?.kind, 'adduser_password');
  r = resolveInteractivePrompt(r.state, r.prompt!, 'Lucia2026!');
  assert.equal(r.prompt?.kind, 'adduser_fullname');
  r = resolveInteractivePrompt(r.state, r.prompt!, 'Lucía Gómez');
  assert.equal(r.exitCode, 0);
  state = r.state;
  assert.ok(state.users.lucia);
  assert.ok(inspectNode(state, '/home/lucia'));

  // Add lucia to recepcion via usermod -aG (append preserves primary/existing groups)
  r = executeCommand(state, 'sudo usermod -aG recepcion lucia');
  assert.equal(r.exitCode, 0);
  state = r.state;
  assert.equal(isUserInGroup(state, 'lucia', 'recepcion'), true);
  assert.equal(isUserInGroup(state, 'lucia', 'lucia'), true);

  // su - lucia updates prompt user, cwd, isolates sudoAuthenticated, and logs to journal
  const journalBefore = state.journal.length;
  r = executeCommand(state, 'su - lucia');
  assert.equal(r.prompt?.kind, 'su_password');
  r = resolveInteractivePrompt(r.state, r.prompt!, 'Lucia2026!');
  assert.equal(r.exitCode, 0);
  state = r.state;
  assert.equal(state.currentUser, 'lucia');
  assert.equal(state.cwd, '/home/lucia');
  assert.equal(state.sudoAuthenticated, false);
  assert.ok(state.journal.length > journalBefore);

  // lucia cannot use sudo
  const luciaSudo = executeCommand(state, 'sudo ls /root');
  assert.equal(luciaSudo.exitCode, 1);
  assert.match(luciaSudo.output, /sudoers/);

  // exit restores kali, cwd, and cached sudoAuthenticated
  r = executeCommand(state, 'exit');
  assert.equal(r.exitCode, 0);
  state = r.state;
  assert.equal(state.currentUser, 'kali');
  assert.equal(state.cwd, '/home/kali');
  assert.equal(state.sudoAuthenticated, true);

  // Create pablo via useradd -m, create file in /home/pablo, lock & deluser -> numeric UID/GID orphan
  r = executeCommand(state, 'sudo useradd -m -c "Pablo Ruiz" -G recepcion pablo');
  assert.equal(r.exitCode, 0);
  state = r.state;
  const pabloUid = String(state.users.pablo.uid);
  const pabloGid = String(state.users.pablo.gid);
  r = executeCommand(state, 'sudo usermod -L pablo && sudo deluser pablo');
  assert.equal(r.exitCode, 0);
  state = r.state;
  assert.equal(state.users.pablo, undefined);
  assert.equal(state.flags.pabloWasLocked, true);
  assert.equal(state.flags.pabloWasDeleted, true);
  const pabloHome = inspectNode(state, '/home/pablo');
  assert.equal(pabloHome?.owner, pabloUid);
  assert.equal(pabloHome?.group, pabloGid);

  // usermod -G without -a triggers real sudo trap on kali
  r = executeCommand(state, 'sudo usermod -G recepcion kali');
  assert.equal(r.exitCode, 0);
  assert.equal(isKaliSudoBroken(r.state), true);
  assert.equal(r.state.sudoAuthenticated, false);
  const blocked = executeCommand(r.state, 'sudo id');
  assert.equal(blocked.exitCode, 1);
  assert.match(blocked.output, /sudoers/);
});

test('Full end-to-end completion of Acts 1, 2, and 3 reaches allRequiredComplete === true', () => {
  let state = createInitialState();

  // --- ACTO 1 ---
  // 1. Change kali password, test su - kali rejects 'kali', save snapshot nivelacion-A05
  let r = executeCommand(state, 'passwd');
  r = resolveInteractivePrompt(r.state, r.prompt!, 'kali');
  r = resolveInteractivePrompt(r.state, r.prompt!, 'FisiosN0#2026');
  r = resolveInteractivePrompt(r.state, r.prompt!, 'FisiosN0#2026');
  assert.equal(r.exitCode, 0);
  state = r.state;

  r = executeCommand(state, 'su - kali');
  r = resolveInteractivePrompt(r.state, r.prompt!, 'kali');
  assert.equal(r.exitCode, 1);
  state = r.state;
  state.flags.snapshotNivelacionSaved = true;

  // 2. Create ~/fisios structure & files using chained &&
  r = executeCommand(
    state,
    'mkdir -p ~/fisios/{pacientes,citas,facturas,papelera} && touch ~/fisios/pacientes/paciente-001.txt ~/fisios/pacientes/paciente-002.txt ~/fisios/citas/2026-11-30.txt'
  );
  assert.equal(r.exitCode, 0);
  state = r.state;

  // 3. Replicate 777 & harden to 750 / 640
  r = executeCommand(
    state,
    'chmod 777 ~/fisios/facturas && chmod 750 ~/fisios/facturas ~/fisios/pacientes && chmod 640 ~/fisios/pacientes/*.txt'
  );
  assert.equal(r.exitCode, 0);
  state = r.state;

  // Authenticate sudo with new kali password
  r = executeCommand(state, 'sudo addgroup recepcion');
  assert.equal(r.prompt?.kind, 'sudo_password');
  r = resolveInteractivePrompt(r.state, r.prompt!, 'FisiosN0#2026');
  assert.equal(r.exitCode, 0);
  state = r.state;

  // 4. Add lucia & pablo to recepcion
  r = executeCommand(state, 'sudo adduser lucia');
  r = resolveInteractivePrompt(r.state, r.prompt!, 'LuciaSegura1');
  r = resolveInteractivePrompt(r.state, r.prompt!, 'Lucía');
  state = r.state;

  r = executeCommand(state, 'sudo adduser pablo');
  r = resolveInteractivePrompt(r.state, r.prompt!, 'PabloSegura1');
  r = resolveInteractivePrompt(r.state, r.prompt!, 'Pablo');
  state = r.state;

  r = executeCommand(state, 'sudo adduser lucia recepcion && sudo adduser pablo recepcion');
  assert.equal(r.exitCode, 0);
  state = r.state;

  // 5. Shared folder /srv/recepcion (root:recepcion 770), agenda.txt owned by lucia, kali blocked
  r = executeCommand(
    state,
    'sudo mkdir -p /srv/recepcion && sudo chown root:recepcion /srv/recepcion && sudo chmod 770 /srv/recepcion && sudo -u lucia touch /srv/recepcion/agenda.txt'
  );
  assert.equal(r.exitCode, 0);
  state = r.state;

  const kaliBlocked = executeCommand(state, 'touch /srv/recepcion/prueba.txt');
  assert.equal(kaliBlocked.exitCode, 1);
  state = kaliBlocked.state;

  // 6. Lock & delete pablo
  r = executeCommand(state, 'sudo usermod -L pablo && sudo deluser pablo');
  assert.equal(r.exitCode, 0);
  state = r.state;

  // Bonus: Sara from personal.csv
  r = executeCommand(
    state,
    'sudo addgroup fisioterapia && sudo useradd -m -c "Sara Navarro Gil" -G fisioterapia -s /bin/bash sara && sudo passwd -e sara'
  );
  assert.equal(r.exitCode, 0);
  state = r.state;

  let summary = getMissionSummary(state);
  assert.equal(summary.currentAct, 2);
  assert.ok(summary.completedIds.has('a1-7-bonus-sara'));

  // --- ACTO 2 ---
  // 1. Stop & restart fisios-agenda
  r = executeCommand(state, 'sudo systemctl stop fisios-agenda && sudo systemctl start fisios-agenda');
  assert.equal(r.exitCode, 0);
  state = r.state;
  const newAgendaPid = state.services['fisios-agenda'].pid!;

  // 2. su - lucia fail + success + exit + journalctl pipe
  r = executeCommand(state, 'su - lucia');
  r = resolveInteractivePrompt(r.state, r.prompt!, 'mal');
  assert.equal(r.exitCode, 1);
  state = r.state;

  r = executeCommand(state, 'su - lucia');
  r = resolveInteractivePrompt(r.state, r.prompt!, 'LuciaSegura1');
  assert.equal(r.exitCode, 0);
  state = executeCommand(r.state, 'exit').state;

  r = executeCommand(state, 'journalctl -b | grep "authentication failure" | wc -l');
  assert.equal(r.exitCode, 0);
  state = r.state;

  // 3. auth.log quiz
  const authRes = evaluateAuthLogQuiz('12', '198.51.100.23', 'lucia', '192.168.10.41');
  assert.equal(authRes.solved, true);
  state.authLogQuiz = {
    rootAttempts: '12',
    attackerIp: '198.51.100.23',
    internalUser: 'lucia',
    internalIp: '192.168.10.41',
    solved: true,
  };

  // 4. Network & port 4486 PID inspection
  r = executeCommand(
    state,
    `ip a && ping -c 3 192.168.10.1 && sudo ss -tlnp | grep 4486 && systemctl status ${newAgendaPid}`
  );
  assert.equal(r.exitCode, 0);
  state = r.state;

  // Verify sudo -u lucia ss -tlnp does NOT leak root PIDs
  const nonRootSs = executeCommand(state, 'sudo -u lucia ss -tlnp');
  assert.doesNotMatch(nonRootSs.output, new RegExp(`pid=${newAgendaPid}`));

  // 5. Start SSH, run all 3 nmap scans, stop SSH
  r = executeCommand(
    state,
    'sudo systemctl start ssh && nmap 127.0.0.1 && nmap -p- 127.0.0.1 && nmap -sV -p 22,4486 127.0.0.1 && sudo systemctl stop ssh'
  );
  assert.equal(r.exitCode, 0);
  state = r.state;

  summary = getMissionSummary(state);
  assert.equal(summary.currentAct, 3);

  // --- ACTO 3 ---
  // Physical audit: mark findings 1, 2, 3, disable RJ45, close window, remove postit
  state.flags.windowClosed = true;
  state.flags.rj45Disabled = true;
  state.flags.postitRemoved = true;
  state.flags.wifiSegmented = true;
  for (const id of [1, 3]) {
    const f = state.findings.find((item) => item.id === id);
    if (f) f.status = 'auditado';
  }

  // Complete 700 EUR budget calculator
  const budgetEval = evaluateBudgetQuiz({
    ...state.budgetQuiz,
    costDay: '2400',
    costHour: '200',
    costHalfMorning: '500',
    riskAIncident: '14000',
    riskAAnnual: '2800',
    riskBIncident: '500',
    riskBAnnual: '1500',
    backupIncident: '2800',
    backupAnnual: '560',
    backupSavings: '2240',
    backupType: 'correctiva',
    saiAnnualCost: '40',
    saiType: 'preventiva',
    insuranceWithoutBackup: '960',
    insuranceWithBackup: '512',
    selectedBudgetPlan: 'backup_only',
    budgetJustification: 'data_health_and_ale',
    rj45AnnualLoss: '280',
    rj45OptionACost: '1100',
    rj45Decision: 'disable_port_free',
  });
  assert.equal(budgetEval.allSolved, true);
  state.budgetQuiz = {
    ...state.budgetQuiz,
    ...budgetEval,
  };

  state = syncFindingsFromState(state);
  summary = getMissionSummary(state);
  assert.equal(summary.allRequiredComplete, true);
  assert.equal(summary.requiredDone, summary.requiredTotal);
  assert.equal(state.findings.find((f) => f.id === 14)?.status, 'corregido');
});

test('SHA-256 avalanche effect & nmap legal guard', () => {
  const h1 = computeSimpleSha256('Fisios paciente 001');
  const h2 = computeSimpleSha256('Fisios paciente 002');
  assert.equal(h1.length, 64);
  assert.notEqual(h1, h2);

  const state = createInitialState();
  const rLegal = executeCommand(state, 'nmap 198.51.100.23');
  assert.equal(rLegal.exitCode, 1);
  assert.match(rLegal.output, /Regla legal/);
});

test('mapClientToLogicalCanvas accurately converts CSS coordinates across 16:9, letterboxed, and pillarboxed containers', () => {
  // Exact 16:9 container (960x540 at offset 10,20)
  const exact = mapClientToLogicalCanvas(10 + 480, 20 + 270, {
    left: 10,
    top: 20,
    width: 960,
    height: 540,
  });
  assert.equal(exact.inside, true);
  assert.ok(Math.abs(exact.x - CANVAS_W / 2) < 0.01);
  assert.ok(Math.abs(exact.y - CANVAS_H / 2) < 0.01);

  // Tall/narrow container (docked right panel -> letterboxed top/bottom)
  // Container 480x500 -> fitted 16:9 box is 480x270 centered vertically: offsetY = 115
  const letterboxedCenter = mapClientToLogicalCanvas(240, 115 + 135, {
    left: 0,
    top: 0,
    width: 480,
    height: 500,
  });
  assert.equal(letterboxedCenter.inside, true);
  assert.ok(Math.abs(letterboxedCenter.x - 240) < 0.01);
  assert.ok(Math.abs(letterboxedCenter.y - 135) < 0.01);

  // Clicking in the top letterbox bar returns inside === false
  const letterboxBar = mapClientToLogicalCanvas(240, 20, {
    left: 0,
    top: 0,
    width: 480,
    height: 500,
  });
  assert.equal(letterboxBar.inside, false);

  // Ultra-wide container (pillarboxed left/right): 1200x270 -> fitted 480x270 at offsetX = 360
  const pillarboxedTopLeft = mapClientToLogicalCanvas(360 + 48, 27, {
    left: 0,
    top: 0,
    width: 1200,
    height: 270,
  });
  assert.equal(pillarboxedTopLeft.inside, true);
  assert.ok(Math.abs(pillarboxedTopLeft.x - 48) < 0.01);
  assert.ok(Math.abs(pillarboxedTopLeft.y - 27) < 0.01);
});

test('Post-Game Reto Local (Bandit) works end-to-end across all 8 levels (nivel0..nivel7) without sudo', () => {
  let state = createInitialState();

  // Command 'nivel' from kali explains entry point
  const intro = executeCommand(state, 'nivel');
  assert.equal(intro.exitCode, 0);
  assert.match(intro.output, /su - nivel0/);

  // Helper to switch to nivelN with password
  const switchTo = (target: string, pass: string) => {
    let r = executeCommand(state, `su - ${target}`);
    assert.equal(r.prompt?.kind, 'su_password');
    r = resolveInteractivePrompt(r.state, r.prompt!, pass);
    assert.equal(r.exitCode, 0, `Expected su - ${target} to succeed`);
    state = r.state;
  };

  // Level 0: normal file
  switchTo('nivel0', BANDIT_PASSWORDS[0]);
  assert.equal(state.currentUser, 'nivel0');
  assert.equal(executeCommand(state, 'sudo id').exitCode, 1);
  assert.match(executeCommand(state, 'nivel').output, /Nivel 0/);
  const lvl0Cat = executeCommand(state, 'cat clave.txt');
  assert.equal(lvl0Cat.exitCode, 0);
  assert.ok(lvl0Cat.output.includes(BANDIT_PASSWORDS[1]));

  // Level 1: hidden file
  switchTo('nivel1', BANDIT_PASSWORDS[1]);
  assert.equal(executeCommand(state, 'sudo id').exitCode, 1);
  const lvl1Ls = executeCommand(state, 'ls -la');
  assert.match(lvl1Ls.output, /\.clave_oculta/);
  const lvl1Cat = executeCommand(state, 'cat .clave_oculta');
  assert.ok(lvl1Cat.output.includes(BANDIT_PASSWORDS[2]));

  // Level 2: spaces & subfolder
  switchTo('nivel2', BANDIT_PASSWORDS[2]);
  const lvl2Cat = executeCommand(state, 'cat "carpeta secreta/clave con espacios.txt"');
  assert.equal(lvl2Cat.exitCode, 0);
  assert.ok(lvl2Cat.output.includes(BANDIT_PASSWORDS[3]));

  // Level 3: grep in long log
  switchTo('nivel3', BANDIT_PASSWORDS[3]);
  const lvl3Grep = executeCommand(state, 'grep "CLAVE_NIVEL4" ~/registro-clinica.log');
  assert.equal(lvl3Grep.exitCode, 0);
  assert.ok(lvl3Grep.output.includes(BANDIT_PASSWORDS[4]));

  // Level 4: group-readable file in /var/fisios-reto/nivel4
  switchTo('nivel4', BANDIT_PASSWORDS[4]);
  const lvl4Denied = executeCommand(state, 'cat /var/fisios-reto/nivel4/expediente-01.dat');
  assert.equal(lvl4Denied.exitCode, 1);
  assert.match(lvl4Denied.output, /Permiso denegado/);
  const lvl4Ok = executeCommand(state, 'cat /var/fisios-reto/nivel4/ficha-grupo.dat');
  assert.equal(lvl4Ok.exitCode, 0);
  assert.ok(lvl4Ok.output.includes(BANDIT_PASSWORDS[5]));

  // Level 5: local port 127.0.0.1:30012 via ss + nc + curl
  switchTo('nivel5', BANDIT_PASSWORDS[5]);
  const lvl5Ss = executeCommand(state, 'ss -tln');
  assert.match(lvl5Ss.output, /127\.0\.0\.1:30012/);
  const lvl5Nc = executeCommand(state, 'nc 127.0.0.1 30012');
  assert.equal(lvl5Nc.exitCode, 0);
  assert.ok(lvl5Nc.output.includes(BANDIT_PASSWORDS[6]));
  const lvl5Curl = executeCommand(state, 'curl http://127.0.0.1:30012');
  assert.equal(lvl5Curl.exitCode, 0);
  assert.ok(lvl5Curl.output.includes(BANDIT_PASSWORDS[6]));

  // Level 6: journalctl -u fisios-reto-daemon
  switchTo('nivel6', BANDIT_PASSWORDS[6]);
  const lvl6Journal = executeCommand(state, 'journalctl -u fisios-reto-daemon');
  assert.equal(lvl6Journal.exitCode, 0);
  assert.ok(lvl6Journal.output.includes(BANDIT_PASSWORDS[7]));

  // Level 7: sha256sum verification & final flag in informe-B.txt
  switchTo('nivel7', BANDIT_PASSWORDS[7]);
  assert.equal(executeCommand(state, 'sudo id').exitCode, 1);
  const refs = executeCommand(state, 'cat SHA256SUMS.ref').output;
  const sums = executeCommand(state, 'sha256sum informe-A.txt informe-B.txt informe-C.txt').output;
  const bHashLine = sums.split('\n').find((l) => l.includes('informe-B.txt'))!;
  const bHash = bHashLine.split(/\s+/)[0];
  assert.ok(refs.includes(`${bHash}  informe-B.txt`));
  const flagRead = executeCommand(state, 'cat informe-B.txt');
  assert.equal(flagRead.exitCode, 0);
  assert.ok(flagRead.output.includes(BANDIT_FINAL_FLAG));
  state = flagRead.state;
  assert.deepEqual(state.banditSolvedLevels, [0, 1, 2, 3, 4, 5, 6, 7]);
});

test('Split View terminal sessions isolate user/cwd while streaming journalctl -f across panes', () => {
  let shared = createInitialState();
  shared.sudoAuthenticated = true;

  let sessionA = extractSessionContext(shared);
  let sessionB: TerminalSessionContext = {
    currentUser: 'kali',
    cwd: '/home/kali',
    userStack: [],
    sudoAuthenticated: true,
  };

  // Terminal A starts journalctl -f
  const runA = executeCommandInSession(shared, sessionA, 'journalctl -f', true);
  assert.equal(runA.result.exitCode, 0);
  assert.deepEqual(runA.result.followJournal, { unitFilter: null });
  shared = runA.sharedState;
  sessionA = runA.session;
  const cursorBefore = shared.journal.length;

  // Terminal B switches directory and triggers systemctl start ssh + su - nivel0
  let runB = executeCommandInSession(shared, sessionB, 'cd /etc && sudo systemctl start ssh', false);
  shared = runB.sharedState;
  sessionB = runB.session;

  // Terminal A stays in /home/kali as kali while Terminal B is in /etc
  assert.equal(shared.cwd, '/home/kali');
  assert.equal(shared.currentUser, 'kali');
  assert.equal(sessionB.cwd, '/etc');

  // New journal entries appeared for live streaming
  const newEntries = shared.journal.slice(cursorBefore);
  assert.ok(newEntries.length >= 2);
  assert.ok(newEntries.some((e) => journalEntryMatchesUnit(e, 'ssh')));

  // Terminal B runs su - nivel0 -> interactive prompt stays isolated to session B
  runB = executeCommandInSession(shared, sessionB, 'su - nivel0', false);
  assert.equal(runB.result.prompt?.kind, 'su_password');
  const resolvedB = resolveInteractivePromptInSession(
    runB.sharedState,
    runB.session,
    runB.result.prompt!,
    'nivel0',
    false
  );
  assert.equal(resolvedB.session.currentUser, 'nivel0');
  assert.equal(resolvedB.sharedState.currentUser, 'kali');
  assert.ok(
    resolvedB.sharedState.journal
      .slice(cursorBefore)
      .some((e) => journalEntryMatchesUnit(e, 'su'))
  );
});

test('Review dialogues unlock in pedagogical sync (Lucía intro -> post-offboard quiz; Marta Act 3 / Budget 3) and Audit Index breaks down 55/20/25', () => {
  const state = createInitialState();
  const initialIndex = computeAuditIndex(state);
  const initialBreakdown = computeAuditIndexBreakdown(state);
  assert.equal(initialBreakdown.missionMax, 55);
  assert.equal(initialBreakdown.findingMax, 20);
  assert.equal(initialBreakdown.dialogueMax, 25);

  // Before offboarding Pablo, Recepción offers Lucía's brief intro dialogue (not the review quiz yet)
  const luciaIntro = getPendingRoomDialogue(state, 'recepcion');
  assert.ok(luciaIntro);
  assert.equal(luciaIntro.id, 'lucia-intro');
  assert.equal(luciaIntro.isBriefing, true);

  // Inspecting portatil_usb in Act 1 must NOT unlock Marta's review quiz early
  state.inspectedHotspots.push('portatil_usb');
  assert.equal(getPendingRoomDialogue(state, 'consultas'), null);
  assert.equal(getDialogueForNpc(state, 'marta').dialogue, null);

  // Solving Budget Block 3 unlocks Marta's review quiz in Consultas
  state.budgetQuiz.section3Solved = true;
  const martaDlg = getPendingRoomDialogue(state, 'consultas');
  assert.ok(martaDlg);
  assert.equal(martaDlg.id, 'marta-consultas');

  // Answering all 3 review dialogues correctly raises Audit Index by 25 points
  for (const d of REVIEW_DIALOGUES) {
    const answers: Record<string, string> = {};
    for (const q of d.questions) {
      answers[q.id] = q.correctOptionId;
    }
    state.dialogueProgress[d.id] = {
      answers,
      completed: true,
      correctCount: d.questions.length,
      totalQuestions: d.questions.length,
    };
  }
  assert.equal(getPendingRoomDialogue(state, 'consultas'), null);
  assert.equal(computeAuditIndex(state), initialIndex + 25);
  assert.equal(computeAuditIndexBreakdown(state).dialoguePts, 25);
});

test('Graduated 3-level hints work on demand in practice mode, escalate in standard mode, and lock in exam mode', () => {
  const t0 = 1_000_000;
  // Default session starts in practice mode -> all 3 tiers unlock immediately on demand
  const practiceSession = createHintSession(t0);
  assert.equal(practiceSession.practiceMode, true);
  const availPractice = getHintAvailability(practiceSession, 'a1-1-sec-kali', false, t0);
  assert.equal(availPractice.canUnlock, true);
  assert.equal(availPractice.reason, 'practice_mode');

  // Standard (non-practice) mode: Level 1 available immediately, then escalating cooldown for N2 & N3
  let stdSession = { ...createHintSession(t0), practiceMode: false };
  const avail1 = getNextHintAvailability(stdSession, 'a1-1-sec-kali', false, t0);
  assert.equal(avail1.canUnlock, true);
  assert.equal(avail1.nextTier, 1);

  const u1 = unlockHintInSession(stdSession, 'a1-1-sec-kali', t0);
  assert.equal(u1.newlyUnlocked, true);
  stdSession = u1.nextSession;
  assert.equal(getMissionHintTier(stdSession, 'a1-1-sec-kali'), 1);

  // Immediately after N1 -> N2 waits TIER2_HINT_DELAY_MS (60s)
  const avail2Early = getNextHintAvailability(stdSession, 'a1-1-sec-kali', false, t0 + 1000);
  assert.equal(avail2Early.canUnlock, false);
  assert.equal(avail2Early.nextTier, 2);
  assert.equal(formatCountdown(avail2Early.remainingSeconds), '00:59');

  const t2 = t0 + TIER2_HINT_DELAY_MS;
  assert.equal(getNextHintAvailability(stdSession, 'a1-1-sec-kali', false, t2).canUnlock, true);
  stdSession = unlockNextHintTierInSession(stdSession, 'a1-1-sec-kali', t2).nextSession;
  assert.equal(getMissionHintTier(stdSession, 'a1-1-sec-kali'), 2);

  // Immediately after N2 -> N3 waits NEXT_HINT_DELAY_MS (90s)
  assert.equal(
    getNextHintAvailability(stdSession, 'a1-1-sec-kali', false, t2 + 1000).canUnlock,
    false
  );
  const t3 = t2 + NEXT_HINT_DELAY_MS;
  const avail3 = getNextHintAvailability(stdSession, 'a1-1-sec-kali', false, t3);
  assert.equal(avail3.canUnlock, true);
  assert.equal(avail3.nextTier, 3);
  stdSession = unlockNextHintTierInSession(stdSession, 'a1-1-sec-kali', t3).nextSession;
  assert.equal(getMissionHintTier(stdSession, 'a1-1-sec-kali'), 3);

  // Exam mode always blocks hints even when practiceMode is true
  const examAvail = getHintAvailability(
    { ...practiceSession, practiceMode: true },
    'a1-3-perms',
    true,
    t3
  );
  assert.equal(examAvail.canUnlock, false);
  assert.equal(examAvail.blockedByExamMode, true);
});

test('Audit report generates Gold Medal for Exam Mode without hints and valid .md/.txt exports', () => {
  const examState = createInitialState(true);
  examState.snapshotsUsed = 2;
  examState.banditSolvedLevels = [0, 1, 2];

  const data = buildAuditReportData(examState);
  assert.equal(data.goldMedal, true);
  assert.equal(data.snapshotsUsed, 2);
  assert.equal(data.banditSolvedCount, 3);

  const md = buildAuditReportMarkdown(examState);
  assert.match(md, /MEDALLA DORADA/);
  assert.match(md, /Instantáneas usadas:\*\* 2/);
  assert.match(md, /3\/8 niveles/);

  const txt = buildAuditReportText(examState);
  assert.match(txt, /FICHA A4/);
  assert.match(txt, /MEDALLA DORADA/);

  // Non-exam state does not receive Gold Medal
  const normalState = createInitialState(false);
  assert.equal(buildAuditReportData(normalState).goldMedal, false);
});

test('All missions have 3 graduated hint levels (question, tool, command), subSteps, and spoiler-free descriptions', () => {
  const forbiddenSpoilers = [
    'chmod 750',
    'chmod 640',
    'sudo adduser',
    'sudo usermod',
    'sudo deluser',
    'sudo ss -tlnp',
    'nmap -sV',
    'mkdir -p',
  ];
  for (const m of CAMPAIGN_MISSIONS) {
    assert.ok(m.hintQuestion.length > 15, `Mission ${m.id} needs Level 1 guiding question`);
    assert.ok(m.hintTool.length > 10, `Mission ${m.id} needs Level 2 tool/command clue`);
    assert.ok(m.hintCommand.length > 10, `Mission ${m.id} needs Level 3 full solution`);
    assert.ok((m.subSteps?.length ?? 0) >= 1, `Mission ${m.id} needs verifiable subSteps`);
    assert.notEqual(m.hintQuestion, m.hintCommand);
    for (const spoiler of forbiddenSpoilers) {
      assert.equal(
        m.description.includes(spoiler),
        false,
        `Mission ${m.id} description should not leak exact command "${spoiler}"`
      );
    }
  }

  const state = createInitialState();
  const summary = getMissionSummary(state);
  assert.equal(summary.actProgress[1].total, 6);
  assert.equal(summary.actProgress[2].total, 5);
  assert.equal(summary.actProgress[3].total, 2);
  assert.equal(summary.requiredTotal, 13);
});

test('Review dialogue questions have tight option lengths, break longest-is-correct bias, and shuffle cleanly', () => {
  const correctPositions = new Set<string>();
  let correctIsLongestCount = 0;
  let correctIsShortestCount = 0;
  let totalQuestions = 0;

  for (const dlg of REVIEW_DIALOGUES) {
    for (const q of dlg.questions) {
      totalQuestions++;
      assert.equal(q.options.length, 3);
      correctPositions.add(q.correctOptionId);
      const lengths = q.options.map((o) => o.label.length);
      const minLen = Math.min(...lengths);
      const maxLen = Math.max(...lengths);
      assert.ok(
        maxLen / minLen <= 1.2,
        `Question ${q.id} has lopsided option lengths (${minLen}..${maxLen})`
      );
      const correctOpt = q.options.find((o) => o.id === q.correctOptionId)!;
      if (correctOpt.label.length === maxLen) correctIsLongestCount++;
      if (correctOpt.label.length === minLen) correctIsShortestCount++;
    }
  }

  assert.equal(totalQuestions, 8);
  assert.deepEqual(Array.from(correctPositions).sort(), ['a', 'b', 'c']);
  // Guessing "always pick longest" or "always pick shortest" must fail (< 50%)
  assert.ok(
    correctIsLongestCount <= 3,
    `Correct option is longest too often (${correctIsLongestCount}/${totalQuestions})`
  );
  assert.ok(
    correctIsShortestCount >= 2,
    `Expected at least 2 questions where correct option is shortest (got ${correctIsShortestCount})`
  );

  // Fisher-Yates shuffle preserves elements without mutating source and produces varied orders
  const sample = REVIEW_DIALOGUES[0].questions[0].options;
  const originalIds = sample.map((o) => o.id);
  const orders = new Set<string>();
  for (let seed = 1; seed <= 12; seed++) {
    let s = seed * 9301 + 49297;
    const rng = () => {
      s = (s * 9301 + 49297) % 233280;
      return s / 233280;
    };
    const shuffled = shuffleDialogueOptions(sample, rng);
    assert.deepEqual(
      shuffled.map((o) => o.id).sort(),
      [...originalIds].sort()
    );
    orders.add(shuffled.map((o) => o.id).join(','));
  }
  assert.deepEqual(sample.map((o) => o.id), originalIds);
  assert.ok(orders.size >= 3, 'Expected shuffleDialogueOptions to produce multiple permutations');
});

test('Live clinic consequences: blackout drops fisios-agenda until SAI/restart, RJ45 intrusion clears when disabled', () => {
  let state = createInitialState();
  const evalAlmacen = evaluateAvailableIncidents(state, 'almacen');
  assert.equal(evalAlmacen.recommendedKind, 'blackout');

  // Trigger blackout without SAI
  state = triggerIncident(state, 'blackout');
  assert.equal(state.blackoutActive, true);
  assert.equal(state.services['fisios-agenda'].active, false);
  assert.equal(getTotalIncidentLosses(state), 500);
  assert.ok(state.journal.some((e) => e.message.includes('no UPS/SAI')));

  // Installing SAI restores power & restarts agenda
  state.flags.saiInstalled = true;
  state = resolveIncidentsFromState(state);
  assert.equal(state.blackoutActive, false);
  assert.equal(state.services['fisios-agenda'].active, true);
  assert.equal(state.activeIncident, null);

  // Trigger RJ45 rogue intrusion in waiting room
  state = triggerIncident(state, 'rj45_intrusion');
  assert.equal(state.rj45IntruderActive, true);
  assert.equal(state.activeIncident?.room, 'espera');
  assert.equal(getTotalIncidentLosses(state), 780);

  // Disabling RJ45 immediately disconnects rogue device
  state.flags.rj45Disabled = true;
  state = resolveIncidentsFromState(state);
  assert.equal(state.rj45IntruderActive, false);
  assert.equal(state.activeIncident, null);
});

test('Shareable audit report computes grade/10, annual euros saved, pending risks, and summary text', () => {
  let state = createInitialState();
  state.studentName = 'Ana López · 1º SMR';
  state.flags.rj45Disabled = true;
  state.flags.saiInstalled = true;
  state.budgetQuiz.selectedBudgetPlan = 'backup_only';
  state = syncFindingsFromState(state);

  const data = buildAuditReportData(state);
  assert.equal(data.studentName, 'Ana López · 1º SMR');
  assert.ok(data.gradeOver10 >= 0 && data.gradeOver10 <= 10);
  // 1640 (backup) + 280 (RJ45) + 1460 (SAI) = 3380 EUR/year saved
  assert.equal(data.eurosSavedGrossAnnual, 3380);
  assert.equal(data.eurosSavedNetAnnual, 3380);
  assert.ok(data.pendingRisks.length < 14);

  const summary = buildShareableSummaryText(state);
  assert.match(summary, /Ana López · 1º SMR/);
  assert.match(summary, /Nota final:/);
  assert.match(summary, /3\.?380/);
  assert.match(summary, /Riesgos pendientes/);
});

test('ECONOMICS_PARAMS single source of truth separates measure cost (600), remaining budget (100 of 700), and residual ALE (560)', () => {
  let state = createInitialState();
  state.budgetQuiz.section3Solved = true;
  state.budgetQuiz.selectedBudgetPlan = 'backup_only';

  const data = buildAuditReportData(state);
  assert.equal(data.budgetBreakdown.approved, true);
  assert.equal(data.budgetBreakdown.annualBudgetEur, ECONOMICS_PARAMS.annualBudget);
  assert.equal(data.budgetBreakdown.measureAnnualCostEur, ECONOMICS_PARAMS.backupAnnualCost);
  assert.equal(data.budgetBreakdown.remainingBudgetEur, ECONOMICS_PARAMS.backupBudgetRemaining);
  assert.equal(data.budgetBreakdown.residualAleEur, ECONOMICS_PARAMS.backupResidualAnnual);
  assert.equal(data.budgetBreakdown.measureAnnualCostEur, 600);
  assert.equal(data.budgetBreakdown.remainingBudgetEur, 100);
  assert.equal(data.budgetBreakdown.residualAleEur, 560);

  const md = buildAuditReportMarkdown(state);
  assert.match(md, /Coste de la medida:\*\* 600 €\/año/);
  assert.match(md, /Saldo disponible:\*\* 100 € de 700 €/);
  assert.match(md, /ALE residual \(ransomware con copia\):\*\* 560 €\/año/);

  const txt = buildAuditReportText(state);
  assert.match(txt, /Coste medida:\s*600 €\/año|Coste de la medida:\s*600 €\/año/);
  assert.match(txt, /Saldo disponible:\s*100 € de 700 €|Saldo libre:\s*100 € de 700 €/);
  assert.match(txt, /ALE residual.*560 €\/año/);

  const summary = buildShareableSummaryText(state);
  assert.match(summary, /Coste medida 600 €\/año/);
  assert.match(summary, /Saldo disponible 100 €/);
  assert.match(summary, /ALE residual ransomware 560 €\/año/);
});

test('Bandit anti-shortcut blocks crediting levels via sudo su or sudo cat/grep/less on informe-B.txt', () => {
  let state = createInitialState();
  state.sudoAuthenticated = true;

  // sudo su - nivel1 does NOT credit level 0
  const sudoSu = executeCommand(state, 'sudo su - nivel1');
  assert.equal(sudoSu.exitCode, 0);
  assert.equal(sudoSu.state.banditSolvedLevels.includes(0), false);
  assert.match(sudoSu.output, /no suma puntos|sin sudo|atajo/i);

  // sudo cat /home/nivel7/informe-B.txt as kali/root does NOT credit level 7
  const sudoCat = executeCommand(state, 'sudo cat /home/nivel7/informe-B.txt');
  assert.equal(sudoCat.exitCode, 0);
  assert.equal(sudoCat.state.banditSolvedLevels.includes(7), false);

  // sudo grep on informe-B.txt does NOT credit level 7
  const sudoGrep = executeCommand(state, 'sudo grep "FISIOS" /home/nivel7/informe-B.txt');
  assert.equal(sudoGrep.exitCode, 0);
  assert.equal(sudoGrep.state.banditSolvedLevels.includes(7), false);

  // Legitimate su - nivel7 + cat informe-B.txt DOES credit level 7
  let r = executeCommand(state, 'su - nivel7');
  assert.equal(r.prompt?.kind, 'su_password');
  r = resolveInteractivePrompt(r.state, r.prompt!, BANDIT_PASSWORDS[7]);
  assert.equal(r.exitCode, 0);
  assert.equal(r.state.currentUser, 'nivel7');
  const legitCat = executeCommand(r.state, 'cat /home/nivel7/informe-B.txt');
  assert.equal(legitCat.exitCode, 0);
  assert.equal(legitCat.state.banditSolvedLevels.includes(7), true);
});

test('Composite finding #6 requires BOTH Post-It removal and individual accounts (lucia + recepcion) to be corregido', () => {
  let state = createInitialState();
  const recepcionRoom = ROOMS.find((r) => r.id === 'recepcion')!;
  const monitorHotspot = recepcionRoom.hotspots.find((h) => h.id === 'monitor_posit')!;

  // Step 1: Only removing the Post-It leaves #6 as auditado (1/2), not corregido
  state.flags.postitRemoved = true;
  state = syncFindingsFromState(state);
  const f6Partial = state.findings.find((f) => f.id === 6)!;
  assert.equal(f6Partial.status, 'auditado');
  assert.equal(monitorHotspot.isResolved?.(state), false);

  const checklistPartial = getFindingChecklist(state, 6);
  assert.equal(checklistPartial.length, 2);
  assert.equal(checklistPartial.filter((c) => c.done).length, 1);

  // Step 2: Creating group recepcion + user lucia completes #6 -> corregido (2/2)
  state.sudoAuthenticated = true;
  state = executeCommand(state, 'sudo addgroup recepcion && sudo useradd -m -G recepcion lucia').state;
  state = syncFindingsFromState(state);
  const f6Done = state.findings.find((f) => f.id === 6)!;
  assert.equal(f6Done.status, 'corregido');
  assert.equal(monitorHotspot.isResolved?.(state), true);

  const checklistDone = getFindingChecklist(state, 6);
  assert.equal(checklistDone.filter((c) => c.done).length, 2);
});

test('hydrateVirtualState safely defaults and preserves examInterventions', () => {
  const legacySave = createInitialState(true) as unknown as Record<string, unknown>;
  delete legacySave.examInterventions;
  const hydratedLegacy = hydrateVirtualState(
    legacySave as unknown as ReturnType<typeof createInitialState>
  );
  assert.deepEqual(hydratedLegacy.examInterventions, {});

  const withIntervention = createInitialState(true);
  withIntervention.examInterventions = {
    1: {
      choiceId: 'a',
      justification: 'Alejar el termo del bastidor de servidores.',
      correct: true,
      submittedAt: '2026-12-22T08:00:00.000Z',
    },
  };
  const hydrated = hydrateVirtualState(withIntervention);
  assert.equal(hydrated.examInterventions?.[1]?.correct, true);
  assert.equal(hydrated.examInterventions?.[1]?.choiceId, 'a');
});

test('Bloque 3: buildSnapshotEvidence verifies real mission conditions and evaluateBudgetFieldFeedback returns tailored per-field hints', () => {
  const state = createInitialState();
  const evBefore = buildSnapshotEvidence(state);
  assert.equal(evBefore.missionId, 'a1-1-sec-kali');
  assert.equal(evBefore.a1Ready, false);
  assert.equal(evBefore.conditions.filter((c) => c.met).length, 1); // only sudo_intact

  state.users.kali.password = 'NuevaClave#2026';
  state.flags.suKaliRejectedOldPass = true;
  const evAfter = buildSnapshotEvidence(state);
  assert.equal(evAfter.a1Ready, true);
  assert.equal(evAfter.conditions.every((c) => c.met), true);

  // Budget per-field feedback: confirm correct fields and show exact tailored hint for wrong fields
  const fb = evaluateBudgetFieldFeedback({
    ...state.budgetQuiz,
    costDay: '2400',
    costHour: '200',
    costHalfMorning: '400', // wrong
  });
  assert.equal(fb.costDay.ok, true);
  assert.equal(fb.costHour.ok, true);
  assert.equal(fb.costHalfMorning.ok, false);
  assert.match(fb.costHalfMorning.hint, /200 €.*2,5 h/i);
});

test('Bloque 4: Differentiated 4-state badges, badge-included polygon hit-testing, NPC clicks, and zoomed camera mapping', () => {
  const state = createInitialState();
  const almacen = getRoomById('almacen');
  const despacho = getRoomById('despacho');
  const termo = almacen.hotspots.find((h) => h.id === 'termo')!;
  const pizarra = despacho.hotspots.find((h) => h.id === 'pizarra_requisitos')!;
  const archivador = despacho.hotspots.find((h) => h.id === 'archivador_dossier')!;

  // Badge variants: pending -> audited -> fixed, plus info for informative objects
  assert.equal(getHotspotBadgeVariant(termo, state), 'pending');
  assert.equal(getHotspotBadgeVariant(pizarra, state), 'info');
  assert.equal(getHotspotBadgeVariant(archivador, state), 'info');

  state.findings.find((f) => f.id === 1)!.status = 'auditado';
  assert.equal(getHotspotBadgeVariant(termo, state), 'audited');
  state.findings.find((f) => f.id === 1)!.status = 'corregido';
  assert.equal(getHotspotBadgeVariant(termo, state), 'fixed');

  // Clicking directly on the floating badge of Termo selects Termo (never srv-fisios)
  const termoBadgeHit = hitTestScene('almacen', termo.badgePos!.x, termo.badgePos!.y + 4);
  assert.equal(termoBadgeHit?.kind, 'hotspot');
  assert.equal(termoBadgeHit?.kind === 'hotspot' && termoBadgeHit.hotspot.id, 'termo');

  // Clicking on Lucía in Recepción hits the NPC directly
  const recepcion = getRoomById('recepcion');
  const lucia = recepcion.npcs.find((n) => n.id === 'npc_lucia')!;
  const npcHit = hitTestScene(
    'recepcion',
    lucia.hitRect.x + lucia.hitRect.w / 2,
    lucia.hitRect.y + lucia.hitRect.h / 2
  );
  assert.equal(npcHit?.kind, 'npc');
  assert.equal(npcHit?.kind === 'npc' && npcHit.npc.character, 'lucia');

  // Zoomed & panned camera coordinate inversion maps center & offset accurately
  const rect = { left: 0, top: 0, width: 960, height: 540 };
  const mappedCenter = mapClientToLogicalCanvas(480, 270, rect, {
    zoom: 2,
    panX: 40,
    panY: -20,
  });
  assert.equal(mappedCenter.inside, true);
  // screen (240,135) with zoom=2, pan=(40,-20) -> world ((240-240-40)/2 + 240 = 220, (135-135+20)/2 + 135 = 145)
  assert.ok(Math.abs(mappedCenter.x - 220) < 0.01);
  assert.ok(Math.abs(mappedCenter.y - 145) < 0.01);
});

test('Bloque 5: Linux command parity (groupadd, delgroup, userdel, history, ps, sort, uniq, cut, stat, find)', () => {
  let state = createInitialState();
  state.sudoAuthenticated = true;

  // groupadd & delgroup
  let r = executeCommand(state, 'sudo groupadd laboratorio');
  assert.equal(r.exitCode, 0);
  state = r.state;
  assert.ok(state.groups.laboratorio);

  // useradd + userdel -r removes user and home directory
  r = executeCommand(state, 'sudo useradd -m -G laboratorio carlos');
  assert.equal(r.exitCode, 0);
  state = r.state;
  assert.ok(state.users.carlos);
  assert.ok(inspectNode(state, '/home/carlos'));

  r = executeCommand(state, 'sudo userdel -r carlos');
  assert.equal(r.exitCode, 0);
  state = r.state;
  assert.equal(state.users.carlos, undefined);
  assert.equal(inspectNode(state, '/home/carlos'), null);

  r = executeCommand(state, 'sudo delgroup laboratorio');
  assert.equal(r.exitCode, 0);
  state = r.state;
  assert.equal(state.groups.laboratorio, undefined);

  // stat & find (with -type, -name, -iname, -maxdepth, and permission denied on restricted dirs)
  r = executeCommand(
    state,
    'mkdir -p ~/demo/sub && touch ~/demo/a.txt ~/demo/sub/B.TXT && stat ~/demo/a.txt'
  );
  assert.equal(r.exitCode, 0);
  assert.match(r.output, /Acceso:\s*\(0644\/-rw-r--r--\)/);
  state = r.state;

  const findTxt = executeCommand(state, 'find ~/demo -type f -iname "*.txt"');
  assert.equal(findTxt.exitCode, 0);
  assert.match(findTxt.output, /a\.txt/);
  assert.match(findTxt.output, /B\.TXT/);

  const findDepth1 = executeCommand(state, 'find ~/demo -maxdepth 1 -type f');
  assert.equal(findDepth1.exitCode, 0);
  assert.match(findDepth1.output, /a\.txt/);
  assert.doesNotMatch(findDepth1.output, /B\.TXT/);

  // sort, uniq -c, cut in pipelines
  r = executeCommand(
    state,
    'echo "b:2\na:1\nb:2\nc:3\na:1" > ~/demo/data.txt && cut -d: -f1 ~/demo/data.txt | sort | uniq -c'
  );
  assert.equal(r.exitCode, 0);
  assert.match(r.output, /2 a/);
  assert.match(r.output, /2 b/);
  assert.match(r.output, /1 c/);
  state = r.state;

  // ps aux lists active services & shell with distinct PIDs
  const psRes = executeCommand(state, 'ps aux');
  assert.equal(psRes.exitCode, 0);
  assert.match(psRes.output, /http\.server 4486/);
  assert.match(psRes.output, /1420.*-bash/);
  state = psRes.state;

  // history lists executed commands and supports history -c
  const histRes = executeCommand(state, 'history 3');
  assert.equal(histRes.exitCode, 0);
  assert.match(histRes.output, /ps aux/);
  const histClear = executeCommand(histRes.state, 'history -c');
  assert.equal(histClear.exitCode, 0);
  assert.equal(histClear.state.commandHistory?.length ?? 0, 0);
});

test('Bloque 5: Real passwd -e interactive flow in su - <usuario>, expanded man pages, and nmap -p- hint', () => {
  let state = createInitialState();
  state.sudoAuthenticated = true;

  // Create lucia, set password, and expire it with passwd -e
  let r = executeCommand(state, 'sudo useradd -m lucia');
  state = r.state;
  state.users.lucia.password = 'Temporal2026!';
  r = executeCommand(state, 'sudo passwd -e lucia');
  assert.equal(r.exitCode, 0);
  assert.equal(r.state.users.lucia.passwordExpired, true);
  state = r.state;

  // su - lucia -> verify password -> must force current + new + confirm password change
  r = executeCommand(state, 'su - lucia');
  assert.equal(r.prompt?.kind, 'su_password');
  r = resolveInteractivePrompt(r.state, r.prompt!, 'Temporal2026!');
  assert.equal(r.prompt?.kind, 'su_expired_current');
  assert.match(r.output, /requiere cambiar su contraseña inmediatamente/i);
  assert.equal(r.state.currentUser, 'kali'); // still not logged in

  // Enter current password
  r = resolveInteractivePrompt(r.state, r.prompt!, 'Temporal2026!');
  assert.equal(r.prompt?.kind, 'su_expired_new');

  // Reusing same password is rejected
  const reuse = resolveInteractivePrompt(r.state, r.prompt!, 'Temporal2026!');
  assert.equal(reuse.exitCode, 1);
  assert.equal(reuse.state.currentUser, 'kali');

  // Enter valid new password & confirm
  r = resolveInteractivePrompt(r.state, r.prompt!, 'LuciaFuerte#99');
  assert.equal(r.prompt?.kind, 'su_expired_confirm');
  r = resolveInteractivePrompt(r.state, r.prompt!, 'LuciaFuerte#99');
  assert.equal(r.exitCode, 0);
  assert.equal(r.state.currentUser, 'lucia');
  assert.equal(r.state.cwd, '/home/lucia');
  assert.equal(r.state.users.lucia.passwordExpired, false);
  assert.equal(r.state.users.lucia.password, 'LuciaFuerte#99');

  // Expanded MAN_PAGES cover user, permission, text, and network commands
  for (const cmd of ['groupadd', 'userdel', 'delgroup', 'stat', 'find', 'sort', 'uniq', 'cut', 'ps', 'history', 'nmap', 'ss', 'chmod']) {
    const manRes = executeCommand(r.state, `man ${cmd}`);
    assert.equal(manRes.exitCode, 0, `man ${cmd} should exist`);
  }

  // Default nmap against 127.0.0.1 with SSH stopped returns 0 open ports + educational -p- note
  const nmapDefault = executeCommand(state, 'nmap 127.0.0.1');
  assert.equal(nmapDefault.exitCode, 0);
  assert.match(nmapDefault.output, /1000 closed/);
  assert.match(nmapDefault.output, /-p-/);
});

test('Bloque 5: Secure Tab autocomplete enforces POSIX read permissions, sudo completion, LCP, and auto-quoting spaces', () => {
  let state = createInitialState();
  state.sudoAuthenticated = true;

  // Create a restricted root-owned directory with secret files (chmod 700 root:root)
  let r = executeCommand(
    state,
    'sudo mkdir -p /srv/secreto && sudo touch /srv/secreto/clave_maestra.txt && sudo chmod 700 /srv/secreto'
  );
  assert.equal(r.exitCode, 0);
  state = r.state;

  // kali MUST NOT see any filenames inside /srv/secreto via Tab completion
  const leakCheck = getAutocompleteSuggestions(state, 'cat /srv/secreto/');
  assert.equal(leakCheck.matches.length, 0);
  assert.equal(leakCheck.completed, 'cat /srv/secreto/');

  // After sudo, Tab completes commands (e.g., "sudo sys" -> "sudo systemctl ")
  const sudoCmd = getAutocompleteSuggestions(state, 'sudo sys');
  assert.equal(sudoCmd.completed, 'sudo systemctl ');

  // Longest common prefix when multiple matches share a prefix
  r = executeCommand(
    state,
    'mkdir -p ~/lcp && touch ~/lcp/informe_enero.txt ~/lcp/informe_febrero.txt'
  );
  state = r.state;
  const lcp = getAutocompleteSuggestions(state, 'cat ~/lcp/inf');
  assert.equal(lcp.matches.length, 2);
  assert.equal(lcp.completed, 'cat ~/lcp/informe_');

  // Auto-quotes filenames containing spaces (Bandit Level 2)
  r = executeCommand(state, 'touch ~/lcp/"espacios en el nombre.txt"');
  state = r.state;
  const quoted = getAutocompleteSuggestions(state, 'cat ~/lcp/esp');
  assert.equal(quoted.completed, 'cat "~/lcp/espacios en el nombre.txt"');
});

test('Bloque 6: saveAutosave returns structured quota/blocked error without throwing', () => {
  const state = createInitialState();
  const prevWindow = (globalThis as { window?: unknown }).window;
  try {
    (globalThis as { window?: unknown }).window = {
      localStorage: {
        setItem() {
          const err = new Error('Storage full');
          err.name = 'QuotaExceededError';
          throw err;
        },
      },
    };
    const res = saveAutosave(state);
    assert.equal(res.ok, false);
    assert.equal(res.reason, 'quota');
    assert.ok(res.message && res.message.length > 0);
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  }
});

test('Realistic audit commands: ufw rules, ssh service & firewall gating, and sshd journal logging', () => {
  let state = createInitialState();
  state.sudoAuthenticated = true;

  // SSH is initially inactive -> connection refused
  let r = executeCommand(state, 'ssh kali@127.0.0.1');
  assert.equal(r.exitCode, 255);
  assert.match(r.output, /Connection refused/);

  // Start ssh service -> interactive password prompt works & logs sshd Accepted password
  r = executeCommand(state, 'sudo systemctl start ssh');
  assert.equal(r.exitCode, 0);
  state = r.state;

  const journalBefore = state.journal.length;
  r = executeCommand(state, 'ssh kali@127.0.0.1');
  assert.equal(r.prompt?.kind, 'ssh_password');
  r = resolveInteractivePrompt(r.state, r.prompt!, 'kali');
  assert.equal(r.exitCode, 0);
  assert.match(r.output, /Welcome to Kali GNU\/Linux/);
  assert.ok(
    r.state.journal
      .slice(journalBefore)
      .some((e) => e.unit === 'sshd' && e.message.includes('Accepted password'))
  );
  state = r.state;

  // Exit SSH session back to authenticated kali shell
  r = executeCommand(state, 'exit');
  assert.equal(r.exitCode, 0);
  state = r.state;

  // Enable UFW and deny port 22 -> ssh is now blocked by firewall
  r = executeCommand(state, 'sudo ufw enable && sudo ufw deny 22/tcp');
  assert.equal(r.exitCode, 0);
  state = r.state;
  assert.equal(state.ufwActive, true);

  const ufwStatus = executeCommand(state, 'sudo ufw status numbered');
  assert.equal(ufwStatus.exitCode, 0);
  assert.match(ufwStatus.output, /22\/tcp/);
  assert.match(ufwStatus.output, /DENY/);

  const sshBlocked = executeCommand(state, 'ssh kali@127.0.0.1');
  assert.equal(sshBlocked.exitCode, 255);
  assert.match(sshBlocked.output, /UFW|Connection timed out/i);

  // Allow 22/tcp -> ssh becomes reachable again (prompts password)
  r = executeCommand(state, 'sudo ufw allow 22/tcp');
  assert.equal(r.exitCode, 0);
  state = r.state;
  const sshAllowed = executeCommand(state, 'ssh kali@localhost');
  assert.equal(sshAllowed.prompt?.kind, 'ssh_password');
});

test('Realistic backup & encryption commands: tar archive round-trip, gpg symmetric & openssl AES-256-CBC', () => {
  let state = createInitialState();

  // Create source directory & archive with tar -czf
  let r = executeCommand(
    state,
    'mkdir -p ~/respaldo_src && echo "Expediente paciente 01" > ~/respaldo_src/ficha.txt && tar -czf ~/copia.tar.gz ~/respaldo_src'
  );
  assert.equal(r.exitCode, 0);
  state = r.state;
  assert.ok(inspectNode(state, '/home/kali/copia.tar.gz'));

  // List archive contents with tar -tzf
  r = executeCommand(state, 'tar -tzf ~/copia.tar.gz');
  assert.equal(r.exitCode, 0);
  assert.match(r.output, /ficha\.txt/);

  // Extract into a separate destination with tar -xzf -C
  r = executeCommand(state, 'mkdir -p ~/restaurado && tar -xzf ~/copia.tar.gz -C ~/restaurado');
  assert.equal(r.exitCode, 0);
  state = r.state;
  const extracted = executeCommand(state, 'cat ~/restaurado/respaldo_src/ficha.txt');
  assert.equal(extracted.exitCode, 0);
  assert.match(extracted.output, /Expediente paciente 01/);

  // Encrypt with gpg -c --passphrase -> sets backupEncrypted flag & creates .gpg file
  r = executeCommand(state, 'gpg -c --passphrase ClaveClinica2026 ~/copia.tar.gz');
  assert.equal(r.exitCode, 0);
  state = r.state;
  assert.equal(state.backupEncrypted, true);
  assert.ok(inspectNode(state, '/home/kali/copia.tar.gz.gpg'));

  // Decrypt with wrong passphrase fails
  const wrongGpg = executeCommand(
    state,
    'gpg -d --passphrase ClaveIncorrecta ~/copia.tar.gz.gpg -o ~/bad.tar.gz'
  );
  assert.equal(wrongGpg.exitCode, 2);
  assert.match(wrongGpg.output, /decryption failed|incorrecta/i);

  // Decrypt with right passphrase succeeds
  const okGpg = executeCommand(
    state,
    'gpg -d --passphrase ClaveClinica2026 ~/copia.tar.gz.gpg -o ~/dec.tar.gz'
  );
  assert.equal(okGpg.exitCode, 0);
  assert.ok(inspectNode(okGpg.state, '/home/kali/dec.tar.gz'));

  // OpenSSL AES-256-CBC round-trip & dgst -sha256
  r = executeCommand(
    state,
    'openssl enc -aes-256-cbc -in ~/respaldo_src/ficha.txt -out ~/ficha.enc -pass pass:Secreto99'
  );
  assert.equal(r.exitCode, 0);
  state = r.state;
  assert.ok(inspectNode(state, '/home/kali/ficha.enc'));

  const decSsl = executeCommand(
    state,
    'openssl enc -d -aes-256-cbc -in ~/ficha.enc -out ~/ficha_dec.txt -pass pass:Secreto99'
  );
  assert.equal(decSsl.exitCode, 0);
  const decCat = executeCommand(decSsl.state, 'cat ~/ficha_dec.txt');
  assert.match(decCat.output, /Expediente paciente 01/);

  const dgst = executeCommand(decSsl.state, 'openssl dgst -sha256 ~/respaldo_src/ficha.txt');
  assert.equal(dgst.exitCode, 0);
  assert.match(dgst.output, /SHA2-256\(/);
});

test('Unlockable cheatsheet tracks only successfully executed commands (zero spoilers) and covers new tools', () => {
  let state = createInitialState();
  state.sudoAuthenticated = true;
  assert.deepEqual(state.learnedCommands, []);

  // Failed/unknown command must NOT be recorded
  let r = executeCommand(state, 'comando_inexistente');
  assert.notEqual(r.exitCode, 0);
  state = r.state;
  assert.equal(state.learnedCommands?.length ?? 0, 0);

  // Successful command records command name; sudo records both sudo and underlying command
  r = executeCommand(state, 'whoami && sudo ufw status');
  assert.equal(r.exitCode, 0);
  state = r.state;
  assert.ok(state.learnedCommands?.includes('whoami'));
  assert.ok(state.learnedCommands?.includes('sudo'));
  assert.ok(state.learnedCommands?.includes('ufw'));
  assert.equal(state.learnedCommands?.includes('gpg'), false);

  // Catalog covers all newly added audit commands
  const catalogCmds = new Set(CHEATSHEET_CATALOG.map((e) => e.cmd));
  for (const c of ['ssh', 'ufw', 'tar', 'gpg', 'openssl']) {
    assert.ok(catalogCmds.has(c), `CHEATSHEET_CATALOG should include ${c}`);
  }
});

test('Teacher verification code is deterministic & tamper-sensitive, and JSON/CSV exports are well-formed', () => {
  const s1 = createInitialState(true);
  s1.studentName = 'Carlos Ruiz · 2º SMR';
  s1.incidentDrillBest = {
    elapsedSec: 42,
    lossEur: 210,
    completedAt: '2026-12-23T09:00:00.000Z',
  };

  const d1 = buildAuditReportData(s1);
  const codeA = d1.verificationCode;
  const codeB = buildAuditReportData(s1).verificationCode;
  assert.equal(codeA, codeB);
  assert.match(codeA, /^FISIOS-[0-9A-F]{4}-[0-9A-F]{4}$/);
  assert.equal(
    computeTeacherVerificationCode({
      studentName: d1.studentName,
      examMode: d1.examMode,
      auditIndex: d1.auditIndex,
      gradeOver10: d1.gradeOver10,
      requiredDone: d1.requiredDone,
      findingsFixed: d1.findingsFixed,
      findingsAudited: d1.findingsAudited,
      dialogueCorrect: d1.dialogueCorrect,
      hintsUsed: d1.hintsUsed,
      snapshotsUsed: d1.snapshotsUsed,
      banditSolvedCount: d1.banditSolvedCount,
      eurosSavedNetAnnual: d1.eurosSavedNetAnnual,
      drillElapsedSec: d1.incidentDrillBest?.elapsedSec,
      drillLossEur: d1.incidentDrillBest?.lossEur,
    }),
    codeA
  );

  // Changing student name or grade changes the verification code (tamper sensitivity)
  const s2 = createInitialState(true);
  s2.studentName = 'Otro Alumno';
  assert.notEqual(buildAuditReportData(s2).verificationCode, codeA);

  // JSON export parses cleanly and preserves schema + verification code + drill record
  const jsonRaw = buildAuditReportJson(s1);
  const parsed = JSON.parse(jsonRaw) as {
    schema: string;
    verificationCode: string;
    studentName: string;
    evaluation: {
      incidentDrillBest: { elapsedSec: number; lossEur: number } | null;
    };
  };
  assert.equal(parsed.schema, 'fisios-auditoria-n0/v2');
  assert.equal(parsed.verificationCode, codeA);
  assert.equal(parsed.studentName, 'Carlos Ruiz · 2º SMR');
  assert.equal(parsed.evaluation.incidentDrillBest?.elapsedSec, 42);

  // CSV export includes UTF-8 BOM, semicolon delimiter, headers, student name, and verification code
  const csv = buildAuditReportCsv(s1);
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes('codigo_verificacion;fecha;alumno;'));
  assert.ok(csv.includes(codeA));
  assert.ok(csv.includes('Carlos Ruiz · 2º SMR'));
});

test('Incident Response Timed Drill isolates campaign state, slows loss per contained step, and resolves won/failed', () => {
  const campaign = createInitialState();
  campaign.studentName = 'Lucía Gómez';
  campaign.flags.rj45Disabled = true; // already fixed in campaign

  const { drill: initialDrill, crisisState } = startIncidentDrill(campaign);
  let drill = initialDrill;
  let crisis = crisisState;
  crisis.sudoAuthenticated = true;

  // Crisis starts with 0/3 steps contained without mutating original campaign
  assert.equal(campaign.flags.rj45Disabled, true);
  assert.equal(crisis.flags.rj45Disabled, false);
  assert.equal(crisis.services.ssh.active, true);
  assert.equal(crisis.services['fisios-agenda'].active, false);
  assert.equal(drill.steps.filter((s) => s.done).length, 0);

  // Tick 10 seconds with 0 containment -> full base bleed rate
  drill = advanceIncidentDrill(drill, crisis, 10);
  assert.equal(drill.elapsedSec, 10);
  assert.equal(drill.lossEur, DRILL_BASE_EUR_PER_SEC * 10);
  assert.equal(drill.outcome, 'running');

  // Contain step 1 via UFW deny 22 + enable -> bleed rate drops by 30%
  crisis = executeCommand(crisis, 'sudo ufw enable && sudo ufw deny 22/tcp').state;
  const lossBeforeStep1Tick = drill.lossEur;
  drill = advanceIncidentDrill(drill, crisis, 10);
  assert.equal(drill.steps.find((s) => s.id === 'network_contain')?.done, true);
  assert.ok(drill.lossEur - lossBeforeStep1Tick < DRILL_BASE_EUR_PER_SEC * 10);

  // Contain step 2 (chmod 750 ~/fisios/facturas) and step 3 (start fisios-agenda) -> wins immediately
  crisis = executeCommand(
    crisis,
    'chmod 750 ~/fisios/facturas && sudo systemctl start fisios-agenda'
  ).state;
  drill = advanceIncidentDrill(drill, crisis, 0);
  assert.equal(drill.outcome, 'won');
  assert.equal(drill.steps.every((s) => s.done), true);

  // Separate failure path: exceeding loss limit marks drill as 'failed'
  const { drill: failStart, crisisState: failCrisis } = startIncidentDrill(campaign);
  const failed = advanceIncidentDrill(failStart, failCrisis, 200);
  assert.equal(failed.outcome, 'failed');
  assert.equal(failed.lossEur, DRILL_LOSS_LIMIT_EUR);
});

test('Multi-scenario Timed Drills: ransomware_recepcion and data_exfil isolate campaign and resolve cleanly', () => {
  assert.equal(INCIDENT_DRILL_SCENARIOS.length, 3);

  const campaign = createInitialState();
  assert.equal(campaign.users.pablo, undefined);

  // Scenario 2: Ransomware en Recepción
  const rStart = startIncidentDrill(campaign, 'ransomware_recepcion');
  let rDrill = rStart.drill;
  let rState = rStart.crisisState;
  rState.sudoAuthenticated = true;

  assert.equal(rDrill.scenarioId, 'ransomware_recepcion');
  assert.equal(rDrill.room, 'recepcion');
  assert.equal(campaign.users.pablo, undefined); // original untouched
  assert.equal(rState.users.pablo.locked, false);
  assert.ok(inspectNode(rState, '/srv/recepcion/NOTA_RESCATE.txt'));
  assert.ok(inspectNode(rState, '/var/backups/recepcion-limpio.tar.gz'));
  assert.equal(rDrill.steps.filter((s) => s.done).length, 0);

  // Step 1: Lock compromised account pablo
  rState = executeCommand(rState, 'sudo usermod -L pablo').state;
  rDrill = advanceIncidentDrill(rDrill, rState, 5);
  assert.equal(rDrill.steps.find((s) => s.id === 'lock_compromised')?.done, true);
  assert.equal(rDrill.outcome, 'running');

  // Step 2: Harden /srv/recepcion permissions + Step 3: Restore clean backup archive
  rState = executeCommand(
    rState,
    'sudo chmod 770 /srv/recepcion && sudo tar -xzf /var/backups/recepcion-limpio.tar.gz -C /srv/recepcion'
  ).state;
  assert.ok(inspectNode(rState, '/srv/recepcion/citas_restauradas.csv'));
  rDrill = advanceIncidentDrill(rDrill, rState, 0);
  assert.equal(rDrill.outcome, 'won');
  assert.equal(rDrill.steps.every((s) => s.done), true);

  // Scenario 3: Fuga de Historias Clínicas
  const eStart = startIncidentDrill(campaign, 'data_exfil');
  let eDrill = eStart.drill;
  let eState = eStart.crisisState;
  eState.sudoAuthenticated = true;

  assert.equal(eDrill.scenarioId, 'data_exfil');
  assert.equal(eDrill.room, 'consultas');
  assert.ok(inspectNode(eState, '/home/kali/fuga/historias_clinicas.csv'));
  assert.equal(eDrill.steps.filter((s) => s.done).length, 0);

  // Step 1: UFW enable + deny 22/tcp; Step 2: chmod 600 CSV; Step 3: gpg -c encrypt
  eState = executeCommand(
    eState,
    'sudo ufw enable && sudo ufw deny 22/tcp && chmod 600 ~/fuga/historias_clinicas.csv && gpg -c --passphrase ClaveFisios ~/fuga/historias_clinicas.csv'
  ).state;
  eDrill = advanceIncidentDrill(eDrill, eState, 0);
  assert.equal(eDrill.outcome, 'won');
  assert.equal(eDrill.steps.every((s) => s.done), true);

  // Hydrate legacy incidentDrillBest into incidentDrillRecords.rj45_intrusion
  const legacy = createInitialState();
  legacy.incidentDrillBest = {
    elapsedSec: 55,
    lossEur: 310,
    completedAt: '2026-12-24T10:00:00.000Z',
  };
  delete legacy.incidentDrillRecords;
  const hydrated = hydrateVirtualState(legacy);
  assert.equal(hydrated.incidentDrillRecords?.rj45_intrusion?.elapsedSec, 55);
});

test('evaluateAuthLogFieldFeedback validates each forensic field individually without leaking answers', () => {
  const partial = evaluateAuthLogFieldFeedback({
    rootAttempts: '12',
    attackerIp: '1.1.1.1',
    internalUser: 'LUCIA',
    internalIp: '',
  });
  assert.equal(partial.rootAttempts.ok, true);
  assert.equal(partial.attackerIp.ok, false);
  assert.equal(partial.internalUser.ok, true);
  assert.equal(partial.internalIp.ok, false);

  // Hints must guide grep/wc -l investigation without leaking the answers
  for (const leak of ['12', '198.51.100.23', 'lucia', '192.168.10.41']) {
    assert.equal(
      partial.rootAttempts.hint.toLowerCase().includes(leak),
      false,
      `rootAttempts hint should not leak "${leak}"`
    );
    assert.equal(
      partial.attackerIp.hint.toLowerCase().includes(leak),
      false,
      `attackerIp hint should not leak "${leak}"`
    );
    assert.equal(
      partial.internalUser.hint.toLowerCase().includes(leak),
      false,
      `internalUser hint should not leak "${leak}"`
    );
    assert.equal(
      partial.internalIp.hint.toLowerCase().includes(leak),
      false,
      `internalIp hint should not leak "${leak}"`
    );
  }
});
