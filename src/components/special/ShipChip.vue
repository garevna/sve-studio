<script setup lang="ts">
  import { computed } from 'vue'
  import { shipTemplate } from '@/configs/ship-templates'
  import { t } from '@/i18n'
  import { activeShip, onOwnShip } from '@/utils/active-ship'

  // On every top bar of the Верф: the ship this tab works on - its name, its
  // type - so it is never in doubt whose site is being changed. Touched, it
  // opens the Верф's door (ShipsView.vue), turned to this ship: the way to
  // another one.
  const ship = activeShip()
  const template = computed(() => shipTemplate(ship.template))
  const name = computed(() => ship.name || 'Pagewright')
  const kind = computed(() => (onOwnShip() ? t('ships.own.kind') : t(`ships.types.${ship.template}.name`)))
  const icon = computed(() => (onOwnShip() ? 'mdi-ship-wheel' : (template.value?.icon ?? 'mdi-ferry')))
</script>

<template>
  <RouterLink
    :aria-label="t('ships.chip', { name })"
    :class="['ship-chip', { 'ship-chip--client': !onOwnShip() }]"
    :title="t('ships.chip', { name })"
    :to="`/ships?front=${ship.id}`"
  >
    <span class="ship-chip__icon"><i :class="['sve-icon', 'mdi', icon]" /></span>
    <span class="ship-chip__text">
      <small>{{ kind }}</small>
      <b>{{ name }}</b>
    </span>
    <i class="sve-icon mdi mdi-swap-horizontal ship-chip__swap" />
  </RouterLink>
</template>

<style scoped>
.ship-chip {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  max-width: 220px;
  margin-right: 4px;
  padding: 3px 10px 3px 3px;
  border: solid 1px color-mix(in srgb, var(--sve-primary) 55%, transparent);
  border-radius: 12px;
  background: color-mix(in srgb, var(--sve-primary) 10%, transparent);
  color: inherit;
  text-decoration: none;
}
.ship-chip:hover { background: var(--sve-topbar-hover); }
.ship-chip__icon {
  display: grid;
  flex: none;
  place-items: center;
  width: 30px;
  height: 30px;
  border-radius: 9px;
  background: var(--sve-primary);
  color: var(--sve-on-primary);
  font-size: 18px;
}
.ship-chip__text { display: flex; flex-direction: column; min-width: 0; line-height: 1.15; }
.ship-chip__text small { overflow: hidden; color: var(--sve-topbar-muted); font-size: 11px; text-overflow: ellipsis; white-space: nowrap; }
.ship-chip__text b { overflow: hidden; font-size: 13.5px; font-weight: 600; text-overflow: ellipsis; white-space: nowrap; }
.ship-chip__swap { color: var(--sve-topbar-muted); font-size: 16px; }
@media (max-width: 600px) {
  .ship-chip { padding-right: 3px; }
  .ship-chip__text, .ship-chip__swap { display: none; }
}
</style>
