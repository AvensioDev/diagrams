<script setup>
import Example from './.vitepress/Example.vue'
</script>

# Selection and workflow examples

From the package checkout, run the following commands and open the local Vite URL. Both examples also ship in the npm package under `examples/`.

```sh
pnpm install
pnpm dev
```

## Select a node

The HTML page passes a host and an output element. Select either vertex to see its title. Open its context menu to show the same vertex’s ID, or scroll over the diagram to zoom around the cursor.

<Example />

<<< ../examples/selection.ts

## Insert a step between two cards

The application tracks the display order, uses a VertexEmitter to render task and approval cards and replaces the chosen graph edge with two directed connections. The original delay stays on the incoming edge. Click the plus button or activate it with Enter or Space.

<Example workflow />

<<< ../examples/workflow.ts

<<< ../examples/workflow.css
