import * as THREE from "three";
import type { GeometryChunk, InstanceTable, ParsedModel } from "../ifc/types";
import { STATUS_STYLES } from "../progress/status";
import { type Frame, GHOST, HIDDEN, SOLID } from "./visibility";

const GHOST_ALPHA = 0.07;
const OPAQUE_ALPHA = 0.98;
/** Highlights fade in steps, so settled elements stop causing updates. */
const HIGHLIGHT_STEPS = 16;
const HIGHLIGHT_COLOR = new THREE.Color(0xf26a21);
/** Highlight value of the selected element, above all fading steps. */
const SELECTED = 255;
const SELECTED_COLOR = new THREE.Color(0x19b5c9);

/** Stored instead of a status code when an element has its IFC colour. */
const IFC_COLOR = 255;
const STATUS_COLORS = STATUS_STYLES.reduce<THREE.Color[]>((colors, style) => {
  colors[style.code] = new THREE.Color(style.color);
  return colors;
}, []);

/** Internals of three's BatchedMesh; three is pinned to an exact version. */
interface BatchInternals {
  _geometryInfo: unknown[];
  _geometryCount: number;
  _geometryInitialized: boolean;
  _matricesTexture: THREE.DataTexture;
}

interface Batch {
  opaque: THREE.BatchedMesh;
  translucent: THREE.BatchedMesh;
  /** Visible instances per pass; empty passes are skipped. */
  opaqueCount: number;
  translucentCount: number;
  /** Instance id inside the batch -> instance table row. */
  rows: number[];
}

export interface Hit {
  element: number;
  distance: number;
  point: THREE.Vector3;
}

/**
 * GPU representation of a model: per geometry chunk, one opaque and one
 * translucent batch that share vertex buffers and matrices.
 */
export class ModelBatches {
  readonly group = new THREE.Group();
  private readonly batches: Batch[];
  private readonly instances: InstanceTable;
  /** Instance table row -> instance id inside its batch. */
  private readonly batchIds: Uint32Array;
  /** Rows grouped by element: element e owns rowOffsets[e]..rowOffsets[e+1]. */
  private readonly rowsByElement: Uint32Array;
  private readonly rowOffsets: Uint32Array;
  /** What is currently drawn, per element. */
  private readonly states: Uint8Array;
  private readonly highlights: Uint8Array;
  private readonly statuses: Uint8Array;
  private readonly color = new THREE.Color();
  private readonly rgba = new THREE.Vector4();
  private readonly opaqueMaterial = new THREE.MeshLambertMaterial({
    side: THREE.DoubleSide,
  });
  private readonly translucentMaterial = new THREE.MeshLambertMaterial({
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
  });

  /** Copies the chunks to GPU buffers; the caller may drop them afterwards. */
  constructor(model: ParsedModel) {
    this.instances = model.instances;
    this.batchIds = new Uint32Array(model.instances.count);
    const count = model.elements.length;
    [this.rowsByElement, this.rowOffsets] = groupRows(
      model.instances.element,
      count,
    );
    this.states = new Uint8Array(count).fill(HIDDEN);
    this.highlights = new Uint8Array(count);
    this.statuses = new Uint8Array(count).fill(IFC_COLOR);
    const rowsByChunk: number[][] = model.chunks.map(() => []);
    for (let row = 0; row < model.instances.count; row++) {
      rowsByChunk[model.instances.chunk[row]].push(row);
    }
    // Runs of the same geometry are merged into one instanced draw call.
    const { geometry } = model.instances;
    for (const rows of rowsByChunk) {
      rows.sort((a, b) => geometry[a] - geometry[b]);
    }
    this.batches = model.chunks.map((chunk, i) =>
      this.build(chunk, rowsByChunk[i]),
    );
    this.apply({
      states: new Uint8Array(count).fill(SOLID),
      highlights: new Float32Array(count),
      statuses: null,
      selected: null,
    });
  }

  /** Draws a frame. Only elements that differ from the last one are touched. */
  apply({ states, highlights, statuses, selected }: Frame): void {
    for (let element = 0; element < states.length; element++) {
      const state = states[element];
      const highlight =
        element === selected
          ? SELECTED
          : Math.round(highlights[element] * HIGHLIGHT_STEPS);
      const status = statuses ? statuses[element] : IFC_COLOR;
      if (
        state === this.states[element] &&
        highlight === this.highlights[element] &&
        status === this.statuses[element]
      ) {
        continue;
      }
      this.states[element] = state;
      this.highlights[element] = highlight;
      this.statuses[element] = status;
      const end = this.rowOffsets[element + 1];
      for (let i = this.rowOffsets[element]; i < end; i++) {
        this.drawRow(
          this.rowsByElement[i],
          state,
          highlight,
          status,
        );
      }
    }
    for (const { opaque, translucent, opaqueCount, translucentCount } of this
      .batches) {
      opaque.visible = opaqueCount > 0;
      translucent.visible = translucentCount > 0;
    }
  }

  private drawRow(
    row: number,
    state: number,
    highlight: number,
    status: number,
  ): void {
    const { chunk, colors } = this.instances;
    const batch = this.batches[chunk[row]];
    const id = this.batchIds[row];
    const alpha = colors[row * 4 + 3];
    const isOpaque = state === SOLID && alpha >= OPAQUE_ALPHA;
    const isTranslucent = state !== HIDDEN && !isOpaque;

    const { opaque, translucent } = batch;
    batch.opaqueCount += Number(isOpaque) - Number(opaque.getVisibleAt(id));
    batch.translucentCount +=
      Number(isTranslucent) - Number(translucent.getVisibleAt(id));
    opaque.setVisibleAt(id, isOpaque);
    translucent.setVisibleAt(id, isTranslucent);
    if (state === HIDDEN) return;

    if (status === IFC_COLOR) {
      this.color.setRGB(
        colors[row * 4],
        colors[row * 4 + 1],
        colors[row * 4 + 2],
        THREE.SRGBColorSpace,
      );
    } else {
      this.color.copy(STATUS_COLORS[status]);
    }
    if (highlight === SELECTED) this.color.copy(SELECTED_COLOR);
    else this.color.lerp(HIGHLIGHT_COLOR, highlight / HIGHLIGHT_STEPS);
    if (isOpaque) {
      opaque.setColorAt(id, this.color);
    } else {
      const { r, g, b } = this.color;
      const ghostAlpha = Math.min(alpha, GHOST_ALPHA);
      this.rgba.set(r, g, b, state === GHOST ? ghostAlpha : alpha);
      translucent.setColorAt(id, this.rgba);
    }
  }

  /** Nearest solid element on the ray; ghosted ones are see-through. */
  pick(raycaster: THREE.Raycaster): Hit | null {
    let nearest: Hit | null = null;
    for (const { opaque, translucent, rows } of this.batches) {
      for (const hit of raycaster.intersectObjects([opaque, translucent])) {
        if (nearest && hit.distance >= nearest.distance) break;
        if (hit.batchId === undefined) continue;
        const element = this.instances.element[rows[hit.batchId]];
        if (this.states[element] !== SOLID) continue;
        nearest = { element, distance: hit.distance, point: hit.point };
        break;
      }
    }
    return nearest;
  }

  dispose(): void {
    for (const { opaque, translucent } of this.batches) {
      opaque.dispose();
      translucent.dispose();
    }
    this.opaqueMaterial.dispose();
    this.translucentMaterial.dispose();
    this.group.removeFromParent();
  }

  private build(chunk: GeometryChunk, rows: number[]): Batch {
    const { geometry, matrices } = this.instances;
    const opaque = new THREE.BatchedMesh(
      rows.length,
      chunk.positions.length / 3,
      chunk.indices.length,
      this.opaqueMaterial,
    );
    opaque.sortObjects = false;

    for (let g = 0; g < chunk.ranges.length; g += 4) {
      const [vStart, vCount, iStart, iCount] = chunk.ranges.subarray(g, g + 4);
      const source = new THREE.BufferGeometry();
      source.setAttribute(
        "position",
        new THREE.BufferAttribute(
          chunk.positions.subarray(vStart * 3, (vStart + vCount) * 3),
          3,
        ),
      );
      source.setAttribute(
        "normal",
        new THREE.BufferAttribute(
          chunk.normals.subarray(vStart * 3, (vStart + vCount) * 3),
          3,
        ),
      );
      source.setIndex(
        new THREE.BufferAttribute(
          chunk.indices.subarray(iStart, iStart + iCount),
          1,
        ),
      );
      opaque.addGeometry(source);
    }

    const translucent = shareGeometry(opaque, this.translucentMaterial);
    const matrix = new THREE.Matrix4();
    for (const row of rows) {
      const id = opaque.addInstance(geometry[row]);
      translucent.addInstance(geometry[row]);
      opaque.setMatrixAt(id, matrix.fromArray(matrices, row * 16));
      opaque.setVisibleAt(id, false);
      translucent.setVisibleAt(id, false);
      this.batchIds[row] = id;
    }
    opaque.computeBoundingSphere();
    translucent.boundingSphere = opaque.boundingSphere;
    translucent.renderOrder = 1;
    this.group.add(opaque, translucent);
    return { opaque, translucent, opaqueCount: 0, translucentCount: 0, rows };
  }
}

/** Counting sort of instance rows by element. */
function groupRows(
  element: Uint32Array,
  elementCount: number,
): [rows: Uint32Array, offsets: Uint32Array] {
  const offsets = new Uint32Array(elementCount + 1);
  for (const e of element) offsets[e + 1]++;
  for (let e = 0; e < elementCount; e++) offsets[e + 1] += offsets[e];
  const next = offsets.slice();
  const rows = new Uint32Array(element.length);
  element.forEach((e, row) => {
    rows[next[e]++] = row;
  });
  return [rows, offsets];
}

/**
 * Creates a second batch over the same vertex buffers and matrices, so
 * ghosting does not double the model's memory. BatchedMesh has no public API
 * for this; tests/model-batches.test.ts guards the internals used here.
 */
function shareGeometry(
  source: THREE.BatchedMesh,
  material: THREE.Material,
): THREE.BatchedMesh {
  const copy = new THREE.BatchedMesh(source.maxInstanceCount, 1, 1, material);
  copy.sortObjects = false;
  copy.geometry.dispose();
  copy.geometry = source.geometry;
  const from = source as unknown as BatchInternals;
  const to = copy as unknown as BatchInternals;
  to._geometryInfo = from._geometryInfo;
  to._geometryCount = from._geometryCount;
  to._geometryInitialized = true;
  to._matricesTexture.dispose();
  to._matricesTexture = from._matricesTexture;
  return copy;
}
