// Palma de Mallorca · mapa isométrico (three.js, sin build).
//
// Geometría: todo en metros locales ENU (x = este, y = norte, z = arriba) alrededor de
// LON0/LAT0 (h = 0). Las teselas LoD2 (3D Tiles 1.1, glTF Y-up) se llevan a ese marco con
//   final = ENU_from_ECEF · tile.transform · rotX(+90°)
// y se corrige la caída por curvatura (d²/2R) para que el suelo quede plano.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const $ = (id) => document.getElementById(id);
const D2R = Math.PI / 180;
const IS_TOUCH = matchMedia("(pointer: coarse)").matches;
const EARTH_R = 6371000;

// ------------------------------------------------------------------ estado de carga (UI)
const progreso = { capas: 0, capasTot: 8, tiles: 0, tilesTot: 0, tilesFail: 0 };
function pintarProgreso() {
  const t = `capas ${progreso.capas}/${progreso.capasTot} · edificios 3D ${progreso.tiles}/${progreso.tilesTot || "…"}`;
  $("loadTxt").textContent = t;
  const f = (progreso.capas / progreso.capasTot) * 0.25 +
    (progreso.tilesTot ? (progreso.tiles / progreso.tilesTot) * 0.75 : 0);
  $("loadBar").style.width = `${Math.round(f * 100)}%`;
  $("estado").textContent = progreso.tilesTot && progreso.tiles < progreso.tilesTot ? t : "";
}
window.__iso = { ready: false };

// ------------------------------------------------------------------ meta + geodesia
let BBOX = [2.61, 39.548, 2.685, 39.6];
let LON0 = 2.6485, LAT0 = 39.5675;
try {
  const meta = await (await fetch("data/iso/meta.json")).json();
  if (Array.isArray(meta.bbox) && meta.bbox.length === 4) BBOX = meta.bbox;
  if (Array.isArray(meta.center)) [LON0, LAT0] = meta.center;
} catch (e) { console.warn("meta.json no disponible, uso valores por defecto", e); }

const WGS_A = 6378137, WGS_F = 1 / 298.257223563, WGS_E2 = WGS_F * (2 - WGS_F);
function ecef(lon, lat, h) {
  const l = lon * D2R, p = lat * D2R, sp = Math.sin(p), cp = Math.cos(p);
  const N = WGS_A / Math.sqrt(1 - WGS_E2 * sp * sp);
  return [(N + h) * cp * Math.cos(l), (N + h) * cp * Math.sin(l), (N * (1 - WGS_E2) + h) * sp];
}
const ENU = (() => {
  const l = LON0 * D2R, p = LAT0 * D2R;
  const sl = Math.sin(l), cl = Math.cos(l), sp = Math.sin(p), cp = Math.cos(p);
  const e = [-sl, cl, 0], n = [-sp * cl, -sp * sl, cp], u = [cp * cl, cp * sl, sp];
  const O = ecef(LON0, LAT0, 0);
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  // filas = R^T (este, norte, arriba); traslación = -R^T·O
  const m = new THREE.Matrix4().set(
    e[0], e[1], e[2], -dot(e, O),
    n[0], n[1], n[2], -dot(n, O),
    u[0], u[1], u[2], -dot(u, O),
    0, 0, 0, 1);
  return { e, n, O, m };
})();
function toLocal(lon, lat) {
  const P = ecef(lon, lat, 0);
  const d0 = P[0] - ENU.O[0], d1 = P[1] - ENU.O[1], d2 = P[2] - ENU.O[2];
  return [ENU.e[0] * d0 + ENU.e[1] * d1 + ENU.e[2] * d2, ENU.n[0] * d0 + ENU.n[1] * d1 + ENU.n[2] * d2];
}
const TILT = new THREE.Matrix4().makeRotationX(Math.PI / 2); // glTF Y-up -> Z-up

// rectángulo local del recorte
const midLat = (BBOX[1] + BBOX[3]) / 2;
const RECT = {
  x0: toLocal(BBOX[0], midLat)[0], x1: toLocal(BBOX[2], midLat)[0],
  y0: toLocal(LON0, BBOX[1])[1], y1: toLocal(LON0, BBOX[3])[1],
};
RECT.cx = (RECT.x0 + RECT.x1) / 2; RECT.cy = (RECT.y0 + RECT.y1) / 2;
RECT.w = RECT.x1 - RECT.x0; RECT.h = RECT.y1 - RECT.y0;
const SLAB = 230; // grosor de la peana de la maqueta (m)

// ------------------------------------------------------------------ renderer / escena
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
} catch (e) {
  $("loadTxt").textContent = "Este navegador no soporta WebGL.";
  throw e;
}
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, IS_TOUCH ? 1.5 : 2));
renderer.setSize(innerWidth, innerHeight);
renderer.setClearColor(0xefe6d3, 1);
renderer.localClippingEnabled = true;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = true;
$("lienzo").appendChild(renderer.domElement);

const scene = new THREE.Scene();
const CLIP = [
  new THREE.Plane(new THREE.Vector3(1, 0, 0), -RECT.x0),
  new THREE.Plane(new THREE.Vector3(-1, 0, 0), RECT.x1),
  new THREE.Plane(new THREE.Vector3(0, 1, 0), -RECT.y0),
  new THREE.Plane(new THREE.Vector3(0, -1, 0), RECT.y1),
];

// luces: cielo cálido + sol desde el NO
const hemi = new THREE.HemisphereLight(0xfff6e6, 0xd6c09c, 1.9);
hemi.position.set(0, 0, 1); // Z arriba
scene.add(hemi);
const SUN_DIR = new THREE.Vector3(-0.62, 0.55, 0.72).normalize();
const sun = new THREE.DirectionalLight(0xffeed4, 2.0);
sun.castShadow = !IS_TOUCH;
sun.shadow.mapSize.set(IS_TOUCH ? 2048 : 4096, IS_TOUCH ? 2048 : 4096);
sun.shadow.bias = -0.0004;
scene.add(sun, sun.target);

const col = (hex) => new THREE.Color(hex); // sRGB -> lineal (ColorManagement)

// ------------------------------------------------------------------ peana + mar
{
  const pad = 0.4;
  const mk = (z0, z1, hex) => {
    const g = new THREE.BoxGeometry(RECT.w + pad * 2, RECT.h + pad * 2, z1 - z0);
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: hex }));
    m.position.set(RECT.cx, RECT.cy, (z0 + z1) / 2);
    scene.add(m);
  };
  mk(-SLAB, -60, 0x8a6b4e);   // madera
  mk(-60, -0.08, 0xd9c6a0);   // estrato claro
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(RECT.w, RECT.h),
    new THREE.MeshLambertMaterial({ color: 0x6fa8b8, clippingPlanes: CLIP }));
  sea.position.set(RECT.cx, RECT.cy, 0);
  sea.receiveShadow = true;
  scene.add(sea);
}

// ------------------------------------------------------------------ utilidades geométricas
function hash2(x, y, s = 0) {
  let h = Math.imul((x | 0) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(((y | 0) + s * 0x632be5ab) | 0, 0xc2b2ae35);
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

// Geometría de suelo con color por vértice; triángulos siempre CCW (cara hacia +Z)
class Suelo {
  constructor() { this.p = []; this.c = []; this.i = []; }
  v(x, y, z, c) { this.p.push(x, y, z); this.c.push(c.r, c.g, c.b); return this.p.length / 3 - 1; }
  tri(a, b, c) {
    const P = this.p;
    const ar = (P[3 * b] - P[3 * a]) * (P[3 * c + 1] - P[3 * a + 1]) - (P[3 * b + 1] - P[3 * a + 1]) * (P[3 * c] - P[3 * a]);
    if (ar >= 0) this.i.push(a, b, c); else this.i.push(a, c, b);
  }
  quad(ax, ay, bx, by, hw, z, c) {
    const dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1, nx = -dy / L * hw, ny = dx / L * hw;
    const a = this.v(ax + nx, ay + ny, z, c), b = this.v(ax - nx, ay - ny, z, c);
    const d = this.v(bx + nx, by + ny, z, c), e = this.v(bx - nx, by - ny, z, c);
    this.tri(a, b, e); this.tri(a, e, d);
  }
  mesh(mat) {
    const g = new THREE.BufferGeometry();
    const n = this.p.length / 3;
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.c, 3));
    const nor = new Float32Array(n * 3); for (let k = 0; k < n; k++) nor[3 * k + 2] = 1;
    g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
    g.setIndex(n > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = true;
    return m;
  }
}
const matSuelo = () => new THREE.MeshLambertMaterial({ vertexColors: true, clippingPlanes: CLIP });

const projRing = (ring) => ring.map(([lon, lat]) => toLocal(lon, lat));
function forEachPolygon(geom, cb) {
  if (!geom) return;
  if (geom.type === "Polygon") cb(geom.coordinates);
  else if (geom.type === "MultiPolygon") geom.coordinates.forEach(cb);
}
function forEachLine(geom, cb) {
  if (!geom) return;
  if (geom.type === "LineString") cb(geom.coordinates);
  else if (geom.type === "MultiLineString") geom.coordinates.forEach(cb);
}
function ringV2(r) {
  const out = r.map(([x, y]) => new THREE.Vector2(x, y));
  if (out.length > 1 && out[0].distanceTo(out[out.length - 1]) < 1e-6) out.pop();
  return out;
}
function polygon(G, ringsLocal, z, c) {
  const contour = ringV2(ringsLocal[0]);
  if (contour.length < 3) return;
  const holes = ringsLocal.slice(1).map(ringV2).filter((h) => h.length >= 3);
  let tris;
  try { tris = THREE.ShapeUtils.triangulateShape(contour, holes); } catch (e) { return; }
  const ids = contour.concat(...holes).map((p) => G.v(p.x, p.y, z, c));
  for (const t of tris) G.tri(ids[t[0]], ids[t[1]], ids[t[2]]);
}
function dedup(pts) {
  const P = [pts[0]];
  for (let k = 1; k < pts.length; k++) {
    const q = P[P.length - 1];
    if (Math.hypot(pts[k][0] - q[0], pts[k][1] - q[1]) > 0.05) P.push(pts[k]);
  }
  return P;
}
// cinta con inglete (limitado) y extremos prolongados medio ancho (tapa los cruces)
function ribbon(G, pts, w, z, c) {
  const P = dedup(pts); const n = P.length;
  if (n < 2) return;
  const hw = w / 2, L = [], R = [];
  const dir = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy); return [dx / l, dy / l]; };
  for (let k = 0; k < n; k++) {
    const prev = k > 0 ? dir(P[k - 1], P[k]) : null, next = k < n - 1 ? dir(P[k], P[k + 1]) : null;
    let nx, ny, s = 1;
    if (prev && next) {
      const ax = -prev[1], ay = prev[0], bx = -next[1], by = next[0];
      let mx = ax + bx, my = ay + by; const ml = Math.hypot(mx, my);
      if (ml < 1e-6) { mx = ax; my = ay; } else { mx /= ml; my /= ml; }
      s = Math.min(1 / Math.max(mx * ax + my * ay, 1e-3), 2.2);
      nx = mx; ny = my;
    } else { const d = prev || next; nx = -d[1]; ny = d[0]; }
    let [x, y] = P[k];
    if (k === 0) { x -= next[0] * hw; y -= next[1] * hw; }
    if (k === n - 1) { x += prev[0] * hw; y += prev[1] * hw; }
    L.push(G.v(x + nx * hw * s, y + ny * hw * s, z, c));
    R.push(G.v(x - nx * hw * s, y - ny * hw * s, z, c));
  }
  for (let k = 0; k < n - 1; k++) { G.tri(L[k], R[k], R[k + 1]); G.tri(L[k], R[k + 1], L[k + 1]); }
}
function dashes(G, pts, w, z, c, on = 4.5, off = 3.5) {
  const P = dedup(pts), per = on + off;
  let s0 = 0;
  for (let k = 0; k < P.length - 1; k++) {
    const [ax, ay] = P[k], [bx, by] = P[k + 1], len = Math.hypot(bx - ax, by - ay), s1 = s0 + len;
    for (let j = Math.floor(s0 / per); j * per < s1; j++) {
      const d0 = Math.max(j * per, s0), d1 = Math.min(j * per + on, s1);
      if (d1 - d0 < 0.2) continue;
      const t0 = (d0 - s0) / len, t1 = (d1 - s0) / len;
      G.quad(ax + (bx - ax) * t0, ay + (by - ay) * t0, ax + (bx - ax) * t1, ay + (by - ay) * t1, w / 2, z, c);
    }
    s0 = s1;
  }
}

async function getJSON(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return r.json();
}
const capa = (url) => getJSON(url).then(
  (d) => { progreso.capas++; pintarProgreso(); return d; },
  (e) => { progreso.capas++; pintarProgreso(); console.warn("capa no cargada", url, e); return null; });

// ------------------------------------------------------------------ suelo: tierra, usos, agua, playas
const LANDUSE = {
  grass: ["#cfd9a3", 0.5], park: ["#bccf8f", 0.52], recreation_ground: ["#c6d498", 0.5],
  meadow: ["#d3d9a4", 0.48], allotments: ["#c9d396", 0.48], cemetery: ["#c4cba3", 0.5],
  scrub: ["#b3c383", 0.5], forest: ["#9fb977", 0.54], orchard: ["#bacb8a", 0.5],
  farmland: ["#e5d3a3", 0.46], vineyard: ["#dccb98", 0.46],
  residential: ["#e9ddc8", 0.34], retail: ["#ecd6c3", 0.36], commercial: ["#ecd6c3", 0.36],
  industrial: ["#ddd5c8", 0.36], military: ["#d9d4c4", 0.36],
};
function construirSuelo(land, landuse, water, natural) {
  const G = new Suelo();
  const cLand = col("#efe4cf");
  for (const f of land?.features || []) forEachPolygon(f.geometry, (rs) => polygon(G, rs.map(projRing), 0.2, cLand));
  for (const f of landuse?.features || []) {
    const def = LANDUSE[f.properties?.fclass]; if (!def) continue;
    forEachPolygon(f.geometry, (rs) => {
      const loc = rs.map(projRing);
      const v = hash2(Math.round(loc[0][0][0]), Math.round(loc[0][0][1]), 3);
      const c = col(def[0]).multiplyScalar(0.95 + 0.08 * v);
      polygon(G, loc, def[1], c);
    });
  }
  const cBeach = col("#f4e2b4");
  for (const f of natural?.features || []) forEachPolygon(f.geometry, (rs) => polygon(G, rs.map(projRing), 0.6, cBeach));
  const cWater = col("#98c7d2");
  for (const f of water?.features || []) forEachPolygon(f.geometry, (rs) => polygon(G, rs.map(projRing), 0.7, cWater));
  scene.add(G.mesh(matSuelo()));
  requestRender();
}

// ------------------------------------------------------------------ calles
const ROADS = {
  motorway: [15, "major"], trunk: [13, "major"], primary: [11, "major"], secondary: [10, "major"],
  tertiary: [8, "road"], residential: [6, "road"], unclassified: [6, "road"], living_street: [5.5, "road"],
  service: [3.8, "road"], track: [3, "track"], pedestrian: [5, "ped"],
  footway: [1.7, "path"], path: [1.6, "path"], cycleway: [1.8, "cycle"], steps: [1.8, "path"],
};
function construirCalles(roads, waterways) {
  const G = new Suelo();
  const C = {
    caseMajor: col("#c4ad86"), fillMajor: col("#fff6df"), caseRoad: col("#d4c4a6"), fillRoad: col("#fcf8ef"),
    ped: col("#f3e7cf"), casePed: col("#d9c8a8"), track: col("#d8c29b"), path: col("#b9a079"), cycle: col("#9cb58a"),
    stream: col("#86bccb"),
  };
  const lines = [];
  for (const f of roads?.features || []) {
    const def = ROADS[f.properties?.fclass]; if (!def) continue;
    forEachLine(f.geometry, (ls) => lines.push([def, ls.map(([lon, lat]) => toLocal(lon, lat))]));
  }
  // casings primero (más bajos), luego rellenos: los cruces quedan limpios
  for (const [[w, k], pts] of lines) {
    if (k === "major") ribbon(G, pts, w + 3, 0.9, C.caseMajor);
    else if (k === "road") ribbon(G, pts, w + 2, 0.88, C.caseRoad);
    else if (k === "ped") ribbon(G, pts, w + 1.6, 0.86, C.casePed);
  }
  for (const [[w, k], pts] of lines) {
    if (k === "major") ribbon(G, pts, w, 1.05, C.fillMajor);
    else if (k === "road") ribbon(G, pts, w, 1.0, C.fillRoad);
    else if (k === "ped") ribbon(G, pts, w, 0.98, C.ped);
    else if (k === "track") ribbon(G, pts, w, 0.95, C.track);
    else if (k === "path") dashes(G, pts, w, 1.1, C.path);
    else if (k === "cycle") dashes(G, pts, w, 1.1, C.cycle, 6, 2.5);
  }
  for (const f of waterways?.features || []) {
    const w = f.properties?.fclass === "drain" ? 2.2 : 4;
    forEachLine(f.geometry, (ls) => ribbon(G, ls.map(([lon, lat]) => toLocal(lon, lat)), w, 0.75, C.stream));
  }
  scene.add(G.mesh(matSuelo()));
  requestRender();
}

// ------------------------------------------------------------------ árboles (InstancedMesh)
const arboles = [];
function construirArboles(trees) {
  if (!trees?.length) return;
  const n = trees.length;
  const gT = new THREE.CylinderGeometry(0.42, 0.55, 1, 5, 1).rotateX(Math.PI / 2).translate(0, 0, 0.5);
  const gC = new THREE.IcosahedronGeometry(1, IS_TOUCH ? 0 : 1);
  const mT = new THREE.MeshLambertMaterial({ color: 0x7b5b40, clippingPlanes: CLIP });
  const mC = new THREE.MeshLambertMaterial({ flatShading: true, clippingPlanes: CLIP });
  const tronco = new THREE.InstancedMesh(gT, mT, n), copa = new THREE.InstancedMesh(gC, mC, n);
  const GREENS = ["#6f9a52", "#7da95b", "#5f8b47", "#8bb063", "#6b9446", "#7f9f4f", "#96b56a"].map(col);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), Pp = new THREE.Vector3(), cc = new THREE.Color();
  for (let k = 0; k < n; k++) {
    const [lon, lat, hRaw] = trees[k];
    const [x, y] = toLocal(lon, lat);
    const h = Math.min(Math.max(+hRaw || 6, 3), 28);
    const r = hash2(Math.round(x * 3), Math.round(y * 3), 11), r2 = hash2(Math.round(x * 3), Math.round(y * 3), 12);
    const th = h * 0.42, tw = 0.35 + h * 0.03;
    const rc = Math.min(Math.max(h * 0.3, 1.6), 7.5) * (0.88 + 0.24 * r);
    M.compose(Pp.set(x, y, 0), Q, S.set(tw, tw, th)); tronco.setMatrixAt(k, M);
    Q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, r2 * 6.283);
    M.compose(Pp.set(x, y, th + rc * 0.7), Q, S.set(rc, rc, rc * 1.08)); copa.setMatrixAt(k, M);
    Q.identity();
    cc.copy(GREENS[Math.floor(r * GREENS.length)]).multiplyScalar(0.9 + 0.2 * r2);
    copa.setColorAt(k, cc);
  }
  for (const m of [tronco, copa]) {
    m.castShadow = true; m.receiveShadow = true;
    m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere();
    scene.add(m); arboles.push(m);
  }
  copa.instanceColor.needsUpdate = true;
  aplicarArboles();
  requestRender();
}

// ------------------------------------------------------------------ edificios: material "pintado"
const WALLS = ["#f4ead8", "#efdfc0", "#f8f2e7", "#ead2a8", "#edcbb0", "#e4c89c", "#f2dcc3", "#e9ddca", "#f0e4cc"].map(col);
const bUniforms = {
  uFlatA: { value: col("#e7e0d2") }, uFlatB: { value: col("#d6ccb9") },
  uTileA: { value: col("#c96f4b") }, uTileB: { value: col("#a9573a") },
};
const matEdif = new THREE.MeshLambertMaterial({
  vertexColors: true, flatShading: true, side: THREE.DoubleSide, clippingPlanes: CLIP, clipShadows: true,
  polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
});
matEdif.onBeforeCompile = (sh) => {
  Object.assign(sh.uniforms, bUniforms);
  sh.vertexShader = sh.vertexShader
    .replace("#include <common>", "#include <common>\nattribute vec2 aB;\nvarying vec2 vB;\nvarying vec3 vWPos;")
    .replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvB = aB;\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;");
  sh.fragmentShader = sh.fragmentShader
    .replace("#include <common>", "#include <common>\nvarying vec2 vB;\nvarying vec3 vWPos;\nuniform vec3 uFlatA, uFlatB, uTileA, uTileB;")
    .replace("#include <color_fragment>", `#include <color_fragment>
      {
        vec3 fn = normalize(cross(dFdx(vWPos), dFdy(vWPos)));
        float nz = abs(fn.z);
        float roof = smoothstep(0.22, 0.32, nz);
        float pitched = 1.0 - smoothstep(0.94, 0.975, nz);
        vec3 flatC = mix(uFlatA, uFlatB, vB.x);
        vec3 tileC = mix(uTileA, uTileB, vB.y);
        vec3 roofC = mix(flatC, tileC, pitched);
        diffuseColor.rgb = mix(diffuseColor.rgb, roofC, roof);
        // oclusión suave a pie de fachada
        diffuseColor.rgb *= mix(0.84, 1.0, smoothstep(0.0, 7.0, vWPos.z));
      }`);
};
const matBordes = new THREE.LineBasicMaterial({ color: 0x5a4330, transparent: true, opacity: 0.4, clippingPlanes: CLIP, depthWrite: false });
const edificios = []; // {mesh, edges}

function colorEdificio(x, y) {
  const gx = Math.round(x / 2), gy = Math.round(y / 2);
  const r1 = hash2(gx, gy, 1), r2 = hash2(gx, gy, 2), r3 = hash2(gx, gy, 3), r4 = hash2(gx, gy, 4);
  const c = WALLS[Math.floor(r1 * WALLS.length)], f = 0.9 + 0.12 * r2;
  return [Math.min(255, c.r * f * 255), Math.min(255, c.g * f * 255), Math.min(255, c.b * f * 255), r3 * 255, r4 * 255];
}
function addEdificioMesh(g) {
  g.computeVertexNormals();
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, matEdif);
  m.castShadow = true; m.receiveShadow = true;
  scene.add(m);
  const rec = { mesh: m, edges: null };
  edificios.push(rec);
  requestRender();
  return rec;
}

// ------------------------------------------------------------------ teselas LoD2
const _v = new THREE.Vector3();
function tileAGeometria(gltf, tileMat) {
  gltf.scene.updateMatrixWorld(true);
  const out = [];
  gltf.scene.traverse((o) => {
    if (!o.isMesh || !o.geometry?.attributes?.position) return;
    const g0 = o.geometry, src = g0.attributes.position, n = src.count;
    const m = new THREE.Matrix4().multiplyMatrices(tileMat, o.matrixWorld);
    const pos = new Float32Array(n * 3);
    for (let k = 0; k < n; k++) {
      _v.fromBufferAttribute(src, k).applyMatrix4(m);
      pos[3 * k] = _v.x; pos[3 * k + 1] = _v.y;
      pos[3 * k + 2] = _v.z + (_v.x * _v.x + _v.y * _v.y) / (2 * EARTH_R); // curvatura
    }
    const fid = g0.attributes._feature_id_0;
    const colr = new Uint8Array(n * 3), ab = new Uint8Array(n * 2), cache = new Map();
    for (let k = 0; k < n; k++) {
      const f = fid ? fid.getX(k) : 0;
      let c = cache.get(f);
      if (!c) { c = colorEdificio(pos[3 * k], pos[3 * k + 1]); cache.set(f, c); }
      colr[3 * k] = c[0]; colr[3 * k + 1] = c[1]; colr[3 * k + 2] = c[2]; ab[2 * k] = c[3]; ab[2 * k + 1] = c[4];
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.BufferAttribute(colr, 3, true));
    g.setAttribute("aB", new THREE.BufferAttribute(ab, 2, true));
    if (g0.index) g.setIndex(new THREE.BufferAttribute(g0.index.array.slice(), 1));
    out.push(g);
    g0.dispose();
  });
  return out;
}

async function cargarLod2() {
  let ts;
  try { ts = await getJSON("data/lod2/tileset_flat.json"); }
  catch (e) { console.warn("tileset LoD2 no disponible; se usan extrusiones", e); return []; }
  const mLat = 50 / 111320, mLon = 50 / (111320 * Math.cos(LAT0 * D2R));
  const W = (BBOX[0] - mLon) * D2R, S = (BBOX[1] - mLat) * D2R, E = (BBOX[2] + mLon) * D2R, N = (BBOX[3] + mLat) * D2R;
  const hojas = [];
  (function walk(nd) {
    if (nd.content?.uri && nd.transform && nd.boundingVolume?.region) {
      const r = nd.boundingVolume.region;
      if (r[0] <= E && r[2] >= W && r[1] <= N && r[3] >= S) hojas.push(nd);
    }
    (nd.children || []).forEach(walk);
  })(ts.root);
  // orden: del centro hacia fuera, para que el núcleo aparezca primero
  const c0 = LON0 * D2R, c1 = LAT0 * D2R;
  hojas.sort((a, b) => {
    const ra = a.boundingVolume.region, rb = b.boundingVolume.region;
    return Math.hypot((ra[0] + ra[2]) / 2 - c0, (ra[1] + ra[3]) / 2 - c1) - Math.hypot((rb[0] + rb[2]) / 2 - c0, (rb[1] + rb[3]) / 2 - c1);
  });
  progreso.tilesTot = hojas.length; pintarProgreso();
  const loader = new GLTFLoader();
  const ok = [];
  let next = 0;
  async function worker() {
    while (next < hojas.length) {
      const nd = hojas[next++];
      try {
        const gltf = await loader.loadAsync("data/lod2/" + nd.content.uri);
        const tileM = new THREE.Matrix4().fromArray(nd.transform); // column-major
        const final = new THREE.Matrix4().multiplyMatrices(ENU.m, tileM).multiply(TILT);
        for (const g of tileAGeometria(gltf, final)) addEdificioMesh(g);
        ok.push(nd.boundingVolume.region.slice(0, 4).map((v) => v / D2R));
      } catch (e) {
        progreso.tilesFail++;
        console.warn("tesela LoD2 fallida", nd.content.uri, e);
      }
      progreso.tiles++; pintarProgreso();
    }
  }
  await Promise.all(Array.from({ length: IS_TOUCH ? 4 : 6 }, worker));
  return ok;
}

// extrusiones de huellas para lo que el LoD2 no cubre (o teselas fallidas)
function construirFallback(bld, regionesOk) {
  if (!bld?.features) return 0;
  const pos = [], colr = [], ab = [], idx = [];
  let nb = 0;
  const cubierto = (lon, lat) => regionesOk.some((r) => lon >= r[0] && lon <= r[2] && lat >= r[1] && lat <= r[3]);
  for (const f of bld.features) {
    forEachPolygon(f.geometry, (rs) => {
      const outer = rs[0]; if (!outer || outer.length < 4) return;
      let sx = 0, sy = 0; for (const p of outer) { sx += p[0]; sy += p[1]; }
      if (cubierto(sx / outer.length, sy / outer.length)) return;
      const loc = rs.map(projRing);
      const h = Math.max(+f.properties?.h || 0, 3);
      const c = colorEdificio(loc[0][0][0], loc[0][0][1]);
      const v = (x, y, z) => { pos.push(x, y, z); colr.push(c[0], c[1], c[2]); ab.push(c[3], c[4]); return pos.length / 3 - 1; };
      for (const ring of loc) for (let k = 0; k < ring.length - 1; k++) {
        const [ax, ay] = ring[k], [bx, by] = ring[k + 1];
        if (ax === bx && ay === by) continue;
        const a = v(ax, ay, 0), b = v(bx, by, 0), d = v(bx, by, h), e = v(ax, ay, h);
        idx.push(a, b, d, a, d, e);
      }
      const contour = ringV2(loc[0]), holes = loc.slice(1).map(ringV2).filter((q) => q.length >= 3);
      if (contour.length >= 3) {
        try {
          const tris = THREE.ShapeUtils.triangulateShape(contour, holes);
          const ids = contour.concat(...holes).map((p) => v(p.x, p.y, h));
          for (const t of tris) idx.push(ids[t[0]], ids[t[1]], ids[t[2]]);
        } catch (e) { /* polígono degenerado */ }
      }
      nb++;
    });
  }
  if (!nb) return 0;
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.BufferAttribute(new Uint8Array(colr), 3, true));
  g.setAttribute("aB", new THREE.BufferAttribute(new Uint8Array(ab), 2, true));
  g.setIndex(new THREE.Uint32BufferAttribute(idx, 1));
  addEdificioMesh(g);
  return nb;
}

// bordes de tinta: se calculan en segundo plano, tesela a tesela
let bordesOn = !IS_TOUCH, bordesTrabajando = false;
function calcularBordes() {
  if (bordesTrabajando) return;
  bordesTrabajando = true;
  const pend = edificios.filter((e) => !e.edges);
  const paso = () => {
    const t0 = performance.now();
    while (pend.length && performance.now() - t0 < 12) {
      const rec = pend.shift();
      const eg = new THREE.EdgesGeometry(rec.mesh.geometry, 28);
      rec.edges = new THREE.LineSegments(eg, matBordes);
      rec.edges.visible = bordesOn;
      scene.add(rec.edges);
    }
    requestRender();
    if (pend.length && bordesOn) setTimeout(paso, 0);
    else { bordesTrabajando = false; window.__iso.bordesListos = !pend.length; }
  };
  paso();
}
function aplicarBordes() {
  for (const e of edificios) if (e.edges) e.edges.visible = bordesOn;
  if (bordesOn && window.__iso.ready) calcularBordes();
  $("bBordes").classList.toggle("on", bordesOn);
  requestRender();
}

// ------------------------------------------------------------------ cámara isométrica + controles
const ISO_EL = Math.atan(1 / Math.SQRT2); // 35.264°
const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 60000);
cam.up.set(0, 0, 1);
const view = { target: new THREE.Vector3(RECT.cx, RECT.cy, 0), az: -45 * D2R, azGoal: -45 * D2R, viewH: 6000 };
const DIST = 25000;
const _fwd = new THREE.Vector3(), _p = new THREE.Vector3();

function updateCamera() {
  const ce = Math.cos(ISO_EL);
  _fwd.set(ce * Math.sin(view.az), -ce * Math.cos(view.az), Math.sin(ISO_EL)); // hacia la cámara
  cam.position.copy(view.target).addScaledVector(_fwd, DIST);
  cam.lookAt(view.target);
  const asp = innerWidth / innerHeight;
  cam.top = view.viewH / 2; cam.bottom = -view.viewH / 2;
  cam.left = -view.viewH * asp / 2; cam.right = view.viewH * asp / 2;
  cam.near = 1; cam.far = DIST * 2;
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
  // opacidad de los bordes según metros por píxel
  const mpp = view.viewH / innerHeight;
  matBordes.opacity = THREE.MathUtils.clamp((1.9 - mpp) / 1.5, 0, 0.42);
  matBordes.visible = matBordes.opacity > 0.02;
  ajustarSombra();
  // brújula
  const a = proyectar(view.target), b = proyectar(_p.copy(view.target).add(new THREE.Vector3(0, 100, 0)));
  $("norte").style.transform = `rotate(${Math.atan2(b.x - a.x, a.y - b.y)}rad)`;
  requestRender();
}
function proyectar(v) { const q = v.clone().project(cam); return { x: q.x * innerWidth / 2, y: -q.y * innerHeight / 2 }; }
function groundAt(cx, cy) { // px de pantalla -> punto en z = 0
  const nx = (cx / innerWidth) * 2 - 1, ny = -(cy / innerHeight) * 2 + 1;
  const o = new THREE.Vector3(nx, ny, -1).unproject(cam);
  const d = new THREE.Vector3(); cam.getWorldDirection(d);
  return o.addScaledVector(d, -o.z / d.z);
}
function clampTarget() {
  const t = view.target;
  t.x = THREE.MathUtils.clamp(t.x, RECT.x0 - 500, RECT.x1 + 500);
  t.y = THREE.MathUtils.clamp(t.y, RECT.y0 - 500, RECT.y1 + 500);
  t.z = 0;
}
const MAX_VIEW = Math.max(RECT.w, RECT.h) * 2;
function zoomAt(cx, cy, factor) {
  const g0 = groundAt(cx, cy);
  view.viewH = THREE.MathUtils.clamp(view.viewH * factor, 40, MAX_VIEW);
  updateCamera();
  const g1 = groundAt(cx, cy);
  view.target.add(g0.sub(g1)); clampTarget();
  updateCamera();
}
function panPx(x0, y0, x1, y1) {
  const g0 = groundAt(x0, y0), g1 = groundAt(x1, y1);
  view.target.add(g0.sub(g1)); clampTarget();
  updateCamera();
}
function encajar() {
  view.viewH = 1000; updateCamera();
  const pts = [];
  for (const x of [RECT.x0, RECT.x1]) for (const y of [RECT.y0, RECT.y1]) for (const z of [-SLAB, 60])
    pts.push(new THREE.Vector3(x, y, z).applyMatrix4(cam.matrixWorldInverse));
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  const w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
  const cx = (Math.max(...xs) + Math.min(...xs)) / 2, cy = (Math.max(...ys) + Math.min(...ys)) / 2;
  const asp = innerWidth / innerHeight;
  view.viewH = Math.max(h, w / asp) * 1.08;
  // desplazar el centro de vista al centro proyectado y volver a llevar el objetivo al suelo
  const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0);
  const up = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1);
  const c = view.target.clone().addScaledVector(right, cx).addScaledVector(up, cy);
  const d = new THREE.Vector3(); cam.getWorldDirection(d);
  view.target.copy(c.addScaledVector(d, -c.z / d.z)); view.target.z = 0;
  updateCamera();
}
function girar(dir) { view.azGoal += dir * Math.PI / 4; requestRender(); }

// sombra ajustada a lo que se ve
const _lv = new THREE.Matrix4();
function ajustarSombra() {
  if (!sun.castShadow) return;
  const t = view.target;
  sun.position.copy(t).addScaledVector(SUN_DIR, 6000);
  sun.target.position.copy(t);
  sun.updateMatrixWorld(); sun.target.updateMatrixWorld();
  _lv.lookAt(sun.position, t, new THREE.Vector3(0, 0, 1)).setPosition(sun.position).invert();
  // esquinas de pantalla en el suelo (+ altura de edificios), recortadas a la maqueta
  const corners = [[0, 0], [innerWidth, 0], [0, innerHeight], [innerWidth, innerHeight]].map(([x, y]) => groundAt(x, y));
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const g of corners) {
    g.x = THREE.MathUtils.clamp(g.x, RECT.x0, RECT.x1); g.y = THREE.MathUtils.clamp(g.y, RECT.y0, RECT.y1);
    for (const z of [0, 80]) {
      const q = new THREE.Vector3(g.x, g.y, z).applyMatrix4(_lv);
      x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y);
    }
  }
  const sc = sun.shadow.camera;
  sc.left = x0 - 20; sc.right = x1 + 20; sc.bottom = y0 - 20; sc.top = y1 + 20;
  sc.near = 100; sc.far = 12000;
  sc.updateProjectionMatrix();
  const texel = Math.max(x1 - x0, y1 - y0) / sun.shadow.mapSize.x;
  sun.shadow.normalBias = texel * 0.6;
}

// ------------------------------------------------------------------ entrada (pointer events)
const cv = renderer.domElement;
const ptrs = new Map();
let rotAcc = 0, rotando = false;
cv.addEventListener("contextmenu", (e) => e.preventDefault());
cv.addEventListener("pointerdown", (e) => {
  cv.setPointerCapture(e.pointerId);
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  rotando = e.button === 2 || (e.button === 0 && e.shiftKey);
  rotAcc = 0;
  $("ayuda").classList.add("tenue");
});
cv.addEventListener("pointermove", (e) => {
  const p = ptrs.get(e.pointerId); if (!p) return;
  if (ptrs.size === 1) {
    if (rotando) {
      rotAcc += e.clientX - p.x;
      if (Math.abs(rotAcc) > 90) { girar(rotAcc > 0 ? -1 : 1); rotAcc = 0; }
    } else panPx(p.x, p.y, e.clientX, e.clientY);
    p.x = e.clientX; p.y = e.clientY;
  } else if (ptrs.size === 2) {
    const [a, b] = [...ptrs.values()];
    const mx0 = (a.x + b.x) / 2, my0 = (a.y + b.y) / 2, d0 = Math.hypot(a.x - b.x, a.y - b.y);
    p.x = e.clientX; p.y = e.clientY;
    const mx1 = (a.x + b.x) / 2, my1 = (a.y + b.y) / 2, d1 = Math.hypot(a.x - b.x, a.y - b.y);
    if (d0 > 0 && d1 > 0) zoomAt(mx0, my0, d0 / d1);
    panPx(mx0, my0, mx1, my1);
  }
});
const soltar = (e) => { ptrs.delete(e.pointerId); if (!ptrs.size) rotando = false; };
cv.addEventListener("pointerup", soltar);
cv.addEventListener("pointercancel", soltar);
cv.addEventListener("wheel", (e) => {
  e.preventDefault();
  const k = e.ctrlKey ? 0.01 : e.deltaMode === 1 ? 0.05 : 0.0016;
  zoomAt(e.clientX, e.clientY, Math.exp(THREE.MathUtils.clamp(e.deltaY * k, -0.6, 0.6)));
}, { passive: false });
addEventListener("keydown", (e) => {
  if (e.target.closest?.("button,a,input")) return;
  if (e.key === "q" || e.key === "Q") girar(-1);
  else if (e.key === "e" || e.key === "E") girar(1);
  else if (e.key === "+" || e.key === "=") zoomAt(innerWidth / 2, innerHeight / 2, 0.8);
  else if (e.key === "-") zoomAt(innerWidth / 2, innerHeight / 2, 1.25);
  else if (e.key === "0") encajar();
});
addEventListener("resize", () => { renderer.setSize(innerWidth, innerHeight); updateCamera(); });

// ------------------------------------------------------------------ botones
let arbolesOn = true;
function aplicarArboles() { arboles.forEach((m) => (m.visible = arbolesOn)); $("bArboles").classList.toggle("on", arbolesOn); requestRender(); }
$("bIzq").onclick = () => girar(-1);
$("bDer").onclick = () => girar(1);
$("bEncajar").onclick = () => encajar();
$("bArboles").onclick = () => { arbolesOn = !arbolesOn; aplicarArboles(); };
$("bBordes").onclick = () => { bordesOn = !bordesOn; aplicarBordes(); };
$("bSombras").onclick = () => {
  sun.castShadow = !sun.castShadow;
  $("bSombras").classList.toggle("on", sun.castShadow);
  scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; });
  updateCamera();
};
$("bSombras").classList.toggle("on", sun.castShadow);
$("bBordes").classList.toggle("on", bordesOn);
$("bPNG").onclick = () => {
  renderer.render(scene, cam);
  const a = document.createElement("a");
  a.href = renderer.domElement.toDataURL("image/png");
  a.download = "palma-isometrico.png";
  a.click();
};

// ------------------------------------------------------------------ bucle (render bajo demanda)
let dirty = true;
function requestRender() { dirty = true; }
function loop() {
  requestAnimationFrame(loop);
  const d = view.azGoal - view.az;
  if (Math.abs(d) > 1e-4) {
    view.az += Math.abs(d) < 0.002 ? d : d * 0.16;
    updateCamera();
  }
  if (!dirty) return;
  dirty = false;
  renderer.render(scene, cam);
}
encajar();
loop();

// ------------------------------------------------------------------ carga
pintarProgreso();
const pLand = capa("data/iso/land.geojson"), pLU = capa("data/iso/landuse.geojson"),
  pWater = capa("data/iso/water.geojson"), pNat = capa("data/iso/natural.geojson"),
  pRoads = capa("data/iso/roads.geojson"), pWW = capa("data/iso/waterways.geojson"),
  pTrees = capa("data/iso/trees.json"), pBld = capa("data/iso/buildings.geojson");

const tSuelo = Promise.all([pLand, pLU, pWater, pNat]).then((a) => construirSuelo(...a))
  .catch((e) => console.warn("suelo", e));
const tCalles = Promise.all([pRoads, pWW]).then((a) => construirCalles(...a)).catch((e) => console.warn("calles", e));
const tArboles = pTrees.then(construirArboles).catch((e) => console.warn("árboles", e));
const tLod2 = cargarLod2().catch((e) => { console.warn("LoD2", e); return []; });

const ocultarCarga = () => {
  const el = $("carga");
  if (!el || el.classList.contains("fuera")) return;
  el.classList.add("fuera");
  setTimeout(() => el.remove(), 700);
};
const plazo = setTimeout(ocultarCarga, 25000); // si la red es lenta, se ve lo cargado y sigue en segundo plano

const [regionesOk, bld] = await Promise.all([tLod2, pBld, tSuelo, tCalles, tArboles]);
let nFallback = 0;
try { nFallback = construirFallback(bld, regionesOk); } catch (e) { console.warn("extrusiones", e); }
console.info(`isométrico: ${regionesOk.length}/${progreso.tilesTot} teselas LoD2, ${nFallback} huellas extruidas`);
clearTimeout(plazo);
pintarProgreso();
ocultarCarga();
window.__iso = { ready: true, scene, cam, renderer, view, updateCamera, encajar, hemi, sun, nFallback, tiles: regionesOk.length };
if (bordesOn) setTimeout(calcularBordes, 300);
requestRender();
