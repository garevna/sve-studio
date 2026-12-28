import { defineVerfBusiness } from '../types'
import { shopCatalog, shopMall } from './blocks'
import messages from './messages.json'

// The shop (@sve/shop) in the editor: a shopping centre built from the
// shop's departments, and its catalogue.
export default defineVerfBusiness({
  id: 'shop',
  title: 'shop.title',
  messages,
  blocks: [
    { id: 'shop-mall', title: 'shop.blocks.mall.title', about: 'shop.blocks.mall.about', icon: 'mdi-office-building-outline', template: shopMall },
    { id: 'shop-catalog', title: 'shop.blocks.catalog.title', about: 'shop.blocks.catalog.about', icon: 'mdi-storefront-outline', template: shopCatalog },
  ],
  components: {
    ShopMall: () => import('./ShopMall.vue'),
    ShopCatalog: () => import('./ShopCatalog.vue'),
  },
  sections: [],
})
