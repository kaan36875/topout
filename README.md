# Topout

Browser-based IFC viewer for construction progress and build animations.
Files are parsed on your machine in a Web Worker and are never uploaded.

**Status:** early development. Working today: opening IFC files, 3D view,
storey list with isolation, type filters, build animation, video export (WebM), camera
presets. Planned: progress colouring.

## Development

```
npm install
npm run dev
npm test
npm run lint
npm run build
```

## Architecture

- `src/ifc`: parsing and storey/type grouping. No three.js or DOM dependency
  outside the worker and its client.
- `src/timeline`: build order and playback, as pure functions.
- `src/viewer`: three.js rendering. Shared geometry is stored once and drawn
  with `BatchedMesh`. `three` is pinned to an exact version because
  `model-batches.ts` relies on its internals.
- `src/export`: real-time canvas recording with `MediaRecorder`.
- `src/store`, `src/ui`: application state and React components.

The product name is set in `src/config.ts` and in the `<title>` of `index.html`.

## Third-party files

- `tests/fixtures/building-structural.ifc` is `Building-Structural.ifc`
  (IFC 4 ADD2 TC1, Simple-Scene), unmodified, from
  [buildingSMART/Sample-Test-Files](https://github.com/buildingSMART/Sample-Test-Files).
  © buildingSMART International Ltd., licensed under
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
