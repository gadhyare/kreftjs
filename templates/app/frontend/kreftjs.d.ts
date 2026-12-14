// Type definitions for Kreft 0.0.22-beta
// Use from TypeScript or for editor hints in plain JavaScript (// @ts-check).

export interface Signal<T> { value: T }
export interface Derived<T> { readonly value: T }
export interface WritableDerived<T> { value: T }
export type Source<T> = Signal<T> | Derived<T> | (() => T)
export type Stop = () => void

export interface WatchOptions { immediate?: boolean; deep?: boolean; flush?: 'pre' | 'post' | 'sync' }

/** A value loaded with `load x = …` or Kreftjs.resource(() => …) */
export interface Resource<T> {
  data: T | null
  loading: boolean
  error: any
  loaded: boolean
  reload(): Promise<T | undefined>
}

/** Every store gets these (hidden from loops and from saving) */
export interface StoreTools<T> {
  readonly $name: string
  /** Put every value back to how it started */
  $reset(): void
  /** Change several values at once */
  $patch(change: Partial<T> | ((store: T) => void)): void
  /** Run fn whenever any value changes */
  $watch(fn: (values: T, store: T) => void): Stop
}
export type Store<T> = T & StoreTools<T>

export interface Storage {
  has(key: string): boolean
  get<T = any>(key: string, fallback?: T): T
  set(key: string, value: any): void
  remove(key: string): void
  clear(): void
  keys(): string[]
}

export interface ApiOptions {
  /** put in front of every address, like '/api' */
  base?: string
  headers?: Record<string, string>
  /** ms, default 30000 */
  timeout?: number
  query?: Record<string, any>
  /** true: get { data, status, headers } instead of only the data */
  full?: boolean
  signal?: AbortSignal
  credentials?: RequestCredentials
  /** the Bearer token: a value, or a function that may return a promise (`() => secure.get('auth.token')`) */
  token?: string | null | (() => string | null | undefined | Promise<string | null | undefined>)
  /** read the Bearer token from `secure` under this key before each request, like 'auth.token' */
  secureToken?: string
  body?: any
  /** optional local request handler (used by offline SQLite apps; return undefined to use fetch) */
  handler?: (request: { method: string; url: string; headers: Record<string, string>; body?: any }) => any
  [key: string]: any
}
export interface SecureOptions {
  /** ask for Face ID, Touch ID or a fingerprint to read or write it (phone only) */
  biometrics?: boolean
  /** the sentence shown while asking, with biometrics */
  prompt?: string
  /** when the item can be read on iOS; default 'unlocked' */
  when?: 'unlocked' | 'unlocked-this-device' | 'after-first-unlock' | 'after-first-unlock-this-device' | 'passcode-this-device'
}
/**
 * Secrets: the iOS Keychain / Android Keystore on a phone (`kreft expo:build`); memory only in a browser.
 * Keys use letters, digits, ".", "-" and "_"; a value is JSON of at most 2048 bytes.
 */
export interface Secure {
  get<T = any>(key: string, fallback?: T, options?: SecureOptions): Promise<T>
  /** null or undefined removes the item */
  set<T = any>(key: string, value: T, options?: SecureOptions): Promise<T>
  delete(key: string): Promise<boolean>
  remove(key: string): Promise<boolean>
  has(key: string, options?: SecureOptions): Promise<boolean>
  /** true when values reach the Keychain / Keystore; false when they are kept in memory only */
  available(): Promise<boolean>
  canUseBiometrics(): boolean
}
export interface Api {
  get<T = any>(url: string, options?: ApiOptions): Promise<T>
  delete<T = any>(url: string, options?: ApiOptions): Promise<T>
  post<T = any>(url: string, body?: any, options?: ApiOptions): Promise<T>
  put<T = any>(url: string, body?: any, options?: ApiOptions): Promise<T>
  patch<T = any>(url: string, body?: any, options?: ApiOptions): Promise<T>
  head(url: string, options?: ApiOptions): Promise<any>
  request<T = any>(method: string, url: string, options?: ApiOptions): Promise<T>
  /** change the settings of this client */
  setup(options: ApiOptions): Api
  /** a new client with its own settings */
  create(options: ApiOptions): Api
  before(fn: (request: { method: string; url: string; headers: Record<string, string>; body?: any }) => any): Stop
  after(fn: (response: any) => any): Stop
  onError(fn: (error: ApiError) => any): Stop
}
export declare class ApiError extends Error {
  status: number
  data: any
  /** Standard validation errors: { email: ['The email field is required.'] } */
  errors: Record<string, string[]>
  /** true when the request was cancelled: its signal aborted, or its component was removed */
  cancelled?: boolean
}

export interface Bus {
  on(name: string, fn: (...args: any[]) => void): Stop
  once(name: string, fn: (...args: any[]) => void): Stop
  off(name: string, fn?: (...args: any[]) => void): void
  send(name: string, ...args: any[]): void
}

/** Kreftjs.table('posts'): the rows of a table served by `kreftjs dev --db` / `kreftjs serve --db` */
export interface TableQuery {
  _limit?: number
  _page?: number
  /** columns to sort by; a leading - sorts backwards: '-created_at,title' */
  _sort?: string
  /** search every text column */
  q?: string
  /** column = value, or column_gte / _lte / _gt / _lt / _ne / _like */
  [filter: string]: any
}
export interface Table<T = any> {
  readonly name: string
  all(query?: TableQuery, options?: ApiOptions): Promise<T[]>
  find(id: string | number, options?: ApiOptions): Promise<T>
  /** how many rows match (from the X-Total-Count header) */
  count(query?: TableQuery): Promise<number>
  create(data: Partial<T>, options?: ApiOptions): Promise<T>
  update(id: string | number, data: Partial<T>, options?: ApiOptions): Promise<T>
  patch(id: string | number, data: Partial<T>, options?: ApiOptions): Promise<T>
  remove(id: string | number, options?: ApiOptions): Promise<void>
}

/** Validation rules: 'required|min:3|max:120', 'required|email', 'nullable|integer|between:1,10', or functions */
export type Rule = string | ((value: any, data: any) => true | string | void)
export type Rules = Record<string, string | Rule[]>
export type Errors = Record<string, string[]>
export interface ValidateOptions {
  /** your own words: { 'title.required': 'Write a title', email: '…' } */
  messages?: Record<string, string>
  /** field names in messages: { first_name: 'first name' } */
  names?: Record<string, string>
  /** check only these fields */
  only?: string | string[]
  /** Kreftjs.form: show errors while typing from the start, not only after the first submit */
  live?: boolean
}
export interface FormTools<T> {
  readonly $errors: Errors
  readonly $valid: boolean
  readonly $busy: boolean
  readonly $submitted: boolean
  /** the first message for a field, or '' */
  $error(field: keyof T & string): string
  $values(): T
  /** check every field (or one); true when there are no mistakes */
  $check(field?: keyof T & string): boolean
  /** show errors from somewhere else, like an ApiError or { title: ['…'] } */
  $setErrors(errors: Errors | { errors: Errors }): void
  /** back to the starting values (or to new ones), errors cleared */
  $reset(values?: Partial<T>): void
  /** checks the rules; only then calls send(values). A 422 ApiError fills $errors. false when it didn't send or the server refused */
  $submit<R>(send?: (values: T) => Promise<R> | R): Promise<R | true | false>
}
export type Form<T> = T & FormTools<T>

export interface ActionState {
  /** true while the async action is executing */
  readonly loading: boolean
  /** alias for loading */
  readonly pending: boolean
  /** error message string if the action threw an error, or null */
  readonly error: string | null
  /** validation error dictionary if the action threw a 422 ApiError or validation error, or null */
  readonly errors: Record<string, string[]> | null
  /** reset loading, error, and errors back to clean state */
  reset(): void
}

export type ActionFn<A extends any[] = any[], R = any> = ((...args: A) => Promise<R> | R) & ActionState

export interface Selection<T = any> {
  readonly ids: (string | number)[]
  readonly count: number
  readonly all: boolean
  has(idOrItem: string | number | T): boolean
  toggle(idOrItem: string | number | T): void
  toggleAll(): void
  select(...idOrItems: (string | number | T)[]): void
  deselect(...idOrItems: (string | number | T)[]): void
  clear(): void
}

export interface Theme {
  /** 'auto' | 'dark' | 'light' */
  readonly current: 'auto' | 'dark' | 'light'
  /** true when dark mode is currently active (explicit or via system prefers-color-scheme) */
  readonly dark: boolean
  readonly isDark: boolean
  /** toggle between light and dark modes */
  toggle(): void
  /** set mode explicitly to 'dark', 'light', or 'auto' (system preference) */
  set(mode: 'auto' | 'dark' | 'light'): void
}

/* ---------------- components ---------------- */
export type PropType = StringConstructor | NumberConstructor | BooleanConstructor | ArrayConstructor | ObjectConstructor | FunctionConstructor
export interface PropOptions { type?: PropType | PropType[]; default?: any; required?: boolean; validator?: (v: any) => boolean }

export interface Context {
  send: (event: string, ...args: any[]) => void
  attrs: Record<string, any>
  slots: Record<string, any>
  expose: (o: object) => void
}

/** An object component: plain values are state, getters are derived values, functions are actions */
export interface ComponentDef {
  template?: string
  templateUrl?: string
  props?: string[] | Record<string, PropType | PropType[] | PropOptions>
  events?: string[] | Record<string, any>
  components?: Record<string, Component>
  directives?: Record<string, Directive>
  init?: (props: any, ctx: Context) => object | void
  watch?: Record<string, ((value: any, old: any) => void) | string | { handler: Function | string; deep?: boolean; immediate?: boolean }>
  share?: object | (() => object)
  receive?: string[] | Record<string, string | { from?: string; fallback?: any }>
  saved?: string | string[]
  passAttrs?: boolean
  start?(): void | Promise<void>
  ready?(): void
  update?(): void
  show?(): void
  hide?(): void
  destroy?(): void
  destroyed?(): void
  [key: string]: any
}
/** A component: an object, an init function, a lazy() loader or the address of a .kreft file */
export type Component = ComponentDef | ((props: any, ctx: Context) => object | void) | LazyComponent | string
export interface LazyComponent { __loader: () => Promise<any> }

export interface DirectiveBinding { value: any; oldValue: any; arg?: string; modifiers: Record<string, boolean>; instance: any }
export type Directive = ((el: HTMLElement, binding: DirectiveBinding) => void) | {
  ready?(el: HTMLElement, binding: DirectiveBinding): void
  update?(el: HTMLElement, binding: DirectiveBinding): void
  destroy?(el: HTMLElement, binding: DirectiveBinding): void
}

export interface App {
  readonly version: string
  globals: Record<string, any>
  component(name: string): Component | undefined
  component(name: string, def: Component): App
  components(prefix: string, dir: string): App
  directive(name: string): Directive | undefined
  directive(name: string, def: Directive): App
  share(key: string | symbol, value: any): App
  use(plugin: { install(app: App, ...options: any[]): any } | ((app: App, ...options: any[]) => any), ...options: any[]): App
  mount(target: string | Element): any
  unmount(): void
}

/* ---------------- router ---------------- */
export interface RouteRecord {
  path: string
  component?: Component
  name?: string
  /** true: params become props; an object: fixed props; a function: (route) => props */
  props?: boolean | Record<string, any> | ((route: Route) => Record<string, any>)
  meta?: Record<string, any> & { title?: string }
  redirect?: string | RouteTarget | ((route: Route) => string | RouteTarget)
  guard?: Guard
  /** Child routes, shown in the page's own <kreft-view> */
  children?: RouteRecord[]
  /** The layout for this route and its children: 'admin' → layouts/admin.kreft, a .kreft path, a component, or false for none */
  layout?: string | Component | false
}
export interface Route {
  readonly path: string
  readonly fullPath: string
  readonly params: Record<string, string>
  readonly query: Record<string, string | string[]>
  readonly hash: string
  readonly name: string | null
  readonly meta: Record<string, any>
  /** set while an error page shows (an unknown address, or abort()) */
  readonly error: { status: number; message: string } | null
}
/** with no path and no name, { query } or { hash } stays on the current page: $router.replace({ query: { q } }) */
export type RouteTarget = string | { path?: string; name?: string; params?: Record<string, any>; query?: Record<string, any>; hash?: string }
export type Guard = (to: Route, from: Route) => boolean | void | RouteTarget | Promise<boolean | void | RouteTarget>
export interface Router {
  readonly route: Route
  /** shows errors/<status>.kreft for this address: abort(403, 'Only the owner can see this.') */
  abort(status?: number, message?: string): void
  readonly routes: RouteRecord[]
  go(to: RouteTarget | number): Promise<void> | void
  /** the same as go(to), for those used to Vue Router and Next */
  push(to: RouteTarget): Promise<void>
  replace(to: RouteTarget): Promise<void>
  back(): void
  forward(): void
  href(to: RouteTarget): string
  resolve(to: RouteTarget): Route
  before(guard: Guard): Stop
  /** a middleware name the routes can use: router.middleware('admin', (to) => isAdmin() || '/') */
  middleware(name: string, fn: RouteMiddleware): Router
  after(fn: (to: Route, from: Route) => void): Stop
  ready(): Promise<void>
  /** is there a route with this name? router.has('tests.index') (Route.dev pages are missing from a built app) */
  has(name: string): boolean
  install(app: App): void
}
/** routes/web.kreft: `Route` is there without an import */
export interface RouteEntry {
  name(name: string): RouteEntry
  title(title: string): RouteEntry
  description(description: string): RouteEntry
  seo(options: SeoOptions | string): RouteEntry
  meta(meta: Record<string, any>): RouteEntry
  layout(layout: string | false): RouteEntry
  middleware(...names: (string | string[])[]): RouteEntry
  withoutMiddleware(...names: string[]): RouteEntry
  props(props: boolean | Record<string, any> | ((route: Route) => Record<string, any>)): RouteEntry
  children(fn: (route: RouteFile) => void): RouteEntry
}
export interface RouteGroup {
  prefix(prefix: string): RouteGroup
  middleware(...names: (string | string[])[]): RouteGroup
  name(name: string): RouteGroup
  layout(layout: string | false): RouteGroup
  title(title: string): RouteGroup
  description(description: string): RouteGroup
  seo(options: SeoOptions | string): RouteGroup
  meta(meta: Record<string, any>): RouteGroup
  group(fn: (route: RouteFile) => void): RouteFile
}
export interface RouteFile {
  /** a page: Route.view('/posts/:id', 'pages/Post.kreft') — :id reaches the page as a prop */
  view(path: string, component: string | Component): RouteEntry
  get(path: string, component: string | Component): RouteEntry
  redirect(from: string, to: string): void
  fallback(component: string | Component): RouteEntry
  group(attributes: { prefix?: string; middleware?: string | string[]; name?: string; layout?: string | false; meta?: Record<string, any> } | ((route: RouteFile) => void), fn?: (route: RouteFile) => void): RouteFile
  prefix(prefix: string): RouteGroup
  middleware(...names: (string | string[])[]): RouteGroup
  name(name: string): RouteGroup
  layout(layout: string | false): RouteGroup
  title(title: string): RouteGroup
  description(description: string): RouteGroup
  seo(options: SeoOptions | string): RouteGroup
  /** pages for the developer only (the error monitor, tests/): kreft dev shows them, a built app leaves them out */
  dev(fn: (route: RouteFile) => void): RouteFile
}
/** a middleware for routes: true (or nothing) goes on, false stays, an address goes there instead */
export type RouteMiddleware = (to: Route, from: Route, ...args: string[]) => boolean | string | object | void | Promise<boolean | string | object | void>

export interface RouterOptions {
  /** route objects, or route files: 'routes/web.kreft' / ['routes/web.kreft', 'routes/admin.kreft'] (both can be mixed) */
  routes: RouteRecord[] | string | (string | RouteRecord)[]
  /** the names routes use in .middleware(…): { auth: (to) => auth.token ? true : '/login' } */
  middleware?: Record<string, RouteMiddleware>
  mode?: 'history' | 'hash'
  base?: string
  scrollToTop?: boolean
  /** The layout every page goes in: 'app' → layouts/app.kreft (a page's `layout x`, or a route's `layout`, wins) */
  layout?: string | Component | false
  /** Names for layouts that live elsewhere: { admin: 'views/AdminShell.kreft' } */
  layouts?: Record<string, string | Component>
  /** The folder with the error pages (errors/404.kreft, 403, 500…): unknown addresses show 404.kreft, abort(…) the others */
  errors?: string | boolean
}

/* ---------------- Kreft ---------------- */
/** a real-time channel: Kreftjs.channel('news'), Kreftjs.private('orders.1'), Kreftjs.presence('chat.lobby') */
export interface EchoChannel<Member = any> {
  readonly name: string
  readonly kind: 'public' | 'private' | 'presence'
  readonly subscribed: boolean
  /** presence channels: who is here now (reactive) */
  readonly members: Signal<Member[]>
  /** presence channels: this browser's member data */
  readonly me: { user_id: string; user_info: Member } | null
  listen<T = any>(event: string | string[], callback: (data: T, message: { event: string; channel: string; data: T; user_id?: string }) => void): this
  listenToAll(callback: (event: string, data: any) => void): this
  stopListening(event: string | string[], callback?: (...args: any[]) => void): this
  /** notifications sent with via() → ['broadcast'] */
  notification<T = any>(callback: (notification: T & { id: string; type: string }) => void): this
  subscribedTo(callback: (data: any) => void): this
  error(callback: (error: { message: string; code?: number; status?: number }) => void): this
  /** a client event to the others on this private or presence channel */
  whisper(event: string, data?: any): this
  listenForWhisper<T = any>(event: string, callback: (data: T, message: { user_id?: string }) => void): this
  here(callback: (members: Member[]) => void): this
  joining(callback: (member: Member) => void): this
  leaving(callback: (member: Member) => void): this
  leave(): void
}
export interface EchoOptions {
  /** BROADCAST_PATH of the server (default /broadcasting) */
  path?: string
  /** default /api/broadcasting/auth */
  authEndpoint?: string
  /** default ['websocket', 'sse'] */
  transports?: Array<'websocket' | 'sse'>
  /** another host:port for the WebSocket (default: this page's) */
  host?: string
  /** the API client that asks for channel tokens (default Kreftjs.api) */
  api?: Api
  reconnect?: boolean
  /** longest wait between reconnects in ms (default 30000) */
  maxDelay?: number
}
export interface Echo {
  readonly state: Signal<'idle' | 'connecting' | 'connected' | 'reconnecting' | 'offline'>
  setup(options: EchoOptions): Echo
  connect(): Echo
  disconnect(): Echo
  socketId(): string | null
  channel<M = any>(name: string): EchoChannel<M>
  private<M = any>(name: string): EchoChannel<M>
  join<M = any>(name: string): EchoChannel<M>
  leave(name: string): Echo
  leaveAll(): Echo
  channels(): string[]
  onState(callback: (state: string, previous: string) => void): () => void
}

export interface KreftStatic {
  /** the phone UI kit's native API (needs kreftjs-native.js) */
  native: Native
  /** the built-in icons of the edge components */
  edgeIcons: EdgeIcons
  readonly version: string
  /** PUBLIC_ values from .env (also `env` in .kreft files). Never secrets: those stay in server code */
  readonly env: Readonly<Record<string, string>>
  /** true when running inside an Electron desktop window */
  readonly isElectron: boolean
  /** true inside a Tauri window. */
  readonly isTauri: boolean
  /** window.kreftDesktop: the same desktop functions in an Electron and a Tauri window (window, dialogs, notify, menu, tray, updates, Rust commands); null in a browser */
  readonly desktop: DesktopBridge | null
  /** What this app is built for (kreft build --target). Anything but 'web' starts only inside its own shell, not in a plain browser */
  readonly target: 'web' | 'electron' | 'tauri' | 'desktop' | 'mobile' | 'harmony' | 'tv' | 'extension'
  /** The native shell this page runs in, or null in a plain web browser */
  readonly shell: 'electron' | 'tauri' | 'capacitor' | 'harmony' | 'webos' | 'tizen' | 'extension' | null
  /** true when running with Vite (dev server or production build) */
  readonly isVite: boolean
  __makeDef(parts: any, values?: any): ComponentDef
  __registerDef(path: string, def: any): any
  __hotDef(id: string, newDef: any): boolean
  /** the error page for this address: abort(404), abort(403, 'Only the owner can see this.') (also `abort` in .kreft files) */
  abort(status?: number, message?: string): void
  app(root?: Component, props?: Record<string, any>): App
  lazy(loader: () => Promise<any>): LazyComponent
  load(url: string): Promise<ComponentDef>
  /** Compiles the text of a .kreft file into a component */
  compile(source: string, url?: string): Promise<ComponentDef>
  /** Strips TypeScript type annotations, interfaces, type aliases and enums from source code while preserving line numbers */
  stripTypeScript(source: string): string
  /** The template engine: a view and data → an HTML string */
  render(view: string, data?: Record<string, any>, options?: { components?: Record<string, Component>; directives?: Record<string, Directive> }): string

  signal<T>(value: T): Signal<T>
  state<T extends object>(obj: T): T
  derived<T>(get: () => T): Derived<T>
  derived<T>(options: { get: () => T; set: (v: T) => void }): WritableDerived<T>
  readonly<T extends object>(obj: T): Readonly<T>
  isSignal(v: any): v is Signal<any>
  isState(v: any): boolean
  read<T>(v: T | Signal<T>): T
  unwrap<T>(v: T): T
  raw<T>(v: T): T

  saved<T>(key: string, initial: T | (() => T)): Signal<T>
  session<T>(key: string, initial: T | (() => T)): Signal<T>
  secure: Secure
  query<T>(paramName: string, initial: T | (() => T)): Signal<T>
  storage: Storage
  sessionStorage: Storage
  toggle<T>(list: T[], item: T, key?: keyof T | string): boolean
  copy(text: unknown): Promise<boolean>
  online: Signal<boolean>
  media(query: string): Signal<boolean>
  api: Api
  ApiError: typeof ApiError
  resource<T>(load: () => Promise<T>, options?: { initial?: T }): Resource<T>
  /** a server action of backend/app/Actions/ by name: Kreftjs.action('posts/create')({ title }) */
  action<T = any, I = any>(name: string): (input?: I, options?: Record<string, any>) => Promise<T>
  /** server actions as properties: Kreftjs.actions.posts.create({ title }) (a 422 throws an ApiError with .errors) */
  readonly actions: { [file: string]: { [name: string]: (input?: any, options?: Record<string, any>) => Promise<any> } & any }
  /** the real-time connection (made on the first channel) */
  readonly echo: Echo
  /** a second real-time connection with its own settings */
  realtime(options?: EchoOptions): Echo
  /** a public channel */
  channel<M = any>(name: string): EchoChannel<M>
  /** a private channel (routes/channels.js decides who may listen) */
  private<M = any>(name: string): EchoChannel<M>
  /** a presence channel: .here(), .joining(), .leaving(), .members (Kreftjs.echo.join does the same) */
  presence<M = any>(name: string): EchoChannel<M>
  leaveChannel(name: string): Echo
  table<T = any>(name: string, options?: { api?: Api; base?: string }): Table<T>
  /** {} when everything is fine, otherwise { field: ['message', …] } — standard 422 errors shape */
  validate: ((data: Record<string, any>, rules: Rules, options?: ValidateOptions) => Errors) & { messages: Record<string, any> }
  form<T extends object>(values: T, rules?: Rules, options?: ValidateOptions): Form<T>
  /** reactive multi-row selection for tables & bulk actions */
  selection<T = any>(itemsSource: T[] | (() => T[]), key?: string): Selection<T>
  /** reactive theme controller (dark/light/auto, toggle, system detection) */
  theme: Theme
  slug(text: string): string

  watch<T>(source: Source<T> | object | Source<any>[], cb: (value: T, old: T, onCleanup: (fn: () => void) => void) => void, options?: WatchOptions): Stop
  effect(fn: (onCleanup: (fn: () => void) => void) => void, options?: WatchOptions): Stop
  tick(fn?: () => void): Promise<void>
  onCleanup(fn: () => void): void

  store<T extends object>(name: string, obj: T, options?: { saved?: boolean | string[] }): Store<T>
  store<T extends object = any>(name: string): Store<T>
  bus: Bus
  createBus(): Bus
  share(key: string | symbol, value: any): void
  receive<T = any>(key: string | symbol, fallback?: T): T

  onReady(fn: () => void): void
  onUpdate(fn: () => void): void
  onShow(fn: () => void): void
  onHide(fn: () => void): void
  onDestroy(fn: () => void): void
  onDestroyed(fn: () => void): void
  onMounted(fn: () => void): void
  onUnmounted(fn: () => void): void
  onBeforeUnmount(fn: () => void): void
  onUpdated(fn: () => void): void
  /** creates a timer that automatically cleans up when the component is unmounted */
  useInterval(fn: () => void, ms?: number): () => void
  useTimeout(fn: () => void, ms?: number): () => void
  /** inactivity watchdog: tracks user interaction and auto-redirects upon session expiration */
  useInactivityTimer(options?: number | InactivityTimerOptions): { reset: () => void; stop: () => void; timeoutMs: number }
  /** in `kreft dev`: what removed components left running (window/document listeners, intervals); empty otherwise */
  leaks(): Array<{ component: string; what: string }>

  router(options: RouterOptions): Router
  currentRoute(): Route | null
  currentRouter(): Router | null

  /** updates <title>, <meta>, <link rel="canonical">, openGraph, twitter cards and JSON-LD */
  seo(options: SeoOptions | string): void
  useSeo(options: SeoOptions | string): void

  /** all-platform animation engine (Web, Mobile, Tablet/Foldable, Desktop, TV) */
  animate: {
    run(target: Element | Element[] | NodeList | string | null, presetOrKeyframes?: string | Keyframe[], options?: { duration?: number; delay?: number; easing?: string; direction?: PlaybackDirection; fill?: FillMode; iterations?: number; force?: boolean }): Promise<void>
    stagger(target: Element | Element[] | NodeList | string | null, presetOrKeyframes?: string | Keyframe[], options?: { stagger?: number; duration?: number; delay?: number; easing?: string; direction?: PlaybackDirection; fill?: FillMode; iterations?: number; force?: boolean }): Promise<void>
    spring(from: number, to: number, onUpdate: (value: number) => void, options?: { stiffness?: number; damping?: number; mass?: number; velocity?: number; precision?: number; force?: boolean }): { stop(): void; promise: Promise<number> }
    register(name: string, definition: Keyframe[] | string): void
    readonly presets: string[]
    reducedMotion(): boolean
    setEnabled(enabled: boolean): void
  }

  /** HTML Security & XSS Sanitization utilities */
  cleanHtml(rawHtml: any, options?: { allowedTags?: string[]; allowedAttributes?: Record<string, string[]>; allowedSchemes?: string[] }): string
  sanitizeHtml(rawHtml: any, options?: { allowedTags?: string[]; allowedAttributes?: Record<string, string[]>; allowedSchemes?: string[] }): string
  stripTags(html: any): string
  escapeHtml(str: any): string
  unescapeHtml(str: any): string
  SafeHtml: {
    new (html: string): { __kreft_safe_html: true; toString(): string; toHtml(): string }
    raw(html: string): { __kreft_safe_html: true; toString(): string; toHtml(): string }
    clean(rawHtml: any, options?: any): { __kreft_safe_html: true; toString(): string; toHtml(): string }
    isSafe(value: any): boolean
  }

  // localization & i18n
  locale(lang?: string): string
  fallbackLocale(lang?: string): string
  locales(): string[]
  translations(localeOrDict: string | Record<string, any>, dict?: Record<string, any>): KreftStatic
  dir(locale?: string): 'rtl' | 'ltr'
  isRtl(locale?: string): boolean
  __(key: string, replace?: Record<string, any>, locale?: string): string
  t(key: string, replace?: Record<string, any>, locale?: string): string
  trans(key: string, replace?: Record<string, any>, locale?: string): string
  choice(key: string, count: number, replace?: Record<string, any>, locale?: string): string
  transChoice(key: string, count: number, replace?: Record<string, any>, locale?: string): string
  trans_choice(key: string, count: number, replace?: Record<string, any>, locale?: string): string
  hasTranslation(key: string, locale?: string): boolean
  formatNumber(value: number, options?: Intl.NumberFormatOptions, locale?: string): string
  formatCurrency(amount: number, currency?: string, locale?: string): string
  formatDate(date: Date | string | number, options?: Intl.DateTimeFormatOptions, locale?: string): string
  html(strings: TemplateStringsArray, ...values: any[]): { __kreft_safe_html: true; toString(): string; toHtml(): string }
}

export interface SeoOptions {
  title?: string
  description?: string
  keywords?: string | string[]
  author?: string
  robots?: string
  canonical?: string
  image?: string
  og?: {
    title?: string
    description?: string
    image?: string
    url?: string
    type?: string
    siteName?: string
  }
  twitter?: {
    card?: string
    title?: string
    description?: string
    image?: string
    site?: string
    creator?: string
  }
  schema?: Record<string, any> | string
  jsonLd?: Record<string, any> | string
}

/**
 * server/*.js — every exported function (get, post, put, patch, del, handle) gets this.
 *   /** @param {import('kreftjs').KreftServerContext} ctx *\/
 *   exports.get = (ctx) => ({ hello: ctx.query.name })
 */
export interface KreftServerContext {
  method: string
  path: string
  /** [id] parts of the file name: server/users/[id].js → { id: '5' } */
  params: Record<string, string>
  query: Record<string, string>
  /** JSON or form data (null for GET and DELETE) */
  body: any
  headers: Record<string, string | string[] | undefined>
  /** the database from --db or kreftjs.config.json, or null */
  db: null | {
    kind: 'sqlite' | 'mysql' | 'postgres'
    query<T = any>(sql: string, params?: any[]): Promise<T[]>
    run(sql: string, params?: any[]): Promise<{ changes: number; insertId: number | null }>
    exec(sql: string): Promise<void>
  }
  /** checks the rules; returns the data, or stops with 422 and { message, errors } */
  validate<T extends Record<string, any>>(data: T, rules: Record<string, string>, options?: ValidateOptions): T
  /** stops with an error: a message, or { field: ['message'] } */
  fail(status: number, detail?: string | Record<string, string[]>): never
  /** answer with another status or headers: return ctx.reply(201, row) */
  reply(status: number, data?: any, headers?: Record<string, string>): any
  /** process.env, with the values from .env */
  env: Record<string, string | undefined>
  req: any
  res: any
}

export interface DesktopBridge {
  readonly isElectron: boolean
  /** true in a Tauri window */
  readonly isTauri?: boolean
  /** Tauri: your #[tauri::command] functions (registered by Kreft), arguments in order: await kreftDesktop.commands.greet('Ada').
   *  Their types are in src-tauri/kreft-desktop.d.ts. */
  readonly commands?: Record<string, (...args: any[]) => Promise<any>>
  /** Electron: your function in electron/custom.js (ipcMain.handle('app:name', …); only "app:" channels work).
   *  Tauri: a Rust command by name, with its arguments as one object or in order ("app:name" works too). */
  invoke(channel: string, ...args: unknown[]): Promise<any>
  /** Listen to an event your native code sends (Electron: win.webContents.send('app:name', …); Tauri: app.emit("name", …)). Returns a function that stops listening. */
  on(channel: string, callback: (payload: any) => void): () => void
  /** Tauri: a global shortcut of the settings (shortcuts) was pressed. */
  onShortcut?(callback: (id: string) => void): () => void
  /** Tauri: a link like myapp://… opened the app (deepLinks.schemes), also the one that started it. */
  onDeepLink?(callback: (urls: string[]) => void): () => void
  /** Tauri: the app was opened again (app.singleInstance). */
  onSecondInstance?(callback: (args: string[]) => void): () => void
  /** Tauri: open a link in the system browser. */
  openExternal?(url: string): Promise<void>
  /** Tauri: the clipboard. */
  copyText?(text: string): Promise<void>
  readText?(): Promise<string>
  /** Tauri: the window. */
  setTitle?(title: string): Promise<void>
  setFullscreen?(on?: boolean): Promise<void>
  setAlwaysOnTop?(on?: boolean): Promise<void>
  startDragging?(): Promise<void>
  /** Show a system notification (needs notifications.enabled in config/electron.config.js or config/tauri.config.js). */
  notify(title: string, body?: string): Promise<boolean>
  /** A menu entry with an id was clicked. */
  onMenu(callback: (id: string) => void): () => void
  /** A tray entry with action "emit" was clicked. */
  onTray(callback: (id: string) => void): () => void
  /** Update events: update-available, update-not-available, update-downloaded, error. */
  onUpdate(callback: (event: { event: string; info: { version: string } | null }) => void): () => void
  checkForUpdates(): Promise<boolean>
  installUpdate(): Promise<void>
  getInfo(): Promise<{ name: string; version: string; platform: string; arch: string; isPackaged: boolean }>
  minimize(): Promise<void>
  maximize(): Promise<void>
  close(): Promise<void>
  showMessageBox(options: any): Promise<any>
  showOpenDialog(options: any): Promise<any>
  showSaveDialog(options: any): Promise<any>
}

export interface InactivityTimerOptions {
  timeout?: number
  warningTime?: number
  redirect?: string
  events?: string[]
  onWarning?: (info: { remainingMs: number; remainingMinutes: number }) => void
  onTimeout?: () => void
}

/* ---- kreftjs-native.js (the phone UI kit: kreft mobile:ui, or kreft new --mobile) ---- */
export interface NativeDeviceInfo { platform: 'android' | 'ios' | 'electron' | 'tauri' | 'web'; operatingSystem: string; osVersion: string; model: string; manufacturer: string; isVirtual: boolean; webViewVersion: string; screen: { width: number; height: number; pixelRatio: number }; [key: string]: any }
export interface NativePosition { timestamp: number; coords: { latitude: number; longitude: number; accuracy: number; altitude?: number | null; speed?: number | null; heading?: number | null } }
export interface NativeDialogs {
  alert(message: string, options?: { title?: string; button?: string }): Promise<void>
  confirm(message: string, options?: { title?: string; ok?: string; cancel?: string; danger?: boolean }): Promise<boolean>
  prompt(message: string, options?: { title?: string; value?: string; placeholder?: string; type?: string; ok?: string; cancel?: string }): Promise<string | null>
  actionSheet<T = any>(options: { title?: string; options: Array<string | { label: string; value?: T; danger?: boolean }>; cancel?: string }): Promise<T | string | null>
  toast(message: string, options?: { tone?: 'success' | 'error' | ''; position?: 'top' | 'bottom'; duration?: number }): void
}
export interface Native {
  platform(): 'android' | 'ios' | 'electron' | 'tauri' | 'web'
  isNative(): boolean
  isDesktop(): boolean
  isWeb(): boolean
  /** call a Capacitor plugin method; resolves with null when there is no such plugin (browser, or not installed) */
  plugin(name: string, method: string, options?: any): Promise<any>
  device: { info(): Promise<NativeDeviceInfo>; id(): Promise<string>; battery(): Promise<{ batteryLevel: number | null; isCharging: boolean | null }>; language(): Promise<string> }
  haptics: { impact(style?: 'light' | 'medium' | 'heavy'): Promise<any>; notification(type?: 'success' | 'warning' | 'error'): Promise<any>; selection(): Promise<any>; vibrate(ms?: number): Promise<any> }
  file: {
    pick(options?: { accept?: string; multiple?: boolean; capture?: string }): Promise<File[]>
    readText(file: File): Promise<string>
    readDataUrl(file: File): Promise<string>
    write(path: string, data: string, options?: { directory?: string; base64?: boolean }): Promise<{ uri: string; saved?: boolean }>
    read(path: string, options?: { directory?: string; base64?: boolean }): Promise<string | null>
    remove(path: string, options?: { directory?: string }): Promise<void>
    list(path?: string, options?: { directory?: string }): Promise<string[]>
    save(name: string, data: string | Blob, mime?: string): Promise<{ uri: string }>
  }
  system: {
    openUrl(url: string): Promise<boolean>
    share(options: { title?: string; text?: string; url?: string }): Promise<boolean>
    copy(text: string): Promise<boolean>
    paste(): Promise<string>
    network(): Promise<{ connected: boolean; connectionType: string }>
    app(): Promise<{ name: string; id: string; build: string; version: string }>
    statusBar(options: { color?: string; style?: 'light' | 'dark' | 'auto'; overlay?: boolean }): Promise<void>
    keyboard: { show(): Promise<any>; hide(): Promise<any> }
    hideSplash(): Promise<any>
    exit(): Promise<any>
  }
  /** the animated splash screen: minTime is how long (ms) it plays at least, counted from when it appears */
  splash: { config: { minTime: number; anim: string }; set(options: { minTime?: number; anim?: 'pulse' | 'zoom' | 'rise' | 'none' | '' }): void; hide(): Promise<void> }
  position: { get(options?: { accurate?: boolean; timeout?: number }): Promise<NativePosition | null>; watch(fn: (p: NativePosition) => void, options?: { accurate?: boolean }): Stop }
  dialog: NativeDialogs
  on(event: 'pause' | 'resume' | 'network' | 'urlOpen' | 'keyboardShow' | 'keyboardHide' | string, fn: (data?: any) => void): Stop
  emit(event: string, data?: any): void
  /** the newest handler gets the Android back button first; return false to pass it on. Returns a remover. */
  pushBack(fn: () => boolean | void): Stop
  back(): boolean
  safeArea(): { top: number; right: number; bottom: number; left: number }
  asset(path: string): string
  /** true for a dark colour, false for a light one, null when it is not #rgb or #rrggbb */
  isDarkColor(color: string): boolean | null
}
export interface EdgeButtonDef { icon?: string; text?: string; src?: string; label?: string; showLabel?: boolean; id?: string; badge?: number | string | boolean; disabled?: boolean; to?: string; onTap?: (item: EdgeButtonDef) => void }
export interface EdgeStore {
  top: { show: boolean; title: string; subtitle: string; back: boolean | 'auto'; bg: string; color: string; border: boolean; borderColor: string; height: number; center: boolean; elevated: boolean; blur: boolean; left: EdgeButtonDef[]; right: EdgeButtonDef[] }
  bottom: { show: boolean; items: EdgeButtonDef[]; bg: string; color: string; active: string; activeColor: string; indicatorColor: string; borderColor: string; indicator: 'pill' | 'line' | 'none'; labels: 'always' | 'active' | 'never'; border: boolean; height: number; floating: boolean; blur: boolean; haptics: boolean }
  setTop(options: Partial<EdgeStore['top']>): void
  setBottom(options: Partial<EdgeStore['bottom']>): void
  reset(): void
  hideBars(): void
  showBars(): void
}
export interface EdgeIcons { paths: Record<string, string>; add(name: string, path: string): void; has(name: string): boolean }

declare const Kreftjs: KreftStatic
export default Kreftjs

// ---- named exports (written by bin/esm.js) ----
// import { state, app } from 'kreftjs' (each one is the same as Kreftjs.<name>)
type KreftExport<N extends string> = N extends keyof KreftStatic ? KreftStatic[N] : unknown
export declare const ApiError: KreftExport<'ApiError'>
export declare const abort: KreftExport<'abort'>
export declare const action: KreftExport<'action'>
export declare const actions: KreftExport<'actions'>
export declare const animate: KreftExport<'animate'>
export declare const api: KreftExport<'api'>
export declare const app: KreftExport<'app'>
export declare const bus: KreftExport<'bus'>
export declare const channel: KreftExport<'channel'>
export declare const choice: KreftExport<'choice'>
export declare const cleanHtml: KreftExport<'cleanHtml'>
export declare const compile: KreftExport<'compile'>
export declare const copy: KreftExport<'copy'>
export declare const createBus: KreftExport<'createBus'>
export declare const currentRoute: KreftExport<'currentRoute'>
export declare const currentRouter: KreftExport<'currentRouter'>
export declare const derived: KreftExport<'derived'>
export declare const dir: KreftExport<'dir'>
export declare const e: KreftExport<'e'>
export declare const effect: KreftExport<'effect'>
export declare const escapeHtml: KreftExport<'escapeHtml'>
export declare const fallbackLocale: KreftExport<'fallbackLocale'>
export declare const form: KreftExport<'form'>
export declare const formatCurrency: KreftExport<'formatCurrency'>
export declare const formatDate: KreftExport<'formatDate'>
export declare const formatNumber: KreftExport<'formatNumber'>
export declare const hasTranslation: KreftExport<'hasTranslation'>
export declare const isRtl: KreftExport<'isRtl'>
export declare const isSignal: KreftExport<'isSignal'>
export declare const isState: KreftExport<'isState'>
export declare const lazy: KreftExport<'lazy'>
export declare const leaks: KreftExport<'leaks'>
export declare const leaveChannel: KreftExport<'leaveChannel'>
export declare const load: KreftExport<'load'>
export declare const locale: KreftExport<'locale'>
export declare const locales: KreftExport<'locales'>
export declare const media: KreftExport<'media'>
export declare const onBeforeUnmount: KreftExport<'onBeforeUnmount'>
export declare const onCleanup: KreftExport<'onCleanup'>
export declare const onDestroy: KreftExport<'onDestroy'>
export declare const onDestroyed: KreftExport<'onDestroyed'>
export declare const onHide: KreftExport<'onHide'>
export declare const onMounted: KreftExport<'onMounted'>
export declare const onReady: KreftExport<'onReady'>
export declare const onShow: KreftExport<'onShow'>
export declare const onUnmounted: KreftExport<'onUnmounted'>
export declare const onUpdate: KreftExport<'onUpdate'>
export declare const onUpdated: KreftExport<'onUpdated'>
export declare const online: KreftExport<'online'>
export declare const pipe: KreftExport<'pipe'>
export declare const pipes: KreftExport<'pipes'>
export declare const presence: KreftExport<'presence'>
export declare const query: KreftExport<'query'>
export declare const raw: KreftExport<'raw'>
export declare const read: KreftExport<'read'>
export declare const readonly: KreftExport<'readonly'>
export declare const realtime: KreftExport<'realtime'>
export declare const receive: KreftExport<'receive'>
export declare const render: KreftExport<'render'>
export declare const resource: KreftExport<'resource'>
export declare const router: KreftExport<'router'>
export declare const sanitizeHtml: KreftExport<'sanitizeHtml'>
export declare const saved: KreftExport<'saved'>
export declare const search: KreftExport<'search'>
export declare const secure: KreftExport<'secure'>
export declare const selection: KreftExport<'selection'>
export declare const seo: KreftExport<'seo'>
export declare const session: KreftExport<'session'>
export declare const sessionStorage: KreftExport<'sessionStorage'>
export declare const share: KreftExport<'share'>
export declare const signal: KreftExport<'signal'>
export declare const slug: KreftExport<'slug'>
export declare const state: KreftExport<'state'>
export declare const storage: KreftExport<'storage'>
export declare const store: KreftExport<'store'>
export declare const stripTags: KreftExport<'stripTags'>
export declare const stripTypeScript: KreftExport<'stripTypeScript'>
export declare const t: KreftExport<'t'>
export declare const table: KreftExport<'table'>
export declare const theme: KreftExport<'theme'>
export declare const tick: KreftExport<'tick'>
export declare const toggle: KreftExport<'toggle'>
export declare const trans: KreftExport<'trans'>
export declare const transChoice: KreftExport<'transChoice'>
export declare const trans_choice: KreftExport<'trans_choice'>
export declare const translations: KreftExport<'translations'>
export declare const unwrap: KreftExport<'unwrap'>
export declare const useInactivityTimer: KreftExport<'useInactivityTimer'>
export declare const useInterval: KreftExport<'useInterval'>
export declare const useSeo: KreftExport<'useSeo'>
export declare const useTimeout: KreftExport<'useTimeout'>
export declare const validate: KreftExport<'validate'>
export declare const version: KreftExport<'version'>
export declare const watch: KreftExport<'watch'>
// ---- end of named exports ----

declare global {
  // the <script src="kreftjs.js"> global
  var Kreftjs: KreftStatic
  /** the shorter name of `Kreftjs` */
  var Kreft: KreftStatic
  interface Window {
    kreftDesktop?: DesktopBridge
  }
}

declare module '*.kreft' {
  const component: import('./kreftjs.js').ComponentDef
  export default component
}

// files from the 0.0.x betas (.kreftjs)
declare module '*.kreftjs' {
  const component: import('./kreftjs.js').ComponentDef
  export default component
}
