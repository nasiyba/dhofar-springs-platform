import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { Model } from "./model3d";

export interface Settings { surface: number; look: "photo" | "height"; contours: boolean; exaggeration: number; water: number | null; runoff: boolean; tour: boolean }
export interface Pick { col: number; row: number }

const SURFACE = `
  attribute float hS, hT; attribute vec3 nS, nT; uniform float uMix, uEx; varying vec2 vUv; varying vec3 vN; varying float vH;
  void main() { vUv = uv; vH = mix(hT, hS, uMix); vN = mix(nT, nS, uMix) * vec3(1., 1. / uEx, 1.); gl_Position = projectionMatrix * modelViewMatrix * vec4(position.x, vH * uEx, position.z, 1.); }`;
const SURFACE_COLOR = `
  uniform sampler2D uPhoto; uniform float uHeight, uContour, uRange, uMin, uStep, uPhotoLight; varying vec2 vUv; varying vec3 vN; varying float vH;
  vec3 ramp(float t) { vec3 a = vec3(.10,.36,.62), b = vec3(.36,.71,.72), c = vec3(.93,.88,.62), d = vec3(.80,.50,.28), e = vec3(.98,.96,.94);
    return t < .25 ? mix(a, b, t * 4.) : t < .5 ? mix(b, c, t * 4. - 1.) : t < .75 ? mix(c, d, t * 4. - 2.) : mix(d, e, t * 4. - 3.); }
  void main() {
    float light = max(dot(normalize(vN), normalize(vec3(-.55, .75, -.45))), 0.);
    vec3 photo = texture2D(uPhoto, vUv).rgb * mix(1., .55 + .75 * light, uPhotoLight);
    vec3 col = mix(photo, ramp(clamp(vH / uRange, 0., 1.)) * (.35 + .85 * light), uHeight);
    if (uContour > .5) { float z = (vH + uMin) / uStep, w = fwidth(z); float major = fwidth(z / 5.);
      float line = 1. - smoothstep(0., 1.2, min(fract(z), 1. - fract(z)) / w); float bold = 1. - smoothstep(0., 2.2, min(fract(z / 5.), 1. - fract(z / 5.)) / major);
      col = mix(col, vec3(1.), max(line * .45 * (1. - smoothstep(.25, .6, w)), bold * .9)); }
    gl_FragColor = vec4(col, 1.); }`;
const WALL = `attribute float hS, hT; uniform float uMix, uEx, uBase; varying float vY; void main() { vY = hS < 0. ? uBase : mix(hT, hS, uMix); gl_Position = projectionMatrix * modelViewMatrix * vec4(position.x, vY * uEx, position.z, 1.); }`;
const WALL_COLOR = `varying float vY; uniform float uBand; void main() { float b = sin(vY / uBand) * .5 + .5; gl_FragColor = vec4(mix(vec3(.16,.25,.36), vec3(.24,.35,.47), b), 1.); }`;
const WATER = `attribute float ground; uniform float uLevel, uEx; varying float vDepth; varying vec2 vP; void main() { vDepth = uLevel - ground; vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position.x, uLevel * uEx, position.z, 1.); }`;
const WATER_COLOR = `
  varying float vDepth; varying vec2 vP; uniform float uTime, uSize;
  void main() { if (vDepth <= 0.) discard; vec2 p = vP / uSize * 260.;
    float w = sin(p.x * .9 + uTime * 1.3 + sin(p.y * .7)) + sin(p.y * 1.1 - uTime + sin(p.x * .5 + uTime * .4)) + sin((p.x + p.y) * 1.7 + uTime * 1.9) * .5;
    vec3 col = mix(vec3(.28,.80,.86), vec3(.02,.24,.42), smoothstep(0., 4., vDepth)) + smoothstep(1.5, 2.4, w) * .22;
    float shore = 1. - smoothstep(0., .18, vDepth); gl_FragColor = vec4(mix(col, vec3(.92,.98,1.), shore * .7), mix(.62, .9, smoothstep(0., 3., vDepth))); }`;

export class TerrainScene {
  private renderer: THREE.WebGLRenderer; private scene = new THREE.Scene(); private camera = new THREE.PerspectiveCamera(42, 1, 0.1, 1e5); private controls: OrbitControls;
  private uniforms: Record<string, THREE.IUniform>; private water!: THREE.Mesh; private drops!: THREE.Points; private lines!: THREE.LineSegments; private marker: THREE.Group | null = null; private section = new THREE.Group();
  private routes: { pts: Float32Array; length: number }[] = []; private dropState: { route: number; at: number; speed: number }[] = [];
  private frame = 0; private last = 0; private intro = 0; private side = 0; private flying = true; private mix: number; private ex: number; private level = 0;
  private w: number; private d: number; private size: number; private calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches; private resize: ResizeObserver;

  constructor(private box: HTMLElement, private label: HTMLElement | null, private m: Model, private s: Settings) {
    const { cols, rows, cell, range, minZ } = m.info;
    this.w = (cols - 1) * cell; this.d = (rows - 1) * cell; this.size = Math.max(this.w, this.d); this.mix = s.surface; this.ex = s.exaggeration;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2)); box.appendChild(this.renderer.domElement);
    const photo = new THREE.Texture(m.photo as any); photo.flipY = false; photo.generateMipmaps = true; photo.minFilter = THREE.LinearMipmapLinearFilter; photo.anisotropy = this.renderer.capabilities.getMaxAnisotropy(); photo.needsUpdate = true;
    const step = [0.5, 1, 2, 5, 10, 20, 50].find((x) => range / x <= 45) ?? 100;
    this.uniforms = { uMix: { value: this.mix }, uEx: { value: this.ex }, uPhoto: { value: photo }, uHeight: { value: 0 }, uContour: { value: 0 }, uRange: { value: range }, uMin: { value: minZ }, uStep: { value: step }, uPhotoLight: { value: 0.75 }, uBase: { value: -this.size * 0.045 }, uBand: { value: this.size * 0.006 }, uLevel: { value: 0 }, uTime: { value: 0 }, uSize: { value: this.size } };
    this.buildSurface(); this.buildWater(); this.buildRunoff(); this.buildMarker(); this.scene.add(this.section);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement); this.controls.enableDamping = true; this.controls.maxPolarAngle = Math.PI * 0.49; this.controls.minDistance = this.size * 0.03; this.controls.maxDistance = this.size * 3; this.controls.autoRotateSpeed = 0.9;
    this.camera.near = this.size / 2000; this.camera.far = this.size * 10;
    this.controls.addEventListener("start", () => { this.flying = false; });
    this.resize = new ResizeObserver(() => this.fit()); this.resize.observe(box); this.fit(); this.home(); this.apply(s); this.frame = requestAnimationFrame(this.tick);
  }

  private index = (c: number, r: number) => r * this.m.info.cols + c;
  private x = (c: number) => c * this.m.info.cell - this.w / 2;
  private z = (r: number) => r * this.m.info.cell - this.d / 2;
  /** Height between grid points; NaN outside the survey. */
  height(a: Float32Array, c: number, r: number) {
    const { cols, rows } = this.m.info, c0 = Math.floor(c), r0 = Math.floor(r); if (!(c0 >= 0 && r0 >= 0 && c0 < cols - 1 && r0 < rows - 1)) return NaN;
    const u = c - c0, v = r - r0, i = this.index(c0, r0); return (a[i] * (1 - u) + a[i + 1] * u) * (1 - v) + (a[i + cols] * (1 - u) + a[i + cols + 1] * u) * v;
  }
  private shown = (c: number, r: number) => { const t = this.height(this.m.dtm, c, r); return t + (this.height(this.m.dsm, c, r) - t) * this.mix; };

  private normals(a: Float32Array) {
    const { cols, rows, cell } = this.m.info, out = new Int8Array(cols * rows * 3);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const i = this.index(c, r), h = a[i], pick = (j: number) => (Number.isNaN(a[j]) ? h : a[j]);
      const dx = (c < cols - 1 ? pick(i + 1) : h) - (c > 0 ? pick(i - 1) : h), dz = (r < rows - 1 ? pick(i + cols) : h) - (r > 0 ? pick(i - cols) : h), l = Math.hypot(dx, dz, 2 * cell) || 1;
      out[i * 3] = (-dx / l) * 127; out[i * 3 + 1] = ((2 * cell) / l) * 127; out[i * 3 + 2] = (-dz / l) * 127;
    }
    return new THREE.BufferAttribute(out, 3, true);
  }

  private buildSurface() {
    const { cols, rows } = this.m.info, { dsm, dtm } = this.m, n = cols * rows, pos = new Float32Array(n * 3), uv = new Float32Array(n * 2), faces: number[] = [];
    const clean = (a: Float32Array) => new THREE.BufferAttribute(a.map((v) => (Number.isNaN(v) ? 0 : v)), 1);
    const ok = (c: number, r: number) => c >= 0 && r >= 0 && c < cols - 1 && r < rows - 1 && !Number.isNaN(dsm[this.index(c, r)] + dsm[this.index(c + 1, r)] + dsm[this.index(c, r + 1)] + dsm[this.index(c + 1, r + 1)]);
    const wp: number[] = [], wS: number[] = [], wT: number[] = [], wi: number[] = [];
    const wall = (a: [number, number], b: [number, number]) => { const k = wS.length; for (const [c, r] of [a, b]) { const i = this.index(c, r); wp.push(this.x(c), 0, this.z(r), this.x(c), 0, this.z(r)); wS.push(dsm[i], -1); wT.push(dtm[i], -1); } wi.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); };
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const i = this.index(c, r); pos[i * 3] = this.x(c); pos[i * 3 + 2] = this.z(r); uv[i * 2] = (c + 0.5) / cols; uv[i * 2 + 1] = (r + 0.5) / rows;
      if (!ok(c, r)) continue;
      faces.push(i, i + cols, i + 1, i + 1, i + cols, i + cols + 1);
      if (!ok(c, r - 1)) wall([c, r], [c + 1, r]); if (!ok(c, r + 1)) wall([c, r + 1], [c + 1, r + 1]); if (!ok(c - 1, r)) wall([c, r], [c, r + 1]); if (!ok(c + 1, r)) wall([c + 1, r], [c + 1, r + 1]);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); g.setAttribute("hS", clean(dsm)); g.setAttribute("hT", clean(dtm)); g.setAttribute("nS", this.normals(dsm)); g.setAttribute("nT", this.normals(dtm)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(faces), 1));
    this.add(new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: SURFACE, fragmentShader: SURFACE_COLOR, side: THREE.DoubleSide })));
    const e = new THREE.BufferGeometry(); e.setAttribute("position", new THREE.Float32BufferAttribute(wp, 3)); e.setAttribute("hS", new THREE.Float32BufferAttribute(wS, 1)); e.setAttribute("hT", new THREE.Float32BufferAttribute(wT, 1)); e.setIndex(wi);
    this.add(new THREE.Mesh(e, new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: WALL, fragmentShader: WALL_COLOR, side: THREE.DoubleSide })));
    const w = new THREE.BufferGeometry(); w.setAttribute("position", g.getAttribute("position")); w.setAttribute("ground", g.getAttribute("hT")); w.setIndex(g.getIndex()); this.water = new THREE.Mesh(w);
  }
  private add<T extends THREE.Object3D>(o: T) { o.frustumCulled = false; this.scene.add(o); return o; }
  private buildWater() { this.water.material = new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: WATER, fragmentShader: WATER_COLOR, transparent: true, depthWrite: false, side: THREE.DoubleSide }); this.water.renderOrder = 2; this.add(this.water); }

  private buildRunoff() {
    for (const p of this.m.info.paths) { const pts = new Float32Array(p.flat()); if (p.length > 4) this.routes.push({ pts, length: p.length - 1 }); }
    const total = this.routes.reduce((a, r) => a + r.length, 0), count = Math.min(2600, Math.round(total * 1.6));
    for (const [k, r] of this.routes.entries()) { const share = Math.max(4, Math.round((r.length / total) * count)); for (let i = 0; i < share; i++) this.dropState.push({ route: k, at: Math.random() * r.length, speed: 5 + Math.random() * 4 }); }
    const dot = document.createElement("canvas"); dot.width = dot.height = 32; const g = dot.getContext("2d")!, grad = g.createRadialGradient(16, 16, 0, 16, 16, 16); grad.addColorStop(0, "rgba(255,255,255,1)"); grad.addColorStop(0.35, "rgba(120,220,255,.95)"); grad.addColorStop(1, "rgba(60,170,255,0)"); g.fillStyle = grad; g.fillRect(0, 0, 32, 32);
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(this.dropState.length * 3), 3));
    this.drops = this.add(new THREE.Points(geo, new THREE.PointsMaterial({ map: new THREE.CanvasTexture(dot), size: this.size * 0.011, transparent: true, depthWrite: false }))); this.drops.renderOrder = 3;
    const seg = this.routes.reduce((a, r) => a + r.length * 6, 0); const lg = new THREE.BufferGeometry(); lg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(seg), 3));
    this.lines = this.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x49bdf5, transparent: true, opacity: 0.75, depthWrite: false })));
  }
  private routePoint(k: number, at: number) { const { pts, length } = this.routes[k], i = Math.min(Math.floor(at), length - 1), u = at - i; return [pts[i * 2] + (pts[i * 2 + 2] - pts[i * 2]) * u, pts[i * 2 + 1] + (pts[i * 2 + 3] - pts[i * 2 + 1]) * u]; }
  private placeLines() {
    const a = this.lines.geometry.getAttribute("position") as THREE.BufferAttribute; let k = 0; const lift = this.size * 0.0015;
    this.routes.forEach((r) => { for (let i = 0; i < r.length; i++) for (const j of [i, i + 1]) { const c = r.pts[j * 2], w = r.pts[j * 2 + 1], h = this.shown(c, w); a.setXYZ(k++, this.x(c), (Number.isNaN(h) ? 0 : h) * this.ex + lift, this.z(w)); } });
    a.needsUpdate = true;
  }
  private buildMarker() {
    const at = this.m.info.spring; if (!at) return; const h = this.size * 0.07;
    this.marker = new THREE.Group(); const pole = new THREE.Mesh(new THREE.CylinderGeometry(h * 0.02, h * 0.02, h, 8), new THREE.MeshBasicMaterial({ color: 0xffffff })); pole.position.y = h / 2;
    const ball = new THREE.Mesh(new THREE.SphereGeometry(h * 0.1, 20, 14), new THREE.MeshBasicMaterial({ color: 0x56c7fb })); ball.position.y = h; this.marker.add(pole, ball); this.add(this.marker);
  }

  home() { this.intro = 0; this.flying = true; this.controls.target.set(0, this.m.info.range * 0.3 * this.ex, 0); this.fly(this.calm ? 1 : 0); }
  private fly(t: number) { const k = 1 - (1 - t) ** 3, dist = this.size * (2.3 - 1.05 * k) * Math.max(1, (1.25 * this.box.clientHeight) / Math.max(1, this.box.clientWidth - this.side)), turn = 0.5 + 0.9 * k, tilt = 1.15 - 0.52 * k; this.camera.position.set(Math.sin(turn) * Math.cos(tilt) * dist, this.controls.target.y + Math.sin(tilt) * dist, Math.cos(turn) * Math.cos(tilt) * dist); }
  private fit() { const w = this.box.clientWidth || 1, h = this.box.clientHeight || 1; this.renderer.setSize(w, h); this.camera.aspect = w / h;
    // Centre the model in the space left of the controls.
    this.side = window.matchMedia("(min-width: 1181px)").matches ? 312 : 0; this.camera.setViewOffset(w, h, this.side / 2, 0, w, h); this.camera.updateProjectionMatrix(); }

  apply(s: Settings) {
    this.s = s; this.uniforms.uHeight.value = s.look === "height" ? 1 : 0; this.uniforms.uContour.value = s.contours ? 1 : 0;
    this.water.visible = s.water !== null; this.drops.visible = this.lines.visible = s.runoff; this.controls.autoRotate = s.tour; if (s.tour) this.flying = false;
  }
  /** Area and volume of ground below a level, in m² and m³. */
  flooded(level: number) { let cells = 0, depth = 0; for (const g of this.m.dtm) if (g < level) { cells++; depth += level - g; } const a = this.m.info.cell ** 2; return { area: cells * a, volume: depth * a }; }

  pick(clientX: number, clientY: number): Pick | null {
    const b = this.renderer.domElement.getBoundingClientRect(), ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2(((clientX - b.left) / b.width) * 2 - 1, 1 - ((clientY - b.top) / b.height) * 2), this.camera);
    const hit = new THREE.Vector3(), top = this.m.info.range * this.ex, space = new THREE.Box3(new THREE.Vector3(-this.w / 2, -1, -this.d / 2), new THREE.Vector3(this.w / 2, top + 1, this.d / 2));
    const { origin, direction } = ray.ray; if (!space.containsPoint(origin)) { if (!ray.ray.intersectBox(space, hit)) return null; } else hit.copy(origin);
    const step = this.m.info.cell * 0.5, reach = Math.ceil((Math.hypot(this.w, this.d) + top) / step);
    for (let i = 0; i < reach; i++) { const c = (hit.x + this.w / 2) / this.m.info.cell, r = (hit.z + this.d / 2) / this.m.info.cell, h = this.shown(c, r); if (!Number.isNaN(h) && hit.y <= h * this.ex) return { col: c, row: r }; hit.addScaledVector(direction, step); }
    return null;
  }
  showSection(points: Pick[]) {
    this.section.traverse((o) => { (o as THREE.Mesh).geometry?.dispose(); }); this.section.clear(); const color = 0xffd34d, lift = this.size * 0.002;
    const at = (c: number, r: number) => { const h = this.shown(c, r); return Number.isNaN(h) ? null : new THREE.Vector3(this.x(c), h * this.ex + lift, this.z(r)); };
    for (const p of points) { const v = at(p.col, p.row); if (v) { const b = new THREE.Mesh(new THREE.SphereGeometry(this.size * 0.006, 16, 12), new THREE.MeshBasicMaterial({ color })); b.position.copy(v); this.section.add(b); } }
    if (points.length === 2) { const [a, b] = points, line = Array.from({ length: 401 }, (_, i) => at(a.col + ((b.col - a.col) * i) / 400, a.row + ((b.row - a.row) * i) / 400)).filter((v): v is THREE.Vector3 => v !== null); if (line.length > 1) this.section.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(line), 400, this.size * 0.0016, 6), new THREE.MeshBasicMaterial({ color }))); }
  }

  private lastPlace = "";
  private tick = (now: number) => {
    this.frame = requestAnimationFrame(this.tick); const dt = Math.min(0.1, (now - (this.last || now)) / 1000); this.last = now; const ease = this.calm ? 1 : 1 - Math.exp(-dt * 4);
    const near = (a: number, b: number) => (Math.abs(a - b) < 0.002 ? b : a + (b - a) * ease);
    this.mix = near(this.mix, this.s.surface); this.ex = near(this.ex, this.s.exaggeration); this.level = this.s.water === null ? 0 : near(this.level, this.s.water);
    this.uniforms.uMix.value = this.mix; this.uniforms.uEx.value = this.ex; this.uniforms.uLevel.value = this.level; this.uniforms.uTime.value += this.calm ? 0 : dt;
    if (this.flying && this.intro < 1) { this.intro = Math.min(1, this.intro + dt / 3.2); this.fly(this.intro); } this.controls.update(dt);
    const place = `${this.mix.toFixed(3)}|${this.ex.toFixed(3)}`; const moved = place !== this.lastPlace; this.lastPlace = place;
    if (this.lines.visible && (moved || !this.lines.userData.placed)) { this.placeLines(); this.lines.userData.placed = true; } else if (moved) this.lines.userData.placed = false;
    if (this.drops.visible) {
      const a = this.drops.geometry.getAttribute("position") as THREE.BufferAttribute, lift = this.size * 0.003;
      this.dropState.forEach((d, i) => { if (!this.calm) d.at += d.speed * dt; if (d.at >= this.routes[d.route].length) d.at = 0; const [c, r] = this.routePoint(d.route, d.at), h = this.shown(c, r); a.setXYZ(i, this.x(c), Number.isNaN(h) ? -1e6 : h * this.ex + lift, this.z(r)); }); a.needsUpdate = true;
    }
    if (this.marker) {
      const [c, r] = this.m.info.spring!, h = this.shown(c, r); this.marker.position.set(this.x(c), (Number.isNaN(h) ? 0 : h) * this.ex, this.z(r));
      if (this.label) { const p = this.marker.position.clone(); p.y += this.size * 0.085; p.project(this.camera); this.label.style.transform = `translate(-50%, -100%) translate(${((p.x + 1) / 2) * this.box.clientWidth}px, ${((1 - p.y) / 2) * this.box.clientHeight}px)`; this.label.style.visibility = p.z < 1 ? "visible" : "hidden"; }
    }
    this.renderer.render(this.scene, this.camera);
  };
  dispose() {
    cancelAnimationFrame(this.frame); this.resize.disconnect(); this.controls.dispose();
    this.scene.traverse((o) => { const x = o as THREE.Mesh; x.geometry?.dispose(); const mat = x.material as THREE.Material | undefined; (mat as any)?.map?.dispose(); mat?.dispose(); });
    (this.uniforms.uPhoto.value as THREE.Texture).dispose(); this.renderer.dispose(); this.renderer.forceContextLoss(); this.renderer.domElement.remove();
  }
}
