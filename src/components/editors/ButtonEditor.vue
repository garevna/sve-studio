<script setup lang="ts">
  import type { TemplateBlockModel } from '@/types/TemplateBlockModel'
  import { computed, ref, watch } from 'vue'
  import ButtonActionSettings from '@/components/editors/ButtonActionSettings.vue'
  import ButtonIcon from '@/components/editors/icon/ButtonIcon.vue'
  import LocaleSwitcher from '@/components/editors/small/LocaleSwitcher.vue'
  import IconEditor from '@/components/editors/text/IconEditor.vue'
  import ToolbarIconButton from '@/components/editors/ToolbarIconButton.vue'
  import ButtonVariantSelect from '@/components/special/ButtonVariantSelect.vue'
  import { lookNeedsIcon } from '@/composables/useButtonVariants'
  import { useEditorMode } from '@/composables/useEditorMode'
  import { useSitePopups } from '@/composables/useSitePopups'
  import { useSiteStyle } from '@/composables/useSiteStyle'
  import { siteStyleButtonClass } from '@/configs/site-style'
  import { t } from '@/i18n'
  import { useUiFeedbackStore } from '@/stores/ui-feedback'
  import { buttonLinkSummary } from '@/utils/button-link-summary'

  // A button block: what it says, how it looks, whether it carries an icon,
  // and where it goes. All four were missing except the words - the look was
  // whatever the block was created with, the icon did not exist, and the
  // link was a flat list of pages with no way to reach a section inside one.
  //
  // The look is chosen from the classes the UI Kit actually defines (see
  // useButtonVariants), so this list never disagrees with the palette.
  //
  // `block` is a live reference into the page's own reactive content tree -
  // mutated in place, this editor's convention everywhere. It is what the
  // link settings write route/params/hash onto, the same shape the menu and
  // the footer's links already use.
  const mode = useEditorMode()

  const props = defineProps<{
    block: TemplateBlockModel
    deletable?: boolean
  }>()
  const emit = defineEmits<{ delete: [] }>()

  const content = defineModel<string>('content', { default: '' })
  const className = defineModel<string>('class', { default: '' })

  const panelOpen = ref(false)

  // Empty string, not undefined, so IconEditor's own model has something to
  // bind to - it writes back through the setter either way.
  const icon = computed({
    get: () => props.block.icon || '',
    set: (value: string) => {
      // eslint-disable-next-line vue/no-mutating-props
      props.block.icon = value || undefined
    },
  })

  // A look built around an icon (button-with-icon-right) without one would
  // be a button with an empty place in it - so picking that look opens the
  // icon window straight away, and until there is an icon the field says
  // why it is wanted.
  const needsIcon = computed(() => lookNeedsIcon(className.value))
  // As on the site (TemplateItem): a button with none of the set's buttons
  // picked wears the site style's button (UI Kit > Стиль сайту).
  const siteStyle = useSiteStyle()
  const shownClass = computed(() => className.value.split(' ').some(token => token.includes('button'))
    ? className.value
    : [siteStyleButtonClass(siteStyle.of('buttons')), className.value])
  const iconEditorRef = ref<{ openMenu: () => void } | null>(null)
  watch(needsIcon, (now, before) => {
    if (now && !before && !icon.value) {
      iconEditorRef.value?.openMenu()
    }
  })

  async function requestDelete () {
    if (!await useUiFeedbackStore().confirmDelete('button')) {
      return
    }
    panelOpen.value = false
    emit('delete')
  }

  // The site's popups by name, for "Відкриває попап «…»".
  const sitePopups = useSitePopups()
  void sitePopups.load()
  const linkSummary = computed(() => buttonLinkSummary(props.block, sitePopups.popups.value))
</script>

<template>
  <!-- Rendered whether or not it has a label yet. It used to be hidden in
    preview mode until someone typed something, so a freshly inserted button
    looked like it had not been inserted at all - while production renders
    the (empty) button perfectly happily. The editor's preview has to show
    what the site shows, including when that is an unfinished button. -->
  <div class="button-editor">
    <div class="button-editor-row">
      <!-- A slot that can shrink, so the cog beside it always has room:
        .primary-button is width:100%, which pushed the cog off the edge of
        the page entirely. -->
      <!-- The real button in every mode, never an editable stand-in. The
        label is typed in the settings window instead: a contenteditable
        inside a <button> gets no caret in any browser, so the text could
        never actually be edited in place - and a field next to the icon and
        the link is where the rest of what this button says already lives. -->
      <div class="button-editor-face-slot">
        <v-btn :class="shownClass">
          <ButtonIcon v-if="icon" :icon="icon" />
          {{ content }}
        </v-btn>
      </div>
      <ToolbarIconButton
        v-if="mode === 'edit'"
        :active="panelOpen"
        class="button-editor-action"
        icon="mdi-cog"
        :tooltip="t('buttonEditor.settings')"
        @click="panelOpen = !panelOpen"
      />
    </div>

    <p v-if="mode === 'edit'" class="text-caption button-editor-summary">{{ linkSummary }}</p>

    <!-- A dialog, not a panel under the button. An inline panel renders
      INSIDE the previewed page, and that page's own stylesheet reaches it -
      it styles by tag and class (inputs.css, buttons.css), which no amount
      of theme-provider wrapping keeps out, so the editor's own fields came
      out wearing the site's clothes. A dialog renders in an overlay outside
      that content, which is why every other settings window in this editor
      is one. -->
    <v-dialog v-model="panelOpen" max-width="560">
      <v-card class="editor-dialog" theme="editorTheme">
        <v-toolbar class="editor-panel" color="transparent" density="compact">
          <v-toolbar-title class="button-editor-dialog-title">{{ t('buttonEditor.settings') }}</v-toolbar-title>
          <v-spacer />
          <ToolbarIconButton
            v-if="deletable"
            icon="mdi-delete"
            :tooltip="t('buttonEditor.delete')"
            @click="requestDelete"
          />
          <ToolbarIconButton icon="mdi-close" :tooltip="t('common.close')" @click="panelOpen = false" />
        </v-toolbar>

        <v-card-text>
          <!-- Writes into the block's own TranslatedModel for the CURRENT
            locale only, leaving the other two languages alone - the caller
            hands over exactly that one string (see TemplateItem.vue's
            localizedContent), the same rule every other text field in this
            editor follows. -->
          <v-text-field
            v-model="content"
            class="mb-6"
            density="compact"
            hide-details
            :label="t('buttonEditor.text')"
            variant="outlined"
          />

          <div class="mb-6">
            <ButtonVariantSelect v-model:class="className" />
          </div>

          <!-- The icon is chosen in the dialog that already exists for it,
            not in a picker inlined here. That picker loads its 7500-name mdi
            list only when its host asks it to (loadIconNames), which nothing
            here was doing - so the search found nothing, every time.
            IconEditor does ask, and gives the same icon window used
            everywhere else.

            appearance=false: a button's icon takes its size and colour from
            the button, so there is nothing of that kind to set. -->
          <div class="button-editor-icon-row" :class="needsIcon && !icon ? 'mb-2' : 'mb-6'">
            <span class="button-editor-field-label">{{ t('buttonEditor.icon') }}</span>
            <IconEditor ref="iconEditorRef" v-model:icon="icon" :appearance="false" :icon-size="24" />
            <v-btn v-if="icon" size="small" variant="text" @click="icon = ''">{{ t('buttonEditor.remove') }}</v-btn>
          </div>
          <p v-if="needsIcon && !icon" class="button-editor-icon-needed mb-6">{{ t('buttonEditor.iconNeeded') }}</p>

          <ButtonActionSettings :active="panelOpen" :block="block" />
        </v-card-text>

        <v-card-actions>
          <LocaleSwitcher />
          <v-spacer />
          <v-btn color="primary" variant="elevated" @click="panelOpen = false">{{ t('common.ok') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>

<style scoped>
.button-editor :deep(.v-btn__content) {
  outline: none;
}
.button-editor-row {
  display: flex;
  flex-wrap: nowrap;
  align-items: center;
  gap: 8px;
}
.button-editor-face-slot {
  flex: 1 1 auto;
  min-width: 0;
}
.button-editor-action {
  flex: 0 0 auto;
}
.button-editor-summary {
  margin: 4px 0 0;
  opacity: 0.7;
}
.button-editor-dialog-title {
  font-size: 1rem;
  font-weight: 600;
}
.button-editor-icon-row {
  display: flex;
  align-items: center;
  gap: 12px;
}
.button-editor-icon-needed {
  font-size: 0.85rem;
  color: rgb(var(--v-theme-warning));
}
.button-editor-field-label {
  font-size: 0.85rem;
  color: var(--sve-text-subtle);
}
</style>
