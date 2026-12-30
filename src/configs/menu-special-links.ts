import type { TranslatedModel } from '@/types/TemplateBlockModel'

// The site's own pages that are not content pages - the visitor's account
// and signing in (site/src/services/site-links.ts, ACCOUNT_ROUTES). In the
// menu's game (MenuGame.vue) they lie among the pages as panels of their
// own, and hang on a hook like a page does.
//
// They have no page name to follow, so an item that leads to one carries
// its own text: this one, unless the client writes another. It is the
// site's content (shown to visitors in every language), not a text of the
// editor - hence translated here.
export type MenuSpecialLink = {
  route: string
  params?: object
  icon: string
  title: TranslatedModel
}

export const MENU_SPECIAL_LINKS: MenuSpecialLink[] = [
  {
    route: 'user-dashboard',
    params: { section: 'trips' },
    icon: 'mdi-account-circle-outline',
    title: { uk: 'Мій кабінет', en: 'My account', de: 'Mein Bereich' },
  },
  {
    route: 'auth',
    icon: 'mdi-login',
    title: { uk: 'Вхід', en: 'Sign in', de: 'Anmelden' },
  },
]

export function menuSpecialLink (route: string | undefined): MenuSpecialLink | null {
  return MENU_SPECIAL_LINKS.find(link => link.route === route) ?? null
}
