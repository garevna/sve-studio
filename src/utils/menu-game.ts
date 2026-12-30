import type { LinkTarget, MenuItemModel, SubmenuItemModel } from '@/types/MenuItemModel'
import { toRaw } from 'vue'
import { linkedPageId } from '@/utils/page-title'

// The rules of the menu's game (components/special/menu-game): menu items
// hang under a boom, each on a hook, and on a hook goes either ONE page (or
// one of the site's own pages - configs/menu-special-links.ts) or ANY
// number of sub-items taken from the items already there - never both.
// Two levels only: a sub-item has no sub-items of its own.
//
// Everything works on menu-content.json's own shape (types/MenuItemModel.ts)
// in place, by object - no ids of its own are stored: a top-level item is
// a leaf (route) or a container (submenu), a sub-item is always a leaf.
// The menu screen's watcher autosaves whatever these functions change.

export type Entry = MenuItemModel | SubmenuItemModel

// What is being moved: an item (with whatever hangs on it), or a page - a
// page panel brings a plain link to it; a page taken off a hook brings that
// hook's whole link (its block to scroll to included).
export type Source
  = | { kind: 'item', entry: Entry }
    | { kind: 'link', link: LinkTarget, from?: Entry }

// Where it is dropped: on an item's hook, between the items (before one,
// or at the end), between a group's sub-items, back among the pages, or on
// «+» (a new item with it - the caller opens the item's popup).
export type Target
  = | { kind: 'item', entry: Entry }
    | { kind: 'gap', before: MenuItemModel | null }
    | { kind: 'subgap', group: MenuItemModel, before: SubmenuItemModel | null }
    | { kind: 'pages' }
    | { kind: 'new' }

// Why a drop is not allowed - each a text in menuGame.json's `no` -, or
// 'skip' for a place that simply takes nothing of the kind.
export type Refusal = 'groupHasSubs' | 'samePage' | 'self' | 'hookHasPage' | 'twoLevels' | 'groupIsNoSub' | 'alreadyThere' | 'pageNotBetween' | 'pageToGap' | 'skip'

// What happened - menuGame.json's `did`.
export type Outcome
  = | { did: 'hung', link: LinkTarget, on: Entry, back?: LinkTarget }
    | { did: 'nowSub', entry: Entry, of: MenuItemModel }
    | { did: 'unhung', link: LinkTarget }
    | { did: 'moved' }
    | { did: 'new', link: LinkTarget }

export function subItems (entry: Entry): SubmenuItemModel[] {
  return (entry as MenuItemModel).submenu ?? []
}

export function hasSubs (entry: Entry): boolean {
  return subItems(entry).length > 0
}

export function hasLink (entry: Entry): boolean {
  return !!entry.route
}

// Nothing on the hook: shown as an empty hook, counted on the top bar.
export function isEmptyHook (entry: Entry): boolean {
  return !hasLink(entry) && !hasSubs(entry)
}

// The same page or own page, whichever item it is on - one hook each.
export function linkKey (link: LinkTarget): string | null {
  const pageId = linkedPageId(link)
  if (pageId) {
    return `page:${pageId}`
  }
  return link.route ? `route:${link.route}` : null
}

export function* allEntries (items: MenuItemModel[]): Generator<{ entry: Entry, parent: MenuItemModel | null }> {
  for (const item of items) {
    yield { entry: item, parent: null }
    for (const sub of subItems(item)) {
      yield { entry: sub, parent: item }
    }
  }
}

export function parentOf (items: MenuItemModel[], entry: Entry): MenuItemModel | null {
  for (const found of allEntries(items)) {
    if (found.entry === entry) {
      return found.parent
    }
  }
  return null
}

// The item a page hangs on now, if any.
export function holderOf (items: MenuItemModel[], key: string | null): Entry | null {
  if (!key) {
    return null
  }
  for (const { entry } of allEntries(items)) {
    if (linkKey(entry) === key) {
      return entry
    }
  }
  return null
}

export function emptyHooks (items: MenuItemModel[]): number {
  let count = 0
  for (const { entry } of allEntries(items)) {
    if (isEmptyHook(entry)) {
      count++
    }
  }
  return count
}

export function countEntries (items: MenuItemModel[]): number {
  return [...allEntries(items)].length
}

export function linkOf (entry: Entry): LinkTarget {
  const link: LinkTarget = {}
  if (entry.route) {
    link.route = entry.route
  }
  if (entry.params) {
    link.params = structuredClone(toRaw(entry.params))
  }
  if (entry.hash) {
    link.hash = entry.hash
  }
  return link
}

// A sub-item always has a route (an empty one while nothing hangs on it).
export function clearLink (entry: Entry, isSub: boolean) {
  delete entry.params
  delete entry.hash
  delete (entry as SubmenuItemModel).query
  if (isSub) {
    (entry as SubmenuItemModel).route = ''
  } else {
    delete entry.route
  }
}

export function setLink (entry: Entry, link: LinkTarget) {
  delete entry.params
  delete entry.hash
  delete (entry as SubmenuItemModel).query
  entry.route = link.route
  if (link.params) {
    entry.params = structuredClone(toRaw(link.params))
  }
  if (link.hash) {
    entry.hash = link.hash
  }
}

// A page leaves whatever hook it was on - before it goes on another.
export function releaseLink (items: MenuItemModel[], link: LinkTarget, except?: Entry): Entry | null {
  const holder = holderOf(items, linkKey(link))
  if (holder && holder !== except) {
    clearLink(holder, !!parentOf(items, holder))
    return holder
  }
  return null
}

function asTop (entry: Entry): MenuItemModel {
  const top: MenuItemModel = { ...(entry.title ? { title: entry.title } : {}), ...linkOf(entry), selected: null, expanded: false }
  if ((entry as MenuItemModel).icon) {
    top.icon = (entry as MenuItemModel).icon
  }
  if (hasSubs(entry)) {
    top.submenu = subItems(entry)
  }
  return top
}

// The site's sub-menus have no icons (site MainMenu): a top-level item's
// icon stays behind when it becomes a sub-item.
function asSub (entry: Entry): SubmenuItemModel {
  return { ...(entry.title ? { title: entry.title } : {}), route: entry.route ?? '', ...(entry.params ? { params: entry.params } : {}), ...(entry.hash ? { hash: entry.hash } : {}) }
}

// Out of the menu, wherever it is. A group left with no sub-items is an
// empty hook again.
export function removeEntry (items: MenuItemModel[], entry: Entry) {
  const top = items.indexOf(entry as MenuItemModel)
  if (top !== -1) {
    items.splice(top, 1)
    return
  }
  const parent = parentOf(items, entry)
  if (parent?.submenu) {
    parent.submenu.splice(parent.submenu.indexOf(entry as SubmenuItemModel), 1)
    if (parent.submenu.length === 0) {
      delete parent.submenu
    }
  }
}

export function insertTop (items: MenuItemModel[], entry: Entry, before: MenuItemModel | null): MenuItemModel {
  const top = asTop(entry)
  const found = before ? items.indexOf(before) : -1
  const at = found === -1 ? items.length : found
  items.splice(at, 0, top)
  // the array's own (reactive) copy, so later changes are seen
  return items[at]!
}

export function insertSub (group: MenuItemModel, entry: Entry, before: SubmenuItemModel | null): SubmenuItemModel {
  const sub = asSub(entry)
  group.submenu ??= []
  const found = before ? group.submenu.indexOf(before) : -1
  const at = found === -1 ? group.submenu.length : found
  group.submenu.splice(at, 0, sub)
  return group.submenu[at]!
}

export function why (items: MenuItemModel[], source: Source, target: Target): Refusal | null {
  if (target.kind === 'item') {
    const to = target.entry
    if (source.kind === 'link') {
      if (hasSubs(to)) {
        return 'groupHasSubs'
      }
      if (linkKey(to) === linkKey(source.link)) {
        return 'samePage'
      }
      return null
    }
    if (source.entry === to) {
      return 'self'
    }
    if (hasLink(to)) {
      return 'hookHasPage'
    }
    if (parentOf(items, to)) {
      return 'twoLevels'
    }
    if (hasSubs(source.entry)) {
      return 'groupIsNoSub'
    }
    if (subItems(to).includes(source.entry as SubmenuItemModel)) {
      return 'alreadyThere'
    }
    return null
  }
  if (target.kind === 'gap') {
    return source.kind === 'item' ? null : 'pageToGap'
  }
  if (target.kind === 'subgap') {
    if (source.kind !== 'item') {
      return 'pageNotBetween'
    }
    if (source.entry === target.group) {
      return 'self'
    }
    return hasSubs(source.entry) ? 'groupIsNoSub' : null
  }
  if (target.kind === 'pages') {
    return source.kind === 'link' && source.from ? null : 'skip'
  }
  return source.kind === 'link' ? null : 'skip'
}

// Does it - the caller checked why() first. 'new' changes nothing: the
// caller opens the new item's popup with the link in it.
export function apply (items: MenuItemModel[], source: Source, target: Target): Outcome {
  if (target.kind === 'new' && source.kind === 'link') {
    return { did: 'new', link: source.link }
  }
  if (target.kind === 'pages' && source.kind === 'link' && source.from) {
    clearLink(source.from, !!parentOf(items, source.from))
    return { did: 'unhung', link: source.link }
  }
  if (target.kind === 'item' && source.kind === 'link') {
    const back = hasLink(target.entry) ? linkOf(target.entry) : undefined
    releaseLink(items, source.link, target.entry)
    setLink(target.entry, source.link)
    return { did: 'hung', link: source.link, on: target.entry, back }
  }
  if (source.kind !== 'item') {
    return { did: 'moved' }
  }
  const entry = source.entry
  if (target.kind === 'item') {
    const group = target.entry as MenuItemModel
    removeEntry(items, entry)
    const sub = insertSub(group, entry, null)
    return { did: 'nowSub', entry: sub, of: group }
  }
  if (target.kind === 'gap') {
    if (target.before === entry) {
      return { did: 'moved' }
    }
    removeEntry(items, entry)
    insertTop(items, entry, target.before)
    return { did: 'moved' }
  }
  if (target.kind === 'subgap') {
    if (target.before === entry) {
      return { did: 'moved' }
    }
    const from = parentOf(items, entry)
    removeEntry(items, entry)
    const sub = insertSub(target.group, entry, target.before)
    return from === target.group ? { did: 'moved' } : { did: 'nowSub', entry: sub, of: target.group }
  }
  return { did: 'moved' }
}
