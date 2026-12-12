import {
  Scene,
  PerspectiveCamera,
  Mesh,
  MeshBasicMaterial,
  BoxGeometry,
  SphereGeometry,
  ConeGeometry,
  TorusGeometry,
} from "../vendor/three.module.js";
import { addValleyScenery } from "./scenery.js";
import { monsterById, MONSTERS } from "./monsters.js";
import {
  buildMonsterModel,
  animateMonsterModel,
  setMonsterFlash,
  disposeMonsterModel,
} from "./monster-models.js";

const LANE_DEPTH = 28;
const LANE_WIDTH = 8;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

// Simulation x grows toward the far end. The camera sits at the ward.
function depthOf(simX, game) {
  const far = Math.max(game.width + 80, game.wardX + 1);
  const t = clamp((simX - game.wardX) / (far - game.wardX), -0.15, 1.15);
  return t * LANE_DEPTH;
}

function acrossOf(drawY, game) {
  const span = Math.max(game.height, 1);
  return ((drawY / span) - 0.5) * LANE_WIDTH;
}

function bodyRadius(enemy) {
  return Math.max(0.28, enemy.r / 46);
}

export function createBattleView(renderer) {
  const scene = new Scene();

  const camera = new PerspectiveCamera(48, 1, 0.1, 80);
  camera.position.set(0, 3.4, -6.2);
  camera.lookAt(0, 0.6, LANE_DEPTH * 0.42);

  addValleyScenery(scene, { laneDepth: LANE_DEPTH });

  const laneBed = new Mesh(
    new BoxGeometry(LANE_WIDTH, 0.12, LANE_DEPTH + 4),
    new MeshBasicMaterial({ color: "#241610" }),
  );
  laneBed.position.set(0, -0.08, LANE_DEPTH * 0.46);
  scene.add(laneBed);

  const ward = new Mesh(
    new TorusGeometry(0.95, 0.07, 10, 28),
    new MeshBasicMaterial({ color: "#f0c27a" }),
  );
  ward.rotation.x = Math.PI / 2;
  ward.position.set(0, 0.55, 0.4);
  scene.add(ward);

  const aegis = new Mesh(
    new SphereGeometry(1.35, 18, 14),
    new MeshBasicMaterial({ color: "#8ef0d0", transparent: true, opacity: 0.28 }),
  );
  aegis.position.set(0, 0.7, 0.4);
  aegis.visible = false;
  scene.add(aegis);

  const bodies = new Map();
  const bolts = [];
  const boltsFree = [];
  const sparks = [];
  const sparksFree = [];
  const boltsGeom = new ConeGeometry(0.11, 0.46, 8);
  boltsGeom.rotateX(Math.PI / 2);
  const sparkGeom = new SphereGeometry(0.06, 6, 6);
  const stormBar = new Mesh(
    new BoxGeometry(0.08, 0.08, 1),
    new MeshBasicMaterial({ color: "#e7ecff" }),
  );
  stormBar.visible = false;
  scene.add(stormBar);
  const stormLinks = [];
  const gust = new Mesh(
    new BoxGeometry(2.4, 0.05, 0.55),
    new MeshBasicMaterial({ color: "#d7efe6", transparent: true, opacity: 0.55 }),
  );
  gust.visible = false;
  scene.add(gust);

  function takeBolt() {
    const mesh = boltsFree.pop();
    if (mesh) {
      mesh.visible = true;
      return mesh;
    }
    const made = new Mesh(boltsGeom, new MeshBasicMaterial({ color: "#ffb089" }));
    scene.add(made);
    return made;
  }

  function takeSpark() {
    const mesh = sparksFree.pop();
    if (mesh) {
      mesh.visible = true;
      return mesh;
    }
    const made = new Mesh(sparkGeom, new MeshBasicMaterial({ color: "#ffb089" }));
    scene.add(made);
    return made;
  }

  function entryFor(enemy) {
    return monsterById(enemy.kind) || MONSTERS[0];
  }

  function modelFor(enemy) {
    let model = bodies.get(enemy.id);
    if (model) return model;
    const entry = entryFor(enemy);
    model = buildMonsterModel(entry);
    model.userData.foeId = enemy.id;
    model.userData.phase = enemy.phase || 0;
    model.userData.x = enemy.x;
    model.userData.seen = 0;
    scene.add(model);
    bodies.set(enemy.id, model);
    return model;
  }

  function syncEnemies(game) {
    const live = new Set();
    for (const enemy of game.enemies) {
      if (enemy.dead) continue;
      live.add(enemy.id);
      let model = modelFor(enemy);
      let step = model.userData.x - enemy.x;
      if (Math.abs(step) > 400 || game.time < model.userData.seen) {
        scene.remove(model);
        disposeMonsterModel(model);
        bodies.delete(enemy.id);
        model = modelFor(enemy);
        step = 0;
      }
      const radius = bodyRadius(enemy);
      model.userData.x = enemy.x;
      const span = Math.max(0, game.time - model.userData.seen);
      model.userData.seen = game.time;
      const pace = span > 0 ? Math.max(0, step) / span : 0;
      model.position.set(acrossOf(enemy.drawY, game), 0, depthOf(enemy.x, game));
      model.scale.setScalar(radius);
      animateMonsterModel(model, game.time + model.userData.phase, pace);
      setMonsterFlash(model, enemy.flash > 0);
    }
    for (const [id, model] of bodies) {
      if (live.has(id)) continue;
      scene.remove(model);
      disposeMonsterModel(model);
      bodies.delete(id);
    }
  }

  function hidePool(active, free) {
    while (active.length) {
      const mesh = active.pop();
      mesh.visible = false;
      free.push(mesh);
    }
  }

  function syncEffects(game) {
    hidePool(bolts, boltsFree);
    hidePool(sparks, sparksFree);
    const lightning = [];
    const gusts = [];
    for (const effect of game.effects) {
      if (effect.kind === "bolt") {
        const mesh = takeBolt();
        mesh.position.set(acrossOf(effect.y, game), 0.55, depthOf(effect.x, game));
        bolts.push(mesh);
      } else if (effect.kind === "spark") {
        const mesh = takeSpark();
        mesh.material.color.set(effect.color || "#ffb089");
        mesh.position.set(acrossOf(effect.y, game), 0.4, depthOf(effect.x, game));
        sparks.push(mesh);
      } else if (effect.kind === "lightning") {
        lightning.push(effect);
      } else if (effect.kind === "gust") {
        gusts.push(effect);
      }
    }

    stormBar.visible = lightning.length > 0;
    for (const link of stormLinks) link.visible = false;
    if (lightning.length) {
      const zs = lightning.map((effect) => depthOf(effect.x, game));
      const xs = lightning.map((effect) => acrossOf(effect.y, game));
      const z0 = Math.min(...zs);
      const z1 = Math.max(...zs);
      const span = Math.max(0.4, z1 - z0);
      stormBar.scale.set(1, 1, span);
      stormBar.position.set(xs.reduce((sum, value) => sum + value, 0) / xs.length, 1.15, (z0 + z1) / 2);
      lightning.forEach((effect, index) => {
        let link = stormLinks[index];
        if (!link) {
          link = new Mesh(
            new BoxGeometry(0.05, 1.4, 0.05),
            new MeshBasicMaterial({ color: "#e7ecff" }),
          );
          scene.add(link);
          stormLinks.push(link);
        }
        link.visible = true;
        link.position.set(acrossOf(effect.y, game), 0.7, depthOf(effect.x, game));
      });
    }

    if (gusts.length) {
      const lead = gusts[0];
      gust.visible = true;
      gust.position.set(acrossOf(lead.y, game), 0.35, depthOf(lead.x, game));
    } else {
      gust.visible = false;
    }
  }

  return {
    resize(width, height, dpr) {
      camera.aspect = Math.max(width, 1) / Math.max(height, 1);
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(dpr);
      renderer.setSize(width, height, false);
    },
    draw(game) {
      const shielded = game.shieldCharges > 0;
      ward.material.color.set(shielded ? "#8ef0d0" : "#f0c27a");
      aegis.visible = shielded;
      if (shielded) aegis.position.z = depthOf(game.wardX, game) + 0.35;
      ward.position.z = depthOf(game.wardX, game) + 0.35;
      syncEnemies(game);
      syncEffects(game);
      renderer.render(scene, camera);
    },
    foes() {
      const rows = [];
      for (const model of bodies.values()) {
        let parts = 0;
        model.traverse((node) => {
          if (node.isMesh) parts += 1;
        });
        rows.push({ id: model.userData.foeId, kind: model.userData.kind, parts });
      }
      return rows;
    },
  };
}
