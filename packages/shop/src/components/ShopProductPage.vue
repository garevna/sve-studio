<script setup lang="ts">
  import type { MallLook } from '../scene'
  import type { ShopBadge, ShopDocument, ShopProduct } from '../types'
  import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
  import { useBasket } from '../basket'
  import { choiceImages, choicePrice, defaultChoice, formatPrice, inStock, priceFrom } from '../catalog'
  import { dragScroll } from '../drag-scroll'
  import { shopText } from '../types'
  import { shopWord } from '../words'

  // A product's own page: the product on a podium in its department's
  // light, turned by hand - with several pictures (angles) a drag turns it
  // like a turntable, one picture to the next; with one it only leans.
  // Beside it: the name, the price for what is chosen (a colour shows its
  // own pictures, a size its own price), what is left in stock or when it
  // is expected, the quantity, and "У кошик" - the picture flies into the
  // basket. Below: the description, the details, what is often bought with
  // it and more from its department (each opens its own page - `open`).

  const props = defineProps<{
    shop: ShopDocument
    product: ShopProduct
    locale: string
    look: MallLook
    image: (src: string | undefined) => string
    // the colour picked on the catalogue's card
    color?: string
    // what "back" returns to: a room (its name) or the page
    backTo?: string
  }>()

  const emit = defineEmits<{
    open: [product: string]
    back: []
  }>()

  const word = (key: Parameters<typeof shopWord>[0]) => shopWord(key, props.locale)
  const text = (value: Parameters<typeof shopText>[0]) => shopText(value, props.locale)
  const money = (value: number) => formatPrice(value, props.shop.currency || 'UAH', props.locale)
  const badgeWord = (badge: ShopBadge) => word(badge === 'new' ? 'badgeNew' : (badge === 'sale' ? 'badgeSale' : 'badgeHit'))
  const basket = useBasket()

  const department = computed(() => props.shop.departments.find(item => item.id === props.product.department) ?? null)
  const choice = ref<Record<string, string>>({})
  const quantity = ref(1)
  // the turntable's angle: 0 - the first picture face on, every 180° the next
  const angle = ref(0)
  const turned = ref(false)
  watch(() => [props.product, props.color] as const, ([product, color]) => {
    choice.value = { ...defaultChoice(product), ...(color && product.options?.some(option => option.key === 'color' && option.values.some(value => value.id === color)) ? { color } : {}) }
    quantity.value = 1
    angle.value = 0
    turned.value = false
  }, { immediate: true })
  const images = computed(() => choiceImages(props.product, choice.value))
  const price = computed(() => choicePrice(props.product, choice.value))
  const available = computed(() => inStock(props.product))

  const stockLine = computed(() => {
    const stock = props.product.stock
    if (stock === 0) {
      return { kind: 'out', text: word('outOfStock') }
    }
    if (stock !== undefined && stock <= 5) {
      return { kind: 'few', text: `${word('fewLeft')}: ${stock}` }
    }
    return { kind: 'in', text: word('available') }
  })
  const expected = computed(() => {
    const date = props.product.expected ? new Date(props.product.expected) : null
    if (!date || Number.isNaN(date.getTime()) || available.value) {
      return ''
    }
    return `${word('expected')} ${new Intl.DateTimeFormat(props.locale, { day: 'numeric', month: 'long' }).format(date)}`
  })

  const related = computed(() => (props.product.related ?? [])
    .map(id => props.shop.products.find(item => item.id === id))
    .filter((item): item is ShopProduct => !!item && item.id !== props.product.id))
  const more = computed(() => props.shop.products
    .filter(item => item.department === props.product.department && item.id !== props.product.id && !related.value.includes(item))
    .toSorted((a, b) => (b.rank ?? 0) - (a.rank ?? 0))
    .slice(0, 8))
  const smallPicture = (item: ShopProduct) => props.image(choiceImages(item, defaultChoice(item))[0])

  // ---- the turntable ----
  const dragging = ref(false)
  let startX = 0
  let startAngle = 0
  let pointer = -1
  let settle = 0
  let reduced = false
  const many = computed(() => images.value.length > 1)
  const shown = computed(() => {
    const n = images.value.length
    return n ? ((Math.round(angle.value / 180) % n) + n) % n : 0
  })
  // the visible turn: -90..90 around the shown picture (one picture: a lean)
  const tilt = computed(() => (many.value ? angle.value - Math.round(angle.value / 180) * 180 : angle.value))

  function down (event: PointerEvent) {
    if (event.button !== 0) {
      return
    }
    cancelAnimationFrame(settle)
    pointer = event.pointerId
    startX = event.clientX
    startAngle = angle.value
    dragging.value = true
    ;(event.currentTarget as HTMLElement).setPointerCapture(pointer)
  }
  function move (event: PointerEvent) {
    if (event.pointerId !== pointer) {
      return
    }
    const dx = event.clientX - startX
    if (Math.abs(dx) > 4) {
      turned.value = true
    }
    const next = startAngle + dx * 0.9
    angle.value = many.value ? next : Math.max(-32, Math.min(32, next))
  }
  function up (event: PointerEvent) {
    if (event.pointerId !== pointer) {
      return
    }
    pointer = -1
    dragging.value = false
    turnTo(many.value ? Math.round(angle.value / 180) * 180 : 0)
  }
  function turnTo (goal: number) {
    cancelAnimationFrame(settle)
    if (reduced) {
      angle.value = goal
      return
    }
    const step = () => {
      const left = goal - angle.value
      if (Math.abs(left) < 0.5) {
        angle.value = goal
        return
      }
      angle.value += left * 0.18
      settle = requestAnimationFrame(step)
    }
    settle = requestAnimationFrame(step)
  }
  function showPicture (index: number) {
    const n = images.value.length
    const now = shown.value
    // the short way round
    let delta = index - now
    if (delta > n / 2) {
      delta -= n
    }
    if (delta < -n / 2) {
      delta += n
    }
    turnTo(Math.round(angle.value / 180) * 180 + delta * 180)
  }
  function onKey (event: KeyboardEvent) {
    if (!many.value) {
      return
    }
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault()
      turned.value = true
      turnTo(Math.round(angle.value / 180) * 180 + (event.key === 'ArrowRight' ? 180 : -180))
    }
  }
  watch(() => choice.value.color, () => {
    angle.value = 0
  })

  // ---- into the basket ----
  const picture = ref<HTMLElement | null>(null)
  const page = ref<HTMLElement | null>(null)
  const added = ref(false)
  const bump = ref(false)
  let addedTimer = 0

  function toBasket () {
    basket.add({ product: props.product.id, options: { ...choice.value } }, quantity.value)
    added.value = true
    clearTimeout(addedTimer)
    addedTimer = window.setTimeout(() => {
      added.value = false
    }, 2200)
    const target = page.value?.querySelector<HTMLElement>('[data-basket]')
    const from = picture.value?.querySelector<HTMLElement>('.pw-podium__image')
    if (reduced || !target || !from || typeof from.animate !== 'function') {
      pulse()
      return
    }
    const start = from.getBoundingClientRect()
    const end = target.getBoundingClientRect()
    const flyer = from.cloneNode(true) as HTMLElement
    flyer.classList.add('pw-flyer')
    Object.assign(flyer.style, { left: `${start.left}px`, top: `${start.top}px`, width: `${start.width}px`, height: `${start.height}px`, transform: 'none' })
    document.body.append(flyer)
    const dx = end.left + end.width / 2 - (start.left + start.width / 2)
    const dy = end.top + end.height / 2 - (start.top + start.height / 2)
    const flight = flyer.animate([
      { transform: 'translate(0, 0) scale(1)', opacity: 1 },
      { transform: `translate(${dx * 0.55}px, ${dy * 0.25 - 80}px) scale(0.5)`, opacity: 0.95, offset: 0.5 },
      { transform: `translate(${dx}px, ${dy}px) scale(0.08)`, opacity: 0.4 },
    ], { duration: 720, easing: 'cubic-bezier(.5,0,.75,.4)' })
    flight.onfinish = () => {
      flyer.remove()
      pulse()
    }
  }
  function pulse () {
    bump.value = false
    requestAnimationFrame(() => {
      bump.value = true
    })
  }

  // the rows below come and go with the product: each gets its drag once
  const rows = new Map<Element, () => void>()
  function row (element: unknown) {
    for (const [known, undrag] of rows) {
      if (!known.isConnected) {
        undrag()
        rows.delete(known)
      }
    }
    if (element instanceof HTMLElement && !rows.has(element)) {
      rows.set(element, dragScroll(element))
    }
  }
  onMounted(() => {
    reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
  })
  onBeforeUnmount(() => {
    cancelAnimationFrame(settle)
    clearTimeout(addedTimer)
    for (const undrag of rows.values()) {
      undrag()
    }
    rows.clear()
  })
  // another product opened from this page: from the top
  watch(() => props.product.id, () => {
    page.value?.scrollTo({ top: 0 })
  })
</script>

<template>
  <article
    ref="page"
    :aria-label="text(product.name)"
    :class="['pw-page', `pw-page--${look}`]"
    :style="{ '--dept': department ? `var(--${department.color})` : 'var(--primary)' }"
  >
    <header class="pw-shop-bar">
      <button
        :aria-label="backTo || word('back')"
        class="pw-shop-bar__back"
        :title="backTo || word('back')"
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
        <span class="pw-shop-bar__name">{{ backTo || (department ? text(department.name) : '') }}</span>
      </div>
      <div :class="['pw-shop-bar__basket', { 'pw-shop-bar__basket--bump': bump }]" data-basket role="status" @animationend="bump = false">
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

    <div class="pw-page__main">
      <div class="pw-page__show">
        <div
          ref="picture"
          :aria-label="many ? word('spin') : text(product.name)"
          :class="['pw-podium', { 'pw-podium--dragging': dragging, 'pw-podium--many': many }]"
          role="img"
          :style="{ '--turn': `${tilt}deg` }"
          tabindex="0"
          @keydown="onKey"
          @pointercancel="up"
          @pointerdown="down"
          @pointermove="move"
          @pointerup="up"
        >
          <span aria-hidden="true" class="pw-podium__ring" />
          <img
            v-if="images[shown]"
            alt=""
            class="pw-podium__image"
            draggable="false"
            :src="image(images[shown])"
          >
          <span v-else class="pw-shop__missing pw-podium__image" />
          <span aria-hidden="true" class="pw-podium__disc" />
          <span v-if="many && !turned" class="pw-podium__hint">
            <svg aria-hidden="true" viewBox="0 0 24 24"><path
              d="M4 12a8 4 0 0 0 16 0M17 14l3-2 1 3M7 9.5A8 4 0 0 1 20 12"
              fill="none"
              stroke="currentColor"
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="1.6"
            /></svg>{{ word('spin') }}
          </span>
        </div>
        <div v-if="many" class="pw-page__thumbs">
          <button
            v-for="(src, index) in images"
            :key="src"
            :aria-label="`${index + 1}`"
            :aria-pressed="index === shown"
            :class="{ 'pw-page__thumb--on': index === shown }"
            type="button"
            @click="showPicture(index)"
          >
            <img alt="" :src="image(src)">
          </button>
        </div>
      </div>

      <div class="pw-page__info">
        <div v-if="product.badges?.length" class="pw-page__badges">
          <span v-for="badge in product.badges" :key="badge" :class="`pw-shop__badge pw-shop__badge--${badge}`">{{ badgeWord(badge) }}</span>
        </div>
        <h2 class="pw-page__name">{{ text(product.name) }}</h2>
        <div class="pw-shop__price pw-shop__price--big">
          {{ money(price) }}
          <s v-if="product.oldPrice">{{ money(product.oldPrice) }}</s>
        </div>

        <div v-for="option in product.options ?? []" :key="option.key" class="pw-catalog__group">
          <div class="pw-catalog__label">{{ text(option.name) }}: {{ text(option.values.find(value => value.id === choice[option.key])?.name) }}</div>
          <div v-if="option.key === 'color'" class="pw-catalog__swatches">
            <button
              v-for="value in option.values"
              :key="value.id"
              :aria-label="text(value.name)"
              :aria-pressed="choice[option.key] === value.id"
              :class="['pw-catalog__swatch', { 'pw-catalog__swatch--on': choice[option.key] === value.id }]"
              :style="{ background: `var(--${value.swatch})` }"
              :title="text(value.name)"
              type="button"
              @click="choice = { ...choice, [option.key]: value.id }"
            />
          </div>
          <div v-else class="pw-catalog__chips">
            <button
              v-for="value in option.values"
              :key="value.id"
              :aria-pressed="choice[option.key] === value.id"
              :class="['pw-catalog__chip', { 'pw-catalog__chip--on': choice[option.key] === value.id }]"
              type="button"
              @click="choice = { ...choice, [option.key]: value.id }"
            >{{ text(value.name) }}</button>
          </div>
        </div>

        <p :class="['pw-page__stock', `pw-page__stock--${stockLine.kind}`]"><i />{{ stockLine.text }}<span v-if="expected"> · {{ expected }}</span></p>

        <div class="pw-page__buy">
          <div :aria-label="word('quantity')" class="pw-product__quantity" role="group">
            <button :aria-label="'−'" :disabled="quantity <= 1 || !available" type="button" @click="quantity--">−</button>
            <span>{{ quantity }}</span>
            <button :aria-label="'+'" :disabled="!available || (product.stock !== undefined && quantity >= product.stock)" type="button" @click="quantity++">+</button>
          </div>
          <button class="pw-shop__buy" :disabled="!available" type="button" @click="toBasket">
            {{ available ? word('toBasket') : word('outOfStock') }}
          </button>
        </div>
        <p :class="['pw-page__added', { 'pw-page__added--on': added }]" role="status">{{ added ? word('added') : '' }}</p>

        <section class="pw-page__section">
          <h3 class="pw-page__heading">{{ word('description') }}</h3>
          <p class="pw-page__text">{{ text(product.description) }}</p>
        </section>
        <section v-if="product.specs?.length" class="pw-page__section">
          <h3 class="pw-page__heading">{{ word('specs') }}</h3>
          <dl class="pw-page__specs">
            <div v-for="(spec, index) in product.specs" :key="index">
              <dt>{{ text(spec.name) }}</dt>
              <dd>{{ text(spec.value) }}</dd>
            </div>
          </dl>
        </section>
      </div>
    </div>

    <section v-if="related.length > 0" class="pw-page__row-block">
      <h3 class="pw-page__heading">{{ word('together') }}</h3>
      <div :ref="row" class="pw-page__row">
        <button
          v-for="item in related"
          :key="item.id"
          class="pw-mini"
          type="button"
          @click="emit('open', item.id)"
        >
          <img
            v-if="smallPicture(item)"
            alt=""
            draggable="false"
            loading="lazy"
            :src="smallPicture(item)"
          >
          <span v-else class="pw-shop__missing" />
          <span class="pw-mini__name">{{ text(item.name) }}</span>
          <span class="pw-shop__price">{{ money(priceFrom(item)) }}</span>
        </button>
      </div>
    </section>
    <section v-if="more.length > 0" class="pw-page__row-block">
      <h3 class="pw-page__heading">{{ word('moreFrom') }} «{{ department ? text(department.name) : '' }}»</h3>
      <div :ref="row" class="pw-page__row">
        <button
          v-for="item in more"
          :key="item.id"
          class="pw-mini"
          type="button"
          @click="emit('open', item.id)"
        >
          <img
            v-if="smallPicture(item)"
            alt=""
            draggable="false"
            loading="lazy"
            :src="smallPicture(item)"
          >
          <span v-else class="pw-shop__missing" />
          <span class="pw-mini__name">{{ text(item.name) }}</span>
          <span class="pw-shop__price">{{ money(priceFrom(item)) }}</span>
        </button>
      </div>
    </section>
  </article>
</template>
