# GRV Framework — Propuesta Técnica y Conceptual

> **Identidad:** **GRV Framework** (parte del ecosistema *Groove*)  
> **Dominios candidatos:** `grvframework.dev` / `makegrv.dev`  
> **Paquetes npm:** `@grv/core`, `@grv/orm`, `@grv/react`, `@grv/cli`, `@grv/testing`, `create-grv`  
> **CLI:** `grv` (`pnpm create grv my-app`, `grv dev`, `grv migrate`, `grv make:model`, `grv route:list`)

## 1. Visión y Propuesta de Valor

El objetivo es construir un framework full-stack con la **simpleza, elegancia y convenciones de Laravel**, pero diseñado desde cero para correr **100% nativo en Cloudflare Workers** (V8 Isolates), utilizando **Hono** y **React 19 (SSR estilo Inertia)** bajo el capó.

La premisa central es **abstraer por completo la infraestructura y el boilerplate** para que tanto el desarrollador como los agentes de IA se enfoquen exclusivamente en la **lógica de negocio**.

### ¿Qué hueco cubre?
- **Laravel (PHP) y `laravel-rust` (Axum/Tokio):** Están diseñados para servidores tradicionales / contenedores y requieren un runtime JS separado si se desea React SSR.
- **Next.js / Remix / TanStack:** Exponen demasiada complejidad de frontend/bundling y no ofrecen un ecosistema "baterías incluidas" con ORM, Queues, Storage, Cache y Auth unificados al estilo Laravel.
- **Esta propuesta:** Combina la **DX de Laravel** (`User.where(...)`, `Cache.remember(...)`, `Storage.put(...)`, `class User extends Model`) con **Cloudflare Workers nativo** (D1, R2, KV, Queues, Cron) y **React SSR en el mismo Worker**.

---

## 2. Principios de Diseño

1. **100% Laravel Way (Puro *Syntax Sugar*):**
   - Prohibido pasar `ctx.db`, `ctx.env` o bindings crudos por toda la aplicación.
   - Todo se consume mediante **Modelos Active Record** (`User.where(...)`) y **Facades tipadas** (`Cache`, `Storage`, `Queue`, `Auth`, `DB`).
2. **Edge-First (Web Standards):**
   - Cero dependencias de servidores Node tradicionales.
   - Basado en `Request`/`Response`, `fetch` y `AsyncLocalStorage` (soportado nativamente en Workers con `nodejs_compat`).
3. **AI-Native por Construcción:**
   - Convenciones estrictas y deterministas (1 lugar para cada cosa).
   - Validación, tipos TypeScript y contratos de base de datos nacen de una **única fuente de verdad**.
   - Manifiesto autogenerado (`.framework/manifest.json`) para que cualquier agente de IA entienda rutas, modelos, tablas y acciones en una sola lectura.
4. **Cero Magia Insegura:**
   - Autocompletado y tipado estricto en consultas, relaciones y props de React.
   - Sin queries N+1 silenciosas.

---

## 3. Arquitectura *Under the Hood*

```mermaid
flowchart TD
    Req["HTTP Request / Queue / Cron"] --> Worker["Cloudflare Worker (Hono)"]
    Worker --> ALS["RequestContext (AsyncLocalStorage)"]
    ALS --> Route["Route / Action (Lógica de Negocio)"]
    Route --> ORM["ORM Propio (Model / QueryBuilder)"]
    Route --> Facades["Facades (Cache, Storage, Queue, Auth)"]
    Route --> Inertia["React 19 SSR + Inertia Protocol"]
    ORM --> D1["Cloudflare D1 / SQLite Memory"]
    Facades --> CF["KV / R2 / Queues / Secrets"]
    Inertia --> Res["HTML Streaming (1ra carga) o JSON Props (SPA)"]
```

### El motor invisible: `RequestContext`
Cada request entrante en Hono (así como cada mensaje de Queue o Cron Trigger) es envuelto automáticamente por el framework:

```ts
// Interno del framework (invisible para el usuario)
app.use('*', (c, next) => {
  return RequestContext.run(c.env, () => next())
})
```

Todas las Facades y la clase base `Model` leen el driver activo desde `RequestContext`. En tests unitarios o de integración, un helper `setupTestApp()` inicializa el mismo contexto con drivers en memoria.

---

## 4. El ORM Propio (Eloquent Tipado y Predecible)

En lugar de depender de Drizzle o Prisma, el framework incluye un **ORM propio estilo Eloquent** dividido en 3 capas limpias:

1. **Driver Adapter (`DatabaseDriver`):** Interfaz mínima (`all`, `first`, `run`, `batch`) con implementaciones para `D1Driver`, `SqliteMemoryDriver` (tests) y opcionalmente `PostgresDriver` (Hyperdrive).
2. **Query Builder Inmutable (`QueryBuilder<T>`):** Genera SQL parametrizado seguro con tipos inferidos de las columnas y operadores del modelo.
3. **Clase Base `Model`:** Usa `this` polimórfico en métodos estáticos para mantener el tipado estricto al heredar.

### Ejemplo de Modelo

```ts
// app/models/User.ts
import { Model, col } from '@grv/orm'
import { Order } from './Order'

export class User extends Model {
  static table = 'users'
  static timestamps = true
  static softDeletes = true

  static schema = {
    id: col.id(),
    name: col.string(),
    email: col.string().email(),
    role: col.enum(['admin', 'operator']),
  }

  orders() {
    return this.hasMany(Order, 'user_id')
  }
}
```

### Ejemplo de Uso

```ts
// Consultas estáticas 100% tipadas
const user = await User.where('email', 'ana@ejemplo.com').first()

// Eager loading explícito (sin N+1 silencioso: si no usas .with(), la relación no existe en el tipo)
const admins = await User.where('role', 'admin')
  .with('orders')
  .orderBy('created_at', 'desc')
  .paginate(1, 20)

// Active Record
const nuevo = await User.create({
  name: 'Ana',
  email: 'ana@ejemplo.com',
  role: 'admin',
})

nuevo.name = 'Ana María'
await nuevo.save()
await nuevo.delete()
```

### Decisiones clave del ORM
- **Transacciones pensadas para D1:** Soportadas vía `DB.transaction([...])` usando `batch()` nativo de D1.
- **Migraciones simples:** Archivos numerados en SQL o `SchemaBuilder` ligero ejecutados vía CLI (`fw migrate`), evitando motores de *diff* complejos en la v1.

---

## 5. React 19 SSR + Protocolo Estilo Inertia

Para evitar la complejidad de React Server Components (RSC) en Workers y eliminar el boilerplate de APIs REST manuales para tu propia UI:

1. **Primera carga (SSR):** El Worker ejecuta la ruta, renderiza el componente React en streaming (`renderToReadableStream`) y devuelve HTML completo.
2. **Navegación interna (SPA):** Los enlaces envían el header `X-Inertia: true`; el servidor devuelve solo el JSON de `props` y React actualiza la vista sin recargar.
3. **Props diferidas (`defer`):** Inspirado en `laravel-rust` e Inertia v2, permite cargar datos lentos de forma asíncrona sin bloquear el primer render.
4. **Shared Props globales (estilo `HandleInertiaRequests`):** Un middleware centralizado inyecta automáticamente props compartidas en **todas las vistas** (usuario logueado, permisos, mensajes `flash`, errores de validación), con tipado automático en `usePage()` de React:

```ts
// app/middlewares/SharePropsMiddleware.ts
import { ShareProps, Auth, Session } from '@grv/core'

export class SharePropsMiddleware extends ShareProps {
  share() {
    const user = Auth.userOrNull()

    return {
      auth: {
        user: user ? { id: user.id, name: user.name, email: user.email } : null,
        permissions: user ? user.getPermissions() : [],
      },
      flash: {
        success: () => Session.get('flash.success'),
        error: () => Session.get('flash.error'),
      },
    }
  }
}
```

Y en cualquier componente React (con autocompletado total de `auth` y `flash`):

```tsx
import { usePage } from '@grv/react'

export function Navbar() {
  const { auth, flash } = usePage().props
  return <header>Hola, {auth.user?.name}</header>
}
```

5. **Server Actions (RPC tipado invocable desde React):** Para interacciones puntuales donde no hace falta declarar una ruta completa en `routes/web.ts`, una `Action` puede extender `ServerAction` (con validación, CSRF, middleware y permisos obligatorios). El plugin de Vite expone automáticamente un endpoint interno (`POST /_grv/actions/<id>`) y en el bundle del navegador reemplaza la clase por un cliente `fetch` 100% tipado (sin filtrar código del servidor):

```ts
// app/actions/products/ToggleFavorite.ts
import { ServerAction, Auth, col } from '@grv/core'
import { Favorite } from '@/models/Favorite'

export class ToggleFavorite extends ServerAction {
  static middleware = ['auth']
  static can = 'favorites.manage'
  static schema = { productId: col.id() }

  async execute({ productId }: { productId: number }) {
    return Favorite.toggle(Auth.id(), productId)
  }
}
```

```tsx
// En cualquier componente React
import { useAction } from '@grv/react'
import { ToggleFavorite } from '@/actions/products/ToggleFavorite'

export function FavoriteButton({ productId }: { productId: number }) {
  const toggle = useAction(ToggleFavorite)

  return (
    <button disabled={toggle.loading} onClick={() => toggle.run({ productId })}>
      {toggle.loading ? 'Guardando...' : 'Favorito'}
    </button>
  )
}
```

6. **Live Actions (Consultas Reactivas en Tiempo Real estilo Firestore / Convex):** Extienden `LiveAction` para que el frontend se quede escuchando un listado o recurso vivo. Cuando el modelo observado muta (`create`, `save`, `delete`), el ORM emite una señal ligera por el driver de `Broadcast` y React se actualiza automáticamente sin escribir WebSockets ni `useEffect`:

```ts
// app/actions/orders/WatchPendingOrders.ts
import { LiveAction, col } from '@grv/core'
import { Order } from '@/models/Order'

export class WatchPendingOrders extends LiveAction {
  static middleware = ['auth']
  static can = 'orders.view'
  static schema = { branchId: col.id() }

  // Canal/es que disparan la actualización reactiva
  channels({ branchId }: { branchId: number }) {
    return [`branches.${branchId}.orders`]
  }

  async execute({ branchId }: { branchId: number }) {
    return Order.where('branch_id', branchId).where('status', 'pending').get()
  }
}
```

```tsx
// En React: carga inicial + suscripción en vivo automática
import { useLiveAction } from '@grv/react'
import { WatchPendingOrders } from '@/actions/orders/WatchPendingOrders'

export function PendingOrdersBoard({ branchId }: { branchId: number }) {
  const { data: orders, loading } = useLiveAction(WatchPendingOrders, { branchId })

  if (loading) return <p>Cargando...</p>
  return <ul>{orders.map((o) => <li key={o.id}>Orden #{o.id}</li>)}</ul>
}
```

### Ejemplo de Ruta + Lógica de Negocio

```ts
// routes/web.ts
import { Route, Auth, Cache, Storage, Queue, view, col } from '@grv/core'
import { Order } from '@/models/Order'
import { SendOrderEmail } from '@/jobs/SendOrderEmail'

Route.post('/orders', async (req) => {
  const data = req.validate({
    productId: col.id(),
    qty: col.number().min(1),
  })

  const user = Auth.user()

  const order = await Order.create({
    user_id: user.id,
    ...data,
  })

  await Cache.forget(`orders:${user.id}`)
  await Storage.put(`orders/${order.id}.json`, JSON.stringify(order))
  await Queue.dispatch(SendOrderEmail, { orderId: order.id })

  return view('Orders/Show', { order })
})
```

---

## 6. Sistema de Rutas, Grupos y Middlewares (Estilo Laravel)

El enrutamiento se define de forma declarativa en `routes/web.ts` y `routes/api.ts` usando una API fluida 100% estilo Laravel. Por debajo, `Route` actúa como un **Route Registry** que compila todas las definiciones a una instancia de `Hono` al arrancar el Worker.

### Ejemplo de `routes/web.ts`

```ts
import { Route, view } from '@grv/core'
import { ShowDashboardHandler } from '@/handlers/dashboard/ShowDashboardHandler'
import { ListOrdersHandler } from '@/handlers/orders/ListOrdersHandler'
import { CreateOrderHandler } from '@/handlers/orders/CreateOrderHandler'
import { ShowOrderHandler } from '@/handlers/orders/ShowOrderHandler'
import { ListUsersHandler } from '@/handlers/admin/ListUsersHandler'
import { BanUserHandler } from '@/handlers/admin/BanUserHandler'

// Rutas públicas
Route.get('/', () => view('Home')).name('home')
Route.get('/login', () => view('Auth/Login')).middleware('guest').name('login')

// Grupo autenticado (1 Route = 1 Handler)
Route.middleware('auth').group(() => {
  Route.get('/dashboard', ShowDashboardHandler).name('dashboard')

  Route.prefix('/orders').name('orders.').group(() => {
    Route.get('/', ListOrdersHandler).name('index')
    Route.post('/', CreateOrderHandler).name('store')
    Route.get('/:order', ShowOrderHandler).name('show')
  })

  // Grupos anidados con prefijo, middlewares parametrizados y prefijo de nombre
  Route.prefix('/admin')
    .name('admin.')
    .middleware(['role:admin', 'throttle:60,1'])
    .group(() => {
      Route.get('/users', ListUsersHandler).name('users.index')
      Route.post('/users/:user/ban', BanUserHandler).name('users.ban')
    })
})
```

### Capacidades clave del Router
- **Grupos anidables:** Soporta `prefix()`, `middleware()`, `name()` y `domain()` combinables en cualquier orden antes de `.group(() => { ... })`.
- **Middlewares con parámetros:** Registro centralizado en `app/middlewares/` con sintaxis `role:admin` o `throttle:60,1`.
- **Route Model Binding automático:** Si una ruta define `:user` y el handler espera el modelo `User`, el framework ejecuta `User.findOrFail(params.user)` automáticamente (devolviendo `404` si no existe).
- **Rutas y métodos tipados en React sin codegen (ventaja 100% TypeScript):** A diferencia de *Laravel Wayfinder* (que necesita generar archivos TS porque el backend está en PHP), en GRV todo es TypeScript. En React importas directamente desde `routes/web.ts` con inferencia nativa, y el plugin de Vite **elimina automáticamente los imports de Handlers/Actions del servidor** al compilar el bundle del navegador, dejando solo los metadatos livianos `{ url, method }`:
  ```tsx
  import { Link, useForm } from '@grv/react'
  import { webRoutes } from '@/routes/web'

  // Link con parámetros inferidos directo desde routes/web.ts (sin archivos generados)
  <Link href={webRoutes.orders.show.url({ order: 42 })}>Ver Orden</Link>

  // Formularios que infieren automáticamente { url, method }
  const form = useForm({ customer_id: 1, total: 2500 })
  form.submit(webRoutes.orders.store()) // -> POST /orders
  ```
- **Introspección para humanos e IA:** El mismo registro alimenta `grv route:list` y `.grv/manifest.json`.

### Custom Middlewares
Se generan con `grv make:middleware EnsureTenantIsActive` en `app/middlewares/` y soportan lógica **before** y **after** del request, además de parámetros dinámicos:

```ts
// app/middlewares/EnsureTenantIsActive.ts
import { Middleware, Request, Next, abort } from '@grv/core'
import { Tenant } from '@/models/Tenant'

export class EnsureTenantIsActive extends Middleware {
  async handle(req: Request, next: Next, plan?: string) {
    const tenant = await Tenant.where('slug', req.header('X-Tenant')).first()
    if (!tenant?.is_active) abort(403, 'Tenant inactivo')
    if (plan && tenant.plan !== plan) abort(403, `Requiere plan ${plan}`)

    const response = await next()
    response.headers.set('X-Tenant-Id', String(tenant.id))
    return response
  }
}
```

- **Uso directo por clase:** `Route.get('/billing', BillingHandler).middleware(EnsureTenantIsActive)`
- **Uso por alias con parámetros:** registrado en `grv.config.ts` (`aliases: { tenant: EnsureTenantIsActive }`) → `.middleware('tenant:pro')`.

---

## 7. Sistema de Roles, Permisos y Policies (RBAC + ABAC)

Inspirado en **Laravel Gates/Policies + Spatie Permissions**, pero **100% tipado** y optimizado para el Edge (Cloudflare Workers + KV Cache).

### Uso directo en las Rutas (*First-Class Citizen*)

En lugar de escribir strings frágiles en middlewares, `Route` expone métodos dedicados y encadenables:

```ts
// routes/web.ts
import { Route } from '@grv/core'
import { ListOrdersHandler } from '@/handlers/orders/ListOrdersHandler'
import { CreateOrderHandler } from '@/handlers/orders/CreateOrderHandler'
import { UpdateOrderHandler } from '@/handlers/orders/UpdateOrderHandler'
import { DeleteOrderHandler } from '@/handlers/orders/DeleteOrderHandler'
import { ListReportsHandler } from '@/handlers/admin/ListReportsHandler'

Route.middleware('auth').group(() => {
  // 1. Por permiso granular (con autocompletado estricto)
  Route.get('/orders', ListOrdersHandler).can('orders.view')
  Route.post('/orders', CreateOrderHandler).can('orders.create')

  // 2. Por Policy sobre un recurso (Route Model Binding + ownership)
  // Evalúa OrderPolicy.update(Auth.user(), order) automáticamente
  Route.put('/orders/:order', UpdateOrderHandler).can('update', 'order')
  Route.delete('/orders/:order', DeleteOrderHandler).can('delete', 'order')

  // 3. Por rol a nivel de grupo
  Route.prefix('/admin')
    .role(['admin', 'supervisor'])
    .group(() => {
      Route.get('/reports', ListReportsHandler).can('reports.export')
    })
})
```

### Definición tipada de Roles y Permisos

```ts
// app/auth/permissions.ts
import { definePermissions } from '@grv/auth'

export const Permissions = definePermissions({
  roles: ['admin', 'supervisor', 'operator'] as const,
  permissions: [
    'orders.view',
    'orders.create',
    'orders.delete',
    'reports.export',
  ] as const,
  // Opcional: matriz estática (cero queries) o driver 'database' (tablas roles/permissions + cache en KV)
  driver: 'database',
})
```

### Policies Puras (Reglas de Negocio / Ownership)

```ts
// app/policies/OrderPolicy.ts
import { Policy } from '@grv/auth'
import { User } from '@/models/User'
import { Order } from '@/models/Order'

export class OrderPolicy extends Policy {
  // Super-admin pasa todo automáticamente
  before(user: User) {
    if (user.hasRole('admin')) return true
  }

  update(user: User, order: Order) {
    return order.user_id === user.id && order.status === 'pending'
  }

  delete(user: User, order: Order) {
    return user.can('orders.delete') && order.user_id === user.id
  }
}
```

### Consistencia en Backend y Frontend (React)
- **Backend:** `Auth.user().can('orders.create')`, `Auth.user().hasRole('admin')`, `Gate.authorize('update', order)` (lanza `403 Forbidden` automáticamente).
- **Frontend (React vía Inertia):** Los permisos efectivos del usuario se comparten automáticamente en las props globales para controlar la UI sin lógica duplicada:
  ```tsx
  <Can do="orders.create">
    <Button>Nueva Orden</Button>
  </Can>
  ```
- **Rendimiento en Edge:** Cuando se usa el driver `database`, los permisos efectivos de cada usuario se cachean en **Cloudflare KV** (invalidados automáticamente al cambiar roles/permisos), evitando múltiples `JOIN`s en D1 por cada request.

---

## 8. Autenticación y Sesiones en Cloudflare Workers

100% compatible con Web Standards (Web Crypto API, sin dependencias nativas de Node como `bcrypt` C++).

- **Facade `Auth`:**
  ```ts
  // Login con credenciales (usa PBKDF2 / Scrypt vía Web Crypto)
  const ok = await Auth.attempt({ email, password })

  // Sesión actual en cualquier parte del request
  const user = Auth.user()
  const id = Auth.id()
  await Auth.logout()
  ```
- **Drivers de Sesión:**
  - `web` (por defecto): Cookie `HttpOnly`, `Secure`, `SameSite=Lax` respaldada por **Cloudflare KV** (revocación instantánea) o cookie firmada encriptada (cero latencia).
  - `api`: Tokens JWT firmados (`jose` / Web Crypto) o Personal Access Tokens en D1 para apps móviles / integraciones externas.
- **Protección CSRF automática:** Incluida en el grupo `web` para formularios e Inertia.

---

## 9. Queues y Cron Jobs (Cloudflare Queues + Cron Triggers)

Las tareas en segundo plano y tareas programadas usan el mismo `RequestContext`, por lo que tus **Modelos y Facades funcionan igual** dentro de un Job o un Cron que dentro de una ruta HTTP.

### Jobs (Cloudflare Queues)
```ts
// app/jobs/SendOrderEmail.ts
import { Job, Mail } from '@grv/core'
import { Order } from '@/models/Order'

export class SendOrderEmail extends Job<{ orderId: number }> {
  static tries = 3
  static backoff = 30 // segundos

  async handle({ orderId }: { orderId: number }) {
    const order = await Order.with('customer').findOrFail(orderId)
    await Mail.to(order.customer.email).send(new OrderConfirmedMail(order))
  }
}

// Despacho desde cualquier controlador o acción
await Queue.dispatch(SendOrderEmail, { orderId: order.id })
await Queue.dispatch(SendOrderEmail, { orderId: order.id }).delay(60)
```

### Scheduler (Cloudflare Cron Triggers)
```ts
// app/console/schedule.ts
import { Schedule } from '@grv/core'
import { CleanExpiredSessions } from '@/jobs/CleanExpiredSessions'
import { GenerateDailyReport } from '@/jobs/GenerateDailyReport'

Schedule.job(CleanExpiredSessions).hourly()
Schedule.job(GenerateDailyReport).dailyAt('08:00')
```
Al ejecutar `grv build` / `grv deploy`, el framework sincroniza automáticamente las expresiones cron en `wrangler.toml`.

---

## 10. CLI `grv` (Estilo `artisan`)

Un único binario (`@grv/cli`) que oculta Wrangler, Vite y Drizzle/SQLite detrás de comandos memorables:

| Comando | Qué hace |
| :--- | :--- |
| `pnpm create grv my-app` | Crea un proyecto nuevo copiando el boilerplate limpio |
| `grv dev` | Levanta Cloudflare Workers local + Vite HMR (React SSR) + D1 local |
| `grv build` / `grv deploy` | Compila Worker + assets cliente, sincroniza `wrangler.toml` y despliega |
| `grv migrate` / `grv migrate:fresh` | Ejecuta migraciones en D1 local o remoto (`--remote`) |
| `grv make:model Order -m` | Genera Modelo y Migración con convenciones estrictas |
| `grv make:handler`, `grv make:action`, `grv make:policy`, `grv make:job`, `grv make:page` | Scaffolding atómico y determinista (ideal para humanos e IA) |
| `grv route:list` | Lista todas las rutas, middlewares, roles/permisos y nombres |
| `grv inspect` | Regenera `.grv/manifest.json` con el mapa completo del proyecto para agentes de IA |

---

## 11. Ciclo HTTP y Primitivas Core (*Laravel Way*)

Todas las piezas del ciclo de vida HTTP se abstraen sobre Hono con una API limpia, consistente y 100% tipada:

### Handlers (1 Route = 1 Handler) + Actions (SOLID & DRY)
GRV reemplaza los Controllers multi-método por **Handlers atómicos**:
- **Regla estricta:** cada ruta llama a **un solo Handler**, y un Handler **no puede manejar más de una ruta**.
- **Orquestación vía Actions:** toda la lógica dentro de un Handler se delega a **Actions atómicas** (1 Action = 1 única responsabilidad, ej. `GetUserById`, `CreateOrder`, `NotifyOrderCreated`), garantizando SOLID, DRY y reutilización desde Handlers, Jobs o Crons.

```ts
// app/actions/orders/CreateOrder.ts
import { Action } from '@grv/core'
import { Order } from '@/models/Order'

export class CreateOrder extends Action {
  async execute(data: { customer_id: number; total: number }) {
    return Order.create(data)
  }
}

// app/handlers/orders/CreateOrderHandler.ts
import { Handler, redirect } from '@grv/core'
import { StoreOrderRequest } from '@/requests/StoreOrderRequest'
import { CreateOrder } from '@/actions/orders/CreateOrder'
import { NotifyOrderCreated } from '@/actions/orders/NotifyOrderCreated'

export class CreateOrderHandler extends Handler {
  async handle(req: StoreOrderRequest) {
    const order = await CreateOrder.run(req.validated())
    await NotifyOrderCreated.run(order)

    return redirect.route('orders.show', { order: order.id }).with('success', 'Orden creada')
  }
}
```

### Pipelines (*Laravel Pipeline Pattern*)
Para flujos multi-paso dentro de un `Handler`, `Job` o `Cron`, GRV incluye `Pipeline` nativo para encadenar **Actions atómicas** de forma declarativa, legible y tipada:

```ts
// app/handlers/orders/CheckoutOrderHandler.ts
import { Handler, Pipeline, redirect } from '@grv/core'
import { CheckoutRequest } from '@/requests/CheckoutRequest'
import { ValidateStock } from '@/actions/orders/ValidateStock'
import { CalculateTotals } from '@/actions/orders/CalculateTotals'
import { CreateOrder } from '@/actions/orders/CreateOrder'
import { ChargePayment } from '@/actions/payments/ChargePayment'
import { NotifyOrderCreated } from '@/actions/orders/NotifyOrderCreated'

export class CheckoutOrderHandler extends Handler {
  async handle(req: CheckoutRequest) {
    const result = await Pipeline.send(req.validated())
      .through([
        ValidateStock,
        CalculateTotals,
        CreateOrder,
        ChargePayment,
        NotifyOrderCreated,
      ])
      .thenReturn()

    return redirect.route('orders.show', { order: result.order.id })
  }
}
```

- **Compatibilidad total con `Action`:** Toda `Action` puede ejecutarse de forma directa (`CreateOrder.run(data)`) o como paso dentro de `Pipeline.through([...])`.
- **Soporte `.then(callback)` y `.thenReturn()`:** Permite transformar el resultado final o devolver el contexto acumulado directamente.
- **Cortocircuito limpio:** Si cualquier `Action` lanza una excepción de dominio (o `abort(...)`), el pipeline se detiene inmediatamente sin ejecutar los pasos siguientes.

### Requests y Validación (`Request` + `FormRequest`)
- **Validación inline:** `const data = await req.validate({ email: col.string().email(), total: col.number().min(1) })`.
- **`FormRequest` dedicados:** encapsulan autorización + reglas + mensajes en español:
  ```ts
  // app/requests/StoreOrderRequest.ts
  import { FormRequest, Auth, col } from '@grv/core'

  export class StoreOrderRequest extends FormRequest {
    authorize() {
      return Auth.user().can('orders.create')
    }

    rules() {
      return {
        customer_id: col.id(),
        total: col.number().min(1),
      }
    }
  }
  ```
- **Helpers ergonómicos en `Request`:** `req.input('key')`, `req.only(['name', 'email'])`, `req.query('page')`, `req.file('avatar')`, `req.ip()`.
- Si la validación falla, el framework responde automáticamente:
  - En rutas `web` (Inertia): redirige `back()` con errores en sesión flash (`errors`).
  - En rutas `api`: devuelve `422 Unprocessable Entity` en JSON estructurado.

### Responses
- `view('Orders/Index', props)` — React SSR / Inertia.
- `redirect.route('orders.index').with('success', 'Guardado')` / `redirect.back()`.
- `response.json(data, 201)` — API JSON.
- `response.download(stream, 'factura.pdf')` — streaming directo desde R2.

### CSRF Protection
- Activado automáticamente en todas las rutas `web` (`POST`, `PUT`, `PATCH`, `DELETE`).
- El token se genera por sesión y se sincroniza automáticamente con el cliente Inertia/React (`X-XSRF-TOKEN`).
- Excepciones configurables en `grv.config.ts` (por ejemplo, `except: ['/webhooks/*']`).

### Session
Facade `Session` respaldada por **Cloudflare KV** o **Cookie encriptada** (Web Crypto AES-GCM):
```ts
Session.put('cart_id', 'abc-123')
const cartId = Session.get('cart_id')
Session.flash('success', 'Operación realizada con éxito') // Disponible solo en el siguiente request
Session.forget('cart_id')
```

### Error Handling
- Helpers globales: `abort(404)`, `abortIf(!order.isEditable(), 403, 'No se puede editar esta orden')`.
- `app/exceptions/Handler.ts` centralizado para mapear excepciones de dominio a páginas de error React (`Errors/404`, `Errors/403`, `Errors/500`) o respuestas JSON estandarizadas en `/api`, sin filtrar stack traces en producción.

### Logging
Facade `Log` con salida JSON estructurada nativa para **Cloudflare Workers Logs / Logpush**, enriquecida automáticamente con `requestId`, `userId` y `route` desde `RequestContext`:
```ts
Log.info('Order created', { orderId: order.id, total: order.total })
Log.warning('Payment retry scheduled', { attempt: 2 })
Log.error('External gateway timeout', { error, provider: 'mercadopago' })
```

### Mail (`Mailable` + Templates React)
Corre 100% en Cloudflare Workers usando `fetch` (drivers intercambiables: **Resend**, **Cloudflare Email**, **Postmark**, **SES**, y `MemoryMail` para tests con `Mail.assertSent(...)`). Los correos se diseñan como componentes React renderizados con `renderToStaticMarkup`:

```ts
// app/mail/OrderConfirmedMail.ts
import { Mailable } from '@grv/core'
import { Order } from '@/models/Order'

export class OrderConfirmedMail extends Mailable {
  constructor(private order: Order) {
    super()
  }

  subject() {
    return `Orden #${this.order.id} confirmada`
  }

  view() {
    return { component: 'Emails/OrderConfirmed', props: { order: this.order } }
  }
}

// Envío directo o encolado en Cloudflare Queues
await Mail.to(user.email).send(new OrderConfirmedMail(order))
await Mail.to(user.email).queue(new OrderConfirmedMail(order))
```

### Notifications (Multicanal)
Permite notificar a usuarios por múltiples canales (`mail`, `database`, `webhook`, `slack`, `whatsapp`) desde una sola clase:

```ts
// app/notifications/OrderShippedNotification.ts
import { Notification } from '@grv/core'
import { Order } from '@/models/Order'
import { OrderShippedMail } from '@/mail/OrderShippedMail'

export class OrderShippedNotification extends Notification {
  constructor(private order: Order) {
    super()
  }

  via() {
    return ['mail', 'database'] as const
  }

  toMail() {
    return new OrderShippedMail(this.order)
  }

  toDatabase() {
    return {
      title: `Tu orden #${this.order.id} fue enviada`,
      order_id: this.order.id,
    }
  }
}

// Uso en cualquier Action o Job
await user.notify(new OrderShippedNotification(order))
```
Las notificaciones de tipo `database` se almacenan en D1 y pueden exponerse automáticamente en React (campana de notificaciones) mediante `SharePropsMiddleware`.

### Realtime / Broadcasting (Cliente y Protocolo estilo *Laravel Echo*)
GRV incluye la capa de **Broadcasting** en backend y los hooks **Echo** en React con **drivers intercambiables** (compatible con Pusher, Reverb, Ably o un servidor WebSocket propio compatible con el protocolo Pusher).

> **Alcance:** El servidor WebSocket tipo Pusher basado en Cloudflare Durable Objects se desarrollará como un **proyecto independiente** del ecosistema *Groove* y queda fuera del alcance de GRV Framework. GRV solo se conecta a él mediante su driver de Broadcasting.

1. **Autorización de canales privados y de presencia (`routes/channels.ts`):**
   ```ts
   import { Broadcast } from '@grv/core'
   import { Order } from '@/models/Order'

   Broadcast.channel('orders.:orderId', async (user, { orderId }) => {
     return Order.where('id', orderId).where('user_id', user.id).exists()
   })

   Broadcast.presence('room.:roomId', (user) => ({
     id: user.id,
     name: user.name,
   }))
   ```

2. **Emitir eventos desde cualquier Action, Handler o Job:**
   ```ts
   await Broadcast.to(`orders.${order.id}`).emit('OrderUpdated', {
     status: order.status,
   })
   ```

3. **Escuchar en React (`@grv/react`, estilo *Laravel Echo*):**
   ```tsx
   import { useEcho, usePresence } from '@grv/react'

   // Canal privado con reconexión automática y tipos inferidos
   useEcho(`orders.${order.id}`).listen('OrderUpdated', (payload) => {
     setStatus(payload.status)
   })

   // Canal de presencia (quién está conectado en tiempo real)
   const { members } = usePresence(`room.${roomId}`)
   ```

---

## 12. Utilidades y "Baterías Incluidas" (*Laravel Standard Library* para Edge)

Todas implementadas sobre **Web Standards y Bindings nativos de Cloudflare** (cero dependencias C++ de Node):

| Módulo | API *Laravel Way* | Implementación en Cloudflare Workers |
| :--- | :--- | :--- |
| **Encryption** | `Crypt.encrypt(val)`, `Crypt.decrypt(payload)` | Web Crypto API (`AES-256-GCM`) usando `APP_KEY` |
| **Hashing** | `Hash.make(pass)`, `Hash.check(pass, hash)` | Web Crypto (`PBKDF2` / `Scrypt`) + timing-safe compare |
| **Cache** | `Cache.remember(key, ttl, fn)`, `Cache.put()`, `Cache.forget()` | Cloudflare **KV** / Workers **Cache API** (`MemoryCache` en tests) |
| **Events** | `Event.dispatch(new OrderPaid(order))` + Listeners | Síncronos o encolados automáticamente en **Cloudflare Queues** |
| **Image Manipulation** | `Image.from(file).resize(800).format('webp').toBuffer()` | **Cloudflare Images Binding** nativo (sin `sharp` ni binarios nativos) |
| **HTTP Client** | `Http.withToken(t).retry(3, 200).timeout(5000).post(url, data)` | Wrapper fluido sobre `fetch` nativo + `Http.fake(...)` en Vitest |
| **Rate Limiting** | `RateLimiter.for('api', ...)` / `.middleware('throttle:60,1')` | **Cloudflare Rate Limiting Binding** nativo (o KV sliding window) |
| **Search** *(estilo Scout)* | `Product.search('teclado').paginate()` | Drivers intercambiables: **D1 FTS5** nativo, **Meilisearch**, **Algolia** o **Cloudflare Vectorize** (búsqueda semántica IA) |
| **Strings & Helpers** | `Str.slug()`, `Str.uuid()`, `Str.camel()`, `Str.mask()`, `tap()`, `retry()`, `blank()` | Funciones puras tree-shakeables en `@grv/core` |
| **Collections** | `collect(items).groupBy('role').pluck('email').unique()` | Wrapper inmutable y 100% tipado sobre arrays |
| **Task Scheduling** | `Schedule.job(SyncJob).everyFiveMinutes().withoutOverlapping()` | Sincronizado con **Cloudflare Cron Triggers** + lock en KV *(ver Sección 9)* |

---

## 13. Estructura de un Proyecto Usuario

Convención fija y predecible para humanos y agentes de IA:

```text
mi-app/
├── app/
│   ├── actions/          # Lógica atómica reutilizable (1 archivo = 1 única lógica, ej. GetUserById)
│   ├── handlers/         # 1 Route = 1 Handler (orquesta Actions y devuelve Response)
│   ├── jobs/             # Tareas asíncronas (Cloudflare Queues)
│   ├── models/           # Modelos Eloquent (extends Model)
│   ├── policies/         # Reglas puras de autorización
│   ├── requests/         # FormRequests (validación + autorización)
│   └── pages/            # Vistas React (reciben props tipadas)
├── database/
│   └── migrations/       # Migraciones SQL / SchemaBuilder
├── routes/
│   ├── web.ts            # Rutas SSR / Inertia
│   └── api.ts            # Endpoints JSON opcionales
├── .framework/
│   └── manifest.json     # Índice autogenerado para IA (rutas, modelos, tablas)
└── framework.config.ts   # Configuración mínima (genera wrangler.toml)
```

---

## 14. Testing Instantáneo (Cero Fricción)

Gracias a que todo corre sobre Web Standards y drivers intercambiables:
- Los tests corren con **Vitest** en milisegundos, sin Docker y sin levantar Wrangler.
- `setupTestApp()` inyecta automáticamente:
  - `SqliteMemoryDriver` para el ORM (corre las migraciones en RAM).
  - `MemoryCache`, `MemoryStorage` y `FakeQueue` (permite aserciones como `Queue.assertDispatched(SendOrderEmail)`).

---

## 15. Distribución y Desarrollo del Framework (Flujo tipo `laravel new`)

Es clave separar **cómo lo usa el desarrollador final** de **cómo desarrollas tú el framework**:

### A. Experiencia del Usuario Final (`fw new mi-app` / `pnpm create fw mi-app`)
Igual que en Laravel (`laravel new` + `vendor/laravel/framework`), el proyecto que se crea es **un repositorio simple y limpio (NO un monorepo)** que solo contiene el boilerplate de negocio, mientras que todo el framework vive oculto en `node_modules/`:

```text
mi-app/                       # Creado con `fw new mi-app`
├── app/                      # Tu lógica de negocio (models, handlers, actions, requests, pages, policies, jobs)
├── database/migrations/
├── routes/
├── node_modules/
│   └── @grv/                  # Todo el framework instalado aquí (core, orm, react, cli, testing)
├── framework.config.ts
└── package.json              # Solo depende de @grv/core, @grv/orm, @grv/react, @grv/cli
```

### B. Repositorio Interno del Framework (Donde tú lo construyes)
Para desarrollar y publicar los paquetes de forma ordenada, el **repo del framework** sí es un monorepo (`pnpm` + `Turborepo`):

```text
framework-repo/
├── packages/
│   ├── core/          # @grv/core — Hono runtime, RequestContext (ALS), Route, Middlewares, Facades, Auth/RBAC
│   ├── orm/           # @grv/orm — Model (Eloquent), QueryBuilder, Relaciones, Drivers (D1/SQLite), Migraciones
│   ├── react/         # @grv/react — React 19 SSR + protocolo Inertia, plugin Vite, <Link>, <Can>, useForm()
│   ├── cli/           # @grv/cli — CLI estilo artisan (dev, build, deploy, migrate, make:*, route:list, manifest)
│   ├── testing/       # @grv/testing — setupTestApp(), drivers in-memory, actingAs(), aserciones HTTP/Queue
│   └── create-fw/     # Instalador CLI (`pnpm create fw mi-app` / `fw new mi-app`)
└── templates/
    └── default/       # El boilerplate limpio que `create-fw` copia al crear un proyecto nuevo
```

- **Solo necesitas 1 repositorio** para todo el framework (`packages/*` + `create-fw` + `templates/default`), evitando que el boilerplate se desincronice con los paquetes.
- **En desarrollo:** pruebas `templates/default` contra los paquetes locales.
- **Al publicar:** subes `@grv/*` y `create-fw` a npm; el usuario corre `pnpm create fw mi-app` y obtiene un repositorio nuevo e independiente con el boilerplate puro y el framework dentro de `node_modules/`.

---

## 16. Hoja de Ruta del MVP

| Fase | Alcance | Entregable clave |
| :--- | :--- | :--- |
| **Fase 1: Core + Context** | Wrapper de Hono, `RequestContext` (`AsyncLocalStorage`), manejo de errores y `Route`. | Servidor mínimo corriendo en Cloudflare Workers + tests en Vitest. |
| **Fase 2: ORM Eloquent** | `DatabaseDriver` (D1 + SQLite in-memory), `QueryBuilder<T>`, `Model` con `where`, `create`, `save`, `delete` y `with()`. | CRUD completo tipado sin escribir SQL manual. |
| **Fase 3: React SSR + Inertia** | Integración con `@cloudflare/vite-plugin`, `view('Page', props)`, hidratación cliente y navegación parcial. | App full-stack renderizando React SSR en Workers en un solo build. |
| **Fase 4: Facades + CLI** | `Cache`, `Storage`, `Queue`, `Auth`, CLI (`fw dev`, `fw migrate`, `fw make:model`) y generador de `.framework/manifest.json`. | Experiencia completa "Laravel Way" lista para desarrollo asistido por IA. |
