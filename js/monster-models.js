import {
  Group,
  Mesh,
  MeshLambertMaterial,
  SphereGeometry,
  ConeGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  IcosahedronGeometry,
  OctahedronGeometry,
  TorusGeometry,
  CapsuleGeometry,
  LatheGeometry,
  TorusKnotGeometry,
  TetrahedronGeometry,
  Vector2,
} from "../vendor/three.module.js";

// Body radius is 1. The group origin sits on the lane bed (y = 0) and the
// front faces -z. Scale the group by the foe's world radius and leave the
// origin on the bed. Flying kinds already sit above the bed (lantern highest).

const PALE = "#fff6ea";
const GLOW = 0.45;
const FLASH = 0.9;
const EYE = "#1a120e";
const HORN = "#f3e6c8";
const geoms = new Map();

function geom(key, make) {
  let geometry = geoms.get(key);
  if (!geometry) {
    geometry = make();
    geoms.set(key, geometry);
  }
  return geometry;
}

function part(geometry, color) {
  const mesh = new Mesh(geometry, new MeshLambertMaterial({
    color,
    emissive: color,
    emissiveIntensity: GLOW,
  }));
  mesh.userData.rest = color;
  mesh.userData.glow = GLOW;
  return mesh;
}

function buildWisp(color) {
  const group = new Group();
  const orb = part(geom("wisp-orb", () => new IcosahedronGeometry(0.78, 1)), color);
  orb.position.y = 1.65;
  const tail = part(geom("wisp-tail", () => new ConeGeometry(0.36, 1.25, 10)), "#ffb45a");
  tail.position.set(0, 1.2, 0.72);
  tail.rotation.x = Math.PI * 0.62;
  const eyeGeom = geom("wisp-eye", () => new SphereGeometry(0.14, 8, 6));
  const eyeL = part(eyeGeom, EYE);
  eyeL.position.set(-0.24, 1.78, -0.62);
  const eyeR = part(eyeGeom, EYE);
  eyeR.position.set(0.24, 1.78, -0.62);
  const spark = part(geom("wisp-spark", () => new OctahedronGeometry(0.16, 0)), "#fff1c9");
  spark.position.set(0, 1.85, -0.7);
  group.add(orb, tail, eyeL, eyeR, spark);
  group.userData.animate = (time) => {
    tail.rotation.z = Math.sin(time * 7) * 0.4;
    tail.scale.y = 0.82 + Math.sin(time * 9) * 0.2;
    spark.rotation.y = time * 3;
  };
  return group;
}

function buildBrute(color) {
  const group = new Group();
  const body = part(geom("brute-body", () => new DodecahedronGeometry(0.98, 0)), color);
  body.position.y = 1.02;
  const hornGeom = geom("brute-horn", () => new ConeGeometry(0.18, 0.78, 5));
  const hornL = part(hornGeom, HORN);
  hornL.position.set(-0.46, 1.92, -0.18);
  hornL.rotation.z = 0.45;
  const hornR = part(hornGeom, HORN);
  hornR.position.set(0.46, 1.92, -0.18);
  hornR.rotation.z = -0.45;
  const fistGeom = geom("brute-fist", () => new TetrahedronGeometry(0.42, 0));
  const fistL = part(fistGeom, "#8d5a48");
  fistL.position.set(-1.15, 0.58, -0.25);
  const fistR = part(fistGeom, "#8d5a48");
  fistR.position.set(1.15, 0.58, -0.25);
  group.add(body, hornL, hornR, fistL, fistR);
  group.userData.animate = (time) => {
    const step = Math.sin(time * 3.2);
    fistL.position.z = -0.25 + step * 0.32;
    fistR.position.z = -0.25 - step * 0.32;
    fistL.position.y = 0.58 + Math.abs(step) * 0.12;
    fistR.position.y = 0.58 + Math.abs(step) * 0.12;
  };
  return group;
}

function buildBat(color) {
  const group = new Group();
  const body = part(geom("bat-body", () => new SphereGeometry(0.4, 12, 10)), color);
  body.scale.set(0.85, 0.7, 1.2);
  body.position.y = 1.85;
  const earGeom = geom("bat-ear", () => new ConeGeometry(0.16, 0.62, 4));
  const earL = part(earGeom, color);
  earL.position.set(-0.18, 2.28, -0.05);
  earL.rotation.z = 0.3;
  const earR = part(earGeom, color);
  earR.position.set(0.18, 2.28, -0.05);
  earR.rotation.z = -0.3;
  function wingGeom(key, sign) {
    return geom(key, () => {
      const geometry = new ConeGeometry(0.78, 1.85, 3);
      geometry.rotateZ(-sign * Math.PI / 2);
      geometry.translate(sign * 0.95, 0, 0);
      return geometry;
    });
  }
  const wingL = part(wingGeom("bat-wing-l", -1), "#c94b86");
  wingL.position.set(-0.28, 1.85, 0.05);
  const wingR = part(wingGeom("bat-wing-r", 1), "#c94b86");
  wingR.position.set(0.28, 1.85, 0.05);
  const eye = part(geom("bat-eye", () => new TorusGeometry(0.1, 0.035, 6, 10)), "#ffe14a");
  eye.position.set(0, 1.9, -0.42);
  group.add(body, earL, earR, wingL, wingR, eye);
  group.userData.animate = (time) => {
    const flap = Math.sin(time * 11);
    wingL.rotation.z = flap * 0.7;
    wingR.rotation.z = -flap * 0.7;
  };
  return group;
}

function buildSerpent(color) {
  const group = new Group();
  const segments = [];
  [0.48, 0.4, 0.33, 0.26, 0.18].forEach((radius, index) => {
    const segment = part(
      geom(`serpent-${index}`, () => new SphereGeometry(radius, 10, 8)),
      color,
    );
    segment.position.set(0, index === 0 ? 0.95 : radius + 0.02, index * 0.7);
    segment.userData.baseY = segment.position.y;
    segment.userData.index = index;
    segments.push(segment);
    group.add(segment);
  });
  const head = segments[0];
  const eyeGeom = geom("serpent-eye", () => new SphereGeometry(0.08, 6, 5));
  const eyeL = part(eyeGeom, "#10240e");
  eyeL.position.set(-0.18, 0.12, -0.36);
  const eyeR = part(eyeGeom, "#10240e");
  eyeR.position.set(0.18, 0.12, -0.36);
  const tongue = part(geom("serpent-tongue", () => new ConeGeometry(0.06, 0.46, 4)), "#e23b4a");
  tongue.rotation.x = Math.PI / 2;
  tongue.position.set(0, -0.06, -0.62);
  head.add(eyeL, eyeR, tongue);
  group.userData.animate = (time) => {
    segments.forEach((segment) => {
      segment.position.x = Math.sin(time * 5 - segment.userData.index * 0.85) * 0.34;
      if (segment.userData.index === 0) {
        segment.position.y = segment.userData.baseY + Math.sin(time * 3) * 0.08;
      }
    });
    tongue.rotation.z = Math.sin(time * 9) * 0.45;
  };
  return group;
}

function buildToad(color) {
  const group = new Group();
  const rig = new Group();
  const body = part(geom("toad-body", () => new SphereGeometry(1, 14, 10)), color);
  body.scale.set(1.45, 0.58, 1.1);
  body.position.y = 0.58;
  const eyeGeom = geom("toad-eye", () => new SphereGeometry(0.3, 10, 8));
  const eyeL = part(eyeGeom, "#f4f0c8");
  eyeL.position.set(-0.52, 1.12, -0.42);
  const eyeR = part(eyeGeom, "#f4f0c8");
  eyeR.position.set(0.52, 1.12, -0.42);
  const pupilGeom = geom("toad-pupil", () => new CylinderGeometry(0.1, 0.1, 0.08, 8));
  const pupilL = part(pupilGeom, EYE);
  pupilL.rotation.x = Math.PI / 2;
  pupilL.position.set(-0.52, 1.18, -0.68);
  const pupilR = part(pupilGeom, EYE);
  pupilR.rotation.x = Math.PI / 2;
  pupilR.position.set(0.52, 1.18, -0.68);
  rig.add(body, eyeL, eyeR, pupilL, pupilR);
  const legGeom = geom("toad-leg", () => new CapsuleGeometry(0.18, 0.55, 3, 6));
  const legs = [
    [-1.05, 0.28, -0.4, 0.9],
    [1.05, 0.28, -0.4, -0.9],
    [-1.15, 0.26, 0.55, 1.05],
    [1.15, 0.26, 0.55, -1.05],
  ].map(([x, y, z, roll]) => {
    const leg = part(legGeom, "#8a9a32");
    leg.position.set(x, y, z);
    leg.rotation.z = roll;
    return leg;
  });
  group.add(rig, ...legs);
  let stride = 0;
  let hop = 0;
  let last = null;
  group.userData.animate = (time, pace = 0) => {
    const forward = Math.max(0, pace);
    const dt = last == null || time < last ? 0 : time - last;
    last = time;
    if (forward > 0) stride += forward * dt;
    const leap = 66;
    const into = stride > 0 ? (stride % leap) / leap : 0;
    const crest = into < 0.5 ? into * 2 : (1 - into) * 2;
    const aim = forward > 0 ? crest : 0;
    const settle = Math.min(1, dt / 0.12);
    hop += (aim - hop) * settle;
    if (hop < 1e-3) hop = 0;
    rig.position.y = hop * 0.7;
    const kick = hop * Math.sin(into * Math.PI);
    legs.forEach((leg, index) => {
      const base = index > 1 ? -0.5 : 0.4;
      leg.rotation.x = base - hop * 0.75 + kick * 0.2;
    });
  };
  return group;
}

function buildHound(color) {
  const group = new Group();
  const body = part(geom("hound-body", () => new CapsuleGeometry(0.36, 1.25, 4, 8)), color);
  body.rotation.x = Math.PI / 2;
  body.position.set(0, 0.78, 0.25);
  const head = part(geom("hound-head", () => new SphereGeometry(0.58, 12, 10)), color);
  head.position.set(0, 1.05, -0.62);
  const snout = part(geom("hound-snout", () => new CylinderGeometry(0.3, 0.46, 1.05, 7)), color);
  snout.rotation.x = Math.PI / 2;
  snout.position.set(0, 0.82, -1.45);
  const earGeom = geom("hound-ear", () => new ConeGeometry(0.26, 0.92, 5));
  const earL = part(earGeom, "#6e8496");
  earL.position.set(-0.48, 1.72, -0.5);
  earL.rotation.z = 0.35;
  const earR = part(earGeom, "#6e8496");
  earR.position.set(0.48, 1.72, -0.5);
  earR.rotation.z = -0.35;
  const tail = part(geom("hound-tail", () => new ConeGeometry(0.1, 0.78, 6)), "#d8e2ea");
  tail.position.set(0, 0.95, 1.3);
  tail.rotation.x = -1;
  const legGeom = geom("hound-leg", () => new CylinderGeometry(0.09, 0.12, 0.62, 6));
  const legs = [
    [-0.26, 0.31, -0.28],
    [0.26, 0.31, -0.28],
    [-0.26, 0.31, 0.78],
    [0.26, 0.31, 0.78],
  ].map(([x, y, z]) => {
    const leg = part(legGeom, color);
    leg.position.set(x, y, z);
    return leg;
  });
  const nose = part(geom("hound-nose", () => new SphereGeometry(0.16, 8, 6)), EYE);
  nose.position.set(0, 0.84, -1.98);
  group.add(body, head, snout, earL, earR, tail, nose, ...legs);
  let stride = 0;
  let last = null;
  group.userData.animate = (time, pace = 0) => {
    const forward = Math.max(0, pace);
    const dt = last == null || time < last ? 0 : time - last;
    last = time;
    stride += forward * dt;
    const step = Math.sin(stride * 0.08);
    legs.forEach((leg, index) => {
      const phase = index % 2 === 0 ? 1 : -1;
      leg.rotation.x = phase * step * 0.6;
    });
    tail.rotation.y = Math.sin(time * 6) * 0.5;
    tail.rotation.x = -1 + Math.sin(time * 6) * 0.18;
  };
  return group;
}

function buildLantern(color) {
  const group = new Group();
  const swing = new Group();
  const barrel = part(
    geom("lantern-barrel", () => {
      const points = [];
      for (let i = 0; i <= 10; i += 1) {
        const t = i / 10;
        const rib = 0.42 + Math.sin(t * Math.PI) * 0.4 + (i % 2 === 0 ? 0.04 : 0);
        points.push(new Vector2(rib, (t - 0.5) * 1.7));
      }
      return new LatheGeometry(points, 14);
    }),
    color,
  );
  barrel.position.y = 2.85;
  const cap = part(geom("lantern-cap", () => new CylinderGeometry(0.22, 0.62, 0.32, 8)), "#5c2e18");
  cap.position.y = 3.82;
  const base = part(geom("lantern-base", () => new CylinderGeometry(0.58, 0.34, 0.24, 8)), "#5c2e18");
  base.position.y = 1.9;
  const eye = part(geom("lantern-eye", () => new TorusGeometry(0.2, 0.06, 6, 14)), "#ffe9a0");
  eye.position.set(0, 2.95, -0.86);
  const tongue = part(geom("lantern-tongue", () => new ConeGeometry(0.2, 1.25, 6)), "#e23b4a");
  tongue.rotation.x = Math.PI;
  tongue.position.set(0, 1.15, -0.12);
  const finial = part(geom("lantern-finial", () => new SphereGeometry(0.12, 8, 6)), HORN);
  finial.position.y = 4.1;
  swing.add(barrel, cap, base, eye, tongue, finial);
  group.add(swing);
  group.userData.animate = (time) => {
    const sway = Math.sin(time * 1.6);
    swing.rotation.z = sway * 0.22;
    tongue.rotation.z = sway * 0.4;
    tongue.scale.y = 0.88 + Math.sin(time * 3.2) * 0.14;
  };
  return group;
}

function buildOni(color) {
  const group = new Group();
  const torso = part(geom("oni-torso", () => new CylinderGeometry(0.58, 0.78, 1.4, 8)), color);
  torso.position.y = 0.78;
  const head = part(geom("oni-head", () => new SphereGeometry(0.5, 12, 10)), color);
  head.position.set(0, 1.78, -0.06);
  const hornGeom = geom("oni-horn", () => new ConeGeometry(0.14, 0.9, 6));
  const hornL = part(hornGeom, HORN);
  hornL.position.set(-0.3, 2.35, 0.02);
  hornL.rotation.z = 0.5;
  const hornR = part(hornGeom, HORN);
  hornR.position.set(0.3, 2.35, 0.02);
  hornR.rotation.z = -0.5;
  const armGeom = geom("oni-arm", () => new CapsuleGeometry(0.18, 0.75, 3, 6));
  const armL = part(armGeom, color);
  armL.position.set(-0.92, 1.05, 0.05);
  armL.rotation.z = 0.4;
  const armR = part(armGeom, color);
  armR.position.set(0.95, 1.15, -0.45);
  armR.rotation.x = 0.9;
  const club = part(geom("oni-club", () => new CylinderGeometry(0.14, 0.4, 1.7, 7)), "#6b3a22");
  club.position.set(1.15, 0.7, -1.15);
  club.rotation.x = 0.55;
  const knot = part(geom("oni-knot", () => new TorusKnotGeometry(0.2, 0.07, 28, 6)), "#8d5a30");
  knot.position.set(1.25, 0.12, -1.55);
  group.add(torso, head, hornL, hornR, armL, armR, club, knot);
  group.userData.animate = (time) => {
    const step = Math.sin(time * 2.2);
    armL.rotation.x = step * 0.4;
    club.rotation.z = step * 0.14;
    knot.rotation.y = time * 0.8;
  };
  return group;
}

const BUILDERS = {
  wisp: buildWisp,
  brute: buildBrute,
  bat: buildBat,
  serpent: buildSerpent,
  toad: buildToad,
  hound: buildHound,
  lantern: buildLantern,
  oni: buildOni,
};

export function buildMonsterModel(monster) {
  const id = BUILDERS[monster.id] ? monster.id : "wisp";
  const group = BUILDERS[id](monster.color);
  group.userData.kind = id;
  return group;
}

export function animateMonsterModel(model, time, pace = 0) {
  const animate = model.userData.animate;
  if (animate) animate(time, pace);
}

export function setMonsterFlash(model, flashing) {
  model.traverse((node) => {
    if (!node.isMesh) return;
    if (flashing) {
      node.material.color.set(PALE);
      node.material.emissive.set(PALE);
      node.material.emissiveIntensity = FLASH;
      return;
    }
    node.material.color.set(node.userData.rest);
    node.material.emissive.set(node.userData.rest);
    node.material.emissiveIntensity = node.userData.glow;
  });
}

export function disposeMonsterModel(model) {
  model.traverse((node) => {
    if (node.isMesh) node.material.dispose();
  });
}
