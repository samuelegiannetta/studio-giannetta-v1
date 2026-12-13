// La scena procedurale dello Studio: terreno con curve di livello, planimetria che si traccia,
// casa in sezione che si costruisce, scala energetica A-G. Nessun file esterno: tutto geometria.
import * as THREE from "three";

const GREEN = 0x1c1c1a;   // inchiostro (nome storico della costante)
const ORANGE = 0xd96d1f;

// ---------- altezza del terreno ----------
export function terrainH(x, z) {
  const r = Math.hypot(x, z);
  let h =
    0.55 * Math.sin(x * 0.42 + 0.6) * Math.cos(z * 0.36) +
    0.25 * Math.sin(x * 0.95 + z * 0.7) +
    0.012 * r * r;
  const pad = THREE.MathUtils.smoothstep(r, 1.9, 4.2);   // piano d'imposta piatto sotto la casa
  return h * pad - 0.02;
}

// ---------- curve di livello (marching squares) ----------
function contours(size, n, step) {
  const pts = [];
  const hv = [];
  const half = size / 2, d = size / n;
  for (let j = 0; j <= n; j++) {
    hv[j] = [];
    for (let i = 0; i <= n; i++) hv[j][i] = terrainH(-half + i * d, -half + j * d);
  }
  const out = [];
  const lerp = (a, b, va, vb, L) => a + ((L - va) / (vb - va)) * (b - a);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x0 = -half + i * d, z0 = -half + j * d, x1 = x0 + d, z1 = z0 + d;
      const a = hv[j][i], b = hv[j][i + 1], c = hv[j + 1][i + 1], e = hv[j + 1][i];
      const lo = Math.min(a, b, c, e), hi = Math.max(a, b, c, e);
      for (let L = Math.ceil(lo / step) * step; L <= hi; L += step) {
        const cr = [];
        if ((a < L) !== (b < L)) cr.push([lerp(x0, x1, a, b, L), z0]);
        if ((b < L) !== (c < L)) cr.push([x1, lerp(z0, z1, b, c, L)]);
        if ((e < L) !== (c < L)) cr.push([lerp(x0, x1, e, c, L), z1]);
        if ((a < L) !== (e < L)) cr.push([x0, lerp(z0, z1, a, e, L)]);
        for (let k = 0; k + 1 < cr.length; k += 2) {
          out.push(cr[k][0], L + 0.004, cr[k][1], cr[k + 1][0], L + 0.004, cr[k + 1][1]);
        }
      }
    }
  }
  return new Float32Array(out);
}

// ---------- linee che si tracciano ----------
class Drawn {
  constructor(color, opacity = 1) {
    this.pos = [];
    this.color = color;
    this.opacity = opacity;
  }
  seg(a, b, parts = 10) {
    for (let k = 0; k < parts; k++) {
      const t0 = k / parts, t1 = (k + 1) / parts;
      this.pos.push(
        a[0] + (b[0] - a[0]) * t0, a[1] + (b[1] - a[1]) * t0, a[2] + (b[2] - a[2]) * t0,
        a[0] + (b[0] - a[0]) * t1, a[1] + (b[1] - a[1]) * t1, a[2] + (b[2] - a[2]) * t1
      );
    }
    return this;
  }
  rect(y, x0, z0, x1, z1) {
    this.seg([x0, y, z0], [x1, y, z0]).seg([x1, y, z0], [x1, y, z1]).seg([x1, y, z1], [x0, y, z1]).seg([x0, y, z1], [x0, y, z0]);
    return this;
  }
  build(sortByY = false) {
    let p = this.pos;
    if (sortByY) {
      const segs = [];
      for (let i = 0; i < p.length; i += 6) segs.push(p.slice(i, i + 6));
      segs.sort((s, t) => Math.min(s[1], s[4]) - Math.min(t[1], t[4]));
      p = segs.flat();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
    this.total = p.length / 3;
    const m = new THREE.LineSegments(
      g,
      new THREE.LineBasicMaterial({ color: this.color, transparent: true, opacity: this.opacity, depthWrite: false, blending: THREE.NormalBlending })
    );
    m.frustumCulled = false;
    this.mesh = m;
    return m;
  }
  progress(t) {
    const n = Math.floor(THREE.MathUtils.clamp(t, 0, 1) * (this.total / 2)) * 2;
    this.mesh.geometry.setDrawRange(0, n);
    this.mesh.visible = n > 0;
  }
}

// ---------- particelle: polvere di luce che sale ----------
function glowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d");
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, "rgba(255,255,255,1)");
  gr.addColorStop(0.35, "rgba(255,255,255,.35)");
  gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

function dust(count, color, size) {
  const g = new THREE.BufferGeometry();
  const p = new Float32Array(count * 3), s = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    p[i * 3] = (Math.random() - 0.5) * 14;
    p[i * 3 + 1] = Math.random() * 6;
    p[i * 3 + 2] = (Math.random() - 0.5) * 14;
    s[i] = 0.4 + Math.random();
  }
  g.setAttribute("position", new THREE.BufferAttribute(p, 3));
  g.setAttribute("aSeed", new THREE.BufferAttribute(s, 1));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.NormalBlending,
    uniforms: { uTime: { value: 0 }, uBoost: { value: 0 }, uColor: { value: new THREE.Color(color) }, uSize: { value: size }, uMap: { value: glowTexture() } },
    vertexShader: /* glsl */ `
      attribute float aSeed; uniform float uTime, uBoost, uSize; varying float vA;
      void main(){
        vec3 p = position;
        p.y = mod(p.y + uTime * (0.08 + uBoost * 0.25) * aSeed, 6.0);
        p.x += sin(uTime * 0.2 * aSeed + p.z) * 0.15;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = uSize * aSeed / -mv.z;
        vA = smoothstep(0.0, 0.8, p.y) * smoothstep(6.0, 4.2, p.y) * smoothstep(16.0, 4.0, -mv.z);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor; uniform sampler2D uMap; varying float vA;
      void main(){ gl_FragColor = vec4(uColor, texture2D(uMap, gl_PointCoord).a * vA * 0.7); }`,
  });
  const pts = new THREE.Points(g, m);
  pts.frustumCulled = false;
  return pts;
}

// ---------- il mondo ----------
export function createWorld({ lite = false } = {}) {
  const root = new THREE.Group();     // ruota con scroll e trascinamento
  const free = new THREE.Group();     // elementi che guardano la camera
  const W = 2.4, D = 1.6, H = 0.55, ROOF = 0.55;
  const hw = W / 2, hd = D / 2;

  // terreno
  const tPos = contours(18, lite ? 90 : 140, 0.1);
  const tg = new THREE.BufferGeometry();
  tg.setAttribute("position", new THREE.BufferAttribute(tPos, 3));
  const terrain = new THREE.LineSegments(
    tg,
    new THREE.LineBasicMaterial({ color: GREEN, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.NormalBlending })
  );
  terrain.frustumCulled = false;
  root.add(terrain);

  // punti di battuta (griglia di rilievo)
  const sp = [];
  for (let x = -6; x <= 6; x += 1) for (let z = -6; z <= 6; z += 1) {
    if (Math.hypot(x, z) < 2.4 || Math.hypot(x, z) > 6.4) continue;
    sp.push(x + (Math.random() - 0.5) * 0.15, terrainH(x, z) + 0.01, z + (Math.random() - 0.5) * 0.15);
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute("position", new THREE.Float32BufferAttribute(sp, 3));
  const survey = new THREE.Points(sg, new THREE.PointsMaterial({ color: ORANGE, size: 0.05, map: glowTexture(), transparent: true, depthWrite: false, blending: THREE.NormalBlending }));
  survey.frustumCulled = false;
  root.add(survey);

  // paletti di battuta arancio (alcuni, alti)
  const poles = new Drawn(ORANGE, 0.9);
  [[-3.4, 2.6], [3.6, -2.2], [-2.4, -3.8], [4.4, 3.4], [0.8, -4.6]].forEach(([x, z]) => {
    const y = terrainH(x, z);
    poles.seg([x, y, z], [x, y + 0.55, z], 6);
  });
  root.add(poles.build());

  // planimetria
  const plan = new Drawn(GREEN, 1);
  const py = 0.012;
  plan.rect(py, -hw, -hd, hw, hd);
  plan.rect(py, -hw - 0.06, -hd - 0.06, hw + 0.06, hd + 0.06);
  // muri interni
  plan.seg([-0.35, py, -hd], [-0.35, py, 0.15]).seg([-0.35, py, 0.15], [-hw + 0.9, py, 0.15]).seg([-0.35, py, 0.55], [-0.35, py, hd]);
  plan.seg([0.45, py, -hd], [0.45, py, -0.1]).seg([0.45, py, -0.1], [hw, py, -0.1]);
  plan.seg([-hw, py, 0.15], [-hw + 0.4, py, 0.15]);
  // porta e finestre sul fronte
  plan.seg([0.1, py, hd], [0.1, py, hd + 0.0]).rect(py, -0.2, hd - 0.03, 0.4, hd + 0.03);
  // scala
  for (let i = 0; i < 6; i++) plan.seg([0.62 + i * 0.1, py, -hd + 0.06], [0.62 + i * 0.1, py, -0.2], 4);
  // hatch su un muro, come nei disegni
  for (let i = 0; i < 10; i++) plan.seg([-hw - 0.06 + i * 0.24, py, hd + 0.06], [-hw - 0.06 + i * 0.24 + 0.08, py, hd + 0.0], 2);
  root.add(plan.build());

  // quote arancio
  const dim = new Drawn(ORANGE, 0.95);
  const dy = 0.016, off = 0.42;
  dim.seg([-hw, dy, hd + off], [hw, dy, hd + off]).seg([-hw, dy, hd + off - 0.1], [-hw, dy, hd + off + 0.1], 3).seg([hw, dy, hd + off - 0.1], [hw, dy, hd + off + 0.1], 3);
  dim.seg([hw + off, dy, -hd], [hw + off, dy, hd]).seg([hw + off - 0.1, dy, -hd], [hw + off + 0.1, dy, -hd], 3).seg([hw + off - 0.1, dy, hd], [hw + off + 0.1, dy, hd], 3);
  root.add(dim.build());

  // casa in sezione
  const house = new Drawn(GREEN, 0.95);
  const y0 = 0.0, y1 = H, y2 = 2 * H;
  [y0, y1, y2].forEach((y) => house.rect(y, -hw, -hd, hw, hd));
  [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].forEach(([x, z]) => house.seg([x, y0, z], [x, y2, z], 16));
  // tetto a capanna
  const ry = y2 + ROOF;
  house.seg([-hw - 0.12, y2, -hd - 0.12], [-hw - 0.12, y2, hd + 0.12]).seg([hw + 0.12, y2, -hd - 0.12], [hw + 0.12, y2, hd + 0.12]);
  house.seg([-hw - 0.12, y2, -hd - 0.12], [hw + 0.12, y2, -hd - 0.12]).seg([-hw - 0.12, y2, hd + 0.12], [hw + 0.12, y2, hd + 0.12]);
  house.seg([-hw - 0.12, y2, -hd - 0.12], [-hw - 0.12, ry, 0], 8).seg([-hw - 0.12, y2, hd + 0.12], [-hw - 0.12, ry, 0], 8);
  house.seg([hw + 0.12, y2, -hd - 0.12], [hw + 0.12, ry, 0], 8).seg([hw + 0.12, y2, hd + 0.12], [hw + 0.12, ry, 0], 8);
  house.seg([-hw - 0.12, ry, 0], [hw + 0.12, ry, 0], 16);
  for (let i = 1; i < 4; i++) {
    const x = -hw - 0.12 + (i / 4) * (W + 0.24);
    house.seg([x, y2, -hd - 0.12], [x, ry - 0.0 + 0.0, 0], 6).seg([x, y2, hd + 0.12], [x, ry, 0], 6);
  }
  // finestre e porta (fronte z=+hd)
  const win = (cx, cy, w, h) => {
    house.seg([cx - w / 2, cy - h / 2, hd], [cx + w / 2, cy - h / 2, hd], 3).seg([cx + w / 2, cy - h / 2, hd], [cx + w / 2, cy + h / 2, hd], 3)
      .seg([cx + w / 2, cy + h / 2, hd], [cx - w / 2, cy + h / 2, hd], 3).seg([cx - w / 2, cy + h / 2, hd], [cx - w / 2, cy - h / 2, hd], 3);
  };
  win(-0.75, y1 + 0.28, 0.42, 0.32); win(0.05, y1 + 0.28, 0.42, 0.32); win(0.85, y1 + 0.28, 0.42, 0.32);
  win(-0.75, 0.3, 0.42, 0.36); win(0.85, 0.3, 0.42, 0.36); win(0.05, 0.26, 0.3, 0.52);
  // interni al piano terra (scala e mobili stilizzati)
  for (let i = 0; i < 7; i++) {
    const x = 0.62 + i * 0.1, y = 0.04 + i * (H / 7);
    house.seg([x, y, -hd + 0.06], [x, y, -0.2], 4).seg([x, y, -hd + 0.06], [x, y - 0.05, -hd + 0.06], 2);
  }
  house.rect(0.3, -hw + 0.12, -hd + 0.15, -hw + 0.7, -hd + 0.65);
  house.rect(0.12, -0.2, -0.2, 0.3, 0.3);
  house.rect(y1 + 0.2, -hw + 0.12, -hd + 0.15, -hw + 0.8, 0.0);
  const houseMesh = house.build(true);
  root.add(houseMesh);

  // solai trasparenti
  const slabMat = new THREE.MeshBasicMaterial({ color: GREEN, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.NormalBlending });
  const slabs = [y0 + 0.003, y1, y2].map((y) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(W, D), slabMat);
    m.rotation.x = -Math.PI / 2;
    m.position.y = y;
    root.add(m);
    return m;
  });

  // scala energetica A-G: forme a freccia, piatte, rivolte alla camera
  const cols = [0x1a9c46, 0x4fbf46, 0x9ccf3a, 0xf0d52a, 0xf6a623, 0xef6a24, 0xd93a2b];
  const bars = cols.map((c, i) => {
    const w = 0.55 + i * 0.12, h = 0.15;
    const s = new THREE.Shape();
    s.moveTo(0, 0); s.lineTo(w, 0); s.lineTo(w + 0.12, h / 2); s.lineTo(w, h); s.lineTo(0, h); s.closePath();
    const m = new THREE.Mesh(new THREE.ShapeGeometry(s), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
    m.position.set(0, (6 - i) * 0.19, 0);
    m.userData.w = w;
    return m;
  });
  const scale = new THREE.Group();
  bars.forEach((b) => scale.add(b));
  scale.position.set(1.85, 0.4, 0.2);
  scale.scale.setScalar(0.8);
  free.add(scale);

  // polvere di luce
  const particles = dust(lite ? 220 : 650, GREEN, lite ? 38 : 52);
  free.add(particles);

  // stato visivo: 0..1 per ogni parte
  // modalita di Esplora: cosa viene messo in evidenza (i valori si inseguono a ogni frame)
  const FOCUS = {
    rilievo:  { terrain: 1,    house: 1,    plan: 1,   slab: 0.05, bars: 1,    poles: 1 },
    cantiere: { terrain: 0.4,  house: 1,    plan: 1,   slab: 0.22, bars: 0.1,  poles: 1 },
    classea:  { terrain: 0.25, house: 0.55, plan: 0.3, slab: 0,    bars: 1,    poles: 0.3 },
  };
  let focusTarget = FOCUS.rilievo;
  const focus = { ...FOCUS.rilievo };
  function setFocus(name) { focusTarget = FOCUS[name] || FOCUS.rilievo; }

  function setState(s) {
    for (const k in focus) focus[k] += (focusTarget[k] - focus[k]) * 0.08;
    house.mesh.material.opacity = focus.house;
    plan.mesh.material.opacity = focus.plan;
    poles.mesh.material.opacity = focus.poles;
    plan.progress(s.plan ?? 0);
    dim.progress((s.plan ?? 0) * 1.3 - 0.3);
    house.progress(s.house ?? 0);
    slabs.forEach((m, i) => (m.visible = true));
    slabMat.opacity = focus.slab * THREE.MathUtils.clamp((s.house ?? 0) * 1.4 - 0.2, 0, 1);
    bars.forEach((b, i) => {
      const t = THREE.MathUtils.clamp((s.energy ?? 0) * 7 - i, 0, 1);
      b.material.opacity = t * 0.92 * focus.bars;
      b.position.x = (1 - t) * -0.3;
    });
    terrain.material.opacity = (0.3 + 0.35 * (s.terrain ?? 1)) * focus.terrain;
    poles.progress(s.terrain ?? 1);
    survey.visible = (s.terrain ?? 1) > 0.05;
  }
  setState({ terrain: 1 });

  // temi di luce: colore delle linee e colore dell'accento
  function setTheme({ line, accent }) {
    const L = new THREE.Color(line), A = new THREE.Color(accent);
    terrain.material.color.copy(L);
    plan.mesh.material.color.copy(L);
    house.mesh.material.color.copy(L);
    slabMat.color.copy(L);
    particles.material.uniforms.uColor.value.copy(L);
    dim.mesh.material.color.copy(A);
    poles.mesh.material.color.copy(A);
    survey.material.color.copy(A);
  }

  return {
    root, free, setState, setTheme, setFocus, particles, scale,
    update(t, camera, boost = 0) {
      particles.material.uniforms.uTime.value = t;
      particles.material.uniforms.uBoost.value = boost;
      scale.rotation.y = Math.atan2(camera.position.x - scale.getWorldPosition(new THREE.Vector3()).x, camera.position.z - scale.getWorldPosition(new THREE.Vector3()).z);
    },
    size: { W, D, H, ROOF },
  };
}
