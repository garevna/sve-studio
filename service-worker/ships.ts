// Ships: the sites this browser builds (src/utils/active-ship.ts).
//
// Pagewright - the owner's own site - is the ship the demo always had: its
// content store is the one it always used, its starting content the repo's
// content/ folder. Every other ship is launched on the Стапель
// (src/views/SlipwayView.vue) from a template, content/templates/<type>/,
// and lives in stores of its own; nothing it does reaches Pagewright's.
//
// The registry (which ships there are, which one is current) is this
// worker's: it answers every tab of the browser, so it is the one place
// they all agree on. GET/POST /api/ships, PATCH/DELETE /api/ships/{id},
// GET/PUT /api/ships/current - see shipsRoute in content-api-sw.ts. A real
// server will answer the same routes for its own projects.
import type { Storage } from 'unstorage'
import type { ContentRepository } from '../server/content-api/repository'
import type { SeedManifest, SeedSource } from '../server/content-api/seed'
import { readManifest } from '../server/content-api/seed'

// NOTE: shared with src/utils/active-ship.ts - keep them so.
export const OWN_SHIP = 'pagewright'

export interface ShipRecord {
  id: string
  // content/templates/<template>/
  template: string
  name: string
  // one sentence: what the ship's owner does (shown on its panel)
  about?: string
  createdAt: number
}

// What the Стапель asked before the launch - it goes straight onto the new
// site (launchShip).
export interface ShipAnswers {
  name: string
  about?: string
  locales?: string[]
  phone?: string
  email?: string
  siteStyle?: string
  readyPalette?: string
  // a data: URL
  logo?: string
}

export const SHIP_ID = /^[a-z0-9][a-z0-9-]{0,40}$/
export const TEMPLATE_ID = /^[a-z0-9-]{1,40}$/

// A ship's starting content: its template's pages and settings - and only
// those, or Pagewright's own pages would turn up in every client's site.
// The stylesheets and pictures are the theme's, shared: the template's
// own first, then the repo's.
export function shipSeed (base: SeedSource, template: string): SeedSource {
  const root = `templates/${template}/`
  const own = (path: string) => path.startsWith('pages/') || path.startsWith('settings/') || path.startsWith('public/')
  let manifest: Promise<string> | null = null
  let manifestAt = 0
  return {
    readText: async path => {
      if (path === 'manifest.json') {
        if (!manifest || Date.now() - manifestAt > 5000) {
          manifestAt = Date.now()
          manifest = composeManifest(base, template).then(value => JSON.stringify(value))
        }
        return manifest
      }
      const mine = await base.readText(root + path)
      if (mine !== null || own(path)) {
        return mine
      }
      return base.readText(path)
    },
    readBytes: async path => (await base.readBytes(root + path)) ?? (own(path) ? null : base.readBytes(path)),
  }
}

const union = (a: string[], b: string[]) => [...new Set([...a, ...b])].toSorted()

async function composeManifest (base: SeedSource, template: string): Promise<SeedManifest> {
  const templateSeed: SeedSource = {
    readText: path => base.readText(`templates/${template}/${path}`),
    readBytes: path => base.readBytes(`templates/${template}/${path}`),
  }
  const [shared, mine] = await Promise.all([readManifest(base), readManifest(templateSeed)])
  const sharedHashes = Object.fromEntries(Object.entries(shared.hashes ?? {}).filter(([path]) => path.startsWith('styles/')))
  return {
    pages: mine.pages,
    settings: mine.settings,
    styles: union(shared.styles, mine.styles),
    images: union(shared.images, mine.images),
    hashes: { ...sharedHashes, ...mine.hashes },
  }
}

// --- the registry -------------------------------------------------------------

export function createShipRegistry (store: Storage) {
  return {
    async list (): Promise<ShipRecord[]> {
      const keys = await store.getKeys('ship')
      const records = await Promise.all(keys.map(key => store.getItem<ShipRecord>(key)))
      return records.filter((record): record is ShipRecord => !!record).toSorted((a, b) => a.createdAt - b.createdAt)
    },
    get: (id: string) => store.getItem<ShipRecord>(`ship:${id}`),
    put: (record: ShipRecord) => store.setItem(`ship:${record.id}`, record),
    remove: async (id: string) => {
      await store.removeItem(`ship:${id}`)
      await store.removeItem(`edited:${id}`)
    },
    async current (): Promise<string> {
      const id = await store.getItem<string>('current')
      if (!id || id === OWN_SHIP || !await store.getItem(`ship:${id}`)) {
        return OWN_SHIP
      }
      return id
    },
    setCurrent: (id: string) => store.setItem('current', id),
    edited: (id: string) => store.getItem<number>(`edited:${id}`),
    touch: (id: string) => store.setItem(`edited:${id}`, Date.now()),
  }
}
export type ShipRegistry = ReturnType<typeof createShipRegistry>

// Cyrillic names read in the id too: «Студія «Лінія»» -> studiia-liniia-…
const CYRILLIC: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'h', ґ: 'g', д: 'd', е: 'e', є: 'ie', ж: 'zh', з: 'z', и: 'y', і: 'i', ї: 'i', й: 'i', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch', ь: '', ю: 'iu', я: 'ia', ы: 'y', э: 'e', ё: 'io', ъ: '',
}

export function newShipId (name: string): string {
  const spelled = [...name.toLowerCase()].map(char => CYRILLIC[char] ?? char).join('')
  const latin = spelled.normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24).replace(/-+$/, '')
  return `${latin || 'ship'}-${Date.now().toString(36)}`
}

// --- what a ship looks like, for its panel ----------------------------------

export interface ShipSummary {
  siteName?: string
  siteStyle?: string
  readyPalette?: string
  logo?: string
  locales?: string[]
  // the site's own palette (palette.json): a ready palette, when one is
  // chosen, is put over it
  palette?: Record<string, string>
}

export async function summarize (repo: ContentRepository): Promise<ShipSummary> {
  const [global, palette] = await Promise.all([parse(await repo.read('settings', 'global')), parse(await repo.read('settings', 'palette'))])
  const logo = (global?.logo as { src?: unknown } | undefined)?.src
  return {
    siteName: typeof global?.provider === 'string' ? global.provider : undefined,
    siteStyle: typeof global?.siteStyle === 'string' ? global.siteStyle : undefined,
    readyPalette: typeof global?.readyPalette === 'string' ? global.readyPalette : undefined,
    logo: typeof logo === 'string' && logo ? logo : undefined,
    locales: Array.isArray(global?.locales) ? global.locales.filter((item): item is string => typeof item === 'string') : undefined,
    palette: palette ? Object.fromEntries(Object.entries(palette).filter(([, value]) => typeof value === 'string')) as Record<string, string> : undefined,
  }
}

function parse (text: string | null): Record<string, unknown> | null {
  if (!text) {
    return null
  }
  try {
    const value = JSON.parse(text) as unknown
    return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null
  } catch {
    return null
  }
}

// --- the launch -----------------------------------------------------------------

// The answers go onto the new site at once: the template's {{name}} and
// {{about}} are replaced in every page and setting, and the site's settings
// take the languages, the look, the logo and the contacts - so the owner's
// first look at the ship is at their own site, not a stranger's.
export async function launchShip (repo: ContentRepository, seed: SeedSource, answers: ShipAnswers) {
  const manifest = await readManifest(seed)
  const fill = (text: string) => text
    .replaceAll('{{name}}', answers.name)
    .replaceAll('{{about}}', answers.about?.trim() || '')
  const documents: [kind: 'pages' | 'settings', name: string][] = [
    ...manifest.pages.map(name => ['pages', name] as ['pages', string]),
    ...manifest.settings.filter(name => name !== 'account-pages').map(name => ['settings', name] as ['settings', string]),
  ]
  for (const [kind, name] of documents) {
    const text = await repo.read(kind, name)
    if (text === null) {
      continue
    }
    let value = JSON.parse(text) as unknown
    value = replaceStrings(value, fill)
    if (kind === 'settings' && name === 'global') {
      value = withAnswers(value as Record<string, unknown>, answers)
    }
    const body = JSON.stringify(value, null, 2)
    if (body !== JSON.stringify(JSON.parse(text), null, 2)) {
      await repo.write(kind, name, body)
    }
  }
}

function replaceStrings (value: unknown, fill: (text: string) => string): unknown {
  if (typeof value === 'string') {
    return value.includes('{{') ? fill(value) : value
  }
  if (Array.isArray(value)) {
    return value.map(item => replaceStrings(item, fill))
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, replaceStrings(item, fill)]))
  }
  return value
}

function withAnswers (global: Record<string, unknown>, answers: ShipAnswers): Record<string, unknown> {
  const next: Record<string, unknown> = { ...global, provider: answers.name }
  const locales = (answers.locales ?? []).filter(item => /^[a-z]{2}$/.test(item))
  if (locales.length > 0) {
    next.locales = locales
    next.defaultLocale = locales[0]
  }
  if (answers.siteStyle) {
    next.siteStyle = answers.siteStyle
  }
  if (answers.readyPalette) {
    next.readyPalette = answers.readyPalette
  }
  if (answers.logo?.startsWith('data:image/')) {
    next.logo = { ...(global.logo as object | undefined), src: answers.logo }
  }
  const contacts = [
    answers.phone?.trim() ? { id: 'contact-1', kind: 'phone', value: answers.phone.trim() } : null,
    answers.email?.trim() ? { id: 'contact-2', kind: 'email', value: answers.email.trim() } : null,
  ].filter(Boolean)
  next.contacts = contacts
  return next
}

// A short fingerprint of a document - what the draft database compares to
// learn that a ship's file changed (src/db/worker.ts).
export function fingerprint (text: string): string {
  let hash = 0x81_1C_9D_C5
  for (let index = 0; index < text.length; index++) {
    hash ^= text.codePointAt(index)!
    hash = Math.imul(hash, 0x01_00_01_93)
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}
