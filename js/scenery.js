import {
  Mesh,
  SphereGeometry,
  PlaneGeometry,
  DodecahedronGeometry,
  BufferGeometry,
  Float32BufferAttribute,
  MeshBasicMaterial,
  MeshLambertMaterial,
  HemisphereLight,
  DirectionalLight,
  Fog,
  BackSide,
  Color,
} from "../vendor/three.module.js";

const SKY_TOP = "#1b2438";
const HORIZON = "#c4784a";
const DOME_RADIUS = 52;

// Vertex colors blend the dusk stops. One scene.background cannot.
function duskDome() {
  const geometry = new SphereGeometry(DOME_RADIUS, 24, 16);
  const position = geometry.attributes.position;
  const colors = new Float32Array(position.count * 3);
  const top = new Color(SKY_TOP);
  const horizon = new Color(HORIZON);
  const scratch = new Color();
  for (let i = 0; i < position.count; i += 1) {
    const y = position.getY(i);
    const t = Math.min(1, Math.max(0, y / 10));
    scratch.copy(horizon).lerp(top, t);
    scratch.toArray(colors, i * 3);
  }
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  const dome = new Mesh(
    geometry,
    new MeshBasicMaterial({ vertexColors: true, side: BackSide, fog: false }),
  );
  dome.position.set(0, -2, 12);
  return dome;
}

const GROUND_Y = -0.1;
const RIDGE_FOOT = GROUND_Y + 0.02;

// One winding faces the lane from the left. The right side flips it, or the
// slope points away and the camera culls the whole ridge.
function ridgeGeometry(side) {
  const segments = 16;
  const positions = [];
  const indices = [];
  const flip = side > 0;
  const tri = (a, b, c) => {
    if (flip) indices.push(a, c, b);
    else indices.push(a, b, c);
  };
  for (let i = 0; i <= segments; i += 1) {
    const z = -2 + (i / segments) * 36;
    const wave = Math.sin(i * 0.85 + side) * 0.45 + Math.cos(i * 0.37) * 0.25;
    const innerX = side * 5.4;
    const outerX = side * (10.5 + wave * 0.6);
    const crest = 0.55 + wave + Math.sin(i * 1.3) * 0.18;
    positions.push(
      innerX, RIDGE_FOOT, z,
      outerX, RIDGE_FOOT, z,
      side * (7.2 + wave * 0.35), Math.max(0.35, crest), z,
    );
    if (i < segments) {
      const a = i * 3;
      tri(a, a + 3, a + 1);
      tri(a + 1, a + 3, a + 4);
      tri(a, a + 2, a + 3);
      tri(a + 2, a + 5, a + 3);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

const STONES = [
  { x: -5.6, z: 3.2, s: 0.42, ry: 0.4 },
  { x: 5.9, z: 6.4, s: 0.55, ry: 1.1 },
  { x: -6.4, z: 11.5, s: 0.36, ry: 2.2 },
  { x: 6.2, z: 15.2, s: 0.48, ry: 0.7 },
  { x: -5.4, z: 19.8, s: 0.5, ry: 1.8 },
  { x: 5.7, z: 23.6, s: 0.34, ry: 0.2 },
];

export function addValleyScenery(scene, { laneDepth }) {
  scene.background = null;
  scene.fog = new Fog(HORIZON, 16, 42);
  scene.add(duskDome());

  const ground = new Mesh(
    new PlaneGeometry(48, laneDepth + 18),
    new MeshLambertMaterial({ color: "#3a2a28" }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, GROUND_Y, laneDepth * 0.48);
  scene.add(ground);

  const ridgeMat = new MeshLambertMaterial({ color: "#4a342c" });
  scene.add(new Mesh(ridgeGeometry(-1), ridgeMat));
  scene.add(new Mesh(ridgeGeometry(1), ridgeMat));

  const stoneMat = new MeshLambertMaterial({ color: "#5c463c" });
  for (const stone of STONES) {
    const mesh = new Mesh(new DodecahedronGeometry(stone.s, 0), stoneMat);
    mesh.position.set(stone.x, stone.s * 0.55, stone.z);
    mesh.rotation.y = stone.ry;
    scene.add(mesh);
  }

  scene.add(new HemisphereLight("#c4784a", "#2a221c", 0.72));
  const sun = new DirectionalLight("#e8a06a", 0.85);
  sun.position.set(-8, 10, -4);
  scene.add(sun);
}
