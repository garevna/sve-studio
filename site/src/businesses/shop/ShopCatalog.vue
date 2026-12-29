<script setup lang="ts">
  import ShopCatalogView from '@sve/shop/components/ShopCatalog.vue'
  import { storeToRefs } from 'pinia'
  import { computed, ref } from 'vue'
  import { useRouter } from 'vue-router'
  import { getImageURL } from '../../services/get-image-url'
  import { useCommonStore } from '../../stores/common'
  import { useShop } from './useShop'
  import { useShopAddress } from './useShopAddress'

  // "Каталог": the shop's goods (shop.json) with its filters - the
  // department and rubric, price, colour, size, stock, new and sale. A
  // product opens its own page (?product= in the address); the room's
  // "Усі товари відділу списком" opens its department here.
  const shop = useShop()
  const { locale, siteStyle } = storeToRefs(useCommonStore())
  useShopAddress(useRouter())
  const look = computed(() => (siteStyle.value === 'neon' ? 'holo' : 'model'))
  const department = ref<string | null>(null)
</script>

<template>
  <ShopCatalogView
    v-model:department="department"
    :locale="locale"
    :look="look"
    :resolve-image="getImageURL"
    :shop="shop"
  />
</template>
