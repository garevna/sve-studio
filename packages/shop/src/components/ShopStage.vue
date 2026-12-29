<script setup lang="ts">
  import type { MallLook } from '../scene'
  import type { ShopDocument } from '../types'
  import { computed, onBeforeUnmount, watch } from 'vue'
  import { focusDepartment } from '../focus'
  import { shopText } from '../types'
  import { closeShopView, leaveShopViews, openShopProduct, shopCatalogueHere, shopView, shopViews } from '../view'
  import ShopProductPage from './ShopProductPage.vue'
  import ShopRoom from './ShopRoom.vue'

  // The shop's stage over the page: the department's room the visitor
  // walked into, and the product's page over it. Drawn by one shop block of
  // the page (view.ts - useShopStageHost); the state is the views' stack.

  const props = defineProps<{
    shop: ShopDocument
    locale: string
    look: MallLook
    resolveImage?: (src: string) => string
    // the Verf: the stage starts under its top bar
    top?: string
  }>()

  const image = (src: string | undefined) => (src ? (props.resolveImage ? props.resolveImage(src) : src) : '')

  // the room stays under the product opened from it (and keeps its walk)
  const room = computed(() => {
    const view = shopViews.value.findLast(item => item.department && !item.product)
    return view?.department && props.shop.departments.some(item => item.id === view.department) ? view.department : null
  })
  const product = computed(() => (shopView.value.product ? props.shop.products.find(item => item.id === shopView.value.product) ?? null : null))
  // the room shows only while the top of the stack is in it
  const inRoom = computed(() => !!room.value && !product.value && shopView.value.department === room.value)
  const open = computed(() => !!(product.value || (room.value && shopView.value.department)))
  const backTo = computed(() => {
    const below = shopViews.value.at(-2)
    const department = below && !below.product ? props.shop.departments.find(item => item.id === below.department) : null
    return department ? shopText(department.name, props.locale) : ''
  })

  function list () {
    const department = room.value
    leaveShopViews()
    focusDepartment(department)
  }
  function onKey (event: KeyboardEvent) {
    if (event.key === 'Escape' && open.value) {
      closeShopView()
    }
  }
  watch(open, value => {
    document.documentElement.classList.toggle('pw-shop-locked', value)
    if (value) {
      document.addEventListener('keydown', onKey)
    } else {
      document.removeEventListener('keydown', onKey)
    }
  }, { immediate: true })
  onBeforeUnmount(() => {
    document.documentElement.classList.remove('pw-shop-locked')
    document.removeEventListener('keydown', onKey)
  })
</script>

<template>
  <Teleport to="body">
    <Transition name="pw-stage">
      <div v-if="open" class="pw-stage" :style="top ? { top } : undefined">
        <ShopRoom
          v-if="room"
          :key="room"
          :class="{ 'pw-room--under': !inRoom }"
          :department="room"
          :image="image"
          :locale="locale"
          :look="look"
          :shop="shop"
          :with-list="shopCatalogueHere"
          @back="closeShopView"
          @list="list"
          @open="id => openShopProduct(id, room)"
        />
        <Transition name="pw-page">
          <ShopProductPage
            v-if="product"
            :back-to="backTo"
            :color="shopView.color"
            :image="image"
            :locale="locale"
            :look="look"
            :product="product"
            :shop="shop"
            @back="closeShopView"
            @open="id => openShopProduct(id, product?.department ?? null)"
          />
        </Transition>
      </div>
    </Transition>
  </Teleport>
</template>
