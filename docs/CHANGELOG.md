# Changelog

## Unreleased

- Add [import and export](./io) for GraphML, yEd GraphML, draw.io, Graphviz DOT, PlantUML mind maps and a LaTeX/TikZ subset. Share a `GraphIO` registry with the view to reuse application formats.
- Open, edit and download a graph in the [file exchange example](./examples#import-and-export).

## v1.1.0

- Add opt-in input and output ports with pointer and keyboard connection requests, validation callbacks and edge anchoring.
- Add a status and progress footer for application cards and SVG titles, plus optional arrow-key navigation.
- Add `layoutDag` and `Diagram.arrangeDag` for layouts with multiple roots, shared successors and parallel connections. Tree layouts retain their previous semantics.

## v1.0.0

- Initial release with interactive SVG graph rendering, custom cards, node selection and connection actions.
- Each diagram and subdiagram creates its own graph. Filtered views can share an existing graph. Add configurable menus, per-type card emitters, viewport gestures, selection and image export.
- Expose per-diagram magnification, anchored programmatic zoom and viewport change subscriptions.
- Add branch, selection and whole-diagram hierarchy commands, optional hierarchical layouts for graph branches and a pure layout function for applications with their own child ordering.
