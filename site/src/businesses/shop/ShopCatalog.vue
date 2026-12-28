<script setup lang="ts">
  import ShopCatalogView from '@sve/shop/components/ShopCatalog.vue'
  import { storeToRefs } from 'pinia'
  import { ref } from 'vue'
  import { getImageURL } from '../../services/get-image-url'
  import { useCommonStore } from '../../stores/common'
  import { useShop } from './useShop'

  // "Каталог": the shop's goods (shop.json) with its filters - the
  // department and rubric, price, colour, size, stock, new and sale. The
  // scheme's "До відділу →" and ?department= open a department here.
  const shop = useShop()
  const { locale } = storeToRefs(useCommonStore())
  const department = ref<string | null>(null)
</script>

<template>
  <ShopCatalogView v-model:department="department" :locale="locale" :resolve-image="getImageURL" :shop="shop" />
</template>
