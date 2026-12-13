// Pagina di revisione (solo sviluppo): le cinque tappe su un solo schermo. /inspect.html?only=2 per una sola, a tutto schermo.
import * as THREE from "three";
import { createWorld } from "./world.js";
import { beats } from "./beats.js";

const q = new URLSearchParams(location.search);
const only = q.has("only") ? parseInt(q.get("only")) : -1;
const canvas = document.getElementById("c");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
const W = parseInt(q.get("w")) || innerWidth, H = parseInt(q.get("h")) || innerHeight;
renderer.setSize(W, H, false);
renderer.setScissorTest(true);
renderer.toneMapping = THREE.ACESFilmicToneMapping;

const scene = new THREE.Scene();
const bg = new THREE.Color(0xf1f0ec);
scene.background = bg;
scene.fog = new THREE.FogExp2(bg, 0.045);
const world = createWorld();
scene.add(world.root, world.free);

const cam = new THREE.PerspectiveCamera(30, 1, 0.05, 80);
const list = only >= 0 ? [only] : [0, 1, 2, 3, 4];
const cols = only >= 0 ? 1 : 3, rows = only >= 0 ? 1 : 2;
const w = W / cols, h = H / rows;
list.forEach((bi, i) => {
  const b = beats[bi];
  const x = (i % cols) * w, y = (rows - 1 - Math.floor(i / cols)) * h;
  renderer.setViewport(x, y, w, h);
  renderer.setScissor(x, y, w, h);
  cam.aspect = w / h;
  cam.updateProjectionMatrix();
  cam.position.set(...b.pos);
  cam.lookAt(...b.look);
  world.root.rotation.y = b.yaw;
  world.setState(b.state);
  world.update(3 + i, cam);
  renderer.render(scene, cam);
});
document.body.dataset.ready = "1";
if (q.has("save")) {
  const data = canvas.toDataURL("image/jpeg", 0.9);
  fetch("/__save?name=" + q.get("save"), { method: "POST", body: data }).then((r) => r.text()).then((t) => (document.body.dataset.saved = t));
}
