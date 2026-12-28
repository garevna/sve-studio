import type { ShopDocument } from '@sve/shop'
import { EMPTY_SHOP } from '@sve/shop'
import { ref } from 'vue'
import { getSettingsDocument } from '../../services/site-data'
import { getActiveTheme } from '../../utils/active-theme'
import { loadThemeStyles } from '../../utils/load-theme-styles'

// The shop (shop.json), read once for every shop block of the page - the
// scheme and the catalogue show the same departments. Its stylesheet
// (content/styles/shop.css) comes with it: a site without a shop block
// never loads it, and one with it does not depend on global.json's list.
const shop = ref<ShopDocument>(structuredClone(EMPTY_SHOP))
let loading: Promise<void> | null = null

export function useShop () {
  if (!loading && typeof window !== 'undefined') {
    loading = getSettingsDocument<ShopDocument>('shop').then(document => {
      shop.value = document ?? structuredClone(EMPTY_SHOP)
    })
    // eslint-disable-next-line unicorn/prefer-query-selector -- the loader's own id (load-theme-styles.ts)
    if (!document.getElementById('theme-style--shop')) {
      void loadThemeStyles(getActiveTheme(), ['shop'])
    }
  }
  return shop
}
