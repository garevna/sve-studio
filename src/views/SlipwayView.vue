<script setup lang="ts">
  import type { SphereColors, SpherePanel } from '@/components/verf-entry/sphere-scene'
  import type { SiteStyle } from '@/configs/site-style'
  import type { ShipAnswers, ShipSummary } from '@/services/ships'
  import { SveButton, SveTextField, SveTopBar } from '@sve/editor-ui'
  import { computed, onMounted, ref } from 'vue'
  import { useDisplay } from 'vuetify'
  import ShipMiniSite from '@/components/verf-entry/ShipMiniSite.vue'
  import VerfSphere from '@/components/verf-entry/VerfSphere.vue'
  import { NEON_PALETTE } from '@/configs/neon-palette'
  import { READY_PALETTES } from '@/configs/ready-palettes'
  import { SHIP_TEMPLATES, shipTemplate } from '@/configs/ship-templates'
  import { SITE_STYLES } from '@/configs/site-style'
  import { t } from '@/i18n'
  import { boardShip, launchShip, listShips } from '@/services/ships'
  import { useUiFeedbackStore } from '@/stores/ui-feedback'
  import { report } from '@/utils/report'

  // The Стапель: a new ship in four steps - its type (each starts from its
  // own template, configs/ship-templates.ts), a few words about it, its
  // look, and the launch. What is asked goes straight onto the new site
  // (service-worker/ships.ts launchShip), so its owner's first look is at
  // their own site, not at a stranger's. Then the Верф boards it.
  const feedback = useUiFeedbackStore()
  const { smAndDown } = useDisplay()

  const STEPS = ['type', 'about', 'look', 'launch'] as const
  const step = ref(0)
  const type = ref<string>(SHIP_TEMPLATES[0]!.id)
  const typeFront = ref<string | null>(null)
  const answers = ref<Required<Omit<ShipAnswers, 'logo'>> & { logo: string }>({
    name: '',
    about: '',
    locales: ['uk'],
    phone: '',
    email: '',
    siteStyle: 'neon',
    readyPalette: 'harbour',
    logo: '',
  })
  // the theme's palette, for the preview's colours (a ready palette is put over it)
  const basePalette = ref<Record<string, string>>({})
  const launching = ref(false)

  onMounted(async () => {
    try {
      basePalette.value = (await listShips()).ships.find(ship => ship.own)?.summary.palette ?? {}
    } catch {
      // the preview takes the ready palette's colours alone
    }
  })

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

  const typePanels = computed<SpherePanel[]>(() => SHIP_TEMPLATES.map(item => ({
    id: item.id,
    icon: item.icon,
    color: item.color,
    title: t(`ships.types.${item.id}.name`),
    about: t(`ships.types.${item.id}.about`),
    state: item.id === type.value && step.value > 0 ? t('ships.slipway.chosen') : t(item.kind === 'logic' ? 'ships.slipway.logic' : (item.pages ? 'ships.slipway.pages' : 'ships.slipway.onePage')),
    stateIcon: item.id === type.value && step.value > 0 ? 'mdi-check-circle' : 'mdi-package-variant-closed',
  })))
  const chosen = computed(() => shipTemplate(type.value) ?? SHIP_TEMPLATES[0]!)

  const summary = computed<ShipSummary>(() => ({
    siteStyle: answers.value.siteStyle,
    readyPalette: answers.value.readyPalette,
    palette: basePalette.value,
    logo: answers.value.logo || undefined,
  }))
  const previewName = computed(() => answers.value.name.trim() || t('ships.slipway.namePlaceholder'))
  const previewAbout = computed(() => answers.value.about.trim() || t('ships.slipway.aboutEmpty'))

  const canGo = computed(() => step.value !== 1 || answers.value.name.trim().length > 0)
  function next () {
    if (step.value === 0) {
      type.value = typeFront.value ?? type.value
    }
    if (canGo.value && step.value < STEPS.length - 1) {
      step.value++
    }
  }
  function back () {
    if (step.value > 0) {
      step.value--
    }
  }
  function pickType (id: string) {
    type.value = id
    step.value = 1
  }

  const LOCALES = ['uk', 'en', 'de']
  function toggleLocale (code: string) {
    const list = answers.value.locales
    answers.value.locales = list.includes(code) ? (list.length > 1 ? list.filter(item => item !== code) : list) : [...list, code]
  }

  function paletteSwatches (id: string) {
    const ready = READY_PALETTES.find(item => item.id === id)!
    return answers.value.siteStyle === 'neon'
      ? [ready.night.bg, ready.night.primary, ready.night.secondary, ready.night.glow]
      : [ready.day.bg, ready.day.primary, ready.day.secondary, ready.day.tint]
  }
  function paletteLight (id: string) {
    const ready = READY_PALETTES.find(item => item.id === id)!
    return answers.value.siteStyle === 'neon' ? ready.night.primary : ready.day.primary
  }

  const LOGO_LIMIT = 400_000
  function pickLogo (event: Event) {
    const file = (event.target as HTMLInputElement).files?.[0]
    if (!file) {
      return
    }
    if (file.size > LOGO_LIMIT) {
      feedback.notifyWarning(t('ships.slipway.logoTooBig'))
      return
    }
    const reader = new FileReader()
    reader.addEventListener('load', () => {
      answers.value.logo = String(reader.result)
    })
    reader.readAsDataURL(file)
  }

  async function launch () {
    launching.value = true
    try {
      const ship = await launchShip(type.value, { ...answers.value, name: answers.value.name.trim(), logo: answers.value.logo || undefined })
      try {
        sessionStorage.setItem('pw-launched', ship.name)
      } catch {
        // no greeting then
      }
      await boardShip(ship.id, '/')
    } catch (error) {
      launching.value = false
      report('error', 'ships', 'Could not launch the ship', error)
    }
  }
</script>

<template>
  <v-app>
    <v-main class="slipway-main">
      <SveTopBar back="/ships?front=new" :back-label="t('common.back')" :subtitle="t('ships.slipway.subtitle')" :title="t('ships.slipway.title')" />

      <div class="sve-ui slipway-scene" :style="sceneStyle">
        <div class="slipway-ask">
          <nav :aria-label="t('ships.slipway.title')" class="slipway-steps">
            <template v-for="(name, index) in STEPS" :key="name">
              <span v-if="index" class="slipway-steps__line" />
              <button
                :aria-current="index === step ? 'step' : undefined"
                :class="['slipway-step', { 'slipway-step--done': index < step, 'slipway-step--on': index === step }]"
                :disabled="index >= step"
                type="button"
                @click="step = index"
              >
                <i><v-icon v-if="index < step" icon="mdi-check" size="16" /><template v-else>{{ index + 1 }}</template></i>
                <span>{{ t(`ships.slipway.steps.${name}`) }}</span>
              </button>
            </template>
          </nav>
          <h2>{{ t(`ships.slipway.ask.${STEPS[step]}`) }}</h2>
          <p>{{ t(`ships.slipway.askHint.${STEPS[step]}`) }}</p>
        </div>

        <!-- 1. the type: a panel for every template -->
        <VerfSphere
          v-if="step === 0"
          v-model:front="typeFront"
          class="slipway-sphere"
          :colors="sphereColors"
          :label="t('ships.slipway.ask.type')"
          :light="light"
          :panels="typePanels"
          @open="pickType"
        >
          <template #preview="{ panel }">
            <span :class="['slipway-plan', { 'slipway-plan--pages': shipTemplate(panel.id)?.pages }]">
              <span v-for="[icon, key] in shipTemplate(panel.id)?.parts ?? []" :key="key"><v-icon :icon="icon" size="16" />{{ t(`ships.types.${panel.id}.parts.${key}`) }}</span>
            </span>
          </template>
        </VerfSphere>

        <!-- 2-4: a form beside the site it makes -->
        <div v-else class="slipway-form-wrap">
          <div class="slipway-form">
            <div class="slipway-card" :style="{ '--edge': light(chosen.color) }">
              <template v-if="step === 1">
                <SveTextField v-model="answers.name" :label="t('ships.slipway.name')" :placeholder="t('ships.slipway.namePlaceholder')" />
                <SveTextField v-model="answers.about" :hint="t('ships.slipway.aboutHint')" :label="t('ships.slipway.about')" :placeholder="t('ships.slipway.aboutPlaceholder')" />
                <div class="slipway-field">
                  <b>{{ t('ships.slipway.locales') }}</b>
                  <span class="slipway-chips">
                    <button
                      v-for="code in LOCALES"
                      :key="code"
                      :aria-pressed="answers.locales.includes(code)"
                      :class="['slipway-chip', { 'slipway-chip--on': answers.locales.includes(code) }]"
                      type="button"
                      @click="toggleLocale(code)"
                    >
                      {{ code }}<small v-if="answers.locales[0] === code">{{ t('ships.slipway.mainLocale') }}</small>
                    </button>
                  </span>
                  <em>{{ t('ships.slipway.localesHint') }}</em>
                </div>
                <div class="slipway-two">
                  <SveTextField v-model="answers.phone" :hint="t('ships.slipway.later')" :label="t('ships.slipway.phone')" placeholder="+380…" />
                  <SveTextField v-model="answers.email" :hint="t('ships.slipway.later')" :label="t('ships.slipway.email')" placeholder="hello@…" />
                </div>
              </template>

              <template v-else-if="step === 2">
                <div class="slipway-field">
                  <b>{{ t('ships.slipway.style') }}</b>
                  <span class="slipway-looks">
                    <button
                      v-for="style in SITE_STYLES"
                      :key="style"
                      :aria-pressed="answers.siteStyle === style"
                      :class="['slipway-look', { 'slipway-look--on': answers.siteStyle === style }]"
                      type="button"
                      @click="answers.siteStyle = style as SiteStyle"
                    >
                      <span class="slipway-look__name">{{ t(`kit.siteStyles.${style}`) }}</span>
                      <span class="slipway-look__about">{{ t(`ships.slipway.styles.${style}`) }}</span>
                    </button>
                  </span>
                </div>
                <div class="slipway-field">
                  <b>{{ t('ships.slipway.palette') }}</b>
                  <span class="slipway-pals">
                    <button
                      v-for="palette in READY_PALETTES"
                      :key="palette.id"
                      :aria-pressed="answers.readyPalette === palette.id"
                      :class="['slipway-pal', { 'slipway-pal--on': answers.readyPalette === palette.id }]"
                      :style="{ '--edge': paletteLight(palette.id) }"
                      type="button"
                      @click="answers.readyPalette = palette.id"
                    >
                      <span class="slipway-pal__swatches"><i v-for="(color, index) in paletteSwatches(palette.id)" :key="index" :style="{ background: color }" /></span>
                      <span class="slipway-pal__name">{{ t(`readyPalettes.palettes.${palette.id}.name`) }}</span>
                      <span class="slipway-pal__for">{{ t(`readyPalettes.palettes.${palette.id}.for`) }}</span>
                    </button>
                  </span>
                </div>
                <div class="slipway-field">
                  <b>{{ t('ships.slipway.logo') }}</b>
                  <label class="slipway-logo">
                    <img v-if="answers.logo" alt="" :src="answers.logo">
                    <v-icon v-else icon="mdi-image-plus-outline" />
                    <span>{{ answers.logo ? t('ships.slipway.logoReplace') : t('ships.slipway.logoPick') }}</span>
                    <input accept="image/*" type="file" @change="pickLogo">
                  </label>
                </div>
              </template>

              <template v-else>
                <dl class="slipway-sum">
                  <dt>{{ t('ships.slipway.sum.type') }}</dt><dd>{{ t(`ships.types.${type}.name`) }}</dd>
                  <dt>{{ t('ships.slipway.name') }}</dt><dd>{{ answers.name }}</dd>
                  <dt>{{ t('ships.slipway.locales') }}</dt><dd>{{ answers.locales.join(' · ') }}</dd>
                  <dt>{{ t('ships.slipway.sum.look') }}</dt><dd>{{ t(`kit.siteStyles.${answers.siteStyle}`) }} · {{ t(`readyPalettes.palettes.${answers.readyPalette}.name`) }}</dd>
                  <dt>{{ t('ships.slipway.sum.contacts') }}</dt><dd>{{ [answers.phone, answers.email].filter(Boolean).join(' · ') || t('ships.slipway.later') }}</dd>
                </dl>
                <p class="slipway-note">{{ t('ships.slipway.launchNote', { type: t(`ships.types.${type}.name`) }) }}</p>
                <SveButton
                  block
                  icon="mdi-ferry"
                  :loading="launching"
                  size="lg"
                  variant="primary"
                  @click="launch"
                >{{ t('ships.slipway.launch') }}</SveButton>
              </template>
            </div>

            <div class="slipway-preview">
              <span class="slipway-preview__label">{{ t('ships.slipway.preview') }}</span>
              <ShipMiniSite
                :about="previewAbout"
                :big="!smAndDown"
                :cta="t(`ships.types.${type}.cta`)"
                :icon="chosen.icon"
                :name="previewName"
                :summary="summary"
              />
            </div>
          </div>
        </div>

        <footer class="slipway-nav">
          <SveButton v-if="step > 0" @click="back">{{ t('common.back') }}</SveButton>
          <SveButton v-else to="/ships?front=new">{{ t('common.cancel') }}</SveButton>
          <SveButton
            v-if="step < STEPS.length - 1"
            :disabled="!canGo"
            icon-end="mdi-arrow-right"
            variant="primary"
            @click="next"
          >
            {{ step === 0 ? t('ships.slipway.pickType') : t('ships.slipway.next') }}
          </SveButton>
        </footer>
      </div>
    </v-main>
  </v-app>
</template>

<style scoped>
  .slipway-main { overflow: hidden; }
  .slipway-scene {
    position: relative;
    display: flex;
    flex-direction: column;
    height: calc(100dvh - var(--sve-topbar-height, 56px));
    background: radial-gradient(120% 90% at 50% 40%, var(--entry-bg) 0%, var(--entry-deep) 70%);
    color: var(--entry-ink);
  }
  .slipway-ask { position: relative; z-index: 2; padding: 14px 16px 0; text-align: center; }
  .slipway-ask h2 { margin: 0; color: var(--entry-ink); font-size: 26px; font-weight: 600; }
  .slipway-ask p { margin: 4px 0 0; color: var(--entry-muted); font-size: 14px; }
  .slipway-sphere { flex: 1; min-height: 0; }

  /* the steps, on the top bar */
  .slipway-steps { display: flex; align-items: center; justify-content: center; gap: 6px; margin-bottom: 10px; }
  .slipway-steps__line { width: 22px; height: 1px; background: var(--entry-line); }
  .slipway-step { display: flex; align-items: center; gap: 8px; padding: 4px 6px; border: 0; background: none; color: var(--entry-muted); font: inherit; font-size: 13px; }
  .slipway-step i { display: grid; place-items: center; width: 26px; height: 26px; border: solid 1px currentcolor; border-radius: 50%; font-size: 13px; font-style: normal; font-weight: 600; }
  .slipway-step--done { cursor: pointer; }
  .slipway-step--on { color: var(--entry-ink); }
  .slipway-step--on i { border-color: var(--sve-primary); background: var(--sve-primary); color: var(--sve-on-primary); }

  /* a type's parts */
  .slipway-plan { display: flex; flex-direction: column; gap: 5px; width: 100%; }
  .slipway-plan > span { display: flex; align-items: center; gap: 8px; padding: 5px 10px; border: solid 1px color-mix(in srgb, var(--edge) 40%, transparent); border-radius: 9px; background: color-mix(in srgb, var(--edge) 7%, transparent); font-size: 13.5px; }
  .slipway-plan > span :deep(.v-icon) { color: var(--edge); }
  .slipway-plan--pages { flex-flow: row wrap; justify-content: center; }
  .slipway-plan--pages > span { padding: 8px 12px; }

  /* the form and the site it makes */
  .slipway-form-wrap { display: flex; flex: 1; justify-content: center; min-height: 0; padding: 18px 16px; overflow: auto; }
  .slipway-form { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 420px); gap: 22px; align-items: start; width: min(1000px, 100%); }
  .slipway-card {
    --edge: var(--entry-muted);
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 16px;
    padding: 22px;
    border: solid 1px color-mix(in srgb, var(--edge) 75%, transparent);
    border-radius: 18px;
    background:
      linear-gradient(180deg, color-mix(in srgb, var(--edge) 14%, transparent), transparent 50%),
      color-mix(in srgb, var(--entry-glass) 26%, transparent);
    box-shadow: 0 0 18px color-mix(in srgb, var(--edge) 32%, transparent), inset 0 0 22px color-mix(in srgb, var(--edge) 12%, transparent);
  }
  .slipway-card :deep(.sve-field__label) { color: var(--entry-ink); font-size: 14px; font-weight: 500; }
  .slipway-card :deep(.sve-field__hint) { color: var(--entry-line); }
  .slipway-field { display: flex; flex-direction: column; gap: 8px; }
  .slipway-field b { font-size: 14px; font-weight: 500; }
  .slipway-field em { color: var(--entry-line); font-size: 12px; font-style: normal; }
  .slipway-two { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
  .slipway-chips { display: flex; flex-wrap: wrap; gap: 8px; }
  .slipway-chip, .slipway-look, .slipway-pal {
    border: solid 1px color-mix(in srgb, var(--entry-line) 70%, transparent);
    background: transparent;
    color: var(--entry-muted);
    font: inherit;
    cursor: pointer;
  }
  .slipway-chip { padding: 7px 14px; border-radius: 999px; font-size: 14px; }
  .slipway-chip small { margin-left: 4px; color: var(--edge); }
  .slipway-chip--on, .slipway-look--on, .slipway-pal--on {
    border-color: var(--edge);
    background: color-mix(in srgb, var(--edge) 20%, transparent);
    box-shadow: 0 0 12px color-mix(in srgb, var(--edge) 40%, transparent);
    color: var(--entry-ink);
  }
  .slipway-looks { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; }
  .slipway-look { display: flex; flex-direction: column; gap: 4px; padding: 12px; border-radius: 14px; text-align: left; }
  .slipway-look__name { color: var(--entry-ink); font-size: 16px; font-weight: 600; }
  .slipway-look__about { font-size: 12px; line-height: 1.3; }
  .slipway-pals { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
  .slipway-pal { display: flex; flex-direction: column; gap: 6px; padding: 12px; border-radius: 14px; text-align: left; }
  .slipway-pal--on { border-color: var(--edge); }
  .slipway-pal__swatches { display: flex; gap: 4px; }
  .slipway-pal__swatches i { flex: 1; height: 18px; border-radius: 5px; box-shadow: 0 0 0 1px color-mix(in srgb, var(--entry-ink) 14%, transparent); }
  .slipway-pal__name { color: var(--entry-ink); font-size: 15px; font-weight: 600; }
  .slipway-pal__for { font-size: 12px; line-height: 1.3; }
  .slipway-logo { display: flex; align-items: center; gap: 14px; padding: 14px; border: dashed 1px var(--entry-line); border-radius: 14px; color: var(--entry-muted); font-size: 14px; cursor: pointer; }
  .slipway-logo :deep(.v-icon) { color: var(--edge); font-size: 30px; }
  .slipway-logo img { width: 48px; height: 48px; object-fit: contain; }
  .slipway-logo input { display: none; }
  .slipway-sum { display: grid; grid-template-columns: auto 1fr; gap: 8px 16px; margin: 0; font-size: 14.5px; }
  .slipway-sum dt { color: var(--entry-muted); }
  .slipway-sum dd { margin: 0; }
  .slipway-note { margin: 0; color: var(--entry-muted); font-size: 14px; line-height: 1.5; }
  .slipway-preview { position: sticky; top: 0; display: flex; flex-direction: column; align-items: center; gap: 10px; }
  .slipway-preview__label { align-self: flex-start; color: var(--entry-muted); font-size: 12px; letter-spacing: .08em; text-transform: uppercase; }
  .slipway-nav { position: relative; z-index: 2; display: flex; justify-content: center; gap: 12px; padding: 12px 16px 20px; }

  @media (max-width: 900px) {
    .slipway-looks { grid-template-columns: 1fr 1fr; }
  }
  @media (max-width: 760px) {
    .slipway-form { grid-template-columns: minmax(0, 1fr); }
    .slipway-preview { position: static; order: -1; }
    .slipway-step > span { display: none; }
    .slipway-step--on > span { display: inline; }
    .slipway-steps__line { width: 10px; }
  }
  @media (max-width: 600px) {
    .slipway-ask h2 { font-size: 21px; }
    .slipway-card { padding: 16px; }
    .slipway-pals { grid-template-columns: 1fr 1fr; }
    .slipway-nav :deep(.sve-btn) { flex: 1; }
  }
</style>
