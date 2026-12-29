<script lang="ts" setup>
  import type { SphereColors, SpherePanel } from '@/components/verf-entry/sphere-scene'
  import type { Banner, GlobalSettingsModel, SiteRequisites } from '@/types/GlobalSettingsModel'
  import { computed, onMounted, ref, watch } from 'vue'
  import { useRoute, useRouter } from 'vue-router'
  import ImageEditor from '@/components/editors/ImageEditor.vue'
  import BannerTextsEditor from '@/components/special/BannerTextsEditor.vue'
  import ContactsSettings from '@/components/special/ContactsSettings.vue'
  import EditorPageHeader from '@/components/special/EditorPageHeader.vue'
  import EditorSaveBar from '@/components/special/EditorSaveBar.vue'
  import FontPicker from '@/components/special/FontPicker.vue'
  import VerfSphere from '@/components/verf-entry/VerfSphere.vue'
  import { provideEditorMode } from '@/composables/useEditorMode'
  import { setSiteContacts } from '@/composables/useSiteContacts'
  import { NEON_PALETTE } from '@/configs/neon-palette'
  import { CONTACT_ICONS } from '@/configs/site-contacts'
  import { SOCIAL_NETWORK_LABELS, SOCIAL_NETWORKS } from '@/configs/social-networks'
  import { t } from '@/i18n'
  import { useAjaxStore } from '@/stores/ajax'
  import { useCommonStore } from '@/stores/common'
  import { useUiFeedbackStore } from '@/stores/ui-feedback'
  import { BANNER_MAX_WIDTH, fitImage } from '@/utils/fit-image'
  import { defaultSiteLocale, isLocaleCode, localeDisplayName, setSiteLocales, siteLocales } from '@/utils/locale-text'
  import { readImageFile } from '@/utils/read-image-file'
  import { accentFontsOf, applyThemeFonts, parseFontSpec } from '@/utils/theme-fonts'
  import { uploadImage } from '@/utils/upload-image'

  const ajaxStore = useAjaxStore()
  const feedback = useUiFeedbackStore()

  // The content-manager role sees only the parts of global.json that are
  // plainly the site owner's own data - company name, logo, social links,
  // hero banner. The font name (a Google Fonts string that silently falls
  // back to something else when misspelt) and the layout spacings are hidden
  // from it: both need judgement to get right and both are sitewide, so a
  // wrong value there is exactly the kind of damage the role split exists to
  // prevent. See configs/editor-roles.ts.
  const advancedFields = computed(() => useCommonStore().roleConfig.generalSettingsScope === 'full')

  const settings = ref<GlobalSettingsModel | null>(null)
  const loading = ref(true)
  const saving = ref(false)
  const undoing = ref(false)
  const dirty = ref(false)

  // Every edit lands in IndexedDB automatically (debounced) - see
  // EditorView.vue for the same pattern applied to page content.
  let autoSaveTimer: ReturnType<typeof setTimeout> | null = null
  let skipNextAutoSave = false
  watch(settings, () => {
    if (skipNextAutoSave) {
      skipNextAutoSave = false
      return
    }
    if (!settings.value) return
    dirty.value = true
    if (autoSaveTimer) clearTimeout(autoSaveTimer)
    autoSaveTimer = setTimeout(() => {
      autoSaveTimer = null
      if (settings.value) ajaxStore.saveGlobalSettings(settings.value, { publish: false })
    }, 800)
  }, { deep: true })

  // Fonts apply to the page right away (debounced, so typing a name doesn't
  // request every half-typed family from Google Fonts).
  let fontTimer: ReturnType<typeof setTimeout> | null = null
  // --- Site languages (global.json "locales" / "defaultLocale") ---
  // Offered in the picker (plus whatever the site already uses). Extend the
  // list to offer more.
  const COMMON_LOCALES = ['uk', 'en', 'de', 'pl', 'fr', 'es', 'it', 'pt', 'nl', 'cs', 'sk', 'hu', 'ro', 'bg', 'hr', 'sl', 'sr', 'lt', 'lv', 'et', 'fi', 'sv', 'no', 'da', 'el', 'tr', 'ka', 'kk', 'ru']
  const localeItems = computed(() => [...new Set([...COMMON_LOCALES, ...siteLocalesModel.value])]
    .map(code => ({ value: code, title: `${localeDisplayName(code)} (${code})` })))

  const siteLocalesModel = computed<string[]>({
    get: () => settings.value?.locales ?? siteLocales(),
    set: value => {
      if (!settings.value) return
      // Anything that isn't a language code is dropped, and at least one
      // language always stays.
      const clean = [...new Set(value.map(code => String(code).trim().toLowerCase()).filter(code => isLocaleCode(code)))]
      if (clean.length === 0) return
      settings.value.locales = clean
      if (!clean.includes(settings.value.defaultLocale ?? '')) {
        settings.value.defaultLocale = clean[0]
      }
    },
  })
  const defaultLocaleModel = computed<string>({
    get: () => settings.value?.defaultLocale ?? defaultSiteLocale(),
    set: value => {
      if (settings.value) settings.value.defaultLocale = value
    },
  })
  // The whole editor follows the change right away (language buttons,
  // missing-translation counters).
  watch(() => [settings.value?.locales, settings.value?.defaultLocale], () => {
    if (settings.value?.locales) {
      setSiteLocales(settings.value.locales, settings.value.defaultLocale)
    }
  }, { deep: true })

  // The extra fonts as a list (global.json accentFonts; the older single
  // accentFont is folded into it on the first change).
  const accentFonts = computed(() => accentFontsOf(settings.value))
  function setAccentFonts (list: string[]) {
    if (!settings.value) return
    settings.value.accentFonts = list
    delete settings.value.accentFont
  }
  const accentFontsModel = computed({
    get: () => accentFonts.value,
    set: setAccentFonts,
  })

  watch(() => [settings.value?.font, settings.value?.accentFont, settings.value?.accentFonts], () => {
    if (fontTimer) clearTimeout(fontTimer)
    fontTimer = setTimeout(() => {
      fontTimer = null
      applyThemeFonts(settings.value)
    }, 600)
  }, { deep: true })

  const contactsModel = computed({
    get: () => settings.value?.contacts ?? [],
    set: value => {
      if (settings.value) settings.value.contacts = value
    },
  })
  // Every contact line in the editor follows an edit here at once.
  watch(() => settings.value?.contacts, list => setSiteContacts(list), { deep: true })

  onMounted(async () => {
    const loaded = await ajaxStore.getGlobalSettings()
    skipNextAutoSave = true
    settings.value = loaded
    dirty.value = await ajaxStore.isGlobalSettingsUpdated()
    loading.value = false
  })

  // The pictures here are edited the way pictures are everywhere in the
  // editor (ImageEditor: the picture itself, a camera button to replace it).
  // The logo is kept inside global.json (small); the banners are uploaded
  // as files - see readBanner.
  provideEditorMode(computed(() => 'edit'))
  const logoBox = ref(120)
  const bannerBox = ref(200)
  async function readLogo (file: File): Promise<string> {
    try {
      const { dataUrl, width, height } = await readImageFile(file)
      if (settings.value) settings.value.logo = { src: dataUrl, width, height }
      return dataUrl
    } catch (error) {
      feedback.notifyError(t('popups.logoUploadFailed'), error instanceof Error ? error.message : String(error))
      throw error
    }
  }
  // Who stands behind the site, by law - shown next to the copyright.
  function setLegalName (locale: string, value: string) {
    if (settings.value) settings.value.legalName = { ...settings.value.legalName, [locale]: value }
  }

  // Made no bigger than its screen needs and saved as WebP (utils/fit-image.ts):
  // a phone banner far smaller than a desktop one. Uploaded as a file
  // (content/images/banner/), not kept inside global.json: the site reads
  // global.json before anything else, and both banners in it as text made it
  // megabytes that every visitor waited for before the first picture.
  async function readBanner (file: File, variant: 'desktop' | 'mobile' = 'desktop'): Promise<string> {
    try {
      return await uploadImage(await fitImage(file, BANNER_MAX_WIDTH[variant]), { folder: 'banner' })
    } catch (error) {
      feedback.notifyError(t('popups.bannerUploadFailed'), error instanceof Error ? error.message : String(error))
      throw error
    }
  }

  // More banners after the main one: with any, layout 1 of the top of the
  // site turns into a carousel (global.json banerSlides).
  const slideInput = ref<HTMLInputElement | null>(null)
  async function addSlide (event: Event) {
    const input = event.target as HTMLInputElement
    const file = input.files?.[0]
    input.value = ''
    if (!file || !settings.value) return
    try {
      const dataUrl = await readBanner(file)
      settings.value.banerSlides = [...(settings.value.banerSlides ?? []), { desktop: dataUrl, mobile: '' }]
    } catch {
      // Already reported.
    }
  }
  async function replaceSlide (index: number, variant: 'desktop' | 'mobile', event: Event) {
    const input = event.target as HTMLInputElement
    const file = input.files?.[0]
    input.value = ''
    const slide = settings.value?.banerSlides?.[index]
    if (!file || !slide) return
    try {
      slide[variant] = await readBanner(file, variant)
    } catch {
      // Already reported.
    }
  }
  // The banner whose texts are being edited (BannerTextsEditor).
  const textsOf = ref<Banner | null>(null)
  const textsOpen = computed({
    get: () => textsOf.value !== null,
    set: value => {
      if (!value) textsOf.value = null
    },
  })

  function removeSlide (index: number) {
    if (!settings.value?.banerSlides) return
    settings.value.banerSlides = settings.value.banerSlides.filter((_, i) => i !== index)
  }

  // ---- the sphere of panels: one for every part of global.json ----
  // The page opens on the sphere (VerfSphere); a panel opens its room
  // (?room=fonts) - the part's own fields, nothing else. Back from a room,
  // the sphere faces the same panel (?front=).
  const route = useRoute()
  const router = useRouter()
  type Room = 'company' | 'requisites' | 'fonts' | 'languages' | 'logo' | 'contacts' | 'social' | 'banner'
  const ROOMS: { id: Room, icon: string, color: string }[] = [
    { id: 'company', icon: 'mdi-domain', color: 'blue' },
    { id: 'requisites', icon: 'mdi-file-certificate-outline', color: 'light-green' },
    { id: 'fonts', icon: 'mdi-format-font', color: 'primary' },
    { id: 'languages', icon: 'mdi-translate', color: 'yellow' },
    { id: 'logo', icon: 'mdi-image-outline', color: 'special' },
    { id: 'contacts', icon: 'mdi-card-account-phone-outline', color: 'blue' },
    { id: 'social', icon: 'mdi-share-variant-outline', color: 'light-green' },
    { id: 'banner', icon: 'mdi-view-carousel-outline', color: 'dark-grey' },
  ]
  // the fonts are not the content manager's (see advancedFields)
  const rooms = computed(() => ROOMS.filter(item => item.id !== 'fonts' || advancedFields.value))
  const room = computed<Room | null>(() => rooms.value.find(item => item.id === route.query.room)?.id ?? null)
  const front = ref<string | null>(typeof route.query.front === 'string' ? route.query.front : null)
  function openRoom (id: string) {
    void router.push({ query: { room: id } })
  }
  const roomTitle = computed(() => (room.value ? t(`generalSettings.panels.${room.value}.title`) : t('common.generalSettings')))

  // the sphere's own lights: the «Неон» palette, whatever the site wears
  const light = (key: string) => NEON_PALETTE[key] ?? NEON_PALETTE.blue!
  const sphereColors: SphereColors = { line: light('primary'), belt: light('blue') }
  const sceneStyle = {
    '--entry-deep': light('homefone'),
    '--entry-bg': light('main-background'),
    '--entry-ink': light('black'),
    '--entry-muted': light('dark-grey'),
    '--entry-line': light('grey'),
    '--entry-glass': light('secondary'),
  }

  // ---- the owner's details (global.json requisites) ----
  const REQUISITES: { key: keyof SiteRequisites, hint?: string }[] = [
    { key: 'taxId' },
    { key: 'iban', hint: 'UA00 0000 0000 0000 0000 0000 000' },
    { key: 'bank' },
    { key: 'address' },
    { key: 'taxStatus', hint: 'requisites.taxStatusHint' },
    { key: 'signatory', hint: 'requisites.signatoryHint' },
  ]
  const requisitesFilled = computed(() => REQUISITES.filter(item => settings.value?.requisites?.[item.key]?.trim()).length)
  function setRequisite (key: keyof SiteRequisites, value: string) {
    if (settings.value) settings.value.requisites = { ...settings.value.requisites, [key]: value }
  }

  // what each panel shows of its part, at a glance
  const fontFamilies = computed(() => [settings.value?.font, ...accentFonts.value].map(spec => parseFontSpec(spec)?.name).filter((name): name is string => !!name))
  const socialSet = computed(() => SOCIAL_NETWORKS.filter(name => settings.value?.links?.[name]?.trim()))
  const SOCIAL_ICONS: Record<string, string> = {
    facebook: 'mdi-facebook',
    instagram: 'mdi-instagram',
    tiktok: 'mdi-music-note',
    linkedin: 'mdi-linkedin',
    github: 'mdi-github',
    whatsApp: 'mdi-whatsapp',
    viber: 'mdi-phone-in-talk-outline',
    telegram: 'mdi-send',
  }
  const panels = computed<SpherePanel[]>(() => {
    const value = settings.value
    const state: Record<Room, { text: string, icon: string, badge?: string }> = {
      company: { text: value?.provider || t('generalSettings.state.noName'), icon: value?.provider ? 'mdi-check-circle-outline' : 'mdi-alert-circle-outline' },
      requisites: requisitesFilled.value > 0
        ? { text: t('generalSettings.state.filled', { n: requisitesFilled.value, total: REQUISITES.length }), icon: 'mdi-file-document-check-outline' }
        : { text: t('generalSettings.state.empty'), icon: 'mdi-alert-circle-outline', badge: t('generalSettings.state.new') },
      fonts: { text: fontFamilies.value.join(' · '), icon: 'mdi-format-letter-case' },
      languages: { text: siteLocalesModel.value.join(' · '), icon: 'mdi-earth' },
      logo: value?.logo?.src
        ? { text: t('generalSettings.state.logoSet'), icon: 'mdi-check-circle-outline' }
        : { text: t('generalSettings.state.logoEmpty'), icon: 'mdi-alert-circle-outline' },
      contacts: { text: t('generalSettings.state.contacts', { n: contactsModel.value.length }), icon: 'mdi-phone-outline' },
      social: { text: t('generalSettings.state.social', { n: socialSet.value.length }), icon: 'mdi-link-variant' },
      banner: {
        text: value?.banerSlides?.length ? t('generalSettings.state.slides', { n: value.banerSlides.length }) : t('generalSettings.state.oneBanner'),
        icon: 'mdi-image-multiple-outline',
      },
    }
    return rooms.value.map(item => ({
      id: item.id,
      icon: item.icon,
      color: item.color,
      title: t(`generalSettings.panels.${item.id}.title`),
      about: t(`generalSettings.panels.${item.id}.about`),
      state: state[item.id].text,
      stateIcon: state[item.id].icon,
      badge: state[item.id].badge,
    }))
  })

  async function save () {
    if (!settings.value) return
    saving.value = true
    try {
      // Reported centrally by the store - see ajax.ts's reportSaved /
      // reportSaveFailed. Nothing local to say here.
      await ajaxStore.saveGlobalSettings(settings.value, { publish: true })
      dirty.value = false
    } finally {
      saving.value = false
    }
  }

  // Stored as Vuetify's own mt-N spacing unit (N x 4px - see
  // DynamicPageTemplate.vue's `mt-${pageContentMarginTop}` class), but
  // shown/edited here in real pixels - no reason to make the person editing
  // this know Vuetify's spacing scale when the conversion is this trivial.
  async function undo () {
    undoing.value = true
    try {
      skipNextAutoSave = true
      settings.value = await ajaxStore.undoGlobalSettings()
      dirty.value = false
      feedback.notifySuccess(t('popups.undoDone'))
    } catch {
      feedback.notifyError(t('popups.undoFailed'))
    } finally {
      undoing.value = false
    }
  }
</script>

<template>
  <v-app>
    <v-main :class="room ? 'editor-page' : 'settings-scene-main'">
      <EditorPageHeader
        :back-to="room ? `/general-settings?front=${room}` : '/'"
        detail="global.json"
        :standalone="!room"
        :title="roomTitle"
      >
        <template v-if="!room && dirty" #actions>
          <v-btn
            color="primary"
            :loading="saving"
            prepend-icon="mdi-content-save"
            variant="elevated"
            @click="save"
          >
            {{ t('common.save') }}
          </v-btn>
        </template>
      </EditorPageHeader>

      <v-progress-linear v-if="loading" color="primary" indeterminate />

      <template v-else-if="settings">
        <!-- The sphere: a panel for every part, its state on it. -->
        <div v-if="!room" class="sve-ui settings-scene" :style="sceneStyle">
          <VerfSphere
            v-model:front="front"
            class="settings-scene__sphere"
            :colors="sphereColors"
            :label="t('generalSettings.sphereLabel')"
            :light="light"
            :panels="panels"
            @open="openRoom"
          >
            <template #preview="{ panel }">
              <span v-if="panel.id === 'company'" class="pv-name">
                <b>{{ settings.provider || '—' }}</b>
                <span>{{ t('generalSettings.state.legalNames', { n: Object.values(settings.legalName ?? {}).filter(Boolean).length }) }}</span>
              </span>
              <span v-else-if="panel.id === 'requisites'" class="pv-name">
                <span class="pv-fill"><i v-for="n in REQUISITES.length" :key="n" :class="{ on: n <= requisitesFilled }" /></span>
              </span>
              <template v-else-if="panel.id === 'fonts'">
                <span v-for="family in fontFamilies.slice(0, 3)" :key="family" class="pv-aa" :style="{ fontFamily: `'${family}', sans-serif` }">Аа<small>{{ family }}</small></span>
              </template>
              <template v-else-if="panel.id === 'languages'">
                <span v-for="code in siteLocalesModel" :key="code" :class="['pv-chip', { 'pv-chip--main': code === defaultLocaleModel }]">
                  {{ code }}<template v-if="code === defaultLocaleModel"> · {{ t('generalSettings.state.main') }}</template>
                </span>
              </template>
              <span v-else-if="panel.id === 'logo'" class="pv-logo">
                <img v-if="settings.logo?.src" alt="" :src="ajaxStore.getImageURL(settings.logo.src)">
                <v-icon v-else icon="mdi-image-off-outline" />
              </span>
              <template v-else-if="panel.id === 'contacts'">
                <span v-for="contact in contactsModel.slice(0, 5)" :key="contact.id" class="pv-orb"><v-icon :icon="CONTACT_ICONS[contact.kind]" /></span>
              </template>
              <template v-else-if="panel.id === 'social'">
                <span v-for="name in socialSet.slice(0, 5)" :key="name" class="pv-orb" :title="SOCIAL_NETWORK_LABELS[name]"><v-icon :icon="SOCIAL_ICONS[name]" /></span>
              </template>
              <span v-else-if="panel.id === 'banner'" class="pv-slides">
                <i v-for="n in Math.min(3, 1 + (settings.banerSlides?.length ?? 0))" :key="n" />
              </span>
            </template>
          </VerfSphere>
        </div>

        <!-- A panel's room: the part's own fields. -->
        <template v-else-if="room === 'company'">
          <v-row>
            <v-col cols="12">
              <v-text-field
                v-model="settings.provider"
                :label="t('common.companyName')"
                variant="outlined"
              />
            </v-col>
          </v-row>
          <p class="editor-section-hint">{{ t('generalSettings.legalNameHint') }}</p>
          <v-row>
            <v-col v-for="locale of siteLocalesModel" :key="locale" cols="12" md="4">
              <v-text-field
                :label="`${t('generalSettings.legalName')} · ${locale.toUpperCase()}`"
                :model-value="settings.legalName?.[locale] ?? ''"
                variant="outlined"
                @update:model-value="setLegalName(locale, $event)"
              />
            </v-col>
          </v-row>
        </template>

        <template v-else-if="room === 'requisites'">
          <p class="editor-section-hint">{{ t('generalSettings.requisites.hint') }}</p>
          <v-row>
            <v-col v-for="item in REQUISITES" :key="item.key" cols="12" md="6">
              <v-text-field
                :label="t(`generalSettings.requisites.${item.key}`)"
                :model-value="settings.requisites?.[item.key] ?? ''"
                :placeholder="item.hint?.startsWith('requisites.') ? t(`generalSettings.${item.hint}`) : item.hint"
                variant="outlined"
                @update:model-value="setRequisite(item.key, $event)"
              />
            </v-col>
          </v-row>
        </template>

        <FontPicker v-else-if="room === 'fonts'" v-model:extras="accentFontsModel" v-model:main="settings.font" />

        <template v-else-if="room === 'languages'">
          <v-row>
            <v-col cols="12" md="8">
              <v-autocomplete
                v-model="siteLocalesModel"
                chips
                closable-chips
                :hint="t('siteSettings.languagesHint')"
                :items="localeItems"
                :label="t('siteSettings.languages')"
                multiple
                persistent-hint
                variant="outlined"
              />
            </v-col>
            <v-col cols="12" md="4">
              <v-select
                v-model="defaultLocaleModel"
                :hint="t('siteSettings.defaultLanguageHint')"
                :items="siteLocalesModel.map(code => ({ value: code, title: localeDisplayName(code) }))"
                :label="t('siteSettings.defaultLanguage')"
                persistent-hint
                variant="outlined"
              />
            </v-col>
            <v-col class="pt-0" cols="12">
              <p class="text-caption text-medium-emphasis">{{ t('siteSettings.removedLanguageKept') }}</p>
            </v-col>
          </v-row>
        </template>

        <template v-else-if="room === 'logo'">
          <v-row align="center">
            <v-col cols="12" md="auto">
              <div class="settings-logo">
                <ImageEditor v-model:height="logoBox" v-model:src="settings.logo.src" fit="contain" :read="readLogo" />
              </div>
            </v-col>
            <v-col v-if="settings.logo.src" class="d-flex flex-wrap align-center ga-4" cols="12" md="auto">
              <v-text-field
                v-model.number="settings.logo.width"
                density="compact"
                hide-details
                :label="t('generalSettings.width')"
                style="max-width: 140px;"
                type="number"
                variant="outlined"
              />
              <v-text-field
                v-model.number="settings.logo.height"
                density="compact"
                hide-details
                :label="t('generalSettings.height')"
                style="max-width: 140px;"
                type="number"
                variant="outlined"
              />
            </v-col>
          </v-row>
        </template>

        <template v-else-if="room === 'contacts'">
          <p class="editor-section-hint">{{ t('contacts.hint') }}</p>
          <ContactsSettings v-model="contactsModel" class="mb-4" />
        </template>

        <template v-else-if="room === 'social'">
          <p class="editor-section-hint">
            {{ t('generalSettings.socialHint2') }}
            {{ t('generalSettings.socialEmptyHidden') }}
          </p>
          <v-row>
            <v-col v-for="name in SOCIAL_NETWORKS" :key="name" cols="12" md="4">
              <v-text-field
                v-model="settings.links[name]"
                density="compact"
                hide-details
                :label="SOCIAL_NETWORK_LABELS[name]"
                placeholder="https://..."
                variant="outlined"
              />
            </v-col>
          </v-row>
        </template>

        <template v-else-if="room === 'banner'">
          <v-row>
            <v-col cols="12" md="6">
              <p class="settings-image-label">{{ t('generalSettings.bannerDesktop') }}</p>
              <ImageEditor v-model:height="bannerBox" v-model:src="settings.baner.desktop" :read="readBanner" />
            </v-col>
            <v-col cols="12" md="6">
              <p class="settings-image-label">{{ t('generalSettings.bannerMobile') }}</p>
              <ImageEditor v-model:height="bannerBox" v-model:src="settings.baner.mobile" :read="file => readBanner(file, 'mobile')" />
            </v-col>
          </v-row>
          <v-btn class="mt-2" prepend-icon="mdi-format-text" variant="tonal" @click="textsOf = settings.baner">
            {{ t('generalSettings.bannerTexts', { n: settings.baner.texts?.length ?? 0 }) }}
          </v-btn>

          <h3 class="banner-slides-title">{{ t('generalSettings.slides') }}</h3>
          <p class="text-body-2 text-medium-emphasis mb-3">{{ t('generalSettings.slidesHint') }}</p>
          <div class="banner-slides">
            <div v-for="(slide, index) of settings.banerSlides ?? []" :key="index" class="banner-slide">
              <div class="banner-slide-pictures">
                <label class="banner-slide-picture">
                  <img v-if="slide.desktop" alt="" :src="ajaxStore.getImageURL(slide.desktop)">
                  <span class="banner-slide-caption"><v-icon size="16">mdi-monitor</v-icon> {{ t('common.desktop') }}</span>
                  <input accept="image/*" hidden type="file" @change="replaceSlide(index, 'desktop', $event)">
                </label>
                <label class="banner-slide-picture banner-slide-picture--phone">
                  <img v-if="slide.mobile" alt="" :src="ajaxStore.getImageURL(slide.mobile)">
                  <span class="banner-slide-caption"><v-icon size="16">mdi-cellphone</v-icon> {{ slide.mobile ? t('generalSettings.slidePhone') : t('generalSettings.slidePhoneAdd') }}</span>
                  <input accept="image/*" hidden type="file" @change="replaceSlide(index, 'mobile', $event)">
                </label>
              </div>
              <v-btn
                :aria-label="t('generalSettings.bannerTexts', { n: slide.texts?.length ?? 0 })"
                icon="mdi-format-text"
                size="small"
                variant="text"
                @click="textsOf = slide"
              />
              <v-btn
                :aria-label="t('generalSettings.slideRemove')"
                color="error"
                icon="mdi-delete-outline"
                size="small"
                variant="text"
                @click="removeSlide(index)"
              />
            </div>
            <div>
              <v-btn prepend-icon="mdi-plus" variant="outlined" @click="slideInput?.click()">{{ t('generalSettings.slideAdd') }}</v-btn>
              <input
                ref="slideInput"
                accept="image/*"
                hidden
                type="file"
                @change="addSlide"
              >
            </div>
          </div>

          <BannerTextsEditor v-if="textsOf" v-model="textsOpen" v-model:texts="textsOf.texts" :banner="textsOf" />
        </template>

        <EditorSaveBar
          v-if="room"
          :dirty="dirty"
          :loading="saving"
          :undoing="undoing"
          @click="save"
          @undo="undo"
        />
      </template>
    </v-main>
  </v-app>
</template>

<style scoped>
  /* the sphere: the night all round, under the top bar */
  .settings-scene-main { overflow: hidden; }
  .settings-scene {
    position: relative;
    height: calc(100dvh - var(--sve-topbar-height, 56px));
    background: radial-gradient(120% 90% at 50% 40%, var(--entry-bg) 0%, var(--entry-deep) 70%);
    color: var(--entry-ink);
  }
  .settings-scene__sphere { position: absolute; inset: 0; }
  /* the panels' glimpses of their parts */
  .pv-name { display: flex; flex-direction: column; align-items: center; gap: 6px; text-align: center; }
  .pv-name b {
    max-width: 100%;
    overflow: hidden;
    font-size: 28px;
    font-weight: 600;
    text-overflow: ellipsis;
    text-shadow: 0 0 18px color-mix(in srgb, var(--edge) 60%, transparent);
    white-space: nowrap;
  }
  .pv-name span { color: var(--entry-muted); font-size: 13px; }
  .pv-fill { display: flex; gap: 6px; }
  .pv-fill i { width: 26px; height: 8px; border: solid 1px color-mix(in srgb, var(--edge) 60%, transparent); border-radius: 4px; }
  .pv-fill i.on { background: var(--edge); box-shadow: 0 0 8px var(--edge); }
  .pv-aa { display: flex; flex-direction: column; align-items: center; gap: 4px; max-width: 30%; font-size: 40px; line-height: 1; }
  .pv-aa small { max-width: 100%; overflow: hidden; color: var(--entry-muted); font-family: var(--sve-font); font-size: 11px; text-overflow: ellipsis; white-space: nowrap; }
  .pv-chip {
    padding: 6px 14px;
    border: solid 1px color-mix(in srgb, var(--edge) 70%, transparent);
    border-radius: 999px;
    box-shadow: 0 0 10px color-mix(in srgb, var(--edge) 30%, transparent);
    font-size: 15px;
  }
  .pv-chip--main { background: color-mix(in srgb, var(--edge) 28%, transparent); }
  .pv-orb {
    display: grid;
    place-items: center;
    width: 46px;
    height: 46px;
    border: solid 1px color-mix(in srgb, var(--edge) 60%, transparent);
    border-radius: 50%;
    box-shadow: 0 0 14px color-mix(in srgb, var(--edge) 35%, transparent);
    color: var(--edge);
  }
  .pv-logo {
    display: grid;
    place-items: center;
    width: 110px;
    height: 110px;
    border: dashed 1px color-mix(in srgb, var(--edge) 60%, transparent);
    border-radius: 26px;
    color: var(--edge);
    font-size: 44px;
  }
  .pv-logo img { max-width: 86%; max-height: 86%; object-fit: contain; filter: drop-shadow(0 0 10px color-mix(in srgb, var(--edge) 50%, transparent)); }
  .pv-slides { position: relative; width: 170px; height: 96px; }
  .pv-slides i {
    position: absolute;
    width: 140px;
    height: 78px;
    border: solid 1px color-mix(in srgb, var(--edge) 70%, transparent);
    border-radius: 10px;
    background: color-mix(in srgb, var(--edge) 10%, var(--entry-bg));
    box-shadow: 0 0 12px color-mix(in srgb, var(--edge) 30%, transparent);
  }
  .pv-slides i:nth-last-child(1) { top: 0; left: 30px; }
  .pv-slides i:nth-last-child(2) { top: 9px; left: 15px; opacity: 0.75; }
  .pv-slides i:nth-last-child(3) { top: 18px; left: 0; opacity: 0.5; }
  .editor-section-title {
    font-size: 1.05rem;
    font-weight: 600;
    margin: 24px 0 12px;
  }
  .editor-section-hint {
    font-size: 0.85rem;
    color: var(--sve-text-subtle);
    margin-bottom: 12px;
  }
  .settings-logo {
    width: 240px;
    max-width: 100%;
  }
  .settings-image-label {
    margin: 0 0 6px;
    font-size: 0.85rem;
    color: var(--sve-text-muted);
  }
  .banner-slides-title {
    margin: 24px 0 4px;
    font-size: 1rem;
    font-weight: 600;
  }
  .banner-slides {
    display: flex;
    flex-direction: column;
    gap: 12px;
    margin-bottom: 24px;
  }
  .banner-slide {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    padding: 8px;
    border: solid 1px rgba(58, 74, 88, 0.15);
    border-radius: 12px;
  }
  .banner-slide-pictures {
    display: grid;
    grid-template-columns: minmax(0, 3fr) minmax(0, 1fr);
    gap: 8px;
    flex: 1;
    min-width: 0;
  }
  /* Click a picture to replace it. */
  .banner-slide-picture {
    position: relative;
    display: flex;
    align-items: flex-end;
    min-height: 96px;
    border-radius: 8px;
    overflow: hidden;
    background: #f2f5f8;
    cursor: pointer;
  }
  .banner-slide-picture img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .banner-slide-caption {
    position: relative;
    margin: 6px;
    padding: 2px 8px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.9);
    font-size: 12px;
  }
  @media (max-width: 600px) {
    .banner-slide-pictures { grid-template-columns: minmax(0, 1fr); }
  }
</style>
