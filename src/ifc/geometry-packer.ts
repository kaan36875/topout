import type { GeometryChunk } from "./types";

const MAX_CHUNK_VERTICES = 1_000_000;

interface Pending {
  vertices: Float32Array;
  indices: Uint32Array;
}

export interface PackedLocation {
  chunk: number;
  geometry: number;
}

/**
 * Packs unique geometries into chunks of bounded size, so no single buffer
 * has to hold a whole large model.
 */
export class GeometryPacker {
  readonly chunks: GeometryChunk[] = [];
  private pending: Pending[] = [];
  private vertexCount = 0;
  private indexCount = 0;

  /** `vertices` is interleaved position + normal; both arrays are kept. */
  add(vertices: Float32Array, indices: Uint32Array): PackedLocation {
    const count = vertices.length / 6;
    if (
      this.pending.length > 0 &&
      this.vertexCount + count > MAX_CHUNK_VERTICES
    ) {
      this.flush();
    }
    this.pending.push({ vertices, indices });
    this.vertexCount += count;
    this.indexCount += indices.length;
    return { chunk: this.chunks.length, geometry: this.pending.length - 1 };
  }

  finish(): GeometryChunk[] {
    this.flush();
    return this.chunks;
  }

  private flush(): void {
    if (this.pending.length === 0) return;
    const positions = new Float32Array(this.vertexCount * 3);
    const normals = new Float32Array(this.vertexCount * 3);
    const indices = new Uint32Array(this.indexCount);
    const ranges = new Uint32Array(this.pending.length * 4);
    let v = 0;
    let i = 0;
    this.pending.forEach((geometry, g) => {
      const source = geometry.vertices;
      const count = source.length / 6;
      ranges.set([v, count, i, geometry.indices.length], g * 4);
      for (let k = 0; k < count; k++) {
        const to = (v + k) * 3;
        const from = k * 6;
        positions[to] = source[from];
        positions[to + 1] = source[from + 1];
        positions[to + 2] = source[from + 2];
        normals[to] = source[from + 3];
        normals[to + 1] = source[from + 4];
        normals[to + 2] = source[from + 5];
      }
      indices.set(geometry.indices, i);
      v += count;
      i += geometry.indices.length;
    });
    this.chunks.push({ positions, normals, indices, ranges });
    this.pending = [];
    this.vertexCount = 0;
    this.indexCount = 0;
  }
}
