import type { ClientApiDocument, FormsDocument } from '@sve/dock'
import type { GlobalSettingsModel, MenuItemModel, PopupsDocument, SeoSettingsModel, TemplateBlockModel, TemplatePageModel } from '../types/common'
import { withDefaultFieldLooks, withDefaultForms } from '@sve/dock'
import { withDefaultPopups } from '../configs/default-popups'
import { sitePalette } from '../configs/neon-palette'
import { withDefaultCalendars, withDefaultLooks } from '../configs/popup-looks'
import { dbRequest } from '../db/client'

// Where the site reads its content - the one place to change for a site
// that is published from a server.
//
// The demo reads the browser's own copy of the site: the editor's local
// database, which also holds changes not saved yet - so the site shows
// exactly what the visitor has built, and nothing of theirs is ever kept on
// the server. A client's real site would read the content API here instead
// (GET /api/content/...), on the server as well as in the browser.

export type SiteSettings = GlobalSettingsModel & { footerVariant?: number }

export function getSiteSettings (): Promise<SiteSettings> {
  return dbRequest<SiteSettings>('settings', 'get', { key: 'global' })
}

// The colours the site wears: palette.json's, or «Неон»'s while the whole
// site wears it (configs/neon-palette.ts).
export async function getPalette (): Promise<Record<string, string>> {
  const [palette, settings] = await Promise.all([
    dbRequest<Record<string, string>>('settings', 'get', { key: 'palette' }),
    getSiteSettings(),
  ])
  return sitePalette(palette ?? {}, settings)
}

export async function getMenu (): Promise<MenuItemModel[]> {
  return (await dbRequest<MenuItemModel[] | null>('settings', 'get', { key: 'menu-content' })) ?? []
}

// Every page's name, by id - what a menu item leading to a page shows -
// and the pages hidden in the editor, which the menu leaves out.
export async function getPageTitles (): Promise<{ titles: Record<string, unknown>, hidden: Set<string> }> {
  const pages = (await dbRequest<{ pageId: string, title?: unknown, visible?: boolean }[]>('pages', 'list').catch(() => [])) ?? []
  return {
    titles: Object.fromEntries(pages.map(page => [page.pageId, page.title])),
    hidden: new Set(pages.filter(page => page.visible === false).map(page => page.pageId)),
  }
}

// null: no such page. Blocks hidden in the editor are left out here, so no
// part of the site ever sees them.
// includeHidden: the page is wanted even when it is hidden in the editor
// (the editor's own preview - see App.vue).
export async function getPage (pageId: string, { includeHidden = false } = {}): Promise<TemplatePageModel | null> {
  const page = (await dbRequest<TemplatePageModel | null>('pages', 'get', { pageId }).catch(() => null)) ?? null
  // A page hidden in the editor is not there for a visitor.
  if ((page as { visible?: boolean } | null)?.visible === false && !includeHidden) {
    return null
  }
  if (page?.blocks) {
    page.blocks = page.blocks.filter(block => !(block as { hidden?: boolean }).hidden)
  }
  return page
}

export async function getFooter (): Promise<TemplateBlockModel | null> {
  return (await dbRequest<TemplateBlockModel | null>('pages', 'get', { pageId: 'footer-content' }).catch(() => null)) ?? null
}

// The site's popups - any button on any page may open one.
// With them, the client's looks of popups and calendars (UI Kit).
export async function getPopups () {
  const document = await dbRequest<PopupsDocument | null>('settings', 'get', { key: 'popups' }).catch(() => null)
  // the base package's popups are there whatever the stored list says
  return { popups: withDefaultPopups(document?.popups ?? []), looks: withDefaultLooks(document), calendars: withDefaultCalendars(document), fieldLooks: withDefaultFieldLooks(document?.fieldLooks) }
}

// The docking block's settings: the client's API (packages/dock), given the
// site's forms (forms.json, with the base package's built-in ones) - which
// fields a request reads is theirs. A client-api.json from before
// forms.json still carries its own.
export async function getClientApi (): Promise<ClientApiDocument> {
  const [document, forms] = await Promise.all([
    dbRequest<ClientApiDocument | null>('settings', 'get', { key: 'client-api' }).catch(() => null),
    dbRequest<FormsDocument | null>('settings', 'get', { key: 'forms' }).catch(() => null),
  ])
  return { ...document, requests: document?.requests ?? [], forms: withDefaultForms(document?.forms ?? forms?.forms ?? []) }
}

export async function getSeoSettings (): Promise<SeoSettingsModel | null> {
  return (await dbRequest<SeoSettingsModel | null>('settings', 'get', { key: 'seo' }).catch(() => null)) ?? null
}

// A business's own document (businesses/catalog.json - a shop's goods,
// shop.json); null when the site has none.
export async function getSettingsDocument<T> (key: string): Promise<T | null> {
  return (await dbRequest<T | null>('settings', 'get', { key }).catch(() => null)) ?? null
}
