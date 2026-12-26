import type { CustomLayerInterface, Map as MapLibreMap } from "maplibre-gl";
import { MercatorCoordinate } from "maplibre-gl";
import * as THREE from "three";
import type { LngLat } from "./engine";

/**
 * A small 3D car, or a van for larger groups, built from simple shapes and drawn by Three.js inside the
 * map's own canvas. It keeps the same size on screen at every zoom.
 */
export interface VehicleLayer extends CustomLayerInterface {
  place(at: LngLat, heading: number): void;
  night(on: boolean): void;
}

/** A side view pushed out to the width of the vehicle. Length runs along z, front forward. */
function hull(outline: [z: number, y: number][], width: number, material: THREE.Material, bevel = 0.09): THREE.Mesh {
  const shape = new THREE.Shape(outline.map(([z, y]) => new THREE.Vector2(z, y)));
  const g = new THREE.ExtrudeGeometry(shape, { depth: width - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 6 });
  g.translate(0, 0, -(width - bevel * 2) / 2);
  g.rotateY(-Math.PI / 2);
  return new THREE.Mesh(g, material);
}

function build(van: boolean): { model: THREE.Group; lamps: THREE.MeshStandardMaterial; beam: THREE.MeshBasicMaterial } {
  const white = new THREE.MeshStandardMaterial({ color: 0xfdfaf3, metalness: 0.25, roughness: 0.35 });
  const saffron = new THREE.MeshStandardMaterial({ color: 0xf08a1c, metalness: 0.2, roughness: 0.4 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x1c2a3d, metalness: 0.6, roughness: 0.15 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x17191f, roughness: 0.85 });
  const steel = new THREE.MeshStandardMaterial({ color: 0xc9ccd2, metalness: 0.8, roughness: 0.3 });
  const lamps = new THREE.MeshStandardMaterial({ color: 0xfff3d0, emissive: 0xffd98a, emissiveIntensity: 0.6 });
  const tail = new THREE.MeshStandardMaterial({ color: 0xb3161b, emissive: 0xb3161b, emissiveIntensity: 0.6 });
  const beam = new THREE.MeshBasicMaterial({ color: 0xffdf9e, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
  const model = new THREE.Group();
  const add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(x, y, z);
    model.add(mesh);
    return mesh;
  };
  const half = van ? 2.65 : 2.2;
  const width = van ? 1.9 : 1.8;
  const top = van ? 2.3 : 1.62;
  // Body, a saffron band around it, and the cabin with its white roof.
  model.add(hull([[-half, 0.42], [half, 0.42], [half, 0.86], [half - 0.12, 1], [-half + 0.05, 1.04]], width, white));
  add(new THREE.BoxGeometry(width + 0.04, 0.13, half * 2 - 0.1), saffron, 0, 0.62, 0);
  const cabin: [number, number][] = van ? [[-half + 0.1, 1], [half - 0.55, 1], [half - 1.05, top], [-half + 0.18, top]] : [[-half + 0.25, 1], [half - 1.15, 1], [half - 1.85, top], [-half + 0.55, top]];
  model.add(hull(cabin, width - 0.16, glass, 0.06));
  const roofFrom = cabin[3][0];
  const roofTo = cabin[2][0];
  add(new THREE.BoxGeometry(width - 0.2, 0.09, roofTo - roofFrom + 0.1), white, 0, top + 0.05, (roofFrom + roofTo) / 2);
  for (const z of van ? [-1.5, -0.3, 0.9] : [-0.75, 0.25]) add(new THREE.BoxGeometry(width - 0.08, top - 1.02, 0.1), white, 0, (top + 1) / 2, z);
  // A roof rack with the pilgrims' bags.
  for (const x of [-0.6, 0.6]) add(new THREE.BoxGeometry(0.05, 0.05, 1.5), steel, x, top + 0.17, -0.55);
  add(new THREE.BoxGeometry(0.62, 0.3, 0.55), saffron, -0.25, top + 0.33, -0.85);
  add(new THREE.BoxGeometry(0.5, 0.24, 0.7), new THREE.MeshStandardMaterial({ color: 0x7b2d26, roughness: 0.8 }), 0.36, top + 0.3, -0.35);
  for (const x of [-0.62, 0.62]) {
    add(new THREE.BoxGeometry(0.34, 0.17, 0.08), lamps, x, 0.8, half + 0.06);
    add(new THREE.BoxGeometry(0.28, 0.17, 0.08), tail, x, 0.82, -half - 0.06);
  }
  add(new THREE.BoxGeometry(width - 0.1, 0.14, 0.14), steel, 0, 0.44, half + 0.06);
  const wheel = new THREE.CylinderGeometry(0.37, 0.37, 0.26, 18).rotateZ(Math.PI / 2);
  const hub = new THREE.CylinderGeometry(0.18, 0.18, 0.28, 12).rotateZ(Math.PI / 2);
  for (const x of [-width / 2 + 0.06, width / 2 - 0.06]) for (const z of [-half * 0.62, half * 0.62]) {
    add(wheel, dark, x, 0.37, z);
    add(hub, steel, x, 0.37, z);
  }
  const shade = add(new THREE.CircleGeometry(1, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.26, depthWrite: false }), 0.15, 0.02, -0.1);
  shade.scale.set(width * 0.72, 1, half * 1.25);
  const light = new THREE.Shape([new THREE.Vector2(-0.7, 0), new THREE.Vector2(0.7, 0), new THREE.Vector2(2.2, 6), new THREE.Vector2(-2.2, 6)]);
  add(new THREE.ShapeGeometry(light).rotateX(Math.PI / 2), beam, 0, 0.06, half);
  return { model, lamps, beam };
}

export function vehicleLayer(o: { van: boolean; /** Length on screen, in pixels. */ size: number }): VehicleLayer {
  let map: MapLibreMap | null = null;
  let renderer: THREE.WebGLRenderer | null = null;
  let at: LngLat = [0, 0];
  let heading = 0;
  let dark = false;
  const camera = new THREE.Camera();
  const scene = new THREE.Scene();
  const { model, lamps, beam } = build(o.van);
  scene.add(model, new THREE.HemisphereLight(0xffffff, 0x9a8f7a, 2.1));
  const sun = new THREE.DirectionalLight(0xfff1d6, 2.4);
  sun.position.set(-40, 90, 60);
  scene.add(sun);
  const long = o.van ? 5.4 : 4.5;
  return {
    id: "vehicle",
    type: "custom",
    renderingMode: "3d",
    onAdd(m, gl) {
      map = m;
      renderer = new THREE.WebGLRenderer({ canvas: m.getCanvas(), context: gl, antialias: true });
      renderer.autoClear = false;
    },
    onRemove() {
      // The canvas belongs to the map, so only our own programs and buffers are given back.
      renderer?.dispose();
      scene.traverse((x) => {
        if (x instanceof THREE.Mesh) x.geometry.dispose();
      });
      renderer = null;
      map = null;
    },
    place(p, h) {
      at = p;
      heading = h;
    },
    night(on) {
      dark = on;
    },
    render(_gl, args) {
      // On a map of the whole country a car would cover a district.
      if (!map || !renderer || map.getZoom() < 7.5) return;
      lamps.emissiveIntensity = dark ? 2.4 : 0.6;
      beam.opacity = dark ? 0.3 : 0;
      const spot = MercatorCoordinate.fromLngLat(at, 0);
      // One pixel of map in Mercator units, at this zoom.
      const scale = (o.size / long) / (512 * 2 ** map.getZoom());
      const world = new THREE.Matrix4()
        .makeTranslation(spot.x, spot.y, spot.z)
        .scale(new THREE.Vector3(scale, -scale, scale))
        .multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2))
        .multiply(new THREE.Matrix4().makeRotationY(Math.PI - (heading * Math.PI) / 180));
      camera.projectionMatrix = new THREE.Matrix4().fromArray(args.defaultProjectionData.mainMatrix as unknown as number[]).multiply(world);
      renderer.resetState();
      renderer.render(scene, camera);
    },
  };
}
