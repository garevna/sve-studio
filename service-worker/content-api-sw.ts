/// <reference lib="webworker" />
// The demo's content API, running in the visitor's browser.
//
// It is the same h3 app the Nitro server mounts (server/content-api) - same
// routes, middleware and error format - with two runtime-specific pieces:
//   - storage: the visitor's own IndexedDB, so every visitor edits a
//     private copy of the site;
//   - seed: the starting content (the repo's content/ folder), fetched
//     from /_seed.
//
// One such API per ship (ships.ts): Pagewright's, the demo's own, as it
// always was, and one for every ship launched on the Стапель - its own
// stores, its template for a start. /api answers for the current ship; so
// does /_seed, for a client's ship, so that the editor's and the site's
// draft databases (src/db/worker.ts) start from that ship's content, not
// Pagewright's.
//
// Built by modules/content-api-sw.ts into /content-api-sw.js.
import type { SeedSource } from '../server/content-api/seed'
import type { ShipAnswers, ShipRecord } from './ships'
import { toWebHandler } from 'h3'
import { createStorage } from 'unstorage'
import indexedbDriver from 'unstorage/drivers/indexedb'
import { createContentApiHandler } from '../server/content-api/app'
import { createContentRepository } from '../server/content-api/repository'
import { readManifest } from '../server/content-api/seed'
import { createShipRegistry, fingerprint, launchShip, newShipId, OWN_SHIP, SHIP_ID, shipSeed, summarize, TEMPLATE_ID } from './ships'

declare const self: ServiceWorkerGlobalScope

const DEV = process.env.NODE_ENV === 'development'

// The app's base URL: "/" in dev, the deploy base in a build.
const base = () => self.registration.scope

async function fetchSeed (path: string): Promise<Response | null> {
  const response = await fetch(`${base()}_seed/${path}`, { cache: 'no-cache' })
  // A dev server answers an unknown path with its index.html and 200.
  if (!response.ok || (response.headers.get('content-type') ?? '').includes('text/html')) {
    return null
  }
  return response
}

const seed: SeedSource = {
  readText: async path => (await fetchSeed(path))?.text() ?? null,
  readBytes: async path => {
    const response = await fetchSeed(path)
    return response ? new Uint8Array(await response.arrayBuffer()) : null
  },
}

// The visitor's own problem log (/api/log): in the demo the people running
// the deployment are the visitor themselves.
const logs = createStorage({ driver: indexedbDriver({ dbName: 'content-api-log', storeName: 'log' }) })

const ships = createShipRegistry(createStorage({ driver: indexedbDriver({ dbName: 'content-api-ships', storeName: 'ships' }) }))

// --- one content API per ship ----------------------------------------------------

interface ShipHold {
  id: string
  seed: SeedSource
  repo: ReturnType<typeof createContentRepository>
  docs: ReturnType<typeof createStorage>
  images: ReturnType<typeof createStorage>
  handle: ReturnType<typeof toWebHandler>
}
const holds = new Map<string, ShipHold>()

function holdFor (id: string, template?: string): ShipHold {
  const known = holds.get(id)
  if (known) {
    return known
  }
  const own = id === OWN_SHIP
  // Pagewright's stores keep the names they always had.
  const suffix = own ? '' : `--${id}`
  const shipSeedSource = own ? seed : shipSeed(seed, template ?? '')
  // One IndexedDB database per store: idb-keyval opens each with one store.
  const docs = createStorage({ driver: indexedbDriver({ dbName: `content-api-docs${suffix}`, storeName: 'docs' }) })
  const images = createStorage({ driver: indexedbDriver({ dbName: `content-api-images${suffix}`, storeName: 'images' }) })
  const repo = createContentRepository({
    seed: shipSeedSource,
    docs,
    images,
    // Dev: Pagewright's files in content/ are its saved version. A
    // client's ship has its saves only.
    followSeed: own && DEV,
    // A published demo takes every new release whole - Pagewright's. A
    // client's ship is the client's work: a release never resets it.
    resetOnRelease: own && !DEV,
  })
  const hold: ShipHold = { id, seed: shipSeedSource, repo, docs, images, handle: toWebHandler(createContentApiHandler({ repo, access: 'open', logs })) }
  holds.set(id, hold)
  return hold
}

let current: Promise<ShipHold> | null = null
function currentHold (): Promise<ShipHold> {
  current ??= (async () => {
    const id = await ships.current()
    if (id === OWN_SHIP) {
      return holdFor(OWN_SHIP)
    }
    return holdFor(id, (await ships.get(id))?.template)
  })().catch(error => {
    current = null
    throw error
  })
  return current
}

// --- lifecycle ---------------------------------------------------------------

self.addEventListener('install', () => {
  void self.skipWaiting()
})

self.addEventListener('activate', event => {
  event.waitUntil(self.clients.claim())
})

// 'claim': take over a page that isn't controlled yet (first visit, hard
// reload). Every message is answered, so a caller waiting on one never hangs.
self.addEventListener('message', event => {
  const message = (event.data ?? {}) as { type?: string }
  const done = message.type === 'claim' ? self.clients.claim() : Promise.resolve()
  event.waitUntil(done.then(() => event.ports[0]?.postMessage({ ok: true })))
})

// --- requests ------------------------------------------------------------------

// Requests under the worker's own scope: "/api/..." in dev, "/sve-studio/api/..."
// on GitHub Pages. The API itself is mounted at /api, so the scope's path is
// taken off before it answers.
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url)
  const scopePath = new URL(base()).pathname
  if (url.origin !== self.location.origin) {
    return
  }
  // The starting content: a client's ship has its own (seedAnswer).
  if (url.pathname.startsWith(`${scopePath}_seed/`) && event.request.method === 'GET') {
    event.respondWith(seedAnswer(event.request, decodeURIComponent(url.pathname.slice(`${scopePath}_seed/`.length))))
    return
  }
  if (!url.pathname.startsWith(`${scopePath}api/`)) {
    return
  }
  // /api/users/* is the one thing this worker must NOT answer: it is how the
  // editor finds out whether there is a real server behind /api at all
  // (app/plugins/01.content-api.client.ts). Answering it with this API's own
  // 404 would hide a server from the editor for as long as a worker left
  // over from a demo visit at this address stayed registered - and every
  // save would go on landing in this browser instead of on the server.
  if (url.pathname.startsWith(`${scopePath}api/users`)) {
    return
  }
  const apiUrl = new URL(url)
  apiUrl.pathname = url.pathname.slice(scopePath.length - 1)
  if (apiUrl.pathname === '/api/ships' || apiUrl.pathname.startsWith('/api/ships/')) {
    event.respondWith(shipsRoute(event.request, apiUrl.pathname.slice('/api/ships'.length)).catch(error => json({ statusCode: 500, message: String(error) }, 500)))
    return
  }
  event.respondWith(respond(new Request(apiUrl, event.request), apiUrl))
})

// The API answers a missing image with 404, like a real one. On a page that
// would be a broken-image icon, so the demo shows a neutral placeholder.
// Marks an answer as this worker's. The page checks it at start: a
// registered worker can still be bypassed (DevTools "Bypass for network"),
// and then the read-only server answers instead - every save fails with 403.
const ANSWERED_BY = 'X-Content-Api'
// The ship a tab works on (src/utils/active-ship.ts). A tab that started on
// one ship and still sends a save after the browser has switched to another
// is refused: that save belongs to a ship that is no longer open here.
const SHIP_HEADER = 'X-Pw-Ship'

async function respond (request: Request, url: URL): Promise<Response> {
  const hold = await currentHold()
  const writing = request.method !== 'GET' && request.method !== 'HEAD'
  const asked = request.headers.get(SHIP_HEADER)
  if (writing && asked && asked !== hold.id) {
    return json({ statusCode: 409, message: 'Another ship is open in this browser now' }, 409)
  }
  const response = await hold.handle(request)
  if (writing && response.ok && url.pathname.startsWith('/api/content/')) {
    void ships.touch(hold.id)
  }
  if (response.status === 404 && request.method === 'GET' && url.pathname.startsWith('/api/content/images/')) {
    return new Response(PLACEHOLDER_SVG, {
      headers: { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'no-cache', 'X-Placeholder': '1', [ANSWERED_BY]: 'service-worker' },
    })
  }
  const headers = new Headers(response.headers)
  headers.set(ANSWERED_BY, 'service-worker')
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers })
}

function json (body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', [ANSWERED_BY]: 'service-worker' } })
}

const TYPES: Record<string, string> = { json: 'application/json', css: 'text/css', svg: 'image/svg+xml', webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', avif: 'image/avif' }
const typeOf = (path: string) => TYPES[(path.match(/\.([a-z0-9]+)$/i)?.[1] ?? '').toLowerCase()] ?? 'application/octet-stream'

// /_seed for a client's ship: that ship's content as it is now (its saves
// over its template), so a draft database filled from here holds the
// ship's own site. Pagewright's goes to the network as always.
async function seedAnswer (request: Request, path: string): Promise<Response> {
  const hold = await currentHold()
  if (hold.id === OWN_SHIP) {
    return fetch(request)
  }
  const found = (body: BodyInit) => new Response(body, { headers: { 'Content-Type': typeOf(path), 'Cache-Control': 'no-cache', [ANSWERED_BY]: 'service-worker' } })
  const missing = () => new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/plain', [ANSWERED_BY]: 'service-worker' } })
  if (path === 'manifest.json') {
    return json(await shipManifest(hold))
  }
  const document = path.match(/^(pages|settings|public)\/(.+)\.json$/)
  if (document) {
    const text = await hold.repo.read(document[1] as 'pages' | 'settings' | 'public', document[2]!)
    return text === null ? missing() : found(text)
  }
  if (path.startsWith('styles/')) {
    const text = await hold.repo.read('styles', path.slice('styles/'.length))
    return text === null ? missing() : found(text)
  }
  if (path.startsWith('images/')) {
    const image = await hold.repo.readImage(path.slice('images/'.length))
    return image ? new Response(image.bytes, { headers: { 'Content-Type': image.type, 'Cache-Control': 'no-cache', [ANSWERED_BY]: 'service-worker' } }) : missing()
  }
  // icons and the rest: the theme's, shared
  return fetch(request)
}

// A client's ship's manifest: its template's documents plus the ones made
// since, each with the fingerprint of what it holds now.
async function shipManifest (hold: ShipHold) {
  const manifest = await readManifest(hold.seed)
  const storedNames = async (kind: string) => (await hold.docs.getKeys(kind)).map(key => key.slice(kind.length + 1))
  const hashes: Record<string, string> = Object.fromEntries(Object.entries(manifest.hashes ?? {}).filter(([path]) => path.startsWith('styles/') || path.startsWith('public/')))
  const present = async (kind: 'pages' | 'settings', names: string[]) => {
    const result: string[] = []
    for (const name of [...new Set(names)].toSorted()) {
      const text = await hold.repo.read(kind, name)
      if (text !== null) {
        result.push(name)
        hashes[`${kind}/${name}.json`] = fingerprint(text)
      }
    }
    return result
  }
  const pages = await present('pages', [...manifest.pages, ...await storedNames('pages')])
  const settings = await present('settings', [...manifest.settings.filter(name => name !== 'account-pages'), ...await storedNames('settings')])
  if (manifest.settings.includes('account-pages')) {
    settings.push('account-pages')
  }
  return { ...manifest, pages, settings, hashes }
}

// --- /api/ships ------------------------------------------------------------------

async function bodyOf<T> (request: Request): Promise<Partial<T>> {
  try {
    return await request.json() as Partial<T>
  } catch {
    return {}
  }
}

async function listEntry (record: ShipRecord | null) {
  const hold = record ? holdFor(record.id, record.template) : holdFor(OWN_SHIP)
  const summary = await summarize(hold.repo)
  const id = record?.id ?? OWN_SHIP
  return {
    id,
    own: !record,
    template: record?.template ?? null,
    name: record?.name ?? summary.siteName ?? 'Pagewright',
    about: record?.about ?? null,
    createdAt: record?.createdAt ?? null,
    editedAt: await ships.edited(id),
    summary,
  }
}

// POST /api/ships: a new ship from the Стапель - its template and answers.
async function launchRoute (request: Request): Promise<Response> {
  const body = await bodyOf<{ template: string, answers: ShipAnswers }>(request)
  const template = String(body.template ?? '')
  const answers = body.answers
  const name = String(answers?.name ?? '').trim().slice(0, 80)
  if (!TEMPLATE_ID.test(template) || !name || await seed.readText(`templates/${template}/manifest.json`) === null) {
    return json({ statusCode: 400, message: 'A ship needs a template and a name' }, 400)
  }
  const record: ShipRecord = { id: newShipId(name), template, name, about: String(answers?.about ?? '').trim().slice(0, 200) || undefined, createdAt: Date.now() }
  await ships.put(record)
  const hold = holdFor(record.id, template)
  await launchShip(hold.repo, hold.seed, { ...answers, name } as ShipAnswers)
  await ships.touch(record.id)
  return json(await listEntry(record), 201)
}

async function shipsRoute (request: Request, path: string): Promise<Response> {
  const method = request.method
  if (path === '' || path === '/') {
    if (method === 'GET') {
      const records = await ships.list()
      return json({ current: await ships.current(), ships: await Promise.all([listEntry(null), ...records.map(record => listEntry(record))]) })
    }
    if (method === 'POST') {
      return launchRoute(request)
    }
    return json({ statusCode: 405, message: 'Method not allowed' }, 405)
  }
  if (path === '/current') {
    if (method === 'GET') {
      const id = await ships.current()
      const record = id === OWN_SHIP ? null : await ships.get(id)
      return json({ id, template: record?.template ?? null, name: record?.name ?? null })
    }
    if (method === 'PUT') {
      const id = String((await bodyOf<{ id: string }>(request)).id ?? '')
      if (id !== OWN_SHIP && !await ships.get(id)) {
        return json({ statusCode: 404, message: 'No such ship' }, 404)
      }
      await ships.setCurrent(id)
      current = null
      return json({ id })
    }
    return json({ statusCode: 405, message: 'Method not allowed' }, 405)
  }
  const id = path.slice(1)
  if (!SHIP_ID.test(id)) {
    return json({ statusCode: 404, message: 'No such ship' }, 404)
  }
  if (id === OWN_SHIP) {
    return json({ statusCode: 403, message: 'Pagewright is not renamed or deleted here' }, 403)
  }
  const record = await ships.get(id)
  if (!record) {
    return json({ statusCode: 404, message: 'No such ship' }, 404)
  }
  if (method === 'PATCH') {
    const name = String((await bodyOf<{ name: string }>(request)).name ?? '').trim().slice(0, 80)
    if (!name) {
      return json({ statusCode: 400, message: 'A ship needs a name' }, 400)
    }
    await ships.put({ ...record, name })
    return json(await listEntry({ ...record, name }))
  }
  if (method === 'DELETE') {
    const hold = holdFor(id, record.template)
    await hold.docs.clear()
    await hold.images.clear()
    await Promise.all([hold.docs.dispose(), hold.images.dispose()])
    holds.delete(id)
    // and the databases themselves - emptied already, so a wait for this
    // worker's own open connection to go costs nothing
    for (const name of [`content-api-docs--${id}`, `content-api-images--${id}`]) {
      indexedDB.deleteDatabase(name)
    }
    await ships.remove(id)
    // the current ship gone: Pagewright is the current one again
    if (await ships.current() === OWN_SHIP) {
      await ships.setCurrent(OWN_SHIP)
    }
    current = null
    return json({ id, deleted: true })
  }
  return json({ statusCode: 405, message: 'Method not allowed' }, 405)
}

const PLACEHOLDER_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="500" viewBox="0 0 800 500" preserveAspectRatio="xMidYMid slice">
  <rect width="800" height="500" fill="#E3E8EE"/>
  <g fill="none" stroke="#A7B4C2" stroke-width="12" stroke-linejoin="round" stroke-linecap="round" transform="translate(320 170)">
    <rect x="0" y="0" width="160" height="130" rx="14"/>
    <circle cx="48" cy="42" r="14"/>
    <path d="M10 118 L62 68 L98 100 L120 80 L152 112"/>
  </g>
</svg>`
