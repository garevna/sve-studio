<script setup lang="ts">
  import { storeToRefs } from 'pinia'
  import { computed } from 'vue'
  import { useCommonStore } from '../stores/common'
  import { DOCK_ORIGIN } from '../utils/site-source'
  import { sveRoot } from '../utils/sve-root'

  // Under the demo site's footer: this ship was built at Pagewright's Верф
  // (the demo), and Pagewright's own site is elsewhere - never changed by
  // what is done here. Not on the owner's own site (utils/published.ts).
  // Both ways out: back to the Верф that builds this ship, and to
  // Pagewright's own site.
  const OWNER_SITE_URL = 'https://pagewright.pp.ua/'
  // The Верф: the dock's address when the ship has one of its own
  // (demo.pagewright.pp.ua), else this address's root (dev, GitHub Pages).
  const VERF_URL = DOCK_ORIGIN ? `${DOCK_ORIGIN}/` : sveRoot()
  const WORDS = {
    uk: { note: 'Це демо: корабель, зібраний на Верфі Pagewright. Ваші зміни бачите лише ви.', back: 'Повернутися на Верф', link: 'Сайт Pagewright' },
    en: { note: 'This is a demo: a ship built at the Pagewright Pageyard. Only you see your changes.', back: 'Back to the Pageyard', link: 'Pagewright’s site' },
    de: { note: 'Das ist eine Demo: ein Schiff aus der Pagewright-Werft. Ihre Änderungen sehen nur Sie.', back: 'Zurück zur Werft', link: 'Pagewright-Website' },
  } as const
  const { locale } = storeToRefs(useCommonStore())
  const words = computed(() => WORDS[locale.value as keyof typeof WORDS] ?? WORDS.uk)
</script>

<template>
  <aside class="demo-ship-note">
    <span>{{ words.note }}</span>
    <a :href="VERF_URL" target="_top">← {{ words.back }}</a>
    <a :href="OWNER_SITE_URL" rel="noopener" target="_blank">{{ words.link }} →</a>
  </aside>
</template>

<style scoped>
.demo-ship-note {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 4px 12px;
  padding: 12px 16px;
  background: var(--light-grey-2);
  color: var(--dark-grey);
  font-size: 0.85rem;
  text-align: center;
}
.demo-ship-note a {
  color: var(--primary);
  font-weight: 600;
  text-decoration: none;
}
.demo-ship-note a:hover {
  text-decoration: underline;
}
/* on a phone the chat's round button sits over the note's right end */
@media (max-width: 600px) {
  .demo-ship-note {
    padding-right: 76px;
  }
}
</style>
