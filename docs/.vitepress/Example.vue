<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { showSelection } from '../../examples/selection'
import { showWorkflow } from '../../examples/workflow'
import { showPorts } from '../../examples/ports'
import { showLoop } from '../../examples/loop'
import { showMap } from '../../examples/map'
import { showNetwork } from '../../examples/network'
import { showExchange } from '../../examples/exchange'

const props = defineProps<{ workflow?: boolean, ports?: boolean, loop?: boolean, garden?: boolean, network?: boolean, exchange?: boolean }>()
const hierarchy = !props.workflow && !props.ports && !props.loop && !props.garden && !props.network && !props.exchange
const host = ref<HTMLElement>()
const output = ref<HTMLOutputElement>()
const menuButton = ref<HTMLButtonElement>()
let view: { dispose(): void } | undefined
onBeforeUnmount(() => view?.dispose())
onMounted(() => {
  if (props.garden) view = showMap(host.value!)
  else if (props.exchange) view = showExchange(host.value!)
  else if (props.network) view = showNetwork(host.value!)
  else if (props.ports) view = showPorts(host.value!)
  else if (props.loop) view = showLoop(host.value!)
  else if (props.workflow) view = showWorkflow(host.value!)
  else view = showSelection(host.value!, output.value!, menuButton.value!)
})
</script>

<template>
  <div v-if="hierarchy" class="controls" lang="en">
    <button ref="menuButton" type="button">Layout menu</button>
    <label>Selected: <output ref="output">None</output></label>
  </div>
  <div ref="host" lang="en" class="diagram-example" :class="{ 'request-hierarchy': hierarchy, 'photo-flow': ports, 'review-loop': loop, 'service-map': network }"></div>
</template>

<style scoped>
.request-hierarchy :deep(svg.av-diagram) { width: 100%; height: clamp(20rem, 38vw, 28rem); }
.controls { display: flex; flex-wrap: wrap; align-items: center; gap: .75rem; margin-block: 1rem; }
.controls button { border: 1px solid var(--vp-c-divider); padding: .3rem .8rem; border-radius: 6px; background: var(--vp-c-default-soft); }
.controls button:focus-visible { outline: 2px solid var(--vp-c-brand-1); outline-offset: 3px; }
.controls label { overflow-wrap: anywhere; }
.dark .diagram-example:not(.service-map) {
  --av-line: #a1bbcc;
  --av-label-background: var(--vp-c-bg);
  --av-highlight: #52d6bb;
  --av-focus: #cb9cfc;
}
.dark .diagram-example:not(.service-map) :deep(.av-label) { --av-text: #e2edf4; }
.dark .diagram-example :deep(.revision) { --av-line: #f3a978; }
.dark .diagram-example :deep(.revision .av-label) { --av-text: #ffc098; }
</style>
