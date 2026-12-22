import { useEffect, useRef, useState } from 'react';

interface NanoModalProps {
  path: string;
  initialContent: string;
  readOnly: boolean;
  onSave: (content: string) => { error?: string };
  onClose: () => void;
}

export default function NanoModal({
  path,
  initialContent,
  readOnly,
  onSave,
  onClose,
}: NanoModalProps) {
  const [content, setContent] = useState(initialContent);
  const [statusMsg, setStatusMsg] = useState<string>(
    readOnly
      ? '[ Solo lectura: sin permiso de escritura ]'
      : '[ Editando archivo · Ctrl+O Guardar · Ctrl+X Salir ]'
  );
  const [dirty, setDirty] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    textareaRef.current?.focus();
  }, []);

  const triggerSave = () => {
    if (readOnly) {
      setStatusMsg('[ Error: Permiso denegado al escribir en este archivo ]');
      return;
    }
    const res = onSave(content);
    if (res.error) {
      setStatusMsg(`[ Error: ${res.error} ]`);
    } else {
      const lines = content === '' ? 0 : content.split('\n').length;
      setDirty(false);
      setStatusMsg(`[ Escritas ${lines} líneas en ${path} ]`);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.ctrlKey && (e.key === 'o' || e.key === 'O')) {
      e.preventDefault();
      triggerSave();
    } else if (e.ctrlKey && (e.key === 'x' || e.key === 'X')) {
      e.preventDefault();
      onClose();
    }
  };

  return (
    <div
      className="absolute inset-0 z-40 bg-[#171923] flex flex-col font-mono-ui text-xs text-[#E9EFF7] border-2 border-[#3FB892]"
      role="dialog"
      aria-label={`Editor nano: ${path}`}
    >
      {/* Nano top inverted bar */}
      <div className="bg-[#CFD9E8] text-[#171923] px-3 py-1 flex items-center justify-between font-semibold shrink-0">
        <span>GNU nano 7.2</span>
        <span className="truncate mx-2">{path}</span>
        <span>{dirty ? 'Modificado' : readOnly ? 'Solo lectura' : ''}</span>
      </div>

      {/* Text area */}
      <textarea
        ref={textareaRef}
        value={content}
        onChange={(e) => {
          setContent(e.target.value);
          setDirty(true);
        }}
        onKeyDown={handleKeyDown}
        readOnly={readOnly}
        spellCheck={false}
        aria-label="Contenido del archivo en nano"
        className="flex-1 w-full bg-[#171923] text-[#E9EFF7] p-3 resize-none focus:outline-none leading-relaxed fisios-scroll"
      />

      {/* Status bar */}
      <div className="bg-[#2B3347] text-[#F2B84B] text-center py-1 px-2 text-[11px] shrink-0">
        {statusMsg}
      </div>

      {/* Nano shortcut footer with clickable actions */}
      <div className="bg-[#1F2433] border-t border-[#3D4862] px-3 py-2 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={triggerSave}
            disabled={readOnly}
            className="inline-flex items-center gap-1.5 text-[#E9EFF7] hover:text-[#3FB892] disabled:opacity-40 cursor-pointer"
          >
            <span className="bg-[#E9EFF7] text-[#171923] px-1 font-bold">^O</span>
            <span>Guardar</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 text-[#E9EFF7] hover:text-[#F2B84B] cursor-pointer"
          >
            <span className="bg-[#E9EFF7] text-[#171923] px-1 font-bold">^X</span>
            <span>Salir</span>
          </button>
        </div>
        <span className="text-[11px] text-[#798AA8]">
          Atajos activos: Ctrl+O / Ctrl+X
        </span>
      </div>
    </div>
  );
}
