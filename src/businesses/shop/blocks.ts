// The shop's blocks as they land on a page. Both read the shop itself
// (content/settings/shop.json) - its departments and goods are the shop's,
// not the block's, so a page may hold the scheme and the catalogue apart.

export function shopMall () {
  return { type: 'component', content: 'ShopMall', props: {} }
}

export function shopCatalog () {
  return { type: 'component', content: 'ShopCatalog', props: {} }
}
