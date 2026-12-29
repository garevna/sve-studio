// The ships of this browser (utils/active-ship.ts) - the content API's
// /api/ships (service-worker/content-api-sw.ts). With no in-browser API
// (a real server, or none at all) there is Pagewright alone.
import { activeShip, mirrorShip, OWN_SHIP, shipsAvailable } from '@/utils/active-ship'
import { appBase } from '@/utils/app-base'

export interface ShipSummary {
  siteName?: string
  siteStyle?: string
  readyPalette?: string
  logo?: string
  locales?: string[]
  palette?: Record<string, string>
}

export interface ShipEntry {
  id: string
  own: boolean
  template: string | null
  name: string
  about: string | null
  createdAt: number | null
  editedAt: number | null
  summary: ShipSummary
}

export interface ShipAnswers {
  name: string
  about?: string
  locales?: string[]
  phone?: string
  email?: string
  siteStyle?: string
  readyPalette?: string
  logo?: string
}

// Entered a ship in this tab: the Верф's own door (the ship list) is not
// shown again on "/" until the tab is closed.
export const ABOARD_KEY = 'pw-aboard'

const url = (path = '') => `${location.origin}${appBase()}api/ships${path}`

async function call<T> (path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url(path), { cache: 'no-store', ...init, headers: { 'Content-Type': 'application/json', ...init?.headers } })
  if (!response.ok) {
    throw new Error(`ships ${init?.method ?? 'GET'} ${path || '/'}: ${response.status}`)
  }
  return await response.json() as T
}

export { shipsAvailable } from '@/utils/active-ship'

export async function listShips (): Promise<{ current: string, ships: ShipEntry[] }> {
  if (!shipsAvailable()) {
    return { current: OWN_SHIP, ships: [] }
  }
  return call('')
}

export function launchShip (template: string, answers: ShipAnswers): Promise<ShipEntry> {
  return call('', { method: 'POST', body: JSON.stringify({ template, answers }) })
}

export function renameShip (id: string, name: string): Promise<ShipEntry> {
  return call(`/${id}`, { method: 'PATCH', body: JSON.stringify({ name }) })
}

// Its stores in the content API, then its draft databases (one per theme)
// here - none of it is left behind.
export async function deleteShip (id: string): Promise<void> {
  await call(`/${id}`, { method: 'DELETE' })
  try {
    const all = await indexedDB.databases()
    await Promise.all(all
      .map(item => item.name)
      .filter((name): name is string => !!name && name.startsWith('editor-db-theme-') && name.endsWith(`--${id}`))
      .map(name => new Promise<void>(resolve => {
        const request = indexedDB.deleteDatabase(name)
        request.addEventListener('success', () => resolve())
        request.addEventListener('error', () => resolve())
        request.addEventListener('blocked', () => resolve())
      })))
  } catch {
    // Not listed (an older browser): the database stays, empty of meaning
    // without its ship - nothing reads it.
  }
}

// Boards a ship: the browser's current ship from now on, in every tab
// (the others follow - app/plugins/01.content-api.client.ts), and this tab
// starts again on it: the whole Верф reads that ship from the first request.
export async function boardShip (id: string, to = '/'): Promise<void> {
  if (id !== activeShip().id) {
    await call('/current', { method: 'PUT', body: JSON.stringify({ id }) })
    mirrorShip(id)
  }
  try {
    sessionStorage.setItem(ABOARD_KEY, '1')
  } catch {
    // the door shows again next time - no harm
  }
  location.assign(`${appBase()}${to.replace(/^\//, '')}`)
}

// The ship's site in a tab of its own - the site always shows the current
// ship, so another ship is boarded first.
export async function previewShip (id: string): Promise<void> {
  const tab = window.open('about:blank', '_blank')
  if (id !== activeShip().id) {
    await call('/current', { method: 'PUT', body: JSON.stringify({ id }) })
    mirrorShip(id)
  }
  if (tab) {
    tab.opener = null
    tab.location.href = `${location.origin}${appBase()}site/`
  }
}
