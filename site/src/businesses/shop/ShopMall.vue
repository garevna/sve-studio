<script setup lang="ts">
  import { focusDepartment } from '@sve/shop'
  import ShopMallView from '@sve/shop/components/ShopMall.vue'
  import { storeToRefs } from 'pinia'
  import { computed, ref } from 'vue'
  import { useRouter } from 'vue-router'
  import { sitePath } from '../../services/site-links'
  import { useCommonStore } from '../../stores/common'
  import { useShop } from './useShop'

  // "Схема магазину": the shopping centre built from the shop's departments
  // (shop.json). A hologram on a «Неон» site, a white model on a light one.
  // "До відділу →" opens the department in the catalogue - on this page,
  // or on the page named in `catalogPage`.
  const props = defineProps<{
    catalogPage?: string
  }>()

  const shop = useShop()
  const commonStore = useCommonStore()
  const { locale, siteStyle } = storeToRefs(commonStore)
  const router = useRouter()
  const look = computed(() => (siteStyle.value === 'neon' ? 'holo' : 'model'))
  const selected = ref<string | null>(null)

  function open (department: string) {
    if (props.catalogPage && props.catalogPage !== commonStore.currentPageId) {
      void router.push(`${sitePath(props.catalogPage, locale.value, commonStore.defaultLocale)}?department=${encodeURIComponent(department)}`)
      return
    }
    focusDepartment(department)
  }
</script>

<template>
  <ShopMallView
    v-model="selected"
    :locale="locale"
    :look="look"
    :shop="shop"
    @open="open"
  />
</template>
