<script setup lang="ts">
  import type { FontChoice, GoogleFont, GoogleFontCategory } from '@/configs/google-fonts'
  import { SveSwipeRow } from '@sve/editor-ui'
  import { computed, onMounted, ref, watch } from 'vue'
  import { choiceOf, GOOGLE_FONT_CATEGORIES, loadFontSamples, loadGoogleFonts, sampleFamily, specOf } from '@/configs/google-fonts'
  import { t } from '@/i18n'
  import { parseFontSpec } from '@/utils/theme-fonts'

  // The site's fonts, chosen - never typed: a slot for each font (the main
  // one and the extra ones), the Google Fonts list to pick from (found by a
  // few letters, by kind, only those with Cyrillic), each family drawn in
  // its own face; the weights and italics by buttons. The spec Google Fonts
  // is asked for ("Jost:wght@100..900") is made from what is picked.
  const main = defineModel<string>('main', { default: '' })
  const extras = defineModel<string[]>('extras', { default: () => [] })

  const fonts = ref<GoogleFont[]>([])
  const loading = ref(true)
  onMounted(async () => {
    fonts.value = await loadGoogleFonts()
    loading.value = false
  })
  const byName = computed(() => new Map(fonts.value.map(font => [font.f, font])))

  interface Slot { role: string, spec: string, extra: number | null }
  const slots = computed<Slot[]>(() => [
    { role: t('fonts.main'), spec: main.value, extra: null },
    ...extras.value.map((spec, index) => ({ role: t('fonts.extra', { n: index + 1 }), spec, extra: index })),
  ])
  const active = ref(0)
  watch(() => slots.value.length, length => {
    if (active.value >= length) active.value = length - 1
  })

  function choiceIn (slot: Slot | undefined): FontChoice | null {
    const spec = parseFontSpec(slot?.spec)
    return spec ? choiceOf(spec.name, spec.axes, byName.value.get(spec.name)) : null
  }
  const choice = computed(() => choiceIn(slots.value[active.value]))
  const chosenFont = computed(() => (choice.value ? byName.value.get(choice.value.family) : undefined))

  function write (spec: string) {
    const slot = slots.value[active.value]
    if (!slot) return
    if (slot.extra === null) {
      main.value = spec
    } else {
      extras.value = extras.value.map((value, index) => index === slot.extra ? spec : value)
    }
  }
  function writeChoice (next: FontChoice) {
    write(specOf(next, byName.value.get(next.family)))
  }
  function addSlot () {
    extras.value = [...extras.value, '']
    active.value = slots.value.length
  }
  function removeSlot (index: number) {
    extras.value = extras.value.filter((_, at) => at !== index)
  }

  // ---- the list ----
  const SAMPLE = computed(() => t('fonts.sample'))
  const query = ref('')
  const kind = ref<GoogleFontCategory | 'all'>('all')
  const cyrillic = ref(true)
  const PAGE = 40
  const shown = ref(PAGE)
  const found = computed(() => {
    const words = query.value.trim().toLowerCase()
    return fonts.value.filter(font => (kind.value === 'all' || font.c === kind.value)
      && (!cyrillic.value || font.cy)
      && (!words || font.f.toLowerCase().includes(words)))
  })
  watch([query, kind, cyrillic], () => {
    shown.value = PAGE
  })
  const visible = computed(() => found.value.slice(0, shown.value))
  const glyphs = computed(() => `${SAMPLE.value}Аа${t('fonts.notChosen')}`)
  watch([visible, glyphs], () => loadFontSamples(visible.value, glyphs.value), { immediate: true })
  // the slots' families in their faces too, the chosen one in every weight
  watch([slots, fonts], () => {
    const chosen = slots.value.map(slot => byName.value.get(parseFontSpec(slot.spec)?.name ?? '')).filter((font): font is GoogleFont => !!font)
    loadFontSamples(chosen, glyphs.value)
    loadFontSamples(chosen, glyphs.value, true)
  }, { immediate: true })

  const kinds = computed(() => [{ value: 'all' as const, label: t('fonts.kind.all') }, ...GOOGLE_FONT_CATEGORIES.map(value => ({ value, label: t(`fonts.kind.${value}`) }))])

  function pick (font: GoogleFont) {
    const before = choice.value
    writeChoice({
      family: font.f,
      weights: font.a ? [...font.a] : [font.w.includes(400) ? 400 : font.w[0] ?? 400],
      italic: before?.family === font.f ? before.italic : false,
    })
  }

  function weightsLine (font: GoogleFont) {
    if (font.a) return t('fonts.weightSpan', { from: font.a[0], to: font.a[1] })
    return font.w.length > 1 ? t('fonts.weightsCount', { n: font.w.length }) : t('fonts.oneWeight')
  }
  function slotLine (slot: Slot) {
    const picked = choiceIn(slot)
    if (!picked) return t('fonts.notChosen')
    const font = byName.value.get(picked.family)
    const weights = font?.a
      ? t('fonts.weightSpan', { from: picked.weights[0]!, to: picked.weights.at(-1)! })
      : (picked.weights.length > 1 ? t('fonts.weights', { weights: picked.weights.join(', ') }) : t('fonts.oneWeight'))
    return picked.italic && font?.i ? `${weights} · ${t('fonts.italic')}` : weights
  }

  // ---- the weights of the chosen font ----
  const stops = computed(() => {
    const font = chosenFont.value
    if (!font) return []
    if (!font.a) return font.w
    const [from, to] = font.a
    return [100, 200, 300, 400, 500, 600, 700, 800, 900, 1000].filter(weight => weight >= from && weight <= to)
  })
  function isOn (weight: number) {
    const picked = choice.value
    if (!picked) return false
    return chosenFont.value?.a ? weight >= picked.weights[0]! && weight <= picked.weights.at(-1)! : picked.weights.includes(weight)
  }
  function toggleWeight (weight: number) {
    const picked = choice.value
    if (!picked) return
    let weights: number[]
    if (chosenFont.value?.a) {
      // the nearer end of the range moves to the weight touched
      const from = picked.weights[0]!
      const to = picked.weights.at(-1)!
      weights = Math.abs(weight - from) <= Math.abs(weight - to) ? [Math.min(weight, to), to] : [from, Math.max(weight, from)]
    } else if (picked.weights.includes(weight)) {
      weights = picked.weights.length > 1 ? picked.weights.filter(value => value !== weight) : picked.weights
    } else {
      weights = [...picked.weights, weight].toSorted((a, b) => a - b)
    }
    writeChoice({ ...picked, weights })
  }
  const italic = computed({
    get: () => choice.value?.italic ?? false,
    set: value => {
      if (choice.value) writeChoice({ ...choice.value, italic: value })
    },
  })
  const unknown = computed(() => !loading.value && !!choice.value && !chosenFont.value)
  const spec = computed(() => slots.value[active.value]?.spec ?? '')
</script>

<template>
  <div class="font-picker">
    <p class="font-picker__hint">{{ t('fonts.pickHint') }}</p>

    <SveSwipeRow v-slot="{ item, index }" :active="active" class="font-picker__slots" :items="[...slots, null]">
      <div
        v-if="item"
        :aria-pressed="index === active"
        :class="['font-picker__slot', { 'font-picker__slot--on': index === active }]"
        role="button"
        tabindex="0"
        @click="active = index"
        @keydown.enter.prevent="active = index"
      >
        <span class="font-picker__role">{{ item.role }}</span>
        <span class="font-picker__slot-name" :style="{ fontFamily: sampleFamily(parseFontSpec(item.spec)?.name ?? '') }">
          {{ parseFontSpec(item.spec)?.name || t('fonts.notChosen') }}
        </span>
        <span class="font-picker__slot-line">{{ slotLine(item) }}</span>
        <button
          v-if="item.extra !== null"
          :aria-label="t('fonts.remove')"
          class="font-picker__remove"
          :title="t('fonts.remove')"
          type="button"
          @click.stop="removeSlot(item.extra)"
        >
          <v-icon icon="mdi-close" size="16" />
        </button>
      </div>
      <button v-else class="font-picker__slot font-picker__slot--add" type="button" @click="addSlot">
        <v-icon icon="mdi-plus" size="24" />{{ t('fonts.add') }}
      </button>
    </SveSwipeRow>

    <div class="font-picker__body">
      <div class="font-picker__list-side">
        <label class="font-picker__search">
          <v-icon icon="mdi-magnify" size="20" />
          <input v-model="query" :aria-label="t('fonts.search')" :placeholder="t('fonts.search')" type="search">
        </label>
        <SveSwipeRow v-slot="{ item }" :active="kinds.findIndex(entry => entry.value === kind)" class="font-picker__kinds" :items="kinds">
          <div
            :aria-pressed="kind === item.value"
            :class="['font-picker__kind', { 'font-picker__kind--on': kind === item.value }]"
            role="button"
            tabindex="0"
            @click="kind = item.value"
            @keydown.enter.prevent="kind = item.value"
          >{{ item.label }}</div>
        </SveSwipeRow>
        <v-switch
          v-model="cyrillic"
          color="primary"
          density="compact"
          hide-details
          inset
          :label="t('fonts.cyrillicOnly')"
        />

        <p v-if="loading" class="font-picker__note">{{ t('fonts.loading') }}</p>
        <p v-else class="font-picker__note">{{ t('fonts.found', { n: found.length }) }}</p>
        <div class="font-picker__fonts">
          <button
            v-for="font in visible"
            :key="font.f"
            :aria-pressed="choice?.family === font.f"
            :class="['font-picker__font', { 'font-picker__font--on': choice?.family === font.f }]"
            type="button"
            @click="pick(font)"
          >
            <span class="font-picker__sample" :style="{ fontFamily: sampleFamily(font.f) }">{{ t('fonts.sample') }}</span>
            <span class="font-picker__meta">
              <b>{{ font.f }}</b>
              <span>{{ weightsLine(font) }}</span>
              <span v-if="font.i">{{ t('fonts.hasItalic') }}</span>
              <span :class="font.cy ? 'font-picker__cyr' : 'font-picker__no-cyr'">{{ font.cy ? t('fonts.cyrillic') : t('fonts.noCyrillic') }}</span>
            </span>
          </button>
          <p v-if="!loading && found.length === 0" class="font-picker__note">{{ t('fonts.nothing') }}</p>
          <button v-if="found.length > shown" class="font-picker__more" type="button" @click="shown += PAGE">
            {{ t('fonts.more', { n: found.length - shown }) }}
          </button>
        </div>
      </div>

      <aside class="font-picker__chosen">
        <span class="font-picker__role">{{ slots[active]?.role }}</span>
        <span class="font-picker__chosen-name" :style="{ fontFamily: sampleFamily(choice?.family ?? '') }">{{ choice?.family || t('fonts.notChosen') }}</span>
        <p v-if="unknown" class="font-picker__warn">{{ t('fonts.notInList') }}</p>
        <template v-if="chosenFont">
          <span class="font-picker__role">{{ chosenFont.a ? t('fonts.weightRange') : t('fonts.weightsLabel') }}</span>
          <div class="font-picker__weights">
            <button
              v-for="weight in stops"
              :key="weight"
              :aria-pressed="isOn(weight)"
              :class="['font-picker__weight', { 'font-picker__weight--on': isOn(weight) }]"
              :style="{ fontFamily: sampleFamily(chosenFont.f), fontWeight: weight }"
              type="button"
              @click="toggleWeight(weight)"
            >{{ weight }}</button>
          </div>
          <v-switch
            v-if="chosenFont.i"
            v-model="italic"
            color="primary"
            density="compact"
            hide-details
            inset
            :label="t('fonts.italic')"
          />
          <p v-else class="font-picker__note">{{ t('fonts.italicNone') }}</p>
        </template>
        <template v-if="spec">
          <span class="font-picker__role">{{ t('fonts.spec') }}</span>
          <code class="font-picker__spec">{{ spec }}</code>
        </template>
      </aside>
    </div>
  </div>
</template>

<style scoped>
.font-picker { display: flex; flex-direction: column; gap: 14px; }
.font-picker__hint,
.font-picker__note { margin: 0; color: var(--sve-text-muted); font-size: 13px; }
.font-picker__warn { margin: 0; color: var(--sve-danger); font-size: 13px; }
.font-picker__role { color: var(--sve-text-muted); font-size: 11.5px; letter-spacing: 0.08em; text-transform: uppercase; }

/* a slot: a lit panel, the chosen one glows */
.font-picker__slot {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 260px;
  min-height: 112px;
  padding: 14px 16px;
  border: solid 1px var(--sve-border);
  border-radius: var(--sve-radius-lg);
  background: var(--sve-surface);
  color: var(--sve-text);
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: border-color 0.2s, box-shadow 0.2s;
}
.font-picker__slot:hover { border-color: var(--sve-border-strong); }
.font-picker__slot--on {
  border-color: var(--sve-primary);
  box-shadow: 0 0 0 1px var(--sve-primary), 0 0 18px color-mix(in srgb, var(--sve-primary) 35%, transparent);
}
.font-picker__slot--add { align-items: center; justify-content: center; width: 180px; border-style: dashed; color: var(--sve-text-muted); }
.font-picker__slot-name { overflow: hidden; font-size: 24px; line-height: 1.2; text-overflow: ellipsis; white-space: nowrap; }
.font-picker__slot-line { margin-top: auto; color: var(--sve-text-muted); font-size: 12.5px; }
.font-picker__remove {
  position: absolute;
  top: 8px;
  right: 8px;
  display: grid;
  place-items: center;
  width: 26px;
  height: 26px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: var(--sve-text-subtle);
  cursor: pointer;
}
.font-picker__remove:hover { color: var(--sve-text-muted); }
.font-picker__slots :deep(.swiper-slide) { width: auto; padding: 4px 2px 8px; }

.font-picker__body { display: grid; grid-template-columns: minmax(0, 1fr) 320px; gap: 18px; align-items: start; }
@media (max-width: 900px) { .font-picker__body { grid-template-columns: minmax(0, 1fr); } }
.font-picker__list-side { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
.font-picker__search {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 12px;
  border: solid 1px var(--sve-border-strong);
  border-radius: var(--sve-radius-md);
  background: var(--sve-surface);
  color: var(--sve-text-subtle);
}
.font-picker__search:focus-within { border-color: var(--sve-primary); box-shadow: 0 0 0 3px var(--sve-focus); }
.font-picker__search input { flex: 1; min-width: 0; height: 44px; border: 0; outline: none; background: transparent; color: var(--sve-text); font: inherit; font-size: 15px; }
.font-picker__kinds :deep(.swiper-slide) { width: auto; }
.font-picker__kind {
  margin-right: 8px;
  padding: 6px 13px;
  border: solid 1px var(--sve-border-strong);
  border-radius: 999px;
  color: var(--sve-text-muted);
  font-size: 13px;
  white-space: nowrap;
  cursor: pointer;
}
.font-picker__kind--on { border-color: var(--sve-primary); background: var(--sve-primary-soft); color: var(--sve-text); }

.font-picker__fonts { display: grid; gap: 8px; max-height: 480px; overflow: auto; padding: 2px 4px 2px 2px; }
.font-picker__font {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 10px 14px;
  border: solid 1px var(--sve-border);
  border-radius: var(--sve-radius-md);
  background: var(--sve-surface);
  color: var(--sve-text);
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.font-picker__font:hover { border-color: var(--sve-border-strong); }
.font-picker__font--on { border-color: var(--sve-primary); box-shadow: 0 0 0 1px var(--sve-primary), 0 0 14px color-mix(in srgb, var(--sve-primary) 30%, transparent); }
.font-picker__sample { overflow: hidden; font-size: 22px; line-height: 1.3; text-overflow: ellipsis; white-space: nowrap; }
.font-picker__meta { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; color: var(--sve-text-muted); font-size: 12px; }
.font-picker__meta b { color: var(--sve-text); }
.font-picker__cyr { padding: 1px 8px; border-radius: 999px; background: var(--sve-primary-soft); color: var(--sve-primary); font-weight: 600; }
.font-picker__no-cyr { padding: 1px 8px; border: solid 1px var(--sve-border-strong); border-radius: 999px; }
.font-picker__more { justify-self: center; padding: 8px 14px; border: 0; background: none; color: var(--sve-primary); font: inherit; font-size: 14px; cursor: pointer; }

.font-picker__chosen {
  position: sticky;
  top: calc(var(--sve-topbar-height, 56px) + 12px);
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
  border: solid 1px var(--sve-primary);
  border-radius: var(--sve-radius-lg);
  background: var(--sve-surface);
  box-shadow: 0 0 20px color-mix(in srgb, var(--sve-primary) 22%, transparent);
}
@media (max-width: 900px) { .font-picker__chosen { position: static; order: -1; } }
.font-picker__chosen-name { overflow-wrap: anywhere; font-size: 30px; line-height: 1.15; }
.font-picker__weights { display: flex; flex-wrap: wrap; gap: 6px; }
.font-picker__weight {
  min-width: 50px;
  padding: 6px 8px;
  border: solid 1px var(--sve-border-strong);
  border-radius: var(--sve-radius-sm);
  background: transparent;
  color: var(--sve-text);
  font-size: 15px;
  cursor: pointer;
}
.font-picker__weight--on { border-color: var(--sve-primary); background: var(--sve-primary-soft); }
.font-picker__spec { padding: 8px 10px; border-radius: var(--sve-radius-sm); background: var(--sve-surface-muted); color: var(--sve-text-muted); font-size: 12px; word-break: break-all; }
</style>
