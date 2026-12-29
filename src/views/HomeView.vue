<script lang="ts" setup>
  import type { ShipColors, ShipDeck } from '@/components/verf-entry/ship-scene'
  import type { EditorSection } from '@/configs/editor-roles'
  import { SveButton, SveMenu, SveMenuItem, SveMenuLabel, SveSegmented, SveTopBar } from '@sve/editor-ui'
  import { computed, onMounted, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { useRoute, useRouter } from 'vue-router'
  import { BUSINESS_SECTION_GROUPS, BUSINESS_SECTIONS } from '@/businesses'
  import VerfShip from '@/components/verf-entry/VerfShip.vue'
  import { EDITOR_ROLES, EDITOR_SECTION_GROUPS, EDITOR_SECTIONS, sectionsForRole } from '@/configs/editor-roles'
  import { NEON_PALETTE } from '@/configs/neon-palette'
  import { decksOf, VERF_DECKS } from '@/configs/verf-decks'
  import { useCommonStore } from '@/stores/common'
  import { useInboxStore } from '@/stores/inbox'
  import { useUsersStore } from '@/stores/users'
  import { activeShip } from '@/utils/active-ship'
  import { lastEditedPage } from '@/utils/last-edited-page'

  // The start screen: who you work as (the role, switched right here), the
  // page you were last editing, and the editor's sections - grouped into
  // what is on the site, how it looks and how it is set up, each with a
  // line about what is in it. The sections and their groups live in
  // configs/editor-roles.ts, next to the roles that filter them.
  //
  // Two ways to show them. «Схема» - the ship in section (VerfShip.vue,
  // configs/verf-decks.ts): a deck per kind of work, the daily one on top,
  // the technical below; a deck slides out and its sections stand on the
  // right as glass doors. «Список» - the plain tiles, for whoever knows
  // where they are going: the developer's and the designer's default.
  const commonStore = useCommonStore()
  // Does this deployment keep the roles on the server? Until the answer is
  // in, neither the sections nor a sign-in are shown - the screen does not
  // yet know which of the two it is. See stores/users.ts.
  const users = useUsersStore()
  onMounted(() => {
    void users.start()
  })

  // the editor's sections, then each business's under its name
  const sections = computed(() => sectionsForRole(commonStore.role, [...EDITOR_SECTIONS, ...BUSINESS_SECTIONS]))
  const groups = computed(() => {
    const allowed = sections.value
    return [...EDITOR_SECTION_GROUPS, ...BUSINESS_SECTION_GROUPS]
      .map(group => ({ ...group, sections: allowed.filter(section => section.group === group.key) }))
      .filter(group => group.sections.length > 0)
  })

  const role = computed(() => commonStore.roleConfig)
  const lastPage = lastEditedPage()
  const { t } = useI18n()

  const sectionTitle = (section: EditorSection) => (section.title ? t(section.title) : t(`home.sections.${section.key}.title`))
  const sectionAbout = (section: EditorSection) => (section.description ? t(section.description) : t(`home.sections.${section.key}.description`))

  // --- «Схема» or «Список»: remembered per role, in this browser
  type HomeLayout = 'scheme' | 'list'
  const VIEW_KEY = 'verf-home-view'
  function storedViews (): Record<string, HomeLayout> {
    try {
      return JSON.parse(localStorage.getItem(VIEW_KEY) ?? '{}') as Record<string, HomeLayout>
    } catch {
      return {}
    }
  }
  const views = ref(storedViews())
  const view = computed<HomeLayout>({
    get: () => views.value[commonStore.role] ?? (['developer', 'designer'].includes(commonStore.role) ? 'list' : 'scheme'),
    set: value => {
      views.value = { ...views.value, [commonStore.role]: value }
      try {
        localStorage.setItem(VIEW_KEY, JSON.stringify(views.value))
      } catch {
        // storage blocked: the choice lasts for the page
      }
    },
  })
  const VIEW_OPTIONS = computed(() => [
    { value: 'scheme', label: t('home.entry.scheme') },
    { value: 'list', label: t('home.entry.list') },
  ])

  // --- the ship: its decks with the role's sections on them
  const decks = computed(() => decksOf(sections.value))
  // its lights: the «Неон» palette, whatever the site wears
  const lightOf = (key: string) => NEON_PALETTE[key] ?? NEON_PALETTE.blue!
  const shipDecks = computed<ShipDeck[]>(() => decks.value.map(({ deck, sections: doors }) => ({
    x: deck.x,
    color: lightOf(deck.color),
    bridge: deck.bridge,
    label: t(`home.entry.deck.${deck.id}.title`),
    rooms: doors.map(section => sectionTitle(section)),
    allowed: doors.length > 0,
  })))
  const SHIP_COLORS: ShipColors = {
    hull: lightOf('dark-grey'),
    fill: lightOf('primary'),
    sea: lightOf('blue'),
    ink: lightOf('black'),
    halo: lightOf('homefone'),
    line: lightOf('grey'),
  }
  const sceneStyle = {
    '--entry-deep': lightOf('homefone'),
    '--entry-bg': lightOf('main-background'),
    '--entry-ink': lightOf('black'),
    '--entry-muted': lightOf('dark-grey'),
    '--entry-line': lightOf('grey'),
    '--entry-glass': lightOf('secondary'),
  }

  // The chosen deck is in the address (?deck=chart): back from a section,
  // the same deck is open.
  const route = useRoute()
  const router = useRouter()
  const selected = computed<number | null>(() => {
    const index = VERF_DECKS.findIndex(deck => deck.id === route.query.deck)
    return index !== -1 && (decks.value[index]?.sections.length ?? 0) > 0 ? index : null
  })
  function selectDeck (index: number | null) {
    if (index !== null && (decks.value[index]?.sections.length ?? 0) === 0) {
      return
    }
    const query = { ...route.query }
    if (index === null) {
      delete query.deck
    } else {
      query.deck = VERF_DECKS[index]!.id
    }
    void router.replace({ query })
  }
  const openDeck = computed(() => (selected.value === null ? null : decks.value[selected.value]!))
  // the side list, top deck first
  const decksTopDown = computed(() => decks.value.map((item, index) => ({ ...item, index })).toReversed())

  // Grows from the blueprint once a session; after that it stands built.
  const BUILT_KEY = 'verf-ship-built'
  const built = (() => {
    try {
      return sessionStorage.getItem(BUILT_KEY) === '1'
    } catch {
      return false
    }
  })()
  onMounted(() => {
    try {
      sessionStorage.setItem(BUILT_KEY, '1')
    } catch {
      // storage blocked: it grows every time
    }
  })

  // The visitors' messages still waiting for an answer - only once the
  // inbox has been read (the start screen does not ask anyone to sign in
  // to the messages just to count them).
  const inbox = useInboxStore()
  const waiting = computed(() => (inbox.loaded ? inbox.waitingCount : 0))
  const deckWaiting = (sectionKeys: EditorSection[]) => (sectionKeys.some(section => section.key === 'messages') ? waiting.value : 0)

  watch(() => commonStore.role, () => {
    // a role without the open deck: back to the whole ship
    if (route.query.deck && selected.value === null) {
      selectDeck(null)
    }
  })

  const board = computed(() => !users.needsSignIn && !commonStore.roleless)
  const scene = computed(() => board.value && view.value === 'scheme')

</script>

<template>
  <v-app>
    <v-main>
      <!-- The same top bar as every other screen, the editor's language and
        colour scheme on it (EditorLocaleMenu, SveLookMenu). -->
      <SveTopBar :title="activeShip().name || 'Pagewright'" />

      <div :class="['sve-ui home', { 'home--scene': scene }]" :style="scene ? sceneStyle : undefined">
        <header class="home__intro">
          <h1 class="home__greeting">{{ t('home.greeting') }}</h1>
          <!-- The role decides which sections are here. Switched in place:
            it used to be a bar along the bottom that nothing pointed to. -->
          <!-- Nobody is signed in yet on a deployment that signs people in:
            there is no role to show, and offering to switch one would be a
            promise of access that the sign-in has not granted. -->
          <div v-if="!users.needsSignIn" class="home__role">
            <span>{{ t('home.workingAs') }}</span>
            <!-- A role the SERVER gave cannot be switched here: every
              section it would open is refused at the API anyway, so the
              switcher would only promise access that does not exist. -->
            <span v-if="commonStore.roleLocked" class="home__role-given">
              <i :class="['sve-icon mdi', role.icon]" />
              {{ t(`home.roles.${role.value}.title`) }}
              <span class="home__role-source">{{ t('home.roleFromServer') }}</span>
            </span>
            <SveMenu v-else location="bottom start" :min-width="320">
              <template #activator="{ props: activator }">
                <SveButton :icon="role.icon" icon-end="mdi-chevron-down" size="sm" v-bind="activator">
                  {{ t(`home.roles.${role.value}.title`) }}
                </SveButton>
              </template>
              <SveMenuLabel>{{ t('home.roleMenu') }}</SveMenuLabel>
              <SveMenuItem
                v-for="item of EDITOR_ROLES"
                :key="item.value"
                :icon="item.value === role.value ? 'mdi-check' : item.icon"
                @click="commonStore.setRole(item.value)"
              >
                <span class="home__role-option">
                  <span class="home__role-title">{{ t(`home.roles.${item.value}.title`) }}</span>
                  <span class="home__role-hint">{{ t(`home.roles.${item.value}.hint`) }}</span>
                </span>
              </SveMenuItem>
            </SveMenu>
          </div>
          <p v-if="!commonStore.roleless && !users.needsSignIn" class="home__hint">{{ t(`home.roles.${role.value}.hint`) }}</p>
          <SveButton
            v-if="lastPage && !users.needsSignIn && !commonStore.roleless"
            class="home__resume"
            icon="mdi-pencil-outline"
            :to="`/editor/${lastPage}`"
            variant="primary"
          >
            {{ t('home.resume', { page: lastPage }) }}
          </SveButton>
          <SveSegmented
            v-if="board"
            v-model="view"
            :aria-label="t('home.entry.view')"
            class="home__view"
            :options="VIEW_OPTIONS"
          />
        </header>

        <!-- «Схема»: the ship, its decks on the right; a deck open - its doors -->
        <div v-if="scene" class="home__board">
          <div class="home__stage">
            <VerfShip
              :built="built"
              :colors="SHIP_COLORS"
              :decks="shipDecks"
              :label="t('home.entry.shipLabel')"
              :selected="selected"
              @select="selectDeck"
            />
            <p :class="['home__stage-hint', { 'home__stage-hint--gone': selected !== null }]">{{ t('home.entry.hint') }}</p>
          </div>
          <aside class="home__side">
            <template v-if="openDeck">
              <button
                :aria-label="t('home.entry.close')"
                class="home__glass home__deck home__deck--on"
                :style="{ '--edge': lightOf(openDeck.deck.color) }"
                type="button"
                @click="selectDeck(null)"
              >
                <span class="home__deck-icon"><i :class="['sve-icon mdi', openDeck.deck.icon]" /></span>
                <span class="home__deck-text">
                  <span class="home__deck-name">{{ t(`home.entry.deck.${openDeck.deck.id}.title`) }}</span>
                  <span class="home__deck-who">{{ t(`home.entry.deck.${openDeck.deck.id}.who`) }}</span>
                </span>
                <i class="sve-icon mdi mdi-close home__deck-end" />
              </button>
              <h2 class="home__side-head">{{ t('home.entry.doors') }}</h2>
              <div class="home__doors">
                <RouterLink
                  v-for="section of openDeck.sections"
                  :key="section.key"
                  class="home__glass home__door"
                  :style="{ '--edge': lightOf(openDeck.deck.color) }"
                  :to="section.to"
                >
                  <i :class="['sve-icon mdi home__door-icon', section.icon]" />
                  <span class="home__door-name">{{ sectionTitle(section) }}</span>
                  <span class="home__door-about">{{ sectionAbout(section) }}</span>
                  <span
                    v-if="section.key === 'messages' && waiting > 0"
                    :aria-label="t('home.entry.waiting', { count: waiting })"
                    class="home__count home__door-count"
                  >{{ waiting }}</span>
                </RouterLink>
              </div>
            </template>
            <template v-else>
              <h2 class="home__side-head">{{ t('home.entry.decks') }}</h2>
              <button
                v-for="item of decksTopDown"
                :key="item.deck.id"
                :class="['home__glass home__deck', { 'home__deck--locked': item.sections.length === 0 }]"
                :disabled="item.sections.length === 0"
                :style="{ '--edge': lightOf(item.deck.color) }"
                type="button"
                @click="selectDeck(item.index)"
              >
                <span class="home__deck-icon"><i :class="['sve-icon mdi', item.deck.icon]" /></span>
                <span class="home__deck-text">
                  <span class="home__deck-name">{{ t(`home.entry.deck.${item.deck.id}.title`) }}</span>
                  <span class="home__deck-who">{{ item.sections.length === 0 ? t('home.entry.locked') : t(`home.entry.deck.${item.deck.id}.who`) }}</span>
                </span>
                <i v-if="item.sections.length === 0" class="sve-icon mdi mdi-lock-outline home__deck-end" />
                <span
                  v-else-if="deckWaiting(item.sections) > 0"
                  :aria-label="t('home.entry.waiting', { count: waiting })"
                  class="home__count"
                >{{ waiting }}</span>
              </button>
            </template>
          </aside>
        </div>

        <!-- Signed out on a deployment that signs people in: there is
          nothing to show until we know who this is. -->
        <section v-if="users.needsSignIn" class="home__gate">
          <i class="sve-icon mdi mdi-shield-account-outline home__gate-icon" />
          <h2 class="home__gate-title">{{ t('home.signInTitle') }}</h2>
          <p>{{ t('home.signInText') }}</p>
          <SveButton icon="mdi-google" variant="primary" @click="users.signIn()">
            {{ t('home.signInGoogle') }}
          </SveButton>
        </section>

        <!-- Signed in, no role given yet. An empty board would read as a
          broken editor, so it says what is being waited for. -->
        <section v-else-if="commonStore.roleless && users.user" class="home__gate">
          <i class="sve-icon mdi mdi-account-clock-outline home__gate-icon" />
          <h2 class="home__gate-title">{{ t('home.norole.title') }}</h2>
          <p>{{ t('home.norole.text', { email: users.user.email }) }}</p>
        </section>

        <section v-for="group of (board && !scene ? groups : [])" :key="group.key" class="home__group">
          <h2 class="home__group-title">{{ group.title ? t(group.title) : t(`home.groups.${group.key}`) }}</h2>
          <div class="home__grid">
            <RouterLink
              v-for="section of group.sections"
              :key="section.key"
              class="home__tile"
              :to="section.to"
            >
              <span class="home__tile-icon"><i :class="['sve-icon mdi', section.icon]" /></span>
              <span class="home__tile-text">
                <span class="home__tile-title">{{ section.title ? t(section.title) : t(`home.sections.${section.key}.title`) }}</span>
                <span class="home__tile-description">{{ section.description ? t(section.description) : t(`home.sections.${section.key}.description`) }}</span>
              </span>
              <i class="sve-icon mdi mdi-arrow-right home__tile-arrow" />
            </RouterLink>
          </div>
        </section>
      </div>
    </v-main>
  </v-app>
</template>

<style scoped>
.home {
  display: flex;
  flex-direction: column;
  gap: 36px;
  max-width: 1080px;
  margin-inline: auto;
  padding: clamp(28px, 6vw, 64px) clamp(16px, 5vw, 48px) 64px;
  color: var(--sve-text);
}

.home__intro { display: flex; flex-direction: column; align-items: flex-start; gap: 12px; }
.home__greeting {
  margin: 0;
  font-size: clamp(26px, 4vw, 36px);
  font-weight: 700;
  letter-spacing: -0.01em;
  line-height: 1.15;
}
.home__role { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; color: var(--sve-text-muted); font-size: 15px; }
.home__hint { max-width: 640px; margin: 0; color: var(--sve-text-subtle); font-size: 14px; line-height: 1.5; }
.home__resume { margin-top: 8px; }
.home__role-given { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 6px; color: var(--sve-text); font-weight: 600; }
.home__role-source { color: var(--sve-text-subtle); font-size: 13px; font-weight: 400; }

.home__gate {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  max-width: 520px;
  margin: clamp(8px, 4vh, 40px) auto 0;
  color: var(--sve-text-muted);
  text-align: center;
  line-height: 1.5;
}
.home__gate p { margin: 0; }
.home__gate-icon { color: var(--sve-text-subtle); font-size: 44px; }
.home__gate-title { margin: 0; color: var(--sve-text); font-size: 20px; font-weight: 700; }

.home__role-option { display: flex; flex-direction: column; gap: 2px; padding: 2px 0; white-space: normal; }
.home__role-title { font-weight: 600; }
.home__role-hint { color: var(--sve-text-subtle); font-size: 12px; line-height: 1.4; }

.home__group-title {
  margin: 0 0 12px;
  color: var(--sve-text-subtle);
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}
.home__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 300px), 1fr));
  gap: 12px;
}
.home__tile {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 16px;
  border: solid 1px var(--sve-border);
  border-radius: var(--sve-radius-lg);
  background: var(--sve-surface);
  color: var(--sve-text);
  text-decoration: none;
  transition: border-color 0.12s ease, box-shadow 0.12s ease, transform 0.12s ease;
}
.home__tile:hover,
.home__tile:focus-visible {
  outline: none;
  border-color: var(--sve-primary);
  box-shadow: var(--sve-shadow-md);
  transform: translateY(-1px);
}
.home__tile-icon {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  border-radius: var(--sve-radius-md);
  background: var(--sve-primary-soft);
  color: var(--sve-primary);
  font-size: 22px;
}
.home__tile-text { display: flex; flex: 1 1 auto; flex-direction: column; gap: 2px; min-width: 0; }
.home__tile-title { font-size: 15px; font-weight: 600; }
.home__tile-description { color: var(--sve-text-muted); font-size: 13px; line-height: 1.4; }
.home__tile-arrow { color: var(--sve-text-subtle); font-size: 18px; opacity: 0; transition: opacity 0.12s ease; }
.home__tile:hover .home__tile-arrow { opacity: 1; color: var(--sve-primary); }
/* --- «Схема»: the harbour at night, its own lights (the «Неон» palette) --- */
.home--scene {
  max-width: none;
  min-height: calc(100dvh - var(--sve-topbar-height, 56px));
  padding-inline: clamp(16px, 4vw, 40px);
  background: radial-gradient(120% 90% at 50% 0%, var(--entry-bg) 0%, var(--entry-deep) 72%);
  color: var(--entry-ink);
}
.home--scene .home__intro,
.home--scene .home__board { width: 100%; max-width: 1360px; margin-inline: auto; }
.home--scene .home__intro { flex-flow: row wrap; align-items: center; column-gap: 20px; }
.home--scene .home__greeting { flex: 1 1 100%; }
.home--scene .home__role,
.home--scene .home__hint { color: var(--entry-muted); }
.home--scene .home__role-given { color: var(--entry-ink); }
.home--scene .home__hint { flex: 1 1 100%; }
.home--scene .home__resume { margin-top: 0; }
.home__view { margin-left: auto; }

.home__board {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(300px, 400px);
  gap: clamp(16px, 3vw, 32px);
  align-items: start;
}
.home__stage { position: relative; }
.home__stage-hint {
  width: fit-content;
  margin: 4px auto 0;
  padding: 6px 14px;
  border: solid 1px color-mix(in srgb, var(--entry-line) 40%, transparent);
  border-radius: 999px;
  background: color-mix(in srgb, var(--entry-glass) 40%, transparent);
  color: var(--entry-muted);
  font-size: 14px;
  transition: opacity 0.4s ease;
}
.home__stage-hint--gone { opacity: 0; }
.home__side { display: flex; flex-direction: column; gap: 12px; }
.home__side-head {
  margin: 4px 2px 0;
  color: var(--entry-muted);
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

/* a glass panel with a lit edge: the one look of the decks and the doors */
.home__glass {
  --edge: var(--entry-muted);
  position: relative;
  border: solid 1px color-mix(in srgb, var(--edge) 70%, transparent);
  border-radius: 16px;
  background:
    linear-gradient(180deg, color-mix(in srgb, var(--edge) 10%, transparent), transparent 46%),
    color-mix(in srgb, var(--entry-glass) 22%, transparent);
  box-shadow:
    0 0 14px color-mix(in srgb, var(--edge) 28%, transparent),
    inset 0 0 18px color-mix(in srgb, var(--edge) 10%, transparent);
  backdrop-filter: blur(10px);
  color: var(--entry-ink);
  font: inherit;
  text-align: left;
  text-decoration: none;
  cursor: pointer;
  transition: box-shadow 0.25s ease, transform 0.25s ease, border-color 0.25s ease;
}
.home__glass::before {
  position: absolute;
  top: -1px;
  right: 14px;
  left: 14px;
  height: 1px;
  background: linear-gradient(90deg, transparent, var(--edge), transparent);
  content: '';
}
.home__glass:hover,
.home__glass:focus-visible {
  outline: none;
  border-color: var(--edge);
  box-shadow:
    0 0 22px color-mix(in srgb, var(--edge) 50%, transparent),
    0 0 2px var(--edge),
    inset 0 0 26px color-mix(in srgb, var(--edge) 18%, transparent);
  transform: translateY(-2px);
}
.home__glass:disabled { cursor: not-allowed; filter: saturate(0.4); opacity: 0.42; transform: none; }

.home__deck { display: grid; grid-template-columns: 40px 1fr auto; align-items: center; gap: 12px; padding: 12px 14px; }
.home__deck-icon {
  display: grid;
  width: 40px;
  height: 40px;
  border-radius: 12px;
  background: color-mix(in srgb, var(--edge) 12%, transparent);
  box-shadow: 0 0 12px color-mix(in srgb, var(--edge) 30%, transparent);
  color: var(--edge);
  font-size: 22px;
  place-items: center;
}
.home__deck-text { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.home__deck-name { font-size: 16px; font-weight: 600; }
.home__deck-who { color: var(--entry-muted); font-size: 13px; }
.home__deck-end { color: var(--entry-muted); font-size: 18px; }
.home__deck--on {
  border-color: var(--edge);
  box-shadow: 0 0 26px color-mix(in srgb, var(--edge) 55%, transparent), inset 0 0 30px color-mix(in srgb, var(--edge) 16%, transparent);
}
.home__count {
  padding: 3px 9px;
  border-radius: 999px;
  background: var(--edge);
  box-shadow: 0 0 10px var(--edge);
  color: var(--entry-deep);
  font-size: 12px;
  font-weight: 700;
}
.home__doors { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.home__door { display: flex; flex-direction: column; gap: 6px; min-height: 112px; padding: 14px; }
.home__door-icon { color: var(--edge); filter: drop-shadow(0 0 6px var(--edge)); font-size: 26px; }
.home__door-name { font-size: 15px; font-weight: 600; line-height: 1.2; }
.home__door-about { color: var(--entry-muted); font-size: 12.5px; line-height: 1.35; }
.home__door-count { position: absolute; top: 10px; right: 10px; }

@media (max-width: 960px) {
  .home__board { grid-template-columns: 1fr; }
}
@media (max-width: 420px) {
  .home__doors { gap: 8px; }
  .home__door { min-height: 104px; padding: 12px; }
}
@media (prefers-reduced-motion: reduce) {
  .home__glass,
  .home__stage-hint { transition: none; }
  .home__glass:hover,
  .home__glass:focus-visible { transform: none; }
}
</style>
