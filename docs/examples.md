<script setup>
import Example from './.vitepress/Example.vue'
</script>

# Interactive diagram examples

From the package checkout, run the following commands and open the local Vite URL. The examples also ship in the npm package under `examples/`.

```sh
pnpm install
pnpm dev
```

| Diagram | Try it |
| --- | --- |
| [Mind map and 3D cloud](#editable-mind-map) | Add and rename topics, move a branch, change cameras |
| [Data flow](#connect-named-ports) | Connect named inputs and outputs, trace a shared predecessor |
| [Import and export](#import-and-export) | Edit graph source, open a local file and download the result in another format |
| [System architecture](#system-architecture) | Group components and distinguish several kinds of links |
| [State transitions](#review-loop) | Follow a feedback edge and switch the layout direction |
| [Decision tree](#arrange-a-branch-in-the-request-hierarchy) | Rearrange one branch or the entire hierarchy |
| [Approval workflow](#insert-a-step-between-two-cards) | Insert a custom card along a labeled connection |

## Editable mind map

Select **Planting** and press Tab. Type a title and press Enter. To edit an existing title, double-click it or press F2. Shift+Enter adds a line. Select multiple topics and drag one to move them together, or hold Ctrl and drag with the right mouse button to bring their descendants. Delete removes the selected topics and keeps unselected children.

Clear the selection with Escape or click the background. **+ Root** starts an independent tree. **Arrange** lays out the trees again after edits.

Switch to **3D cloud**. Rotate by dragging, hover to follow a topic's links and double-click to center it. Return to the mind map to resume editing at your previous zoom. Both views share the same graph.

<Example garden />

[Editor commands](./editing) · [Controls and 3D](./spatial)

::: details Garden example and styles
<<< ../examples/map.ts

<<< ../examples/map.css
:::

## Connect named ports

**Photo** feeds both **Crop** and **Tint**. Their results meet at the **Left** and **Right** inputs of **Compare**. The original file travels directly to **Export**, around the intermediate layers.

Select **Crop · Result** and hover or focus **Export · Pair** to see a rejection. Choose **Compare · Right** to replace its incoming edge. Drag between pins, click each one, or press Tab and Enter at each end. Escape cancels. The example decides which types match and how to replace a connection.

Select a card to highlight its predecessors and their edges. Select it again to clear the trace while keeping the card selected.

Click **Crop**, then Shift-click **Tint**. Their menu offers **Clear selection**. Add **Compare** with Shift-click to make **Highlight 2 connections** available. Right-drag anywhere on the diagram to pan.

<Example ports />

::: details Photo comparison and styles
<<< ../examples/ports.ts

<<< ../examples/ports.css
:::

## Import and export

Double-click **Preview** to rename it, drag a card and choose **Download**. Open the SVG in a browser to see the picture. Drop the same file back here to continue editing with the saved card positions.

**Show source** displays the actual SVG. **Import text** reopens it. Choose **draw.io** to convert the diagram to XML or **PlantUML mind map** to see how a format reports omitted details.

Drop a file on the example or use **Open file**. For a multi-page document, change **Page** and press **Import text**. A failed import keeps the previous canvas. Processing stays in your browser.

<Example exchange />

[Supported features and custom adapters](./io)

::: details File exchange example, template and styles
<<< ../examples/exchange.ts

<<< ../examples/exchange.html

<<< ../examples/exchange.css
:::

## System architecture

Select **Project API** to highlight its neighbours. **Sync** has an arrow at both ends. **Jobs** starts with a circle. **Mount** represents an undirected relationship. Right-click a service and choose **Select this group**, then drag a card. The frame follows the group. Reset restores the original columns.

<Example network />

::: details Component schema and styles
<<< ../examples/network.ts

<<< ../examples/network.css
:::

## Review loop

The **Needs edits** connection goes from **Review** back to **Draft**. Switch direction to see how `arrangeLayered` keeps the feedback path outside the cards and its arrow aimed at the input on **Draft**.

Choose **Select loop**, then press Shift+F10 or right-click a selected card. Choose **Highlight 2 connections** to trace both directions. The menu gets a snapshot of the selection. The example offers the highlight action only when the selection contains both endpoints of at least one connection.

<Example loop />

::: details Review loop and shared selection actions
<<< ../examples/loop.ts

The port, loop and hierarchy examples share this selection callback.

<<< ../examples/selectionActions.ts

<<< ../examples/loop.css
:::

## Arrange a branch in the request hierarchy

Right-click **Review**, then choose the right arrow under **Arrange this branch**. Its two outcomes move to the right while **File a copy** stays in place. To use the keyboard, focus a node and press **Shift+F10**. Use the arrow keys to navigate, Enter to activate or Escape to close.

On a touchscreen, tap a node and then **Layout menu**. **Show radial tree** and **Restore top-down tree** apply to the entire request. They are also available from the canvas context menu. Select a leaf to inspect its node ID. Scroll over the diagram to zoom.

The up and down actions use `arrangeDescendants` on the selected branch. Left and right use `arrangeHierarchy` with extra vertical spacing between the outcomes. For the full tree, `arrangeHierarchy` starts at the request. Each action calls `fitToContent()` so the result stays in view.

<Example />

::: details Hierarchy and branch commands
<<< ../examples/selection.ts
:::

## Insert a step between two cards

The application tracks the display order, uses a VertexEmitter to render task and approval cards and replaces the chosen graph edge with two directed connections. The original delay stays on the incoming edge. Click a connection’s plus button, or open its context menu and choose **Insert step**. Both actions receive the same edge. You can also focus the plus button and press Enter or Space.

<Example workflow />

::: details Workflow cards and styles
<<< ../examples/workflow.ts

<<< ../examples/workflow.css
:::
