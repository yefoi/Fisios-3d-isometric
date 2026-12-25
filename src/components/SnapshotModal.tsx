import { useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Circle,
  RotateCcw,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { buildSnapshotEvidence } from '../engine/missions';
import {
  SnapshotEvidenceCondition,
  SnapshotRecord,
  VirtualState,
} from '../types/game';

interface SnapshotModalProps {
  state: VirtualState;
  snapshots: SnapshotRecord[];
  sudoBroken: boolean;
  onCreateSnapshot: (
    name: string,
    description: string,
    evidence?: {
      missionId?: string;
      evidenceConditions?: SnapshotEvidenceCondition[];
      verifyMission1?: boolean;
    }
  ) => void;
  onRestoreSnapshot: (snap: SnapshotRecord) => void;
  onDeleteSnapshot: (id: string) => void;
  onClose: () => void;
}

export default function SnapshotModal({
  state,
  snapshots,
  sudoBroken,
  onCreateSnapshot,
  onRestoreSnapshot,
  onDeleteSnapshot,
  onClose,
}: SnapshotModalProps) {
  const evidence = buildSnapshotEvidence(state);
  const [name, setName] = useState(evidence.suggestedName);
  const [description, setDescription] = useState(evidence.suggestedDescription);
  const [notice, setNotice] = useState<{
    text: string;
    conditions?: SnapshotEvidenceCondition[];
  } | null>(null);

  const handleSaveEvidence = () => {
    const snapName = name.trim() || evidence.suggestedName;
    const snapDesc = description.trim() || evidence.suggestedDescription;
    onCreateSnapshot(snapName, snapDesc, {
      missionId: evidence.missionId,
      evidenceConditions: evidence.conditions,
      verifyMission1: evidence.missionId === 'a1-1-sec-kali' || evidence.a1Ready,
    });
    const metCount = evidence.conditions.filter((c) => c.met).length;
    setNotice({
      text: `Evidencia "${snapName}" guardada (${metCount}/${evidence.conditions.length} condiciones verificadas).`,
      conditions: evidence.conditions,
    });
  };

  const handleSaveCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onCreateSnapshot(name.trim(), description.trim(), {
      missionId: evidence.missionId,
      evidenceConditions: evidence.conditions,
      verifyMission1: evidence.a1Ready,
    });
    setNotice({
      text: `Instantánea "${name.trim()}" guardada con verificación de estado.`,
      conditions: evidence.conditions,
    });
    setName('');
    setDescription('');
  };

  const handleRestore = (snap: SnapshotRecord) => {
    onRestoreSnapshot(snap);
    setNotice({
      text: `Instantánea "${snap.name}" restaurada.`,
      conditions: snap.evidenceConditions,
    });
  };

  const metNowCount = evidence.conditions.filter((c) => c.met).length;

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
            Puntos de guardado con evidencia verificada del estado real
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

        {/* Verified Mission Evidence Capture Card */}
        <div
          data-testid="snapshot-evidence-card"
          className="bg-[#171923] border-2 border-[#2A6B5C] p-3 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-pixel text-[10.5px] text-[#3FB892]">
              <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Evidencia de misión activa</span>
            </div>
            <span className="text-[10.5px] text-[#A4B4CC]">
              {metNowCount}/{evidence.conditions.length} cumplidas
            </span>
          </div>

          <div className="text-[11px] text-[#CFD9E8]">
            Misión: <strong className="text-[#E9EFF7]">{evidence.missionTitle}</strong> · Nombre sugerido:{' '}
            <code className="text-[#3FB892]">{evidence.suggestedName}</code>
          </div>

          <ul
            data-testid="snapshot-live-conditions"
            className="space-y-1 text-[11px] bg-[#1F2433] border border-[#2B3347] p-2"
          >
            {evidence.conditions.map((cond) => (
              <li
                key={cond.id}
                className={`flex items-start gap-1.5 ${
                  cond.met ? 'text-[#3FB892]' : 'text-[#A4B4CC]'
                }`}
              >
                {cond.met ? (
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                ) : (
                  <Circle className="w-3.5 h-3.5 text-[#556482] shrink-0 mt-0.5" aria-hidden="true" />
                )}
                <span>{cond.label}</span>
              </li>
            ))}
          </ul>

          <button
            type="button"
            onClick={handleSaveEvidence}
            data-testid="save-mission-evidence-btn"
            className="pixel-btn w-full inline-flex items-center justify-center gap-2 px-3 py-2 bg-[#3FB892] text-[#171923] hover:bg-[#E9EFF7] font-pixel text-[10.5px] cursor-pointer"
          >
            <Camera className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Guardar evidencia de esta misión</span>
          </button>
        </div>

        {/* Custom snapshot form */}
        <form
          onSubmit={handleSaveCustom}
          className="bg-[#171923] border border-[#3D4862] p-3 space-y-2.5"
        >
          <div className="font-pixel text-[10.5px] text-[#A4B4CC]">
            Guardar instantánea personalizada
          </div>
          <div>
            <label htmlFor="snap-name" className="block text-[#CFD9E8] mb-1">
              Nombre (sugerido: {evidence.suggestedName})
            </label>
            <input
              id="snap-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={evidence.suggestedName}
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
            className="pixel-btn inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#2B3347] hover:bg-[#3D4862] text-[#E9EFF7] font-pixel text-[10.5px] disabled:opacity-40 cursor-pointer"
          >
            <Camera className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Guardar instantánea</span>
          </button>
        </form>

        {notice && (
          <div
            data-testid="snapshot-notice"
            className="p-2.5 bg-[#2A6B5C]/25 border border-[#3FB892] text-[#E9EFF7] text-[11px] space-y-1.5"
          >
            <div>{notice.text}</div>
            {notice.conditions && notice.conditions.length > 0 && (
              <ul className="space-y-0.5 text-[10.5px] text-[#CFD9E8] border-t border-[#2A6B5C]/60 pt-1.5">
                {notice.conditions.map((c) => (
                  <li key={c.id} className={c.met ? 'text-[#3FB892]' : 'text-[#A4B4CC]'}>
                    {c.met ? '✓' : '○'} {c.label}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* Saved snapshots list with verified condition summaries */}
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

                {snap.evidenceConditions && snap.evidenceConditions.length > 0 && (
                  <ul className="mt-1 bg-[#1F2433] border border-[#2B3347] px-2 py-1.5 space-y-0.5 text-[10px]">
                    {snap.evidenceConditions.map((c) => (
                      <li
                        key={c.id}
                        className={c.met ? 'text-[#3FB892]' : 'text-[#798AA8]'}
                      >
                        {c.met ? '✓' : '○'} {c.label}
                      </li>
                    ))}
                  </ul>
                )}

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => handleRestore(snap)}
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
