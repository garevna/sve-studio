<script setup lang="ts">
  import type { LocaleModel } from '../../types/common'

  import { storeToRefs } from 'pinia'
  import { computed, ref } from 'vue'
  import { dropdownVars } from '../../configs/menu-style'
  import { useCommonStore } from '../../stores/common'

  type LangModel = {
    id: LocaleModel
    prependAvatar: string
    title: string
  }

  const props = defineProps<{
    langs: LangModel[]
    current: LangModel
  }>()

  const opened = ref(false)

  // The same dropdown look as the menu's (global.json menuStyle).
  const { locale, menuStyle } = storeToRefs(useCommonStore())
  const dropdownProps = computed(() => ({ style: dropdownVars(menuStyle.value.dropdown) }))

  const emit = defineEmits(['switch-locale'])
</script>

<template>
  <div>
    <div class="desktop-lang-switcher">
      <!-- <span v-html="current?.prependAvatar"></span> -->
      {{ props.current?.title }}
      <v-icon class="ml-4">
        {{ opened ? 'mdi-chevron-up' : 'mdi-chevron-down' }}
      </v-icon>
    </div>

    <!-- closes on scroll, like the menu's dropdowns (DesktopMenuItem.vue) -->
    <v-menu
      v-model="opened"
      activator="parent"
      content-class="site-dropdown"
      :content-props="dropdownProps"
      scroll-strategy="close"
    >
      <v-list class="lang-switcher-menu-list">
        <v-list-item
          v-for="(item, index) in props.langs"
          :key="index"
          :value="item"
          @click="emit('switch-locale', item.id)"
        >
          <v-list-item-title>
            <p :class="item.id === locale ? menuStyle.dropdown.activeClass : menuStyle.dropdown.itemClass">{{ item.title }}</p>
          </v-list-item-title>
        </v-list-item>
      </v-list>
    </v-menu>
  </div>
</template>
