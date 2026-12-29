<script setup lang="ts">
  import type { MallLook } from '../scene'
  import type { ShopDocument, ShopProduct } from '../types'
  import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
  import { useBasket } from '../basket'
  import { choiceImages, defaultChoice, formatPrice, inStock, priceFrom } from '../catalog'
  import { dragScroll } from '../drag-scroll'
  import { floorOfDepartment, layoutShop } from '../layout'
  import { shopText } from '../types'
  import { shopWord } from '../words'

  // A department's room: the visitor walks in through glass doors in the
  // department's colour and stands in an aisle - its name glows on the back
  // wall, a rack for every rubric, the goods standing on the shelves with
  // their price tags. The aisle is walked sideways (a finger, the mouse,
  // the wheel); the rubric chips jump to a rack. A product touched opens
  // its page (`open`).
  //
  // The pictures are the client's flat photos: the depth is the room's -
  // the racks turn towards the visitor as they pass, a product leans to
  // the pointer, the floor's tiles and the wall move at their own pace.

  const props = defineProps<{
    shop: ShopDocument
    department: string
    locale: string
    look: MallLook
    image: (src: string | undefined) => string
    // a catalogue is on the page: offer the department as a list
    withList?: boolean
  }>()

  const emit = defineEmits<{
    open: [product: string]
    back: []
    list: []
  }>()

  const word = (key: Parameters<typeof shopWord>[0]) => shopWord(key, props.locale)
  const text = (value: Parameters<typeof shopText>[0]) => shopText(value, props.locale)
  const money = (value: number) => formatPrice(value, props.shop.currency || 'UAH', props.locale)
  const basket = useBasket()

  const model = computed(() => props.shop.departments.find(item => item.id === props.department) ?? null)
  const floorNumber = computed(() => floorOfDepartment(layoutShop(props.shop), props.department) + 1)
  const goods = computed(() => props.shop.products.filter(product => product.department === props.department))

  // a rack for every rubric; a long rubric takes several racks (six goods
  // each), the goods of no rubric stand at the end
  const RACK = 6
  interface Rack { id: string, category: string | null, name: string, products: ShopProduct[], first: boolean }
  const racks = computed<Rack[]>(() => {
    const out: Rack[] = []
    const known = new Set(model.value?.categories.map(item => item.id))
    const groups: { category: string | null, name: string, products: ShopProduct[] }[] = (model.value?.categories ?? [])
      .map(category => ({ category: category.id, name: text(category.name), products: goods.value.filter(product => product.category === category.id) }))
    groups.push({ category: null, name: word('allCategories'), products: goods.value.filter(product => !known.has(product.category)) })
    for (const group of groups) {
      for (let start = 0; start < group.products.length; start += RACK) {
        out.push({ id: `${group.category ?? '-'}-${start}`, category: group.category, name: group.name, products: group.products.slice(start, start + RACK), first: start === 0 })
      }
    }
    return out
  })
  const rubrics = computed(() => racks.value.filter(rack => rack.first && rack.category))

  const colorsOf = (product: ShopProduct) => product.options?.find(option => option.key === 'color')?.values ?? []
  const picture = (product: ShopProduct) => props.image(choiceImages(product, defaultChoice(product))[0])
  const hasFrom = (product: ShopProduct) => product.options?.some(option => option.values.some(value => value.price !== undefined))

  // ---- walking the aisle ----
  const aisle = ref<HTMLElement | null>(null)
  const hall = ref<HTMLElement | null>(null)
  const current = ref<string | null>(null)
  const walked = ref(false)
  let undrag: (() => void) | null = null
  let frame = 0
  let reduced = false

  // each rack turns by how far it is from the middle; the wall and the
  // floor move with the walk, slower and faster
  function place () {
    frame = 0
    const row = aisle.value
    if (!row) {
      return
    }
    const middle = row.clientWidth / 2
    let nearest: { id: string, distance: number } | null = null
    for (const rack of row.querySelectorAll<HTMLElement>('[data-rack]')) {
      const box = rack.getBoundingClientRect()
      const rowBox = row.getBoundingClientRect()
      const offset = (box.left - rowBox.left + box.width / 2 - middle) / Math.max(1, row.clientWidth)
      rack.style.setProperty('--off', offset.toFixed(3))
      rack.style.setProperty('--far', Math.min(1, Math.abs(offset)).toFixed(3))
      if (!nearest || Math.abs(offset) < nearest.distance) {
        nearest = { id: rack.dataset.category ?? '', distance: Math.abs(offset) }
      }
    }
    current.value = nearest?.id || null
    const pan = row.scrollLeft / Math.max(1, row.scrollWidth - row.clientWidth)
    hall.value?.style.setProperty('--pan', Number.isFinite(pan) ? pan.toFixed(3) : '0')
  }
  function onScroll () {
    if (aisle.value && aisle.value.scrollLeft > 8) {
      walked.value = true
    }
    if (!frame) {
      frame = requestAnimationFrame(place)
    }
  }
  function goTo (category: string) {
    const rack = aisle.value?.querySelector<HTMLElement>(`[data-category="${CSS.escape(category)}"]`)
    rack?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', inline: 'center', block: 'nearest' })
  }

  // a product leans to the pointer
  let leaning: HTMLElement | null = null
  function unlean () {
    leaning?.style.removeProperty('--ry')
    leaning?.style.removeProperty('--rx')
    leaning = null
  }
  function lean (event: PointerEvent) {
    if (event.pointerType !== 'mouse' || reduced) {
      return
    }
    const stand = (event.target as HTMLElement).closest<HTMLElement>('.pw-stand')
    if (stand !== leaning) {
      unlean()
    }
    if (!stand) {
      return
    }
    leaning = stand
    const box = stand.getBoundingClientRect()
    stand.style.setProperty('--ry', `${((event.clientX - box.left) / box.width - 0.5) * 22}deg`)
    stand.style.setProperty('--rx', `${(0.5 - (event.clientY - box.top) / box.height) * 14}deg`)
  }

  // ---- the doors ----
  const doors = ref(true)
  let doorTimer = 0

  function onKey (event: KeyboardEvent) {
    if (!aisle.value || (event.target as HTMLElement).closest('input, textarea, select')) {
      return
    }
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      aisle.value.scrollBy({ left: (event.key === 'ArrowRight' ? 1 : -1) * aisle.value.clientWidth * 0.6, behavior: reduced ? 'auto' : 'smooth' })
    }
  }

  onMounted(async () => {
    reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
    if (reduced) {
      doors.value = false
    } else {
      doorTimer = window.setTimeout(() => {
        doors.value = false
      }, 1300)
    }
    await nextTick()
    if (aisle.value) {
      undrag = dragScroll(aisle.value)
    }
    place()
    document.addEventListener('keydown', onKey)
    window.addEventListener('resize', onScroll)
  })
  onBeforeUnmount(() => {
    undrag?.()
    cancelAnimationFrame(frame)
    clearTimeout(doorTimer)
    document.removeEventListener('keydown', onKey)
    window.removeEventListener('resize', onScroll)
  })

  const chips = ref<HTMLElement | null>(null)
  let unchips: (() => void) | null = null
  onMounted(() => {
    if (chips.value) {
      unchips = dragScroll(chips.value)
    }
  })
  onBeforeUnmount(() => unchips?.())
</script>

<template>
  <section
    :aria-label="model ? text(model.name) : ''"
    :class="['pw-room', `pw-room--${look}`]"
    :style="{ '--dept': model ? `var(--${model.color})` : 'var(--primary)' }"
  >
    <header class="pw-shop-bar">
      <button
        :aria-label="word('toMall')"
        class="pw-shop-bar__back"
        :title="word('toMall')"
        type="button"
        @click="emit('back')"
      >
        <svg aria-hidden="true" viewBox="0 0 24 24"><path
          d="M15 5l-7 7 7 7"
          fill="none"
          stroke="currentColor"
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="2"
        /></svg>
      </button>
      <div class="pw-shop-bar__title">
        <i class="pw-shop-bar__dot" />
        <span class="pw-shop-bar__name">{{ model ? text(model.name) : '' }}</span>
        <span v-if="floorNumber > 0" class="pw-shop-bar__floor">{{ word('floor') }} {{ floorNumber }}</span>
      </div>
      <div class="pw-shop-bar__basket" data-basket role="status">
        <svg aria-hidden="true" viewBox="0 0 24 24"><path
          d="M3 4h2.2l2.1 10.2a2 2 0 0 0 2 1.6h7.6a2 2 0 0 0 2-1.5L20.6 8H6.1"
          fill="none"
          stroke="currentColor"
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="1.8"
        /><circle cx="10" cy="19.5" fill="currentColor" r="1.4" /><circle cx="17" cy="19.5" fill="currentColor" r="1.4" /></svg>
        <span>{{ basket.count.value }}</span>
      </div>
    </header>

    <nav v-if="rubrics.length > 1" ref="chips" class="pw-room__chips">
      <button
        v-for="rack in rubrics"
        :key="rack.id"
        :class="['pw-catalog__chip', { 'pw-catalog__chip--on': current === rack.category }]"
        type="button"
        @click="goTo(rack.category!)"
      >{{ rack.name }}</button>
    </nav>

    <div ref="hall" class="pw-room__hall">
      <div aria-hidden="true" class="pw-room__wall">
        <span class="pw-room__sign">{{ model ? text(model.name) : '' }}</span>
      </div>
      <div aria-hidden="true" class="pw-room__floor" />

      <p v-if="goods.length === 0" class="pw-room__empty">{{ word('empty') }}</p>
      <div
        v-else
        ref="aisle"
        class="pw-room__aisle"
        @pointerleave="unlean"
        @pointermove="lean"
        @scroll.passive="onScroll"
      >
        <div
          v-for="rack in racks"
          :key="rack.id"
          class="pw-rack"
          :data-category="rack.first ? rack.category ?? '' : undefined"
          data-rack
        >
          <div :class="['pw-rack__plate', { 'pw-rack__plate--more': !rack.first }]">{{ rack.name }}</div>
          <div class="pw-rack__shelves" :style="{ '--n': Math.min(3, rack.products.length), '--n2': Math.min(2, rack.products.length) }">
            <div v-for="product in rack.products" :key="product.id" :class="['pw-rack__place', { 'pw-rack__place--out': !inStock(product) }]">
              <button class="pw-stand" type="button" @click="emit('open', product.id)">
                <span class="pw-stand__body">
                  <img
                    v-if="picture(product)"
                    :alt="text(product.name)"
                    class="pw-stand__image"
                    draggable="false"
                    loading="lazy"
                    :src="picture(product)"
                  >
                  <span v-else class="pw-shop__missing pw-stand__image" />
                  <img
                    v-if="picture(product)"
                    alt=""
                    aria-hidden="true"
                    class="pw-stand__mirror"
                    draggable="false"
                    loading="lazy"
                    :src="picture(product)"
                  >
                </span>
                <span v-if="product.badges?.length" class="pw-stand__badges">
                  <span v-for="badge in product.badges" :key="badge" :class="`pw-shop__badge pw-shop__badge--${badge}`">{{ word(badge === 'new' ? 'badgeNew' : (badge === 'sale' ? 'badgeSale' : 'badgeHit')) }}</span>
                </span>
              </button>
              <div class="pw-tag">
                <span class="pw-tag__name">{{ text(product.name) }}</span>
                <span class="pw-tag__foot">
                  <span class="pw-shop__price">
                    <span v-if="hasFrom(product)" class="pw-shop__from">{{ word('from') }}</span>
                    {{ money(priceFrom(product)) }}
                    <s v-if="product.oldPrice">{{ money(product.oldPrice) }}</s>
                  </span>
                  <span v-if="colorsOf(product).length > 1" class="pw-tag__colors">
                    <i v-for="value in colorsOf(product).slice(0, 4)" :key="value.id" :style="{ background: `var(--${value.swatch})` }" :title="text(value.name)" />
                  </span>
                </span>
                <span v-if="!inStock(product)" class="pw-tag__out">{{ word('outOfStock') }}</span>
              </div>
            </div>
          </div>
          <div aria-hidden="true" class="pw-rack__base" />
        </div>
      </div>

      <p v-if="goods.length > 0" :class="['pw-room__hint', { 'pw-room__hint--gone': walked }]">{{ word('dragHint') }}</p>

      <div v-if="doors" aria-hidden="true" class="pw-room__doors">
        <span class="pw-room__door pw-room__door--left" />
        <span class="pw-room__door pw-room__door--right" />
        <span class="pw-room__entrance">{{ model ? text(model.name) : '' }}</span>
      </div>
    </div>

    <footer v-if="withList && goods.length > 0" class="pw-room__foot">
      <button class="pw-room__list" type="button" @click="emit('list')">{{ word('inList') }}</button>
    </footer>
  </section>
</template>
