<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { showSelection } from '../../examples/selection'
import { showWorkflow } from '../../examples/workflow'

const props = defineProps<{ workflow?: boolean }>()
const host = ref<HTMLElement>()
const output = ref<HTMLOutputElement>()
let view: ReturnType<typeof showSelection> | ReturnType<typeof showWorkflow>
onBeforeUnmount(() => view?.dispose())
onMounted(() => {
  if (props.workflow) view = showWorkflow(host.value!)
  else view = showSelection(host.value!, output.value!)
})
</script>

<template>
  <div ref="host" lang="en"></div>
  <p v-if="!workflow">Selected node: <output ref="output">—</output></p>
</template>
