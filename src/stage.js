// Regia: lo scroll sceglie quale "lettura" della casa mostrare, qui si interpolano le letture.
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { U, buildHouse, buildCloud, buildTerrain, buildParcels, buildStation, buildPole, buildSurroundings, height } from "./casa.js";

const LITE = matchMedia("(max-width: 820px), (hover: none)").matches;
const PHONE = matchMedia("(max-width: 760px), (max-aspect-ratio: 9/10) and (hover: none)");
const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;
const rad = THREE.MathUtils.degToRad, clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
const smooth = (t) => t * t * t * (t * (t * 6 - 15) + 10);

/* az/el/d: camera attorno al bersaglio t. ox/oy: dove cade il soggetto nel riquadro (schermo largo). my: in una finestra alta e stretta sul computer; su telefono e tablet decide place(). */
const base = { split: 20, pts: 0, roof: 0, roofVis: 1, up: 0, ver: 1, verRed: 0, dem: 0, thermal: 0, contour: 1, parcel: 0, laser: 0, night: 0, around: 0, tools: 1, sun: 1, reach: 44, md: 1.5, my: .265 };
const FULL = { md: 1.6, az: 33, el: 13, d: 40, t: [1.6, 3.7, 0], ox: .2, oy: .03, bg: 0xffffff, ground: 0xf0f4f2, line: 0xb4c8be, tools: 0 };
/* 0 casa completa, 1 presentazione (la casa non c'è, al suo posto la foto), 2 metà casa e metà rilievo, 3 punti, 4 pianta, 5 sanatoria, 6 titoli edilizi, 7 energia, 8 chiusura */
const HALF = 2, TITLES = 6, END = 8;
const V = [
  FULL,
  { ...FULL, split: -8 },
  { az: 33, el: 13, d: 38, t: [.6, 3.7, 0], ox: .2, oy: .03, split: .7, pts: 1, laser: 1, bg: 0xffffff, ground: 0xf0f4f2, line: 0xb4c8be },
  { az: 33, el: 7, d: 38, t: [1.4, 3.4, 0], ox: .21, oy: .03, split: -14, pts: 1, laser: 1, bg: 0xffffff, ground: 0xf0f4f2, line: 0xa9c1b5, md: 1.5 },
  { az: 0, el: 80, d: 58, t: [2.5, 0, 0], ox: .19, oy: 0, contour: 0, parcel: 1, roofVis: 0, around: 1, bg: 0xffffff, ground: 0xf5f7f6, line: 0xc3d2ca, tools: 0, reach: 70, md: 1.3 },
  { az: 38, el: 20, d: 49, t: [1.7, 3.2, 0], ox: -.2, oy: .01, verRed: 1, dem: .86, bg: 0xccd8dc, ground: 0xdae3e6, line: 0xb0c2c8, tools: 0 },
  { az: 36, el: 21, d: 54, t: [2.6, 3.4, 0], ox: .19, oy: .02, bg: 0xb9d3da, ground: 0xc9dee3, line: 0x98b9c1, tools: 0 },
  { az: 26, el: 12, d: 45, t: [1.9, 3.9, 0], ox: -.21, oy: .02, thermal: 1, contour: .5, bg: 0x0e1b33, ground: 0x142541, line: 0x3c5c86, sun: .55, tools: 0 },
  { az: 26, el: 9, d: 48, t: [1.9, 3.7, 0], ox: -.225, oy: -.02, contour: .7, bg: 0xffffff, ground: 0xf0f4f2, line: 0xb4c8be, sun: .78, tools: 0, my: -.14 },
].map((v) => ({ ...base, ...v, c: { bg: new THREE.Color(v.bg), ground: new THREE.Color(v.ground), line: new THREE.Color(v.line) } }));
const NUM = Object.keys(base).concat("az", "el", "d", "ox", "oy");
export const TONES = ["light", "light", "light", "light", "light", "light", "light", "dark", "light"];

export function initStage({ canvas, getView, labels, onReady }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  let dpr = Math.min(devicePixelRatio, LITE ? 1.75 : 2);
  renderer.setPixelRatio(dpr);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color();
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .04).texture;
  const camera = new THREE.PerspectiveCamera(26, 1, 1, 220);
  const sky = new THREE.HemisphereLight(0xe8f4ff, 0x9fb8a6, .75);
  const sun = new THREE.DirectionalLight(0xfff0d8, 2.5);
  sun.position.set(-17, 25, 21); sun.castShadow = true;
  sun.shadow.mapSize.setScalar(LITE ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 24, bottom: -24, near: 5, far: 80 });
  sun.shadow.bias = -.0004; sun.shadow.normalBias = .035; sun.shadow.radius = 5;
  scene.add(sky, sun, sun.target);
  // luce calda dentro casa, solo di sera
  const lamps = [[-3, 2, 1], [3, 2, 1], [-3, 5.2, 1], [3, 5.2, 1]].map(([x, y, z]) => { const l = new THREE.PointLight(0xffa04a, 0, 9, 1.6); l.position.set(x, y, z); scene.add(l); return l; });

  const H = buildHouse({ lite: LITE }); scene.add(H.house);
  const cloud = buildCloud(H, LITE ? 26000 : 74000, dpr); scene.add(cloud);
  const terrain = buildTerrain(LITE); scene.add(terrain.mesh);
  const parcels = buildParcels(); scene.add(parcels.group);
  const around = buildSurroundings(LITE); scene.add(around.group);

  const tools = new THREE.Group(); scene.add(tools);
  const station = buildStation(), SP = new THREE.Vector3(11.4, 0, 11.6); SP.y = height(SP.x, SP.z);
  station.group.position.copy(SP); tools.add(station.group);
  const poles = [buildPole(4.6, 8.8, true)]; tools.add(...poles);
  const eye = SP.clone().add(new THREE.Vector3(0, 1.77 * 1.75, 0));
  cloud.material.uniforms.uFrom.value.copy(eye);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(.018, .018, 1, 6).rotateX(Math.PI / 2).translate(0, 0, .5), new THREE.MeshBasicMaterial({ color: 0xff5a3c, transparent: true }));
  const dot = new THREE.Mesh(new THREE.SphereGeometry(.09, 12, 12), new THREE.MeshBasicMaterial({ color: 0xff5a3c, transparent: true }));
  tools.add(beam, dot);

  /* --- stato --- */
  const s = { t: new THREE.Vector3(), bg: new THREE.Color(), ground: new THREE.Color(), line: new THREE.Color() };
  let p = getView(), w = 1, h = 1, title = "cila", cls = .9, clsNow = .9, intro = REDUCED ? 1 : 0;
  const ex = { roof: 0, up: 0, part: 0, wall: 0, neu: 0 };      // titolo edilizio scelto
  let yaw = 0, vel = 0, drag = false, lx = 0, sx = 0, sy = 0, turning = false, shadowKey = "";
  const ptr = { x: 0, y: 0, sx: 0, sy: 0 };
  const cPlaster = new THREE.Color(0xf1efe8), cRed = new THREE.Color(0xdc3a22), cPart = new THREE.Color();
  const cPlasterAround = new THREE.Color(0xe9ece4), tmp = new THREE.Vector3(), target = new THREE.Vector3();

  let goals = [];                                              // telefono: punto d'arrivo della casa per ogni vista
  function resize() {
    w = canvas.clientWidth; h = canvas.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h; goals = [];
  }
  new ResizeObserver(resize).observe(canvas); resize();

  /* --- telefono: la casa sta subito sotto il testo, qualunque sia la sua altezza ---
     Ogni vista ha un punto d'arrivo fisso, solve(); tra due viste place() ci va in linea diretta, senza rimbalzi. */
  const copies = [...document.querySelectorAll(".step .copy")], closing = document.querySelector("#preventivo"), probe = new THREE.PerspectiveCamera(), spots = [], aim = new THREE.Vector3(), aimLabel = new THREE.Vector3(), heart = new THREE.Vector3(0, 3.3, 0);
  let under = [], closeH = 0;
  const measure = () => { under = copies.map((e) => e.offsetHeight); under[1] = under[0]; under.push(76); closeH = parseFloat(getComputedStyle(closing).paddingTop); };
  const ro = new ResizeObserver(measure); copies.forEach((e) => ro.observe(e)); ro.observe(closing); measure();
  const spot = (n, x, y, z) => (spots[n] ||= new THREE.Vector3()).set(x, y, z);
  const far = (d, md, nn) => d * md * clamp(.62 / (w / h), .9, 1.35) * (1 + nn * .34);
  const aimAt = (out, t, up, nn) => { out.copy(t); out.x = lerp(out.x, 1, .5) + nn * 3.4; out.y += up * .72; return out; };
  const yOf = (q) => (-tmp.copy(q).project(probe).y * .5 + .5) * h;
  // sagoma della casa (tetto, veranda, tettoia, volume nuovo, confine) vista da una certa camera: riga più alta e più bassa in pixel
  function outline(v, D, at) {
    let n = 0;
    const top = 6.6 + v.up, ridge = lerp(top, 9.1 + v.lift, v.sil), back = -4.2 - (w > 600 ? 7 : 5.2) * v.parcel, front = 4.4 + 2.2 * v.dem;
    for (const x of [-5.7, 5.7]) { spot(n++, x, 0, back); spot(n++, x, 0, front); spot(n++, x, top, -4.4); spot(n++, x, top, 4.4); spot(n++, x, ridge, 0); }
    spot(n++, 2.6, ridge + .6 * v.sil, -1.5); spot(n++, 8.7, 0, 1.9); spot(n++, 5.7 + 8.6 * v.nn, 0, .4); spot(n++, 5.7 + 5.9 * v.nn, 5.8 * v.nn, -2.6);
    look(v, D, at);
    let y0 = 1e9, y1 = -1e9; for (const q of spots) { const y = yOf(q); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    return [y0, y1];
  }
  function look(v, D, at) {
    const az = rad(v.az), el = rad(v.el);
    probe.fov = camera.fov; probe.aspect = w / h; probe.near = camera.near; probe.far = camera.far; probe.updateProjectionMatrix();
    probe.position.set(at.x + D * Math.sin(az) * Math.cos(el), at.y + D * Math.sin(el), at.z + D * Math.cos(az) * Math.cos(el)); probe.lookAt(at); probe.updateMatrixWorld();
  }
  function solve(j, k) {
    const v = V[j], x = j === TITLES ? ex : { up: 0, roof: 0, neu: 0 }, o = { az: v.az, el: v.el, up: x.up, lift: x.roof, sil: v.roofVis, parcel: v.parcel, dem: v.dem, nn: x.neu };
    const at = aimAt(aim, tmp.set(...v.t), x.up, x.neu), D = far(v.d, v.md, x.neu), free = Math.max(90, (j === END ? closeH : innerHeight) - under[j] - 40);
    let room = 1, tip = 0, mid = 0, slack = 0;
    for (let r = 0; r < 3; r++) {
      const [y0, y1] = outline(o, D * room, at); tip = 0; mid = yOf(heart) - y0;                                        // tip: quanto le etichette sporgono sopra la casa
      for (const l of labels) if (l.view === j && l.el.offsetParent && (!l.title || l.title === title)) { tmp.set(...l.at); if (l.lift) tmp.y += x.up; tip = Math.max(tip, y0 - yOf(aimLabel.copy(tmp)) + 64); }
      slack = Math.max(0, free - (y1 - y0 + tip));                                               // spazio che avanza: quasi tutto sotto la casa, dove sta la barra del browser
      const next = clamp(room * (y1 - y0 + tip) / free, 1, 1.6); if (r === 2 || Math.abs(next - room) < .004) break; room = next;
    }
    const g = { room, y: under[j] + 22 + tip + mid + (j === END ? 0 : slack * .1) }, was = goals[j];
    return (goals[j] = was ? { room: lerp(was.room, room, k), y: lerp(was.y, g.y, k) } : g);  // cambiando scheda ci si sposta con calma
  }
  function place(d, k) {
    const { i, f } = s.at, A = solve(i, k), B = solve(i + 1, k), D = d * lerp(A.room, B.room, f);
    look(s, D, target);                                          // il centro della casa va da un arrivo all'altro in linea retta
    return { d: D, oy: (lerp(A.y, B.y, f) - yOf(heart)) / h };
  }

  function mixState() {
    const i = clamp(Math.floor(p), 0, V.length - 2), q = clamp(p - i, 0, 1), f = i !== HALF ? .45 * q + .55 * q * q * (3 - 2 * q) : 1 - (1 - q) * (1 - q), a = V[i], b = V[i + 1];
    s.at = { i, f };
    for (const k of NUM) s[k] = lerp(a[k], b[k], f);
    s.t.set(lerp(a.t[0], b.t[0], f), lerp(a.t[1], b.t[1], f), lerp(a.t[2], b.t[2], f));
    for (const k of ["bg", "ground", "line"]) s[k].copy(a.c[k]).lerp(b.c[k], f);
    // dai punti alla pianta il tetto non c'è mai; torna solo quando la camera è già scesa
    s.rise = s.grow = 1;
    if (i === 0) { s.split = lerp(9, -8, clamp(q / .62, 0, 1)); s.grow = 1 - smooth(clamp((q - .15) / .45, 0, 1)); }                                       // la casa completa si dissolve e lascia il posto alla foto
    if (i === 1) {                                                                                  // via la foto: prima arrivano i punti e gli strumenti, poi metà casa si costruisce
      s.pts = clamp((q - .32) / .3, 0, 1); s.split = lerp(-8, b.split, clamp((q - .5) / .5, 0, 1));
      s.rise = s.grow = smooth(clamp((q - .32) / .45, 0, 1)); s.tools = q > .32 ? 1 : 0; s.laser = clamp((q - .8) / .2, 0, 1);
    }
    if (i === HALF) s.split = q < .85 ? lerp(a.split, -7.6, q / .85) : lerp(-7.6, b.split, (q - .85) / .15);   // poi diventa punti, un po' a ogni scroll
    if (i === 3) s.roofVis = f > .001 ? 0 : 1; else if (i === 4) s.roofVis = clamp((f - .4) / .55, 0, 1);
    s.titles = clamp(1 - Math.abs(p - TITLES) * 1.6, 0, 1);
  }

  function apply(dt, t) {
    mixState();
    const k = REDUCED ? 1 : 1 - Math.exp(-dt * 5.5), on = s.titles;
    const go = (key, v) => { ex[key] += (v - ex[key]) * k; if (Math.abs(v - ex[key]) < .0004) ex[key] = v; };
    go("roof", title === "cila" ? 5.6 : 0); go("up", title === "cila" ? 3.1 : 0);
    go("part", title === "cila" ? 1 : 0); go("wall", title === "scia" ? 1 : 0); go("neu", title === "permesso" ? 1 : 0);
    clsNow += (cls - clsNow) * k;

    scene.background.copy(s.bg);
    terrain.u.uBg.value.copy(s.bg); terrain.u.uLine.value.copy(s.line); terrain.u.uContour.value = s.contour; terrain.u.uReach.value = s.reach;
    terrain.u.uGround.value.copy(s.ground);
    const day = s.sun;
    sun.intensity = 2.15 * day; sky.intensity = lerp(.4, .8, day); scene.environmentIntensity = lerp(.1, .3, day);
    terrain.u.uRef.value = (sun.intensity * .64 + sky.intensity * .93) / Math.PI;   // luce attesa sul piano: il colore scelto resta quello
    terrain.u.uWarm.value = s.night;

    U.uSplit.value = s.split; U.uThermal.value = s.thermal; U.uClass.value = clsNow; U.uTime.value = REDUCED ? 0 : t;
    cloud.visible = s.pts > .01; cloud.material.uniforms.uOpacity.value = s.pts; cloud.material.uniforms.uIntro.value = intro;

    H.roof.position.y = H.roof.userData.y0 + s.roof + ex.roof * on; H.roof.visible = s.roofVis > .01;
    H.levels[1].position.y = H.levels[1].userData.y0 + s.up + ex.up * on;
    for (const m of H.roofMats) m.userData.u.uVis.value = s.roofVis;

    H.m.part.color.copy(cPlaster).lerp(cRed, ex.part * on);
    H.m.wall.color.copy(cPlaster).lerp(cRed, ex.wall * on * .92); H.m.roofWall.color.copy(H.m.wall.color);
    H.m.ver.color.copy(cPlaster).lerp(cRed, s.verRed); H.m.verGlass.color.set(0xb9d0cb).lerp(cRed, s.verRed * .9); H.m.verGlass.opacity = .42 + .2 * s.verRed;
    H.m.dem.opacity = s.dem; H.dem.visible = s.dem > .01;
    const nn = ex.neu * on; H.neu.visible = nn > .01; H.neu.scale.y = Math.max(.001, nn); H.m.neu.opacity = .86 * Math.min(1, nn * 3); H.neu.children[0].material.opacity = nn;
    H.m.glass.emissiveIntensity = s.night * 1.35; for (const l of lamps) l.intensity = s.night * 16;

    parcels.u.uP.value = s.parcel * 1.02; parcels.group.visible = s.parcel > .01; parcels.group.children.forEach((c, i) => { c.visible = !i || w / h > .9; });
    around.far.visible = s.around > .02 && w / h > .9; around.far.scale.y = Math.max(.01, s.around); around.plaster.color.copy(cPlasterAround).lerp(s.ground, .5); around.leaf.color.copy(s.ground).lerp(cPart.set(0x3f8468), .6 * day);
    for (const o of around.group.children) if (o !== around.far) { o.visible = s.grow > .01; o.position.y = (s.grow - 1) * 9; }   // gli alberi vicini vanno e vengono con la casa
    tools.visible = s.tools > .3; tools.position.y = (s.rise - 1) * 6;                              // salgono dal terreno

    // raggio della stazione: spazzola la facciata
    const L = s.laser * s.tools; beam.visible = dot.visible = L > .02;
    if (beam.visible) {
      const a = REDUCED ? 1.1 : t * .55; tmp.set(-1.5 + 6.2 * (.5 + .5 * Math.sin(a)), 1.3 + 4.6 * (.5 + .5 * Math.sin(a * 2.3 + 1)), 4.06);
      dot.position.copy(tmp); beam.position.copy(eye); beam.lookAt(tmp); beam.scale.z = eye.distanceTo(tmp);
      beam.material.opacity = .75 * L; dot.material.opacity = L;
      station.head.rotation.y = Math.atan2(tmp.x - eye.x, tmp.z - eye.z); station.scope.rotation.x = Math.atan2(eye.y - tmp.y, Math.hypot(tmp.x - eye.x, tmp.z - eye.z));
    }

    // camera
    const tall = w / h < .9, mid = !tall && w / h < 1.35;
    if (!drag) { vel *= Math.exp(-dt * 3.2); yaw += vel * dt; yaw *= Math.exp(-dt * (.22 + Math.min(3, Math.abs((getView() ?? p) - p) * 4))); }
    ptr.sx += (ptr.x - ptr.sx) * k * .5; ptr.sy += (ptr.y - ptr.sy) * k * .5;
    const free = s.el > 60 ? 0 : 1;
    const az = rad(s.az + (free ? ptr.sx * 3.5 : 0)) + yaw * (s.el > 60 ? .25 : 1) - (1 - smooth(intro)) * .55, el = rad(clamp(s.el - ptr.sy * 1.6 * free, 4, 86));
    let d = s.d * (tall ? s.md * clamp(.62 / (w / h), .9, 1.35) : mid ? 1.25 : 1) * (1 + (1 - smooth(intro)) * .12) * (1 + nn * (tall ? .34 : .14));
    target.copy(s.t); if (tall) target.x = lerp(target.x, 1, .5); target.y += ex.up * on * .72; target.x += nn * (tall ? 3.4 : 2.6);
    const fit = tall && PHONE.matches ? place(d, k) : null; if (fit) d = fit.d;
    camera.position.set(target.x + d * Math.sin(az) * Math.cos(el), target.y + d * Math.sin(el), target.z + d * Math.cos(az) * Math.cos(el));
    camera.lookAt(target);
    const ox = tall ? 0 : s.ox * (mid ? .9 : 1) + s.parcel * clamp((1280 - w) / 1280, 0, .3) * .42, oy = fit ? fit.oy : tall ? s.my : s.oy;
    camera.setViewOffset(w, h, -ox * w, -oy * h, w, h);
    camera.updateMatrixWorld();

    // ombre: si ricalcolano solo quando qualcosa si muove davvero
    const key = [s.split, H.roof.position.y, H.levels[1].position.y, s.roofVis, nn, s.around, s.grow].map((v) => v.toFixed(2)).join();
    if (key !== shadowKey) { shadowKey = key; renderer.shadowMap.needsUpdate = true; }

    for (const l of labels) {
      const a = clamp(1 - Math.abs(p - l.view) * 3.2, 0, 1) * (l.title && title !== l.title ? 0 : 1) * clamp(1.5 - Math.abs(yaw) * 1.8, 0, 1);
      l.el.style.opacity = a.toFixed(2); if (a < .01) { l.el.style.visibility = "hidden"; continue; }
      tmp.set(...l.at); if (l.lift) tmp.y += ex.up * on; tmp.project(camera);
      const x = (tmp.x * .5 + .5) * w, y = (-tmp.y * .5 + .5) * h;
      l.el.style.visibility = x < 8 || x > w - 8 || y < 70 || y > h - 20 ? "hidden" : "visible";
      l.el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`;
      const chip = l.el.firstElementChild, half = (l.half ||= chip.offsetWidth / 2) + 10;      // l'etichetta resta dentro lo schermo
      chip.style.marginLeft = `${(clamp(x, half, w - half) - x).toFixed(1)}px`;
    }
  }
  H.roof.userData.y0 = H.roof.position.y; H.levels[1].userData.y0 = H.levels[1].position.y;

  /* --- trascina per girare --- */
  const pad = document.querySelector("[data-spin]");
  pad.addEventListener("pointerdown", (e) => { if (e.target.closest("a,button,input,label,.keep")) return; drag = true; lx = sx = e.clientX; sy = e.clientY; turning = e.pointerType !== "touch"; vel = 0; pad.setPointerCapture(e.pointerId); document.body.classList.add("dragging"); });
  pad.addEventListener("pointermove", (e) => { if (!drag) return;
    if (!turning) { const ax = Math.abs(e.clientX - sx), ay = Math.abs(e.clientY - sy); if (Math.max(ax, ay) < 4) return; if (ay >= ax) return end(); turning = true; }   // col dito: di lato gira la casa, in verticale scorre
    const dx = (e.clientX - lx) * -.0055; lx = e.clientX; yaw += dx; vel = vel * .6 + dx * 24; });
  const end = () => { drag = false; document.body.classList.remove("dragging"); };
  pad.addEventListener("pointerup", end); pad.addEventListener("pointercancel", end);
  if (!LITE && !REDUCED) addEventListener("pointermove", (e) => { ptr.x = e.clientX / innerWidth * 2 - 1; ptr.y = e.clientY / innerHeight * 2 - 1; }, { passive: true });

  /* --- ciclo: fermo quando il palco non si vede --- */
  let last = performance.now(), T0 = 0, n = 0, acc = 0, first = true;
  function tick(now) {
    const dt = Math.min(.05, (now - last) / 1000), raw = now - last; last = now;
    const v = getView(); if (document.hidden || v === null) return;
    T0 += dt; if (intro < 1) intro = Math.min(1, intro + dt / 2.6);
    p = REDUCED ? Math.round(v) : Math.abs(v - p) > 1.6 ? v : p + (v - p) * (1 - Math.exp(-dt * 7));
    apply(dt, T0);
    renderer.render(scene, camera);
    if (first) { first = false; onReady?.(); }
    if (raw < 200) { acc += raw; if (++n === 80) { const fps = 1000 / (acc / n); api.fps = fps; if (fps < 40 && dpr > 1) { dpr = Math.max(1, dpr - .35); renderer.setPixelRatio(dpr); resize(); } n = 0; acc = 0; } }
  }
  const api = {
    fps: 0, renderer, camera, get p() { return p; }, get yaw() { return yaw; },
    setTitle(v) { title = v; }, setClass(v) { cls = v; },
    snap() { p = getView() ?? p; intro = 1; goals = []; Object.assign(ex, { roof: title === "cila" ? 5.6 : 0, up: title === "cila" ? 3.1 : 0, part: +(title === "cila"), wall: +(title === "scia"), neu: +(title === "permesso") }); clsNow = cls; apply(.016, T0 += .016); renderer.render(scene, camera); },
  };
  renderer.setAnimationLoop(tick);
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); document.body.classList.replace("has3d", "no3d"); });
  return api;
}
