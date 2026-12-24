// La casa, il terreno e gli strumenti: tutto geometria costruita qui, nessun modello esterno.
// Unità: metri. Facciata principale verso +z, colmo del tetto lungo x.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { MeshSurfaceSampler } from "three/addons/math/MeshSurfaceSampler.js";

export const LX = 10, LZ = 8, H = 3, T = 0.32, BASE = 0.35;

/* ---------- uniform condivisi da tutti i materiali della casa ---------- */
export const U = {
  uSplit: { value: 20 },      // piano che separa il costruito dalla nuvola di punti
  uThermal: { value: 0 },     // 0 materiale normale, 1 lettura termica
  uClass: { value: 0.9 },     // 0 = A4, 1 = G
  uTime: { value: 0 },
};
export const splitDir = new THREE.Vector3(1, 0.32, -0.25).normalize();

const NOISE = /* glsl */ `
  float hash3(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float noise3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.-2.*f);
    return mix(mix(mix(hash3(i), hash3(i+vec3(1,0,0)), f.x), mix(hash3(i+vec3(0,1,0)), hash3(i+vec3(1,1,0)), f.x), f.y),
               mix(mix(hash3(i+vec3(0,0,1)), hash3(i+vec3(1,0,1)), f.x), mix(hash3(i+vec3(0,1,1)), hash3(i+vec3(1,1,1)), f.x), f.y), f.z); }`;

function patch(mat, heat, depthOnly = false) {
  mat.userData.u = { uHeat: { value: heat }, uVis: { value: 1 } };
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, mat.userData.u, { uDir: { value: splitDir } });
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vW;")
      .replace("#include <project_vertex>", `#include <project_vertex>
        vec4 wp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          wp = instanceMatrix * wp;
        #endif
        vW = (modelMatrix * wp).xyz;`);
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>
        varying vec3 vW; uniform float uSplit, uThermal, uClass, uHeat, uVis, uTime; uniform vec3 uDir;
        ${NOISE}
        vec3 ramp(float t){
          vec3 a = vec3(.02,.09,.30), b = vec3(.13,.10,.52), c = vec3(.80,.06,.22), d = vec3(1.,.40,.03), e = vec3(1.,.90,.45);
          t = clamp(t,0.,1.) * 4.;
          return t < 1. ? mix(a,b,t) : t < 2. ? mix(b,c,t-1.) : t < 3. ? mix(c,d,t-2.) : mix(d,e,t-3.);
        }`)
      .replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>
        if (dot(vW, uDir) > uSplit + (noise3(vW * 1.6) - .5) * 1.5) discard;
        if (uVis < .995 && vW.x > mix(-6.4, 6.4, uVis)) discard;   // il tetto si posa da un capo all'altro`);
    if (!depthOnly) s.fragmentShader = s.fragmentShader.replace("#include <opaque_fragment>", `
        if (uThermal > .001) {
          float lum = clamp(dot(outgoingLight, vec3(.33)), 0., 1.);
          float n = noise3(vW * .9) * .20 + noise3(vW * 3.2) * .07 - .13;
          float up = smoothstep(.2, 6.5, vW.y) * .10;
          float h = mix(.10, uHeat, .25 + .75 * uClass) * (.45 + .62 * uClass) + (n + up) * (.35 + uClass);
          outgoingLight = mix(outgoingLight, ramp(h) * (.62 + .5 * lum), uThermal);
        }
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => "geo" + depthOnly;
  return mat;
}
export function mat(color, heat = 0.4, o = {}) {
  return patch(new THREE.MeshStandardMaterial({ color, roughness: 0.92, metalness: 0, ...o }), heat);
}
function depthMat(m) {
  const d = patch(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), 0, true);
  d.userData.u.uVis = m.userData.u.uVis;
  return d;
}
function mesh(geo, m, shadow = true) {
  const o = new THREE.Mesh(geo, m);
  o.castShadow = shadow; o.receiveShadow = true;
  if (shadow && m.userData.u) o.customDepthMaterial = depthMat(m);
  return o;
}

/* ---------- geometrie di base ---------- */
const box = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z).toNonIndexed();
// Parete con fori: holes = [x, y, w, h] dal bordo sinistro
function wall(w, h, t, holes) {
  const s = new THREE.Shape().moveTo(0, 0).lineTo(w, 0).lineTo(w, h).lineTo(0, h).closePath();
  for (const [x, y, a, b] of holes) s.holes.push(new THREE.Path().moveTo(x, y).lineTo(x, y + b).lineTo(x + a, y + b).lineTo(x + a, y).closePath());
  const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false });
  return g.index ? g.toNonIndexed() : g;
}
const merge = (list) => mergeGeometries(list.map((g) => { const c = g.index ? g.toNonIndexed() : g; c.deleteAttribute("uv"); return c; }));

const W = 1.15, WH = 1.45, SILL = 0.95;
// aperture per piano: lato, posizione lungo la parete, larghezza, davanzale, altezza
const OPEN = [
  { front: [[1.1, SILL, W, WH], [4.45, 0, 1.1, 2.35], [7.6, SILL, W, WH]], back: [[1.4, SILL, W, WH], [6.0, 0, 2.2, 2.35]], left: [[1.6, SILL, W, WH], [5.0, SILL, W, WH]], right: [[1.2, SILL, W, WH], [4.6, 0, 1.6, 2.35]] },
  { front: [[1.1, SILL, W, WH], [4.35, 0.1, 1.3, 2.3], [7.6, SILL, W, WH]], back: [[1.4, SILL, W, WH], [4.4, SILL, W, WH], [7.4, SILL, W, WH]], left: [[1.6, SILL, W, WH], [5.0, SILL, W, WH]], right: [[1.6, SILL, W, WH], [5.0, SILL, W, WH]] },
];
const SIDES = {
  front: { w: LX, m: (g) => g.translate(-LX / 2, 0, LZ / 2 - T) },
  back: { w: LX, m: (g) => g.rotateY(Math.PI).translate(LX / 2, 0, -LZ / 2 + T) },
  left: { w: LZ, m: (g) => g.rotateY(-Math.PI / 2).translate(-LX / 2 + T, 0, -LZ / 2) },
  right: { w: LZ, m: (g) => g.rotateY(Math.PI / 2).translate(LX / 2 - T, 0, LZ / 2) },
};

function storey(level) {
  const walls = [], glass = [], frames = [], shutters = [];
  for (const side in SIDES) {
    const { w, m } = SIDES[side], holes = OPEN[level][side];
    walls.push(m(wall(w, H, T, holes)));
    for (const [x, y, a, b] of holes) {
      const door = y < 0.2, wide = a > 1.5;
      glass.push(m(new THREE.BoxGeometry(a, b, 0.04).translate(x + a / 2, y + b / 2, T * 0.45).toNonIndexed()));
      const f = 0.07, z = T * 0.5, bars = [[a, f, x + a / 2, y + b - f / 2], [a, f, x + a / 2, y + f / 2], [f, b, x + f / 2, y + b / 2], [f, b, x + a - f / 2, y + b / 2], [f * .8, b, x + a / 2, y + b / 2]];
      bars.forEach(([bw, bh, bx, by]) => frames.push(m(new THREE.BoxGeometry(bw, bh, 0.1).translate(bx, by, z).toNonIndexed())));
      if (!door) frames.push(m(new THREE.BoxGeometry(a + 0.3, 0.09, 0.2).translate(x + a / 2, y - 0.04, T + 0.06).toNonIndexed()));
      if (!wide && !(door && level === 0)) for (const s of [-1, 1]) {
        const sw = a / 2, cx = s < 0 ? x - sw / 2 - 0.03 : x + a + sw / 2 + 0.03;
        shutters.push(m(new THREE.BoxGeometry(sw, b, 0.06).translate(cx, y + b / 2, T + 0.04).toNonIndexed()));
        for (let k = 0; k < 9; k++) shutters.push(m(new THREE.BoxGeometry(sw - .14, 0.045, 0.05).translate(cx, y + 0.18 + (k / 8) * (b - 0.36), T + 0.08).toNonIndexed()));
      }
    }
  }
  return { walls: merge(walls), glass: merge(glass), frames: merge(frames), shutters: merge(shutters) };
}

const PH = 2.7, PT = 0.12; // tramezzi
const PART = [
  [box(PT, PH, 3.1, -1.3, 0, 2.1), box(3.4, PH, PT, -3.0, 0, 0.4), box(PT, PH, 2.3, -1.3, 0, -2.5), box(2.0, PH, PT, 0.8, 0, -1.2), box(PT, PH, 2.4, 1.8, 0, -2.4), box(1.6, PH, PT, 3.9, 0, -1.2)],
  [box(PT, PH, 3.2, -1.2, 0, 2.0), box(2.6, PH, PT, -3.4, 0, 0.3), box(PT, PH, 3.0, -1.2, 0, -2.15), box(PT, PH, 3.2, 1.4, 0, 2.0), box(2.4, PH, PT, 3.4, 0, 0.3), box(PT, PH, 3.0, 1.4, 0, -2.15), box(1.4, PH, PT, 0.1, 0, -0.7)],
];
const FURN = [
  [box(2.0, .42, .9, -3.4, 0, 1.0), box(2.0, .5, .25, -3.4, .35, .65), box(1.1, .3, .6, -3.4, 0, 2.3), box(1.5, .74, .9, 3.0, 0, 1.6), ...[-.45, .45].flatMap((x) => [box(.4, .46, .4, 3 + x, 0, .9), box(.4, .46, .4, 3 + x, 0, 2.35)]), box(2.6, .9, .6, 3.2, 0, -3.3), box(.7, 1.9, .65, -4.2, 0, -3.3), box(1.8, .8, .55, -2.6, 0, -3.35)],
  [box(1.7, .5, 2.0, -3.6, 0, 2.4), box(1.7, .9, .1, -3.6, 0, 3.45), box(1.7, .5, 2.0, 3.6, 0, 2.4), box(1.7, .9, .1, 3.6, 0, 3.45), box(.95, .5, 1.9, -4.0, 0, -2.4), box(.6, 2.1, 1.8, -1.75, 0, -2.4), box(1.6, .55, .75, 3.4, 0, -3.2), box(.5, .8, .5, 2.0, 0, -3.3)],
];
const STAIR = Array.from({ length: 13 }, (_, i) => box(1, 0.235 * (i + 1), 0.26, 0.55, 0, 3.2 - i * 0.26));

/* ---------- la casa ---------- */
export function buildHouse({ lite }) {
  const m = {
    wall: mat(0xf1efe8, 0.52), part: mat(0xf1efe8, 0.62), slab: mat(0xdedcd3, 0.42), furn: mat(0xe4ded0, 0.5),
    roof: mat(0xbf6044, 0.46), shutter: mat(0x2c6a55, 0.30), frame: mat(0xfbfaf6, 0.72),
    glass: mat(0x8fb3b0, 0.98, { roughness: 0.18, metalness: 0.1, emissive: 0xffb45c, emissiveIntensity: 0 }),
    ver: mat(0xf1efe8, 0.8), verGlass: mat(0xb9d0cb, 0.96, { transparent: true, opacity: 0.42, roughness: 0.2, depthWrite: false }),
    dem: mat(0xffd21f, 0.4, { transparent: true, opacity: 0.0, depthWrite: false }),
    neu: mat(0xe2371f, 0.4, { transparent: true, opacity: 0.0 }),
  };
  const house = new THREE.Group(), levels = [], sampled = [];

  const base = mesh(merge([box(LX + .7, BASE, LZ + .7, 0, 0, 0), box(2.4, .24, 1.2, 0, 0, LZ / 2 + .85), box(2.0, .12, 1.9, 0, 0, LZ / 2 + 1.0)]), m.slab);
  house.add(base); sampled.push([base, 0.5]);

  for (let l = 0; l < 2; l++) {
    const g = new THREE.Group(); g.position.y = BASE + l * (H + 0.25);
    const s = storey(l);
    const w = mesh(s.walls, m.wall), gl = mesh(s.glass, m.glass, false), fr = mesh(s.frames, m.frame), sh = mesh(s.shutters, m.shutter);
    const p = mesh(merge(PART[l].map((x) => x.clone())), m.part);
    const f = mesh(merge([...FURN[l], ...(l === 0 ? STAIR : [])]), m.furn);
    g.add(w, gl, fr, sh, p, f);
    if (l === 1) {
      const sl = new THREE.Shape().moveTo(-LX / 2 - .06, -LZ / 2 - .06).lineTo(LX / 2 + .06, -LZ / 2 - .06).lineTo(LX / 2 + .06, LZ / 2 + .06).lineTo(-LX / 2 - .06, LZ / 2 + .06).closePath();
      sl.holes.push(new THREE.Path().moveTo(.05, -.1).lineTo(1.05, -.1).lineTo(1.05, -3.3).lineTo(.05, -3.3).closePath());
      const sg = new THREE.ExtrudeGeometry(sl, { depth: .25, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, -.25, 0);
      g.add(mesh(merge([sg]), m.slab));
      // balcone sopra l'ingresso
      const bars = Array.from({ length: 15 }, (_, i) => box(.035, .95, .035, -1.4 + i * .2, 0, LZ / 2 + 1.05));
      for (const x of [-1.4, 1.4]) for (let k = 0; k < 5; k++) bars.push(box(.035, .95, .035, x, 0, LZ / 2 + .15 + k * .2));
      g.add(mesh(merge([box(3, .16, 1.15, 0, -.16, LZ / 2 + .57)]), m.slab));
      g.add(mesh(merge([...bars, box(2.86, .05, .06, 0, .95, LZ / 2 + 1.05), box(.06, .05, 1, -1.4, .95, LZ / 2 + .57), box(.06, .05, 1, 1.4, .95, LZ / 2 + .57)]), m.shutter));
    }
    house.add(g); levels.push(g);
    sampled.push([w, 5], [sh, 1.3], [fr, 1.1], [p, .5]);
  }

  /* tetto: timpani, falde, coppi veri in fila */
  m.roofWall = mat(0xf1efe8, 0.52); m.roofTrim = mat(0x2c6a55, 0.30);
  const roof = new THREE.Group(); roof.position.y = BASE + 2 * H + .25;
  const rise = 2.15, over = .65, run = LZ / 2 + over, slope = Math.atan2(rise, LZ / 2), len = run / Math.cos(slope);
  const gs = new THREE.Shape().moveTo(-LZ / 2, 0).lineTo(LZ / 2, 0).lineTo(0, rise).closePath();
  const gable = (x) => new THREE.ExtrudeGeometry(gs, { depth: T, bevelEnabled: false }).rotateY(Math.PI / 2).translate(x, 0, 0);
  const gables = mesh(merge([gable(-LX / 2), gable(LX / 2 - T), box(LX, .18, LZ, 0, -.02, 0)]), m.roofWall);
  const topY = rise + .12, decks = [], pitch = .285, n = Math.round((LX + over * 1.6) / pitch), rowL = .62, rows = Math.ceil(len / rowL);
  for (const s of [1, -1]) {
    const d = new THREE.BoxGeometry(LX + over * 1.6, .16, len).translate(0, 0, len / 2).rotateX(slope);
    if (s < 0) d.rotateY(Math.PI);
    decks.push(d.translate(0, topY, 0));
  }
  const deck = mesh(merge(decks), m.roof);
  const tile = new THREE.CylinderGeometry(.135, .165, rowL + .07, lite ? 5 : 7, 1, true, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2).scale(1, .72, 1);
  tile.deleteAttribute("uv");
  m.tile = mat(0xc96a4c, 0.46, { side: THREE.DoubleSide });
  const tiles = new THREE.InstancedMesh(tile, m.tile, n * rows * 2);
  const o = new THREE.Object3D(), col = new THREE.Color(); let i = 0;
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const s of [1, -1]) for (let r = 0; r < rows; r++) for (let k = 0; k < n; k++) {
    const d = (r + .5) * rowL;
    o.position.set((k - (n - 1) / 2) * pitch, topY + .09 - Math.sin(slope) * d + rnd() * .012, s * Math.cos(slope) * d);
    o.rotation.set(slope, s > 0 ? 0 : Math.PI, 0, "YXZ"); o.updateMatrix(); tiles.setMatrixAt(i, o.matrix);
    tiles.setColorAt(i++, col.setHSL(.036 + rnd() * .012, .30 + rnd() * .10, .80 + rnd() * .16));
  }
  tiles.castShadow = false; tiles.receiveShadow = true; tiles.frustumCulled = false;
  const ridge = mesh(merge([new THREE.CylinderGeometry(.17, .17, LX + over * 1.6, 10).rotateZ(Math.PI / 2).translate(0, topY + .14, 0)]), m.roof);
  const chimney = mesh(merge([box(.75, 1.7, .6, 2.6, 1.0, -1.5), box(.95, .12, .8, 2.6, 2.7, -1.5), box(.6, .22, .45, 2.6, 2.82, -1.5), box(.98, .1, .84, 2.6, 3.04, -1.5)]), m.roofWall);
  const gutter = mesh(merge([1, -1].map((s) => new THREE.CylinderGeometry(.09, .09, LX + over * 1.6, 8).rotateZ(Math.PI / 2).translate(0, topY - Math.sin(slope) * len - .02, s * (run + .06)))), m.roofTrim);
  roof.add(gables, deck, tiles, ridge, chimney, gutter); house.add(roof);
  sampled.push([deck, 4], [gables, .8], [chimney, .4]);

  /* veranda aggiunta (rosso) e tettoia tolta (giallo) */
  const vx = LX / 2, vw = 3.4, vd = 4.4, vz = -.4, vh = 2.55, posts = [];
  for (let k = 0; k <= 4; k++) { posts.push(box(.1, vh, .1, vx + vw, 0, vz - vd / 2 + k * vd / 4)); if (k < 4) { posts.push(box(.1, vh, .1, vx + .1 + k * vw / 4, 0, vz + vd / 2), box(.1, vh, .1, vx + .1 + k * vw / 4, 0, vz - vd / 2)); } }
  posts.push(box(vw + .1, .12, .12, vx + vw / 2, vh, vz + vd / 2), box(vw + .1, .12, .12, vx + vw / 2, vh, vz - vd / 2), box(.12, .12, vd, vx + vw, vh, vz), box(vw + .1, .5, .1, vx + vw / 2, 0, vz + vd / 2), box(vw + .1, .5, .1, vx + vw / 2, 0, vz - vd / 2), box(.1, .5, vd, vx + vw, 0, vz), box(vw + .3, .12, vd + .3, vx + vw / 2, -.12, vz));
  const vr = new THREE.BoxGeometry(vw + .5, .1, vd + .4).rotateZ(-.1).translate(vx + vw / 2 + .05, vh + .28, vz);
  const ver = new THREE.Group(); ver.position.y = BASE;
  ver.add(mesh(merge([...posts, vr]), m.ver), mesh(merge([box(.03, vh, vd, vx + vw, 0, vz), box(vw, vh, .03, vx + vw / 2, 0, vz + vd / 2), box(vw, vh, .03, vx + vw / 2, 0, vz - vd / 2)]), m.verGlass, false));
  house.add(ver); sampled.push([ver.children[0], .9]);

  const dem = mesh(merge([box(.16, 2.3, 2.4, -4.85, 0, 5.4), box(.16, 2.3, 2.4, -1.95, 0, 5.4), box(2.74, 1.0, .16, -3.4, 0, 6.52), box(.16, 2.2, .16, -3.4, 0, 6.52), new THREE.BoxGeometry(3.5, .16, 2.95).rotateX(.14).translate(-3.4, 2.62, 5.42)]), m.dem, false);
  dem.position.y = .05; house.add(dem);

  /* volume nuovo per il permesso di costruire: cresce dal terreno */
  const nw = 5.4, nh = 5.2, nx = 11.6, nz = -2.6;
  const ng = new THREE.Shape().moveTo(-3, 0).lineTo(3, 0).lineTo(3, nh - 1.2).lineTo(0, nh + .5).lineTo(-3, nh - 1.2).closePath();
  const neu = mesh(merge([new THREE.ExtrudeGeometry(ng, { depth: nw, bevelEnabled: false }).rotateY(Math.PI / 2).translate(nx - nw / 2, 0, nz)]), m.neu);
  neu.add(new THREE.LineSegments(new THREE.EdgesGeometry(neu.geometry, 20), new THREE.LineBasicMaterial({ color: 0x9c1d0c, transparent: true, opacity: 0 })));
  house.add(neu);

  return { house, levels, roof, ver, dem, neu, m, sampled, roofMats: [m.roof, m.tile, m.roofWall, m.roofTrim] };
}

/* ---------- nuvola di punti campionata sulle superfici ---------- */
export function buildCloud(h, count, dpr) {
  h.house.updateMatrixWorld(true);
  const weights = h.sampled.map((s) => s[1]), tot = weights.reduce((a, b) => a + b, 0);
  const pos = [], rnd = [], p = new THREE.Vector3();
  h.sampled.forEach(([me, w]) => {
    const s = new MeshSurfaceSampler(new THREE.Mesh(me.geometry)).build(), n = Math.round(count * w / tot);
    for (let i = 0; i < n; i++) { s.sample(p); p.applyMatrix4(me.matrixWorld); pos.push(p.x, p.y, p.z); rnd.push(Math.random()); }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("aR", new THREE.Float32BufferAttribute(rnd, 1));
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTime: U.uTime, uSplit: U.uSplit, uDir: { value: splitDir }, uSize: { value: 92 * dpr }, uOpacity: { value: 1 }, uIntro: { value: 0 }, uFrom: { value: new THREE.Vector3() }, uA: { value: new THREE.Color(0xe9fff2) }, uB: { value: new THREE.Color(0xffcf3a) } },
    vertexShader: /* glsl */ `
      attribute float aR; uniform float uTime, uSplit, uSize, uIntro; uniform vec3 uFrom, uDir; varying float vA, vB;
      void main(){
        vec3 p = position;
        float d = dot(p, uDir) - uSplit;                       // solo dove il muro non è ancora costruito
        float k = smoothstep(aR * .55, aR * .55 + .45, uIntro);
        p += (1. - k) * vec3(sin(aR * 90.) * 3., -2.5 * aR - 1., cos(aR * 70.) * 3.);
        p += smoothstep(1., 9., d) * vec3(sin(uTime * .5 + aR * 40.), cos(uTime * .4 + aR * 60.), sin(uTime * .45 + aR * 20.)) * .05;
        float r = distance(p, uFrom), w = mod(uTime * 5.5, 34.);
        vB = smoothstep(1.1, 0., abs(r - w)) ;                 // fronte della scansione
        vA = smoothstep(-.7, .5, d) * k * (.42 + .58 * aR);
        vec4 mv = modelViewMatrix * vec4(p, 1.);
        gl_PointSize = uSize * (.5 + aR * .6 + vB * .7) / -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uA, uB; uniform float uOpacity; varying float vA, vB;
      void main(){ float d = length(gl_PointCoord - .5); if (d > .5 || vA < .01) discard;
        gl_FragColor = vec4(mix(uA, uB, vB), vA * uOpacity * smoothstep(.5, .3, d));
        #include <colorspace_fragment>
      }`,
  });
  const pts = new THREE.Points(g, material); pts.frustumCulled = false;
  return pts;
}

/* ---------- terreno con curve di livello ---------- */
export function height(x, z) {
  const r = Math.hypot(x - 2, z), k = THREE.MathUtils.smoothstep(r, 13, 34);
  const n = Math.sin(x * .13 + 1.2) * Math.cos(z * .11 - .5) * 2.1 + Math.sin(x * .05 - z * .07) * 2.6 + Math.sin(z * .19 + x * .07) * .8;
  return k * (n + 1.2);
}
export function buildTerrain(lite) {
  const seg = lite ? 90 : 170, g = new THREE.PlaneGeometry(130, 130, seg, seg).rotateX(-Math.PI / 2), a = g.attributes.position;
  for (let i = 0; i < a.count; i++) a.setY(i, height(a.getX(i), a.getZ(i)));
  g.computeVertexNormals();
  const u = { uGround: { value: new THREE.Color() }, uRef: { value: 1 }, uWarm: { value: 0 }, uBg: { value: new THREE.Color() }, uLine: { value: new THREE.Color() }, uContour: { value: 1 }, uReach: { value: 40 } };
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vW;").replace("#include <project_vertex>", "#include <project_vertex>\nvW = (modelMatrix * vec4(transformed,1.)).xyz;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vW; uniform vec3 uBg, uLine, uGround; uniform float uContour, uReach, uRef, uWarm;")
      .replace("#include <opaque_fragment>", `
        float lit = clamp(dot(outgoingLight, vec3(.299,.587,.114)) / uRef, 0., 1.6);
        outgoingLight = uGround * mix(vec3(.50,.60,.64), vec3(1.), min(lit, 1.)) + uGround * vec3(1.,.72,.38) * max(lit - 1.12, 0.) * uWarm;
        float hh = vW.y / .42, fw = fwidth(hh);
        float l = 1. - smoothstep(0., 1.25, abs(fract(hh - .5) - .5) / max(fw, 1e-4));
        float major = step(.5, 1. - step(.5, mod(floor(hh + .5), 5.)));
        l *= smoothstep(.9, .25, fw) * step(.02, abs(vW.y)) * (.45 + .55 * major);
        outgoingLight = mix(outgoingLight, uLine, l * uContour);
        outgoingLight = mix(outgoingLight, uBg, smoothstep(uReach * .45, uReach, length(vW.xz - vec2(2., 0.))));
        #include <opaque_fragment>`);
  };
  const t = new THREE.Mesh(g, m); t.receiveShadow = true;
  return { mesh: t, mat: m, u };
}

/* ---------- confini catastali: nastri appoggiati al terreno che si disegnano ---------- */
// a sinistra i confini dei vicini sfumano, così non tagliano il testo
export function buildParcels() {
  const lots = [
    [[-9.5, -9], [16.5, -9], [16.5, 9.5], [-9.5, 9.5], [-9.5, -9]],
    [[-9.5, -9], [-27, -11], [-28, 8], [-9.5, 9.5]], [[-9.5, -9], [-11, -26], [6, -27], [5.5, -9]], [[6, -27], [25, -25], [16.5, -9]],
    [[25, -25], [33, -7], [16.5, -9]], [[33, -7], [34, 11], [16.5, 9.5]],
    [[-33, 14], [-10, 15.5], [17, 15.5], [36, 17]], [[-33, 19.5], [-10, 21], [17, 21], [36, 22.5]], [[-10, 21], [-11, 37]], [[8, 21], [9, 38]],
  ];
  const u = { uP: { value: 0 }, uC: { value: new THREE.Color(0x1d5040) }, uO: { value: 1 } };
  const m = new THREE.ShaderMaterial({ uniforms: u, transparent: true, side: THREE.DoubleSide, depthWrite: false,
    vertexShader: "attribute float aT; varying float vT, vX; void main(){ vT = aT; vX = position.x; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }",
    fragmentShader: "uniform float uP,uO; uniform vec3 uC; varying float vT, vX; void main(){ if (vT > uP) discard; gl_FragColor = vec4(uC, uO * smoothstep(-15., -10., vX));\n#include <colorspace_fragment>\n}" });
  const g = new THREE.Group();
  lots.forEach((l, li) => {
    const pts = []; for (let i = 0; i < l.length - 1; i++) { const [a, b] = [l[i], l[i + 1]], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])); for (let k = 0; k <= n; k++) pts.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n, i]); }
    const v = [], t = [], ix = [], w = li ? .06 : .13;
    pts.forEach((p, i) => {
      const q = pts[i + 1] && pts[i + 1][2] === p[2] ? pts[i + 1] : pts[i - 1] || p, sg = pts[i + 1] && pts[i + 1][2] === p[2] ? 1 : -1;
      const dx = (q[0] - p[0]) * sg, dz = (q[1] - p[1]) * sg, L = Math.hypot(dx, dz) || 1, y = height(p[0], p[1]) + .07;
      v.push(p[0] - dz / L * w, y, p[1] + dx / L * w, p[0] + dz / L * w, y, p[1] - dx / L * w); t.push(i / pts.length, i / pts.length);
      if (i) ix.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
    });
    const b = new THREE.BufferGeometry(); b.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); b.setAttribute("aT", new THREE.Float32BufferAttribute(t, 1)); b.setIndex(ix);
    g.add(new THREE.Mesh(b, m));
  });
  return { group: g, u };
}

/* ---------- strumenti e contorno ---------- */
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .7, ...o });
export function buildStation() {
  const g = new THREE.Group(), yellow = std(0xffc21a, { roughness: .5 }), dark = std(0x23282a, { roughness: .45 }), wood = std(0xe9a51b), lens = std(0x0b1416, { roughness: .05, metalness: .6 });
  const add = (geo, m, par = g) => { const x = new THREE.Mesh(geo, m); x.castShadow = true; par.add(x); return x; };
  const from = new THREE.Vector3(0, 1.32, 0);
  for (let i = 0; i < 3; i++) {
    const a = i * Math.PI * 2 / 3 + .4, to = new THREE.Vector3(Math.sin(a) * .72, 0, Math.cos(a) * .72), d = to.clone().sub(from), mid = from.clone().add(to).multiplyScalar(.5), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), d.clone().normalize());
    const leg = add(new THREE.CylinderGeometry(.045, .03, d.length(), 8), wood); leg.position.copy(mid); leg.quaternion.copy(q);
    const tip = add(new THREE.CylinderGeometry(.034, .012, .2, 8), dark); tip.position.copy(to).addScaledVector(d, -.05).setY(.09); tip.quaternion.copy(q);
  }
  add(new THREE.CylinderGeometry(.17, .17, .05, 24).translate(0, 1.34, 0), wood);
  add(new THREE.CylinderGeometry(.11, .13, .1, 20).translate(0, 1.42, 0), dark);
  const head = new THREE.Group(); head.position.y = 1.47; g.add(head);
  add(new THREE.BoxGeometry(.36, .1, .22).translate(0, .05, 0), dark, head);
  add(new THREE.BoxGeometry(.08, .34, .19).translate(-.14, .26, 0), yellow, head);
  add(new THREE.BoxGeometry(.08, .34, .19).translate(.14, .26, 0), yellow, head);
  add(new THREE.BoxGeometry(.05, .13, .06).translate(-.14, .49, 0), dark, head); add(new THREE.BoxGeometry(.05, .13, .06).translate(.14, .49, 0), dark, head);
  add(new THREE.BoxGeometry(.33, .045, .07).translate(0, .57, 0), dark, head);
  const scope = new THREE.Group(); scope.position.y = .3; head.add(scope);
  add(new THREE.BoxGeometry(.17, .21, .22), yellow, scope);
  add(new THREE.CylinderGeometry(.07, .07, .32, 24).rotateX(Math.PI / 2), dark, scope);
  add(new THREE.CylinderGeometry(.055, .055, .325, 24).rotateX(Math.PI / 2), lens, scope);
  g.scale.setScalar(1.75);
  return { group: g, head, scope };
}
export function buildPole(x, z, prism) {
  const g = new THREE.Group(), red = std(0xd8321c), white = std(0xf6f4ee), n = 7, s = .42;
  for (let i = 0; i < n; i++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(.045, .045, s, 10).translate(0, s * (i + .5), 0), i % 2 ? white : red); c.castShadow = true; g.add(c); }
  if (prism) {
    const f = new THREE.Mesh(new THREE.TorusGeometry(.17, .05, 10, 28), std(0xf08a18)); f.position.y = n * s + .16;
    const l = new THREE.Mesh(new THREE.CircleGeometry(.14, 6), std(0xd6ecf0, { roughness: .05, metalness: .8, side: 2 })); l.position.copy(f.position); g.add(f, l);
  }
  g.position.set(x, height(x, z), z);
  return g;
}
export function buildSurroundings(lite) {
  const g = new THREE.Group(), plaster = std(0xe9ece4, { roughness: 1 }), leaf = std(0x4d8a70, { roughness: 1 }), geoH = [], geoT = [[], []], geoK = [[], []];
  const hs = [[-3, -18.5, 9, 7, 5.6, -.05], [15.5, -18, 7, 8, 4, .3], [25.5, 1.5, 8, 8, 5.4, 1.5], [-20, 27.5, 9, 7, 5, .1], [0, 28, 10, 7, 4.2, .05], [20, 29, 8, 8, 6, .1]];
  hs.forEach(([x, z, w, d, h, r]) => {
    const s = new THREE.Shape().moveTo(-d / 2, -2.5).lineTo(d / 2, -2.5).lineTo(d / 2, h).lineTo(0, h + 1.8).lineTo(-d / 2, h).closePath();
    geoH.push(new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }).rotateY(Math.PI / 2).translate(-w / 2, 0, 0).rotateY(r).translate(x, height(x, z), z));
  });
  const ts = [[-8, -6.6, 1.9], [-1.5, -8.6, 1.3], [-13, 12.5, 1.5], [21, 12.8, 1.7], [-16, -12, 2.1], [10, -13, 1.5], [22, -9, 1.7], [-14.5, 24.5, 1.7], [9, 25, 1.4], [29, 24, 1.7]];
  ts.forEach(([x, z, r], i) => { const y = height(x, z);
    const far = +(i > 1); geoK[far].push(new THREE.CylinderGeometry(.1, .14, r * 1.5, 7).translate(x, y + r * .7, z));
    const b = new THREE.SphereGeometry(r, lite ? 18 : 30, lite ? 14 : 22), a = b.attributes.position; for (let k = 0; k < a.count; k++) { const q = 1 + .07 * Math.sin(a.getX(k) * 4 + i) * Math.cos(a.getY(k) * 4) + .05 * Math.sin(a.getZ(k) * 6); a.setXYZ(k, a.getX(k) * q, a.getY(k) * q * 1.12, a.getZ(k) * q); }
    b.computeVertexNormals(); geoT[far].push(b.translate(x, y + r * 2, z)); });
  const bark = std(0x7d6a55), far = new THREE.Group();
  const add = (geo, m, to) => { const x = new THREE.Mesh(merge(geo), m); x.castShadow = x.receiveShadow = true; to.add(x); };
  add(geoT[0], leaf, g); add(geoK[0], bark, g); add(geoH, plaster, far); add(geoT[1], leaf, far); add(geoK[1], bark, far);
  g.add(far);
  return { group: g, far, plaster, leaf };
}
