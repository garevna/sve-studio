<script setup lang="ts">
  import type { MallFloorState, MallLook } from '../scene'
  import type { ShopDocument } from '../types'
  import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
  import { floorOfDepartment, layoutShop } from '../layout'
  import { MALL_DIM, mallEase, renderMall } from '../scene'
  import { shopText } from '../types'
  import { openShopRoom, useShopStageHost } from '../view'
  import { shopWord } from '../words'
  import ShopStage from './ShopStage.vue'

  // The shopping centre's scheme: the flat plan of a floor, and at a touch
  // the building grows out of it - the plan tilts into isometry, the
  // departments' walls rise, the floors above go up one after another.
  // The lift's buttons pick a floor (the others fade, the ones above move
  // out of the way); a department picked lifts and pulses, and its card
  // offers the way in ("До відділу →" - its room, ShopRoom).
  //
  // Built from the shop's list of departments (layout.ts); the look -
  // hologram or white model - follows the site's style (the block decides).

  const props = withDefaults(defineProps<{
    shop: ShopDocument
    locale: string
    look?: MallLook
    // start already built (the Verf's editing view)
    built?: boolean
    // a picture's stored address -> the one to load (the rooms' goods)
    resolveImage?: (src: string) => string
    // the Verf: the rooms open under its top bar
    stageTop?: string
  }>(), { look: 'model', built: false, resolveImage: undefined, stageTop: undefined })
  const stageHost = useShopStageHost()

  const selected = defineModel<string | null>({ default: null })
  const emit = defineEmits<{ open: [department: string] }>()

  // "До відділу →": the visitor walks into the department's room
  function enter (department: string) {
    openShopRoom(department)
    emit('open', department)
  }

  const floors = computed(() => layoutShop(props.shop))
  const word = (key: Parameters<typeof shopWord>[0]) => shopWord(key, props.locale)
  const name = (id: string) => shopText(props.shop.departments.find(item => item.id === id)?.name, props.locale)

  const floor = ref(0)
  const target = ref(props.built ? 1 : 0)
  const markup = ref('')
  const viewBox = ref('0 0 100 60')
  const stage = ref<HTMLElement | null>(null)
  const narrow = ref(false)

  // the moving state lives outside Vue's reactivity: it changes every frame
  let t = props.built ? 1 : 0
  let states: MallFloorState[] = []
  let box: number[] | null = null
  let last = 0
  let frame = 0
  let reduced = false

  function settleStates () {
    states = floors.value.map((_, k) => states[k] ?? { lift: 0, op: k === floor.value ? 1 : (t > 0 ? 0.3 : 0) })
  }

  function draw () {
    const eased = mallEase(t)
    const width = box ? box[2]! : 110
    const fontSize = Math.max(3.4, width * (narrow.value ? 0.028 + 0.012 * eased : 0.03))
    const scene = renderMall(floors.value, { t: eased, floor: floor.value, department: selected.value, floors: states, fontSize }, props.look, name)
    const pad = 6
    const goal = [scene.box[0] - pad, scene.box[1] - pad, scene.box[2] + pad * 2, scene.box[3] + pad * 2]
    box = box ? box.map((value, i) => value + (goal[i]! - value) * (reduced ? 1 : 0.2)) : goal
    markup.value = scene.markup
    viewBox.value = box.map(value => value.toFixed(2)).join(' ')
    return goal.some((value, i) => Math.abs(value - box![i]!) > 0.05)
  }

  function tick (now: number) {
    const dt = last ? now - last : 16
    last = now
    let moving = false
    const step = reduced ? 1 : dt / 1700
    if (t !== target.value) {
      t = target.value > t ? Math.min(target.value, t + step) : Math.max(target.value, t - step)
      moving = true
    }
    const built = target.value === 1
    const dim = props.look === 'holo' ? 0.22 : 0.32
    for (const [k, state] of states.entries()) {
      const lift = built && k > floor.value ? MALL_DIM.lift : 0
      const op = k === floor.value ? 1 : (built ? dim : 0)
      const nextLift = reduced ? lift : state.lift + (lift - state.lift) * 0.12
      const nextOp = reduced ? op : state.op + (op - state.op) * 0.12
      if (Math.abs(nextLift - lift) > 0.02 || Math.abs(nextOp - op) > 0.002) {
        moving = true
      }
      state.lift = Math.abs(nextLift - lift) > 0.02 ? nextLift : lift
      state.op = Math.abs(nextOp - op) > 0.002 ? nextOp : op
    }
    if (draw()) {
      moving = true
    }
    if (moving) {
      frame = requestAnimationFrame(tick)
    } else {
      frame = 0
      last = 0
    }
  }

  function kick () {
    if (!frame) {
      frame = requestAnimationFrame(tick)
    }
  }

  watch([floors, () => props.look, selected], () => {
    settleStates()
    kick()
  })
  watch(selected, id => {
    if (!id) {
      return
    }
    const k = floorOfDepartment(floors.value, id)
    if (k !== -1) {
      floor.value = k
    }
    if (target.value === 0) {
      target.value = 1
    }
  })

  let observer: ResizeObserver | null = null
  onMounted(() => {
    reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    settleStates()
    observer = new ResizeObserver(() => {
      narrow.value = (stage.value?.clientWidth ?? 800) < 600
      kick()
    })
    if (stage.value) {
      observer.observe(stage.value)
    }
    kick()
  })
  onBeforeUnmount(() => {
    observer?.disconnect()
    cancelAnimationFrame(frame)
  })

  function pickFloor (k: number) {
    if (floor.value !== k) {
      floor.value = k
      selected.value = null
    }
    if (target.value === 0) {
      target.value = 1
    }
    kick()
  }
  function pickDepartment (id: string) {
    selected.value = selected.value === id ? null : id
    kick()
  }
  function onStage (event: MouseEvent) {
    const element = event.target as Element
    const department = element.closest<SVGElement>('[data-department]')?.dataset.department
    const floorAt = element.closest<SVGElement>('[data-floor]')?.dataset.floor
    if (target.value === 0) {
      target.value = 1
      if (department) {
        selected.value = department
      }
      kick()
      return
    }
    if (department) {
      pickDepartment(department)
    } else if (floorAt !== null && floorAt !== undefined) {
      pickFloor(Number(floorAt))
    } else {
      selected.value = null
    }
    kick()
  }
  function toggleBuilt () {
    target.value = target.value === 1 ? 0 : 1
    kick()
  }

  const placed = computed(() => floors.value[floor.value]?.departments ?? [])
  const chosen = computed(() => props.shop.departments.find(item => item.id === selected.value) ?? null)
  const countOf = (id: string) => props.shop.products.filter(product => product.department === id).length
  const floorTitle = computed(() => {
    const own = shopText(floors.value[floor.value]?.name, props.locale)
    return `${word('floor')} ${floor.value + 1}${own ? ` · ${own}` : ''}`
  })
  const summary = computed(() => [
    shopText(props.shop.tagline, props.locale),
    `${floors.value.length} ${word('floors')}`,
    `${props.shop.departments.length} ${word('departments')}`,
  ].filter(Boolean).join(' · '))
</script>

<template>
  <section :class="['pw-mall', `pw-mall--${look}`]">
    <div ref="stage" class="pw-mall__stage" @click="onStage">
      <svg preserveAspectRatio="xMidYMid meet" :viewBox="viewBox" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <filter
            id="pw-mall-glow"
            height="160%"
            width="160%"
            x="-30%"
            y="-30%"
          >
            <feGaussianBlur result="b" stdDeviation="0.9" />
            <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
          <filter
            id="pw-mall-shadow"
            height="160%"
            width="160%"
            x="-30%"
            y="-30%"
          >
            <feGaussianBlur stdDeviation="3" />
          </filter>
        </defs>
        <!-- eslint-disable-next-line vue/no-v-html -- built from the shop's own data, every text escaped (scene.ts) -->
        <g v-html="markup" />
      </svg>
      <div v-if="target === 1 && floors.length > 1" :aria-label="word('floor')" class="pw-mall__lift" role="group">
        <button
          v-for="k in [...floors.keys()].reverse()"
          :key="k"
          :aria-label="`${word('floor')} ${k + 1}`"
          :class="{ 'pw-mall__lift-on': k === floor }"
          type="button"
          @click.stop="pickFloor(k)"
        >{{ k + 1 }}</button>
      </div>
      <div :class="['pw-mall__hint', { 'pw-mall__hint--gone': target === 1 }]">{{ word('grow') }}</div>
    </div>

    <aside class="pw-mall__panel">
      <div>
        <h2 class="pw-mall__name">{{ shopText(shop.name, locale) }}</h2>
        <p class="pw-mall__summary">{{ summary }}</p>
      </div>
      <div>
        <div class="pw-mall__label">{{ floorTitle }}</div>
        <div class="pw-mall__depts">
          <button
            v-for="item in placed"
            :key="item.department.id"
            :class="['pw-mall__dept-row', { 'pw-mall__dept-row--on': selected === item.department.id }]"
            type="button"
            @click="pickDepartment(item.department.id)"
          >
            <span class="pw-mall__dot" :style="{ background: `var(--${item.department.color})`, color: `var(--${item.department.color})` }" />
            {{ shopText(item.department.name, locale) }}
            <span class="pw-mall__count">{{ item.department.service ? word('service') : `${countOf(item.department.id)} ${word('goods')}` }}</span>
          </button>
        </div>
      </div>
      <div v-if="chosen" class="pw-mall__card">
        <h3>{{ shopText(chosen.name, locale) }}</h3>
        <div class="pw-mall__chips">
          <span v-for="category in chosen.categories" :key="category.id" class="pw-mall__chip">{{ shopText(category.name, locale) }}</span>
        </div>
        <button v-if="!chosen.service" class="pw-mall__go" type="button" @click="enter(chosen.id)">{{ word('toDepartment') }}</button>
      </div>
      <button class="pw-mall__toggle" type="button" @click="toggleBuilt">{{ target === 1 ? word('plan') : word('build') }}</button>
    </aside>
    <ShopStage
      v-if="stageHost"
      :locale="locale"
      :look="look"
      :resolve-image="resolveImage"
      :shop="shop"
      :top="stageTop"
    />
  </section>
</template>
