import {
  cloneState,
  isUserInGroup,
  resolvePath,
} from './virtualState';
import {
  TerminalSessionContext,
  VirtualState,
} from '../types/game';
import {
  CommandResult,
  expandGlob,
  formatJournalEntry,
  InteractivePrompt,
  journalEntryMatchesUnit,
  serializeRemainingChain,
  splitChainedCommands,
  StageContext,
  StageOutcome,
  tokenizeLine,
  writeFileContent,
} from './commands/types';
import { handleHelpCommand, MAN_PAGES } from './commands/help';
import { handleFsCommand } from './commands/fs';
import { handleTextCommand } from './commands/text';
import { handleUserCommand, resolveUserInteractivePrompt } from './commands/users';
import { handleSystemdCommand } from './commands/systemd';
import {
  handleNetworkCommand,
  resolveNetworkInteractivePrompt,
} from './commands/network';
import {
  handleCryptoCommand,
  resolveCryptoInteractivePrompt,
} from './commands/crypto';
import { getAutocompleteSuggestions, SUPPORTED_COMMANDS } from './commands/autocomplete';

export type { InteractivePrompt, CommandResult };
export {
  formatJournalEntry,
  journalEntryMatchesUnit,
  getAutocompleteSuggestions,
  MAN_PAGES,
};

const COMMAND_HANDLERS: Array<(ctx: StageContext) => StageOutcome | null> = [
  handleHelpCommand,
  handleFsCommand,
  handleTextCommand,
  handleUserCommand,
  handleSystemdCommand,
  handleNetworkCommand,
  handleCryptoCommand,
];

function recordLearnedCommand(state: VirtualState, cmd: string): void {
  if (!SUPPORTED_COMMANDS.includes(cmd)) return;
  if (!Array.isArray(state.learnedCommands)) {
    state.learnedCommands = [];
  }
  if (!state.learnedCommands.includes(cmd)) {
    state.learnedCommands = [...state.learnedCommands, cmd];
  }
}

function executeSingleStage(
  state: VirtualState,
  rawTokens: string[],
  stdin: string,
  actingUser: string,
  rawCommandForLog: string,
  viaSudo = false,
  isPiped = false
): CommandResult {
  if (rawTokens.length === 0) {
    return { state, output: '', exitCode: 0 };
  }

  // Handle redirection on this stage
  let redirectMode: '>' | '>>' | null = null;
  let redirectTarget: string | null = null;
  const stageTokens: string[] = [];

  for (let i = 0; i < rawTokens.length; i++) {
    if (rawTokens[i] === '>' || rawTokens[i] === '>>') {
      redirectMode = rawTokens[i] as '>' | '>>';
      redirectTarget = rawTokens[i + 1] ?? null;
      i++;
    } else {
      stageTokens.push(rawTokens[i]);
    }
  }

  if (stageTokens.length === 0) {
    return { state, output: '', exitCode: 0 };
  }

  const cmd = stageTokens[0];
  const rawArgs = stageTokens.slice(1);

  if (rawArgs.includes('--help') && MAN_PAGES[cmd]) {
    recordLearnedCommand(state, cmd);
    return { state, output: MAN_PAGES[cmd], exitCode: 0 };
  }

  const skipGlob =
    cmd === 'echo' || cmd === 'grep' || cmd === 'sudo' || cmd === 'find';
  const args = skipGlob
    ? rawArgs
    : rawArgs.flatMap((a) =>
        a.startsWith('-') ? [a] : expandGlob(state, a, actingUser)
      );

  const ctx: StageContext = {
    state,
    cmd,
    args,
    rawArgs,
    stdin,
    actingUser,
    rawCommandForLog,
    viaSudo,
    isPiped,
    executeSubStage: (
      subTokens,
      subStdin,
      subUser,
      subRaw,
      subViaSudo,
      subIsPiped
    ) =>
      executeSingleStage(
        state,
        subTokens,
        subStdin,
        subUser,
        subRaw,
        subViaSudo,
        subIsPiped
      ),
  };

  let outcome: StageOutcome | null = null;
  for (const handler of COMMAND_HANDLERS) {
    outcome = handler(ctx);
    if (outcome !== null) break;
  }

  if (outcome === null) {
    outcome = {
      output: `bash: ${cmd}: orden no encontrada (escribe 'help' para ver comandos disponibles)`,
      exitCode: 127,
    };
  }

  if (outcome.delegatedResult) {
    const delegated = outcome.delegatedResult;
    if (delegated.exitCode === 0 && !delegated.prompt) {
      recordLearnedCommand(delegated.state, cmd);
    }
    if (
      redirectMode &&
      redirectTarget &&
      !delegated.prompt &&
      !delegated.openNano &&
      !delegated.openLess &&
      !delegated.followJournal
    ) {
      const targetAbs = resolvePath(state, redirectTarget, actingUser);
      const err = writeFileContent(
        delegated.state,
        targetAbs,
        delegated.output.endsWith('\n') || delegated.output === ''
          ? delegated.output
          : delegated.output + '\n',
        actingUser,
        redirectMode === '>>'
      );
      if (err) return { state: delegated.state, output: err, exitCode: 1 };
      return { state: delegated.state, output: '', exitCode: 0 };
    }
    return delegated;
  }

  const output = outcome.output ?? '';
  const exitCode = outcome.exitCode ?? 0;

  if (exitCode === 0 && !outcome.prompt) {
    recordLearnedCommand(state, cmd);
  }

  if (
    redirectMode &&
    redirectTarget &&
    !outcome.prompt &&
    !outcome.openNano &&
    !outcome.openLess &&
    !outcome.followJournal
  ) {
    const targetAbs = resolvePath(state, redirectTarget, actingUser);
    const err = writeFileContent(
      state,
      targetAbs,
      output.endsWith('\n') || output === '' ? output : output + '\n',
      actingUser,
      redirectMode === '>>'
    );
    if (err) {
      return { state, output: err, exitCode: 1 };
    }
    return { state, output: '', exitCode: 0 };
  }

  return {
    state,
    output,
    exitCode,
    clear: outcome.clear,
    openNano: outcome.openNano,
    openLess: outcome.openLess,
    followJournal: outcome.followJournal,
    offerSnapshot: outcome.offerSnapshot,
    prompt: outcome.prompt,
  };
}

function executePipeline(
  inputState: VirtualState,
  pipelineRaw: string,
  remainingChainWithOp = ''
): CommandResult {
  const tokens = tokenizeLine(pipelineRaw);
  const stages: string[][] = [];
  let currentStage: string[] = [];
  for (const t of tokens) {
    if (t === '|') {
      stages.push(currentStage);
      currentStage = [];
    } else {
      currentStage.push(t);
    }
  }
  stages.push(currentStage);

  let pipeInput = '';
  let lastResult: CommandResult = { state: inputState, output: '', exitCode: 0 };

  for (let i = 0; i < stages.length; i++) {
    const stageTokens = stages[i];
    const stageCmdStr = stageTokens.join(' ');
    const isPiped = i < stages.length - 1;
    const rawForSudo =
      i === 0
        ? remainingChainWithOp
          ? `${pipelineRaw} ${remainingChainWithOp}`
          : pipelineRaw
        : stageCmdStr;
    lastResult = executeSingleStage(
      lastResult.state,
      stageTokens,
      pipeInput,
      lastResult.state.currentUser,
      rawForSudo,
      false,
      isPiped
    );
    if (
      lastResult.prompt ||
      lastResult.openNano ||
      lastResult.openLess ||
      lastResult.followJournal ||
      lastResult.clear
    ) {
      if (
        lastResult.prompt &&
        remainingChainWithOp &&
        lastResult.prompt.kind !== 'sudo_password'
      ) {
        lastResult.prompt.payload.remainingChain = remainingChainWithOp.replace(
          /^(?:&&|;)\s*/,
          ''
        );
      }
      return lastResult;
    }
    pipeInput = lastResult.output;
  }

  // Telemetry detection for combined pipeline: journalctl ... | grep ... | wc -l (or grep -c)
  const lower = pipelineRaw.toLowerCase();
  const hasJournalGrepCount =
    lower.includes('journalctl') &&
    lower.includes('grep') &&
    (lower.includes('wc') || /\bgrep\b[^\n|]*-[a-z]*c\b/.test(lower));
  if (hasJournalGrepCount) {
    lastResult.state.flags.journalCheckedWithCount = true;
  }

  return lastResult;
}

export function executeCommand(
  inputState: VirtualState,
  rawLine: string
): CommandResult {
  const state = cloneState(inputState);
  const trimmed = rawLine.trim();
  if (!trimmed) {
    return { state, output: '', exitCode: 0 };
  }

  // Record non-empty commands in state.commandHistory (capped at 100 entries)
  const hist = Array.isArray(state.commandHistory) ? state.commandHistory : [];
  state.commandHistory = [...hist, trimmed].slice(-100);

  const chain = splitChainedCommands(trimmed);
  if (chain.length === 0) {
    return { state, output: '', exitCode: 0 };
  }

  let curState = state;
  const outputs: string[] = [];
  let lastExitCode = 0;
  let offerSnapshot = false;

  for (let idx = 0; idx < chain.length; idx++) {
    const item = chain[idx];
    if (item.operatorBefore === '&&' && lastExitCode !== 0) {
      break;
    }
    const nextSlice = chain.slice(idx + 1);
    const remainingTail =
      nextSlice.length > 0
        ? `${nextSlice[0].operatorBefore ?? ';'} ${serializeRemainingChain(nextSlice)}`
        : '';
    const res = executePipeline(curState, item.command, remainingTail);
    curState = res.state;
    lastExitCode = res.exitCode;
    if (res.offerSnapshot) offerSnapshot = true;

    if (res.clear) {
      return res;
    }
    if (res.output) {
      outputs.push(res.output);
    }
    if (res.prompt || res.openNano || res.openLess || res.followJournal) {
      return {
        ...res,
        output: outputs.join('\n'),
        offerSnapshot: offerSnapshot || res.offerSnapshot,
      };
    }
  }

  return {
    state: curState,
    output: outputs.join('\n'),
    exitCode: lastExitCode,
    offerSnapshot,
  };
}

export function resolveInteractivePrompt(
  inputState: VirtualState,
  prompt: InteractivePrompt,
  answer: string
): CommandResult {
  const state = cloneState(inputState);
  let res: CommandResult;
  if (prompt.kind === 'ssh_password') {
    res = resolveNetworkInteractivePrompt(state, prompt, answer);
    if (res.exitCode === 0) recordLearnedCommand(res.state, 'ssh');
    return res;
  }
  if (prompt.kind === 'gpg_passphrase') {
    res = resolveCryptoInteractivePrompt(state, prompt, answer);
    if (res.exitCode === 0) recordLearnedCommand(res.state, 'gpg');
    return res;
  }
  res = resolveUserInteractivePrompt(state, prompt, answer, executeCommand);
  if (res.exitCode === 0 && !res.prompt) {
    if (prompt.kind.startsWith('su_')) recordLearnedCommand(res.state, 'su');
    else if (prompt.kind.startsWith('passwd_')) recordLearnedCommand(res.state, 'passwd');
    else if (prompt.kind.startsWith('adduser_')) recordLearnedCommand(res.state, 'adduser');
    else if (prompt.kind === 'sudo_password') recordLearnedCommand(res.state, 'sudo');
  }
  return res;
}

export function saveNanoFile(
  inputState: VirtualState,
  absPath: string,
  content: string
): { state: VirtualState; error?: string } {
  const state = cloneState(inputState);
  const err = writeFileContent(state, absPath, content, state.currentUser, false);
  if (err) return { state: inputState, error: err };
  return { state };
}

export function extractSessionContext(state: VirtualState): TerminalSessionContext {
  return {
    currentUser: state.currentUser,
    cwd: state.cwd,
    userStack: state.userStack.map((item) => ({ ...item })),
    sudoAuthenticated: state.sudoAuthenticated,
  };
}

function mergeSessionIntoState(
  state: VirtualState,
  session: TerminalSessionContext
): VirtualState {
  return {
    ...state,
    currentUser: session.currentUser,
    cwd: session.cwd,
    userStack: session.userStack.map((item) => ({ ...item })),
    sudoAuthenticated: session.sudoAuthenticated,
  };
}

function finalizeSharedStateAfterSessionRun(
  nextStateFromRun: VirtualState,
  primarySession: TerminalSessionContext,
  syncPrimary: boolean
): VirtualState {
  if (syncPrimary) {
    return nextStateFromRun;
  }
  const restored = mergeSessionIntoState(nextStateFromRun, primarySession);
  if (
    restored.currentUser === 'kali' &&
    !isUserInGroup(restored, 'kali', 'sudo')
  ) {
    restored.sudoAuthenticated = false;
  }
  return restored;
}

export function executeCommandInSession(
  sharedState: VirtualState,
  session: TerminalSessionContext,
  rawLine: string,
  syncPrimary = false
): {
  result: CommandResult;
  session: TerminalSessionContext;
  sharedState: VirtualState;
} {
  const primarySession = extractSessionContext(sharedState);
  const runInput = mergeSessionIntoState(sharedState, session);
  const result = executeCommand(runInput, rawLine);
  const nextSession = extractSessionContext(result.state);
  const nextShared = finalizeSharedStateAfterSessionRun(
    result.state,
    primarySession,
    syncPrimary
  );
  return {
    result: { ...result, state: nextShared },
    session: nextSession,
    sharedState: nextShared,
  };
}

export function resolveInteractivePromptInSession(
  sharedState: VirtualState,
  session: TerminalSessionContext,
  prompt: InteractivePrompt,
  answer: string,
  syncPrimary = false
): {
  result: CommandResult;
  session: TerminalSessionContext;
  sharedState: VirtualState;
} {
  const primarySession = extractSessionContext(sharedState);
  const runInput = mergeSessionIntoState(sharedState, session);
  const result = resolveInteractivePrompt(runInput, prompt, answer);
  const nextSession = extractSessionContext(result.state);
  const nextShared = finalizeSharedStateAfterSessionRun(
    result.state,
    primarySession,
    syncPrimary
  );
  return {
    result: { ...result, state: nextShared },
    session: nextSession,
    sharedState: nextShared,
  };
}

export function saveNanoFileInSession(
  sharedState: VirtualState,
  session: TerminalSessionContext,
  absPath: string,
  content: string,
  syncPrimary = false
): { sharedState: VirtualState; error?: string } {
  const primarySession = extractSessionContext(sharedState);
  const runInput = mergeSessionIntoState(sharedState, session);
  const res = saveNanoFile(runInput, absPath, content);
  if (res.error) return { sharedState, error: res.error };
  return {
    sharedState: finalizeSharedStateAfterSessionRun(
      res.state,
      primarySession,
      syncPrimary
    ),
  };
}

export function getAutocompleteSuggestionsInSession(
  sharedState: VirtualState,
  session: TerminalSessionContext,
  input: string
): { completed: string; matches: string[] } {
  return getAutocompleteSuggestions(
    mergeSessionIntoState(sharedState, session),
    input
  );
}
