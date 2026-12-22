import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { ParsedModel } from "../ifc/types";
import type { Bounds } from "./bounds";
import { ModelBatches } from "./model-batches";
import type { Frame } from "./visibility";

export type ViewPreset = "iso" | "front" | "top";

const VIEW_DIRECTIONS: Record<ViewPreset, THREE.Vector3> = {
  iso: new THREE.Vector3(1, 0.8, 1).normalize(),
  front: new THREE.Vector3(0, 0, 1),
  // Not perfectly vertical, so the orbit controls keep a stable heading.
  top: new THREE.Vector3(0, 1, 0.0001).normalize(),
};

const FLIGHT_MS = 450;
const FIT_MARGIN = 1.08;
/** Same as --color-mist; opaque, so recorded video has it too. */
const BACKGROUND = 0xedf0f2;

interface Flight {
  start: number;
  fromPosition: THREE.Vector3;
  toPosition: THREE.Vector3;
  fromTarget: THREE.Vector3;
  toTarget: THREE.Vector3;
}

/** Imperative three.js viewer. Draws only when something changed. */
export class Viewer {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(40, 1, 0.1, 1000);
  private readonly controls: OrbitControls;
  private readonly resizeObserver: ResizeObserver;
  private readonly container: HTMLElement;
  private batches: ModelBatches | null = null;
  private grid: THREE.GridHelper | null = null;
  private flight: Flight | null = null;
  private frame = 0;
  private capturing = false;

  constructor(container: HTMLElement) {
    this.container = container;
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(this.renderer.domElement);
    this.scene.background = new THREE.Color(BACKGROUND);

    const sun = new THREE.DirectionalLight(0xffffff, 1.7);
    sun.position.set(0.6, 1, 0.8);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x9aa3ad, 1.9), sun);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.zoomToCursor = true;
    this.controls.addEventListener("change", this.invalidate);
    this.controls.addEventListener("start", this.stopFlight);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();
  }

  setModel(model: ParsedModel, bounds: Bounds): void {
    this.clearModel();
    this.batches = new ModelBatches(model);
    this.scene.add(this.batches.group);

    const span = Math.max(bounds[3] - bounds[0], bounds[5] - bounds[2], 1);
    const cell = 10 ** Math.floor(Math.log10(span / 4));
    const divisions = Math.ceil((span * 2) / cell);
    this.grid = new THREE.GridHelper(
      divisions * cell,
      divisions,
      0xb4bcc4,
      0xd3d9de,
    );
    this.grid.position.y = -span * 0.001;
    this.scene.add(this.grid);
    this.lookAt(bounds, "iso", false);
  }

  show(frame: Frame): void {
    this.batches?.apply(frame);
    this.invalidate();
  }

  /**
   * Switches the canvas to a fixed pixel size for recording. The screen
   * shows it letterboxed, and user input is ignored until `endCapture`.
   */
  beginCapture(width: number, height: number): HTMLCanvasElement {
    const canvas = this.renderer.domElement;
    this.capturing = true;
    this.flight = null;
    this.controls.enabled = false;
    // Keep everything the user framed in view when the video is narrower.
    this.camera.zoom = Math.min(1, width / height / this.camera.aspect);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(width, height, false);
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.style.objectFit = "contain";
    return canvas;
  }

  /** Applies and renders a frame before returning. */
  drawNow(frame: Frame): void {
    this.batches?.apply(frame);
    this.renderer.render(this.scene, this.camera);
  }

  endCapture(): void {
    this.capturing = false;
    this.controls.enabled = true;
    this.camera.zoom = 1;
    this.renderer.domElement.style.objectFit = "";
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.resize();
  }

  /** Frames the bounds from a preset, or from the current direction. */
  lookAt(bounds: Bounds, preset?: ViewPreset, animate = true): void {
    const box = new THREE.Box3(
      new THREE.Vector3(bounds[0], bounds[1], bounds[2]),
      new THREE.Vector3(bounds[3], bounds[4], bounds[5]),
    );
    const target = box.getCenter(new THREE.Vector3());
    const direction = preset
      ? VIEW_DIRECTIONS[preset].clone()
      : this.camera.position.clone().sub(this.controls.target).normalize();
    const distance = this.fitDistance(box, target, direction);
    const position = target.clone().addScaledVector(direction, distance);

    this.camera.near = Math.max(distance / 1000, 0.01);
    this.camera.far = Math.max(distance, this.sceneRadius()) * 20;
    this.camera.updateProjectionMatrix();

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (animate && !reducedMotion) {
      this.flight = {
        start: performance.now(),
        fromPosition: this.camera.position.clone(),
        toPosition: position,
        fromTarget: this.controls.target.clone(),
        toTarget: target,
      };
    } else {
      this.flight = null;
      this.camera.position.copy(position);
      this.controls.target.copy(target);
      this.controls.update();
    }
    this.invalidate();
  }

  clearModel(): void {
    this.batches?.dispose();
    this.batches = null;
    if (this.grid) {
      this.grid.removeFromParent();
      this.grid.dispose();
      this.grid = null;
    }
    this.invalidate();
  }

  dispose(): void {
    cancelAnimationFrame(this.frame);
    this.resizeObserver.disconnect();
    this.clearModel();
    cancelAnimationFrame(this.frame);
    this.controls.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  private readonly invalidate = (): void => {
    if (this.frame === 0 && !this.capturing) this.frame = requestAnimationFrame(this.render);
  };

  private readonly stopFlight = (): void => {
    this.flight = null;
  };

  private readonly render = (now: number): void => {
    this.frame = 0;
    if (this.flight) this.advanceFlight(this.flight, now);
    // Emits "change" while damping, which schedules the next frame.
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
    if (this.flight) this.invalidate();
  };

  private advanceFlight(flight: Flight, now: number): void {
    const t = Math.min(1, Math.max(0, (now - flight.start) / FLIGHT_MS));
    const eased = 1 - (1 - t) ** 3;
    this.camera.position.lerpVectors(
      flight.fromPosition,
      flight.toPosition,
      eased,
    );
    this.controls.target.lerpVectors(
      flight.fromTarget,
      flight.toTarget,
      eased,
    );
    if (t === 1) this.flight = null;
  }

  /** Smallest distance at which every corner of the box is in view. */
  private fitDistance(
    box: THREE.Box3,
    target: THREE.Vector3,
    direction: THREE.Vector3,
  ): number {
    const right = new THREE.Vector3(0, 1, 0).cross(direction).normalize();
    const up = direction.clone().cross(right);
    const tanV = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const tanH = tanV * this.camera.aspect;
    const corner = new THREE.Vector3();
    let distance = 1;
    for (let i = 0; i < 8; i++) {
      corner
        .set(
          i & 1 ? box.max.x : box.min.x,
          i & 2 ? box.max.y : box.min.y,
          i & 4 ? box.max.z : box.min.z,
        )
        .sub(target);
      const depth = corner.dot(direction);
      distance = Math.max(
        distance,
        depth + Math.abs(corner.dot(right)) / tanH,
        depth + Math.abs(corner.dot(up)) / tanV,
      );
    }
    return distance * FIT_MARGIN;
  }

  private sceneRadius(): number {
    if (!this.batches) return 1;
    const sphere = new THREE.Sphere();
    new THREE.Box3().setFromObject(this.batches.group).getBoundingSphere(sphere);
    return Math.max(sphere.radius, 1);
  }

  private resize(): void {
    const { clientWidth: width, clientHeight: height } = this.container;
    if (this.capturing || width === 0 || height === 0) return;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.invalidate();
  }
}
