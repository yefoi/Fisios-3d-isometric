import { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Columns2,
  Keyboard,
  Minus,
  Radio,
  Search,
  Square,
  X,
} from 'lucide-react';
import {
  executeCommandInSession,
  extractSessionContext,
  formatJournalEntry,
  getAutocompleteSuggestionsInSession,
  InteractivePrompt,
  journalEntryMatchesUnit,
  resolveInteractivePromptInSession,
  saveNanoFileInSession,
} from '../engine/commandParser';
import { CHEATSHEET_CATALOG } from '../engine/commands/help';
import { TerminalSessionContext, VirtualState } from '../types/game';
import { soundFx } from '../game/sound';
import NanoModal from './NanoModal';

interface TerminalLine {
  id: string;
  kind: 'prompt' | 'output' | 'error' | 'system' | 'live';
  user?: string;
  host?: string;
  cwd?: string;
  text: string;
}

interface FollowJournalState {
  unitFilter: string | null;
  lastSeenCount: number;
}

interface TerminalWindowProps {
  state: VirtualState;
  onStateChange: (next: VirtualState) => void;
  onClose: () => void;
  onOfferSnapshot: () => void;
  prefillCommand?: string | null;
  onConsumePrefill?: () => void;
  splitView?: boolean;
  onSplitChange?: (split: boolean) => void;
}

function formatSessionPromptPath(
  state: VirtualState,
  session: TerminalSessionContext
): string {
  const home = state.users[session.currentUser]?.home ?? '/home/kali';
  if (session.cwd === home) return '~';
  if (session.cwd.startsWith(home + '/')) {
    return '~' + session.cwd.slice(home.length);
  }
  return session.cwd;
}

interface TerminalPaneProps {
  paneId: 'A' | 'B';
  label: string;
  showHeader: boolean;
  syncPrimary: boolean;
  state: VirtualState;
  session: TerminalSessionContext;
  onSessionChange: (next: TerminalSessionContext) => void;
  onStateChange: (next: VirtualState) => void;
  onOfferSnapshot: () => void;
  prefillCommand?: string | null;
  onConsumePrefill?: () => void;
  autoFocus?: boolean;
  forceShowQuickKeys?: boolean;
}

const QUICK_INSERT_KEYS: Array<{ label: string; value: string; aria: string }> = [
  { label: '|', value: ' | ', aria: 'Insertar tubería |' },
  { label: '~/', value: '~/', aria: 'Insertar directorio personal ~/' },
  { label: '/', value: '/', aria: 'Insertar barra /' },
  { label: '-', value: '-', aria: 'Insertar guion -' },
  { label: '>', value: ' > ', aria: 'Insertar redirección >' },
];

function TerminalPane({
  paneId,
  label,
  showHeader,
  syncPrimary,
  state,
  session,
  onSessionChange,
  onStateChange,
  onOfferSnapshot,
  prefillCommand,
  onConsumePrefill,
  autoFocus = true,
  forceShowQuickKeys = false,
}: TerminalPaneProps) {
  const [lines, setLines] = useState<TerminalLine[]>(() =>
    paneId === 'A'
      ? [
          {
            id: 'welcome-1',
            kind: 'system',
            text: 'V1-Terminal · Kali GNU/Linux Rolling (Laboratorio Auditoría N0 · Clínica Fisios)',
          },
          {
            id: 'welcome-2',
            kind: 'system',
            text: 'Escribe "help" para comandos, "journalctl -f" para logs en vivo o abre "Chuleta" para repasar lo ya aprendido.',
          },
        ]
      : [
          {
            id: 'welcome-b-1',
            kind: 'system',
            text: 'Terminal B · Sesión independiente sobre el mismo host V1.',
          },
          {
            id: 'welcome-b-2',
            kind: 'system',
            text: 'Prueba "su", "ssh", "sudo" o "systemctl" aquí mientras Terminal A sigue "journalctl -f".',
          },
        ]
  );
  const [input, setInput] = useState('');
  const [history, setHistory] = useState<string[]>([]);
  const [histIdx, setHistIdx] = useState(-1);
  const [pendingPrompt, setPendingPrompt] = useState<InteractivePrompt | null>(null);
  const [followMode, setFollowMode] = useState<FollowJournalState | null>(null);
  const [nanoSession, setNanoSession] = useState<{
    path: string;
    content: string;
    readOnly: boolean;
  } | null>(null);
  const [lessSession, setLessSession] = useState<{
    title: string;
    content: string;
    searchQuery: string;
    searching: boolean;
  } | null>(null);

  const outputEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    outputEndRef.current?.scrollIntoView({ behavior: 'auto' });
  }, [lines, pendingPrompt, followMode]);

  useEffect(() => {
    if (autoFocus && !nanoSession && !lessSession) {
      inputRef.current?.focus();
    }
  }, [autoFocus, nanoSession, lessSession, pendingPrompt, followMode]);

  useEffect(() => {
    if (prefillCommand) {
      setFollowMode(null);
      setInput(prefillCommand);
      onConsumePrefill?.();
      inputRef.current?.focus();
    }
  }, [prefillCommand, onConsumePrefill]);

  // Live streaming for journalctl -f / journalctl -u <svc> -f
  useEffect(() => {
    if (!followMode) return;
    if (state.journal.length < followMode.lastSeenCount) {
      setFollowMode({ ...followMode, lastSeenCount: state.journal.length });
      return;
    }
    if (state.journal.length > followMode.lastSeenCount) {
      const fresh = state.journal.slice(followMode.lastSeenCount);
      const matching = fresh.filter((entry) =>
        journalEntryMatchesUnit(entry, followMode.unitFilter)
      );
      if (matching.length > 0) {
        setLines((prev) => [
          ...prev.slice(-300),
          ...matching.map((entry, i) => ({
            id: `live-${entry.id}-${Date.now()}-${i}`,
            kind: 'live' as const,
            text: formatJournalEntry(entry),
          })),
        ]);
      }
      setFollowMode({ ...followMode, lastSeenCount: state.journal.length });
    }
  }, [followMode, state.journal]);

  const appendLines = (newLines: TerminalLine[]) => {
    setLines((prev) => [...prev.slice(-300), ...newLines]);
  };

  const stopFollowMode = () => {
    if (!followMode) return;
    appendLines([
      {
        id: `follow-stop-${Date.now()}`,
        kind: 'system',
        text: '^C  [journalctl -f detenido]',
      },
    ]);
    setFollowMode(null);
    setInput('');
  };

  const triggerCtrlC = () => {
    if (followMode) {
      stopFollowMode();
      return;
    }
    if (pendingPrompt) {
      appendLines([
        {
          id: `ctrlc-${Date.now()}`,
          kind: 'system',
          text: `${pendingPrompt.promptText} ^C`,
        },
      ]);
      setPendingPrompt(null);
    } else {
      appendLines([
        {
          id: `ctrlc-${Date.now()}`,
          kind: 'prompt',
          user: session.currentUser,
          host: state.hostname,
          cwd: formatSessionPromptPath(state, session),
          text: `${input}^C`,
        },
      ]);
    }
    setInput('');
    inputRef.current?.focus();
  };

  const triggerCtrlL = () => {
    if (followMode) return;
    setLines([]);
    inputRef.current?.focus();
  };

  const triggerTabComplete = () => {
    if (followMode || pendingPrompt) return;
    const { completed, matches } = getAutocompleteSuggestionsInSession(
      state,
      session,
      input
    );
    if (completed !== input) {
      setInput(completed);
    } else if (matches.length > 1) {
      appendLines([
        {
          id: `tab-${Date.now()}`,
          kind: 'system',
          text: matches.join('  '),
        },
      ]);
    }
    inputRef.current?.focus();
  };

  const triggerHistoryPrev = () => {
    if (followMode || pendingPrompt || history.length === 0) return;
    const nextIdx = Math.min(history.length - 1, histIdx + 1);
    setHistIdx(nextIdx);
    setInput(history[nextIdx]);
    inputRef.current?.focus();
  };

  const triggerHistoryNext = () => {
    if (followMode || pendingPrompt) return;
    if (histIdx <= 0) {
      setHistIdx(-1);
      setInput('');
    } else {
      const nextIdx = histIdx - 1;
      setHistIdx(nextIdx);
      setInput(history[nextIdx]);
    }
    inputRef.current?.focus();
  };

  const insertToken = (token: string) => {
    if (followMode) return;
    setInput((prev) => `${prev}${token}`);
    inputRef.current?.focus();
  };

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (followMode) return;

    const currentInput = input;
    setInput('');
    setHistIdx(-1);

    if (pendingPrompt) {
      const displayVal = pendingPrompt.maskInput
        ? '•'.repeat(Math.min(currentInput.length, 12))
        : currentInput;
      appendLines([
        {
          id: `pr-${Date.now()}-${Math.random()}`,
          kind: 'system',
          text: `${pendingPrompt.promptText} ${displayVal}`,
        },
      ]);
      const { result, session: nextSession, sharedState } =
        resolveInteractivePromptInSession(
          state,
          session,
          pendingPrompt,
          currentInput,
          syncPrimary
        );
      onSessionChange(nextSession);
      onStateChange(sharedState);
      setPendingPrompt(result.prompt ?? null);
      if (result.exitCode !== 0) {
        soundFx.playDenied();
      }
      if (result.output) {
        appendLines([
          {
            id: `out-${Date.now()}-${Math.random()}`,
            kind: result.exitCode === 0 ? 'output' : 'error',
            text: result.output,
          },
        ]);
      }
      if (result.followJournal) {
        setFollowMode({
          unitFilter: result.followJournal.unitFilter,
          lastSeenCount: sharedState.journal.length,
        });
      }
      return;
    }

    const trimmed = currentInput.trim();
    const promptEntry: TerminalLine = {
      id: `cmd-${Date.now()}-${Math.random()}`,
      kind: 'prompt',
      user: session.currentUser,
      host: state.hostname,
      cwd: formatSessionPromptPath(state, session),
      text: currentInput,
    };

    if (!trimmed) {
      appendLines([promptEntry]);
      return;
    }

    setHistory((prev) => [trimmed, ...prev.slice(0, 60)]);

    const { result, session: nextSession, sharedState } =
      executeCommandInSession(state, session, trimmed, syncPrimary);
    onSessionChange(nextSession);
    onStateChange(sharedState);

    if (result.clear) {
      setLines([]);
      return;
    }

    const toAdd: TerminalLine[] = [promptEntry];
    if (result.output) {
      toAdd.push({
        id: `out-${Date.now()}-${Math.random()}`,
        kind: result.exitCode === 0 ? 'output' : 'error',
        text: result.output,
      });
    }
    if (result.followJournal) {
      const unitTxt = result.followJournal.unitFilter
        ? ` -u ${result.followJournal.unitFilter}`
        : '';
      toAdd.push({
        id: `follow-start-${Date.now()}`,
        kind: 'system',
        text: `-- Siguiendo journalctl${unitTxt} -f en tiempo real (pulsa Ctrl+C para salir) --`,
      });
      setFollowMode({
        unitFilter: result.followJournal.unitFilter,
        lastSeenCount: sharedState.journal.length,
      });
    }
    appendLines(toAdd);

    if (result.exitCode !== 0) {
      soundFx.playDenied();
    }

    if (result.prompt) {
      setPendingPrompt(result.prompt);
    }
    if (result.openNano) {
      soundFx.playClick();
      setNanoSession(result.openNano);
    }
    if (result.openLess) {
      soundFx.playClick();
      setLessSession({
        title: result.openLess.title,
        content: result.openLess.content,
        searchQuery: '',
        searching: false,
      });
    }
    if (result.offerSnapshot) {
      onOfferSnapshot();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.ctrlKey && (e.key === 'c' || e.key === 'C')) {
      e.preventDefault();
      triggerCtrlC();
      return;
    }
    if (e.ctrlKey && (e.key === 'l' || e.key === 'L')) {
      e.preventDefault();
      triggerCtrlL();
      return;
    }

    if (followMode) {
      e.preventDefault();
      return;
    }

    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      soundFx.playKeyTick();
    }

    if (pendingPrompt) return;

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      triggerHistoryPrev();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      triggerHistoryNext();
    } else if (e.key === 'Tab') {
      e.preventDefault();
      triggerTabComplete();
    }
  };

  const isRoot = session.currentUser === 'root';
  const promptAccent = isRoot ? 'text-[#E85656]' : 'text-[#3FB892]';
  const promptSymbol = isRoot ? '#' : '$';
  const inputId = paneId === 'A' ? 'v1-terminal-input' : 'v1-terminal-input-b';
  const testId = paneId === 'A' ? 'terminal-output' : 'terminal-output-b';

  return (
    <div className="relative flex-1 min-w-0 min-h-0 flex flex-col bg-[#171923] overflow-hidden">
      {showHeader && (
        <div className="h-7 bg-[#1F2433] border-b border-[#2B3347] px-2.5 flex items-center justify-between gap-2 shrink-0 select-none">
          <span className="font-pixel text-[10px] text-[#CFD9E8] truncate">
            {label} · {session.currentUser}@{state.hostname} (
            {formatSessionPromptPath(state, session)})
          </span>
          {followMode && (
            <span className="inline-flex items-center gap-1 font-mono-ui text-[10px] text-[#3FB892] shrink-0">
              <Radio className="w-3 h-3 animate-pulse" aria-hidden="true" />
              <span>EN VIVO</span>
            </span>
          )}
        </div>
      )}

      {/* Scrollable terminal log */}
      <div
        className="flex-1 overflow-y-auto p-3 font-mono-ui text-[12px] leading-relaxed fisios-scroll cursor-text"
        onClick={() => inputRef.current?.focus()}
        data-testid={testId}
      >
        {lines.map((line) => {
          if (line.kind === 'prompt') {
            const rootLine = line.user === 'root';
            const accent = rootLine ? 'text-[#E85656]' : 'text-[#3FB892]';
            const sym = rootLine ? '#' : '$';
            return (
              <div key={line.id} className="mb-1.5">
                <div className={accent}>
                  ┌──(
                  <span className="font-bold">
                    {line.user}㉿{line.host}
                  </span>
                  )-[<span className="text-[#E9EFF7]">{line.cwd}</span>]
                </div>
                <div className="flex items-baseline gap-1.5">
                  <span className={accent}>└─{sym}</span>
                  <span className="text-[#E9EFF7] break-all">{line.text}</span>
                </div>
              </div>
            );
          }
          if (line.kind === 'error') {
            return (
              <pre
                key={line.id}
                className="whitespace-pre-wrap break-words text-[#E85656] mb-2 font-mono-ui"
              >
                {line.text}
              </pre>
            );
          }
          if (line.kind === 'live') {
            return (
              <pre
                key={line.id}
                className="whitespace-pre-wrap break-words text-[#3FB892] mb-1 font-mono-ui border-l-2 border-[#3FB892] pl-2"
              >
                {line.text}
              </pre>
            );
          }
          if (line.kind === 'system') {
            return (
              <pre
                key={line.id}
                className="whitespace-pre-wrap break-words text-[#A4B4CC] mb-1 font-mono-ui"
              >
                {line.text}
              </pre>
            );
          }
          return (
            <pre
              key={line.id}
              className="whitespace-pre-wrap break-words text-[#CFD9E8] mb-2 font-mono-ui"
            >
              {line.text}
            </pre>
          );
        })}

        {/* Active prompt or live follow bar */}
        <form onSubmit={handleSubmit} className="mt-1">
          {followMode ? (
            <div className="flex items-center justify-between gap-2 py-1 px-2 bg-[#1F2433] border border-[#3FB892]">
              <div className="flex items-center gap-2 min-w-0">
                <Radio
                  className="w-3.5 h-3.5 text-[#3FB892] animate-pulse shrink-0"
                  aria-hidden="true"
                />
                <span className="text-[11px] text-[#CFD9E8] truncate">
                  Escuchando eventos
                  {followMode.unitFilter ? ` (${followMode.unitFilter})` : ''}... Ctrl+C
                </span>
                <input
                  id={inputId}
                  ref={inputRef}
                  type="text"
                  value=""
                  onChange={() => {}}
                  onKeyDown={handleKeyDown}
                  aria-label={`Modo seguimiento journalctl en ${label} (Ctrl+C para detener)`}
                  className="w-2 bg-transparent text-transparent caret-[#3FB892] focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={stopFollowMode}
                className="px-2 py-0.5 bg-[#2B3347] hover:bg-[#9E3232] text-[#E9EFF7] text-[10.5px] font-pixel shrink-0 cursor-pointer"
              >
                Detener (^C)
              </button>
            </div>
          ) : pendingPrompt ? (
            <div className="flex items-center gap-2">
              <label htmlFor={inputId} className="text-[#F2B84B] shrink-0">
                {pendingPrompt.promptText}
              </label>
              <input
                id={inputId}
                ref={inputRef}
                type={pendingPrompt.maskInput ? 'password' : 'text'}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                autoComplete="off"
                spellCheck={false}
                className="flex-1 bg-transparent text-[#E9EFF7] focus:outline-none font-mono-ui"
              />
            </div>
          ) : (
            <div>
              <div className={promptAccent}>
                ┌──(
                <span className="font-bold">
                  {session.currentUser}㉿{state.hostname}
                </span>
                )-[
                <span className="text-[#E9EFF7]">
                  {formatSessionPromptPath(state, session)}
                </span>
                ]
              </div>
              <div className="flex items-center gap-1.5">
                <label htmlFor={inputId} className={`${promptAccent} shrink-0`}>
                  └─{promptSymbol}
                </label>
                <input
                  id={inputId}
                  ref={inputRef}
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  autoComplete="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  aria-label={`Comando de ${label}`}
                  className="flex-1 bg-transparent text-[#E9EFF7] focus:outline-none font-mono-ui"
                />
              </div>
            </div>
          )}
        </form>
        <div ref={outputEndRef} />
      </div>

      {/* Linux touch quick-key bar (always visible on mobile, toggleable on desktop) */}
      <div
        data-testid={paneId === 'A' ? 'terminal-quick-keys' : 'terminal-quick-keys-b'}
        className={`${
          forceShowQuickKeys ? 'flex' : 'flex md:hidden'
        } items-center gap-1 px-2 py-1.5 bg-[#1B2030] border-t border-[#2B3347] overflow-x-auto fisios-scroll shrink-0 select-none`}
      >
        <button
          type="button"
          onClick={triggerTabComplete}
          aria-label="Autocompletar con Tab"
          className="px-2 py-1 bg-[#2B3347] hover:bg-[#3D4862] border border-[#3D4862] text-[#3FB892] font-mono-ui text-[11px] font-semibold shrink-0 cursor-pointer"
        >
          Tab
        </button>
        <button
          type="button"
          onClick={triggerHistoryPrev}
          aria-label="Comando anterior"
          className="px-2 py-1 bg-[#2B3347] hover:bg-[#3D4862] border border-[#3D4862] text-[#E9EFF7] font-mono-ui text-[11px] shrink-0 cursor-pointer"
        >
          ↑
        </button>
        <button
          type="button"
          onClick={triggerHistoryNext}
          aria-label="Comando siguiente"
          className="px-2 py-1 bg-[#2B3347] hover:bg-[#3D4862] border border-[#3D4862] text-[#E9EFF7] font-mono-ui text-[11px] shrink-0 cursor-pointer"
        >
          ↓
        </button>
        {QUICK_INSERT_KEYS.map((k) => (
          <button
            key={k.label}
            type="button"
            onClick={() => insertToken(k.value)}
            aria-label={k.aria}
            className="px-2 py-1 bg-[#252C3F] hover:bg-[#3D4862] border border-[#3D4862] text-[#E9EFF7] font-mono-ui text-[11px] shrink-0 cursor-pointer"
          >
            {k.label}
          </button>
        ))}
        <button
          type="button"
          onClick={triggerCtrlC}
          aria-label="Enviar Ctrl+C"
          className="px-2 py-1 bg-[#3A2029] hover:bg-[#9E3232] border border-[#9E3232] text-[#F2B84B] font-mono-ui text-[11px] shrink-0 cursor-pointer"
        >
          Ctrl+C
        </button>
        <button
          type="button"
          onClick={triggerCtrlL}
          aria-label="Limpiar pantalla con Ctrl+L"
          className="px-2 py-1 bg-[#252C3F] hover:bg-[#3D4862] border border-[#3D4862] text-[#A4B4CC] font-mono-ui text-[11px] shrink-0 cursor-pointer"
        >
          Ctrl+L
        </button>
      </div>

      {/* Inline less viewer overlay */}
      {lessSession && (
        <div
          className="absolute inset-0 z-30 bg-[#171923] flex flex-col font-mono-ui text-xs"
          tabIndex={0}
          onKeyDown={(e) => {
            if (!lessSession.searching && e.key === 'q') {
              e.preventDefault();
              setLessSession(null);
            } else if (!lessSession.searching && e.key === '/') {
              e.preventDefault();
              setLessSession({ ...lessSession, searching: true });
            }
          }}
        >
          <div className="bg-[#2B3347] px-3 py-1.5 flex items-center justify-between border-b border-[#3D4862]">
            <span className="text-[#E9EFF7] font-semibold truncate">
              less · {lessSession.title}
            </span>
            <button
              type="button"
              onClick={() => setLessSession(null)}
              className="px-2 py-0.5 bg-[#3D4862] text-[#E9EFF7] hover:bg-[#556482] cursor-pointer"
            >
              Salir (q)
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-3 fisios-scroll">
            {lessSession.content.split('\n').map((l, idx) => {
              const q = lessSession.searchQuery.trim();
              const matched = q && l.toLowerCase().includes(q.toLowerCase());
              return (
                <div
                  key={idx}
                  className={
                    matched ? 'bg-[#F2B84B]/25 text-[#E9EFF7]' : 'text-[#CFD9E8]'
                  }
                >
                  <span className="text-[#556482] mr-3 select-none">
                    {String(idx + 1).padStart(3, ' ')}
                  </span>
                  {l || ' '}
                </div>
              );
            })}
          </div>
          <div className="bg-[#1F2433] border-t border-[#3D4862] px-3 py-1.5 flex items-center gap-2">
            <Search className="w-3.5 h-3.5 text-[#A4B4CC]" aria-hidden="true" />
            <input
              type="text"
              value={lessSession.searchQuery}
              onChange={(e) =>
                setLessSession({ ...lessSession, searchQuery: e.target.value })
              }
              placeholder="Buscar en archivo (/ texto)... Pulsa q fuera para cerrar"
              className="flex-1 bg-transparent text-[#E9EFF7] focus:outline-none text-xs"
            />
          </div>
        </div>
      )}

      {/* Functional GNU nano overlay */}
      {nanoSession && (
        <NanoModal
          path={nanoSession.path}
          initialContent={nanoSession.content}
          readOnly={nanoSession.readOnly}
          onSave={(newContent) => {
            const res = saveNanoFileInSession(
              state,
              session,
              nanoSession.path,
              newContent,
              syncPrimary
            );
            if (!res.error) {
              onStateChange(res.sharedState);
            }
            return { error: res.error };
          }}
          onClose={() => setNanoSession(null)}
        />
      )}
    </div>
  );
}

export default function TerminalWindow({
  state,
  onStateChange,
  onClose,
  onOfferSnapshot,
  prefillCommand,
  onConsumePrefill,
  splitView = false,
  onSplitChange,
}: TerminalWindowProps) {
  const [internalSplit, setInternalSplit] = useState(splitView);
  const [showCheatsheet, setShowCheatsheet] = useState(false);
  const [showDesktopQuickKeys, setShowDesktopQuickKeys] = useState(false);
  const [localPrefill, setLocalPrefill] = useState<string | null>(null);
  const isSplit = onSplitChange ? splitView : internalSplit;

  const sessionA = extractSessionContext(state);
  const [sessionB, setSessionB] = useState<TerminalSessionContext>(() => ({
    currentUser: 'kali',
    cwd: '/home/kali',
    userStack: [],
    sudoAuthenticated: state.sudoAuthenticated,
  }));

  useEffect(() => {
    if (!state.users[sessionB.currentUser]) {
      setSessionB({
        currentUser: 'kali',
        cwd: '/home/kali',
        userStack: [],
        sudoAuthenticated: false,
      });
    }
  }, [sessionB.currentUser, state.users]);

  const learnedSet = new Set(state.learnedCommands ?? []);
  const unlockedCheatsheet = CHEATSHEET_CATALOG.filter((entry) =>
    learnedSet.has(entry.cmd)
  );

  const handleToggleSplit = () => {
    soundFx.playClick();
    const next = !isSplit;
    if (onSplitChange) {
      onSplitChange(next);
    } else {
      setInternalSplit(next);
    }
  };

  const activePrefill = localPrefill ?? prefillCommand;
  const handleConsume = () => {
    if (localPrefill !== null) {
      setLocalPrefill(null);
    } else {
      onConsumePrefill?.();
    }
  };

  return (
    <section
      aria-label="Ventana V1-Terminal"
      className="relative w-full h-full flex flex-col bg-[#171923] border-l-2 border-[#3D4862] shadow-2xl overflow-hidden"
    >
      {/* Kali terminal titlebar */}
      <div className="h-9 bg-[#1F2433] border-b border-[#3D4862] px-2.5 flex items-center justify-between gap-2 shrink-0 select-none">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-pixel text-[11px] text-[#E9EFF7] truncate">
            V1-Terminal · {sessionA.currentUser}@{state.hostname}
          </span>
          {!isSplit && (
            <span className="hidden sm:inline text-[11px] font-mono-ui text-[#798AA8] truncate">
              ({formatSessionPromptPath(state, sessionA)})
            </span>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              setShowCheatsheet((v) => !v);
            }}
            aria-pressed={showCheatsheet}
            data-testid="toggle-cheatsheet"
            className={`inline-flex items-center gap-1 px-2 py-1 text-[10px] font-pixel border cursor-pointer transition-colors ${
              showCheatsheet
                ? 'bg-[#F2B84B] text-[#171923] border-[#E9EFF7]'
                : 'bg-[#2B3347] text-[#CFD9E8] border-[#3D4862] hover:bg-[#3D4862]'
            }`}
          >
            <BookOpen className="w-3 h-3" aria-hidden="true" />
            <span>Chuleta ({unlockedCheatsheet.length})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              setShowDesktopQuickKeys((v) => !v);
            }}
            aria-pressed={showDesktopQuickKeys}
            aria-label="Mostrar barra de teclas rápidas"
            title="Teclas rápidas Linux"
            className={`hidden md:inline-flex items-center gap-1 px-1.5 py-1 text-[10px] font-pixel border cursor-pointer transition-colors ${
              showDesktopQuickKeys
                ? 'bg-[#3FB892] text-[#171923] border-[#E9EFF7]'
                : 'bg-[#2B3347] text-[#CFD9E8] border-[#3D4862] hover:bg-[#3D4862]'
            }`}
          >
            <Keyboard className="w-3 h-3" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={handleToggleSplit}
            aria-pressed={isSplit}
            data-testid="toggle-split-terminal"
            className={`inline-flex items-center gap-1 px-2 py-1 text-[10px] font-pixel border cursor-pointer transition-colors ${
              isSplit
                ? 'bg-[#3FB892] text-[#171923] border-[#E9EFF7]'
                : 'bg-[#2B3347] text-[#CFD9E8] border-[#3D4862] hover:bg-[#3D4862]'
            }`}
          >
            {isSplit ? (
              <Square className="w-3 h-3" aria-hidden="true" />
            ) : (
              <Columns2 className="w-3 h-3" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">
              {isSplit ? 'Vista simple' : 'Dividir'}
            </span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Minimizar terminal"
            className="p-1 text-[#A4B4CC] hover:text-[#E9EFF7] hover:bg-[#2B3347] cursor-pointer"
          >
            <Minus className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar terminal"
            className="p-1 text-[#A4B4CC] hover:text-[#E85656] hover:bg-[#2B3347] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Unlockable Zero-Spoiler Cheatsheet Drawer */}
      {showCheatsheet && (
        <div
          data-testid="cheatsheet-drawer"
          className="bg-[#1B2030] border-b border-[#3D4862] px-3 py-2.5 max-h-48 overflow-y-auto fisios-scroll shrink-0"
        >
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="font-pixel text-[10px] text-[#F2B84B] uppercase">
              Chuleta desbloqueada ({unlockedCheatsheet.length}/{CHEATSHEET_CATALOG.length})
            </span>
            <span className="text-[10.5px] font-mono-ui text-[#798AA8]">
              Solo muestra comandos ya ejecutados con éxito
            </span>
          </div>
          {unlockedCheatsheet.length === 0 ? (
            <p className="text-[11px] font-mono-ui text-[#A4B4CC]">
              Aún no has desbloqueado ningún comando. Ejecuta comandos reales en la terminal (por ejemplo <code className="text-[#3FB892]">whoami</code> o <code className="text-[#3FB892]">ls -la</code>) para añadirlos aquí sin spoilers.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {unlockedCheatsheet.map((entry) => (
                <button
                  key={entry.cmd}
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    setLocalPrefill(`${entry.cmd} `);
                    setShowCheatsheet(false);
                  }}
                  className="text-left p-1.5 bg-[#171923] hover:bg-[#252C3F] border border-[#2B3347] hover:border-[#3FB892] transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-mono-ui text-[11px] font-bold text-[#3FB892]">
                      {entry.cmd}
                    </span>
                    <span className="font-pixel text-[9px] text-[#798AA8]">
                      {entry.category}
                    </span>
                  </div>
                  <div className="font-mono-ui text-[10px] text-[#E9EFF7] truncate">
                    {entry.syntax}
                  </div>
                  <div className="text-[10px] text-[#A4B4CC] leading-tight mt-0.5">
                    {entry.summary}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Single or Split View Body */}
      <div
        className={`flex-1 min-h-0 ${
          isSplit
            ? 'grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[#3D4862]'
            : 'flex flex-col'
        }`}
      >
        <TerminalPane
          paneId="A"
          label="Terminal A"
          showHeader={isSplit}
          syncPrimary={true}
          state={state}
          session={sessionA}
          onSessionChange={() => {}}
          onStateChange={onStateChange}
          onOfferSnapshot={onOfferSnapshot}
          prefillCommand={activePrefill}
          onConsumePrefill={handleConsume}
          autoFocus={true}
          forceShowQuickKeys={showDesktopQuickKeys}
        />

        {isSplit && (
          <TerminalPane
            paneId="B"
            label="Terminal B"
            showHeader={true}
            syncPrimary={false}
            state={state}
            session={sessionB}
            onSessionChange={setSessionB}
            onStateChange={onStateChange}
            onOfferSnapshot={onOfferSnapshot}
            autoFocus={false}
            forceShowQuickKeys={showDesktopQuickKeys}
          />
        )}
      </div>
    </section>
  );
}
