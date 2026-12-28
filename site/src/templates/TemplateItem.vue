<script setup lang="ts">
  import type { TemplateBlockModel } from '../types/common'
  // import type { RouteQueryModel } from '../types/navigation/RouteQueryModel.ts'
  import { storeToRefs } from 'pinia'
  import { computed, defineAsyncComponent, ref, shallowRef, watch } from 'vue'

  // import { scrollByRef } from '@/utils/scroll-by-ref'
  // import { getDynamicPageContent } from '@/services/ajax/get-dynamic-page-content'
  import { loadBlockComponent } from '../businesses'

  import ButtonIcon from '../components/small/ButtonIcon.vue'
  import IconVariant from '../components/small/IconVariant.vue'
  import FeedbackPopup from '../components/template-components/FeedbackPopup.vue'
  import { useSiteNavigation } from '../composables/site-navigation'
  import { partStyle, siteStyleButtonClass } from '../configs/site-style'

  import { getImageURL } from '../services/get-image-url'
  import { useCommonStore } from '../stores/common'
  import { usePopupsStore } from '../stores/popups'
  import { IMAGE_PLACEHOLDER_CLASS } from '../utils/image-fallback'
  import { localeAsset } from '../utils/locale-asset'
  import ErrorComponent from './ErrorComponent.vue'
  import LoadingComponent from './LoadingComponent.vue'

  const commonStore = useCommonStore()
  const { locale, defaultLocale } = storeToRefs(commonStore)
  // see TemplateCard.vue: the editor's own store has no siteStyle
  const siteStyle = computed(() => partStyle(commonStore.siteStyle, commonStore.siteStyleParts, 'buttons'))
  const { linkPath, follow } = useSiteNavigation()

  const props = defineProps<{ item: TemplateBlockModel }>()

  // Where a button or a footer link leads (null: nowhere on this site).
  const targetPath = computed(() => linkPath(props.item))
  // A link to a part of the original booking site the demo does not have
  // (accounts...) is not shown at all.
  const leadsNowhere = computed(() => !!props.item.route && targetPath.value === null)

  // A button set to open the feedback form (action 'form') shows it in a
  // window over the page instead of going anywhere.
  const formOpen = ref(false)
  const popupsStore = usePopupsStore()
  function onButtonClick () {
    switch (props.item.action) {
      case 'form': {
        formOpen.value = true

        break
      }
      case 'popup': {
        // One of the site's popups: its flag (stores/popups.ts).
        // With what it is about (a card's button: the card's title).
        if (props.item.popup) {
          const about = props.item.popupContext as Record<string, string> | undefined
          void popupsStore.show(props.item.popup, about?.[locale.value] || about?.[defaultLocale.value] || '')
        }

        break
      }
      case 'url': {
        // An address outside the site, in its own tab - the site stays open.
        if (props.item.href) {
          window.open(props.item.href, '_blank', 'noopener')
        }

        break
      }
      default: { if (targetPath.value) {
        follow(props.item)
      }
      }
    }
  }

  // The look picked in the editor is one of the UI Kit's button classes
  // (buttons.css) - every one of them has "button" in its name. A block that
  // has none wears the site style's button (configs/site-style.ts) -
  // primary-button in «Класика» - added on top of another look it would mix the two (its blue
  // background under an outlined button), while the editor shows the
  // picked one alone.
  const buttonClass = computed(() => {
    const own = props.item.class || ''
    return own.split(' ').some(token => token.includes('button')) ? own : [siteStyleButtonClass(siteStyle.value), own]
  })

  // An icon button's tooltip, in this language or the site's main one.
  const iconButtonLabel = computed(() => {
    const content = props.item.content as Record<string, string> | undefined
    return content?.[locale.value] || content?.[defaultLocale.value] || ''
  })

  const component = shallowRef<unknown>(null)
  const templateComponent = shallowRef<unknown>(null)

  const isText = computed(() => (['header', 'title', 'text'].includes(props.item.type)))
  const isComponent = computed(() => props.item.type === 'component' || Object.keys(componentNames).includes(props.item.type) || isText.value)
  const isTemplate = computed(() => Object.keys(componentNames).includes(props.item.type) || isText.value)

  const imageURL = computed(() => {
    if (props.item.type !== 'image') return null
    const src = localeAsset(props.item.content, locale.value, defaultLocale.value)
    return getImageURL(src)
  })

  // async function buttonCallback (item: TemplateBlockModel) {
  //   if (item.route && !location.pathname.includes(item.route)) {
  //     await getDynamicPageContent(item.route)
  //     router.push({ name: 'dynamic-page', params: { pageId: item.route } })
  //   }
  // }

  const componentNames = {
    'carousel': 'SliderWithCards',
    'swiper': 'SliderWithThumbnails',
    'card': 'TemplateCard',
    'baner': 'TemplateBaner',
    'cards': 'CardSet',
    'tabs': 'TabSet',
    'form-field': 'FormField',
    'text-with-icon': 'TextWithIcon',
    'dark-fone-section': 'DarkFoneSection',
    'hover-card': 'HoverTemplate',
    'slider-with-images': 'SliderWithImages',
    'card-with-toolbar-image': 'CardWithToolbarImage',
    'cards-with-image-in-circle': 'CardsWithImageInCircle',
    'parallax-inside': 'TemplateParallax',
  }

  // type CallbackParamsModel = {
  //   route: string
  //   params?: {
  //     pageId: string
  //     section: string
  //   }
  //   query?: RouteQueryModel
  //   hash: string
  // }

  // async function callback (item: CallbackParamsModel) {
  //   const { route, params, query, hash } = item
  //   if (route === 'dynamic-page' && params) {
  //     await getDynamicPageContent(params.pageId)
  //   }
  //   router.push({ name: route, params: params as RouteParamsRawGeneric, query: query as LocationQueryRaw, hash })
  // }

  watch(
    () => `${props.item.type}:${props.item.type === 'component' ? props.item.content : ''}`,
    () => {
      component.value = null
      templateComponent.value = null

      if (props.item.type === 'component') {
        component.value = defineAsyncComponent({
          loader: () => loadBlockComponent(String(props.item.content)),
          loadingComponent: LoadingComponent,
          errorComponent: ErrorComponent,
        })
      } else if (Object.keys(componentNames).includes(props.item.type)) {
        const componentName = componentNames[props.item.type as keyof typeof componentNames]
        templateComponent.value = defineAsyncComponent({
          loader: () => import(`./components/${componentName}.vue`),
          loadingComponent: LoadingComponent,
          errorComponent: ErrorComponent,
        })
      } else if (isText.value) {
        templateComponent.value = defineAsyncComponent({
          loader: () => import('./TemplateText.vue'),
          loadingComponent: LoadingComponent,
          errorComponent: ErrorComponent,
        })
      }
    },
    { immediate: true },
  )
</script>

<template>
  <div style="height: 100%">
    <template v-if="isComponent">
      <component :is="component" :id="item.id || ''" v-bind="props.item.props" :class="props.item.class" />
    </template>
    <template v-if="isTemplate">
      <component :is="templateComponent" :item="props.item" />
    </template>

    <template v-if="props.item.type === 'image'">
      <v-img
        :id="item.id"
        :aspect-ratio="imageURL ? undefined : 1.6"
        :class="[props.item.class, 'h-100 rounded wave-image', { [IMAGE_PLACEHOLDER_CLASS]: !imageURL }]"
        cover
        :src="imageURL || ''"
        style="display: block"
      />
    </template>

    <template v-if="props.item.type === 'button'">
      <!-- Stays a <button> with a click: the site's buttons.css styles
        the tag itself. -->
      <v-btn :class="buttonClass" @click="onButtonClick">
        <!-- Optional, and only rendered when the block actually carries one -
          a button with no icon must look exactly as it always has. -->
        <ButtonIcon v-if="props.item.icon" :icon="props.item.icon" />
        {{ props.item.content[locale as 'uk' | 'en' | 'de'] }}
      </v-btn>
    </template>

    <!-- An icon-only button: what it does is said by its tooltip (and, for
      screen readers, by the same words as its label). -->
    <template v-if="props.item.type === 'icon-button'">
      <v-tooltip :disabled="!iconButtonLabel" location="top" :text="iconButtonLabel">
        <template #activator="{ props: tooltipProps }">
          <button
            v-bind="tooltipProps"
            :aria-label="iconButtonLabel"
            :class="['icon-button', props.item.class || 'button-kind-icon-button']"
            type="button"
            @click="onButtonClick"
          >
            <IconVariant
              :background="props.item.background ? `var(--${props.item.background})` : null"
              :color="`var(--${props.item.color || 'primary'})`"
              :icon="props.item.icon || ''"
              :size="props.item.size || 32"
            />
          </button>
        </template>
      </v-tooltip>
    </template>

    <FeedbackPopup
      v-if="props.item.action === 'form'"
      v-model="formOpen"
      :text="props.item.form?.text"
      :title="props.item.form?.title"
      :type="props.item.form?.type"
    />

    <template v-if="props.item.type === 'route' && props.item.route && !leadsNowhere">
      <p
        :id="item.id || ''"
        :class="props.item.class || 'default-text text-thin text-grey py-5 py-md-3'"
      >
        <RouterLink class="site-link" :to="targetPath!">
          {{ props.item.content[locale as 'uk' | 'en' | 'de'] }}
        </RouterLink>
      </p>
    </template>
  </div>
</template>

<style scoped>
/* A link in running text keeps the look of the text it sits in. */
.site-link {
  color: inherit;
  text-decoration: none;
}
.site-link:hover {
  text-decoration: underline;
}

.rounded {
  border-radius: var(--large-border-radius) !important;
}
/* Its look - the plate under the icon, always the same size - is the
   client's icon button from the UI Kit (button-set.css): the block's class,
   or button-kind-icon-button for the first one. */
.icon-button {
  display: inline-flex;
}
.icon-button:focus-visible {
  outline: solid 2px var(--secondary);
  outline-offset: 2px;
}
</style>
