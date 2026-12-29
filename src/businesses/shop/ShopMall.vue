<script setup lang="ts">
  import ShopMallView from '@sve/shop/components/ShopMall.vue'
  import { computed, onMounted, ref } from 'vue'
  import { useSiteStyle } from '@/composables/useSiteStyle'
  import { useAjaxStore } from '@/stores/ajax'
  import { useCommonStore } from '@/stores/common'
  import { useEditorShop } from './useEditorShop'

  // "Схема магазину" in the editor: the site's own block (the site's
  // ShopMall.vue - the same @sve/shop component, the same shop.css), built
  // from the shop's departments. A hologram while the site wears «Неон»,
  // a white model otherwise. "До відділу →" walks into the department's
  // room - as the visitor would, under the Verf's top bar.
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
  const selected = ref<string | null>(null)
</script>

<template>
  <ShopMallView
    v-model="selected"
    :locale="locale"
    :look="look"
    :resolve-image="ajaxStore.getImageURL"
    :shop="shop"
    stage-top="var(--sve-topbar-height, 0px)"
  />
</template>
