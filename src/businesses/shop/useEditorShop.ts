import type { ShopDocument } from '@sve/shop'
import { EMPTY_SHOP } from '@sve/shop'
import { ref } from 'vue'
import { useAjaxStore } from '@/stores/ajax'
import { getActiveTheme } from '@/utils/active-theme'
import { loadThemeStyles } from '@/utils/load-theme-styles'
import { report } from '@/utils/report'

// The shop (shop.json) in the editor, read once for every shop block of the
// page - the scheme and the catalogue show the same departments, as on the
// site (site/src/businesses/shop/useShop.ts). Its stylesheet comes with it,
// unlayered, exactly as the site loads it.
const shop = ref<ShopDocument>(structuredClone(EMPTY_SHOP))
let loading: Promise<void> | null = null

export function useEditorShop () {
  const ajaxStore = useAjaxStore()
  loading ??= (async () => {
    // eslint-disable-next-line unicorn/prefer-query-selector -- the loader's own id (load-theme-styles.ts)
    if (!document.getElementById('theme-style--shop')) {
      void loadThemeStyles(getActiveTheme(), ['shop'])
    }
    try {
      shop.value = (await ajaxStore.getSettingsDocument<ShopDocument>('shop')) ?? structuredClone(EMPTY_SHOP)
    } catch (error) {
      loading = null
      report('error', 'shop', 'Failed to load the shop', error)
    }
  })()
  return shop
}
