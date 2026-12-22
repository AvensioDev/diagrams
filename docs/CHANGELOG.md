# Changelog

## v1.2.0

- [Edit cards and connections](./editing) with a schema, custom renderers, keyboard commands and optional acyclic connection rules. Drag a card, a selection or a whole branch.
- Show valid port targets and explain rejected connections. Highlight related vertices and edges independently of the current selection. Use `selectionContextMenu` for actions on multiple cards.
- Arrange feedback loops, joins and shortcuts with [layered layouts](./layouts#layered-layouts). Keep `arrangeDag` for graphs that must be acyclic.
- Explore the same graph in 2D and [3D](./spatial#rotate-a-graph). Add controls, groups, legends, search and full screen. [Link diagrams](./spatial#linked-diagrams) and restore previous views with `GraphNavigator`.
- [Save and reopen editable SVGs](./io#save-and-reopen-an-svg) directly from the live view. Keep positions, ports, groups, status, markers and the 2D camera in a single image.
- Add [import and export](./io) for GraphML, yEd GraphML, draw.io, Graphviz DOT, PlantUML mind maps and a LaTeX/TikZ subset. Share a `GraphIO` registry with the view to reuse application formats.

The package brings in `@avensio/graph` 1.1.0 or a compatible 1.x release. Try the [file exchange example](./examples#import-and-export).

## v1.1.0

- Add opt-in input and output ports with pointer and keyboard connection requests, validation callbacks and edge anchoring.
- Add a status and progress footer for application cards and SVG titles, plus optional arrow-key navigation.
- Add `layoutDag` and `Diagram.arrangeDag` for layouts with multiple roots, shared successors and parallel connections. Tree layouts retain their previous semantics.

## v1.0.0

- Initial release with interactive SVG graph rendering, custom cards, node selection and connection actions.
- Each diagram and subdiagram creates its own graph. Filtered views can share an existing graph. Add configurable menus, per-type card emitters, viewport gestures, selection and image export.
- Expose per-diagram magnification, anchored programmatic zoom and viewport change subscriptions.
- Add branch, selection and whole-diagram hierarchy commands, optional hierarchical layouts for graph branches and a pure layout function for applications with their own child ordering.
