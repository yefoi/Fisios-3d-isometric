import test from 'node:test';
import assert from 'node:assert/strict';
import { BANDIT_FINAL_FLAG, BANDIT_PASSWORDS } from '../data/banditLevels';
import {
  computeAuditIndex,
  getPendingRoomDialogue,
  REVIEW_DIALOGUES,
} from '../data/dialogues';
import { createInitialState } from '../data/seedData';
import {
  buildAuditReportData,
  buildAuditReportMarkdown,
  buildAuditReportText,
} from './auditReport';
import {
  executeCommand,
  executeCommandInSession,
  extractSessionContext,
  journalEntryMatchesUnit,
  resolveInteractivePrompt,
  resolveInteractivePromptInSession,
} from './commandParser';
import {
  createHintSession,
  FIRST_HINT_DELAY_MS,
  formatCountdown,
  getHintAvailability,
  NEXT_HINT_DELAY_MS,
  unlockHintInSession,
} from './hints';
import {
  evaluateAuthLogQuiz,
  evaluateBudgetQuiz,
  getMissionSummary,
  syncFindingsFromState,
} from './missions';
import {
  computeSimpleSha256,
  inspectNode,
  isKaliSudoBroken,
  isUserInGroup,
  parseChmodSpec,
} from './virtualState';
import {
  CANVAS_H,
  CANVAS_W,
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

test('Review dialogues unlock at key milestones and increase Audit Index', () => {
  let state = createInitialState();
  const initialIndex = computeAuditIndex(state);
  assert.equal(getPendingRoomDialogue(state, 'consultas'), null);

  // Inspecting portatil_usb unlocks Marta's review dialogue in Consultas
  state.inspectedHotspots.push('portatil_usb');
  const martaDlg = getPendingRoomDialogue(state, 'consultas');
  assert.ok(martaDlg);
  assert.equal(martaDlg.id, 'marta-consultas');

  // Answering all 3 dialogues correctly raises Audit Index by 25 points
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
});

test('Hint cooldown timer enforces 5m first delay, 2m subsequent delay, practice bypass, and exam mode lock', () => {
  const t0 = 1_000_000;
  let session = createHintSession(t0);

  // At t0: locked for 5 minutes (300s)
  const avail0 = getHintAvailability(session, 'a1-1-sec-kali', false, t0);
  assert.equal(avail0.canUnlock, false);
  assert.equal(avail0.reason, 'cooldown');
  assert.equal(formatCountdown(avail0.remainingSeconds), '05:00');

  // After 5m: ready to unlock first hint
  const t5m = t0 + FIRST_HINT_DELAY_MS;
  const avail5m = getHintAvailability(session, 'a1-1-sec-kali', false, t5m);
  assert.equal(avail5m.canUnlock, true);
  assert.equal(avail5m.reason, 'ready');

  const unlocked1 = unlockHintInSession(session, 'a1-1-sec-kali', t5m);
  assert.equal(unlocked1.newlyUnlocked, true);
  session = unlocked1.nextSession;

  // Next mission hint requires 2 minutes cooldown
  const availNext = getHintAvailability(session, 'a1-2-structure', false, t5m + 1000);
  assert.equal(availNext.canUnlock, false);
  assert.equal(formatCountdown(availNext.remainingSeconds), '01:59');

  // After 2m: ready
  const availNextReady = getHintAvailability(
    session,
    'a1-2-structure',
    false,
    t5m + NEXT_HINT_DELAY_MS
  );
  assert.equal(availNextReady.canUnlock, true);

  // Practice mode unlocks immediately
  const practiceAvail = getHintAvailability(
    { ...session, practiceMode: true },
    'a1-3-perms',
    false,
    t5m + 1000
  );
  assert.equal(practiceAvail.canUnlock, true);
  assert.equal(practiceAvail.reason, 'practice_mode');

  // Exam mode always blocks hints (even if practiceMode is true)
  const examAvail = getHintAvailability(
    { ...session, practiceMode: true },
    'a1-3-perms',
    true,
    t5m + NEXT_HINT_DELAY_MS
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

