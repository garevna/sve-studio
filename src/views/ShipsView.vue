<script setup lang="ts">
  import type { SphereColors, SpherePanel } from '@/components/verf-entry/sphere-scene'
  import type { ShipEntry } from '@/services/ships'
  import { SveButton, SveTextField, SveTopBar } from '@sve/editor-ui'
  import { computed, onMounted, ref } from 'vue'
  import { useRoute, useRouter } from 'vue-router'
  import ShipMiniSite from '@/components/verf-entry/ShipMiniSite.vue'
  import VerfSphere from '@/components/verf-entry/VerfSphere.vue'
  import { NEON_PALETTE } from '@/configs/neon-palette'
  import { shipTemplate } from '@/configs/ship-templates'
  import { i18n, t } from '@/i18n'
  import { boardShip, deleteShip, listShips, previewShip, renameShip, shipsAvailable } from '@/services/ships'
  import { useUiFeedbackStore } from '@/stores/ui-feedback'
  import { activeShip, OWN_SHIP } from '@/utils/active-ship'
  import { OWNER_SITE_URL } from '@/utils/owner-site'
  import { report } from '@/utils/report'

  // The Верф's door: the owner's published site, her own ship (Pagewright)
  // and every ship launched on the Стапель, each a glowing panel on the
  // sphere, and the way to the Стапель for a new one. The front ship's own
  // actions (look at its site, rename it, delete it) wait under the sphere.
  // Opened on a tab's first visit to "/" (router/routes.ts) and from the
  // ship's chip on every top bar (ShipChip.vue).
  const route = useRoute()
  const router = useRouter()
  const feedback = useUiFeedbackStore()

  const ships = ref<ShipEntry[]>([])
  const loading = ref(true)
  const busy = ref(false)
  const front = ref<string | null>(typeof route.query.front === 'string' ? route.query.front : null)
  const renaming = ref(false)
  const newName = ref('')
  const confirming = ref(false)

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

  const own = computed(() => ships.value.find(ship => ship.own) ?? null)
  const here = activeShip().id

  function iconOf (ship: ShipEntry) {
    return ship.own ? 'mdi-ship-wheel' : (shipTemplate(ship.template)?.icon ?? 'mdi-ferry')
  }
  function typeName (ship: ShipEntry) {
    return ship.own ? t('ships.own.kind') : t(`ships.types.${ship.template}.name`)
  }
  function edited (at: number | null) {
    if (!at) {
      return ''
    }
    const day = (value: number) => new Date(value).toDateString()
    if (day(at) === day(Date.now())) {
      return t('ships.state.today')
    }
    if (day(at) === day(Date.now() - 86_400_000)) {
      return t('ships.state.yesterday')
    }
    return new Date(at).toLocaleDateString(String(i18n.global.locale.value))
  }

  const panels = computed<SpherePanel[]>(() => [
    {
      id: 'site',
      icon: 'mdi-web',
      color: 'blue',
      title: t('ships.mySite.title'),
      about: t('ships.mySite.about'),
      state: t('ships.mySite.state'),
      stateIcon: 'mdi-check-circle-outline',
    },
    ...ships.value.map(ship => ({
      id: ship.id,
      icon: iconOf(ship),
      color: ship.own ? 'primary' : (shipTemplate(ship.template)?.color ?? 'special'),
      title: ship.name,
      about: ship.own ? t('ships.own.about') : (ship.about || t(`ships.types.${ship.template}.about`)),
      state: [ship.own ? t('ships.state.published') : t('ships.state.draft'), edited(ship.editedAt) && t('ships.state.edited', { when: edited(ship.editedAt) })].filter(Boolean).join(' · '),
      stateIcon: ship.own ? 'mdi-check-circle-outline' : 'mdi-progress-wrench',
      badge: ship.id === here ? t('ships.here') : undefined,
    })),
    ...(shipsAvailable()
      ? [{
        id: 'new',
        icon: 'mdi-plus',
        color: 'yellow',
        title: ships.value.some(ship => !ship.own) ? t('ships.new.title') : t('ships.new.first'),
        about: t('ships.new.about'),
        state: t('ships.new.state'),
        stateIcon: 'mdi-hammer-wrench',
      }]
      : []),
  ])
  const frontShip = computed(() => ships.value.find(ship => ship.id === front.value) ?? null)

  async function load () {
    try {
      const list = await listShips()
      ships.value = list.ships.length > 0 ? list.ships : [{ id: OWN_SHIP, own: true, template: null, name: 'Pagewright', about: null, createdAt: null, editedAt: null, summary: {} }]
      front.value ??= here
    } catch (error) {
      report('warn', 'ships', 'Could not list the ships', error)
      ships.value = [{ id: OWN_SHIP, own: true, template: null, name: 'Pagewright', about: null, createdAt: null, editedAt: null, summary: {} }]
      front.value ??= OWN_SHIP
    } finally {
      loading.value = false
    }
  }
  onMounted(load)

  function open (id: string) {
    if (busy.value) {
      return
    }
    if (id === 'site') {
      window.open(OWNER_SITE_URL, '_blank', 'noopener')
      return
    }
    if (id === 'new') {
      void router.push('/slipway')
      return
    }
    busy.value = true
    boardShip(id, '/').catch(error => {
      busy.value = false
      report('error', 'ships', 'Could not board the ship', error)
    })
  }

  async function preview () {
    const ship = frontShip.value
    if (!ship) {
      return
    }
    try {
      await previewShip(ship.id)
      // the browser's current ship is that one now: this tab follows
      if (ship.id !== here) {
        await boardShip(ship.id, `/ships?front=${ship.id}`)
      }
    } catch (error) {
      report('error', 'ships', 'Could not open the ship\'s site', error)
    }
  }

  function startRename () {
    newName.value = frontShip.value?.name ?? ''
    confirming.value = false
    renaming.value = true
  }
  async function saveName () {
    const ship = frontShip.value
    const name = newName.value.trim()
    if (!ship || !name) {
      return
    }
    try {
      const saved = await renameShip(ship.id, name)
      Object.assign(ship, { name: saved.name })
      renaming.value = false
    } catch (error) {
      report('error', 'ships', 'Could not rename the ship', error)
    }
  }
  async function remove () {
    const ship = frontShip.value
    if (!ship || ship.own) {
      return
    }
    busy.value = true
    try {
      await deleteShip(ship.id)
      confirming.value = false
      feedback.notify('success', t('ships.deleted', { name: ship.name }))
      // the ship this tab was on is gone: back to Pagewright, whole
      if (ship.id === here) {
        await boardShip(OWN_SHIP, '/ships')
        return
      }
      ships.value = ships.value.filter(item => item.id !== ship.id)
      front.value = 'new'
    } catch (error) {
      report('error', 'ships', 'Could not delete the ship', error)
    } finally {
      busy.value = false
    }
  }
  function frontChanged () {
    renaming.value = false
    confirming.value = false
  }
</script>

<template>
  <v-app>
    <v-main class="ships-main">
      <SveTopBar :subtitle="t('ships.subtitle')" :title="t('ships.title')" />
      <div class="sve-ui ships-scene" :style="sceneStyle">
        <v-progress-linear v-if="loading" color="primary" indeterminate />
        <VerfSphere
          v-else
          v-model:front="front"
          class="ships-scene__sphere"
          :colors="sphereColors"
          :label="t('ships.sphereLabel')"
          :light="light"
          :panels="panels"
          @open="open"
          @update:front="frontChanged"
        >
          <template #preview="{ panel }">
            <span v-if="panel.id === 'site' && own" class="ships-browser">
              <span class="ships-browser__url"><v-icon icon="mdi-lock" />{{ OWNER_SITE_URL.replace(/^https?:\/\//, '').replace(/\/$/, '') }}</span>
              <ShipMiniSite :icon="iconOf(own)" :name="own.summary.siteName || own.name" :summary="own.summary" />
            </span>
            <v-icon v-else-if="panel.id === 'new'" class="ships-anchor" icon="mdi-anchor" />
            <template v-else>
              <template v-for="ship in ships" :key="ship.id">
                <ShipMiniSite
                  v-if="ship.id === panel.id"
                  :about="ship.about"
                  :icon="iconOf(ship)"
                  :name="ship.summary.siteName || ship.name"
                  :summary="ship.summary"
                />
              </template>
            </template>
          </template>
        </VerfSphere>

        <!-- The front ship's own actions: quiet, under the sphere. -->
        <div v-if="frontShip" class="ships-acts">
          <template v-if="renaming">
            <SveTextField
              v-model="newName"
              class="ships-acts__name"
              :placeholder="t('ships.rename')"
              @keydown.enter="saveName"
              @keydown.esc="renaming = false"
            />
            <SveButton :disabled="!newName.trim()" variant="primary" @click="saveName">{{ t('common.save') }}</SveButton>
            <SveButton variant="ghost" @click="renaming = false">{{ t('common.cancel') }}</SveButton>
          </template>
          <template v-else-if="confirming">
            <span class="ships-acts__ask">{{ t('ships.deleteAsk', { name: frontShip.name }) }}</span>
            <SveButton variant="ghost" @click="confirming = false">{{ t('ships.keep') }}</SveButton>
            <SveButton :loading="busy" variant="danger" @click="remove">{{ t('ships.deleteForever') }}</SveButton>
          </template>
          <template v-else>
            <button class="ships-act" type="button" @click="preview"><v-icon icon="mdi-eye-outline" /><span>{{ frontShip.own ? t('ships.openSite') : t('ships.preview') }}</span></button>
            <template v-if="!frontShip.own">
              <button class="ships-act" type="button" @click="startRename"><v-icon icon="mdi-pencil-outline" /><span>{{ t('ships.rename') }}</span></button>
              <button class="ships-act ships-act--danger" type="button" @click="confirming = true"><v-icon icon="mdi-delete-outline" /><span>{{ t('ships.delete') }}</span></button>
            </template>
            <span class="ships-acts__type">{{ typeName(frontShip) }}</span>
          </template>
        </div>
      </div>
    </v-main>
  </v-app>
</template>

<style scoped>
  .ships-main { overflow: hidden; }
  .ships-scene {
    position: relative;
    height: calc(100dvh - var(--sve-topbar-height, 56px));
    background: radial-gradient(120% 90% at 50% 40%, var(--entry-bg) 0%, var(--entry-deep) 70%);
    color: var(--entry-ink);
  }
  .ships-scene__sphere { position: absolute; inset: 0 0 64px; }
  .ships-browser { display: flex; flex-direction: column; width: 100%; max-width: 290px; overflow: hidden; border: solid 1px color-mix(in srgb, var(--edge) 45%, transparent); border-radius: 12px; }
  .ships-browser__url { display: flex; align-items: center; gap: 6px; padding: 5px 9px; background: color-mix(in srgb, var(--entry-deep) 80%, transparent); color: var(--entry-muted); font-size: 11px; }
  .ships-browser__url :deep(.v-icon) { color: var(--edge); font-size: 13px; }
  .ships-browser :deep(.ship-mini) { max-width: none; border-radius: 0; box-shadow: none; }
  .ships-anchor { color: var(--edge); font-size: 92px; filter: drop-shadow(0 0 18px var(--edge)); }
  /* the front ship's actions: quiet grey (hover: lighter), one row */
  .ships-acts {
    position: absolute;
    right: 0;
    bottom: 14px;
    left: 0;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 6px 10px;
    padding: 0 16px;
  }
  .ships-act {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 6px 10px;
    border: 0;
    border-radius: 10px;
    background: transparent;
    color: var(--entry-line);
    font: inherit;
    font-size: 14px;
    cursor: pointer;
  }
  .ships-act:hover { background: color-mix(in srgb, var(--entry-glass) 40%, transparent); color: var(--entry-muted); }
  .ships-act--danger:hover { color: rgb(var(--v-theme-error)); }
  .ships-acts__type { color: var(--entry-line); font-size: 13px; }
  .ships-acts__ask { color: var(--entry-ink); font-size: 14px; }
  .ships-acts__name { width: min(280px, 100%); }
  @media (max-width: 600px) {
    .ships-act span { display: none; }
    .ships-acts__type { display: none; }
  }
</style>
