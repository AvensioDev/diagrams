<script setup>
import Example from './.vitepress/Example.vue'
</script>

# Interactive diagram examples

From the package checkout, run the following commands and open the local Vite URL. The examples also ship in the npm package under `examples/`.

```sh
pnpm install
pnpm dev
```

## Connect named ports

**Photo** feeds both **Crop** and **Tint**. Their results meet at the **Left** and **Right** inputs of **Compare**. The original file travels directly to **Export**, around the intermediate layers.

Select **Crop · Result** and hover or focus **Export · Pair** to see a rejection. Choose **Compare · Right** to replace its incoming edge. Drag between pins, click each one, or press Tab and Enter at each end. Escape cancels. The example decides which types match and how to replace a connection.

Select a card to highlight its predecessors and their edges. Select it again to clear the trace while keeping the card selected.

<Example ports />

<<< ../examples/ports.ts

<<< ../examples/ports.css

## Arrange a branch in the request hierarchy

Right-click **Review**, then choose the right arrow under **Arrange this branch**. Its two outcomes move to the right while **File a copy** stays in place. To use the keyboard, focus a node and press **Shift+F10**. Use the arrow keys to navigate, Enter to activate or Escape to close.

On a touchscreen, tap a node and then **Layout menu**. **Show radial tree** and **Restore top-down tree** apply to the entire request. They are also available from the canvas context menu. Select a leaf to inspect its node ID. Scroll over the diagram to zoom.

The up and down actions use `arrangeDescendants` on the selected branch. Left and right use `arrangeHierarchy` with extra vertical spacing between the outcomes. For the full tree, `arrangeHierarchy` starts at the request. Each action calls `fitToContent()` so the result stays in view.

<Example />

<<< ../examples/selection.ts

## Insert a step between two cards

The application tracks the display order, uses a VertexEmitter to render task and approval cards and replaces the chosen graph edge with two directed connections. The original delay stays on the incoming edge. Click a connection’s plus button, or open its context menu and choose **Insert step**. Both actions receive the same edge. You can also focus the plus button and press Enter or Space.

<Example workflow />

<<< ../examples/workflow.ts

<<< ../examples/workflow.css
