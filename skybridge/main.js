import * as THREE from "../daemon-core/vendor/three.module.js";
import { VRButton } from "../daemon-core/vendor/VRButton.js";

/* ── Hold parent city shell audio while out on the rainy skybridge ─── */
function holdCity(on) {
  try {
    const api = window.parent !== window ? window.parent.__CITY_AUDIO_API__ : null;
    if (api && api.hold) api.hold(on);
  } catch (_) {}
}
holdCity(true);
window.addEventListener("pagehide", () => holdCity(false));
window.addEventListener("pageshow", (e) => { if (e.persisted) holdCity(true); });

/* ── DOM ───────────────────────────────────────────────────────────── */
const $ = (id) => document.getElementById(id);
const statusEl = $("status");
const hoverTipEl = $("hover-tip");
const btnSound = $("btnSound");
const btnWeather = $("btnWeather");
const vrSlot = $("vrslot");
const fadeEl = $("fade");

/* ── Interactive Overlook Console State ────────────────────────────── */
const SEARCH_MODES = ["SWEEP", "LOCK", "OFF"];
const TRAFFIC_MODES = [
  { name: "CALM",  speed: 0.55, scale: 0.85 },
  { name: "RUSH",  speed: 1.00, scale: 1.05 },
  { name: "HYPER", speed: 1.85, scale: 1.35 },
];
const WEATHER_MODES = [
  { name: "DRIZZLE",  rainSpeed: 13.0, rainOpacity: 0.24, fogDensity: 0.0085, thunder: false },
  { name: "DOWNPOUR", rainSpeed: 22.0, rainOpacity: 0.44, fogDensity: 0.0110, thunder: false },
  { name: "TEMPEST",  rainSpeed: 31.0, rainOpacity: 0.62, fogDensity: 0.0135, thunder: true  },
];

let searchIdx = 0;
let trafficIdx = 1;
let weatherIdx = 1;
let lightningFlash = 0.0;
let nextLightningT = 6.0;

/* ── Generative Rainy Blade Runner Web Audio Engine ────────────────── */
let audioCtx = null, soundOn = false;
let masterGain = null, rainGain = null, rainFilter = null, delayNode = null;
let nextPadTime = 1.2;

function ensureAudio() {
  if (audioCtx) {
    if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
    return;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  audioCtx = new AC();
  masterGain = audioCtx.createGain();
  masterGain.gain.value = 0.0001;
  masterGain.connect(audioCtx.destination);

  // Stereo-feel shimmer delay for nocturnal synth pads
  delayNode = audioCtx.createDelay(1.4);
  delayNode.delayTime.value = 0.52;
  const fb = audioCtx.createGain();
  fb.gain.value = 0.44;
  const dlp = audioCtx.createBiquadFilter();
  dlp.type = "lowpass";
  dlp.frequency.value = 1600;
  delayNode.connect(dlp);
  dlp.connect(fb);
  fb.connect(delayNode);
  dlp.connect(masterGain);

  // Falling rain + canyon wind (filtered noise buffer)
  const buf = audioCtx.createBuffer(1, audioCtx.sampleRate * 3, audioCtx.sampleRate);
  const data = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < data.length; i++) {
    const w = Math.random() * 2 - 1;
    data[i] = (last + 0.08 * w) / 1.08;
    last = data[i];
  }
  const rainSrc = audioCtx.createBufferSource();
  rainSrc.buffer = buf;
  rainSrc.loop = true;
  rainFilter = audioCtx.createBiquadFilter();
  rainFilter.type = "bandpass";
  rainFilter.frequency.value = 1350;
  rainFilter.Q.value = 0.42;
  rainGain = audioCtx.createGain();
  rainGain.gain.value = 0.24;
  rainSrc.connect(rainFilter);
  rainFilter.connect(rainGain);
  rainGain.connect(masterGain);
  rainSrc.start();

  // Deep aerial canyon sub-wind drone
  const wind = audioCtx.createOscillator();
  wind.type = "triangle";
  wind.frequency.value = 52;
  const wlp = audioCtx.createBiquadFilter();
  wlp.type = "lowpass";
  wlp.frequency.value = 120;
  const wg = audioCtx.createGain();
  wg.gain.value = 0.14;
  wind.connect(wlp);
  wlp.connect(wg);
  wg.connect(masterGain);
  wind.start();
}

function setSoundEnabled(on) {
  soundOn = on;
  btnSound.textContent = on ? "Sound: On" : "Sound: Off";
  btnSound.classList.toggle("active", on);
  if (on) {
    ensureAudio();
    if (masterGain && audioCtx) {
      masterGain.gain.cancelScheduledValues(audioCtx.currentTime);
      masterGain.gain.setTargetAtTime(0.46, audioCtx.currentTime, 0.35);
    }
  } else if (masterGain && audioCtx) {
    masterGain.gain.cancelScheduledValues(audioCtx.currentTime);
    masterGain.gain.setTargetAtTime(0.0001, audioCtx.currentTime, 0.25);
  }
}

const NOCTURNE_SCALE = [110.0, 130.81, 146.83, 164.81, 196.0, 220.0, 261.63, 293.66]; // Am9 / Dorian
function playNocturneSwell() {
  if (!soundOn || !audioCtx || !masterGain) return;
  const now = audioCtx.currentTime;
  const root = NOCTURNE_SCALE[Math.floor(Math.random() * 3)];
  const notes = [root, root * 1.5, NOCTURNE_SCALE[4 + Math.floor(Math.random() * 4)]];
  const filt = audioCtx.createBiquadFilter();
  filt.type = "lowpass";
  filt.frequency.setValueAtTime(200, now);
  filt.frequency.exponentialRampToValueAtTime(1050, now + 3.2);
  filt.frequency.exponentialRampToValueAtTime(240, now + 9.5);
  filt.Q.value = 2.0;

  const env = audioCtx.createGain();
  env.gain.setValueAtTime(0.0001, now);
  env.gain.linearRampToValueAtTime(0.11, now + 3.0);
  env.gain.exponentialRampToValueAtTime(0.0005, now + 10.0);
  filt.connect(env);
  env.connect(masterGain);
  env.connect(delayNode);

  notes.forEach((hz, i) => {
    const osc = audioCtx.createOscillator();
    osc.type = i === 0 ? "sawtooth" : "triangle";
    osc.frequency.value = hz * (1 + (i - 1) * 0.0025);
    osc.connect(filt);
    osc.start(now + i * 0.22);
    osc.stop(now + 10.4);
  });
}

function playThunderRumble() {
  if (!soundOn || !audioCtx || !masterGain) return;
  const now = audioCtx.currentTime;
  const buf = audioCtx.createBuffer(1, audioCtx.sampleRate * 3, audioCtx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = audioCtx.createBufferSource();
  src.buffer = buf;
  const lp = audioCtx.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.setValueAtTime(140, now);
  lp.frequency.exponentialRampToValueAtTime(42, now + 2.8);
  const g = audioCtx.createGain();
  g.gain.setValueAtTime(0.001, now);
  g.gain.linearRampToValueAtTime(0.32, now + 0.18);
  g.gain.exponentialRampToValueAtTime(0.001, now + 2.9);
  src.connect(lp);
  lp.connect(g);
  g.connect(masterGain);
  src.start(now);
}

btnSound.addEventListener("click", () => setSoundEnabled(!soundOn));

/* ── Three.js Renderer & Scene ─────────────────────────────────────── */
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.xr.enabled = true;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const BASE_FOG = new THREE.Color(0x06131c);
scene.background = BASE_FOG.clone();
const fog = new THREE.FogExp2(BASE_FOG.clone(), WEATHER_MODES[weatherIdx].fogDensity);
scene.fog = fog;

const camera = new THREE.PerspectiveCamera(65, window.innerWidth / window.innerHeight, 0.08, 280);
const rig = new THREE.Group();
rig.position.set(0, 0, -1.6); // Start just outside the bolted airlock doorway looking out into the chasm!
rig.add(camera);
scene.add(rig);

const EYE_H = 1.62;
camera.position.set(0, EYE_H, 0);
let camYaw = 0, camPitch = -0.04;

const interactables = [];
function registerInteractable(mesh, label, onClick) {
  mesh.userData.interact = { label, onClick };
  interactables.push(mesh);
}

/* ── 1. Cycles-Baked Forma Skybridge Hero Shader (Wet Grating + Reflections) ─ */
const bridgeUniforms = {
  uLightmap: { value: null },
  uLightScale: { value: 6.0 },
  uTime: { value: 0.0 },
  uFlash: { value: 0.0 },
};

const bridgeMat = new THREE.ShaderMaterial({
  uniforms: bridgeUniforms,
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    varying vec3 vWorldPos;
    varying vec3 vWorldNorm;
    void main() {
      vUv = uv;
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorldPos = wp.xyz;
      vWorldNorm = normalize(mat3(modelMatrix) * normal);
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D uLightmap;
    uniform float uLightScale;
    uniform float uTime;
    uniform float uFlash;
    varying vec2 vUv;
    varying vec3 vWorldPos;
    varying vec3 vWorldNorm;

    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
                 mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
    }

    void main() {
      vec3 lm = texture2D(uLightmap, vUv).rgb;
      vec3 light = lm * lm * uLightScale;

      vec3 albedo = vec3(0.36, 0.40, 0.44);
      // Wet iron-grating deck pattern & rain-puddle neon sheen on upward deck surfaces
      float isDeck = smoothstep(0.75, 0.96, vWorldNorm.y) * step(-0.25, vWorldPos.y) * step(vWorldPos.y, 0.12);
      if (isDeck > 0.01) {
        vec2 gp = vWorldPos.xz;
        float grateX = smoothstep(0.18, 0.30, abs(fract(gp.x * 9.0) - 0.5));
        float grateZ = smoothstep(0.10, 0.22, abs(fract(gp.y * 5.0) - 0.5));
        float grate = mix(0.58, 1.0, min(grateX, grateZ));
        float puddle = smoothstep(0.42, 0.72, noise(gp * 1.15));
        float ripple = 0.5 + 0.5 * sin(gp.x * 14.0 + uTime * 7.0) * cos(gp.y * 14.0 - uTime * 6.0);
        albedo *= mix(1.0, grate * (0.85 - 0.22 * puddle), isDeck);
        // Subtle reflected cyan & magenta billboard glints in wet puddles
        vec3 neonRefl = mix(vec3(0.18, 0.78, 1.0), vec3(1.0, 0.25, 0.72), smoothstep(-1.2, 1.4, gp.x));
        light += neonRefl * puddle * (0.18 + 0.10 * ripple) * isDeck;
      } else {
        vec2 wp = vec2(vWorldPos.x + vWorldPos.z, vWorldPos.y);
        albedo *= 0.86 + 0.14 * noise(wp * 3.0);
      }

      vec3 col = albedo * (light + vec3(0.018, 0.028, 0.036) + vec3(0.45, 0.62, 0.85) * uFlash);
      float dist = length(cameraPosition - vWorldPos);
      float f = 1.0 - exp(-dist * 0.014);
      col = mix(col, vec3(0.024, 0.075, 0.110), clamp(f, 0.0, 0.75));
      gl_FragColor = vec4(col, 1.0);
    }
  `,
});

/* ── 2. Return Portal inside the Warm Airlock Vestibule ────────────── */
function makePlaqueTex(title, sub, accent = "#7df0ff") {
  const c = document.createElement("canvas");
  c.width = 512; c.height = 192;
  const g = c.getContext("2d");
  g.fillStyle = "rgba(6, 12, 18, 0.92)";
  g.fillRect(0, 0, 512, 192);
  g.strokeStyle = accent;
  g.lineWidth = 6;
  g.strokeRect(8, 8, 496, 176);
  g.fillStyle = accent;
  g.font = "700 46px ui-monospace, monospace";
  g.textAlign = "center";
  g.fillText(title, 256, 86);
  g.fillStyle = "rgba(232,240,248,0.82)";
  g.font = "600 26px ui-monospace, monospace";
  g.fillText(sub, 256, 144);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const returnDoor = new THREE.Mesh(
  new THREE.PlaneGeometry(1.55, 0.58),
  new THREE.MeshBasicMaterial({ map: makePlaqueTex("← CITYD CORE", "AIRLOCK RETURN", "#ffb85c") })
);
returnDoor.position.set(0, 1.55, 1.95);
returnDoor.rotation.y = Math.PI;
scene.add(returnDoor);
registerInteractable(returnDoor, "AIRLOCK · RETURN TO CITYD CORE", () => {
  fadeEl.classList.remove("clear");
  holdCity(false);
  setTimeout(() => { window.location.href = "daemon-core.html"; }, 350);
});

// Warm amber interior airlock strip light + cyan catwalk safety edge beacons
const airlockLamp = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.06, 0.14), new THREE.MeshBasicMaterial({ color: 0xffa84c }));
airlockLamp.position.set(0, 2.86, 0.35);
scene.add(airlockLamp);
for (const ez of [-3.2, -7.2, -11.2, -14.5]) {
  for (const sx of [-1, 1]) {
    const x = ez < -11.5 ? sx * 2.18 : sx * 1.28;
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.18), new THREE.MeshBasicMaterial({ color: 0x4ae8ff }));
    led.position.set(x, 0.15, ez);
    scene.add(led);
  }
}

/* ── 3. Towering 360° Brutalist Cyberpunk Megablocks (Custom Lit-Window Shader) ─ */
const towerUniforms = {
  uTime: { value: 0 },
  uFlash: { value: 0 },
  uFogColor: { value: BASE_FOG.clone() },
  uFogDensity: { value: WEATHER_MODES[weatherIdx].fogDensity },
};
const towerMat = new THREE.ShaderMaterial({
  uniforms: towerUniforms,
  vertexShader: /* glsl */ `
    varying vec3 vWorldPos;
    varying vec3 vWorldNorm;
    void main() {
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorldPos = wp.xyz;
      vWorldNorm = normalize(mat3(modelMatrix) * normal);
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `,
  fragmentShader: /* glsl */ `
    uniform float uTime;
    uniform float uFlash;
    uniform vec3 uFogColor;
    uniform float uFogDensity;
    varying vec3 vWorldPos;
    varying vec3 vWorldNorm;

    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

    void main() {
      // Brutalist concrete facade with horizontal megastructure bands
      float floorBand = smoothstep(0.06, 0.12, fract(vWorldPos.y * 0.28));
      vec3 concrete = vec3(0.032, 0.046, 0.060) * (0.75 + 0.25 * floorBand);
      concrete += vec3(0.14, 0.22, 0.30) * uFlash;

      // Lit cyberpunk skyscraper window grid on vertical faces
      float isWall = 1.0 - step(0.65, abs(vWorldNorm.y));
      float u = abs(vWorldNorm.x) > 0.5 ? vWorldPos.z : vWorldPos.x;
      vec2 cell = floor(vec2(u * 0.42, vWorldPos.y * 0.28));
      vec2 f = fract(vec2(u * 0.42, vWorldPos.y * 0.28));
      float pane = step(0.16, f.x) * step(f.x, 0.84) * step(0.24, f.y) * step(f.y, 0.72);
      float rnd = hash(cell);
      float blockMask = step(0.45, hash(floor(cell * vec2(0.25, 0.5))));
      float lit = step(0.74, rnd) * blockMask * pane * isWall;
      float flicker = 0.88 + 0.12 * sin(uTime * (0.4 + rnd * 2.5) + rnd * 40.0);

      vec3 winCol = rnd > 0.90 ? vec3(0.38, 0.90, 1.0)
                  : rnd > 0.80 ? vec3(1.0, 0.68, 0.32)
                  : vec3(0.86, 0.92, 0.98);
      vec3 col = concrete + winCol * lit * flicker * 1.45;

      // Atmospheric rain fog + glowing abyssal haze far below
      float dist = length(cameraPosition - vWorldPos);
      float fogAmt = 1.0 - exp(-pow(dist * uFogDensity, 1.35));
      vec3 abyssTint = mix(uFogColor, vec3(0.04, 0.14, 0.19), smoothstep(10.0, -70.0, vWorldPos.y));
      col = mix(col, abyssTint + vec3(0.16, 0.24, 0.32) * uFlash, clamp(fogAmt, 0.0, 0.96));
      gl_FragColor = vec4(col, 1.0);
    }
  `,
});

// Place monumental megablocks framing the canyon (left, right, straight ahead, and behind the airlock)
const towerSpecs = [
  // Backing megablock behind our airlock
  [0, -10, 16, 46, 260, 28],
  // Left canyon wall towers
  [-24, -18, -20, 18, 240, 22],
  [-28,  10, -48, 22, 260, 24],
  [-34, -25, -82, 26, 280, 28],
  [-22,  25,  14, 18, 220, 22],
  // Right canyon wall towers
  [ 25, -14, -22, 18, 250, 22],
  [ 29,  16, -52, 22, 270, 26],
  [ 36, -20, -86, 26, 280, 28],
  [ 24,  22,  12, 18, 220, 22],
  // Dramatic distant megablocks straight across the chasm
  [ -8,  12, -92, 20, 270, 22],
  [ 14,  28, -106, 24, 290, 24],
  [-32,  30, -124, 26, 300, 26],
  [ 38,  18, -128, 28, 300, 26],
  [  2, -30, -142, 34, 310, 28],
  // Mid-chasm brutalist buttress pylons rising from the fog below
  [-15, -52, -34,  7, 130,  7],
  [ 16, -48, -38,  8, 135,  8],
  [ -6, -65, -62,  9, 140,  9],
  [ 12, -60, -68,  8, 135,  8],
];
const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff2838 });
const beacons = [];
towerSpecs.forEach(([x, y, z, w, h, d], i) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), towerMat);
  m.position.set(x, y, z);
  scene.add(m);
  if (i > 0 && i < 14) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 8), beaconMat);
    b.position.set(x, y + h * 0.5 + 1.2, z);
    scene.add(b);
    beacons.push(b);
  }
});

/* ── 4. Giant Translucent Holographic Billboards & Neon Glyph Monoliths ─ */
function makeHoloBillboardTex(primary, secondary, seed) {
  const c = document.createElement("canvas");
  c.width = 256; c.height = 512;
  const g = c.getContext("2d");
  const grad = g.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, "rgba(4, 14, 24, 0.85)");
  grad.addColorStop(0.5, "rgba(10, 22, 34, 0.65)");
  grad.addColorStop(1, "rgba(4, 10, 18, 0.88)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 512);

  g.strokeStyle = primary;
  g.lineWidth = 6;
  g.strokeRect(10, 10, 236, 492);

  // Abstract futuristic geometric / cyberpunk emblem
  g.strokeStyle = primary;
  g.lineWidth = 8;
  g.beginPath();
  g.arc(128, 128, 66, 0, Math.PI * 2);
  g.stroke();
  g.strokeStyle = secondary;
  g.lineWidth = 5;
  g.beginPath();
  g.arc(128, 128, 40, seed, seed + Math.PI * 1.4);
  g.stroke();

  // Vertical glowing cyberpunk glyph bars
  g.fillStyle = primary;
  for (let r = 0; r < 6; r++) {
    const y = 232 + r * 42;
    const w = 84 + ((seed * 37 + r * 53) % 90);
    g.fillRect(128 - w / 2, y, w, 14);
    if (r % 2 === 0) {
      g.fillStyle = secondary;
      g.fillRect(42, y + 18, 172, 6);
      g.fillStyle = primary;
    }
  }
  // Scanlines
  g.fillStyle = "rgba(0,0,0,0.28)";
  for (let y = 0; y < 512; y += 6) g.fillRect(0, y, 256, 2);

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const billboardSpecs = [
  { pos: [-14.5, 16, -24], rotY:  Math.PI / 2, size: [7.5, 17], c1: "#5ce6ff", c2: "#ff48c8", s: 1 },
  { pos: [ 15.5, 12, -32], rotY: -Math.PI / 2, size: [6.8, 16], c1: "#ff48c8", c2: "#ffb85c", s: 2 },
  { pos: [ -7.5, 22, -79], rotY:  0,           size: [11,  25], c1: "#5ce6ff", c2: "#ffffff", s: 3 },
  { pos: [ 13.5, 18, -92], rotY:  0,           size: [9.5, 22], c1: "#ff6a28", c2: "#5ce6ff", s: 4 },
  { pos: [-16.5, -6, -46], rotY:  Math.PI / 2, size: [6.2, 14], c1: "#ffb85c", c2: "#ff48c8", s: 5 },
  { pos: [ 17.5, 26, -54], rotY: -Math.PI / 2, size: [7.8, 19], c1: "#5ce6ff", c2: "#7dffa0", s: 6 },
];
const holoBillboards = billboardSpecs.map((b) => {
  const mat = new THREE.MeshBasicMaterial({
    map: makeHoloBillboardTex(b.c1, b.c2, b.s),
    transparent: true, opacity: 0.86, side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(b.size[0], b.size[1]), mat);
  m.position.set(...b.pos);
  m.rotation.y = b.rotY;
  scene.add(m);
  return m;
});

/* ── 5. Layered Streams of Flying Spinner Traffic Lights (Instanced) ─ */
const CAR_COUNT = 160;
const carHeadMesh = new THREE.InstancedMesh(
  new THREE.BoxGeometry(0.95, 0.22, 0.22),
  new THREE.MeshBasicMaterial({ color: 0xbef5ff }),
  CAR_COUNT
);
const carTailMesh = new THREE.InstancedMesh(
  new THREE.BoxGeometry(2.6, 0.16, 0.16),
  new THREE.MeshBasicMaterial({ color: 0xff2c3c }),
  CAR_COUNT
);
const cars = [];
const lanesY = [-36, -24, -14, -5, 14, 28, 44];
for (let i = 0; i < CAR_COUNT; i++) {
  const lane = lanesY[i % lanesY.length];
  const dir = i % 2 === 0 ? 1 : -1;
  cars.push({
    x: (Math.random() - 0.5) * 140,
    y: lane + (Math.random() - 0.5) * 3.5,
    z: -22 - Math.random() * 78,
    dir,
    speed: 7.5 + Math.random() * 14.0,
  });
}
scene.add(carHeadMesh, carTailMesh);

/* ── 6. Massive Sweeping Volumetric Searchlights ───────────────────── */
const searchMat = new THREE.MeshBasicMaterial({
  color: 0xbfefff, transparent: true, opacity: 0.068,
  side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
});
const searchPivot1 = new THREE.Group();
searchPivot1.position.set(-22, 6, -42);
const beam1 = new THREE.Mesh(new THREE.ConeGeometry(5.5, 78, 20, 1, true), searchMat);
beam1.position.y = 39;
beam1.rotation.x = Math.PI;
searchPivot1.add(beam1);
scene.add(searchPivot1);

const searchPivot2 = new THREE.Group();
searchPivot2.position.set(24, -6, -54);
const beam2 = new THREE.Mesh(new THREE.ConeGeometry(6.2, 85, 20, 1, true), searchMat);
beam2.position.y = 42.5;
beam2.rotation.x = Math.PI;
searchPivot2.add(beam2);
scene.add(searchPivot2);

/* ── 7. 1,400 Falling Rain Streaks (Single LineSegments Draw Call) ─── */
const RAIN_COUNT = 1400;
const rainPos = new Float32Array(RAIN_COUNT * 6);
const rainDrops = [];
for (let i = 0; i < RAIN_COUNT; i++) {
  const x = (Math.random() - 0.5) * 26;
  const y = -6 + Math.random() * 24;
  const z = 2 - Math.random() * 28;
  const len = 0.45 + Math.random() * 0.55;
  rainDrops.push({ x, y, z, len, spd: 0.8 + Math.random() * 0.5 });
}
const rainGeo = new THREE.BufferGeometry();
rainGeo.setAttribute("position", new THREE.BufferAttribute(rainPos, 3));
const rainMat = new THREE.LineBasicMaterial({
  color: 0x9ce2ff, transparent: true, opacity: WEATHER_MODES[weatherIdx].rainOpacity, depthWrite: false,
});
scene.add(new THREE.LineSegments(rainGeo, rainMat));

/* ── 8. Interactive Overlook Console (on the Forma Console at X=+1.18, Z=-12.75) ─ */
const consoleGrp = new THREE.Group();
consoleGrp.position.set(1.18, 1.03, -12.75);
scene.add(consoleGrp);

function makeSwitchCanvas(title, val, hex) {
  const c = document.createElement("canvas");
  c.width = 256; c.height = 128;
  const g = c.getContext("2d");
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const draw = (v, color = hex) => {
    g.clearRect(0, 0, 256, 128);
    g.fillStyle = "rgba(5, 12, 18, 0.90)";
    g.fillRect(4, 4, 248, 120);
    g.strokeStyle = color;
    g.lineWidth = 4;
    g.strokeRect(6, 6, 244, 116);
    g.fillStyle = "rgba(220, 238, 248, 0.72)";
    g.font = "600 21px ui-monospace, monospace";
    g.textAlign = "center";
    g.fillText(title, 128, 44);
    g.fillStyle = color;
    g.font = "700 28px ui-monospace, monospace";
    g.fillText(v, 128, 94);
    tex.needsUpdate = true;
  };
  draw(val, hex);
  return { tex, draw };
}

const swSpecs = [
  { key: "BEAMS",   x: -0.36, color: "#7df0ff" },
  { key: "TRAFFIC", x:  0.00, color: "#ff5a6e" },
  { key: "WEATHER", x:  0.36, color: "#ffb85c" },
];
const swReadouts = [];
function updateConsoleUI() {
  swReadouts[0].draw(SEARCH_MODES[searchIdx], searchIdx === 2 ? "#687886" : "#7df0ff");
  swReadouts[1].draw(TRAFFIC_MODES[trafficIdx].name, "#ff5a6e");
  swReadouts[2].draw(WEATHER_MODES[weatherIdx].name, "#ffb85c");
  btnWeather.textContent = `Rain: ${WEATHER_MODES[weatherIdx].name[0] + WEATHER_MODES[weatherIdx].name.slice(1).toLowerCase()}`;
  const w = WEATHER_MODES[weatherIdx];
  rainMat.opacity = w.rainOpacity;
  fog.density = w.fogDensity;
  towerUniforms.uFogDensity.value = w.fogDensity;
  if (rainGain && audioCtx) {
    rainGain.gain.setTargetAtTime(0.14 + weatherIdx * 0.12, audioCtx.currentTime, 0.35);
    rainFilter.frequency.setTargetAtTime(950 + weatherIdx * 420, audioCtx.currentTime, 0.35);
  }
}

swSpecs.forEach((s, idx) => {
  const pad = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.05, 0.22),
    new THREE.MeshBasicMaterial({ color: s.color })
  );
  pad.position.set(s.x, 0.03, 0);
  consoleGrp.add(pad);
  const ro = makeSwitchCanvas(s.key, "—", s.color);
  swReadouts.push(ro);
  const plate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.32, 0.16),
    new THREE.MeshBasicMaterial({ map: ro.tex, transparent: true })
  );
  plate.position.set(s.x, 0.22, 0);
  consoleGrp.add(plate);
  const hit = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.32), new THREE.MeshBasicMaterial({ visible: false }));
  hit.position.set(s.x, 0.18, 0);
  consoleGrp.add(hit);
  const actions = [
    () => { searchIdx = (searchIdx + 1) % SEARCH_MODES.length; updateConsoleUI(); },
    () => { trafficIdx = (trafficIdx + 1) % TRAFFIC_MODES.length; updateConsoleUI(); },
    () => { weatherIdx = (weatherIdx + 1) % WEATHER_MODES.length; if (!soundOn) setSoundEnabled(true); updateConsoleUI(); },
  ];
  registerInteractable(hit, `CONSOLE · ${s.key}`, actions[idx]);
});
btnWeather.addEventListener("click", () => {
  weatherIdx = (weatherIdx + 1) % WEATHER_MODES.length;
  updateConsoleUI();
});
updateConsoleUI();

/* ── 9. Walkable Catwalk & Overlook Bounds + Controls ──────────────── */
function clampRigToCatwalk() {
  const z = Math.max(-14.25, Math.min(1.5, rig.position.z));
  rig.position.z = z;
  let maxX = 1.04;
  if (z <= -11.35) maxX = 1.92;      // wider cantilevered overlook deck
  else if (z > -0.75) maxX = 0.85;   // inside airlock doorway
  rig.position.x = Math.max(-maxX, Math.min(maxX, rig.position.x));
  // Soft collision around the console at (1.18, -12.75)
  if (rig.position.x > 0.45 && Math.abs(rig.position.z - (-12.75)) < 0.55) {
    rig.position.x = 0.45;
  }
}

const keys = new Set();
window.addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright", "shift"].includes(k)) keys.add(k);
  else if (k === "m") setSoundEnabled(!soundOn);
});
window.addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));
window.addEventListener("blur", () => keys.clear());

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let dragging = false, dragMoved = false, lastX = 0, lastY = 0;

function pickDesktop(cx, cy) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((cx - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((cy - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(interactables, false);
  return hits.length > 0 ? hits[0].object : null;
}
renderer.domElement.addEventListener("pointerdown", (e) => {
  dragging = true; dragMoved = false; lastX = e.clientX; lastY = e.clientY;
});
window.addEventListener("pointermove", (e) => {
  if (renderer.xr.isPresenting) return;
  if (dragging) {
    const dx = e.clientX - lastX, dy = e.clientY - lastY;
    if (Math.abs(dx) + Math.abs(dy) > 3) dragMoved = true;
    lastX = e.clientX; lastY = e.clientY;
    camYaw -= dx * 0.0036;
    camPitch = Math.max(-1.25, Math.min(1.25, camPitch - dy * 0.0036));
    return;
  }
  const hit = pickDesktop(e.clientX, e.clientY);
  if (hit && hit.userData.interact) {
    hoverTipEl.textContent = hit.userData.interact.label;
    hoverTipEl.classList.add("show");
    renderer.domElement.classList.add("hover-hit");
  } else {
    hoverTipEl.classList.remove("show");
    renderer.domElement.classList.remove("hover-hit");
  }
});
window.addEventListener("pointerup", (e) => {
  if (!dragging) return;
  dragging = false;
  if (!dragMoved && !renderer.xr.isPresenting) {
    const hit = pickDesktop(e.clientX, e.clientY);
    if (hit && hit.userData.interact) hit.userData.interact.onClick();
  }
});

const laserGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -5)]);
const laserMat = new THREE.LineBasicMaterial({ color: 0x7df0ff, transparent: true, opacity: 0.65 });
const tmpMat4 = new THREE.Matrix4();
for (let i = 0; i < 2; i++) {
  const ctrl = renderer.xr.getController(i);
  ctrl.add(new THREE.Line(laserGeo, laserMat));
  ctrl.addEventListener("selectstart", () => {
    tmpMat4.identity().extractRotation(ctrl.matrixWorld);
    raycaster.ray.origin.setFromMatrixPosition(ctrl.matrixWorld);
    raycaster.ray.direction.set(0, 0, -1).applyMatrix4(tmpMat4);
    const hits = raycaster.intersectObjects(interactables, false);
    if (hits.length > 0 && hits[0].object.userData.interact) hits[0].object.userData.interact.onClick();
  });
  rig.add(ctrl);
}

if (navigator.xr && navigator.xr.isSessionSupported) {
  navigator.xr.isSessionSupported("immersive-vr").then((ok) => {
    if (!ok) return;
    const btn = VRButton.createButton(renderer);
    btn.id = "vr";
    vrSlot.appendChild(btn);
  }).catch(() => {});
}
renderer.xr.addEventListener("sessionstart", () => { camera.position.set(0, 0, 0); if (!soundOn) setSoundEnabled(true); });
renderer.xr.addEventListener("sessionend", () => { camera.position.set(0, EYE_H, 0); });

/* ── Main Animation Loop ───────────────────────────────────────────── */
const clock = new THREE.Clock();
const moveFwd = new THREE.Vector3(), moveRight = new THREE.Vector3();
const dummy = new THREE.Object3D();

renderer.setAnimationLoop(() => {
  const dt = Math.min(0.05, clock.getDelta());
  const t = clock.elapsedTime;

  if (!renderer.xr.isPresenting) {
    camera.rotation.order = "YXZ";
    camera.rotation.y = camYaw;
    camera.rotation.x = camPitch;
    if (keys.size > 0) {
      let f = 0, s = 0;
      if (keys.has("w") || keys.has("arrowup")) f += 1;
      if (keys.has("s") || keys.has("arrowdown")) f -= 1;
      if (keys.has("d") || keys.has("arrowright")) s += 1;
      if (keys.has("a") || keys.has("arrowleft")) s -= 1;
      if (f !== 0 || s !== 0) {
        const len = Math.hypot(f, s);
        const speed = (keys.has("shift") ? 4.8 : 2.6) * dt;
        rig.position.x += ((-Math.sin(camYaw) * f + Math.cos(camYaw) * s) / len) * speed;
        rig.position.z += ((-Math.cos(camYaw) * f - Math.sin(camYaw) * s) / len) * speed;
        clampRigToCatwalk();
      }
    }
  } else {
    const session = renderer.xr.getSession();
    if (session) {
      for (const src of session.inputSources) {
        const gp = src.gamepad;
        if (!gp || gp.axes.length < 4) continue;
        const ax = Math.abs(gp.axes[2]) > 0.16 ? gp.axes[2] : 0;
        const ay = Math.abs(gp.axes[3]) > 0.16 ? gp.axes[3] : 0;
        if (src.handedness === "left" && (ax !== 0 || ay !== 0)) {
          camera.getWorldDirection(moveFwd);
          moveFwd.y = 0;
          moveFwd.normalize();
          moveRight.set(-moveFwd.z, 0, moveFwd.x);
          const spd = 2.5 * dt;
          rig.position.addScaledVector(moveFwd, -ay * spd);
          rig.position.addScaledVector(moveRight, ax * spd);
          clampRigToCatwalk();
        } else if (src.handedness === "right" && ax !== 0) {
          rig.rotation.y -= ax * 1.65 * dt;
        }
      }
    }
  }

  // Tempest lightning & generative nocturnal pads
  const wMode = WEATHER_MODES[weatherIdx];
  if (wMode.thunder && t >= nextLightningT) {
    lightningFlash = 1.0;
    nextLightningT = t + 6.5 + Math.random() * 9.0;
    setTimeout(playThunderRumble, 650);
  }
  lightningFlash *= Math.pow(0.015, dt);
  if (soundOn && audioCtx && t >= nextPadTime) {
    playNocturneSwell();
    nextPadTime = t + 8.5 + Math.random() * 5.0;
  }

  bridgeUniforms.uTime.value = t;
  bridgeUniforms.uFlash.value = lightningFlash;
  towerUniforms.uTime.value = t;
  towerUniforms.uFlash.value = lightningFlash;
  scene.background.copy(BASE_FOG).addScalar(lightningFlash * 0.14);
  fog.color.copy(scene.background);

  // Update flying spinner traffic streams
  const tr = TRAFFIC_MODES[trafficIdx];
  for (let i = 0; i < CAR_COUNT; i++) {
    const c = cars[i];
    c.x += c.dir * c.speed * tr.speed * dt;
    if (c.x > 75) c.x = -75;
    if (c.x < -75) c.x = 75;
    dummy.position.set(c.x, c.y, c.z);
    dummy.scale.set(tr.scale, 1, 1);
    dummy.updateMatrix();
    carHeadMesh.setMatrixAt(i, dummy.matrix);
    dummy.position.set(c.x - c.dir * 1.8 * tr.scale, c.y, c.z);
    dummy.updateMatrix();
    carTailMesh.setMatrixAt(i, dummy.matrix);
  }
  carHeadMesh.instanceMatrix.needsUpdate = true;
  carTailMesh.instanceMatrix.needsUpdate = true;

  // Sweep volumetric searchlights
  const sMode = SEARCH_MODES[searchIdx];
  searchPivot1.visible = searchPivot2.visible = sMode !== "OFF";
  if (sMode === "SWEEP") {
    searchPivot1.rotation.set(0.32 + Math.sin(t * 0.28) * 0.25, 0, -0.78 + Math.cos(t * 0.22) * 0.35);
    searchPivot2.rotation.set(-0.22 + Math.cos(t * 0.24) * 0.28, 0, 0.85 + Math.sin(t * 0.19) * 0.32);
  } else if (sMode === "LOCK") {
    searchPivot1.rotation.set(0.18, 0, -1.02);
    searchPivot2.rotation.set(0.10, 0, 1.08);
  }

  // Subtle holographic billboard shimmer & spire aviation beacon blink
  holoBillboards.forEach((b, i) => { b.material.opacity = 0.78 + 0.14 * Math.sin(t * (2.2 + i * 0.7)); });
  beaconMat.color.setHex(Math.sin(t * 3.1) > 0.2 ? 0xff2838 : 0x26060a);

  // Update 1,400 falling rain streaks
  const rp = rainGeo.attributes.position.array;
  const rSpd = wMode.rainSpeed;
  for (let i = 0; i < RAIN_COUNT; i++) {
    const d = rainDrops[i];
    d.y -= rSpd * d.spd * dt;
    if (d.y < -6.0) d.y = 18.0;
    const j = i * 6;
    rp[j] = d.x; rp[j + 1] = d.y; rp[j + 2] = d.z;
    rp[j + 3] = d.x + 0.08; rp[j + 4] = d.y - d.len; rp[j + 5] = d.z;
  }
  rainGeo.attributes.position.needsUpdate = true;

  renderer.render(scene, camera);
});

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

/* ── Boot: Load Forma→Cycles Baked Skybridge Mesh & Lightmap ───────── */
Promise.all([
  fetch("../skybridge/assets/skybridge.json?v=1").then((r) => r.json()),
  fetch("../skybridge/assets/skybridge.bin?v=1").then((r) => r.arrayBuffer()),
  new Promise((resolve, reject) => {
    new THREE.TextureLoader().load(
      "../skybridge/assets/skybridge_lightmap.jpg?v=1",
      (t) => { t.colorSpace = THREE.NoColorSpace; t.flipY = false; resolve(t); },
      undefined,
      reject
    );
  }),
]).then(([meta, binBuf, lmTex]) => {
  const n = meta.verts;
  const f32 = new Float32Array(binBuf);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(f32.subarray(0, n * 3), 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(f32.subarray(n * 3, n * 6), 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(f32.subarray(n * 6, n * 8), 2));
  bridgeUniforms.uLightmap.value = lmTex;
  bridgeUniforms.uLightScale.value = meta.lightScale;
  scene.add(new THREE.Mesh(geo, bridgeMat));

  statusEl.style.display = "none";
  requestAnimationFrame(() => fadeEl.classList.add("clear"));
}).catch((err) => {
  statusEl.textContent = "skybridge :: load error — " + (err?.message || String(err));
});
