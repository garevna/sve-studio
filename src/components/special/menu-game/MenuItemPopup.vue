<script setup lang="ts">
  import type { LinkTarget, MenuItemModel, SubmenuItemModel } from '@/types/MenuItemModel'
  import type { DynamicPageListItem } from '@/types/TemplateBlockModel'
  import type { PageTitle } from '@/utils/page-title'
  import { SveButton, SveSegmented, SveTextField } from '@sve/editor-ui'
  import { computed, nextTick, ref, watch } from 'vue'
  import { useDisplay } from 'vuetify'
  import IconPicker from '@/components/editors/icon/IconPicker.vue'
  import MenuLinkDialog from '@/components/special/MenuLinkDialog.vue'
  import { MENU_SPECIAL_LINKS, menuSpecialLink } from '@/configs/menu-special-links'
  import { t } from '@/i18n'
  import { siteLocales } from '@/utils/locale-text'
  import {
    clearLink, type Entry, hasLink, hasSubs, holderOf, insertSub, insertTop, linkKey, linkOf,
    parentOf, releaseLink, removeEntry, setLink, subItems,
  } from '@/utils/menu-game'
  import { dropRepeatedLabels, linkedPageId, pageTitleText } from '@/utils/page-title'
  import { menuGameStyle } from './scene-style'

  // A menu item's popup in the menu's game (MenuGame.vue): where a new item
  // is born, and where an existing one is set - its name in every language
  // of the site, its icon, and what hangs on its hook: one page or
  // sub-items, never both. Nothing in the menu changes until «Готово» -
  // then the item is written into `items` in place (the screen's watcher
  // autosaves it) and `done` tells the scene which item to show.
  //
  // The one place in the client's game that edits in a popup - her call
  // (2026-12-29): an item added on the page itself went unnoticed.
  const open = defineModel<boolean>({ default: false })
  const props = defineProps<{
    items: MenuItemModel[]
    // The item being set; null for a new one.
    entry: Entry | null
    // A new item made by dropping a page on «+»: that page on its hook.
    preset?: LinkTarget | null
    pages: DynamicPageListItem[]
    pageTitles: Record<string, PageTitle>
    locale: string
    nameOf: (entry: Entry) => string
  }>()
  // entry: the item to show (null when it is gone), message: what happened
  const emit = defineEmits<{ done: [entry: Entry | null, message: string] }>()

  const { smAndDown } = useDisplay()

  type Draft = {
    title: Record<string, string>
    icon: string
    mode: 'page' | 'subs'
    link: LinkTarget | null
    subs: Entry[]
  }
  const draft = ref<Draft>({ title: {}, icon: '', mode: 'page', link: null, subs: [] })

  const isSub = computed(() => !!props.entry && !!parentOf(props.items, props.entry))
  const isNew = computed(() => !props.entry)

  watch(open, value => {
    if (!value) {
      return
    }
    const entry = props.entry
    draft.value = {
      title: Object.fromEntries(siteLocales().map(locale => [locale, String(entry?.title?.[locale] ?? '')])),
      icon: (entry as MenuItemModel | null)?.icon ?? '',
      mode: entry && hasSubs(entry) ? 'subs' : 'page',
      link: entry ? (hasLink(entry) ? linkOf(entry) : null) : (props.preset ? { ...props.preset } : null),
      subs: entry ? [...subItems(entry)] : [],
    }
    iconOpen.value = false
    void nextTick(() => {
      const field = document.querySelector<HTMLInputElement>('.menu-item-popup input')
      if (field && isNew.value && !props.preset) {
        field.focus()
      }
    })
  }, { immediate: true })

  const draftKey = computed(() => draft.value.link ? linkKey(draft.value.link) : null)
  const full = computed(() => draft.value.mode === 'page' ? !!draft.value.link : draft.value.subs.length > 0)

  // What the draft's link is called - the page's name, an own page's name.
  function linkName (link: LinkTarget | null, locale = props.locale): string {
    if (!link) {
      return ''
    }
    const pageId = linkedPageId(link)
    if (pageId) {
      return pageTitleText(props.pageTitles[pageId], locale) || pageId
    }
    const special = menuSpecialLink(link.route)
    return special ? pageTitleText(special.title, locale) : (link.route ?? '')
  }

  const draftName = computed(() => draft.value.title[props.locale]?.trim() || linkName(draft.value.link) || '')
  const heading = computed(() => {
    if (!isNew.value) {
      return t('menuGame.popup.editTitle', { name: draftName.value || props.nameOf(props.entry!) })
    }
    return draftName.value ? t('menuGame.popup.newTitleNamed', { name: draftName.value }) : t('menuGame.popup.newTitle')
  })
  const say = computed(() => {
    if (isNew.value) {
      return full.value ? t('menuGame.popup.sayNewFull') : t('menuGame.popup.sayNewEmpty')
    }
    return full.value ? t('menuGame.popup.sayEdit') : t('menuGame.popup.sayEditEmpty')
  })

  function placeholder (locale: string): string {
    if (draft.value.link) {
      return linkName(draft.value.link, locale)
    }
    return locale === props.locale ? t('menuGame.popup.namePlaceholder') : ''
  }

  const modes = computed(() => [
    { value: 'page' as const, label: t('menuGame.popup.modePage'), icon: 'mdi-file-outline' },
    { value: 'subs' as const, label: t('menuGame.popup.modeSubs'), icon: 'mdi-file-tree-outline' },
  ])

  // Every page, and the site's own pages, as cards to pick one of.
  type Pick = { key: string, link: LinkTarget, name: string, icon: string, note: string, used: boolean }
  const pagePicks = computed<Pick[]>(() => {
    const note = (link: LinkTarget, hidden = false) => {
      const holder = holderOf(props.items, linkKey(link))
      if (holder && holder === props.entry) {
        return { note: t('menuGame.popup.here'), used: false }
      }
      if (holder) {
        return { note: t('menuGame.onHook', { name: props.nameOf(holder) }), used: true }
      }
      return { note: hidden ? `${t('menuGame.hidden')} · ${t('menuGame.notInMenu')}` : t('menuGame.notInMenu'), used: false }
    }
    const pages = props.pages.map(page => {
      const link = { route: 'dynamic-page', params: { pageId: page.pageId } }
      return { key: linkKey(link)!, link, name: pageTitleText(page.title, props.locale) || page.pageId, icon: page.pageId === 'home-page' ? 'mdi-home-outline' : 'mdi-file-outline', ...note(link, page.visible === false) }
    })
    const specials = MENU_SPECIAL_LINKS.map(special => {
      const link = { route: special.route, ...(special.params ? { params: special.params } : {}) }
      return { key: linkKey(link)!, link, name: pageTitleText(special.title, props.locale), icon: special.icon, ...note(link) }
    })
    const all: Pick[] = [...pages, ...specials]
    // A link of some other kind (an older route) stays pickable, not lost.
    const current = draft.value.link
    if (current && !all.some(pick => pick.key === draftKey.value)) {
      all.push({ key: draftKey.value!, link: current, name: t('menuGame.popup.route', { route: current.route ?? '' }), icon: 'mdi-link-variant', note: t('menuGame.popup.here'), used: false })
    }
    return all
  })

  function pickPage (pick: Pick) {
    if (draftKey.value === pick.key) {
      draft.value.link = null
      return
    }
    // keeps the block to scroll to when it is the same page again
    draft.value.link = pick.key === linkKey(props.entry ? linkOf(props.entry) : {}) && props.entry ? linkOf(props.entry) : structuredClone(pick.link)
  }

  // Any other item without sub-items of its own may become a sub-item.
  const subPicks = computed(() => {
    const result: { entry: Entry, name: string, icon: string, note: string }[] = []
    for (const item of props.items) {
      const add = (entry: Entry, parent: MenuItemModel | null) => {
        if (entry === props.entry || hasSubs(entry)) {
          return
        }
        let note = t('menuGame.popup.topLevel')
        if (parent) {
          note = parent === props.entry ? t('menuGame.popup.alreadyHere') : t('menuGame.popup.subOf', { name: props.nameOf(parent) })
        }
        const pageId = linkedPageId(entry)
        result.push({ entry, name: props.nameOf(entry), icon: (entry as MenuItemModel).icon?.startsWith('mdi-') ? (entry as MenuItemModel).icon! : (pageId ? 'mdi-file-outline' : 'mdi-menu'), note })
      }
      add(item, null)
      for (const sub of subItems(item)) {
        add(sub, item)
      }
    }
    return result
  })

  function pickSub (entry: Entry) {
    const subs = draft.value.subs
    draft.value.subs = subs.includes(entry) ? subs.filter(sub => sub !== entry) : [...subs, entry]
  }

  // Where on its page the item leads - the top, or one block on it
  // (MenuLinkDialog, the same «Налаштування переходу» as before).
  const linkDialogOpen = ref(false)
  const targetText = computed(() => {
    const link = draft.value.link
    if (!link || !linkedPageId(link)) {
      return ''
    }
    return t('menuGame.popup.target', { where: link.hash ? t('menuGame.popup.toBlockHash', { hash: link.hash }) : t('menuGame.popup.toTop') })
  })

  const iconOpen = ref(false)

  function close () {
    open.value = false
  }

  function cancel () {
    open.value = false
  }

  function done () {
    const items = props.items
    let entry: Entry
    if (props.entry) {
      entry = props.entry
    } else {
      items.push({ selected: null, expanded: false })
      entry = items.at(-1)!
    }
    const sub = !!parentOf(items, entry)
    const title = Object.fromEntries(Object.entries(draft.value.title).map(([locale, value]) => [locale, value.trim()]))
    if (Object.values(title).some(Boolean)) {
      entry.title = title
    } else {
      delete entry.title
    }
    if (!sub) {
      if (draft.value.icon) {
        (entry as MenuItemModel).icon = draft.value.icon
      } else {
        delete (entry as MenuItemModel).icon
      }
    }
    // the item's sub-items it no longer has go up, right after it
    const wanted = draft.value.mode === 'subs' && !sub ? draft.value.subs : []
    const next = sub ? null : items[items.indexOf(entry as MenuItemModel) + 1] ?? null
    for (const gone of subItems(entry).filter(child => !wanted.includes(child))) {
      removeEntry(items, gone)
      insertTop(items, gone, next)
    }
    if (draft.value.mode === 'page' || sub) {
      const link = draft.value.link
      if (link) {
        releaseLink(items, link, entry)
        setLink(entry, link)
      } else if (hasLink(entry)) {
        clearLink(entry, sub)
      }
    } else {
      if (hasLink(entry)) {
        clearLink(entry, false)
      }
      for (const child of wanted.filter(child => !subItems(entry).includes(child as SubmenuItemModel))) {
        removeEntry(items, child)
        insertSub(entry as MenuItemModel, child, null)
      }
    }
    // an own page of the site has no name to follow: its own, unless one
    // was written
    const special = menuSpecialLink(entry.route)
    if (special && !entry.title) {
      entry.title = { ...special.title }
    }
    dropRepeatedLabels([entry as MenuItemModel], props.pageTitles)
    const name = props.nameOf(entry)
    open.value = false
    emit('done', entry, isNew.value ? t('menuGame.popup.added', { name }) : t('menuGame.popup.saved', { name }))
  }

  function remove () {
    const entry = props.entry!
    const items = props.items
    const children = subItems(entry)
    const name = props.nameOf(entry)
    let after: MenuItemModel | null = items[items.indexOf(entry as MenuItemModel) + 1] ?? null
    removeEntry(items, entry)
    // its sub-items stay in the menu, where it stood
    for (const child of children.toReversed()) {
      after = insertTop(items, child, after)
    }
    open.value = false
    emit('done', null, children.length > 0 ? t('menuGame.popup.deletedSubs', { name }) : t('menuGame.popup.deleted', { name }))
  }

  function toTop () {
    const entry = props.entry!
    const items = props.items
    const parent = parentOf(items, entry)
    removeEntry(items, entry)
    const top = insertTop(items, entry, parent ? items[items.indexOf(parent) + 1] ?? null : null)
    open.value = false
    emit('done', top, t('menuGame.popup.nowTop', { name: props.nameOf(top) }))
  }
</script>

<template>
  <v-dialog
    v-model="open"
    content-class="menu-item-popup-wrap"
    :fullscreen="smAndDown"
    max-width="780"
    persistent
    scrollable
    @keydown.esc="cancel"
  >
    <div class="menu-item-popup" role="document" :style="menuGameStyle">
      <button
        :aria-label="t('menuGame.popup.close')"
        class="mip-close"
        :title="t('menuGame.popup.close')"
        type="button"
        @click="close"
      >
        <v-icon icon="mdi-close" />
      </button>
      <div class="mip-body">
        <div class="mip-head">
          <span :class="['mip-hook', { 'mip-hook--full': full }]"><v-icon icon="mdi-hook" /></span>
          <div>
            <h2 class="mip-title">{{ heading }}</h2>
            <p class="mip-say">{{ say }}</p>
          </div>
        </div>

        <h4 class="mip-label">
          {{ t('menuGame.popup.name') }}
          <small v-if="draft.link && linkedPageId(draft.link)">{{ t('menuGame.popup.nameHint') }}</small>
        </h4>
        <div class="mip-langs">
          <SveTextField
            v-for="code of siteLocales()"
            :key="code"
            v-model="draft.title[code]"
            :label="code"
            :placeholder="placeholder(code)"
            @keydown.enter="done"
          />
        </div>

        <template v-if="!isSub">
          <h4 class="mip-label">{{ t('menuGame.popup.icon') }}</h4>
          <div class="mip-icon-row">
            <v-menu v-model="iconOpen" :close-on-content-click="false" location="bottom start">
              <template #activator="{ props: menuProps }">
                <button v-bind="menuProps" :class="['mip-icon', { 'mip-icon--set': draft.icon }]" type="button">
                  <v-icon :icon="draft.icon.startsWith('mdi-') ? draft.icon : 'mdi-shape-outline'" />
                  <span>{{ draft.icon ? t('menuGame.popup.chooseIcon') : t('menuGame.popup.noIcon') }}</span>
                </button>
              </template>
              <div class="mip-icon-picker editor-panel">
                <IconPicker v-model:icon="draft.icon" />
              </div>
            </v-menu>
            <SveButton
              v-if="draft.icon"
              icon="mdi-close"
              size="sm"
              variant="ghost"
              @click="draft.icon = ''"
            >{{ t('menuGame.popup.noIcon') }}</SveButton>
          </div>
        </template>

        <h4 class="mip-label">{{ t('menuGame.popup.what') }}</h4>
        <SveSegmented v-if="!isSub" v-model="draft.mode" :options="modes" />
        <p class="mip-rule">
          <v-icon icon="mdi-information-outline" />
          {{ isSub ? t('menuGame.popup.ruleSub') : draft.mode === 'page' ? t('menuGame.popup.rulePage') : t('menuGame.popup.ruleSubs') }}
        </p>

        <div v-if="draft.mode === 'page' || isSub" class="mip-picks">
          <button
            v-for="pick of pagePicks"
            :key="pick.key"
            :aria-pressed="draftKey === pick.key"
            :class="['mip-pick', { 'mip-pick--used': pick.used && draftKey !== pick.key }]"
            type="button"
            @click="pickPage(pick)"
          >
            <v-icon :icon="pick.icon" />
            <b>{{ pick.name }}</b>
            <small>{{ pick.note }}</small>
          </button>
        </div>
        <div v-else class="mip-picks">
          <button
            v-for="pick of subPicks"
            :key="pick.name + pick.note"
            :aria-pressed="draft.subs.includes(pick.entry)"
            class="mip-pick"
            type="button"
            @click="pickSub(pick.entry)"
          >
            <v-icon :icon="pick.icon" />
            <b>{{ pick.name }}</b>
            <small>{{ pick.note }}</small>
          </button>
          <div v-if="subPicks.length === 0" class="mip-pick mip-pick--none">{{ t('menuGame.popup.noCandidates') }}</div>
        </div>

        <p v-if="targetText && (draft.mode === 'page' || isSub)" class="mip-target">
          {{ targetText }}
          <SveButton size="sm" variant="ghost" @click="linkDialogOpen = true">{{ t('menuGame.popup.moreExact') }}</SveButton>
        </p>
      </div>

      <div class="mip-foot">
        <template v-if="!isNew">
          <SveButton icon="mdi-trash-can-outline" variant="ghost" @click="remove">{{ t('menuGame.popup.delete') }}</SveButton>
          <SveButton v-if="isSub" icon="mdi-arrow-up" variant="secondary" @click="toTop">{{ t('menuGame.popup.up') }}</SveButton>
        </template>
        <SveButton v-else icon="mdi-close" variant="ghost" @click="cancel">{{ t('menuGame.popup.cancelNew') }}</SveButton>
        <span class="mip-spacer" />
        <SveButton variant="primary" @click="done">{{ t('menuGame.popup.done') }}</SveButton>
      </div>
    </div>
    <MenuLinkDialog v-if="draft.link" v-model="linkDialogOpen" :item="draft.link" />
  </v-dialog>
</template>

<style scoped>
  .menu-item-popup {
    position: relative;
    display: flex;
    flex-direction: column;
    max-height: calc(100vh - 48px);
    border-radius: 20px;
    border: solid 1px color-mix(in srgb, var(--mg-glow) 70%, transparent);
    background: var(--mg-bg);
    color: var(--mg-ink);
    box-shadow: 0 0 30px color-mix(in srgb, var(--mg-glow) 28%, transparent), 0 24px 60px #000c;
    overflow: hidden;
  }
  .mip-body {
    overflow: auto;
    padding: 20px 20px 12px;
  }
  .mip-close {
    position: absolute;
    top: 12px;
    right: 12px;
    z-index: 1;
    width: 36px;
    height: 36px;
    border: 0;
    border-radius: 50%;
    background: transparent;
    color: var(--mg-grey);
    cursor: pointer;
  }
  .mip-close:hover {
    color: var(--mg-muted);
  }
  .mip-head {
    display: flex;
    align-items: center;
    gap: 14px;
    padding-right: 40px;
  }
  .mip-hook {
    flex: none;
    display: grid;
    place-items: center;
    width: 52px;
    height: 52px;
    border-radius: 50%;
    font-size: 28px;
    color: var(--sve-warning);
    border: dashed 1.5px color-mix(in srgb, var(--sve-warning) 75%, transparent);
    animation: mip-breathe 2.4s ease-in-out infinite;
  }
  .mip-hook--full {
    color: var(--sve-success);
    border: solid 1.5px var(--sve-success);
    box-shadow: 0 0 16px color-mix(in srgb, var(--sve-success) 40%, transparent);
    animation: none;
  }
  @keyframes mip-breathe {
    50% { box-shadow: 0 0 16px color-mix(in srgb, var(--sve-warning) 45%, transparent); }
  }
  .mip-title {
    margin: 0;
    font-size: 20px;
    font-weight: 600;
    color: var(--mg-ink);
  }
  .mip-say {
    margin: 3px 0 0;
    font-size: 13px;
    color: var(--mg-special);
  }
  .mip-label {
    margin: 20px 0 8px;
    font-size: 14px;
    font-weight: 600;
  }
  .mip-label small {
    margin-left: 6px;
    font-weight: 400;
    color: var(--mg-special);
  }
  .mip-langs {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
    gap: 10px;
  }
  .mip-icon-row {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .mip-icon {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 6px 14px 6px 8px;
    border-radius: 12px;
    border: solid 1px var(--mg-line);
    background: transparent;
    color: var(--mg-muted);
    cursor: pointer;
  }
  .mip-icon .v-icon {
    font-size: 22px;
  }
  .mip-icon--set {
    border-color: var(--mg-glow);
    color: var(--mg-ink);
  }
  .mip-icon--set .v-icon {
    color: var(--mg-glow);
  }
  .mip-icon-picker {
    width: min(360px, calc(100vw - 32px));
    padding: 12px;
  }
  .mip-rule {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 10px 0 0;
    font-size: 12.5px;
    color: var(--mg-special);
  }
  .mip-rule .v-icon {
    font-size: 16px;
  }
  .mip-picks {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(156px, 1fr));
    gap: 8px;
    margin-top: 10px;
  }
  .mip-pick {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 4px;
    padding: 10px 12px;
    border-radius: 12px;
    border: solid 1px var(--mg-line);
    background: color-mix(in srgb, var(--mg-deep) 60%, transparent);
    color: var(--mg-ink);
    text-align: left;
    cursor: pointer;
  }
  .mip-pick .v-icon {
    font-size: 18px;
    color: var(--mg-glow);
  }
  .mip-pick b {
    font-size: 13.5px;
    font-weight: 600;
  }
  .mip-pick small {
    font-size: 11.5px;
    color: var(--mg-grey);
  }
  .mip-pick--used {
    opacity: .62;
  }
  .mip-pick[aria-pressed="true"] {
    opacity: 1;
    border-color: var(--mg-glow);
    box-shadow: 0 0 0 1px var(--mg-glow), 0 0 14px color-mix(in srgb, var(--mg-glow) 40%, transparent);
  }
  .mip-pick[aria-pressed="true"]::after {
    content: '\F012C';
    position: absolute;
    top: 8px;
    right: 9px;
    font: normal 16px 'Material Design Icons';
    color: var(--mg-glow);
  }
  .mip-pick--none {
    grid-column: 1 / -1;
    cursor: default;
    color: var(--mg-special);
    font-size: 13px;
  }
  .mip-target {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
    margin: 14px 0 0;
    font-size: 13px;
    color: var(--mg-special);
  }
  .mip-foot {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
    padding: 12px 20px;
    border-top: solid 1px var(--mg-line);
    background: color-mix(in srgb, var(--mg-bg) 94%, transparent);
  }
  .mip-spacer {
    flex: 1;
  }
  @media (max-width: 960px) {
    .menu-item-popup {
      max-height: none;
      height: 100%;
      border-radius: 0;
    }
    .mip-body {
      flex: 1;
      padding: 18px 14px 10px;
    }
    .mip-foot {
      padding: 10px 14px;
    }
    .mip-picks {
      grid-template-columns: 1fr 1fr;
    }
  }
</style>
