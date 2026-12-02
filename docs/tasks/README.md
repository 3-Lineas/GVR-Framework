# Backlog Maestro de Tareas — GRV Framework

Este directorio contiene las tareas accionables del proyecto organizadas por fase, diseñadas bajo una **arquitectura agnóstica de plataforma** donde el soporte para Node.js/Docker (`@grv/adapter-node`) o Cloudflare Workers (`@grv/adapter-cloudflare`) se conecta mediante adaptadores seleccionables desde el CLI (estilo `vinext`).

---

## Convenciones

### Prioridades
- **`P0` (Crítico MVP):** indispensable para cerrar los 4 hitos del MVP (incluyendo selector de plataforma `--platform=node|cloudflare`).
- **`P1` (Importante MVP):** completa la experiencia "Laravel Way" del MVP y paridad entre adaptadores.
- **`P2` (v1.0 / Extensión):** capacidades completas del ecosistema (stdlib extendida, realtime avanzado, drivers opcionales).

### Formato de IDs
- `F0-xx`: Fase 0 — Fundaciones y Monorepo
- `F1-xx`: Fase 1 — `@grv/core` Agnóstico + Contrato `GrvAdapter` + Adaptadores HTTP Base
- `F2-xx`: Fase 2 — `@grv/orm` (ORM Eloquent Multi-Driver y Migraciones)
- `F3-xx`: Fase 3 — `@grv/react` (React 19 SSR Agnóstico, Inertia, Rutas Tipadas y Server Actions)
- `F4-xx`: Fase 4 — Autenticación, Sesiones y RBAC/Policies
- `F5-xx`: Fase 5 — Baterías Incluidas (Contratos Core + Drivers Node & Cloudflare)
- `F6-xx`: Fase 6 — Realtime, Broadcasting y Live Actions
- `F7-xx`: Fase 7 — Testing Suite, CLI `grv`, Selector `--platform`, Manifiesto AI-Native y Release

---

## Resumen por Fase

| Fase | Archivo | Enfoque principal | Corte |
| :--- | :--- | :--- | :--- |
| **Fase 0** | [fase-0-fundaciones.md](./fase-0-fundaciones.md) | Monorepo `pnpm` + Turborepo, paquetes núcleo + `adapter-node` + `adapter-cloudflare`, Vitest multi-runtime, CI | MVP (M1) |
| **Fase 1** | [fase-1-core-y-http.md](./fase-1-core-y-http.md) | `RequestContext`, `createApp()`, contrato `GrvAdapter`, adaptadores HTTP Node/CF, Hono, `Route`, Handlers, Actions, Pipelines, `col`, Session, CSRF | MVP (M1) |
| **Fase 2** | [fase-2-orm-eloquent.md](./fase-2-orm-eloquent.md) | `DatabaseDriver` (Memory, SQLite/Postgres Node, D1/Hyperdrive CF), `QueryBuilder<T>`, `Model`, Relaciones, Migraciones | MVP (M2) |
| **Fase 3** | [fase-3-react-ssr-inertia.md](./fase-3-react-ssr-inertia.md) | React 19 SSR agnóstico, integración Vite Node & `@cloudflare/vite-plugin`, Inertia, `ShareProps`, `defer`, rutas tipadas, `ServerAction` | MVP (M3) |
| **Fase 4** | [fase-4-auth-y-rbac.md](./fase-4-auth-y-rbac.md) | `Crypt`, `Hash` (Web Crypto), `Auth` (web/api), `definePermissions`, cache de permisos vía `CacheDriver`, `Policy`, `Gate`, `<Can>` | MVP (M4) |
| **Fase 5** | [fase-5-baterias-edge.md](./fase-5-baterias-edge.md) | Contratos Core + drivers en memoria, Node y Cloudflare para `Cache`, `Storage`, `Queue`, `Schedule`, `Mail` (MVP) + Stdlib v1.0 | MVP (M4) + v1.0 |
| **Fase 6** | [fase-6-realtime-y-live.md](./fase-6-realtime-y-live.md) | `Broadcast`, `routes/channels.ts`, `useEcho`, `usePresence`, `LiveAction`, `useLiveAction` | v1.0 |
| **Fase 7** | [fase-7-cli-testing-release.md](./fase-7-cli-testing-release.md) | `@grv/testing`, `@grv/cli` (`dev/build/deploy/migrate/make:*/route:list/inspect/adapter add`), `create-grv --platform=node\|cloudflare`, `templates/default`, npm release | MVP (M4) + v1.0 |

---

## Sugerencia de Ruta Crítica para el Primer MVP Funcional

1. Completar **Fase 0** (`F0-01` a `F0-07`).
2. Completar **Fase 1** (`F1-01` a `F1-13`).
3. Completar **Fase 2** (`F2-01` a `F2-12`).
4. Completar **Fase 3** (`F3-01` a `F3-11`).
5. Completar **Fase 4** (`F4-01` a `F4-09`).
6. Completar el **Bloque 5A** de Fase 5 (`F5-01` a `F5-06`).
7. Completar el núcleo de **Fase 7** (`F7-01` a `F7-11`: testing, CLI, `grv adapter add cloudflare`, `create-grv --platform=...`, `templates/default`, `.grv/manifest.json`).
8. Continuar con **Bloque 5B**, **Fase 6** y el cierre/publicación (`F7-12`) hacia v1.0.
