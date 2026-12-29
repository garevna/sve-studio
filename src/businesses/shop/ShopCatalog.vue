<script setup lang="ts">
  import ShopCatalogView from '@sve/shop/components/ShopCatalog.vue'
  import { computed, onMounted, ref } from 'vue'
  import { useSiteStyle } from '@/composables/useSiteStyle'
  import { useAjaxStore } from '@/stores/ajax'
  import { useCommonStore } from '@/stores/common'
  import { useEditorShop } from './useEditorShop'

  // "Каталог" in the editor: the site's own block (the site's
  // ShopCatalog.vue - the same @sve/shop component, the same shop.css):
  // the shop's goods with their filters; a product opens its page - as the
  // visitor would see it, under the Verf's top bar.
  defineOptions({ inheritAttrs: false })

  const shop = useEditorShop()
  const ajaxStore = useAjaxStore()
  const commonStore = useCommonStore()
  const siteStyle = useSiteStyle()
  onMounted(() => {
    void siteStyle.load()
  })
  const locale = computed(() => commonStore.locale)
  const look = computed(() => (siteStyle.style.value === 'neon' ? 'holo' : 'model'))
  const department = ref<string | null>(null)
</script>

<template>
  <ShopCatalogView
    v-model:department="department"
    :locale="locale"
    :look="look"
    :resolve-image="ajaxStore.getImageURL"
    :shop="shop"
    stage-top="var(--sve-topbar-height, 0px)"
  />
</template>
