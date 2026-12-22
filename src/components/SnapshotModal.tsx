import { useState } from 'react';
import { AlertTriangle, Camera, RotateCcw, Trash2, X } from 'lucide-react';
import { SnapshotRecord } from '../types/game';

interface SnapshotModalProps {
  snapshots: SnapshotRecord[];
  sudoBroken: boolean;
  onCreateSnapshot: (name: string, description: string) => void;
  onRestoreSnapshot: (snap: SnapshotRecord) => void;
  onDeleteSnapshot: (id: string) => void;
  onClose: () => void;
}

export default function SnapshotModal({
  snapshots,
  sudoBroken,
  onCreateSnapshot,
  onRestoreSnapshot,
  onDeleteSnapshot,
  onClose,
}: SnapshotModalProps) {
  const [name, setName] = useState('nivelacion-A05');
  const [description, setDescription] = useState(
    'Contraseña de kali cambiada y entorno verificado'
  );
  const [notice, setNotice] = useState<string | null>(null);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onCreateSnapshot(name.trim(), description.trim());
    setNotice(`Instantánea "${name.trim()}" guardada en localStorage.`);
    setName('');
    setDescription('');
  };

  return (
    <section
      aria-label="Gestor de Instantáneas V1"
      className="w-full h-full flex flex-col bg-[#1F2433] border-l-2 border-[#3D4862] font-mono-ui text-xs overflow-hidden"
    >
      {/* Header */}
      <div className="px-4 py-3 bg-[#171923] border-b border-[#3D4862] flex items-center justify-between gap-2 shrink-0">
        <div>
          <h2 className="font-pixel text-xs text-[#E9EFF7]">
            Instantáneas · Laboratorio V1
          </h2>
          <p className="text-[11px] text-[#A4B4CC] mt-0.5">
            Puntos de guardado locales para restaurar si rompes permisos o sudo
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar Instantáneas"
          className="p-1.5 text-[#A4B4CC] hover:text-[#E9EFF7] hover:bg-[#2B3347] cursor-pointer"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 fisios-scroll space-y-4">
        {/* Sudo broken safety net warning */}
        {sudoBroken && (
          <div className="p-3 bg-[#9E3232]/30 border-2 border-[#E85656] space-y-1.5">
            <div className="flex items-center gap-2 font-pixel text-[11px] text-[#E85656]">
              <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>¡Has perdido privilegios sudo en kali!</span>
            </div>
            <p className="text-[11.5px] text-[#E9EFF7] leading-relaxed">
              Ejecutaste <code className="text-[#F2B84B]">usermod -G</code> sin la opción <code className="text-[#3FB892]">-a</code>, sustituyendo los grupos suplementarios de <code className="text-[#E9EFF7]">kali</code>. Restaura una instantánea anterior para recuperar <code className="text-[#3FB892]">sudo</code>.
            </p>
          </div>
        )}

        {/* Create new snapshot form */}
        <form
          onSubmit={handleSave}
          className="bg-[#171923] border border-[#3D4862] p-3 space-y-2.5"
        >
          <div className="font-pixel text-[11px] text-[#3FB892]">
            Tomar nueva instantánea
          </div>
          <div>
            <label htmlFor="snap-name" className="block text-[#CFD9E8] mb-1">
              Nombre (ej. nivelacion-A05, pre-usuarios)
            </label>
            <input
              id="snap-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="nivelacion-A05"
              className="w-full bg-[#1F2433] border border-[#3D4862] px-2.5 py-1.5 text-[#E9EFF7] focus:border-[#3FB892] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="snap-desc" className="block text-[#CFD9E8] mb-1">
              Descripción
            </label>
            <input
              id="snap-desc"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Nota del estado guardado"
              className="w-full bg-[#1F2433] border border-[#3D4862] px-2.5 py-1.5 text-[#E9EFF7] focus:border-[#3FB892] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={!name.trim()}
            className="pixel-btn inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#3FB892] text-[#171923] font-pixel text-[11px] disabled:opacity-40 cursor-pointer"
          >
            <Camera className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Guardar instantánea</span>
          </button>
        </form>

        {notice && (
          <div className="p-2.5 bg-[#2A6B5C]/25 border border-[#3FB892] text-[#E9EFF7] text-[11.5px]">
            {notice}
          </div>
        )}

        {/* Saved snapshots list */}
        <div className="space-y-2">
          <div className="font-pixel text-[11px] text-[#A4B4CC]">
            Instantáneas disponibles ({snapshots.length})
          </div>
          <div className="divide-y divide-[#2B3347] border border-[#3D4862] bg-[#171923]">
            {snapshots.map((snap) => (
              <div key={snap.id} className="p-3 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-pixel text-[11px] text-[#E9EFF7]">
                    {snap.name}
                  </span>
                  <span className="text-[10.5px] text-[#798AA8]">
                    {snap.createdAt}
                  </span>
                </div>
                <p className="text-[11px] text-[#A4B4CC]">{snap.description}</p>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      onRestoreSnapshot(snap);
                      setNotice(`Instantánea "${snap.name}" restaurada.`);
                    }}
                    className="pixel-btn inline-flex items-center gap-1 px-2.5 py-1 bg-[#2B3347] hover:bg-[#3FB892] hover:text-[#171923] text-[#E9EFF7] text-[10.5px] font-pixel cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" aria-hidden="true" />
                    <span>Restaurar</span>
                  </button>
                  {snap.name !== 'A03-importada' && (
                    <button
                      type="button"
                      onClick={() => onDeleteSnapshot(snap.id)}
                      aria-label={`Eliminar instantánea ${snap.name}`}
                      className="p-1 text-[#798AA8] hover:text-[#E85656] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
