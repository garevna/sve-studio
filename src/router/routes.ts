// The editor's routes - wired into Nuxt by app/router.options.ts.
import type { RouteRecordRaw } from 'vue-router'
import { BUSINESS_ROUTES } from '@/businesses'
import { ABOARD_KEY } from '@/services/ships'

// A tab's first "/" opens the Верф's door - the owner's site, her ship and
// the client ships (ShipsView.vue); boarding one sets ABOARD_KEY, and "/"
// is the ship's own home from then on, until the tab is closed.
function aboard (): boolean {
  try {
    return sessionStorage.getItem(ABOARD_KEY) === '1'
  } catch {
    return true
  }
}

export const editorRoutes: RouteRecordRaw[] = [
  {
    path: '/',
    name: 'home',
    component: () => import('@/views/HomeView.vue'),
    beforeEnter: () => (aboard() ? true : { path: '/ships' }),
  },
  {
    path: '/ships',
    name: 'ships',
    component: () => import('@/views/ShipsView.vue'),
  },
  {
    path: '/slipway',
    name: 'slipway',
    component: () => import('@/views/SlipwayView.vue'),
  },
  {
    path: '/editor/:pageId?',
    name: 'editor',
    component: () => import('@/views/EditorView.vue'),
  },
  {
    path: '/palette',
    name: 'palette',
    component: () => import('@/views/PaletteView.vue'),
  },
  {
    path: '/ready-palettes',
    name: 'ready-palettes',
    component: () => import('@/views/ReadyPalettesView.vue'),
  },
  {
    path: '/general-settings',
    name: 'general-settings',
    component: () => import('@/views/GeneralSettingsView.vue'),
  },
  {
    path: '/seo',
    name: 'seo',
    component: () => import('@/views/SeoSettingsView.vue'),
  },
  {
    path: '/ui-kit',
    name: 'ui-kit',
    component: () => import('@/views/UiKitListView.vue'),
  },
  {
    path: '/styles',
    name: 'styles',
    component: () => import('@/views/StylesListView.vue'),
  },
  {
    path: '/styles/:name',
    name: 'style-file',
    component: () => import('@/views/StyleFileView.vue'),
  },
  {
    path: '/header',
    name: 'header',
    component: () => import('@/views/HeaderSectionView.vue'),
    meta: { title: 'common.topOfThePage' },
  },
  {
    // No variant picker any more: the footer is one constructor now
    // (sections + blocks), not a choice between several fixed components,
    // so "Нижня частина сторінки" goes straight to editing it. Kept as a
    // redirect rather than deleted so the old path still resolves.
    path: '/footer',
    name: 'footer',
    redirect: '/editor/footer-content',
  },
  {
    path: '/pages',
    name: 'pages',
    component: () => import('@/views/PagesListView.vue'),
  },
  {
    path: '/menu',
    name: 'menu',
    component: () => import('@/views/MenuSettingsView.vue'),
  },
  {
    path: '/account',
    name: 'account',
    component: () => import('@/views/AccountPagesListView.vue'),
  },
  {
    path: '/users',
    name: 'users',
    component: () => import('@/views/UsersView.vue'),
  },
  {
    path: '/architecture',
    name: 'architecture',
    component: () => import('@/views/ArchitectureView.vue'),
  },
  {
    path: '/log',
    name: 'log',
    component: () => import('@/views/ProblemLogView.vue'),
  },
  {
    path: '/popups',
    name: 'popups',
    component: () => import('@/views/PopupsView.vue'),
  },
  {
    path: '/client-api',
    name: 'client-api',
    component: () => import('@/views/ClientApiView.vue'),
  },
  {
    path: '/forms',
    name: 'dock-forms',
    component: () => import('@/views/DockFormsView.vue'),
  },
  // the section's address while it held only the docking forms
  {
    path: '/dock-forms',
    redirect: to => ({ path: '/forms', query: to.query }),
  },
  {
    path: '/messages',
    name: 'messages',
    component: () => import('@/views/MessagesView.vue'),
  },
  {
    path: '/auth-page',
    name: 'auth-page',
    component: () => import('@/views/AuthPageView.vue'),
  },
  // the build's businesses' sections (src/businesses/)
  ...BUSINESS_ROUTES,
  // The editor's own interface kit, all controls in every look - for
  // working on the editor's design. Only while developing: a build has no
  // such page.
  ...(import.meta.env.DEV
    ? [{
        path: '/editor-ui',
        name: 'editor-ui',
        component: () => import('@/views/EditorUiShowcaseView.vue'),
      }]
    : []),
]
