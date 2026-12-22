# Topout

Watch a building go up from its IFC model, storey by storey, and show how far
construction has come. Runs entirely in the browser: files are parsed on your
machine and never uploaded.

**[Open the live demo](https://topout.kaanbeyazkilic.com)**

![Build animation, storey isolation and progress colouring](docs/demo.gif)

## Features

- Open IFC files by drag and drop. Parsing runs in a Web Worker.
- Isolate a storey, with the others transparent or hidden.
- Switch columns, beams, slabs, walls, foundations and rebar on and off.
- Play the build bottom to top or storey by storey, with speed control and a
  timeline.
- Export the animation as WebM video in 1080p or 720p.
- Colour elements by status from a CSV or JSON file, with completion per
  storey.
- Click an element to see its type, material, quantities and property sets,
  with search. They are read on demand, so opening a model stays fast.
- Pin issues with a title and note to a point of the model. Open issues stay
  visible from far away and through walls. They are saved in the browser and
  can be exported and imported as JSON.
- Isometric, front and top views, and focus on a storey.

## Performance

Measured in Chrome on a laptop with Intel Iris Xe graphics:

| Model | Size | Elements | Load time |
|---|---|---|---|
| Clinic, structural | 18 MB | 1,078 | about 2.5 s |
| Schependomlaan | 47 MB | 3,504 | about 2 s |
| Schependomlaan, repeated three times | 145 MB | 10,512 | about 6 s |

The last one is synthetic; a single real model above 100 MB has not been
tested yet.

## Limits

- The build order comes from element height and storey, not from a construction
  schedule.
- Video is recorded in real time, so a busy machine can drop frames.
- The model stays open in memory for property lookups, which takes about three
  to ten times the file size. It is released after five minutes without a
  click and reopened when needed.
- Issues are kept per browser and model file, so clearing site data removes
  them. Export them to keep or share a copy.
- Tested in Chrome only so far.

## Development

Needs Node.js 22 or newer.

```
npm install
npm run dev
npm test
npm run lint
npm run build
```

`npm run build` writes a static site to `dist`. On Cloudflare Pages use the
build command `npm run build` and the output directory `dist`.
`public/_headers` sets a content security policy there that blocks requests to
other servers.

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
- `src/issues`: issue data, file format and storage. No UI dependency.
- `src/progress`: progress file parsing, matching and totals. No UI
  dependency.
- `src/store`, `src/ui`: application state and React components.

The product name is set in `src/config.ts` and in the `<title>` of `index.html`.

## Third-party files

- `public/demo/clinic-structural.ifc.gz` is `Clinic_Structural.ifc` from
  BSI (2020) "Medical-Dental Test Files," buildingSMART International,
  [Community-Sample-Test-Files](https://github.com/buildingsmart-community/Community-Sample-Test-Files),
  licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
  Compressed with gzip and renamed; the model itself is unchanged. It is also
  shown in `docs/demo.gif`. The example progress file next to it is made up.

- `tests/fixtures/building-structural.ifc` is `Building-Structural.ifc`
  (IFC 4 ADD2 TC1, Simple-Scene), unmodified, from
  [buildingSMART/Sample-Test-Files](https://github.com/buildingSMART/Sample-Test-Files).
  © buildingSMART International Ltd., licensed under
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

## License

MIT, see [LICENSE](LICENSE). The third-party files listed above keep their own
license.
