<script setup lang="ts">
  import type { ShopFilter, ShopSort } from '../catalog'
  import type { ShopBadge, ShopDocument, ShopProduct } from '../types'
  import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
  import { useBasket } from '../basket'
  import { choiceImages, choicePrice, defaultChoice, facet, filterProducts, formatPrice, inStock, priceFrom, priceRange } from '../catalog'
  import { departmentFromUrl, shopFocus } from '../focus'
  import { shopText } from '../types'
  import { shopWord } from '../words'

  // The catalogue: the shop's goods with everything a visitor narrows them
  // by - the department and its rubrics, the price, colour and size, only
  // what is in stock, new and on sale - sorted as asked, searched by word.
  // A product opens in its own card: its pictures follow the colour picked,
  // its price the size; it goes into the basket with what was chosen.
  //
  // "До відділу →" on the scheme (focus.ts) or ?department= in the address
  // opens a department here.

  const props = defineProps<{
    shop: ShopDocument
    locale: string
    // a picture's stored address -> the one to load (each app's getImageURL)
    resolveImage?: (src: string) => string
  }>()

  const department = defineModel<string | null>('department', { default: null })
  const word = (key: Parameters<typeof shopWord>[0]) => shopWord(key, props.locale)
  const text = (value: Parameters<typeof shopText>[0]) => shopText(value, props.locale)
  const image = (src: string | undefined) => (src ? (props.resolveImage ? props.resolveImage(src) : src) : '')
  const money = (value: number) => formatPrice(value, props.shop.currency || 'UAH', props.locale)

  const category = ref<string | null>(null)
  const search = ref('')
  const sort = ref<ShopSort>('popular')
  const colors = ref<string[]>([])
  const sizes = ref<string[]>([])
  const onlyInStock = ref(false)
  const badges = ref<ShopBadge[]>([])
  const filtersOpen = ref(false)
  const root = ref<HTMLElement | null>(null)

  const departmentModel = computed(() => props.shop.departments.find(item => item.id === department.value) ?? null)
  const sellingDepartments = computed(() => props.shop.departments.filter(item => !item.service))
  // what the price and option filters range over: the department's goods
  const scope = computed(() => props.shop.products.filter(product => !department.value || product.department === department.value))
  const bounds = computed(() => priceRange(scope.value))
  const priceMin = ref(0)
  const priceMax = ref(0)
  watch(bounds, ([low, high]) => {
    priceMin.value = low
    priceMax.value = high
  }, { immediate: true })
  watch(department, () => {
    category.value = null
    colors.value = []
    sizes.value = []
  })

  const filter = computed<ShopFilter>(() => ({
    department: department.value ?? undefined,
    category: category.value ?? undefined,
    search: search.value,
    priceMin: priceMin.value > bounds.value[0] ? priceMin.value : undefined,
    priceMax: priceMax.value < bounds.value[1] ? priceMax.value : undefined,
    colors: colors.value,
    sizes: sizes.value,
    inStock: onlyInStock.value,
    badges: badges.value,
    sort: sort.value,
  }))
  const found = computed(() => filterProducts(props.shop, filter.value, props.locale))
  const colorFacet = computed(() => facet(scope.value, 'color'))
  const sizeFacet = computed(() => facet(scope.value, 'size'))
  const countIn = (id: string) => props.shop.products.filter(product => product.department === id).length
  const active = computed(() => !!(category.value || search.value || filter.value.priceMin !== undefined || filter.value.priceMax !== undefined
    || colors.value.length > 0 || sizes.value.length > 0 || onlyInStock.value || badges.value.length > 0))

  function reset () {
    category.value = null
    search.value = ''
    colors.value = []
    sizes.value = []
    onlyInStock.value = false
    badges.value = []
    priceMin.value = bounds.value[0]
    priceMax.value = bounds.value[1]
  }
  function toggle<T> (list: T[], value: T): T[] {
    return list.includes(value) ? list.filter(item => item !== value) : [...list, value]
  }
  // the two ends of the price can't cross
  function setMin (value: number) {
    priceMin.value = Math.min(value, priceMax.value)
  }
  function setMax (value: number) {
    priceMax.value = Math.max(value, priceMin.value)
  }
  const span = computed(() => Math.max(1, bounds.value[1] - bounds.value[0]))
  const trackStyle = computed(() => ({
    left: `${(priceMin.value - bounds.value[0]) / span.value * 100}%`,
    right: `${(bounds.value[1] - priceMax.value) / span.value * 100}%`,
  }))

  // ---- a card's colour, chosen on the card itself ----
  const cardColor = ref<Record<string, string>>({})
  function cardImage (product: ShopProduct): string {
    const picked = cardColor.value[product.id]
    return image(choiceImages(product, picked ? { color: picked } : defaultChoice(product))[0])
  }
  const colorsOf = (product: ShopProduct) => product.options?.find(option => option.key === 'color')?.values ?? []
  const badgeWord = (badge: ShopBadge) => word(badge === 'new' ? 'badgeNew' : (badge === 'sale' ? 'badgeSale' : 'badgeHit'))

  // ---- the product's own card ----
  const basket = useBasket()
  const open = ref<ShopProduct | null>(null)
  const choice = ref<Record<string, string>>({})
  const quantity = ref(1)
  const shown = ref(0)
  function openProduct (product: ShopProduct) {
    open.value = product
    choice.value = { ...defaultChoice(product), ...(cardColor.value[product.id] ? { color: cardColor.value[product.id]! } : {}) }
    quantity.value = 1
    shown.value = 0
  }
  const openImages = computed(() => (open.value ? choiceImages(open.value, choice.value) : []))
  watch(() => choice.value.color, () => {
    shown.value = 0
  })
  function addToBasket (product: ShopProduct, options = defaultChoice(product), count = 1) {
    basket.add({ product: product.id, options }, count)
  }
  // a product with sizes to pick goes through its card first
  function quickAdd (product: ShopProduct) {
    if (product.options?.some(option => option.key !== 'color' && option.values.length > 1)) {
      openProduct(product)
      return
    }
    addToBasket(product, { ...defaultChoice(product), ...(cardColor.value[product.id] ? { color: cardColor.value[product.id]! } : {}) })
  }
  function onKey (event: KeyboardEvent) {
    if (event.key === 'Escape') {
      open.value = null
    }
  }
  watch(open, value => {
    document.documentElement.classList.toggle('pw-shop-locked', !!value)
  })

  // ---- asked for from the scheme or the address ----
  watch(() => shopFocus.value.at, () => {
    department.value = shopFocus.value.department
    root.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  })
  onMounted(() => {
    const asked = departmentFromUrl()
    if (asked && props.shop.departments.some(item => item.id === asked)) {
      department.value = asked
    }
    document.addEventListener('keydown', onKey)
  })
  onBeforeUnmount(() => {
    document.removeEventListener('keydown', onKey)
    document.documentElement.classList.remove('pw-shop-locked')
  })

  const sorts: { value: ShopSort, key: Parameters<typeof shopWord>[0] }[] = [
    { value: 'popular', key: 'sortPopular' },
    { value: 'cheap', key: 'sortCheap' },
    { value: 'dear', key: 'sortDear' },
    { value: 'new', key: 'sortNew' },
  ]
</script>

<template>
  <section ref="root" class="pw-catalog">
    <header class="pw-catalog__head">
      <div>
        <h2 class="pw-catalog__title">{{ departmentModel ? text(departmentModel.name) : word('allGoods') }}</h2>
        <p class="pw-catalog__found">{{ word('found') }}: {{ found.length }}</p>
      </div>
      <div class="pw-catalog__tools">
        <input
          v-model="search"
          :aria-label="word('search')"
          class="pw-catalog__search"
          :placeholder="word('search')"
          type="search"
        >
        <label class="pw-catalog__sort">
          <span>{{ word('sort') }}</span>
          <select v-model="sort">
            <option v-for="item in sorts" :key="item.value" :value="item.value">{{ word(item.key) }}</option>
          </select>
        </label>
        <button :aria-expanded="filtersOpen" class="pw-catalog__filters-button" type="button" @click="filtersOpen = !filtersOpen">
          {{ word('filters') }}<span v-if="active" class="pw-catalog__dot" />
        </button>
      </div>
    </header>

    <div class="pw-catalog__body">
      <aside :class="['pw-catalog__filters', { 'pw-catalog__filters--open': filtersOpen }]">
        <div class="pw-catalog__group">
          <button :class="['pw-catalog__dept', { 'pw-catalog__dept--on': !department }]" type="button" @click="department = null">
            {{ word('allDepartments') }}<span>{{ shop.products.length }}</span>
          </button>
          <button
            v-for="item in sellingDepartments"
            :key="item.id"
            :class="['pw-catalog__dept', { 'pw-catalog__dept--on': department === item.id }]"
            type="button"
            @click="department = item.id"
          >
            <i :style="{ background: `var(--${item.color})` }" />{{ text(item.name) }}<span>{{ countIn(item.id) }}</span>
          </button>
        </div>

        <div v-if="departmentModel?.categories.length" class="pw-catalog__chips">
          <button :class="['pw-catalog__chip', { 'pw-catalog__chip--on': !category }]" type="button" @click="category = null">{{ word('allCategories') }}</button>
          <button
            v-for="item in departmentModel.categories"
            :key="item.id"
            :class="['pw-catalog__chip', { 'pw-catalog__chip--on': category === item.id }]"
            type="button"
            @click="category = category === item.id ? null : item.id"
          >{{ text(item.name) }}</button>
        </div>

        <div v-if="bounds[1] > bounds[0]" class="pw-catalog__group">
          <div class="pw-catalog__label">{{ word('price') }}</div>
          <div class="pw-catalog__range">
            <div class="pw-catalog__range-track"><div class="pw-catalog__range-fill" :style="trackStyle" /></div>
            <input
              :aria-label="`${word('price')} ${word('from')}`"
              :max="bounds[1]"
              :min="bounds[0]"
              type="range"
              :value="priceMin"
              @input="setMin(Number(($event.target as HTMLInputElement).value))"
            >
            <input
              :aria-label="`${word('price')} ${word('to')}`"
              :max="bounds[1]"
              :min="bounds[0]"
              type="range"
              :value="priceMax"
              @input="setMax(Number(($event.target as HTMLInputElement).value))"
            >
          </div>
          <div class="pw-catalog__range-values"><span>{{ money(priceMin) }}</span><span>{{ money(priceMax) }}</span></div>
        </div>

        <div v-if="colorFacet.length > 0" class="pw-catalog__group">
          <div class="pw-catalog__label">{{ word('color') }}</div>
          <div class="pw-catalog__swatches">
            <button
              v-for="item in colorFacet"
              :key="item.id"
              :aria-label="text(item.name)"
              :aria-pressed="colors.includes(item.id)"
              :class="['pw-catalog__swatch', { 'pw-catalog__swatch--on': colors.includes(item.id) }]"
              :style="{ background: `var(--${item.swatch})` }"
              :title="text(item.name)"
              type="button"
              @click="colors = toggle(colors, item.id)"
            />
          </div>
        </div>

        <div v-if="sizeFacet.length > 0" class="pw-catalog__group">
          <div class="pw-catalog__label">{{ word('size') }}</div>
          <div class="pw-catalog__chips">
            <button
              v-for="item in sizeFacet"
              :key="item.id"
              :class="['pw-catalog__chip', { 'pw-catalog__chip--on': sizes.includes(item.id) }]"
              type="button"
              @click="sizes = toggle(sizes, item.id)"
            >{{ text(item.name) }}</button>
          </div>
        </div>

        <div class="pw-catalog__chips">
          <button :class="['pw-catalog__chip', { 'pw-catalog__chip--on': badges.includes('new') }]" type="button" @click="badges = toggle(badges, 'new')">{{ word('badgeNew') }}</button>
          <button :class="['pw-catalog__chip', { 'pw-catalog__chip--on': badges.includes('sale') }]" type="button" @click="badges = toggle(badges, 'sale')">{{ word('badgeSale') }}</button>
        </div>
        <label class="pw-catalog__switch">
          <input v-model="onlyInStock" type="checkbox"><span class="pw-catalog__switch-track" />{{ word('inStock') }}
        </label>
        <button v-if="active" class="pw-catalog__reset" type="button" @click="reset">{{ word('reset') }}</button>
      </aside>

      <div class="pw-catalog__grid">
        <p v-if="found.length === 0" class="pw-catalog__nothing">{{ word('nothing') }}</p>
        <article v-for="product in found" :key="product.id" :class="['pw-product-card', { 'pw-product-card--out': !inStock(product) }]">
          <button class="pw-product-card__picture" type="button" @click="openProduct(product)">
            <img v-if="cardImage(product)" :alt="text(product.name)" loading="lazy" :src="cardImage(product)">
            <span v-else class="pw-shop__missing" />
            <span v-if="product.badges?.length" class="pw-product-card__badges">
              <span v-for="badge in product.badges" :key="badge" :class="`pw-shop__badge pw-shop__badge--${badge}`">{{ badgeWord(badge) }}</span>
            </span>
          </button>
          <div class="pw-product-card__body">
            <button class="pw-product-card__name" type="button" @click="openProduct(product)">{{ text(product.name) }}</button>
            <div v-if="colorsOf(product).length > 1" class="pw-product-card__colors">
              <button
                v-for="value in colorsOf(product)"
                :key="value.id"
                :aria-label="text(value.name)"
                :class="['pw-catalog__swatch pw-catalog__swatch--small', { 'pw-catalog__swatch--on': (cardColor[product.id] ?? colorsOf(product)[0]?.id) === value.id }]"
                :style="{ background: `var(--${value.swatch})` }"
                :title="text(value.name)"
                type="button"
                @click="cardColor = { ...cardColor, [product.id]: value.id }"
              />
            </div>
            <div class="pw-product-card__foot">
              <div class="pw-shop__price">
                <span v-if="product.options?.some(option => option.values.some(value => value.price !== undefined))" class="pw-shop__from">{{ word('from') }}</span>
                {{ money(priceFrom(product)) }}
                <s v-if="product.oldPrice">{{ money(product.oldPrice) }}</s>
              </div>
              <button
                :aria-label="word('toBasket')"
                :class="['pw-shop__basket-button', { 'pw-shop__basket-button--in': basket.has(product.id) }]"
                :disabled="!inStock(product)"
                :title="inStock(product) ? word('toBasket') : word('outOfStock')"
                type="button"
                @click="quickAdd(product)"
              >
                <svg aria-hidden="true" viewBox="0 0 24 24"><path
                  d="M3 4h2.2l2.1 10.2a2 2 0 0 0 2 1.6h7.6a2 2 0 0 0 2-1.5L20.6 8H6.1"
                  fill="none"
                  stroke="currentColor"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  stroke-width="1.8"
                /><circle cx="10" cy="19.5" fill="currentColor" r="1.4" /><circle cx="17" cy="19.5" fill="currentColor" r="1.4" /></svg>
              </button>
            </div>
          </div>
        </article>
      </div>
    </div>

    <div v-if="basket.count.value" class="pw-shop__basket" role="status">{{ word('basket') }}: {{ basket.count.value }}</div>

    <Teleport to="body">
      <div v-if="open" class="pw-product" @click.self="open = null">
        <div :aria-label="text(open.name)" aria-modal="true" class="pw-product__frame" role="dialog">
          <button :aria-label="word('close')" class="pw-product__close" type="button" @click="open = null">
            <svg aria-hidden="true" viewBox="0 0 24 24"><path
              d="M6 6l12 12M18 6L6 18"
              fill="none"
              stroke="currentColor"
              stroke-linecap="round"
              stroke-width="2"
            /></svg>
          </button>
          <div class="pw-product__gallery">
            <img v-if="openImages[shown]" :alt="text(open.name)" class="pw-product__image" :src="image(openImages[shown])">
            <span v-else class="pw-shop__missing pw-product__image" />
            <div v-if="openImages.length > 1" class="pw-product__thumbs">
              <button
                v-for="(src, index) in openImages"
                :key="src"
                :class="{ 'pw-product__thumb--on': index === shown }"
                type="button"
                @click="shown = index"
              >
                <img alt="" :src="image(src)">
              </button>
            </div>
          </div>
          <div class="pw-product__info">
            <div v-if="open.badges?.length" class="pw-product-card__badges pw-product-card__badges--static">
              <span v-for="badge in open.badges" :key="badge" :class="`pw-shop__badge pw-shop__badge--${badge}`">{{ badgeWord(badge) }}</span>
            </div>
            <h3 class="pw-product__name">{{ text(open.name) }}</h3>
            <p class="pw-product__text">{{ text(open.description) }}</p>
            <div v-for="option in open.options ?? []" :key="option.key" class="pw-catalog__group">
              <div class="pw-catalog__label">{{ text(option.name) }}: {{ text(option.values.find(value => value.id === choice[option.key])?.name) }}</div>
              <div v-if="option.key === 'color'" class="pw-catalog__swatches">
                <button
                  v-for="value in option.values"
                  :key="value.id"
                  :aria-label="text(value.name)"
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
                  :class="['pw-catalog__chip', { 'pw-catalog__chip--on': choice[option.key] === value.id }]"
                  type="button"
                  @click="choice = { ...choice, [option.key]: value.id }"
                >{{ text(value.name) }}</button>
              </div>
            </div>
            <p v-if="open.stock !== undefined && open.stock > 0 && open.stock <= 5" class="pw-product__few">{{ word('fewLeft') }}: {{ open.stock }}</p>
            <div class="pw-product__buy">
              <div class="pw-shop__price pw-shop__price--big">
                {{ money(choicePrice(open, choice)) }}
                <s v-if="open.oldPrice">{{ money(open.oldPrice) }}</s>
              </div>
              <div :aria-label="word('quantity')" class="pw-product__quantity" role="group">
                <button :disabled="quantity <= 1" type="button" @click="quantity--">−</button>
                <span>{{ quantity }}</span>
                <button type="button" @click="quantity++">+</button>
              </div>
            </div>
            <button class="pw-shop__buy" :disabled="!inStock(open)" type="button" @click="addToBasket(open, choice, quantity); open = null">
              {{ inStock(open) ? word('toBasket') : word('outOfStock') }}
            </button>
          </div>
        </div>
      </div>
    </Teleport>
  </section>
</template>
