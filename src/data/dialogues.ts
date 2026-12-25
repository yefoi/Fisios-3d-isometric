import { DialogueCharacterId, RoomId, VirtualState } from '../types/game';
import { getMissionSummary } from '../engine/missions';

export interface DialogueOption {
  id: string;
  label: string;
}

export interface DialogueQuestion {
  id: string;
  prompt: string;
  options: DialogueOption[];
  correctOptionId: string;
  explanation: string;
}

export interface ReviewDialogueDef {
  id: 'lucia-intro' | 'lucia-recepcion' | 'elena-almacen' | 'marta-consultas';
  character: DialogueCharacterId;
  speakerName: string;
  speakerRole: string;
  room: RoomId;
  act: 1 | 2 | 3;
  title: string;
  teaser: string;
  intro: string;
  unlockSummary: string;
  /** Narrative briefing dialogues have 0 quiz questions and don't affect the 25-pt rubric */
  isBriefing?: boolean;
  isUnlocked: (state: VirtualState) => boolean;
  questions: DialogueQuestion[];
}

export const LUCIA_INTRO_DIALOGUE: ReviewDialogueDef = {
  id: 'lucia-intro',
  character: 'lucia',
  speakerName: 'Lucía Fernández',
  speakerRole: 'Recepción · Turno mañana',
  room: 'recepcion',
  act: 1,
  title: 'Contexto en Recepción · Cuenta compartida y bajas',
  teaser: 'Lucía quiere explicarte cómo trabajan ahora en el mostrador',
  intro:
    '«¡Hola! Qué bien que vengas a auditar la clínica. Aquí en Recepción Pablo y yo usamos la misma cuenta "recepcion" con la clave pegada al monitor para no bloquearnos al cambiar de turno. Ahora Pablo causa baja temporal y me preocupa que cualquiera pueda entrar o que perdamos sus citas si borramos todo de golpe. Cuando crees nuestras cuentas individuales y tramites su baja, pásate de nuevo para repasar el procedimiento.»',
  unlockSummary: 'Disponible desde el inicio del Acto 1 en Recepción.',
  isBriefing: true,
  isUnlocked: (state) => {
    const sum = getMissionSummary(state);
    return !sum.completedIds.has('a1-6-offboard-pablo');
  },
  questions: [],
};

export const REVIEW_DIALOGUES: ReviewDialogueDef[] = [
  {
    id: 'lucia-recepcion',
    character: 'lucia',
    speakerName: 'Lucía Fernández',
    speakerRole: 'Recepción · Turno mañana',
    room: 'recepcion',
    act: 1,
    title: 'Repaso Acto 1 · Cuentas, permisos y altas seguras',
    teaser: 'Lucía quiere validar 3 criterios tras gestionar las cuentas y la baja de Pablo',
    intro:
      '«¡Menudo cambio en Recepción! Ya tenemos cuenta nominal, carpeta /srv/recepcion aislada y la baja de Pablo gestionada. Antes de cerrar el Acto 1, ayúdame a fijar tres criterios técnicos para el protocolo del mostrador.»',
    unlockSummary:
      'Se desbloquea al completar la baja segura de Pablo (misión a1-6-offboard-pablo).',
    isUnlocked: (state) => {
      const sum = getMissionSummary(state);
      return sum.completedIds.has('a1-6-offboard-pablo');
    },
    questions: [
      {
        id: 'lucia-q1-lock',
        prompt:
          '1. Al tramitar la baja de Pablo, ¿por qué conviene bloquear la cuenta (usermod -L) antes de eliminarla (deluser)?',
        options: [
          {
            id: 'a',
            label:
              'Porque deluser exige bloquear primero la contraseña en /etc/shadow y, si no se hace, mantiene abiertas sus sesiones previas.',
          },
          {
            id: 'b',
            label:
              'Para impedir nuevos accesos al instante y revisar o reasignar sus ficheros con trazabilidad antes de borrarla.',
          },
          {
            id: 'c',
            label:
              'Porque al bloquear la cuenta Linux pasa sus ficheros a solo lectura y revoca automáticamente sus grupos compartidos.',
          },
        ],
        correctOptionId: 'b',
        explanation:
          'Bloquear primero impide cualquier acceso inmediato sin destruir metadatos ni archivos, permitiendo auditar y reasignar propiedad antes de ejecutar la baja definitiva.',
      },
      {
        id: 'lucia-q2-777',
        prompt:
          '2. Si una compañera no puede abrir una carpeta clínica, ¿por qué NO debemos resolverlo con chmod 777?',
        options: [
          {
            id: 'a',
            label:
              'Porque abre lectura, escritura y acceso a cualquier usuario o proceso local, rompiendo el mínimo privilegio.',
          },
          {
            id: 'b',
            label:
              'Porque el modo 777 anula las cuotas de disco del grupo recepcion y borra el propietario original de cada fichero.',
          },
          {
            id: 'c',
            label:
              'Porque marca todos los documentos como ejecutables del sistema para cualquier miembro del grupo local.',
          },
        ],
        correctOptionId: 'a',
        explanation:
          'Con 777 cualquier cuenta o proceso comprometido puede leer, modificar o borrar ficheros clínicos. La corrección adecuada es ajustar grupo y permisos mínimos (750 o 770).',
      },
      {
        id: 'lucia-q3-expired',
        prompt:
          '3. Al dar de alta a Sara con contraseña inicial caducada (passwd -e), ¿cuál es el orden y canal seguro para entregársela?',
        options: [
          {
            id: 'a',
            label:
              'Guardarla en /home/sara con permiso 600 para que solo su cuenta pueda leerla y borrar el fichero tras su primer acceso.',
          },
          {
            id: 'b',
            label:
              'Asignarle una clave inicial conocida por Administración y programar un aviso a los 30 días para que la cambie al entrar.',
          },
          {
            id: 'c',
            label:
              'Entregarla en persona o por canal privado fuera del servidor para que el sistema le obligue a cambiarla al entrar.',
          },
        ],
        correctOptionId: 'c',
        explanation:
          'No se almacenan credenciales en ficheros del servidor ni se mantienen claves conocidas por terceros. La entrega fuera de banda junto con passwd -e asegura que solo Sara conozca su clave definitiva.',
      },
    ],
  },
  {
    id: 'elena-almacen',
    character: 'elena',
    speakerName: 'Elena Castro',
    speakerRole: 'Administración · Teletrabajo',
    room: 'almacen',
    act: 2,
    title: 'Repaso Acto 2 · Superficie expuesta y servicios',
    teaser: 'Elena tiene 2 dudas técnicas sobre nmap y la agenda web',
    intro:
      '«Estuve revisando contigo los puertos abiertos de srv-fisios. Antes de plantear el acceso remoto de los viernes, quiero validar qué implican los resultados de nmap.»',
    unlockSummary:
      'Se desbloquea al investigar los logs o los servicios/puertos en el Acto 2.',
    isUnlocked: (state) => {
      const sum = getMissionSummary(state);
      return (
        sum.completedIds.has('a2-3-auth-log') ||
        sum.completedIds.has('a2-4-network-4486') ||
        sum.completedIds.has('a2-5-ssh-nmap') ||
        sum.currentAct >= 3
      );
    },
    questions: [
      {
        id: 'elena-q1-nmap-sv',
        prompt:
          '1. ¿Qué riesgo concreto abre que nmap -sV revele la versión exacta de OpenSSH expuesta en el puerto 22?',
        options: [
          {
            id: 'a',
            label:
              'Expone la clave pública del servidor SSH y permite descifrar las sesiones antiguas que quedaron guardadas en el registro.',
          },
          {
            id: 'b',
            label:
              'Permite cruzar la versión exacta con vulnerabilidades públicas (CVEs) y lanzar exploits dirigidos con mínimo ruido.',
          },
          {
            id: 'c',
            label:
              'Ningún riesgo si las claves son largas, pues el banner es informativo y no facilita ataques contra el servicio.',
          },
        ],
        correctOptionId: 'b',
        explanation:
          'Conocer producto, versión y distribución acorta la fase de reconocimiento del atacante para buscar CVEs aplicables. Por eso cerramos servicios innecesarios y mantenemos los activos actualizados.',
      },
      {
        id: 'elena-q2-simplehttp',
        prompt:
          '2. El puerto 4486 ejecuta Python SimpleHTTPServer (http.server). ¿Por qué NO es válido para una agenda clínica en producción?',
        options: [
          {
            id: 'a',
            label:
              'Porque no ofrece TLS/HTTPS, autenticación ni concurrencia segura; solo está pensado para pruebas locales.',
          },
          {
            id: 'b',
            label:
              'Porque al escuchar en un puerto alto como el 4486 los navegadores bloquean el envío de formularios desde la red.',
          },
          {
            id: 'c',
            label:
              'Porque solo atiende peticiones IPv4 sin caché en disco y exige reiniciar el proceso al registrar cada cita nueva.',
          },
        ],
        correctOptionId: 'a',
        explanation:
          'El módulo http.server de Python advierte explícitamente que no debe usarse en producción: no cifra tráfico, no implementa controles de acceso ni protege frente a abusos o concurrencia real.',
      },
    ],
  },
  {
    id: 'marta-consultas',
    character: 'marta',
    speakerName: 'Marta Domínguez',
    speakerRole: 'Directora · Clínica Fisios',
    room: 'consultas',
    act: 3,
    title: 'Repaso Acto 3 · El pendrive de historias clínicas',
    teaser: 'Marta consulta cómo proteger el USB si sale de la clínica',
    intro:
      '«Me llevo los viernes las historias clínicas en este USB por si pasa algo en la clínica. Dime con criterio técnico qué lo protege de verdad si se me cae en el autobús.»',
    unlockSummary:
      'Se desbloquea al entrar en el Acto 3 o al completar el Bloque 3 del Presupuesto.',
    isUnlocked: (state) => {
      const sum = getMissionSummary(state);
      return sum.currentAct >= 3 || Boolean(state.budgetQuiz.section3Solved);
    },
    questions: [
      {
        id: 'marta-q1-fat32',
        prompt:
          '1. Si el USB con historias clínicas sale de la clínica formateado en FAT32, ¿lo protegen los permisos de archivos?',
        options: [
          {
            id: 'a',
            label:
              'Sí en parte: al copiarlos desde Linux con chmod 640, otro Linux respeta el bloqueo aunque Windows lo omita.',
          },
          {
            id: 'b',
            label:
              'No: FAT32 no guarda permisos de usuario ni ACLs; cualquiera que conecte el USB en otro equipo podrá leerlo todo.',
          },
          {
            id: 'c',
            label:
              'Solo si se marcan como ocultos y de solo lectura, lo que impide abrirlos desde cuentas sin privilegios locales.',
          },
        ],
        correctOptionId: 'b',
        explanation:
          'FAT32 carece de soporte nativo de permisos POSIX/NTFS. Un archivo copiado ahí queda completamente legible para cualquiera que encuentre el pendrive.',
      },
      {
        id: 'marta-q2-ext4',
        prompt:
          '2. ¿Y si formateáramos ese mismo USB en ext4 y pusiéramos los ficheros en modo 600 solo para Marta?',
        options: [
          {
            id: 'a',
            label:
              'Tampoco protege fuera: quien tenga acceso físico al USB puede montarlo como root en su equipo y leer todo.',
          },
          {
            id: 'b',
            label:
              'Sí protege ante terceros, porque ext4 vincula los ficheros al UID de Marta y bloquea la lectura en otros equipos.',
          },
          {
            id: 'c',
            label:
              'Protege los datos al desmontarlo bien, pues el modo 600 impide montar la partición sin contraseña.',
          },
        ],
        correctOptionId: 'a',
        explanation:
          'Los permisos del sistema de archivos solo los aplica un sistema operativo que tú controlas. Con acceso físico al medio extraíble, un atacante con privilegios en su máquina lee ext4 sin obstáculo.',
      },
      {
        id: 'marta-q3-encryption',
        prompt:
          '3. Entonces, ¿qué medida técnica protege realmente las historias clínicas si un soporte o copia sale de la clínica?',
        options: [
          {
            id: 'a',
            label:
              'Formatear el USB en NTFS restringido a la cuenta de Marta y desactivar el automontaje en el portátil.',
          },
          {
            id: 'b',
            label:
              'Comprimir los historiales con un nombre genérico y ocultar la carpeta bajo un usuario sin inicio de sesión.',
          },
          {
            id: 'c',
            label:
              'Aplicar cifrado fuerte en reposo (LUKS/BitLocker o copia cifrada), idealmente con copias diarias automáticas.',
          },
        ],
        correctOptionId: 'c',
        explanation:
          'Solo el cifrado fuerte protege la confidencialidad frente a pérdida o robo físico (y además exige cumplir RGPD para datos de salud). Las copias diarias cifradas eliminan además el riesgo del USB manual semanal.',
      },
    ],
  },
];

/**
 * Fisher-Yates shuffle returning a new array without mutating input.
 * Accepts an optional PRNG for deterministic unit tests.
 */
export function shuffleDialogueOptions<T>(
  options: readonly T[],
  rng: () => number = Math.random
): T[] {
  const copy = [...options];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function getDialogueById(id: string): ReviewDialogueDef | undefined {
  if (id === LUCIA_INTRO_DIALOGUE.id) return LUCIA_INTRO_DIALOGUE;
  return REVIEW_DIALOGUES.find((d) => d.id === id);
}

export function getDialogueStats(state: VirtualState): {
  correctAnswers: number;
  totalQuestions: number;
  completedDialogues: number;
  totalDialogues: number;
} {
  let correctAnswers = 0;
  let totalQuestions = 0;
  let completedDialogues = 0;

  for (const d of REVIEW_DIALOGUES) {
    totalQuestions += d.questions.length;
    const prog = state.dialogueProgress?.[d.id];
    if (prog) {
      correctAnswers += prog.correctCount;
      if (prog.completed) completedDialogues++;
    }
  }

  return {
    correctAnswers,
    totalQuestions,
    completedDialogues,
    totalDialogues: REVIEW_DIALOGUES.length,
  };
}

export interface AuditIndexBreakdown {
  total: number;
  missionPts: number;
  missionMax: 55;
  findingPts: number;
  findingMax: 20;
  dialoguePts: number;
  dialogueMax: 25;
}

/**
 * Returns the exact breakdown of the 0-100 Índice de Auditoría:
 * - Campaign required missions (55 pts)
 * - Dossier findings audited/fixed (20 pts)
 * - Technical review dialogues correct answers (25 pts)
 */
export function computeAuditIndexBreakdown(
  state: VirtualState
): AuditIndexBreakdown {
  const missionSummary = getMissionSummary(state);
  const rawMission =
    missionSummary.requiredTotal > 0
      ? (missionSummary.requiredDone / missionSummary.requiredTotal) * 55
      : 0;

  const totalFindings = state.findings.length || 14;
  const findingScore = state.findings.reduce((acc, f) => {
    if (f.status === 'corregido') return acc + 1;
    if (f.status === 'auditado') return acc + 0.65;
    return acc;
  }, 0);
  const rawFinding = (findingScore / totalFindings) * 20;

  const dStats = getDialogueStats(state);
  const rawDialogue =
    dStats.totalQuestions > 0
      ? (dStats.correctAnswers / dStats.totalQuestions) * 25
      : 0;

  return {
    total: Math.min(100, Math.round(rawMission + rawFinding + rawDialogue)),
    missionPts: Math.round(rawMission),
    missionMax: 55,
    findingPts: Math.round(rawFinding),
    findingMax: 20,
    dialoguePts: Math.round(rawDialogue),
    dialogueMax: 25,
  };
}

export function computeAuditIndex(state: VirtualState): number {
  return computeAuditIndexBreakdown(state).total;
}

export function getPendingRoomDialogue(
  state: VirtualState,
  room: RoomId
): ReviewDialogueDef | null {
  // Check Lucía's pre-account-creation briefing first in Recepción
  if (
    room === LUCIA_INTRO_DIALOGUE.room &&
    LUCIA_INTRO_DIALOGUE.isUnlocked(state) &&
    !state.dialogueProgress?.[LUCIA_INTRO_DIALOGUE.id]?.completed
  ) {
    return LUCIA_INTRO_DIALOGUE;
  }

  for (const d of REVIEW_DIALOGUES) {
    if (d.room !== room) continue;
    const prog = state.dialogueProgress?.[d.id];
    if (d.isUnlocked(state) && !prog?.completed) {
      return d;
    }
  }
  return null;
}

/**
 * Finds the best dialogue to open when clicking an NPC sprite directly on the map.
 */
export function getDialogueForNpc(
  state: VirtualState,
  character: DialogueCharacterId
): { dialogue: ReviewDialogueDef | null; lockedMessage?: string } {
  if (character === 'lucia') {
    const review = REVIEW_DIALOGUES.find((d) => d.id === 'lucia-recepcion')!;
    if (review.isUnlocked(state)) return { dialogue: review };
    return { dialogue: LUCIA_INTRO_DIALOGUE };
  }
  if (character === 'elena') {
    const review = REVIEW_DIALOGUES.find((d) => d.id === 'elena-almacen')!;
    if (review.isUnlocked(state)) return { dialogue: review };
    return {
      dialogue: null,
      lockedMessage:
        'Elena: «Estoy revisando los horarios de teletrabajo de los viernes. Cuando investigues los logs o puertos en el Acto 2, hablamos sobre acceso remoto y nmap.»',
    };
  }
  if (character === 'marta') {
    const review = REVIEW_DIALOGUES.find((d) => d.id === 'marta-consultas')!;
    if (review.isUnlocked(state)) return { dialogue: review };
    return {
      dialogue: null,
      lockedMessage:
        'Marta: «Necesito proteger las historias clínicas con nuestros 700 € anuales. En cuanto llegues al Acto 3 o termines el Bloque 3 del Presupuesto, revisamos el USB juntos.»',
    };
  }
  return { dialogue: null };
}
