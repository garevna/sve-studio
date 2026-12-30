<script setup lang="ts">
  import type { LinkTarget, MenuItemModel, SubmenuItemModel } from '@/types/MenuItemModel'
  import type { DynamicPageListItem } from '@/types/TemplateBlockModel'
  import type { PageTitle } from '@/utils/page-title'
  import { computed, nextTick, onBeforeUnmount, onMounted, ref, toRaw } from 'vue'
  import { MENU_SPECIAL_LINKS, menuSpecialLink } from '@/configs/menu-special-links'
  import { t } from '@/i18n'
  import { useUiFeedbackStore } from '@/stores/ui-feedback'
  import {
    apply, countEntries, emptyHooks, type Entry, hasLink, hasSubs, holderOf, isEmptyHook,
    linkKey, linkOf, type Outcome, type Source, subItems, type Target, why,
  } from '@/utils/menu-game'
  import { hasOwnLabel, linkedPageId, menuLabel, pageTitleText } from '@/utils/page-title'
  import MenuItemPopup from './MenuItemPopup.vue'
  import { menuGameStyle } from './scene-style'

  // The main menu's settings as a game - the Клієнт look's version of the
  // menu screen (MenuSettingsView.vue; the Дев and Дизайнер looks keep the
  // plain form). Her design, 2026-12-29:
  //
  // - on top, the menu's items hang under a glowing boom, each on a hook;
  // - below, every page of the site lies as a neon panel (and the site's
  //   own pages - the account, signing in);
  // - a page is dragged onto a hook (one page per item); an item onto
  //   another's hook makes it a sub-item (any number) - never both on one
  //   hook (rules: utils/menu-game.ts);
  // - another page on a hook sends the old one back among the pages; an
  //   item with nothing on its hook shows an empty hook, and the top counts
  //   them;
  // - items and sub-items change places by dragging them between others;
  // - «+» beside the title, or a page dropped on it, opens a new item's
  //   popup; a click on an item opens its own (MenuItemPopup.vue);
  // - on a phone (or anywhere): tap a page - it is "in hand" - then tap a
  //   hook.
  //
  // Works on menu-content.json's own items in place; the screen's watcher
  // autosaves every change as a draft, as before.
  const items = defineModel<MenuItemModel[]>({ required: true })
  const props = defineProps<{
    pages: DynamicPageListItem[]
    pageTitles: Record<string, PageTitle>
    locale: string
  }>()

  const feedback = useUiFeedbackStore()

  // --- names ---
  function nameOf (entry: Entry): string {
    const label = menuLabel(entry, props.locale, props.pageTitles)
    if (label) {
      return label
    }
    const special = menuSpecialLink(entry.route)
    return (special && pageTitleText(special.title, props.locale)) || (linkedPageId(entry) ?? '') || t('menuGame.untitled')
  }
  function linkName (link: LinkTarget): string {
    const pageId = linkedPageId(link)
    if (pageId) {
      return pageTitleText(props.pageTitles[pageId], props.locale) || pageId
    }
    const special = menuSpecialLink(link.route)
    return special ? pageTitleText(special.title, props.locale) : (link.route ?? '')
  }
  function linkIcon (link: LinkTarget): string {
    const pageId = linkedPageId(link)
    if (pageId) {
      return pageId === 'home-page' ? 'mdi-home-outline' : 'mdi-file-outline'
    }
    return menuSpecialLink(link.route)?.icon ?? 'mdi-link-variant'
  }
  // An own text over what hangs on the hook - the marked exception.
  const ownOverPage = (entry: Entry) => hasLink(entry) && hasOwnLabel(entry) && nameOf(entry) !== linkName(entry)
  function subCountText (entry: Entry) {
    return t('menuGame.subCount', { count: subItems(entry).length })
  }
  function itemIcon (entry: Entry): string {
    const icon = (entry as MenuItemModel).icon
    if (icon?.startsWith('mdi-')) {
      return icon
    }
    return hasSubs(entry) ? 'mdi-file-tree-outline' : 'mdi-menu'
  }

  // --- keys: the items have no ids of their own; the scene gives them
  // some for as long as it is open ---
  let seq = 0
  const keys = new WeakMap<object, string>()
  const byKey = new Map<string, Entry>()
  function keyOf (entry: Entry): string {
    const raw = toRaw(entry)
    let key = keys.get(raw)
    if (!key) {
      key = `e${++seq}`
      keys.set(raw, key)
    }
    byKey.set(key, entry)
    return key
  }

  // --- the pages: every page of the site, and its own pages ---
  type Panel = { key: string, link: LinkTarget, name: string, icon: string, hidden: boolean, special: boolean }
  const panels = computed<Panel[]>(() => [
    ...props.pages.map(page => {
      const link = { route: 'dynamic-page', params: { pageId: page.pageId } }
      return { key: linkKey(link)!, link, name: pageTitleText(page.title, props.locale) || page.pageId, icon: linkIcon(link), hidden: page.visible === false, special: false }
    }),
    ...MENU_SPECIAL_LINKS.map(special => {
      const link = { route: special.route, ...(special.params ? { params: special.params } : {}) }
      return { key: linkKey(link)!, link, name: pageTitleText(special.title, props.locale), icon: special.icon, hidden: false, special: true }
    }),
  ])
  const holderOfPanel = (panel: Panel) => holderOf(items.value, panel.key)

  const tallyItems = computed(() => countEntries(items.value))
  const tallyEmpty = computed(() => emptyHooks(items.value))

  // --- what a drag-and-drop string means ---
  function sourceOf (ref: string): Source | null {
    const [kind, key] = ref.split('|')
    if (kind === 'item') {
      const entry = byKey.get(key!)
      return entry ? { kind: 'item', entry } : null
    }
    if (kind === 'panel') {
      const panel = panels.value.find(found => found.key === key)
      return panel ? { kind: 'link', link: structuredClone(toRaw(panel.link)) } : null
    }
    if (kind === 'chip') {
      const entry = byKey.get(key!)
      return entry && hasLink(entry) ? { kind: 'link', link: linkOf(entry), from: entry } : null
    }
    return null
  }
  function targetOf (ref: string): Target | null {
    const [kind, a, b] = ref.split('|')
    if (kind === 'item') {
      const entry = byKey.get(a!)
      return entry ? { kind: 'item', entry } : null
    }
    if (kind === 'gap') {
      return { kind: 'gap', before: a === 'end' ? null : (byKey.get(a!) as MenuItemModel) ?? null }
    }
    if (kind === 'subgap') {
      const group = byKey.get(a!) as MenuItemModel | undefined
      return group ? { kind: 'subgap', group, before: b === 'end' ? null : (byKey.get(b!) as SubmenuItemModel) ?? null } : null
    }
    if (kind === 'pages') {
      return { kind: 'pages' }
    }
    if (kind === 'new') {
      return { kind: 'new' }
    }
    return null
  }
  function describe (source: Source): string {
    return source.kind === 'item' ? nameOf(source.entry) : linkName(source.link)
  }

  // What happened, in words.
  function told (outcome: Outcome): string {
    if (outcome.did === 'hung') {
      return outcome.back
        ? t('menuGame.did.swapped', { page: linkName(outcome.link), back: linkName(outcome.back) })
        : t('menuGame.did.hung', { page: linkName(outcome.link), item: nameOf(outcome.on) })
    }
    if (outcome.did === 'nowSub') {
      return t('menuGame.did.nowSub', { item: nameOf(outcome.entry), group: nameOf(outcome.of) })
    }
    if (outcome.did === 'unhung') {
      return t('menuGame.did.unhung', { page: linkName(outcome.link) })
    }
    return ''
  }

  // Drops something somewhere; false when not allowed (and says why).
  function drop (source: Source, target: Target): boolean {
    const refusal = why(items.value, source, target)
    if (refusal === 'skip') {
      return false
    }
    if (refusal) {
      feedback.notifyWarning(t(`menuGame.no.${refusal}`))
      return false
    }
    const outcome = apply(items.value, source, target)
    if (outcome.did === 'new') {
      openItem(null, outcome.link)
      return true
    }
    const text = told(outcome)
    if (text) {
      feedback.notifySuccess(text)
    }
    if (outcome.did === 'nowSub') {
      flash(outcome.entry)
    }
    return true
  }

  // --- the item's popup ---
  const popupOpen = ref(false)
  const popupEntry = ref<Entry | null>(null)
  const popupPreset = ref<LinkTarget | null>(null)
  function openItem (entry: Entry | null, preset: LinkTarget | null = null) {
    held.value = null
    // the last action's messages are old news now - and they would lie
    // over the popup's close button (both at the top right)
    for (const item of feedback.notifications) {
      feedback.dismiss(item.id)
    }
    popupEntry.value = entry
    popupPreset.value = preset
    popupOpen.value = true
  }
  function popupDone (entry: Entry | null, message: string) {
    feedback.notifySuccess(message)
    if (entry) {
      flash(entry)
    }
  }

  // The item is shown where it now stands, glowing for a moment.
  const flashKey = ref<string | null>(null)
  let flashTimer: ReturnType<typeof setTimeout> | null = null
  function flash (entry: Entry) {
    const key = keyOf(entry)
    flashKey.value = key
    void nextTick(() => {
      root.value?.querySelector(`[data-item="${key}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' })
    })
    if (flashTimer) {
      clearTimeout(flashTimer)
    }
    flashTimer = setTimeout(() => {
      flashKey.value = null
    }, 3800)
  }

  function unhang (entry: Entry) {
    const link = linkOf(entry)
    drop({ kind: 'link', link, from: entry }, { kind: 'pages' })
  }

  // --- dragging, and taking in hand (tap - tap) ---
  const root = ref<HTMLElement | null>(null)
  const row = ref<HTMLElement | null>(null)
  const held = ref<{ ref: string, name: string } | null>(null)
  const dragging = ref(false)
  // A finger first scrolls the page: it lifts a thing only after holding it
  // still for a moment (armed); a mouse lifts it at once.
  type Drag = { ref: string, source: Source, from: HTMLElement, x: number, y: number, moved: boolean, armed: boolean, touch: boolean, ghost: HTMLElement | null, cx: number, cy: number, scrolling: boolean }
  let drag: Drag | null = null
  let armTimer: ReturnType<typeof setTimeout> | null = null
  const LIFT_AFTER = 350

  function cancelDrag () {
    if (armTimer) {
      clearTimeout(armTimer)
      armTimer = null
    }
    drag?.ghost?.remove()
    drag?.from.classList.remove('is-lifted')
    drag = null
    dragging.value = false
    mark(null)
  }

  function dropAt (x: number, y: number): HTMLElement | null {
    const element = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-drop]') ?? null
    return element && root.value?.contains(element) ? element : null
  }
  function mark (element: HTMLElement | null) {
    for (const node of root.value?.querySelectorAll('.is-ok, .is-no, .is-over') ?? []) {
      node.classList.remove('is-ok', 'is-no', 'is-over')
    }
    if (drag?.ghost) {
      delete drag.ghost.dataset.why
    }
    if (!element || !drag) {
      return
    }
    const target = targetOf(element.dataset.drop!)
    const refusal = target ? why(items.value, drag.source, target) : 'skip'
    if (refusal === 'skip') {
      return
    }
    if (element.classList.contains('mg-gap') || element.classList.contains('mg-subgap')) {
      if (!refusal) {
        element.classList.add('is-over')
      }
      return
    }
    element.classList.add(refusal ? 'is-no' : 'is-ok')
    if (refusal && drag.ghost) {
      drag.ghost.dataset.why = t(`menuGame.no.${refusal}`)
    }
  }

  function onPointerDown (event: PointerEvent) {
    if (event.button !== 0 || popupOpen.value || (event.target as HTMLElement).closest('button, input')) {
      return
    }
    const from = (event.target as HTMLElement).closest<HTMLElement>('[data-drag]')
    if (!from) {
      return
    }
    const source = sourceOf(from.dataset.drag!)
    if (!source) {
      return
    }
    const touch = event.pointerType === 'touch'
    drag = { ref: from.dataset.drag!, source, from, x: event.clientX, y: event.clientY, moved: false, armed: !touch, touch, ghost: null, cx: event.clientX, cy: event.clientY, scrolling: false }
    if (touch) {
      armTimer = setTimeout(() => {
        armTimer = null
        if (drag && !drag.moved) {
          drag.armed = true
          drag.from.classList.add('is-lifted')
        }
      }, LIFT_AFTER)
    }
  }

  function onPointerMove (event: PointerEvent) {
    if (!drag) {
      return
    }
    if (!drag.moved && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 6) {
      return
    }
    // a finger that moves before the thing is lifted scrolls the page
    if (!drag.armed) {
      cancelDrag()
      return
    }
    if (!drag.moved) {
      drag.from.classList.remove('is-lifted')
      drag.moved = true
      const ghost = drag.from.cloneNode(true) as HTMLElement
      ghost.classList.add('mg-ghost')
      ghost.style.width = `${Math.min(drag.from.offsetWidth, 230)}px`
      root.value?.append(ghost)
      drag.ghost = ghost
      dragging.value = true
      held.value = null
    }
    event.preventDefault()
    drag.ghost!.style.left = `${event.clientX}px`
    drag.ghost!.style.top = `${event.clientY}px`
    drag.cx = event.clientX
    drag.cy = event.clientY
    mark(dropAt(event.clientX, event.clientY))
    if (!drag.scrolling) {
      drag.scrolling = true
      requestAnimationFrame(edgeScroll)
    }
  }

  // Near the screen's top or bottom edge the page scrolls, near the ends of
  // the row of items the row does: a hook out of sight is still reachable.
  function edgeScroll () {
    if (!drag?.moved) {
      if (drag) {
        drag.scrolling = false
      }
      return
    }
    const edge = 70
    const speed = (distance: number) => Math.ceil((edge - distance) / 4)
    const { cx, cy } = drag
    let moved = false
    if (cy < edge) {
      window.scrollBy(0, -speed(cy))
      moved = true
    } else if (cy > innerHeight - edge) {
      window.scrollBy(0, speed(innerHeight - cy))
      moved = true
    }
    const box = row.value?.getBoundingClientRect()
    if (box && row.value && cy > box.top && cy < box.bottom && row.value.scrollWidth > row.value.clientWidth) {
      if (cx < box.left + edge) {
        row.value.scrollLeft -= speed(cx - box.left)
        moved = true
      } else if (cx > box.right - edge) {
        row.value.scrollLeft += speed(box.right - cx)
        moved = true
      }
    }
    if (moved) {
      mark(dropAt(cx, cy))
    }
    requestAnimationFrame(edgeScroll)
  }

  function onPointerUp (event: PointerEvent) {
    if (!drag) {
      return
    }
    const { moved, source, armed, touch, ref: dragRef } = drag
    const over = moved ? dropAt(event.clientX, event.clientY) : null
    cancelDrag()
    // lifted and let go in place: neither a tap nor a drop
    if (touch && armed && !moved) {
      return
    }
    if (moved) {
      const target = over && targetOf(over.dataset.drop!)
      if (target) {
        drop(source, target)
      }
      return
    }
    // a tap: with something in hand, a hook takes it
    const tapped = (event.target as HTMLElement).closest<HTMLElement>('[data-drop]')
    if (held.value && tapped && held.value.ref !== dragRef) {
      const inHand = sourceOf(held.value.ref)
      const target = targetOf(tapped.dataset.drop!)
      held.value = null
      if (inHand && target) {
        drop(inHand, target)
      }
      return
    }
    // an item: its popup; a page: into the hand (or out of it)
    if (source.kind === 'item') {
      openItem(source.entry)
      return
    }
    if (held.value?.ref === dragRef) {
      held.value = null
      return
    }
    held.value = { ref: dragRef, name: describe(source) }
  }

  // A tap on a place that is not itself draggable (an empty hook, the row
  // of pages) with something in hand.
  function onClick (event: MouseEvent) {
    if (!held.value || (event.target as HTMLElement).closest('[data-drag], button')) {
      return
    }
    const place = (event.target as HTMLElement).closest<HTMLElement>('[data-drop]')
    if (!place) {
      return
    }
    const inHand = sourceOf(held.value.ref)
    const target = targetOf(place.dataset.drop!)
    held.value = null
    if (inHand && target) {
      drop(inHand, target)
    }
  }

  // While a finger carries something, the page must not scroll under it.
  function onTouchMove (event: TouchEvent) {
    if (drag?.armed) {
      event.preventDefault()
    }
  }

  onMounted(() => {
    document.addEventListener('pointermove', onPointerMove, { passive: false })
    document.addEventListener('pointerup', onPointerUp)
    document.addEventListener('pointercancel', cancelDrag)
    document.addEventListener('touchmove', onTouchMove, { passive: false })
  })
  onBeforeUnmount(() => {
    document.removeEventListener('pointermove', onPointerMove)
    document.removeEventListener('pointerup', onPointerUp)
    document.removeEventListener('pointercancel', cancelDrag)
    document.removeEventListener('touchmove', onTouchMove)
    cancelDrag()
    if (flashTimer) {
      clearTimeout(flashTimer)
    }
  })
</script>

<template>
  <div
    ref="root"
    :class="['menu-game', { 'menu-game--dragging': dragging, 'menu-game--holding': !!held }]"
    :style="menuGameStyle"
    @click="onClick"
    @contextmenu.prevent
    @pointerdown="onPointerDown"
  >
    <div class="mg-zone mg-zone--items">
      <div class="mg-zone__text">
        <h2>{{ t('menuGame.itemsTitle') }}</h2>
        <p>{{ t('menuGame.itemsHint') }}</p>
      </div>
      <span :class="['mg-tally', { 'mg-tally--warn': tallyEmpty > 0 }]">
        <v-icon :icon="tallyEmpty > 0 ? 'mdi-hook' : 'mdi-check'" />
        {{ t('menuGame.tally', { count: tallyItems }) }}<template v-if="tallyEmpty > 0"> · {{ t('menuGame.tallyEmpty', { count: tallyEmpty }) }}</template>
      </span>
      <button
        :aria-label="t('menuGame.add')"
        class="mg-add"
        data-drop="new"
        :title="t('menuGame.addTitle')"
        type="button"
        @click="openItem(null)"
      >
        <v-icon icon="mdi-plus" /><span class="mg-add__text">{{ t('menuGame.add') }}</span>
      </button>
    </div>

    <section class="mg-boom">
      <div ref="row" class="mg-items">
        <template v-for="item of items" :key="keyOf(item)">
          <div class="mg-gap" :data-drop="`gap|${keyOf(item)}`" />
          <div :class="['mg-item', { 'is-empty': isEmptyHook(item), 'is-new': flashKey === keyOf(item) }]" :data-item="keyOf(item)">
            <span class="mg-cable" />
            <v-icon class="mg-hook" icon="mdi-hook" />
            <div class="mg-head" :data-drag="`item|${keyOf(item)}`" :data-drop="`item|${keyOf(item)}`" :title="t('menuGame.dragItem')">
              <v-icon :icon="itemIcon(item)" />
              <b>{{ nameOf(item) }}</b>
              <span v-if="ownOverPage(item)" class="mg-own" :title="t('menuGame.ownTitle')">{{ t('menuGame.own') }}</span>
              <small v-if="hasSubs(item)">{{ subCountText(item) }}</small>
            </div>

            <div v-if="hasLink(item)" class="mg-slot" :data-drop="`item|${keyOf(item)}`">
              <div class="mg-chip" :data-drag="`chip|${keyOf(item)}`">
                <v-icon :icon="linkIcon(item)" />
                <span>{{ linkName(item) }}</span>
                <small v-if="item.hash" class="mg-chip__hash">{{ t('menuGame.toBlock') }}</small>
                <button :aria-label="t('menuGame.unhang')" :title="t('menuGame.unhang')" type="button" @click.stop="unhang(item)"><v-icon icon="mdi-close" /></button>
              </div>
            </div>

            <div v-else-if="hasSubs(item)" class="mg-slot" :data-drop="`item|${keyOf(item)}`">
              <div class="mg-beam">
                <template v-for="sub of item.submenu" :key="keyOf(sub)">
                  <div class="mg-subgap" :data-drop="`subgap|${keyOf(item)}|${keyOf(sub)}`" />
                  <div :class="['mg-sub', { 'mg-sub--empty': !hasLink(sub), 'is-new': flashKey === keyOf(sub) }]" :data-drop="`item|${keyOf(sub)}`" :data-item="keyOf(sub)">
                    <span class="mg-sub__grip" :data-drag="`item|${keyOf(sub)}`" :title="t('menuGame.dragItem')">
                      <v-icon icon="mdi-hook" />
                      <b v-if="ownOverPage(sub) || !hasLink(sub)">{{ nameOf(sub) }}</b>
                      <span v-if="ownOverPage(sub)" class="mg-own">{{ t('menuGame.own') }}</span>
                    </span>
                    <div v-if="hasLink(sub)" class="mg-chip" :data-drag="`chip|${keyOf(sub)}`">
                      <v-icon :icon="linkIcon(sub)" />
                      <span>{{ linkName(sub) }}</span>
                      <small v-if="sub.hash" class="mg-chip__hash">{{ t('menuGame.toBlock') }}</small>
                      <button :aria-label="t('menuGame.unhang')" :title="t('menuGame.unhang')" type="button" @click.stop="unhang(sub)"><v-icon icon="mdi-close" /></button>
                    </div>
                    <span v-else class="mg-sub__empty">{{ t('menuGame.emptySub') }}</span>
                  </div>
                </template>
                <div class="mg-subgap" :data-drop="`subgap|${keyOf(item)}|end`" />
              </div>
            </div>

            <div v-else class="mg-slot mg-slot--empty" :data-drop="`item|${keyOf(item)}`">
              <v-icon icon="mdi-hook" />
              <span>{{ t('menuGame.emptyHook') }}<br>{{ t('menuGame.emptyHookHint') }}</span>
            </div>
          </div>
        </template>
        <div class="mg-gap" data-drop="gap|end" />
      </div>
    </section>

    <div class="mg-zone">
      <div class="mg-zone__text">
        <h2>{{ t('menuGame.pagesTitle') }}</h2>
        <p>{{ t('menuGame.pagesHint') }}</p>
      </div>
    </div>
    <section class="mg-pages" data-drop="pages">
      <div
        v-for="panel of panels"
        :key="panel.key"
        :class="['mg-panel', {
          'is-used': !!holderOfPanel(panel),
          'mg-panel--special': panel.special,
          'is-held': held?.ref === `panel|${panel.key}`,
        }]"
        :data-drag="`panel|${panel.key}`"
      >
        <span v-if="panel.hidden" class="mg-panel__hidden"><v-icon icon="mdi-eye-off-outline" /> {{ t('menuGame.hidden') }}</span>
        <v-icon class="mg-panel__icon" :icon="panel.icon" />
        <b>{{ panel.name }}</b>
        <small v-if="panel.special">{{ t('menuGame.special') }}</small>
        <span :class="['mg-panel__where', { 'mg-panel__where--free': !holderOfPanel(panel) }]">
          <v-icon :icon="holderOfPanel(panel) ? 'mdi-hook' : 'mdi-circle-outline'" />
          {{ holderOfPanel(panel) ? t('menuGame.onHook', { name: nameOf(holderOfPanel(panel)!) }) : t('menuGame.notInMenu') }}
        </span>
      </div>
    </section>
    <p class="mg-hint mg-hint--phone">{{ held ? t('menuGame.inHand', { name: held.name }) : t('menuGame.phoneHint') }}</p>
    <p v-if="held" class="mg-hint mg-hint--desk">{{ t('menuGame.inHand', { name: held.name }) }}</p>

    <MenuItemPopup
      v-model="popupOpen"
      :entry="popupEntry"
      :items="items"
      :locale="locale"
      :name-of="nameOf"
      :page-titles="pageTitles"
      :pages="pages"
      :preset="popupPreset"
      @done="popupDone"
    />
  </div>
</template>

<style scoped>
  .menu-game {
    position: relative;
    margin: -8px calc(-1 * clamp(16px, 5vw, 48px)) 0;
    padding: 8px clamp(16px, 5vw, 48px) 40px;
    color: var(--mg-ink);
    background:
      radial-gradient(1100px 500px at 20% -10%, color-mix(in srgb, var(--mg-primary) 18%, transparent), transparent 70%),
      radial-gradient(900px 500px at 100% 30%, color-mix(in srgb, var(--mg-glow) 10%, transparent), transparent 70%),
      var(--mg-deep);
    border-radius: 18px;
    user-select: none;
  }

  /* --- zones --- */
  .mg-zone {
    display: flex;
    align-items: center;
    gap: 14px;
    margin: 18px 0 10px;
  }
  .mg-zone__text {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: baseline;
    flex-wrap: wrap;
    gap: 4px 12px;
  }
  .mg-zone h2 {
    margin: 0;
    font-size: 19px;
    font-weight: 600;
    color: var(--mg-ink);
  }
  .mg-zone p {
    margin: 0;
    font-size: 13.5px;
    color: var(--mg-special);
  }
  .mg-tally {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 6px 12px;
    border-radius: 999px;
    font-size: 13px;
    white-space: nowrap;
    color: var(--mg-muted);
    background: color-mix(in srgb, var(--mg-line) 60%, transparent);
  }
  .mg-tally .v-icon {
    font-size: 16px;
  }
  .mg-tally--warn {
    color: var(--sve-warning);
    background: color-mix(in srgb, var(--sve-warning) 14%, transparent);
    box-shadow: 0 0 0 1px color-mix(in srgb, var(--sve-warning) 55%, transparent), 0 0 14px color-mix(in srgb, var(--sve-warning) 30%, transparent);
  }
  .mg-add {
    display: flex;
    align-items: center;
    gap: 6px;
    height: 42px;
    padding: 0 18px 0 12px;
    border-radius: 21px;
    border: solid 1.5px var(--mg-primary);
    background: color-mix(in srgb, var(--mg-primary) 24%, var(--mg-bg));
    color: var(--mg-ink);
    font: inherit;
    font-size: 14.5px;
    font-weight: 600;
    white-space: nowrap;
    cursor: pointer;
    box-shadow: 0 0 16px color-mix(in srgb, var(--mg-primary) 45%, transparent);
    transition: box-shadow .15s, background .15s, border-color .15s;
  }
  .mg-add .v-icon {
    font-size: 24px;
    color: var(--mg-glow);
  }
  .mg-add:hover,
  .mg-add:focus-visible {
    outline: none;
    background: color-mix(in srgb, var(--mg-primary) 40%, var(--mg-bg));
    box-shadow: 0 0 24px color-mix(in srgb, var(--mg-primary) 65%, transparent);
  }
  .menu-game--dragging .mg-add {
    border-style: dashed;
  }
  .mg-add.is-ok {
    border-color: var(--mg-green);
    background: color-mix(in srgb, var(--mg-green) 18%, var(--mg-bg));
    box-shadow: 0 0 22px color-mix(in srgb, var(--mg-green) 55%, transparent);
  }

  /* --- the boom and its hooks --- */
  .mg-boom {
    position: relative;
    padding-top: 18px;
  }
  .mg-boom::before {
    content: "";
    position: absolute;
    left: 0;
    right: 0;
    top: 0;
    height: 5px;
    border-radius: 5px;
    background: linear-gradient(90deg, transparent, var(--mg-primary) 6%, var(--mg-glow) 50%, var(--mg-primary) 94%, transparent);
    box-shadow: 0 0 18px color-mix(in srgb, var(--mg-glow) 55%, transparent);
  }
  .mg-items {
    display: flex;
    align-items: flex-start;
    overflow-x: auto;
    padding: 0 4px 14px;
    scrollbar-width: thin;
  }
  .mg-gap {
    flex: none;
    width: 14px;
    align-self: stretch;
    border-radius: 8px;
    transition: width .15s, background .15s;
  }
  .menu-game--dragging .mg-gap {
    width: 22px;
  }
  .mg-gap.is-over {
    width: 64px;
    background: color-mix(in srgb, var(--mg-glow) 18%, transparent);
    box-shadow: inset 0 0 0 1px var(--mg-glow);
  }
  .mg-item {
    flex: none;
    width: 216px;
    display: flex;
    flex-direction: column;
    align-items: stretch;
  }
  .mg-cable {
    align-self: center;
    width: 2px;
    height: 16px;
    background: color-mix(in srgb, var(--mg-muted) 70%, transparent);
  }
  .mg-hook {
    align-self: center;
    margin-top: -4px;
    font-size: 22px;
    color: var(--mg-muted);
  }
  .mg-item.is-empty > .mg-hook {
    color: var(--sve-warning);
    filter: drop-shadow(0 0 6px color-mix(in srgb, var(--sve-warning) 70%, transparent));
  }
  .mg-head {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 2px;
    padding: 9px 12px;
    border-radius: 12px;
    border: solid 1px color-mix(in srgb, var(--mg-primary) 70%, transparent);
    background: color-mix(in srgb, var(--mg-bg) 90%, transparent);
    box-shadow: 0 0 12px color-mix(in srgb, var(--mg-primary) 25%, transparent);
    cursor: grab;
  }
  .mg-head .v-icon {
    font-size: 18px;
    color: var(--mg-primary);
  }
  .mg-head b {
    flex: 1;
    min-width: 0;
    font-size: 14.5px;
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .mg-head small {
    font-size: 11.5px;
    color: var(--mg-special);
    white-space: nowrap;
  }
  .mg-head.is-ok,
  .mg-slot.is-ok,
  .mg-sub.is-ok {
    box-shadow: 0 0 0 2px var(--mg-green), 0 0 18px color-mix(in srgb, var(--mg-green) 45%, transparent);
  }
  .mg-head.is-no,
  .mg-slot.is-no,
  .mg-sub.is-no {
    box-shadow: 0 0 0 2px var(--sve-danger), 0 0 18px color-mix(in srgb, var(--sve-danger) 35%, transparent);
  }
  .mg-own {
    padding: 1px 6px;
    border-radius: 6px;
    font-size: 10.5px;
    color: var(--sve-warning);
    border: solid 1px color-mix(in srgb, var(--sve-warning) 60%, transparent);
  }
  .mg-slot {
    margin-top: 10px;
    border-radius: 12px;
    transition: box-shadow .15s;
  }
  .mg-slot--empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    padding: 14px 8px;
    text-align: center;
    font-size: 12.5px;
    color: var(--sve-warning);
    border: dashed 1.5px color-mix(in srgb, var(--sve-warning) 75%, transparent);
    animation: mg-breathe 2.4s ease-in-out infinite;
  }
  .mg-slot--empty .v-icon {
    font-size: 20px;
  }
  @keyframes mg-breathe {
    50% { box-shadow: 0 0 14px color-mix(in srgb, var(--sve-warning) 35%, transparent); }
  }
  .mg-chip {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 9px 10px 9px 12px;
    border-radius: 12px;
    border: solid 1px color-mix(in srgb, var(--mg-glow) 75%, transparent);
    background: color-mix(in srgb, var(--mg-bg) 85%, transparent);
    box-shadow: 0 0 12px color-mix(in srgb, var(--mg-glow) 30%, transparent);
    cursor: grab;
    animation: mg-swing .9s ease-out;
    transform-origin: 50% -12px;
  }
  @keyframes mg-swing {
    0% { transform: rotate(-5deg); }
    45% { transform: rotate(3deg); }
    75% { transform: rotate(-1.5deg); }
    100% { transform: none; }
  }
  .mg-chip .v-icon {
    font-size: 18px;
    color: var(--mg-glow);
  }
  .mg-chip span {
    flex: 1;
    min-width: 0;
    font-size: 13.5px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .mg-chip__hash {
    font-size: 10.5px;
    color: var(--mg-special);
  }
  .mg-chip button {
    flex: none;
    display: grid;
    place-items: center;
    width: 26px;
    height: 26px;
    border: 0;
    border-radius: 50%;
    background: transparent;
    color: var(--mg-grey);
    cursor: pointer;
  }
  .mg-chip button:hover {
    color: var(--mg-muted);
  }
  .mg-chip button .v-icon {
    font-size: 16px;
    color: inherit;
  }

  /* --- a group's sub-items --- */
  .mg-beam {
    position: relative;
    display: flex;
    flex-direction: column;
    padding-top: 6px;
  }
  .mg-beam::before {
    content: "";
    position: absolute;
    left: 8px;
    right: 8px;
    top: 0;
    height: 3px;
    border-radius: 3px;
    background: var(--mg-primary);
    box-shadow: 0 0 10px color-mix(in srgb, var(--mg-primary) 70%, transparent);
  }
  .mg-subgap {
    height: 8px;
    margin: 0 6px;
    border-radius: 6px;
    transition: height .15s, background .15s;
  }
  .menu-game--dragging .mg-subgap {
    height: 14px;
  }
  .mg-subgap.is-over {
    height: 40px;
    background: color-mix(in srgb, var(--mg-glow) 18%, transparent);
    box-shadow: inset 0 0 0 1px var(--mg-glow);
  }
  .mg-sub {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 4px;
    border-radius: 12px;
    transition: box-shadow .15s;
  }
  .mg-sub__grip {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 0 4px;
    font-size: 12.5px;
    color: var(--mg-muted);
    cursor: grab;
  }
  .mg-sub__grip .v-icon {
    font-size: 16px;
    color: var(--mg-primary);
  }
  .mg-sub__grip b {
    font-weight: 600;
    color: var(--mg-ink);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .mg-sub--empty .mg-sub__grip .v-icon {
    color: var(--sve-warning);
  }
  .mg-sub__empty {
    display: block;
    padding: 9px;
    border-radius: 10px;
    text-align: center;
    font-size: 12px;
    color: var(--sve-warning);
    border: dashed 1.5px color-mix(in srgb, var(--sve-warning) 75%, transparent);
  }
  .is-new > .mg-head,
  .mg-sub.is-new {
    animation: mg-new 1.8s ease-out 2;
  }
  @keyframes mg-new {
    40% { box-shadow: 0 0 0 3px var(--mg-green), 0 0 26px color-mix(in srgb, var(--mg-green) 60%, transparent); }
  }

  /* --- the pages --- */
  .mg-pages {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));
    gap: 12px;
    padding: 6px 2px 8px;
    border-radius: 16px;
    transition: box-shadow .15s;
  }
  .mg-pages.is-ok {
    box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--mg-green) 70%, transparent);
  }
  .mg-panel {
    --edge: var(--mg-glow);
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-height: 104px;
    padding: 14px;
    border-radius: 16px;
    border: solid 1px color-mix(in srgb, var(--edge) 70%, transparent);
    background: linear-gradient(160deg, color-mix(in srgb, var(--mg-panel) 85%, transparent), color-mix(in srgb, var(--mg-bg) 92%, transparent));
    box-shadow: 0 0 16px color-mix(in srgb, var(--edge) 22%, transparent);
    cursor: grab;
    transition: transform .15s, box-shadow .15s, opacity .15s;
  }
  .mg-panel:hover {
    transform: translateY(-2px);
  }
  .mg-panel__icon {
    font-size: 22px;
    color: var(--edge);
  }
  .mg-panel b {
    font-size: 14.5px;
    font-weight: 600;
  }
  .mg-panel small {
    font-size: 12px;
    color: var(--mg-special);
  }
  .mg-panel__where {
    margin-top: auto;
    display: flex;
    align-items: center;
    gap: 5px;
    font-size: 12px;
    color: var(--mg-green);
  }
  .mg-panel__where .v-icon {
    font-size: 14px;
  }
  .mg-panel__where--free {
    color: var(--mg-grey);
  }
  .mg-panel.is-used {
    --edge: var(--mg-grey);
    opacity: .55;
  }
  .mg-panel.is-used:hover {
    opacity: .85;
  }
  .mg-panel--special {
    --edge: var(--mg-green);
  }
  .mg-panel__hidden {
    position: absolute;
    top: 10px;
    right: 12px;
    display: flex;
    align-items: center;
    gap: 4px;
    font-size: 11px;
    color: var(--mg-grey);
  }
  .mg-panel__hidden .v-icon {
    font-size: 13px;
  }
  .mg-panel.is-held {
    opacity: 1;
    transform: translateY(-6px) scale(1.03);
    box-shadow: 0 0 0 2px var(--mg-glow), 0 0 26px color-mix(in srgb, var(--mg-glow) 60%, transparent);
  }
  .menu-game--holding .mg-slot,
  .menu-game--holding .mg-head,
  .menu-game--holding .mg-add {
    cursor: copy;
  }
  .is-lifted {
    transform: scale(1.04);
    box-shadow: 0 0 0 2px var(--mg-glow), 0 0 22px color-mix(in srgb, var(--mg-glow) 55%, transparent);
  }
  .mg-hint {
    margin: 10px 0 0;
    font-size: 12.5px;
    color: var(--mg-grey);
  }
  .mg-hint--desk {
    color: var(--mg-glow);
  }

  /* the thing being dragged (a copy, put into the scene) */
  .mg-ghost {
    position: fixed;
    z-index: 2000;
    pointer-events: none;
    transform: translate(-50%, -60%) rotate(-3deg);
    opacity: .95;
    animation: none;
    box-shadow: 0 18px 40px #000a, 0 0 22px color-mix(in srgb, var(--mg-glow) 50%, transparent);
  }
  .mg-ghost[data-why]::after {
    content: attr(data-why);
    position: absolute;
    left: 0;
    top: calc(100% + 8px);
    width: max(100%, 220px);
    padding: 7px 10px;
    border-radius: 10px;
    font-size: 12.5px;
    font-weight: 500;
    line-height: 1.3;
    white-space: normal;
    color: var(--mg-ink);
    background: color-mix(in srgb, var(--sve-danger) 80%, var(--mg-deep));
    box-shadow: 0 0 14px color-mix(in srgb, var(--sve-danger) 45%, transparent);
    transform: rotate(3deg);
  }

  @media (min-width: 721px) {
    .mg-hint--phone {
      display: none;
    }
  }

  /* --- phone: the hooks one under another --- */
  @media (max-width: 720px) {
    .menu-game {
      border-radius: 0;
    }
    .mg-zone--items {
      flex-wrap: wrap;
    }
    .mg-zone--items .mg-zone__text {
      flex-basis: calc(100% - 60px);
    }
    .mg-add {
      width: 46px;
      height: 46px;
      padding: 0;
      justify-content: center;
      border-radius: 50%;
    }
    .mg-add__text {
      display: none;
    }
    .mg-tally {
      order: 3;
    }
    .mg-boom {
      padding-top: 0;
      padding-left: 16px;
    }
    .mg-boom::before {
      left: 0;
      right: auto;
      top: 0;
      bottom: 0;
      width: 5px;
      height: auto;
      background: linear-gradient(transparent, var(--mg-primary) 6%, var(--mg-glow) 50%, var(--mg-primary) 94%, transparent);
    }
    .mg-items {
      flex-direction: column;
      align-items: stretch;
      overflow: visible;
      padding: 0;
    }
    .mg-gap {
      width: auto;
      height: 10px;
    }
    .menu-game--dragging .mg-gap {
      width: auto;
      height: 18px;
    }
    .mg-gap.is-over {
      width: auto;
      height: 48px;
    }
    .mg-item {
      width: auto;
      display: grid;
      grid-template-columns: 22px 1fr;
      grid-template-areas: "hook head" "hook slot";
      align-items: start;
      column-gap: 6px;
    }
    .mg-cable {
      display: none;
    }
    .mg-hook {
      grid-area: hook;
      margin: 10px 0 0 -12px;
      transform: rotate(-90deg);
    }
    .mg-head {
      grid-area: head;
      margin-top: 0;
    }
    .mg-slot {
      grid-area: slot;
    }
    .mg-pages {
      display: flex;
      overflow-x: auto;
      scroll-snap-type: x mandatory;
      padding: 8px 4px 12px;
      gap: 10px;
    }
    .mg-panel {
      flex: none;
      width: 168px;
      min-height: 96px;
      scroll-snap-align: start;
    }
  }
</style>
