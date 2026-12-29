<script setup lang="ts">
  import type { ShipSummary } from '@/services/ships'
  import { computed } from 'vue'
  import { sitePalette } from '@/configs/neon-palette'
  import { resolveSiteStyle } from '@/configs/site-style'
  import { useAjaxStore } from '@/stores/ajax'

  // A ship's site in small: its menu bar, its banner with the name and the
  // line under it, a row of cards - in the ship's own colours (its palette,
  // the ready palette over it, «Неон» or a day style). What a ship's panel
  // shows on the Верф's door, and the Стапель while it is being filled in.
  const props = defineProps<{
    summary: ShipSummary
    name: string
    about?: string | null
    icon: string
    cta?: string
    big?: boolean
  }>()

  const ajaxStore = useAjaxStore()
  const neon = computed(() => resolveSiteStyle(props.summary.siteStyle) === 'neon')
  const colors = computed(() => {
    const p = sitePalette(props.summary.palette ?? {}, { siteStyle: props.summary.siteStyle, readyPalette: props.summary.readyPalette })
    const pick = (...keys: string[]) => keys.map(key => p[key]).find(Boolean) ?? '#888888'
    return {
      '--m-bg': pick('homefone', 'main-background', 'white'),
      '--m-bg2': neon.value ? pick('main-background', 'homefone') : pick('light-grey-2', 'light-grey-1', 'white'),
      '--m-text': pick('black'),
      '--m-head': neon.value ? pick('black') : pick('primary'),
      '--m-muted': pick('dark-grey', 'grey'),
      '--m-primary': pick('primary'),
      '--m-on-primary': neon.value ? pick('homefone') : pick('white'),
      '--m-secondary': pick('secondary'),
      '--m-glow': neon.value ? pick('blue', 'primary') : 'transparent',
    }
  })
  const logo = computed(() => (props.summary.logo ? ajaxStore.getImageURL(props.summary.logo) : ''))
</script>

<template>
  <span :class="['ship-mini', { 'ship-mini--big': big, 'ship-mini--neon': neon }]" :style="colors">
    <span class="ship-mini__bar">
      <img v-if="logo" alt="" :src="logo">
      <v-icon v-else :icon="icon" />
      <b>{{ name }}</b>
      <i /><i /><i />
    </span>
    <span class="ship-mini__hero">
      <strong>{{ name }}</strong>
      <small v-if="about">{{ about }}</small>
      <em v-if="cta">{{ cta }}</em>
    </span>
    <span class="ship-mini__cards"><i /><i /><i /></span>
  </span>
</template>

<style scoped>
.ship-mini {
  display: flex;
  flex-direction: column;
  gap: 7px;
  width: 100%;
  max-width: 290px;
  aspect-ratio: 16 / 11;
  padding: 9px;
  overflow: hidden;
  border-radius: 12px;
  background: var(--m-bg);
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--m-primary) 35%, transparent);
  color: var(--m-text);
  text-align: left;
}
.ship-mini__bar { display: flex; align-items: center; gap: 6px; font-size: 10px; }
.ship-mini__bar :deep(.v-icon) { color: var(--m-primary); font-size: 14px; }
.ship-mini__bar img { width: 16px; height: 16px; object-fit: contain; }
.ship-mini__bar b { max-width: 45%; overflow: hidden; font-weight: 600; text-overflow: ellipsis; white-space: nowrap; }
.ship-mini__bar i { width: 18px; height: 4px; border-radius: 2px; background: color-mix(in srgb, var(--m-muted) 60%, transparent); }
.ship-mini__bar i:first-of-type { margin-left: auto; }
.ship-mini__hero {
  display: flex;
  flex: 1;
  flex-direction: column;
  justify-content: center;
  gap: 5px;
  min-height: 0;
  padding: 8px 10px;
  border-radius: 9px;
  background: var(--m-bg2);
}
.ship-mini__hero strong { overflow: hidden; color: var(--m-head); font-size: 15px; font-weight: 600; line-height: 1.1; text-overflow: ellipsis; white-space: nowrap; }
.ship-mini__hero small { display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; color: var(--m-muted); font-size: 9.5px; line-height: 1.3; -webkit-line-clamp: 2; }
.ship-mini__hero em { align-self: flex-start; padding: 3px 9px; border-radius: 999px; background: var(--m-primary); color: var(--m-on-primary); font-size: 9px; font-style: normal; font-weight: 600; }
.ship-mini__cards { display: flex; gap: 6px; }
.ship-mini__cards i { flex: 1; height: 22px; border: solid 1px color-mix(in srgb, var(--m-secondary) 40%, transparent); border-radius: 6px; background: var(--m-bg2); }
.ship-mini--neon .ship-mini__hero strong { text-shadow: 0 0 10px var(--m-glow); }
.ship-mini--neon .ship-mini__hero em { box-shadow: 0 0 10px var(--m-primary); }
.ship-mini--neon .ship-mini__cards i { box-shadow: 0 0 8px color-mix(in srgb, var(--m-secondary) 45%, transparent); }
.ship-mini--big { max-width: 420px; gap: 10px; padding: 14px; border-radius: 16px; }
.ship-mini--big .ship-mini__bar { font-size: 13px; }
.ship-mini--big .ship-mini__bar :deep(.v-icon) { font-size: 18px; }
.ship-mini--big .ship-mini__bar img { width: 22px; height: 22px; }
.ship-mini--big .ship-mini__hero { gap: 8px; padding: 16px; }
.ship-mini--big .ship-mini__hero strong { font-size: 26px; white-space: normal; }
.ship-mini--big .ship-mini__hero small { font-size: 13px; }
.ship-mini--big .ship-mini__hero em { padding: 5px 14px; font-size: 12px; }
.ship-mini--big .ship-mini__cards i { height: 38px; }
@media (max-width: 600px) {
  .ship-mini--big { max-width: 260px; padding: 10px; }
  .ship-mini--big .ship-mini__hero strong { font-size: 19px; }
  .ship-mini--big .ship-mini__hero small { font-size: 11px; }
  .ship-mini--big .ship-mini__cards i { height: 24px; }
}
</style>
