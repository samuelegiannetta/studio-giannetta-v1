// La scena fissa dietro tutta la pagina. Lo scroll muove la camera tra le tappe, il cursore sposta una luce,
// la sezione Esplora permette di ruotare la casa. Se WebGL non parte resta il poster.
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { createWorld, terrainH } from "./world.js";
import { beats } from "./beats.js";

const LITE = matchMedia("(max-width: 860px), (hover: none)").matches;
const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;

// posa della camera in Esplora: casa al centro, rotabile
const EXPLORE = { pos: [0.3, 1.8, 8.6], look: [0, 0.75, 0], yaw: 0.5 };

const THEMES = {
  rilievo:  { line: 0x1c1c1a, accent: 0xd96d1f, bg: "#f1f0ec" },
  cantiere: { line: 0x1c1c1a, accent: 0xd96d1f, bg: "#e8e3da" },
  classea:  { line: 0x1c1c1a, accent: 0xd96d1f, bg: "#e9eeea" },
};

export function initStage({ lenis }) {
  const canvas = document.getElementById("stage");
  const fail = () => document.body.classList.add("stage-failed");
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: !LITE, powerPreference: "high-performance" });
  } catch { fail(); return null; }
  let dpr = Math.min(devicePixelRatio, LITE ? 1.5 : 1.75);
  renderer.setPixelRatio(dpr);
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.toneMapping = THREE.NoToneMapping;
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); fail(); });

  const bg = new THREE.Color(THEMES.rilievo.bg);
  const scene = new THREE.Scene();
  scene.background = bg;
  scene.fog = new THREE.FogExp2(bg.clone(), 0.045);
  const camera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.05, 80);

  const world = createWorld({ lite: LITE });
  scene.add(world.root, world.free);

  let composer = null;
  if (false) {   // bagliore disattivato: su fondo chiaro laverebbe le linee
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.25, 0.5, 0.25));
    composer.addPass(new OutputPass());
  }

  // ---- storia: una chiave per tappa, scrubbata lungo #story ----
  const b0 = beats[0];
  const st = { px: b0.pos[0], py: b0.pos[1], pz: b0.pos[2], lx: b0.look[0], ly: b0.look[1], lz: b0.look[2], yaw: b0.yaw, ...b0.state };
  const ex = { t: 0 };
  const apply = (b) => ({ px: b.pos[0], py: b.pos[1], pz: b.pos[2], lx: b.look[0], ly: b.look[1], lz: b.look[2], yaw: b.yaw, ...b.state });
  if (!REDUCED) {
    const tl = gsap.timeline({ defaults: { ease: "power1.inOut", duration: 1 } });
    beats.slice(1).forEach((b) => tl.to(st, apply(b)));
    ScrollTrigger.create({ trigger: "#story", start: "top top", end: "bottom bottom", scrub: 1, animation: tl });
  } else {
    Object.assign(st, apply(beats[beats.length - 1]));
  }

  // dopo la storia la scena si oscura dietro le sezioni
  gsap.to(".stage-dim", { opacity: 0.97, ease: "none", scrollTrigger: { trigger: "#story", start: "bottom 90%", end: "bottom 40%", scrub: true } });

  // ---- Esplora ----
  let exploring = false, dragYaw = 0, dragVel = 0, dragging = false, lastX = 0;
  ScrollTrigger.create({ trigger: "#explore", start: "top 70%", end: "bottom 30%", onToggle: (self) => { exploring = self.isActive; document.body.classList.toggle("exploring", exploring); } });
  gsap.fromTo(ex, { t: 0 }, { t: 1, ease: "none", scrollTrigger: { trigger: "#explore", start: "top 90%", end: "top 30%", scrub: true } });
  gsap.fromTo(ex, { t: 1 }, { t: 0, ease: "none", immediateRender: false, scrollTrigger: { trigger: "#explore", start: "bottom 60%", end: "bottom 5%", scrub: true } });

  const dragZone = document.querySelector("#explore .explore__drag");
  dragZone?.addEventListener("pointerdown", (e) => { dragging = true; lastX = e.clientX; dragZone.setPointerCapture(e.pointerId); });
  dragZone?.addEventListener("pointermove", (e) => { if (!dragging) return; dragVel = (e.clientX - lastX) * 0.008; dragYaw += dragVel; lastX = e.clientX; });
  const endDrag = () => { dragging = false; };
  dragZone?.addEventListener("pointerup", endDrag);
  dragZone?.addEventListener("pointercancel", endDrag);

  // ---- luci ----
  const bgTarget = bg.clone();
  let mode = "rilievo";
  function setLightMode(name) {
    const t = THEMES[name];
    if (!t) return;
    world.setTheme(t);
    mode = name;
    const c = new THREE.Color(t.bg);
    gsap.to(bgTarget, { r: c.r, g: c.g, b: c.b, duration: 0.8 });
    document.querySelectorAll("[data-light]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.light === name)));
  }
  document.querySelectorAll("[data-light]").forEach((b) => b.addEventListener("click", () => setLightMode(b.dataset.light)));

  // ---- hotspot: punti del mondo proiettati su etichette HTML ----
  const pole = new THREE.Vector3(4.4, terrainH(4.4, 3.4) + 0.3, 3.4);
  const spots = [
    { el: document.querySelector('[data-hotspot="ape"]'), get: (v) => world.scale.getWorldPosition(v).add(new THREE.Vector3(camera.aspect < 1 ? -0.35 : 0.3, 1.05, 0)) },
    { el: document.querySelector('[data-hotspot="catasto"]'), get: (v) => v.set(-0.5, 0.02, 0.2).applyMatrix4(world.root.matrixWorld) },
    { el: document.querySelector('[data-hotspot="progetto"]'), get: (v) => v.set(-0.75, 0.83, 0.8).applyMatrix4(world.root.matrixWorld) },
    { el: document.querySelector('[data-hotspot="topografia"]'), get: (v) => v.copy(pole).applyMatrix4(world.root.matrixWorld) },
  ];
  const tmp = new THREE.Vector3();
  const phone = matchMedia("(max-width: 860px)");
  spots.forEach((s) => s.el?.addEventListener("click", () => {
    if (!phone.matches) return;
    const on = s.el.classList.contains("is-on");
    spots.forEach((o) => o.el?.classList.toggle("is-on", o === s && !on));
  }));

  const pointer = { x: 0, y: 0 };
  addEventListener("pointermove", (e) => { pointer.x = (e.clientX / innerWidth) * 2 - 1; pointer.y = -(e.clientY / innerHeight) * 2 + 1; }, { passive: true });

  function resize() {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight, false);
    composer?.setSize(innerWidth, innerHeight);
  }
  addEventListener("resize", resize);
  resize();

  const fit = () => (camera.aspect < 0.75 ? 2.2 : camera.aspect < 1 ? 1.7 : camera.aspect < 1.3 ? 1.2 : 1);
  let frames = 0, acc = 0, last = performance.now(), fps = 60;
  const cover = document.querySelector(".stage-cover");
  document.addEventListener("visibilitychange", () => { last = performance.now(); });
  const clock = new THREE.Clock();

  function tick() {
    const now = performance.now(), dt = now - last;
    last = now;
    if (document.hidden || (cover && cover.getBoundingClientRect().top <= 0)) return;
    const t = clock.getElapsedTime();

    acc += dt; frames++;
    if (frames === 90) {
      fps = 1000 / (acc / frames);
      if (fps < 42 && dpr > 1) { dpr = Math.max(1, dpr - 0.25); renderer.setPixelRatio(dpr); resize(); }
      frames = 0; acc = 0;
    }

    const k = fit(), portrait = camera.aspect < 1, m = ex.t;
    scene.fog.density = 0.045 / k;
    const L = (a, b) => a + (b - a) * m;
    camera.position.set(L(st.px, EXPLORE.pos[0]) * k, L(st.py, EXPLORE.pos[1]), L(st.pz, EXPLORE.pos[2]) * k);
    const lx = L(st.lx, EXPLORE.look[0]), ly = L(st.ly, EXPLORE.look[1]), lz = L(st.lz, EXPLORE.look[2]);
    camera.lookAt(portrait ? 0 : lx, ly + (portrait ? 0.5 : 0), portrait ? 0 : lz);

    if (!dragging) { dragVel *= 0.94; dragYaw += dragVel; }
    const idle = REDUCED ? 0 : Math.sin(t * 0.25) * 0.05;
    world.root.rotation.y = L(st.yaw, EXPLORE.yaw) + dragYaw + idle;
    world.root.updateMatrixWorld();

    world.setFocus(exploring ? mode : "rilievo");
    world.setState(st);
    scene.background.lerp(bgTarget, 0.1);
    scene.fog.color.copy(scene.background);
    world.update(t, camera, Math.min(2, Math.abs(lenis?.velocity || 0) * 0.02));

    for (const s of spots) {
      if (!s.el) continue;
      s.get(tmp);
      tmp.project(camera);
      s.el.style.transform = `translate(${(tmp.x * 0.5 + 0.5) * innerWidth}px, ${(-tmp.y * 0.5 + 0.5) * innerHeight}px)`;
      s.el.classList.toggle("is-hidden", !exploring || Math.abs(tmp.x) > 0.92 || Math.abs(tmp.y) > 0.95);
      s.el.classList.toggle("flip", tmp.x > (phone.matches ? 0.2 : s.el.dataset.hotspot === "ape" ? 9 : 0.55));
    }
    composer ? composer.render() : renderer.render(scene, camera);
  }
  renderer.setAnimationLoop(tick);
  tick();
  document.body.classList.add("stage-ready");
  const api = { renderer, scene, camera, world, setLightMode, get fps() { return fps; }, get dpr() { return dpr; }, get dragYaw() { return dragYaw; } };
  if (import.meta.env.DEV) window.__stage = api;
  return api;
}
