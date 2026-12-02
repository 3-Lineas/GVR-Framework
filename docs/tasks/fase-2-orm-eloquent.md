# Fase 2 — `@grv/orm`: ORM Eloquent Tipado Multi-Driver y Migraciones

**Objetivo:** construir el ORM propio estilo Eloquent 100% agnóstico de plataforma en 3 capas (`DatabaseDriver`, `QueryBuilder<T>`, `Model`), relaciones con eager loading anti-N+1, transacciones compatibles con `batch()`, Route Model Binding, migraciones y drivers específicos para Memoria (tests), Node (SQLite/Postgres) y Cloudflare (D1/Hyperdrive).

**Criterio de salida:** CRUD completo, filtros, relaciones con `.with()`, paginación, soft deletes y migraciones pasan la *DatabaseDriver Contract Suite* sobre `SqliteMemoryDriver` (Vitest), SQLite local (`@grv/adapter-node`) y Cloudflare D1 (`@grv/adapter-cloudflare`).

---

## Tareas

### - [ ] `F2-01` Definir contrato `DatabaseDriver` y capa de dialecto SQL multi-motor
- **Prioridad:** `P0`
- **Paquetes:** `@grv/orm`, `@grv/core`
- **Dependencias:** `F1-01`
- **Descripción:** definir interfaz `DatabaseDriver` (`all<T>`, `first<T>`, `run`, `batch`, `dialect: 'sqlite' | 'postgres'`), resultados normalizados (`lastInsertRowId`, `changes`) y compilador de placeholders (`?` para SQLite/D1 vs `$1, $2` para Postgres).
- **Criterios de aceptación:**
  - Contrato libre de dependencias de plataforma y registrable vía `GrvAdapter.resolveDrivers()` en `RequestContext`.

### - [ ] `F2-02` Implementar `SqliteMemoryDriver` (Testing) y `SqliteFileDriver` (`@grv/adapter-node`)
- **Prioridad:** `P0`
- **Paquetes:** `@grv/testing`, `@grv/adapter-node`, `@grv/orm`
- **Dependencias:** `F2-01`
- **Descripción:**
  - `SqliteMemoryDriver` en `@grv/testing` / `@grv/orm/testing` sobre `node:sqlite` nativo (Node LTS `v26.14.0`, cero compilación C++) para pruebas instantáneas en RAM (nunca entra en bundles `workerd`).
  - `SqliteFileDriver` en `@grv/adapter-node` sobre `node:sqlite` nativo con soporte WAL, `batch()` envuelto en transacción SQLite y cierre limpio.
- **Criterios de aceptación:**
  - Pasa la *DatabaseDriver Contract Suite* completa con atomicidad en `batch()`.

### - [ ] `F2-03` Implementar `D1Driver` en `@grv/adapter-cloudflare`
- **Prioridad:** `P0`
- **Paquetes:** `@grv/adapter-cloudflare`
- **Dependencias:** `F2-01`, `F1-03`
- **Descripción:** implementar adaptador nativo sobre el binding `D1Database` de Cloudflare Workers (`prepare().bind().all()/first()/run()` y `db.batch()`), registrado automáticamente por `cloudflare({ d1: ... })`.
- **Criterios de aceptación:**
  - Pasa exactamente la misma *DatabaseDriver Contract Suite* que `SqliteMemoryDriver` y `SqliteFileDriver` sobre Miniflare (`@cloudflare/vitest-pool-workers`).

### - [ ] `F2-04` Diseñar y validar arquitectura de tipos TypeScript para `Model` + `QueryBuilder<T>`
- **Prioridad:** `P0`
- **Paquetes:** `@grv/orm`
- **Dependencias:** `F1-04`
- **Descripción:** validar con tests `expectTypeOf` el sistema de tipos del ORM:
  - Inferencia desde `static schema` (`col.*`), `static timestamps` y `static softDeletes`.
  - `this` polimórfico en métodos estáticos (`User.where(...)` -> `QueryBuilder<User>`).
  - Columnas y operadores estrictos en `.where()`, `.orderBy()`, `.select()`.
  - Relaciones disponibles en el tipo únicamente cuando se declara `.with('orders')`.
- **Criterios de aceptación:**
  - `vitest --typecheck` valida casos positivos y `@ts-expect-error` en columnas inexistentes y relaciones no cargadas.

### - [ ] `F2-05` Implementar `QueryBuilder<T>` inmutable y seguro contra SQL Injection
- **Prioridad:** `P0`
- **Paquetes:** `@grv/orm`
- **Dependencias:** `F2-01`, `F2-04`
- **Descripción:** implementar generador de SQL parametrizado inmutable: `where`, `orWhere`, `whereIn`, `whereNotIn`, `whereNull`, `whereNotNull`, `whereBetween`, grupos anidados, `select`, `orderBy`, `limit`, `offset`, `distinct`, `groupBy`, `get`, `first`, `firstOrFail`, `find`, `findOrFail`, `exists`, `count`, `sum`, `avg`, `pluck` y `paginate(page, perPage)`.
- **Criterios de aceptación:**
  - Cero interpolación de valores de usuario en SQL; identificadores escapados según dialecto.

### - [ ] `F2-06` Implementar clase base `Model` (Active Record, Dirty Tracking y Casts)
- **Prioridad:** `P0`
- **Paquetes:** `@grv/orm`
- **Dependencias:** `F2-04`, `F2-05`
- **Descripción:** implementar métodos estáticos (`query`, `where`, `all`, `find`, `findOrFail`, `create`, `createMany`, `updateOrCreate`, `destroy`) e instancia (`save`, `update`, `delete`, `refresh`, `isDirty`, `getDirty`, `toJSON`), validación vía `static schema`, casts de tipos (`boolean`, `Date`, `json`) y `static hidden`.
- **Criterios de aceptación:**
  - `save()` ejecuta `UPDATE` solo sobre columnas modificadas; `toJSON()` omite campos en `hidden`.

### - [ ] `F2-07` Implementar `timestamps` y `softDeletes` automáticos
- **Prioridad:** `P0`
- **Paquetes:** `@grv/orm`
- **Dependencias:** `F2-06`
- **Descripción:** poblar `created_at`/`updated_at` automáticamente y soportar `deleted_at` con filtro implícito `deleted_at IS NULL`, `.withTrashed()`, `.onlyTrashed()`, `restore()` y `forceDelete()`.
- **Criterios de aceptación:**
  - Un modelo con `softDeletes = true` se oculta al llamar `delete()` y se recupera con `restore()`.

### - [ ] `F2-08` Implementar Relaciones y Eager Loading explícito (Anti-N+1)
- **Prioridad:** `P0`
- **Paquetes:** `@grv/orm`
- **Dependencias:** `F2-05`, `F2-06`
- **Descripción:** implementar `hasMany`, `belongsTo`, `hasOne`, `belongsToMany` y eager loading con `.with('orders')`, `.with(['orders', 'profile'])`, `.with('orders.items')` y constraints. Aplicar chunking automático en `WHERE id IN (...)` (ej. lotes de 80 IDs) para garantizar compatibilidad con límites de parámetros de D1.
- **Criterios de aceptación:**
  - Cargar 100 usuarios con `.with('orders')` ejecuta 2 queries (o chunks seguros), nunca N+1.
  - Acceder a una relación no cargada falla en compilación TS y en runtime con error descriptivo.

### - [ ] `F2-09` Implementar Facade `DB` y transacciones por lote (`batch()`) portables
- **Prioridad:** `P0`
- **Paquetes:** `@grv/orm`
- **Dependencias:** `F2-02`, `F2-03`, `F2-05`
- **Descripción:** crear Facade `DB` (`DB.raw`, `DB.table`, `DB.transaction([stmt1, stmt2, ...])`) delegando en `driver.batch(...)`, garantizando semántica atómica consistente entre D1 (`db.batch`) y SQLite/Postgres (`BEGIN...COMMIT`).
- **Criterios de aceptación:**
  - Un error en el segundo statement revierte atómicamente el primero en todos los drivers.

### - [ ] `F2-10` Conectar Route Model Binding de `@grv/core` con `Model`
- **Prioridad:** `P1`
- **Paquetes:** `@grv/orm`, `@grv/core`
- **Dependencias:** `F1-07`, `F2-06`
- **Descripción:** resolver automáticamente modelos en rutas (ej. `/orders/:order` -> `Order.findOrFail(params.order)` y clave custom `:order:slug`).
- **Criterios de aceptación:**
  - Parámetro inexistente responde `404` antes de invocar al `Handler`.

### - [ ] `F2-11` Implementar sistema de Migraciones (`SchemaBuilder` + SQL crudo + Migrator) y Seeders/Factories
- **Prioridad:** `P0`
- **Paquetes:** `@grv/orm`, `@grv/testing`
- **Dependencias:** `F2-02`, `F2-03`, `F2-06`
- **Descripción:**
  - Tabla `_grv_migrations`, `Schema.create`/`table`/`dropIfExists` multi-dialecto, soporte `.sql` numerados, `migrate()`, `rollback()`, `fresh()`, `status()`.
  - Seeders en `database/seeders/` y Model Factories tipadas para pruebas.
- **Criterios de aceptación:**
  - Las mismas migraciones corren sin cambios en `SqliteMemoryDriver` (tests), SQLite local (Node) y Cloudflare D1.

### - [ ] `F2-12` Implementar `PostgresDriver` (Node) y `HyperdrivePostgresDriver` (Cloudflare)
- **Prioridad:** `P2`
- **Paquetes:** `@grv/adapter-node`, `@grv/adapter-cloudflare`
- **Dependencias:** `F2-01`, `F2-05`
- **Descripción:** añadir soporte PostgreSQL para despliegues Node/Docker (`postgres`/`pg`) y para Cloudflare Workers vía Hyperdrive.
- **Criterios de aceptación:**
  - Pasa el contrato de `DatabaseDriver` con dialecto `postgres` (`$1, $2`, `RETURNING *`).
