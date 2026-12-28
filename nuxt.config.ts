import { fileURLToPath } from 'node:url'
import vuetify, { transformAssetUrls } from 'vite-plugin-vuetify'

const editorSrc = fileURLToPath(new URL('src', import.meta.url))
const contentDir = fileURLToPath(new URL('content', import.meta.url))
// Where the demo is served: "/" locally, "/sve-studio/" on GitHub Pages
// (set by the deploy workflow). Nuxt reads the same variable for its base.
const root = process.env.NUXT_APP_BASE_URL || '/'
// Pagewright's own Google Search Console code - the product's, not a
// client site's (that one is in the editor's SEO settings). Optional - a
// verification file in deploy/<target>/public/ does the same. The deploy
// workflow hands each address its own code (repository variables
// GOOGLE_SITE_VERIFICATION_PAGES / _CLOUDFLARE); the build writes it into
// the HTML (Google reads the HTML as served, without running scripts).
const pagewrightVerification = process.env.GOOGLE_SITE_VERIFICATION?.trim() || ''

// Nuxt app of Pagewright (the editor).
//
// The editor's code lives in src/; app/ holds only the Nuxt glue - root
// component, plugins, route table. Rendering: the editor is client-only - it lives on IndexedDB
// and the content API service worker; per-route SSR goes into routeRules as
// public pages get added.
export default defineNuxtConfig({
  compatibilityDate: '2026-10-01',

  ssr: false,

  devServer: {
    // Not 3000/3005: a service worker is registered per origin (host:port)
    // and must never sit in front of another app.
    port: 3006,
  },

  // '@/...' is the editor's own source, exactly as in the Vite build.
  alias: {
    '@': editorSrc,
  },

  // The editor imports everything explicitly; Nuxt's directory scanning
  // would only add a second, implicit way of doing the same.
  components: { dirs: [] },
  imports: { scan: false },

  // The route table is the editor's own (src/router/routes.ts), wired in by
  // app/router.options.ts; there is no pages/ folder.
  pages: true,

  modules: ['./modules/businesses', './modules/content-manifest', './modules/content-api-sw', './modules/site-app'],

  // Nuxt leaves out every file whose name starts with "-" - and the build
  // copies the site's and the editor's own chunks through that same filter.
  // A chunk's name is a hash, and a hash can start with "-": that chunk
  // would vanish and the page would not load. No file here is named "-..."
  // to be left out, so the prefix is one no hash can have.
  ignorePrefix: '~ignored~',

  css: [
    'vuetify/styles',
    // Roboto - the editor's own interface font.
    ...[100, 300, 400, 500, 700, 900].flatMap(weight => [`@fontsource/roboto/${weight}.css`, `@fontsource/roboto/${weight}-italic.css`]),
    `${editorSrc}/styles/editor-ui.css`,
    // The editor's interface kit (packages/editor-ui).
    '@sve/editor-ui/styles.css',
  ],

  app: {
    head: {
      title: 'Pagewright',
      meta: pagewrightVerification ? [{ name: 'google-site-verification', content: pagewrightVerification }] : [],
      // A deep link opened on GitHub Pages comes back through 404.html as
      // ?__sve_path=... - the address is put back before the router starts.
      script: [{ innerHTML: String.raw`(function(){var p=new URLSearchParams(location.search).get('__sve_path');if(p!==null){history.replaceState(null,'',location.pathname+p.replace(/^\//,''))}})()`, tagPosition: 'head' }],
      link: [
        // The Верф's icon: a round badge - the mascot's head in a ship's
        // wheel, told apart from a square icon even at 16px. The SVG is
        // sharp at any size; the .ico (16/32/48) and the PNG are for the
        // rest.
        { rel: 'icon', type: 'image/svg+xml', href: `${root}favicon.svg` },
        { rel: 'icon', href: `${root}favicon.ico`, sizes: '48x48' },
        { rel: 'icon', type: 'image/png', href: `${root}favicon-96x96.png`, sizes: '96x96' },
        { rel: 'apple-touch-icon', href: `${root}apple-touch-icon.png`, sizes: '180x180' },
        { rel: 'manifest', href: `${root}site.webmanifest` },
        { rel: 'stylesheet', href: 'https://cdn.jsdelivr.net/npm/@mdi/font@7.4.47/css/materialdesignicons.min.css' },
        { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
        { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: '' },
      ],
      style: [
        {
          // Cascade layer order, declared before any stylesheet - see
          // editor-ui.css for why its overrides live in `app-content`.
          innerHTML: '@layer sve-ui, app-content, vuetify-core, vuetify-components, vuetify-overrides, vuetify-app-styles, vuetify-utilities, vuetify-final;',
          tagPriority: 'critical',
        },
      ],
    },
  },

  build: {
    transpile: ['vuetify'],
  },

  vite: {
    // The "Повідомлення" section's sign-in, loaded only when opened -
    // prebundled up front so opening it doesn't make Vite rebundle and
    // reload the editor.
    optimizeDeps: { include: ['firebase/app', 'firebase/auth'] },
    plugins: [
      vuetify({
        autoImport: true,
        // Absolute: Nuxt's Vite root is app/, not the repo root.
        styles: { configFile: `${editorSrc}/styles/settings.scss` },
      }),
    ],
    vue: {
      template: { transformAssetUrls },
    },
  },

  runtimeConfig: {
    contentApi: {
      // 'read-only' | 'open' | 'auth' - override with NUXT_CONTENT_API_ACCESS.
      // 'auth' is what a real deployment uses: the caller's Firebase token
      // decides what they may write, per path (server/content-api).
      access: 'read-only',
      // Only read when access is 'auth'.
      //   NUXT_CONTENT_API_FIREBASE_PROJECT_ID - whose tokens are accepted
      //   NUXT_CONTENT_API_OWNERS - user ids and verified e-mails, comma
      //     separated: every right, invisible in the user list, and the
      //     list cannot change or remove them. Set at least one, or nobody
      //     can ever give anybody a role.
      firebaseProjectId: '',
      owners: '',
    },
  },

  nitro: {
    // The starting content (content/): readable by the server API on any
    // host, and served to the browser's API worker at /_seed - a path of
    // its own, so static files never collide with /api routes.
    serverAssets: [{ baseName: 'seed', dir: contentDir }],
    publicAssets: [{ baseURL: '_seed', dir: contentDir, maxAge: 0 }],
    storage: {
      'content-docs': { driver: 'memory' },
      'content-images': { driver: 'memory' },
      // Who has signed in and what each may do (access 'auth'). A real
      // deployment points all three at something that survives a restart -
      // cloudflare-kv-binding, fs, s3... - and nothing else changes.
      'content-users': { driver: 'memory' },
      // What went wrong in the editor or on the site (/api/log).
      'content-log': { driver: 'memory' },
    },
    devStorage: {
      'content-docs': { driver: 'fs', base: './.data/content-docs' },
      'content-images': { driver: 'fs', base: './.data/content-images' },
      'content-users': { driver: 'fs', base: './.data/content-users' },
      'content-log': { driver: 'fs', base: './.data/content-log' },
    },
  },

  typescript: {
    // Type-checked by `pnpm type-check`, not on every dev rebuild.
    typeCheck: false,
    // The editor's own source, checked in full (not only what app/ imports).
    tsConfig: { include: ['../src/**/*', '../src/**/*.vue', '../packages/editor-ui/src/**/*', '../packages/editor-ui/src/**/*.vue'] },
  },
})
