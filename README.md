# FISIOS · Auditoría N0

Videojuego educativo de auditoría de ciberseguridad en **2.5D isométrico pixel art** ambientado en una clínica de fisioterapia real (**Clínica Fisios**). Combina inspección física de salas, un emulador de terminal Linux con permisos POSIX reales (**V1-Terminal**), diálogos técnicos con el personal, simulador de presupuesto y generación de informe final de auditoría.

---

## Objetivos de aprendizaje

La campaña se organiza en **3 actos progresivos** (con modo **Práctica** con pistas graduadas y modo **Examen** sin pistas y con justificación obligatoria) más un reto post-campaña estilo *OverTheWire Bandit*:

1. **Acto 1 · Bastionado, permisos POSIX y cuentas locales**
   - Cambio seguro de contraseñas (`passwd`), verificación con `su -` y gestión de instantáneas con evidencia verificada.
   - Creación de jerarquías de directorios, detección de permisos inseguros (`777`) y aplicación de mínimo privilegio (`750`, `640`, `770`).
   - Gestión de grupos y usuarios (`addgroup`, `groupadd`, `adduser`, `useradd`, `usermod`, `deluser`, `userdel`, `passwd -e`), cuentas huérfanas y bloqueo previo al borrado.
2. **Acto 2 · Servicios `systemd`, registros y auditoría de red**
   - Control de servicios (`systemctl`), análisis de eventos de autenticación en `journalctl` y `auth.log` mediante tuberías (`grep`, `wc`, `sort`, `uniq`, `cut`).
   - Diagnóstico de red (`ip`, `ping`, `ss -tlnp`) y escaneo de puertos/versiones con `nmap` (`-p-`, `-sV`), identificando servicios expuestos y riesgos de huella de versiones.
3. **Acto 3 · Seguridad física, continuidad y presupuesto**
   - Auditoría presencial de las 5 salas de la clínica (*Almacén*, *Recepción*, *Sala de espera*, *Consultas* y *Despacho*): termo junto al rack, ausencia de SAI, toma RJ45 abierta en zona pública, credenciales en post-it, ventana abierta, segmentación Wi-Fi y protección de copias/USB.
   - Simulador económico con **700 €** de presupuesto: cálculo de impacto de paradas y priorización de controles críticos.
   - Diálogos de criterio técnico con Marta (directora), Lucía (recepción) y Elena (administración) e **Informe de Auditoría final** exportable en Markdown, texto plano o impresión/PDF.
4. **Post-campaña · Reto Local (Bandit N0)**
   - Niveles prácticos sobre ficheros con espacios, ficheros ocultos, búsqueda por tamaño/tipo y lectura de banderas locales en la terminal.

---

## Controles e interfaz

- **Navegación de salas:** Haz clic en las pestañas inferiores o pulsa las teclas **`1`–`5`** para cambiar entre *Almacén*, *Recepción*, *Sala de espera*, *Consultas* y *Despacho*.
- **Inspección 2.5D:** Haz clic sobre objetos (marcados con insignias de estado) o sobre los personajes animados (Marta, Lucía, Elena, pacientes). Usa la rueda del ratón o los botones **`+` / `-` / `Reset`** para hacer zoom y arrastra para desplazar la cámara.
- **Paneles de trabajo (barra superior):**
  - **V1-Terminal:** Consola Linux interactiva con soporte de **Vista Dividida (Split View)**, autocompletado seguro con **`Tab`**, historial con **`↑` / `↓`** y editor integrado `nano`.
  - **Dossier:** Seguimiento de los 14 hallazgos de la clínica, cuestionario forense de `auth.log` y salto directo («Ir») al objeto en su sala.
  - **Presupuesto:** Simulador de pérdidas por parada e inversión óptima de 700 €.
  - **Instantáneas:** Guardado y restauración de estados de la máquina virtual con verificación automática de evidencia.
  - **Informe:** Resumen evaluable con Índice de Auditoría (0–100), nota, riesgos pendientes y exportación.
- **Atajos rápidos:** **`Esc`** cierra la tarjeta, diálogo o panel activo; control de volumen/silencio chiptune y tamaño de texto (`A / A+`) en la barra superior.

---

## Comandos soportados en V1-Terminal

- **Sistema de archivos y permisos:** `pwd`, `cd`, `ls`, `stat`, `find`, `mkdir`, `touch`, `cp`, `mv`, `rm`, `cat`, `head`, `tail`, `less`, `nano`, `echo`, `chmod`, `chown`, `lsblk`, `df`, `sha256sum`.
- **Texto y tuberías (`|`, `>`, `>>`, `&&`, `;`):** `grep`, `wc`, `sort`, `uniq`, `cut`.
- **Usuarios, grupos y elevación:** `whoami`, `hostname`, `id`, `groups`, `addgroup`, `groupadd`, `delgroup`, `adduser`, `useradd`, `usermod`, `deluser`, `userdel`, `passwd` (incluyendo caducidad `-e` con cambio obligatorio en `su`), `su`, `sudo`, `exit`.
- **Servicios, procesos y registros:** `systemctl`, `journalctl`, `ps`, `history`, `shutdown`.
- **Red y reconocimiento:** `ip`, `ping`, `ss`, `nmap`, `nc`, `curl`.
- **Ayuda y sesión:** `help`, `man <comando>`, `clear`, `nivel`.

---

## Instalación y desarrollo

Requisitos: **Node.js 20+** y **npm**.

```bash
# Instalar dependencias
npm install

# Arrancar servidor de desarrollo (puerto 3000)
npm run dev

# Ejecutar la suite completa de pruebas unitarias
npm test

# Comprobar tipos con TypeScript
npm run lint

# Generar compilación de producción
npm run build
```

---

## Estructura del proyecto

- `src/engine/commands/` — Emulador modular de comandos Linux (`fs`, `text`, `users`, `systemd`, `network`, `help`, `autocomplete`).
- `src/engine/` — Estado virtual POSIX, misiones, pistas graduadas, incidentes dinámicos, informe de auditoría y tests (`engine.test.ts`).
- `src/game/iso/` — Motor de renderizado 2.5D isométrico pixel art por capas (primitivas, actores/hit-testing y salas).
- `src/components/` — Interfaz de juego, V1-Terminal, Dossier, Presupuesto, Instantáneas, Diálogos, Informe y `ErrorBoundary`.
- `src/data/` — Datos iniciales de la clínica, parámetros económicos (`ECONOMICS_PARAMS`), diálogos de repaso y reto Bandit local.
