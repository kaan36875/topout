# Topout

Browser-based IFC viewer for construction progress and build animations.
Files are parsed on your machine in a Web Worker and are never uploaded.

**Status:** early development. Working today: opening IFC files, 3D view,
storey list with isolation, type filters, build animation, video export (WebM), camera
presets, progress colouring from CSV or JSON.

## Development

```
npm install
npm run dev
npm test
npm run lint
npm run build
```

## Progress files

CSV (comma, semicolon or tab) or JSON. Each row has a `status` and says what
it applies to with `globalId`, `storey`, `type`, or `storey` and `type`:

```csv
globalId,storey,type,status
,Level 1,,completed
,Level 2,column,modelled
2O2Fr$t4X7Zf8NOew3FLOH,,,planned
```

- `status`: `planned`, `modelled` or `completed`.
- `type`: `column`, `beam`, `slab`, `wall`, `foundation`, `rebar`, `other`, or
  an IFC class such as `IfcDoor`.
- Specific rows beat general ones: GlobalId, then storey and type, then storey,
  then type. Among equally specific rows the last one wins.
- Turkish column names, types and statuses work too (`kat`, `tip`, `durum`,
  `kolon`, `tamamlandı`).
- JSON is a list of objects with the same fields, or a map of GlobalId to
  status.

The percentage is the number of completed elements out of all elements. It is
not weighted by volume or cost.

## Architecture

- `src/ifc`: parsing and storey/type grouping. No three.js or DOM dependency
  outside the worker and its client.
- `src/timeline`: build order and playback, as pure functions.
- `src/viewer`: three.js rendering. Shared geometry is stored once and drawn
  with `BatchedMesh`. `three` is pinned to an exact version because
  `model-batches.ts` relies on its internals.
- `src/export`: real-time canvas recording with `MediaRecorder`.
- `src/progress`: progress file parsing, matching and totals. No UI
  dependency.
- `src/store`, `src/ui`: application state and React components.

The product name is set in `src/config.ts` and in the `<title>` of `index.html`.

## Third-party files

- `tests/fixtures/building-structural.ifc` is `Building-Structural.ifc`
  (IFC 4 ADD2 TC1, Simple-Scene), unmodified, from
  [buildingSMART/Sample-Test-Files](https://github.com/buildingSMART/Sample-Test-Files).
  © buildingSMART International Ltd., licensed under
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
