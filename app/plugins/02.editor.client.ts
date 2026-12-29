// Starts the editor once the content API is up (01.content-api.client.ts):
// pinia, site settings + palette, theme styles, fonts, Vuetify, i18n - see
// src/bootstrap/editor-app.ts.
import { addTopBarItem, setKitLabels, startLook, vuetifyColors } from '@sve/editor-ui'
import { createPinia } from 'pinia'
import { watch } from 'vue'
import { createEditorVuetify, installEditor, prepareEditor } from '@/bootstrap/editor-app'
import EditorLocaleMenu from '@/components/special/EditorLocaleMenu.vue'
import OwnerSiteLink from '@/components/special/OwnerSiteLink.vue'
import ShipChip from '@/components/special/ShipChip.vue'
import SiteStyleMenu from '@/components/special/SiteStyleMenu.vue'
import { useCardTemplates } from '@/composables/useCardTemplates'
import { useLocalOnlyMode } from '@/configs/api-mode'
import { i18n, t } from '@/i18n'
import { useUiFeedbackStore } from '@/stores/ui-feedback'
import { SHIP_FOLLOWED } from '@/utils/active-ship'
import { getActiveTheme } from '@/utils/active-theme'
import { syncContentImages } from '@/utils/dev-content-images'
import { followEditedPalette } from '@/utils/edited-palette'
import { installImageFallback } from '@/utils/image-fallback'
import { startNightSvgs } from '@/utils/night-svgs'
import { reportUncaught, setReportNotice } from '@/utils/report'
import { EDITOR_THEME_NAME } from '@/utils/vuetify-theme-names'
import { startWaveEdges } from '@/utils/wave-edge'

function greetShip (pinia: ReturnType<typeof createPinia>) {
  try {
    const launched = sessionStorage.getItem('pw-launched')
    if (launched) {
      sessionStorage.removeItem('pw-launched')
      useUiFeedbackStore(pinia).notify('success', t('ships.launched', { name: launched }))
    }
    if (sessionStorage.getItem(SHIP_FOLLOWED)) {
      sessionStorage.removeItem(SHIP_FOLLOWED)
      useUiFeedbackStore(pinia).notifyWarning(t('ships.followed'))
    }
  } catch {
    // storage blocked: nothing to say
  }
}

export default defineNuxtPlugin({
  name: 'editor',
  dependsOn: ['content-api'],
  async setup (nuxtApp) {
    if (!nuxtApp.$contentApiReady) {
      useLocalOnlyMode()
    }
    // Nothing goes to the console: what nobody caught is reported
    // (utils/report.ts).
    reportUncaught(nuxtApp.vueApp)

    // A picture not set or not found shows the checkerboard.
    installImageFallback()
    // «Хвиля» on the edges of pictures and cards, as on the site.
    startWaveEdges()
    // «Неон»: the illustrations without their light ground, as on the site
    startNightSvgs()

    const theme = getActiveTheme()
    const pinia = createPinia()
    // Installed before prepareEditor: the stores it reads need an active pinia.
    nuxtApp.vueApp.use(pinia)
    const { palette } = await prepareEditor(pinia, theme)
    const vuetify = createEditorVuetify(palette)
    // the edited site's theme follows the palette and «Неон» from now on
    followEditedPalette(vuetify)
    installEditor(nuxtApp.vueApp, { pinia, vuetify, theme })
    // the UI Kit's card templates, worn by every card block (useCardTemplates.ts)
    void useCardTemplates(pinia).load()
    // The editor's own look (packages/editor-ui): its CSS variables, and the
    // same colours for the editor's Vuetify theme - now and on every switch.
    // The ship this tab works on - first, so it is never in doubt.
    addTopBarItem(ShipChip)
    // The interface language, on every top bar next to the colour scheme.
    addTopBarItem(EditorLocaleMenu)
    // The site's style - the whole site's, so on every screen.
    addTopBarItem(SiteStyleMenu)
    // Pagewright's own site, apart from this demo.
    addTopBarItem(OwnerSiteLink)
    // The kit's own words (Back, Close...) in the interface language.
    const kitTexts = () => setKitLabels({ back: t('common.back'), close: t('common.close'), look: t('kit.look'), pickColor: t('kit.pickColor'), tools: t('kit.tools'), systemFont: t('kit.systemFont') })
    kitTexts()
    watch(i18n.global.locale, kitTexts)
    // In the demo an error is shown as well as written down.
    setReportNotice((message, detail) => useUiFeedbackStore(pinia).notify('error', message, detail))
    // The look's colours for Vuetify's parts too - dark ones for a dark look
    // (Клієнт), with lines light enough to be seen on the night.
    startLook(look => {
      const theme = vuetify.theme.themes.value[EDITOR_THEME_NAME]!
      Object.assign(theme.colors, vuetifyColors(look))
      theme.dark = !!look.dark
      Object.assign(theme.variables, {
        'border-color': look.dark ? '#E8ECFF' : '#000000',
        'border-opacity': look.dark ? 0.18 : 0.12,
        'high-emphasis-opacity': look.dark ? 1 : 0.87,
        'medium-emphasis-opacity': look.dark ? 0.78 : 0.6,
        'disabled-opacity': look.dark ? 0.45 : 0.38,
        'hover-opacity': look.dark ? 0.08 : 0.04,
        'overlay-multiplier': look.dark ? 2 : 1,
      })
    })
    // Dev: catch up on uploaded pictures that content/ links to but lacks.
    // Only against the in-browser API: a real server has its own storage and
    // nothing of this editor's to catch up with.
    if (import.meta.dev && nuxtApp.$contentApiKind === 'service-worker') {
      void syncContentImages()
    }
    // Said out loud: otherwise the only sign is that the editor quietly
    // stops talking to its API.
    if (!nuxtApp.$contentApiReady) {
      useUiFeedbackStore(pinia).notifyWarning(t('popups.localOnly'), t('popups.localOnlyDetail'))
    }
    // Just launched on the Стапель, or followed another tab onto its ship.
    greetShip(pinia)
  },
})
