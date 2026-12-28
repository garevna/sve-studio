<script setup lang="ts">
  import { focusDepartment } from '@sve/shop'
  import ShopMallView from '@sve/shop/components/ShopMall.vue'
  import { computed, onMounted, ref } from 'vue'
  import { useSiteStyle } from '@/composables/useSiteStyle'
  import { useCommonStore } from '@/stores/common'
  import { useEditorShop } from './useEditorShop'

  // "Схема магазину" in the editor: the site's own block (the site's
  // ShopMall.vue - the same @sve/shop component, the same shop.css), built
  // from the shop's departments. A hologram while the site wears «Неон»,
  // a white model otherwise. "До відділу →" opens the department in the
  // page's catalogue.
  defineOptions({ inheritAttrs: false })

  const shop = useEditorShop()
  const commonStore = useCommonStore()
  const siteStyle = useSiteStyle()
  onMounted(() => {
    void siteStyle.load()
  })
  const locale = computed(() => commonStore.locale)
  const look = computed(() => (siteStyle.style.value === 'neon' ? 'holo' : 'model'))
  const selected = ref<string | null>(null)
</script>

<template>
  <ShopMallView
    v-model="selected"
    :locale="locale"
    :look="look"
    :shop="shop"
    @open="focusDepartment"
  />
</template>
