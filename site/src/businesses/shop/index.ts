import { defineShipBusiness } from '../types'

// The shop (@sve/shop) on the site: the shopping centre's scheme and the
// catalogue, both reading the shop's own document (shop.json).
export default defineShipBusiness({
  id: 'shop',
  components: {
    ShopMall: () => import('./ShopMall.vue'),
    ShopCatalog: () => import('./ShopCatalog.vue'),
  },
})
