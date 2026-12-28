<script setup lang="ts">
  import ShopCatalogView from '@sve/shop/components/ShopCatalog.vue'
  import { computed, ref } from 'vue'
  import { useAjaxStore } from '@/stores/ajax'
  import { useCommonStore } from '@/stores/common'
  import { useEditorShop } from './useEditorShop'

  // "Каталог" in the editor: the site's own block (the site's
  // ShopCatalog.vue - the same @sve/shop component, the same shop.css):
  // the shop's goods with their filters, and the product window.
  defineOptions({ inheritAttrs: false })

  const shop = useEditorShop()
  const ajaxStore = useAjaxStore()
  const commonStore = useCommonStore()
  const locale = computed(() => commonStore.locale)
  const department = ref<string | null>(null)
</script>

<template>
  <ShopCatalogView v-model:department="department" :locale="locale" :resolve-image="ajaxStore.getImageURL" :shop="shop" />
</template>
