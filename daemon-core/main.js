// cityd Core — 3D / WebXR Backstage of the 2D Cyberpunk City.
//
// Drops the viewer down a finite 4-flight section of the Overlook Well shaft into
// a dark reflecting chamber where the 2D city's scenes orbit a pulsing cyan/amber
// core as live clickable/VR portals back into places/*.html.
import * as THREE from "./vendor/three.module.js";
import { VRButton } from "./vendor/VRButton.js";

const WHITE = [0.85, 0.86, 0.86];
const TEAL = [0.02, 0.28, 0.34];
const FOG = [0.004, 0.014, 0.022];
const STRIP = [0.75 * 5.5, 0.96 * 5.5, 1.0 * 5.5];
const BALL_ORANGE = [1.0 * 1.8, 0.42 * 1.8, 0.06 * 1.8];
const BALL_TEAL = [0.08 * 1.8, 0.92 * 1.8, 1.0 * 1.8];

const PORTALS = [
  { name: "Station", href: "station.html", img: "../pics/station-hall.jpg", accent: 0x7df0ff },
  { name: "Street", href: "street.html", img: "../pics/street-main.jpg", accent: 0xffc56d },
  { name: "Rooftop", href: "rooftop.html", img: "../pics/rooftop-main.jpg", accent: 0x7df0ff },
  { name: "Library", href: "library.html", img: "../pics/library-room.jpg", accent: 0xffc56d },
  { name: "Bar", href: "bar.html", img: "../pics/bar-neon.jpg", accent: 0x7df0ff },
  { name: "Arcade", href: "arcade.html", img: "../pics/arcade-main.jpg", accent: 0xffc56d },
  { name: "Square", href: "square.html", img: "../pics/square-main.jpg", accent: 0x7df0ff },
  { name: "Deep Cistern · Vault", href: "vault.html", img: "../pics/daemon-room.jpg", accent: 0xffb85c },
  { name: "Sector 9 · Skybridge", href: "skybridge.html", img: "../pics/rooftop-main.jpg", accent: 0x7df0ff },
  { name: "Terminal · Exit", href: "daemon.html", img: "../pics/daemon-room.jpg", accent: 0x4bff9c },
];

const statusEl = document.getElementById("status");
const tipEl = document.getElementById("portal-tip");
const fadeEl = document.getElementById("fade");
const hud = document.getElementById("hud");

const [meta, bin, lightmap] = await Promise.all([
  fetch("../daemon-core/assets/module.json").then((r) => r.json()),
  fetch("../daemon-core/assets/module.bin").then((r) => r.arrayBuffer()),
  new THREE.TextureLoader().loadAsync("../daemon-core/assets/lightmap.png"),
]);
const H = meta.moduleHeight; // 12.0 m

// ---------- Renderer & Scene ----------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.AgXToneMapping;
renderer.toneMappingExposure = 0.72;
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType("local");
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color().setRGB(...FOG, THREE.LinearSRGBColorSpace);
scene.fog = new THREE.FogExp2(new THREE.Color().setRGB(...FOG, THREE.LinearSRGBColorSpace), 0.017);

const camera = new THREE.PerspectiveCamera(64, innerWidth / innerHeight, 0.05, 250);
const rig = new THREE.Group();
rig.add(camera);
scene.add(rig);

// Subtle chamber lights
scene.add(new THREE.AmbientLight(0x163240, 0.7));
const coreLightCyan = new THREE.PointLight(0x7df0ff, 18, 45, 1.5);
coreLightCyan.position.set(0, 4.2, 0);
scene.add(coreLightCyan);
const coreLightAmber = new THREE.PointLight(0xffb454, 12, 35, 1.6);
coreLightAmber.position.set(0, 2.6, 0);
scene.add(coreLightAmber);

// ---------- Overhead Finite Staircase Shaft (reusing baked Cycles module) ----------
const common = /* glsl */ `
  uniform vec3 fogColor;
  uniform float fadeNear, fadeFar;
  varying float vDist;
  float fade() { return smoothstep(fadeNear, fadeFar, vDist); }
`;
const vertex = /* glsl */ `
  varying float vDist;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vDist = length(mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`;
const fogUniforms = () => ({
  fogColor: { value: new THREE.Vector3(...FOG) },
  fadeNear: { value: 6.0 },
  fadeFar: { value: 78.0 },
});
lightmap.colorSpace = THREE.NoColorSpace;
lightmap.anisotropy = renderer.capabilities.getMaxAnisotropy();

const wellMat = new THREE.ShaderMaterial({
  uniforms: {
    ...fogUniforms(),
    lightmap: { value: lightmap },
    lightScale: { value: meta.lightScale },
    white: { value: new THREE.Vector3(...WHITE) },
    teal: { value: new THREE.Vector3(...TEAL) },
  },
  vertexShader: vertex,
  fragmentShader: /* glsl */ `
    ${common}
    uniform sampler2D lightmap;
    uniform float lightScale;
    uniform vec3 white, teal;
    varying vec2 vUv;
    void main() {
      float f = fade();
      vec3 albedo = mix(white, teal, smoothstep(0.0, 0.55, f));
      vec3 enc = texture2D(lightmap, vUv).rgb;
      vec3 lit = albedo * enc * enc * lightScale;
      gl_FragColor = vec4(mix(lit, fogColor, f), 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `,
});
const glowMat = (rgb) =>
  new THREE.ShaderMaterial({
    uniforms: { ...fogUniforms(), glow: { value: new THREE.Vector3(...rgb) } },
    vertexShader: vertex,
    fragmentShader: /* glsl */ `
      ${common}
      uniform vec3 glow;
      void main() {
        gl_FragColor = vec4(mix(glow, fogColor, fade()), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });

const toYUp = (src) => {
  const out = new Float32Array(src.length);
  for (let i = 0; i < src.length; i += 3) {
    out[i] = src[i];
    out[i + 1] = src[i + 2];
    out[i + 2] = -src[i + 1];
  }
  return out;
};
const { bakedVerts, stripVerts } = meta.counts;
let offset = 0;
const take = (n) => {
  const a = new Float32Array(bin, offset, n);
  offset += n * 4;
  return a;
};
const wellGeo = new THREE.BufferGeometry();
wellGeo.setAttribute("position", new THREE.BufferAttribute(toYUp(take(bakedVerts * 3)), 3));
wellGeo.setAttribute("uv", new THREE.BufferAttribute(take(bakedVerts * 2), 2));
const stripGeo = new THREE.BufferGeometry();
stripGeo.setAttribute("position", new THREE.BufferAttribute(toYUp(take(stripVerts * 3)), 3));
const stripMat = glowMat(STRIP);

// Stack 8 modules rising high above the chamber ceiling (bottom edge opens at y = 14 m, top at 110 m)
const SHAFT_BASE_Y = 26.0; // module spans [y - 12, y], so k=0 bottom is y = 14 m
for (let k = 0; k < 8; k++) {
  const well = new THREE.Mesh(wellGeo, wellMat);
  const strips = new THREE.Mesh(stripGeo, stripMat);
  well.position.y = strips.position.y = SHAFT_BASE_Y + k * H;
  scene.add(well, strips);
}

// Drifting glowing orange & teal spheres falling out of the overhead shaft into the core
const driftSpheres = [];
const sphereGeo = new THREE.SphereGeometry(0.19, 20, 12);
const orangeBallMat = glowMat(BALL_ORANGE);
const tealBallMat = glowMat(BALL_TEAL);
for (let i = 0; i < 36; i++) {
  const isOrange = i % 2 === 0;
  const mesh = new THREE.Mesh(sphereGeo, isOrange ? orangeBallMat : tealBallMat);
  const angle = (i / 36) * Math.PI * 2 + (i % 3) * 0.5;
  const radius = 2.2 + (i % 5) * 1.1;
  driftSpheres.push({
    mesh,
    angle,
    radius,
    y: 4 + (i / 36) * 96,
    speed: isOrange ? 2.4 + (i % 4) * 0.3 : -(1.8 + (i % 3) * 0.3),
  });
  scene.add(mesh);
}

// ---------- Chamber Floor & Architectural Rings ----------
const floorGeo = new THREE.CircleGeometry(75, 64);
const floorMat = new THREE.MeshStandardMaterial({
  color: 0x050b11,
  roughness: 0.14,
  metalness: 0.72,
  transparent: true,
  opacity: 0.84, // lets inverted reflections underneath shine through cleanly!
});
const floor = new THREE.Mesh(floorGeo, floorMat);
floor.rotation.x = -Math.PI / 2;
scene.add(floor);

// Subtle concentric cyan floor rings around the core
for (const r of [3.2, 7.6, 11.2, 16.5]) {
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(r - 0.03, r + 0.03, 96),
    new THREE.MeshBasicMaterial({ color: 0x7df0ff, transparent: true, opacity: r === 11.2 ? 0.28 : 0.12, side: THREE.DoubleSide }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.01;
  scene.add(ring);
}

// ---------- Central Pulsing cityd Core (+ floor reflection) ----------
const coreGroup = new THREE.Group();
coreGroup.position.set(0, 3.6, 0);
scene.add(coreGroup);

const coreOuter = new THREE.Mesh(
  new THREE.OctahedronGeometry(1.35, 0),
  new THREE.MeshBasicMaterial({ color: 0x7df0ff, wireframe: true, transparent: true, opacity: 0.65 }),
);
const coreMid = new THREE.Mesh(
  new THREE.IcosahedronGeometry(0.85, 0),
  new THREE.MeshBasicMaterial({ color: 0x18a8c4, transparent: true, opacity: 0.35 }),
);
const coreInner = new THREE.Mesh(
  new THREE.OctahedronGeometry(0.42, 0),
  new THREE.MeshBasicMaterial({ color: 0xffc56d }),
);
coreGroup.add(coreOuter, coreMid, coreInner);

const coreRefl = coreGroup.clone();
coreRefl.scale.y = -1;
coreRefl.position.y = -3.6;
scene.add(coreRefl);

// ---------- Orbiting Cyberpunk Scene Portals (live textures from ../pics/) ----------
const ORBIT_RADIUS = 11.2;
const PANE_W = 3.8;
const PANE_H = 2.14;
const portalGroup = new THREE.Group();
scene.add(portalGroup);

const texLoader = new THREE.TextureLoader();
const portalHitMeshes = [];
const portalEntries = [];

function makeLabelTexture(text) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 64;
  const ctx = c.getContext("2d");
  ctx.clearRect(0, 0, 512, 64);
  ctx.fillStyle = "rgba(225, 248, 250, 0.88)";
  ctx.font = "600 26px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text.toUpperCase(), 256, 32);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

PORTALS.forEach((p, idx) => {
  const angle = (idx / PORTALS.length) * Math.PI * 2;
  const holder = new THREE.Group();
  holder.position.set(Math.sin(angle) * ORBIT_RADIUS, 2.75, Math.cos(angle) * ORBIT_RADIUS);
  holder.lookAt(0, 2.75, 0);

  const tex = texLoader.load(p.img);
  tex.colorSpace = THREE.SRGBColorSpace;

  const paneMat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
  });
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(PANE_W, PANE_H), paneMat);
  pane.userData.portal = p;
  holder.add(pane);
  portalHitMeshes.push(pane);

  // Glowing perimeter frame
  const borderMat = new THREE.LineBasicMaterial({ color: p.accent, transparent: true, opacity: 0.6 });
  const border = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.PlaneGeometry(PANE_W + 0.08, PANE_H + 0.08)),
    borderMat,
  );
  holder.add(border);

  // Floating title below pane
  const label = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 0.34),
    new THREE.MeshBasicMaterial({ map: makeLabelTexture(p.name), transparent: true, side: THREE.DoubleSide }),
  );
  label.position.set(0, -PANE_H / 2 - 0.3, 0);
  holder.add(label);

  // Mirrored reflection beneath the translucent obsidian floor
  const refl = new THREE.Mesh(
    new THREE.PlaneGeometry(PANE_W, PANE_H),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.24, side: THREE.DoubleSide }),
  );
  refl.scale.y = -1;
  refl.position.set(0, -5.5, 0);
  holder.add(refl);

  portalGroup.add(holder);
  portalEntries.push({ p, holder, pane, borderMat, baseAngle: angle, lift: 0 });
});

// ---------- VR Right-Controller Laser ----------
const vrRayPositions = new Float32Array(6);
const vrRayGeo = new THREE.BufferGeometry();
vrRayGeo.setAttribute("position", new THREE.BufferAttribute(vrRayPositions, 3));
const vrRayMat = new THREE.LineBasicMaterial({ color: 0x7df0ff, transparent: true, opacity: 0.65 });
const vrRayLine = new THREE.Line(vrRayGeo, vrRayMat);
vrRayLine.frustumCulled = false;
vrRayLine.visible = false;
scene.add(vrRayLine);

const vrHands = { left: null, right: null };
let vrSnapReady = true;

// ---------- Camera, Descent & Navigation ----------
const state = {
  dropping: true,
  dropT: 0,
  dropDur: 7.5,
  yaw: 0,
  pitch: 0,
  pos: new THREE.Vector3(0, 1.85, 6.2),
  exiting: false,
};

function startDrop() {
  state.dropping = true;
  state.dropT = 0;
  state.yaw = 0;
  state.pitch = -Math.PI * 0.48;
  state.pos.set(0, 82, 0);
}
startDrop();

let hoveredPortal = null;
function enterPortal(portal) {
  if (state.exiting || !portal) return;
  state.exiting = true;
  fadeEl.classList.add("on");
  if (renderer.xr.isPresenting) {
    renderer.xr.getSession()?.end().catch(() => {});
  }
  setTimeout(() => {
    window.location.href = portal.href;
  }, 420);
}

// Desktop pointer look + click portal
let drag = null;
let dragMoved = false;
const mouseNdc = new THREE.Vector2(9, 9);
const raycaster = new THREE.Raycaster();

renderer.domElement.addEventListener("pointerdown", (e) => {
  drag = { x: e.clientX, y: e.clientY };
  dragMoved = false;
  renderer.domElement.setPointerCapture(e.pointerId);
});
renderer.domElement.addEventListener("pointermove", (e) => {
  mouseNdc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  if (!drag) return;
  const dx = e.clientX - drag.x;
  const dy = e.clientY - drag.y;
  if (Math.abs(dx) + Math.abs(dy) > 3) dragMoved = true;
  if (state.dropping && dragMoved) {
    // Allow user to gently look around even during drop
  }
  state.yaw += dx * 0.004;
  state.pitch = Math.max(-Math.PI * 0.48, Math.min(Math.PI * 0.48, state.pitch + dy * 0.004));
  drag = { x: e.clientX, y: e.clientY };
});
renderer.domElement.addEventListener("pointerup", (e) => {
  if (!dragMoved) {
    mouseNdc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    raycaster.setFromCamera(mouseNdc, camera);
    const hits = raycaster.intersectObjects(portalHitMeshes, false);
    if (hits.length > 0) enterPortal(hits[0].object.userData.portal);
  }
  drag = null;
});

const keys = new Set();
addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key.toLowerCase();
  keys.add(k);
  if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) {
    state.dropping = false;
    e.preventDefault();
  }
});
addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));
addEventListener("blur", () => keys.clear());

document.getElementById("replay").onclick = () => startDrop();

// Auto-hide HUD
let idleTimer;
let hudHovered = false;
const scheduleHide = () => {
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    if (!hudHovered) document.body.classList.add("idle");
  }, 2500);
};
const wake = () => {
  document.body.classList.remove("idle");
  scheduleHide();
};
hud.addEventListener("pointerenter", () => { hudHovered = true; document.body.classList.remove("idle"); clearTimeout(idleTimer); });
hud.addEventListener("pointerleave", () => { hudHovered = false; scheduleHide(); });
["pointermove", "pointerdown"].forEach((ev) => addEventListener(ev, wake));

// VR setup (only show Enter VR when supported)
if (navigator.xr?.isSessionSupported) {
  navigator.xr.isSessionSupported("immersive-vr").then((ok) => {
    if (!ok) return;
    const btn = VRButton.createButton(renderer);
    btn.id = "vr";
    document.getElementById("vrslot").append(btn);
  }).catch(() => {});
}
renderer.xr.addEventListener("sessionstart", () => {
  state.dropping = false;
  state.pos.set(0, 1.85, 6.2);
  rig.position.copy(state.pos);
});
renderer.xr.addEventListener("sessionend", () => {
  vrHands.left = vrHands.right = null;
  vrRayLine.visible = false;
});
for (let i = 0; i < 2; i++) {
  const ctrl = renderer.xr.getController(i);
  ctrl.addEventListener("connected", (e) => {
    const hand = e.data?.handedness;
    if (hand === "left" || hand === "right") vrHands[hand] = ctrl;
  });
  ctrl.addEventListener("disconnected", () => {
    if (vrHands.left === ctrl) vrHands.left = null;
    if (vrHands.right === ctrl) vrHands.right = null;
  });
  ctrl.addEventListener("select", () => {
    if (vrHands.left === ctrl) return;
    if (hoveredPortal) enterPortal(hoveredPortal);
  });
  rig.add(ctrl);
}

function fit() {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
}
addEventListener("resize", fit);
fit();

// ---------- Animation Loop ----------
const timer = new THREE.Timer();
const _fwd = new THREE.Vector3();
const _right = new THREE.Vector3();
const _rayOrig = new THREE.Vector3();
const _rayDir = new THREE.Vector3();
const _rayQ = new THREE.Quaternion();
const Y = new THREE.Vector3(0, 1, 0);
const X = new THREE.Vector3(1, 0, 0);
const qYaw = new THREE.Quaternion();
const qPitch = new THREE.Quaternion();
let elapsed = 0;

renderer.setAnimationLoop(() => {
  timer.update();
  const dt = Math.min(timer.getDelta(), 0.05);
  elapsed += dt;
  const inVR = renderer.xr.isPresenting;

  // Pulse & rotate central core
  coreOuter.rotation.y = elapsed * 0.28;
  coreOuter.rotation.x = Math.sin(elapsed * 0.4) * 0.25;
  coreMid.rotation.y = -elapsed * 0.42;
  coreInner.rotation.y = elapsed * 0.85;
  const pulse = 1 + 0.08 * Math.sin(elapsed * 2.2);
  coreInner.scale.setScalar(pulse);
  coreLightCyan.intensity = 16 + 4 * Math.sin(elapsed * 1.7);
  coreRefl.rotation.copy(coreGroup.rotation);

  // Orbit the 8 cyberpunk scene portals gently
  portalGroup.rotation.y = elapsed * 0.055;

  // Drift glowing balls through the overhead shaft
  for (const s of driftSpheres) {
    s.y -= s.speed * dt;
    if (s.y < 3.6) s.y = 98;
    if (s.y > 98) s.y = 3.6;
    const a = s.angle + elapsed * 0.14 * Math.sign(s.speed);
    const shrink = THREE.MathUtils.clamp((s.y - 3.6) / 14, 0.2, 1);
    s.mesh.position.set(Math.cos(a) * s.radius * shrink, s.y, Math.sin(a) * s.radius * shrink);
  }

  // Opening descent from the overhead shaft into the chamber (7.5s, stays looking down the well first)
  if (state.dropping && !inVR) {
    state.dropT = Math.min(1, state.dropT + dt / state.dropDur);
    const ease = 1 - Math.pow(1 - state.dropT, 2.4);
    state.pos.set(0, THREE.MathUtils.lerp(82, 1.85, ease), THREE.MathUtils.lerp(0, 6.2, Math.pow(state.dropT, 3.0)));
    // Look straight down through the turning stairs, then smoothly tilt up as the chamber opens
    const tiltT = THREE.MathUtils.smoothstep(state.dropT, 0.58, 1.0);
    state.pitch = THREE.MathUtils.lerp(-Math.PI * 0.48, 0.06, tiltT);
    state.yaw = (1 - ease) * Math.PI * 1.25;
    if (state.dropT >= 1) state.dropping = false;
  } else {
    // Free movement inside the chamber (and up into the shaft!)
    let inFwd = (keys.has("w") || keys.has("arrowup") ? 1 : 0) - (keys.has("s") || keys.has("arrowdown") ? 1 : 0);
    let inRight = (keys.has("d") || keys.has("arrowright") ? 1 : 0) - (keys.has("a") || keys.has("arrowleft") ? 1 : 0);
    let inUp = (keys.has(" ") ? 1 : 0) - (keys.has("shift") ? 1 : 0);

    if (inVR) {
      const session = renderer.xr.getSession();
      if (session) {
        for (const src of session.inputSources) {
          const gp = src.gamepad;
          if (!gp) continue;
          const ax = gp.axes.length >= 4 ? gp.axes[2] : gp.axes[0] || 0;
          const ay = gp.axes.length >= 4 ? gp.axes[3] : gp.axes[1] || 0;
          if (src.handedness === "left") {
            if (Math.abs(ax) > 0.15) inRight += ax;
            if (Math.abs(ay) > 0.15) inFwd -= ay;
          } else if (src.handedness === "right") {
            if (Math.abs(ax) > 0.65 && vrSnapReady) {
              state.yaw -= Math.sign(ax) * (Math.PI / 6);
              vrSnapReady = false;
            } else if (Math.abs(ax) < 0.25) vrSnapReady = true;
          }
        }
      }
    }

    camera.getWorldDirection(_fwd);
    _fwd.y = 0;
    if (_fwd.lengthSq() > 1e-4) _fwd.normalize();
    _right.crossVectors(_fwd, Y).normalize();

    state.pos.addScaledVector(_fwd, inFwd * 5.2 * dt);
    state.pos.addScaledVector(_right, inRight * 5.2 * dt);
    state.pos.y = THREE.MathUtils.clamp(state.pos.y + inUp * 4.5 * dt, 1.5, 96);

    // Keep within chamber radius (or tighter shaft radius when high up)
    const maxR = state.pos.y > 13.5 ? 5.6 : 18.0;
    const r2 = state.pos.x * state.pos.x + state.pos.z * state.pos.z;
    if (r2 > maxR * maxR) {
      const sc = maxR / Math.sqrt(r2);
      state.pos.x *= sc;
      state.pos.z *= sc;
    }
  }

  rig.position.copy(state.pos);
  if (inVR) {
    rig.rotation.set(0, state.yaw, 0);
  } else {
    qYaw.setFromAxisAngle(Y, state.yaw);
    qPitch.setFromAxisAngle(X, state.pitch);
    camera.quaternion.copy(qYaw).multiply(qPitch);
  }

  // Portal hover & laser raycast
  let hitPortal = null;
  let hitDist = 14;
  if (inVR && vrHands.right) {
    vrHands.right.getWorldPosition(_rayOrig);
    vrHands.right.getWorldQuaternion(_rayQ);
    _rayDir.set(0, 0, -1).applyQuaternion(_rayQ).normalize();
    raycaster.set(_rayOrig, _rayDir);
    const hits = raycaster.intersectObjects(portalHitMeshes, false);
    if (hits.length > 0) {
      hitPortal = hits[0].object.userData.portal;
      hitDist = hits[0].distance;
    }
    vrRayMat.color.setHex(hitPortal ? hitPortal.accent : 0x7df0ff);
    vrRayPositions[0] = _rayOrig.x;
    vrRayPositions[1] = _rayOrig.y;
    vrRayPositions[2] = _rayOrig.z;
    vrRayPositions[3] = _rayOrig.x + _rayDir.x * hitDist;
    vrRayPositions[4] = _rayOrig.y + _rayDir.y * hitDist;
    vrRayPositions[5] = _rayOrig.z + _rayDir.z * hitDist;
    vrRayGeo.attributes.position.needsUpdate = true;
    vrRayLine.visible = true;
  } else {
    vrRayLine.visible = false;
    if (!dragMoved) {
      raycaster.setFromCamera(mouseNdc, camera);
      const hits = raycaster.intersectObjects(portalHitMeshes, false);
      if (hits.length > 0) hitPortal = hits[0].object.userData.portal;
    }
  }

  hoveredPortal = hitPortal;
  renderer.domElement.classList.toggle("hover-portal", Boolean(hitPortal));
  if (hitPortal) {
    tipEl.textContent = `ENTER · ${hitPortal.name}`;
    tipEl.classList.add("show");
  } else {
    tipEl.classList.remove("show");
  }

  // Animate hovered portal lift + check walk-through entry
  for (const e of portalEntries) {
    const isHov = e.p === hitPortal;
    e.lift += ((isHov ? 1 : 0) - e.lift) * (1 - Math.exp(-10 * dt));
    const rad = ORBIT_RADIUS - e.lift * 0.9;
    const bob = Math.sin(elapsed * 1.1 + e.baseAngle * 2) * 0.14;
    e.holder.position.set(Math.sin(e.baseAngle) * rad, 2.75 + bob + e.lift * 0.25, Math.cos(e.baseAngle) * rad);
    e.borderMat.opacity = 0.5 + e.lift * 0.5;

    // Walk directly into a portal pane to step out into that 2D scene!
    if (!state.dropping && !state.exiting) {
      e.pane.getWorldPosition(_rayOrig);
      if (_rayOrig.distanceTo(state.pos) < 1.55) {
        enterPortal(e.p);
      }
    }
  }

  renderer.render(scene, camera);
});

statusEl.remove();
