import type { DbRequestMessage, DbResponseMessage } from './protocol'
import { getActiveTheme } from '@/utils/active-theme'
import { shipDbSuffix } from '../utils/active-ship'
import { PUBLISHED } from '../utils/published'
import { report } from '../utils/report'
import { DOCK_ORIGIN } from '../utils/site-source'
import { sveRoot } from '../utils/sve-root'
import { bridgeRequest } from './bridge'
import { publishedRequest } from './published'

// Plain module, not a Pinia store - main.ts needs to read palette/settings/
// CSS text before Pinia (or the Vue app) exists at all, so this has to be
// importable from both a pre-bootstrap context and later from Pinia stores/
// components, sharing the same worker connection either way.

let worker: Worker | null = null
let nextId = 1
const pending = new Map<number, { resolve: (value: unknown) => void, reject: (error: Error) => void }>()
let initPromise: Promise<void> | null = null

function getWorker (): Worker {
  if (worker) {
    return worker
  }

  worker = new Worker(new URL('worker.ts', import.meta.url), { type: 'module' })
  worker.onmessage = (event: MessageEvent<DbResponseMessage>) => {
    if (event.data.log) {
      const { level, message, detail } = event.data.log
      report(level, 'db-worker', message, detail)
      return
    }
    const { id, error, data } = event.data
    const entry = pending.get(id)
    if (!entry) {
      return
    }
    pending.delete(id)
    if (error) {
      entry.reject(new Error(error))
    } else {
      entry.resolve(data)
    }
  }
  worker.onerror = event => {
    const error = new Error(event.message || 'DB worker crashed')
    for (const entry of pending.values()) {
      entry.reject(error)
    }
    pending.clear()
  }
  return worker
}

function send<T> (route: string, action: string, data?: unknown): Promise<T> {
  const id = nextId++
  // Callers often pass Vue-reactive state straight through (e.g. a page's
  // dynamicPageContent) - structured clone (what postMessage uses under the
  // hood) can choke on a reactive Proxy even though its target is a plain
  // object, so round-trip through JSON first to guarantee a plain,
  // cloneable payload. Page/settings/style content is JSON-shaped data
  // already, so this is lossless for everything this client actually sends.
  const plainData = data === undefined ? undefined : JSON.parse(JSON.stringify(data))
  const message: DbRequestMessage = { id, route, action, data: plainData }
  return new Promise<T>((resolve, reject) => {
    pending.set(id, { resolve: resolve as (value: unknown) => void, reject })
    try {
      getWorker().postMessage(message)
    } catch (error) {
      pending.delete(id)
      reject(error instanceof Error ? error : new Error(String(error)))
    }
  })
}

function ensureInit (): Promise<void> {
  if (!initPromise) {
    const theme = getActiveTheme()
    // The starting content is at the demo's root (<root>_seed/), not the site's.
    initPromise = send('db', 'init', { theme, base: sveRoot(), ship: shipDbSuffix() }).then(() => undefined)
  }
  return initPromise
}

// The one function every other layer (ajaxStore, main.ts, StyleFileView.vue)
// calls through - transparently ensures the worker + IndexedDB are open
// (and seeded) before the first real request goes out.
// The published site (the owner's own, utils/published.ts) never opens the
// browser database: it reads the released files.
export async function dbRequest<T> (route: string, action: string, data?: unknown): Promise<T> {
  if (PUBLISHED) {
    return publishedRequest<T>(route, action, data)
  }
  // The demo ship on its own address asks the dock (db/bridge.ts).
  if (DOCK_ORIGIN) {
    return bridgeRequest<T>(route, action, data)
  }
  await ensureInit()
  return send<T>(route, action, data)
}
