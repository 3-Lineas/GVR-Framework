# Fase 0 — Fundaciones y Monorepo

**Objetivo:** establecer la base técnica del monorepo (`pnpm` + `Turborepo`) con los paquetes núcleo agnósticos y los dos adaptadores iniciales (`@grv/adapter-node` y `@grv/adapter-cloudflare`), compilación ESM + `.d.ts`, linting, pruebas en Vitest multi-entorno e integración continua.

**Criterio de salida:** los scripts globales `pnpm build`, `pnpm typecheck`, `pnpm test` y `pnpm lint` pasan en verde sobre todos los paquetes y tanto `examples/starter-node` como `examples/starter-cloudflare` responden en local.

---

## Tareas

### - [ ] `F0-01` Inicializar monorepo con `pnpm` workspaces y `Turborepo`
- **Prioridad:** `P0`
- **Paquetes:** root
- **Dependencias:** Ninguna
- **Descripción:** configurar `package.json` raíz, `pnpm-workspace.yaml` (`packages/*`, `examples/*`), `turbo.json` (pipelines `build`, `dev`, `test`, `typecheck`, `lint`), `.gitignore`, `.nvmrc` (`26.14.0`) y `engines` (`"node": ">=26.14.0"`, Node LTS `v26.14.0`).
- **Criterios de aceptación:**
  - `pnpm install` resuelve el workspace sin errores.
  - `pnpm turbo build`, `pnpm turbo test`, `pnpm turbo typecheck` ejecutan en orden topológico.

### - [ ] `F0-02` Configurar TypeScript estricto y estrategia de empaquetado ESM multi-runtime
- **Prioridad:** `P0`
- **Paquetes:** root, `packages/*`
- **Dependencias:** `F0-01`
- **Descripción:** crear `tsconfig.base.json` (`strict: true`, `noUncheckedIndexedAccess: true`, `moduleResolution: "Bundler"`, `target: "ES2022"`) y configurar `tsup`/`unbuild` para generar ESM + `.d.ts` con condiciones de exportación (`workerd`, `browser`, `node`, `default`).
- **Criterios de aceptación:**
  - Cada paquete compila a `dist/` con `.js` y `.d.ts`.
  - Los paquetes núcleo (`@grv/core`, `@grv/orm`, `@grv/react`) no contienen imports exclusivos de Node (`fs`, `http`, `path`) ni de Cloudflare en sus entrypoints runtime.

### - [ ] `F0-03` Crear esqueletos de paquetes núcleo y adaptadores `@grv/adapter-*`
- **Prioridad:** `P0`
- **Paquetes:** `@grv/core`, `@grv/orm`, `@grv/react`, `@grv/adapter-node`, `@grv/adapter-cloudflare`, `@grv/testing`, `@grv/cli`, `create-grv`, `templates/default`
- **Dependencias:** `F0-02`
- **Descripción:** inicializar `package.json`, `tsconfig.json`, `src/index.ts` y tests smoke respetando estrictamente el DAG de [02-arquitectura-y-paquetes.md](../02-arquitectura-y-paquetes.md).
- **Criterios de aceptación:**
  - Enlaces internos vía `workspace:*`.
  - Verificación automatizada confirma cero dependencias circulares y cero dependencias de `@grv/core`/`@grv/orm`/`@grv/react` hacia `adapter-*`.

### - [ ] `F0-04` Configurar Vitest multi-entorno (Node, Typecheck y Cloudflare Workers)
- **Prioridad:** `P0`
- **Paquetes:** root, `packages/*`
- **Dependencias:** `F0-03`
- **Descripción:** configurar Vitest para soportar:
  1. Tests unitarios rápidos en Node.
  2. Tests de inferencia de tipos (`vitest --typecheck` / `expectTypeOf`).
  3. Tests de integración de `@grv/adapter-cloudflare` con `@cloudflare/vitest-pool-workers` (Miniflare).
- **Criterios de aceptación:**
  - Existe al menos un test smoke en Node, un test de tipo y un test corriendo en runtime Workers con `nodejs_compat`.

### - [ ] `F0-05` Configurar formateo, linting y reglas de frontera entre paquetes
- **Prioridad:** `P1`
- **Paquetes:** root
- **Dependencias:** `F0-01`
- **Descripción:** integrar Biome (o ESLint + Prettier) incluyendo reglas que prohíban importar APIs nativas de Node o Cloudflare dentro de `@grv/core`/`@grv/orm`/`@grv/react` (salvo `node:async_hooks`).
- **Criterios de aceptación:**
  - `pnpm lint` y `pnpm format:check` detectan violaciones de frontera automáticamente.

### - [ ] `F0-06` Crear apps de dogfooding `examples/starter-node` y `examples/starter-cloudflare`
- **Prioridad:** `P0`
- **Paquetes:** `examples/starter-node`, `examples/starter-cloudflare`
- **Dependencias:** `F0-03`
- **Descripción:** crear dos apps mínimas en el workspace que compartan la misma convención de negocio, una configurada con `@grv/adapter-node` y otra con `@grv/adapter-cloudflare` (`wrangler.toml` con `nodejs_compat`).
- **Criterios de aceptación:**
  - Ambas apps arrancan en local y responden `/health` con el mismo código de ruta.

### - [ ] `F0-07` Configurar CI (GitHub Actions) y versionado (Changesets)
- **Prioridad:** `P1`
- **Paquetes:** root
- **Dependencias:** `F0-04`, `F0-05`
- **Descripción:** crear workflow de CI sobre Node LTS `26.14.0` ejecutando `lint`, `typecheck`, `build` y `test` (incluyendo suite Node y suite Cloudflare Workers); inicializar `@changesets/cli` para publicar `@grv/*` y `create-grv`.
- **Criterios de aceptación:**
  - `.github/workflows/ci.yml` y `.changeset/config.json` listos y validados.
