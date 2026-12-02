# Fase 7 — Testing Suite, CLI `grv`, Selector de Plataforma (`--platform`), AI-Native y Release

**Objetivo:** completar `@grv/testing`, construir el CLI `@grv/cli` (`grv`) con arquitectura basada en adaptadores estilo `vinext` (incluyendo **`grv adapter add cloudflare`** y selector **`--platform=node|cloudflare`** en `create-grv`), generar `.grv/manifest.json` para IA, empaquetar `templates/default` agnóstico y publicar en npm.

**Criterio de salida:**
1. `pnpm create grv app-node --platform=node` crea, migra, testea y compila una app Node/Docker limpia **sin** `wrangler.toml` ni dependencias de Cloudflare.
2. `pnpm create grv app-cf --platform=cloudflare` crea, migra, testea y compila una app Cloudflare Workers lista para `grv deploy` con `wrangler.toml` autogenerado.
3. Ejecutar `grv adapter add cloudflare` sobre `app-node` la convierte a Cloudflare Workers sin tocar una sola línea de `app/` ni `routes/`.

---

## Tareas

### - [ ] `F7-01` Consolidar `@grv/testing` completo (`setupTestApp` y Fakes)
- **Prioridad:** `P0`
- **Paquetes:** `@grv/testing`
- **Dependencias:** `F1-13`, `F2-11`, `F4-09`, `F5-06`
- **Descripción:** unificar `setupTestApp({ migrations: true, seed? })` inyectando todos los drivers en memoria (`SqliteMemoryDriver`, `MemorySessionDriver`, `MemoryCache`, `MemoryStorage`, `FakeQueue`, `MemoryMail`, `FakeEvent`, `FakeBroadcast`, `FakeHttp`) más aserciones HTTP e Inertia (`assertOk`, `assertStatus`, `assertRedirect`, `assertInertia`, `assertSessionHas`, `assertValidationErrors`).
- **Criterios de aceptación:**
  - Una suite de 30 tests full-stack corre en < 2 segundos en Vitest sin Docker ni Wrangler, independientemente del adaptador configurado en la app.

### - [ ] `F7-02` Construir arquitectura base de `@grv/cli` (binario `grv`) y cargador de adaptador activo
- **Prioridad:** `P0`
- **Paquetes:** `@grv/cli`
- **Dependencias:** `F0-03`, `F1-02`
- **Descripción:** configurar ejecutable `bin: { "grv": "./dist/bin.js" }`, parser de comandos/flags, salida formateada y resolución dinámica de `grv.config.ts` para detectar el `GrvAdapter` activo y delegar hooks específicos de plataforma.
- **Criterios de aceptación:**
  - `grv --help` y `grv --version` documentan todos los comandos núcleo y comandos provistos por el adaptador activo.

### - [ ] `F7-03` Implementar `syncConfig()` por plataforma (`wrangler.toml` en `@grv/adapter-cloudflare` y config Node/Docker en `@grv/adapter-node`)
- **Prioridad:** `P0`
- **Paquetes:** `@grv/adapter-cloudflare`, `@grv/adapter-node`, `@grv/cli`
- **Dependencias:** `F1-03`, `F5-04`, `F7-02`
- **Descripción:**
  - En `@grv/adapter-cloudflare`: generar/sincronizar `wrangler.toml` desde `grv.config.ts` y `app/console/schedule.ts` (`nodejs_compat`, bindings D1/KV/R2/Queues/Images/Assets y `[triggers] crons`), preservando IDs de recursos y entornos (`staging`, `production`).
  - En `@grv/adapter-node`: validar `.env`, configuración de puerto/DB y generación opcional de `Dockerfile` multi-stage (`grv build --docker`).
- **Criterios de aceptación:**
  - `wrangler.toml` solo se genera y mantiene cuando `@grv/adapter-cloudflare` está activo.

### - [ ] `F7-04` Implementar comandos de ciclo de vida agnósticos: `grv dev`, `grv build` y `grv deploy`
- **Prioridad:** `P0`
- **Paquetes:** `@grv/cli`, `@grv/adapter-node`, `@grv/adapter-cloudflare`
- **Dependencias:** `F3-02`, `F7-03`
- **Descripción:** delegar en los hooks `cli.dev()`, `cli.build()` y `cli.deploy()` del `GrvAdapter` activo:
  - Antes de cada run: ejecutar `adapter.syncConfig()`, validar regla `1 Route = 1 Handler` y actualizar `.grv/manifest.json`.
  - Con `@grv/adapter-node`: `grv dev` levanta Vite + Node HMR; `grv build` compila servidor Node + assets; `grv start` inicia producción.
  - Con `@grv/adapter-cloudflare`: `grv dev` levanta Vite + Workers local + D1/KV/R2 locales; `grv build` compila Worker + assets; `grv deploy` despliega con Wrangler (`--env`).
- **Criterios de aceptación:**
  - El usuario usa los mismos comandos (`grv dev`, `grv build`, `grv deploy`) en cualquier plataforma.

### - [ ] `F7-05` Implementar comandos de plataforma estilo `vinext`: `grv adapter add <platform>` y `grv adapter list`
- **Prioridad:** `P0`
- **Paquetes:** `@grv/cli`, `@grv/adapter-node`, `@grv/adapter-cloudflare`
- **Dependencias:** `F7-02`, `F7-03`
- **Descripción:** implementar instalación y cambio no destructivo de plataforma sobre un proyecto GRV existente (inspirado en `vinext init --platform=cloudflare`):
  - `grv adapter add cloudflare`: instala `@grv/adapter-cloudflare` y `wrangler`, actualiza `grv.config.ts` a `adapter: cloudflare(...)`, genera `wrangler.toml` y `.dev.vars` (si no existen) y valida compatibilidad de la app con Workers (`grv check` / verificación de imports no-Edge).
  - `grv adapter add node`: instala `@grv/adapter-node`, configura `adapter: node(...)` en `grv.config.ts` y deja la app lista para Node/Docker.
  - `grv adapter list`: muestra adaptadores oficiales soportados y cuál está activo.
- **Criterios de aceptación:**
  - Convertir una app creada con `--platform=node` a Cloudflare mediante `grv adapter add cloudflare` no modifica ningún archivo en `app/` ni `routes/` y compila/corre en Workers inmediatamente.

### - [ ] `F7-06` Implementar comandos de base de datos: `grv migrate`, `grv migrate:rollback`, `grv migrate:fresh`, `grv migrate:status`, `grv db:seed`
- **Prioridad:** `P0`
- **Paquetes:** `@grv/cli`, `@grv/orm`, `@grv/adapter-node`, `@grv/adapter-cloudflare`
- **Dependencias:** `F2-11`, `F7-02`
- **Descripción:** delegar la conexión de destino al `GrvAdapter` activo:
  - En Node: ejecuta sobre SQLite local o `DATABASE_URL` (Postgres).
  - En Cloudflare: ejecuta sobre D1 local por defecto y sobre D1 remoto con `--remote` (exigiendo confirmación o `--force` para `migrate:fresh --remote`).
- **Criterios de aceptación:**
  - El desarrollador ejecuta `grv migrate` exactamente igual en Node y en Cloudflare.

### - [ ] `F7-07` Implementar generadores deterministas `grv make:*`
- **Prioridad:** `P0`
- **Paquetes:** `@grv/cli`
- **Dependencias:** `F7-02`
- **Descripción:** generadores atómicos 100% agnósticos siguiendo la estructura canónica:
  - `grv make:model Order -m`, `grv make:migration`, `grv make:handler`, `grv make:action` (`--server`, `--live`), `grv make:request`, `grv make:middleware`, `grv make:policy`, `grv make:job`, `grv make:mail`, `grv make:notification`, `grv make:page`.
- **Criterios de aceptación:**
  - Todo archivo generado pasa `tsc --noEmit` sin edición manual y no sobrescribe existentes salvo `--force`.

### - [ ] `F7-08` Implementar `grv route:list`
- **Prioridad:** `P0`
- **Paquetes:** `@grv/cli`, `@grv/core`
- **Dependencias:** `F1-05`, `F4-07`, `F7-02`
- **Descripción:** listar rutas de `routes/web.ts`, `routes/api.ts`, `ServerAction` y `LiveAction` en tabla legible (Método, Path, Nombre, Handler/Action, Middlewares, Roles, Permisos) y modo `--json`.
- **Criterios de aceptación:**
  - `grv route:list --json` devuelve salida determinista para scripts y agentes de IA.

### - [ ] `F7-09` Implementar `grv inspect` y generador de `.grv/manifest.json` (AI-Native)
- **Prioridad:** `P0`
- **Paquetes:** `@grv/cli`
- **Dependencias:** `F1-05`, `F2-06`, `F4-04`, `F5-04`, `F7-08`
- **Descripción:** generar `.grv/manifest.json` (`schemaVersion: 1`, determinista y ordenado) incluyendo: `platform` (adaptador activo y bindings/drivers), `routes`, `models`, `actions`, `jobs`, `schedules`, `policies`, `permissions`, `pages` y `migrations`.
- **Criterios de aceptación:**
  - Un agente de IA puede conocer toda la arquitectura, rutas, modelos y plataforma activa leyendo un solo archivo.

### - [ ] `F7-10` Crear `templates/default` 100% agnóstico
- **Prioridad:** `P0`
- **Paquetes:** `templates/default`
- **Dependencias:** `F3-05`, `F4-08`, `F7-04`
- **Descripción:** boilerplate limpio (NO monorepo) sin archivos específicos de ningún proveedor cloud:
  - `app/pages/Home.tsx`, `Errors/404.tsx`, `Errors/500.tsx`, `SharePropsMiddleware.ts`, `app/exceptions/Handler.ts`, `app/auth/permissions.ts`, `routes/web.ts`, `routes/api.ts`, `vite.config.ts` (`plugins: [grv()]`), `tests/home.test.ts`, `AGENTS.md`.
  - El bloque `adapter` en `grv.config.ts` y archivos específicos (`wrangler.toml` si aplica) son inyectados por el `scaffold()` del adaptador elegido.
- **Criterios de aceptación:**
  - El template base no contiene referencias hardcodeadas a Cloudflare ni a Docker.

### - [ ] `F7-11` Implementar `create-grv` con selector de plataforma (`--platform=node|cloudflare`)
- **Prioridad:** `P0`
- **Paquetes:** `create-grv`, `@grv/adapter-node`, `@grv/adapter-cloudflare`
- **Dependencias:** `F7-05`, `F7-10`
- **Descripción:** construir el scaffolder CLI interactivo y no-interactivo:
  - `pnpm create grv my-app` pregunta interactivamente la plataforma (`Node.js / Docker` o `Cloudflare Workers`) y opcionalmente extras (ej. RBAC database, starter Auth).
  - Soporta flags directos: `pnpm create grv my-app --platform=cloudflare --yes` y `pnpm create grv my-app --platform=node --yes`.
  - Copia `templates/default`, ejecuta `adapter.scaffold(projectDir)` para instalar el adaptador elegido, genera `APP_KEY` criptográficamente segura e instala dependencias.
- **Criterios de aceptación:**
  - Test E2E en CI valida **tres escenarios**:
    1. `create-grv app-node --platform=node` -> `grv migrate && pnpm test && grv inspect && grv build`.
    2. `create-grv app-cf --platform=cloudflare` -> `grv migrate && pnpm test && grv inspect && grv build`.
    3. `app-node` -> `grv adapter add cloudflare` -> `grv inspect && grv build`.

### - [ ] `F7-12` Documentación pública, guías por plataforma y publicación npm
- **Prioridad:** `P2`
- **Paquetes:** root, `packages/*`
- **Dependencias:** `F7-11`
- **Descripción:**
  - READMEs por paquete (`@grv/core`, `@grv/orm`, `@grv/react`, `@grv/adapter-node`, `@grv/adapter-cloudflare`, `@grv/cli`, `@grv/testing`, `create-grv`).
  - Guías *Quickstart* (Node/Docker y Cloudflare Workers), guía "Cómo crear un adaptador personalizado (`GrvAdapter`)" y guía AI-Native.
  - Validar `npm pack --dry-run` en todos los paquetes y publicar `0.1.0` (MVP) vía Changesets.
- **Criterios de aceptación:**
  - Instalación limpia desde registry/tarballs funciona en los dos targets (`--platform=node` y `--platform=cloudflare`).
