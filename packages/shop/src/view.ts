import { computed, onBeforeUnmount, onMounted, ref } from 'vue'

// What the visitor has walked into: a department's room, a product's page.
// One state for every shop block of the page - the scheme opens a room,
// the catalogue opens a product, the room opens a product - kept as a
// stack, so "back" returns where the visitor came from (a product opened
// from the catalogue goes back to the catalogue, from the room - to the
// room).
//
// The site mirrors the top of the stack in its address (?department=,
// ?product=), so a room or a product can be linked and the browser's own
// "back" works; the Verf keeps it to itself.

export interface ShopView {
  department: string | null
  product: string | null
  // the colour picked on the catalogue's card, for the product's page
  color?: string
}

const NOWHERE: ShopView = { department: null, product: null }

export const shopViews = ref<ShopView[]>([])
export const shopView = computed<ShopView>(() => shopViews.value.at(-1) ?? NOWHERE)

export function sameView (a: ShopView, b: ShopView): boolean {
  return a.department === b.department && a.product === b.product
}

export function openShopRoom (department: string) {
  shopViews.value = [...shopViews.value, { department, product: null }]
}

// `department`: the room it is opened from (null - from the catalogue)
export function openShopProduct (product: string, department: string | null = null, color?: string) {
  shopViews.value = [...shopViews.value, { department, product, ...(color ? { color } : {}) }]
}

// one step back; the last step leaves the shop's stage
export function closeShopView () {
  shopViews.value = shopViews.value.slice(0, -1)
}

export function leaveShopViews () {
  shopViews.value = []
}

// The address (or the browser's "back") says where the visitor is: one step
// back is a pop, anything else starts the stack anew.
export function arriveAtShopView (view: ShopView) {
  if (sameView(view, shopView.value)) {
    return
  }
  const previous = shopViews.value.at(-2) ?? NOWHERE
  if (sameView(view, previous)) {
    closeShopView()
    return
  }
  shopViews.value = view.department || view.product ? [view] : []
}

// ---- who shows the stage ----
// The room and the product page are drawn once per page, by the first shop
// block mounted (the scheme alone on a page still opens its rooms).
const hosts = ref<symbol[]>([])
const catalogues = ref(0)

export function useShopStageHost () {
  const me = Symbol('shop-block')
  onMounted(() => {
    hosts.value = [...hosts.value, me]
  })
  onBeforeUnmount(() => {
    hosts.value = hosts.value.filter(item => item !== me)
  })
  return computed(() => hosts.value[0] === me)
}

// whether a catalogue is on the page (the room then offers its list)
export function useShopCatalogueHere () {
  onMounted(() => {
    catalogues.value++
  })
  onBeforeUnmount(() => {
    catalogues.value--
  })
}

export const shopCatalogueHere = computed(() => catalogues.value > 0)
