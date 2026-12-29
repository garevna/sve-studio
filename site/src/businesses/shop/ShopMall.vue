<script setup lang="ts">
  import ShopMallView from '@sve/shop/components/ShopMall.vue'
  import { storeToRefs } from 'pinia'
  import { computed, ref } from 'vue'
  import { useRouter } from 'vue-router'
  import { getImageURL } from '../../services/get-image-url'
  import { useCommonStore } from '../../stores/common'
  import { useShop } from './useShop'
  import { useShopAddress } from './useShopAddress'

  // "Схема магазину": the shopping centre built from the shop's departments
  // (shop.json). A hologram on a «Неон» site, a white model on a light one.
  // "До відділу →" walks into the department's room (?department= in the
  // address), a product there opens its page (?product=).
  const shop = useShop()
  const { locale, siteStyle } = storeToRefs(useCommonStore())
  useShopAddress(useRouter())
  const look = computed(() => (siteStyle.value === 'neon' ? 'holo' : 'model'))
  const selected = ref<string | null>(null)
</script>

<template>
  <ShopMallView
    v-model="selected"
    :locale="locale"
    :look="look"
    :resolve-image="getImageURL"
    :shop="shop"
  />
</template>
