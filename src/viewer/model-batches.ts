import * as THREE from "three";
import type { GeometryChunk, InstanceTable, ParsedModel } from "../ifc/types";
import { GHOST, HIDDEN, SOLID } from "./visibility";

const GHOST_ALPHA = 0.07;
const OPAQUE_ALPHA = 0.98;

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
  /** Batch instance id -> row in the model's instance table. */
  rows: number[];
}

/**
 * GPU representation of a model: per geometry chunk, one opaque and one
 * translucent batch that share vertex buffers and matrices.
 */
export class ModelBatches {
  readonly group = new THREE.Group();
  private readonly batches: Batch[];
  private readonly instances: InstanceTable;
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
    this.setStates(new Uint8Array(model.elements.length).fill(SOLID));
  }

  /** Applies a HIDDEN / GHOST / SOLID state per element. */
  setStates(states: Uint8Array): void {
    const { element, colors } = this.instances;
    const color = new THREE.Color();
    const rgba = new THREE.Vector4();
    for (const { opaque, translucent, rows } of this.batches) {
      let anyOpaque = false;
      let anyTranslucent = false;
      rows.forEach((row, id) => {
        const state = states[element[row]];
        const alpha = colors[row * 4 + 3];
        const isOpaque = state === SOLID && alpha >= OPAQUE_ALPHA;
        const isTranslucent = state !== HIDDEN && !isOpaque;
        opaque.setVisibleAt(id, isOpaque);
        translucent.setVisibleAt(id, isTranslucent);
        anyOpaque ||= isOpaque;
        anyTranslucent ||= isTranslucent;
        if (isTranslucent) {
          color.setRGB(
            colors[row * 4],
            colors[row * 4 + 1],
            colors[row * 4 + 2],
            THREE.SRGBColorSpace,
          );
          rgba.set(
            color.r,
            color.g,
            color.b,
            state === GHOST ? Math.min(alpha, GHOST_ALPHA) : alpha,
          );
          translucent.setColorAt(id, rgba);
        }
      });
      opaque.visible = anyOpaque;
      translucent.visible = anyTranslucent;
    }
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
    const { geometry, matrices, colors } = this.instances;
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
    const color = new THREE.Color();
    for (const row of rows) {
      const id = opaque.addInstance(geometry[row]);
      translucent.addInstance(geometry[row]);
      opaque.setMatrixAt(id, matrix.fromArray(matrices, row * 16));
      opaque.setColorAt(
        id,
        color.setRGB(
          colors[row * 4],
          colors[row * 4 + 1],
          colors[row * 4 + 2],
          THREE.SRGBColorSpace,
        ),
      );
    }
    opaque.computeBoundingSphere();
    translucent.boundingSphere = opaque.boundingSphere;
    translucent.renderOrder = 1;
    this.group.add(opaque, translucent);
    return { opaque, translucent, rows };
  }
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
