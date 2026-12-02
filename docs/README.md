# Documentación de Planificación — GRV Framework

Bienvenido a la documentación técnica y de planificación de **GRV Framework**, un framework full-stack **agnóstico de runtime y plataforma** con la ergonomía de Laravel, construido sobre **Web Standards**, **Hono**, **Vite** y **React 19 (SSR + protocolo Inertia)**.

Siguiendo un enfoque de adaptadores instalables desde el CLI (estilo **vinext**), el núcleo del framework no está acoplado a ningún proveedor cloud: puedes ejecutarlo en **Node.js / Docker** por defecto o instalar el soporte completo de **Cloudflare Workers** (D1, KV, R2, Queues, Cron) eligiendo la plataforma al crear el proyecto (`pnpm create grv my-app --platform=cloudflare`) o añadiéndola después (`grv adapter add cloudflare`).

Esta carpeta consolida el análisis técnico de la [propuesta original](../propuesta_framework_edge_laravel.md), la arquitectura agnóstica + adaptadores, la hoja de ruta por fases y el backlog ejecutable de tareas.

---

## Mapa de Documentación

| Documento | Propósito |
| :--- | :--- |
| [01-analisis-propuesta.md](./01-analisis-propuesta.md) | Análisis técnico profundo: fortalezas, riesgos, evolución hacia arquitectura agnóstica estilo `vinext` y Decisiones de Arquitectura (ADRs). |
| [02-arquitectura-y-paquetes.md](./02-arquitectura-y-paquetes.md) | Diseño del monorepo (`pnpm` + `Turborepo`), contrato `GrvAdapter`, grafo de dependencias entre `@grv/*` y estructura canónica de un proyecto usuario. |
| [03-hoja-de-ruta.md](./03-hoja-de-ruta.md) | Hoja de ruta completa desde Fase 0 hasta lanzamiento v1.0, alineada con los 4 hitos del MVP, entregables y criterios de salida. |
| [tasks/README.md](./tasks/README.md) | Índice maestro del backlog de tareas, convenciones de IDs/prioridades y ruta crítica para el MVP. |

---

## Backlog por Fase

- [Fase 0 — Fundaciones y Monorepo](./tasks/fase-0-fundaciones.md)
- [Fase 1 — Core Agnóstico, HTTP, Primitivas y Contrato de Adaptadores](./tasks/fase-1-core-y-http.md)
- [Fase 2 — ORM Eloquent Tipado, Drivers y Migraciones](./tasks/fase-2-orm-eloquent.md)
- [Fase 3 — React 19 SSR Agnóstico, Protocolo Inertia y Server Actions](./tasks/fase-3-react-ssr-inertia.md)
- [Fase 4 — Autenticación, Sesiones y RBAC/Policies](./tasks/fase-4-auth-y-rbac.md)
- [Fase 5 — Baterías Incluidas (Contratos Core + Drivers Node & Cloudflare)](./tasks/fase-5-baterias-edge.md)
- [Fase 6 — Realtime, Broadcasting y Live Actions](./tasks/fase-6-realtime-y-live.md)
- [Fase 7 — Testing, CLI `grv`, Selector de Plataforma (`--platform`), Manifiesto AI-Native y Release](./tasks/fase-7-cli-testing-release.md)

---

## Resumen Ejecutivo del Alcance

- **Paquetes núcleo:** `@grv/core`, `@grv/orm`, `@grv/react`, `@grv/cli`, `@grv/testing`, `create-grv`.
- **Paquetes de adaptadores de plataforma:** `@grv/adapter-node` (estándar Node.js / Docker) y `@grv/adapter-cloudflare` (Cloudflare Workers + D1/KV/R2/Queues/Cron), extensibles a Bun, Deno o Vercel sin tocar código de negocio.
- **Principios rectores:**
  1. *100% Laravel Way*: Active Record (`User.where(...)`) y Facades tipadas sin pasar `ctx.env` manualmente.
  2. *Agnóstico y Web-Standard First*: `Request`/`Response`, `fetch`, Web Crypto API y `AsyncLocalStorage` (compatible con Node LTS `v26.14.0`+, Bun, Deno y Cloudflare Workers con `nodejs_compat`).
  3. *Plataforma como decisión de CLI (estilo `vinext`)*: la infraestructura se conecta mediante adaptadores enchufables (`--platform=node` o `--platform=cloudflare`), manteniendo idéntica toda la lógica de negocio.
  4. *AI-Native y Cero Magia Insegura*: `1 Route = 1 Handler`, `Actions` atómicas, única fuente de verdad (`col`), tipado estricto anti-N+1 y manifiesto `.grv/manifest.json`.
- **Fuera de alcance explícito:** Servidor WebSocket compatible con Pusher sobre Cloudflare Durable Objects (proyecto independiente del ecosistema *Groove*; GRV solo provee el cliente/driver de Broadcasting).

---

## Cómo usar esta documentación

1. **Antes de codificar:** revisar [01-analisis-propuesta.md](./01-analisis-propuesta.md) y los ADRs (especialmente **ADR-07** sobre la arquitectura agnóstica estilo `vinext`).
2. **Para entender contratos y límites entre paquetes:** consultar [02-arquitectura-y-paquetes.md](./02-arquitectura-y-paquetes.md).
3. **Para planificar sprints o entregas:** seguir [03-hoja-de-ruta.md](./03-hoja-de-ruta.md).
4. **Para ejecutar día a día (humanos o agentes de IA):** tomar tareas atómicas desde `docs/tasks/` respetando dependencias por ID (ej. `F1-01`).
