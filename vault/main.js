import * as THREE from "../daemon-core/vendor/three.module.js";
import { VRButton } from "../daemon-core/vendor/VRButton.js";

/* ── Hold parent city shell audio while inside subterranean sanctuary ─ */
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
const zoneBannerEl = $("zone-banner");
const btnSound = $("btnSound");
const btnJump = $("btnJump");
const vrSlot = $("vrslot");
const fadeEl = $("fade");

/* ── Moods & Instrument State ──────────────────────────────────────── */
const MOODS = [
  {
    name: "WALLACE AMBER",
    caustic: new THREE.Color(1.0, 0.68, 0.24),
    shaft: new THREE.Color(1.0, 0.74, 0.36),
    fog: new THREE.Color(0.045, 0.032, 0.018),
    tint: new THREE.Color(1.04, 0.94, 0.80),
    droneHz: [73.42, 110.0],
    chordHz: [146.83, 220.0, 261.63, 329.63, 392.0],
  },
  {
    name: "SEA WALL CYAN",
    caustic: new THREE.Color(0.32, 0.92, 1.0),
    shaft: new THREE.Color(0.42, 0.90, 1.0),
    fog: new THREE.Color(0.014, 0.038, 0.048),
    tint: new THREE.Color(0.80, 0.96, 1.06),
    droneHz: [87.31, 130.81],
    chordHz: [174.61, 207.65, 261.63, 311.13, 392.0],
  },
  {
    name: "SOLAR ECLIPSE",
    caustic: new THREE.Color(1.0, 0.34, 0.14),
    shaft: new THREE.Color(1.0, 0.42, 0.18),
    fog: new THREE.Color(0.052, 0.018, 0.014),
    tint: new THREE.Color(1.08, 0.82, 0.74),
    droneHz: [65.41, 98.0],
    chordHz: [130.81, 196.0, 233.08, 293.66, 311.13],
  },
  {
    name: "RAIN NOCTURNE",
    caustic: new THREE.Color(0.86, 0.42, 1.0),
    shaft: new THREE.Color(0.55, 0.72, 1.0),
    fog: new THREE.Color(0.030, 0.018, 0.045),
    tint: new THREE.Color(0.94, 0.86, 1.06),
    droneHz: [55.0, 82.41],
    chordHz: [110.0, 164.81, 196.0, 246.94, 261.63],
  },
];

const TIDE_MODES = [
  { name: "STILL", speed: 0.32, amp: 0.55, chordMin: 11.5, chordMax: 16.0 },
  { name: "DRIFT", speed: 0.78, amp: 1.00, chordMin: 7.5,  chordMax: 11.5 },
  { name: "SURGE", speed: 1.55, amp: 1.48, chordMin: 4.8,  chordMax: 7.8  },
];

const APERTURE_MODES = [
  { name: "DIM",       shaft: 0.42, caustic: 0.55, cutoff: 520,  chimeProb: 0.15 },
  { name: "CATHEDRAL", shaft: 0.92, caustic: 1.00, cutoff: 1150, chimeProb: 0.48 },
  { name: "RADIANT",   shaft: 1.45, caustic: 1.42, cutoff: 2100, chimeProb: 0.82 },
];

let moodIdx = 0;
let tideIdx = 1;
let apertureIdx = 1;
let chordCount = 0;

const curCausticColor = MOODS[0].caustic.clone();
const curShaftColor = MOODS[0].shaft.clone();
const curVaultTint = MOODS[0].tint.clone();
const curVaultFog = MOODS[0].fog.clone();
let curTideSpeed = TIDE_MODES[1].speed;
let curTideAmp = TIDE_MODES[1].amp;
let curShaftGain = APERTURE_MODES[1].shaft;
let curCausticGain = APERTURE_MODES[1].caustic;
let waveRadius = 99.0;
let waveStrength = 0.0;
let haloPulse = 0.0;

/* ── Generative Vangelis-Style Web Audio Synth ─────────────────────── */
let audioCtx = null, soundOn = false;
let masterGain = null, cisternGain = null, vaultGain = null;
let droneOsc1 = null, droneOsc2 = null, droneOsc3 = null;
let vaultFilter = null, delayNode = null;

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

  delayNode = audioCtx.createDelay(1.2);
  delayNode.delayTime.value = 0.44;
  const fb = audioCtx.createGain();
  fb.gain.value = 0.46;
  const delayLP = audioCtx.createBiquadFilter();
  delayLP.type = "lowpass";
  delayLP.frequency.value = 1800;
  delayNode.connect(delayLP);
  delayLP.connect(fb);
  fb.connect(delayNode);
  delayLP.connect(masterGain);

  cisternGain = audioCtx.createGain();
  cisternGain.gain.value = 0.22;
  cisternGain.connect(masterGain);
  const hum = audioCtx.createOscillator();
  hum.type = "triangle";
  hum.frequency.value = 46;
  const humLP = audioCtx.createBiquadFilter();
  humLP.type = "lowpass";
  humLP.frequency.value = 110;
  hum.connect(humLP);
  humLP.connect(cisternGain);
  hum.start();

  const buf = audioCtx.createBuffer(1, audioCtx.sampleRate * 2, audioCtx.sampleRate);
  const data = buf.getChannelData(0);
  let lastOut = 0;
  for (let i = 0; i < data.length; i++) {
    const white = Math.random() * 2 - 1;
    data[i] = (lastOut + 0.02 * white) / 1.02;
    lastOut = data[i];
  }
  const noise = audioCtx.createBufferSource();
  noise.buffer = buf;
  noise.loop = true;
  const noiseBP = audioCtx.createBiquadFilter();
  noiseBP.type = "bandpass";
  noiseBP.frequency.value = 260;
  noiseBP.Q.value = 0.7;
  const noiseGain = audioCtx.createGain();
  noiseGain.gain.value = 0.14;
  noise.connect(noiseBP);
  noiseBP.connect(noiseGain);
  noiseGain.connect(cisternGain);
  noise.start();

  vaultGain = audioCtx.createGain();
  vaultGain.gain.value = 0.04;
  vaultFilter = audioCtx.createBiquadFilter();
  vaultFilter.type = "lowpass";
  vaultFilter.frequency.value = 420;
  vaultFilter.Q.value = 2.4;
  vaultFilter.connect(vaultGain);
  vaultGain.connect(masterGain);
  vaultGain.connect(delayNode);

  droneOsc1 = audioCtx.createOscillator();
  droneOsc2 = audioCtx.createOscillator();
  droneOsc3 = audioCtx.createOscillator();
  droneOsc1.type = "sawtooth";
  droneOsc2.type = "sawtooth";
  droneOsc3.type = "triangle";
  droneOsc1.frequency.value = MOODS[0].droneHz[0];
  droneOsc2.frequency.value = MOODS[0].droneHz[0] * 1.004;
  droneOsc3.frequency.value = MOODS[0].droneHz[1];
  const dg = audioCtx.createGain();
  dg.gain.value = 0.14;
  droneOsc1.connect(dg);
  droneOsc2.connect(dg);
  droneOsc3.connect(dg);
  dg.connect(vaultFilter);
  droneOsc1.start();
  droneOsc2.start();
  droneOsc3.start();
}

function setSoundEnabled(on) {
  soundOn = on;
  btnSound.textContent = on ? "Sound: On" : "Sound: Off";
  btnSound.classList.toggle("active", on);
  if (on) {
    ensureAudio();
    if (masterGain && audioCtx) {
      masterGain.gain.cancelScheduledValues(audioCtx.currentTime);
      masterGain.gain.setTargetAtTime(0.45, audioCtx.currentTime, 0.35);
    }
  } else if (masterGain && audioCtx) {
    masterGain.gain.cancelScheduledValues(audioCtx.currentTime);
    masterGain.gain.setTargetAtTime(0.0001, audioCtx.currentTime, 0.25);
  }
  updateInstrumentReadouts();
}

function retuneDrone() {
  if (!audioCtx || !droneOsc1) return;
  const now = audioCtx.currentTime;
  const m = MOODS[moodIdx];
  droneOsc1.frequency.setTargetAtTime(m.droneHz[0], now, 0.45);
  droneOsc2.frequency.setTargetAtTime(m.droneHz[0] * 1.0045, now, 0.45);
  droneOsc3.frequency.setTargetAtTime(m.droneHz[1], now, 0.45);
}

function strikeSynthChord(manual = true) {
  if (manual && !soundOn) setSoundEnabled(true);
  if (!soundOn || !audioCtx || !masterGain) return;
  const now = audioCtx.currentTime;
  const scale = MOODS[moodIdx].chordHz;
  const ap = APERTURE_MODES[apertureIdx];

  // For autonomous meditative swells, pick a gentle 3-4 note voicing from the active scale
  const notes = manual
    ? scale
    : [scale[0], scale[1 + Math.floor(Math.random() * 2)], scale[3 + Math.floor(Math.random() * (scale.length - 3))]];

  const attack = manual ? 0.85 : 2.8 + Math.random() * 1.4;
  const dur = manual ? 6.4 : 8.5 + Math.random() * 3.5;
  const peak = manual ? 0.22 : 0.11;

  const filt = audioCtx.createBiquadFilter();
  filt.type = "lowpass";
  filt.frequency.setValueAtTime(180, now);
  filt.frequency.exponentialRampToValueAtTime(ap.cutoff * (manual ? 1.35 : 0.85), now + attack);
  filt.frequency.exponentialRampToValueAtTime(240, now + dur);
  filt.Q.value = manual ? 3.2 : 1.6;

  const env = audioCtx.createGain();
  env.gain.setValueAtTime(0.0001, now);
  env.gain.linearRampToValueAtTime(peak, now + attack);
  env.gain.exponentialRampToValueAtTime(0.0006, now + dur);

  filt.connect(env);
  env.connect(masterGain);
  env.connect(delayNode);

  notes.forEach((hz, i) => {
    const osc = audioCtx.createOscillator();
    osc.type = i % 2 === 0 ? "sawtooth" : "triangle";
    osc.frequency.value = hz * (1 + (i - 1.5) * 0.0022);
    osc.connect(filt);
    osc.start(now + i * (manual ? 0.06 : 0.24));
    osc.stop(now + dur + 0.3);
  });

  // Occasional soft upper-register crystalline chime drifting through stereo delay
  if (!manual && Math.random() < ap.chimeProb) {
    const chimeHz = scale[Math.floor(Math.random() * scale.length)] * 2.0;
    const cOsc = audioCtx.createOscillator();
    cOsc.type = "sine";
    cOsc.frequency.value = chimeHz;
    const cEnv = audioCtx.createGain();
    const startT = now + 1.2 + Math.random() * 2.4;
    cEnv.gain.setValueAtTime(0.0001, startT);
    cEnv.gain.linearRampToValueAtTime(0.045, startT + 0.45);
    cEnv.gain.exponentialRampToValueAtTime(0.0004, startT + 4.8);
    cOsc.connect(cEnv);
    cEnv.connect(delayNode);
    cEnv.connect(masterGain);
    cOsc.start(startT);
    cOsc.stop(startT + 5.0);
  }
}

let nextGenChordTime = 1.8;

btnSound.addEventListener("click", () => setSoundEnabled(!soundOn));

/* ── Three.js Scene & Renderer ─────────────────────────────────────── */
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.14;
renderer.xr.enabled = true;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const CISTERN_FOG = new THREE.Color(0x051016);
scene.background = CISTERN_FOG.clone();

const camera = new THREE.PerspectiveCamera(64, window.innerWidth / window.innerHeight, 0.08, 120);
const rig = new THREE.Group();
rig.position.set(0, 0, -2.5);
rig.add(camera);
scene.add(rig);

const EYE_H = 1.62;
camera.position.set(0, EYE_H, 0);
let camYaw = 0, camPitch = -0.02;

const interactables = [];
function registerInteractable(mesh, label, onClick) {
  mesh.userData.interact = { label, onClick };
  interactables.push(mesh);
}

/* ── Custom Cycles Lightmap + Procedural Concrete + Live Caustics Shaders ─ */
const cisternUniforms = {
  uLightmap: { value: null },
  uLightScale: { value: 6.0 },
  uTime: { value: 0.0 },
  uFogColor: { value: CISTERN_FOG.clone() },
};

const cisternMat = new THREE.ShaderMaterial({
  uniforms: cisternUniforms,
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
    uniform vec3 uFogColor;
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
      vec2 gp = abs(vWorldNorm.y) > 0.6 ? vWorldPos.xz : vec2(vWorldPos.x + vWorldPos.z, vWorldPos.y);
      float grain = 0.86 + 0.14 * noise(gp * 2.4) + 0.08 * noise(gp * 9.5);
      float seams = 1.0 - 0.08 * smoothstep(0.95, 1.0, abs(sin(vWorldPos.y * 2.1)));
      vec3 albedo = vec3(0.42, 0.47, 0.51) * grain * seams;

      float bayZ = mod(-vWorldPos.z, 10.0) - 5.0;
      float rShaft = length(vec2(vWorldPos.x, bayZ));
      float ang = atan(bayZ, vWorldPos.x) + uTime * 0.65;
      float fanMod = mix(1.0, 0.84 + 0.16 * sin(ang * 6.0), smoothstep(6.0, 1.2, rShaft) * step(0.0, vWorldPos.y + 0.5));

      vec3 col = albedo * (light * fanMod + vec3(0.015, 0.028, 0.036));
      float dist = length(cameraPosition - vWorldPos);
      float fog = 1.0 - exp(-dist * 0.026);
      col = mix(col, uFogColor, clamp(fog, 0.0, 0.92));
      gl_FragColor = vec4(col, 1.0);
    }
  `,
});

const vaultUniforms = {
  uLightmap: { value: null },
  uLightScale: { value: 6.0 },
  uTime: { value: 0.0 },
  uCausticColor: { value: curCausticColor },
  uVaultTint: { value: curVaultTint },
  uFogColor: { value: curVaultFog },
  uTideSpeed: { value: curTideSpeed },
  uCausticGain: { value: curCausticGain },
  uWaveRadius: { value: waveRadius },
  uWaveStrength: { value: waveStrength },
};

const vaultMat = new THREE.ShaderMaterial({
  uniforms: vaultUniforms,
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
    uniform vec3 uCausticColor;
    uniform vec3 uVaultTint;
    uniform vec3 uFogColor;
    uniform float uTideSpeed;
    uniform float uCausticGain;
    uniform float uWaveRadius;
    uniform float uWaveStrength;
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
    float causticPattern(vec2 p, float t) {
      vec2 p1 = p * 0.42 + vec2(t * 0.24, -t * 0.18);
      vec2 p2 = p * 0.58 + vec2(-t * 0.19, t * 0.27);
      float w1 = sin(p1.x * 2.4 + sin(p1.y * 2.1 + t * 0.9)) + cos(p1.y * 2.7 - sin(p1.x * 1.9 - t * 0.7));
      float w2 = sin(p2.x * 3.1 - cos(p2.y * 2.6 + t * 1.1)) + cos(p2.y * 2.3 + sin(p2.x * 2.9 + t * 0.8));
      float web = 1.0 - abs(w1 * 0.35 + w2 * 0.35);
      return pow(clamp(web, 0.0, 1.0), 4.2);
    }

    void main() {
      vec3 lm = texture2D(uLightmap, vUv).rgb;
      vec3 light = lm * lm * uLightScale;
      vec2 gp = abs(vWorldNorm.y) > 0.6 ? vWorldPos.xz : vec2(vWorldPos.x + vWorldPos.z, vWorldPos.y);
      float grain = 0.85 + 0.15 * noise(gp * 2.0) + 0.08 * noise(gp * 8.0);
      float seams = 1.0 - 0.09 * smoothstep(0.96, 1.0, abs(sin(vWorldPos.y * 1.8)));
      vec3 albedo = vec3(0.46, 0.43, 0.39) * uVaultTint * grain * seams;

      float inVault = smoothstep(-43.5, -47.0, vWorldPos.z);
      float notFloor = 1.0 - smoothstep(0.65, 0.95, vWorldNorm.y);
      float heightFade = smoothstep(-0.3, 1.2, vWorldPos.y) * (1.0 - smoothstep(14.5, 16.5, vWorldPos.y) * 0.25);
      vec2 cUv = vec2(vWorldPos.x * 0.85 + vWorldPos.z * 0.55, vWorldPos.y * 0.95 - vWorldPos.z * 0.28);
      float caust = causticPattern(cUv, uTime * uTideSpeed) * inVault * notFloor * heightFade * uCausticGain;

      float dInst = length(vWorldPos.xz - vec2(0.0, -66.8));
      float wave = exp(-pow((dInst - uWaveRadius) * 0.45, 2.0)) * uWaveStrength * inVault;

      vec3 col = albedo * (light + vec3(0.016, 0.012, 0.008));
      col += uCausticColor * (caust * 0.68 + wave * 0.95);

      float dist = length(cameraPosition - vWorldPos);
      float fog = 1.0 - exp(-dist * 0.022);
      col = mix(col, uFogColor, clamp(fog, 0.0, 0.88));
      gl_FragColor = vec4(col, 1.0);
    }
  `,
});

async function loadBakedMesh(prefix) {
  const v = "2";
  const [meta, binBuf, tex] = await Promise.all([
    fetch(`../vault/assets/${prefix}.json?v=${v}`).then((r) => r.json()),
    fetch(`../vault/assets/${prefix}.bin?v=${v}`).then((r) => r.arrayBuffer()),
    new Promise((resolve, reject) => {
      new THREE.TextureLoader().load(
        `../vault/assets/${prefix}_lightmap.jpg?v=${v}`,
        (t) => { t.colorSpace = THREE.NoColorSpace; t.flipY = false; resolve(t); },
        undefined,
        reject
      );
    }),
  ]);
  const n = meta.verts;
  const f32 = new Float32Array(binBuf);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(f32.subarray(0, n * 3), 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(f32.subarray(n * 3, n * 6), 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(f32.subarray(n * 6, n * 8), 2));
  return { geo, tex, meta };
}

/* ── Dynamic Cistern Cathedral Elements ────────────────────────────── */
const fanHubs = [];
const matDarkSteel = new THREE.MeshStandardMaterial({ color: 0x1a222a, roughness: 0.45, metalness: 0.68 });
const matCyanEmit = new THREE.MeshBasicMaterial({ color: 0x5ce6ff });
const matAmberEmit = new THREE.MeshBasicMaterial({ color: 0xffa644 });

const shaftConeGeo = new THREE.ConeGeometry(4.4, 14.5, 24, 1, true);
const cisternShaftMat = new THREE.MeshBasicMaterial({
  color: 0x45d8ff, transparent: true, opacity: 0.055,
  side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
});

for (let i = 0; i < 4; i++) {
  const zc = -(i * 10 + 5);
  const hub = new THREE.Group();
  hub.position.set(0, 12.6, zc);
  hub.add(new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.35, 16), matDarkSteel));
  for (let b = 0; b < 6; b++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.08, 0.48), matDarkSteel);
    const a = (b / 6) * Math.PI * 2;
    blade.position.set(Math.cos(a) * 1.18, 0, Math.sin(a) * 1.18);
    blade.rotation.y = -a;
    blade.rotation.x = 0.24;
    hub.add(blade);
  }
  scene.add(hub);
  fanHubs.push(hub);

  const cone = new THREE.Mesh(shaftConeGeo, cisternShaftMat);
  cone.position.set(0, 6.2, zc);
  scene.add(cone);
}

for (const sx of [-1, 1]) {
  const strip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 40.0), matCyanEmit);
  strip.position.set(sx * 1.66, 0.17, -20.0);
  scene.add(strip);
  const topRail = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 40.0, 8), matDarkSteel);
  topRail.rotation.x = Math.PI / 2;
  topRail.position.set(sx * 1.66, 1.02, -20.0);
  scene.add(topRail);
  const midRail = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 40.0, 8), matDarkSteel);
  midRail.rotation.x = Math.PI / 2;
  midRail.position.set(sx * 1.66, 0.56, -20.0);
  scene.add(midRail);
  for (let pz = 0; pz >= -40; pz -= 2.5) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.96, 0.045), matDarkSteel);
    post.position.set(sx * 1.66, 0.54, pz);
    scene.add(post);
  }
}

const ledCount = 8 * 72;
const ledMesh = new THREE.InstancedMesh(
  new THREE.BoxGeometry(0.06, 0.06, 0.14),
  new THREE.MeshBasicMaterial({ color: 0xffffff }),
  ledCount
);
const ledMeta = [];
const dummy = new THREE.Object3D();
const tmpCol = new THREE.Color();
let li = 0;
for (let bay = 0; bay < 4; bay++) {
  const bz = -(bay * 10 + 5);
  for (const sx of [-1, 1]) {
    for (let k = 0; k < 72; k++) {
      const row = Math.floor(k / 6), col = k % 6;
      dummy.position.set(sx * 6.86, 0.2 + row * 0.65, bz - 1.7 + col * 0.68);
      dummy.updateMatrix();
      ledMesh.setMatrixAt(li, dummy.matrix);
      ledMeta.push({ isCyan: (k + bay) % 3 !== 0, phase: Math.random() * 6.28, rate: 0.7 + Math.random() * 2.4 });
      li++;
    }
    const fib = new THREE.Mesh(new THREE.BoxGeometry(0.05, 8.2, 0.05), sx < 0 ? matCyanEmit : matAmberEmit);
    fib.position.set(sx * 6.84, 3.8, bz);
    scene.add(fib);
  }
}
scene.add(ledMesh);

const entryWall = new THREE.Mesh(new THREE.BoxGeometry(28.0, 16.0, 0.6), new THREE.MeshBasicMaterial({ color: 0x060b10 }));
entryWall.position.set(0, 5.5, 0.5);
scene.add(entryWall);

function makeLabelTex(title, sub, accent = "#5ce6ff") {
  const c = document.createElement("canvas");
  c.width = 512; c.height = 192;
  const g = c.getContext("2d");
  g.fillStyle = "rgba(4, 10, 15, 0.92)";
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
  new THREE.PlaneGeometry(1.75, 0.66),
  new THREE.MeshBasicMaterial({ map: makeLabelTex("← CITYD CORE", "RETURN TO STATION CORE", "#5ce6ff") })
);
returnDoor.position.set(0, 1.65, 0.16);
returnDoor.rotation.y = Math.PI;
scene.add(returnDoor);
registerInteractable(returnDoor, "RETURN TO CITYD CORE", () => {
  fadeEl.classList.remove("clear");
  holdCity(false);
  setTimeout(() => { window.location.href = "daemon-core.html"; }, 350);
});

/* ── Cistern Reflective Water, Low Mist, Warm+Teal Shafts & Vault Water ─ */
// Warm industrial amber diagonal light shafts in the Cistern (matching orange + teal concept contrast)
const cisternAmberShaftMat = new THREE.MeshBasicMaterial({
  color: 0xff8c32, transparent: true, opacity: 0.042,
  side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
});
for (let i = 0; i < 4; i++) {
  const zc = -(i * 10 + 5);
  for (const sx of [-1, 1]) {
    const aCone = new THREE.Mesh(new THREE.ConeGeometry(2.6, 11.5, 16, 1, true), cisternAmberShaftMat);
    aCone.position.set(sx * 5.8, 4.6, zc);
    aCone.rotation.z = sx * 0.28;
    scene.add(aCone);
  }
}

const cisternWaterUniforms = { uTime: { value: 0 } };
const cisternWaterMat = new THREE.ShaderMaterial({
  uniforms: cisternWaterUniforms,
  vertexShader: /* glsl */ `
    varying vec3 vWorldPos;
    void main() {
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorldPos = wp.xyz;
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `,
  fragmentShader: /* glsl */ `
    uniform float uTime;
    varying vec3 vWorldPos;
    void main() {
      vec2 p = vWorldPos.xz;
      float ripple = sin(p.x * 2.8 + uTime * 1.1) * cos(p.y * 2.2 - uTime * 0.85) * 0.5
                   + sin((p.x - p.y) * 4.1 + uTime * 1.5) * 0.25;
      float bayZ = mod(-p.y, 10.0) - 5.0;

      // Rippling teal reflections from overhead circular fan shafts
      float tealPool = exp(-dot(vec2(p.x * 0.28, bayZ * 0.35), vec2(p.x * 0.28, bayZ * 0.35))) * (0.65 + 0.35 * ripple);
      // Warm orange server monolith reflections flanking X = ±7.8
      float amberL = exp(-pow((abs(p.x) - 7.4) * 0.45, 2.0)) * exp(-pow(bayZ * 0.32, 2.0)) * (0.65 + 0.35 * ripple);
      // Crisp cyan catwalk edge strip reflection along X = ±1.66
      float cyanRail = exp(-pow((abs(p.x) - 1.75) * 2.2, 2.0)) * (0.55 + 0.45 * ripple);

      vec3 col = vec3(0.010, 0.022, 0.028);
      col += vec3(0.18, 0.72, 0.88) * tealPool * 0.34;
      col += vec3(1.0, 0.48, 0.14) * amberL * 0.42;
      col += vec3(0.28, 0.88, 1.0) * cyanRail * 0.28;

      float dist = length(cameraPosition - vWorldPos);
      float fog = 1.0 - exp(-dist * 0.028);
      col = mix(col, vec3(0.020, 0.062, 0.086), clamp(fog, 0.0, 0.92));
      gl_FragColor = vec4(col, 1.0);
    }
  `,
});
const cisternWater = new THREE.Mesh(new THREE.PlaneGeometry(29.0, 42.0), cisternWaterMat);
cisternWater.rotation.x = -Math.PI / 2;
cisternWater.position.set(0, -2.2, -20.0);
scene.add(cisternWater);

// Subtle low-lying subterranean mist sheet hovering over the dark Cistern water
const mistMat = new THREE.MeshBasicMaterial({
  color: 0x2a6678, transparent: true, opacity: 0.09, depthWrite: false, side: THREE.DoubleSide,
});
const cisternMist = new THREE.Mesh(new THREE.PlaneGeometry(28.0, 40.0), mistMat);
cisternMist.rotation.x = -Math.PI / 2;
cisternMist.position.set(0, -1.35, -20.0);
scene.add(cisternMist);

const vaultWaterUniforms = {
  uTime: { value: 0 },
  uColor: { value: curCausticColor },
  uTideSpeed: { value: curTideSpeed },
  uTideAmp: { value: curTideAmp },
  uWaveRadius: { value: waveRadius },
  uWaveStrength: { value: waveStrength },
};
const vaultWaterMat = new THREE.ShaderMaterial({
  uniforms: vaultWaterUniforms,
  vertexShader: /* glsl */ `
    varying vec3 vWorldPos;
    void main() {
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorldPos = wp.xyz;
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `,
  fragmentShader: /* glsl */ `
    uniform float uTime;
    uniform vec3 uColor;
    uniform float uTideSpeed;
    uniform float uTideAmp;
    uniform float uWaveRadius;
    uniform float uWaveStrength;
    varying vec3 vWorldPos;
    void main() {
      vec2 p = vWorldPos.xz;
      float t = uTime * uTideSpeed;
      float r1 = sin(p.x * 1.9 + t * 1.4) * cos(p.y * 1.7 - t * 1.1);
      float r2 = sin((p.x + p.y) * 2.6 - t * 1.8) * 0.5;
      float glint = pow(clamp(0.55 + 0.45 * (r1 + r2) * uTideAmp, 0.0, 1.0), 5.0);
      float colRefl = smoothstep(13.5, 4.5, abs(p.x)) * (0.35 + 0.65 * pow(abs(sin(p.y * 0.628)), 3.0));
      vec3 col = vec3(0.010, 0.012, 0.014) + uColor * (glint * 0.16 * uTideAmp + colRefl * 0.12);
      float dInst = length(p - vec2(0.0, -66.8));
      float ring = exp(-pow((dInst - uWaveRadius) * 0.65, 2.0)) * uWaveStrength;
      col += uColor * ring * 1.35;
      float dist = length(cameraPosition - vWorldPos);
      float fade = 1.0 - smoothstep(12.0, 44.0, dist);
      gl_FragColor = vec4(col * (0.35 + 0.65 * fade), 1.0);
    }
  `,
});
const vaultWater = new THREE.Mesh(new THREE.PlaneGeometry(28.0, 39.0), vaultWaterMat);
vaultWater.rotation.x = -Math.PI / 2;
vaultWater.position.set(0, -0.22, -62.5);
scene.add(vaultWater);

/* ── Vault Volumetric Light Shafts & Dust Motes ────────────────────── */
const vaultShaftMat = new THREE.MeshBasicMaterial({
  color: curShaftColor.clone(), transparent: true, opacity: 0.07,
  side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
});
for (const sz of [-54.5, -62.5, -70.5]) {
  const sMesh = new THREE.Mesh(new THREE.ConeGeometry(4.8, 22.0, 20, 1, true), vaultShaftMat);
  sMesh.position.set(4.5, 7.6, sz);
  sMesh.rotation.z = 0.56;
  scene.add(sMesh);
}

const moteCount = 260;
const motePos = new Float32Array(moteCount * 3);
for (let i = 0; i < moteCount; i++) {
  motePos[i * 3 + 0] = (Math.random() - 0.5) * 20.0;
  motePos[i * 3 + 1] = 0.4 + Math.random() * 12.5;
  motePos[i * 3 + 2] = -46.0 - Math.random() * 32.0;
}
const moteGeo = new THREE.BufferGeometry();
moteGeo.setAttribute("position", new THREE.BufferAttribute(motePos, 3));
const moteMat = new THREE.PointsMaterial({
  color: curShaftColor.clone(), size: 0.09, transparent: true, opacity: 0.65,
  depthWrite: false, blending: THREE.AdditiveBlending,
});
scene.add(new THREE.Points(moteGeo, moteMat));

/* ── THE LIGHT & SOUND INSTRUMENT (Z = -66.8 on Central Platform) ──── */
const instGroup = new THREE.Group();
instGroup.position.set(0, 1.12, -66.8);
scene.add(instGroup);

const haloOuter = new THREE.Mesh(
  new THREE.TorusGeometry(0.92, 0.018, 12, 64),
  new THREE.MeshBasicMaterial({ color: 0xffb85c, transparent: true, opacity: 0.72 })
);
haloOuter.position.set(0, 1.55, 0);
instGroup.add(haloOuter);

const haloInner = new THREE.Mesh(
  new THREE.TorusGeometry(0.58, 0.014, 12, 48),
  new THREE.MeshBasicMaterial({ color: 0x7df0ff, transparent: true, opacity: 0.55 })
);
haloInner.position.set(0, 1.55, 0);
instGroup.add(haloInner);

const pillarSpecs = [
  { key: "SPECTRUM", x: -0.84, color: 0xffb85c },
  { key: "TIDE",     x: -0.42, color: 0x5ce6ff },
  { key: "CHORD",    x:  0.00, color: 0xffe0a0 },
  { key: "APERTURE", x:  0.42, color: 0xff9254 },
  { key: "SOUND",    x:  0.84, color: 0x7dffa0 },
];
const pillarReadouts = [], pillarGlowMats = [];

function makePillarCanvas(title, value, hex) {
  const c = document.createElement("canvas");
  c.width = 256; c.height = 128;
  const g = c.getContext("2d");
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const draw = (val, colorHex = hex) => {
    g.clearRect(0, 0, 256, 128);
    g.fillStyle = "rgba(6, 10, 14, 0.86)";
    g.fillRect(4, 4, 248, 120);
    g.strokeStyle = colorHex;
    g.lineWidth = 4;
    g.strokeRect(6, 6, 244, 116);
    g.fillStyle = "rgba(235, 242, 248, 0.72)";
    g.font = "600 22px ui-monospace, monospace";
    g.textAlign = "center";
    g.fillText(title, 128, 46);
    g.fillStyle = colorHex;
    g.font = "700 26px ui-monospace, monospace";
    g.fillText(val, 128, 94);
    tex.needsUpdate = true;
  };
  draw(value, hex);
  return { tex, draw };
}

function triggerChordWave() {
  chordCount++;
  waveRadius = 0.5;
  waveStrength = 1.0;
  haloPulse = 1.0;
  strikeSynthChord();
}

function updateInstrumentReadouts() {
  if (pillarReadouts.length < 5) return;
  const hex = `#${MOODS[moodIdx].caustic.getHexString()}`;
  pillarReadouts[0].draw(MOODS[moodIdx].name.split(" ")[1] || MOODS[moodIdx].name, hex);
  pillarReadouts[1].draw(TIDE_MODES[tideIdx].name, "#7df0ff");
  pillarReadouts[2].draw(chordCount > 0 ? `RESONATE #${chordCount}` : "STRIKE", hex);
  pillarReadouts[3].draw(APERTURE_MODES[apertureIdx].name, hex);
  pillarReadouts[4].draw(soundOn ? "PLAYING" : "SILENT", soundOn ? "#7dffa0" : "#6b7885");
  pillarGlowMats.forEach((m, i) => {
    if (i === 4) m.color.set(soundOn ? 0x7dffa0 : 0x263038);
    else m.color.copy(MOODS[moodIdx].caustic);
  });
}

pillarSpecs.forEach((spec, idx) => {
  const gMat = new THREE.MeshBasicMaterial({ color: spec.color });
  pillarGlowMats.push(gMat);

  const body = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.30, 0.26),
    new THREE.MeshStandardMaterial({ color: 0x10141a, roughness: 0.22, metalness: 0.72 })
  );
  body.position.set(spec.x, 0.15, 0);
  instGroup.add(body);

  const cap = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.04, 0.22), gMat);
  cap.position.set(spec.x, 0.32, 0);
  instGroup.add(cap);

  const ro = makePillarCanvas(spec.key, "—", "#ffb85c");
  pillarReadouts.push(ro);
  const label = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.18), new THREE.MeshBasicMaterial({ map: ro.tex, transparent: true }));
  label.position.set(spec.x, 0.56, 0);
  instGroup.add(label);

  const hit = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.68, 0.34), new THREE.MeshBasicMaterial({ visible: false }));
  hit.position.set(spec.x, 0.34, 0);
  instGroup.add(hit);

  const actions = [
    () => { moodIdx = (moodIdx + 1) % MOODS.length; retuneDrone(); triggerChordWave(); updateInstrumentReadouts(); },
    () => { tideIdx = (tideIdx + 1) % TIDE_MODES.length; if (!soundOn) setSoundEnabled(true); updateInstrumentReadouts(); },
    () => { triggerChordWave(); updateInstrumentReadouts(); },
    () => { apertureIdx = (apertureIdx + 1) % APERTURE_MODES.length; if (!soundOn) setSoundEnabled(true); updateInstrumentReadouts(); },
    () => { setSoundEnabled(!soundOn); updateInstrumentReadouts(); },
  ];
  registerInteractable(hit, `INSTRUMENT · ${spec.key}`, actions[idx]);
});
updateInstrumentReadouts();

/* ── Walkable Floor Bounds & Jump Toggle ───────────────────────────── */
function clampRigToWalkway() {
  const z = Math.max(-69.3, Math.min(-0.8, rig.position.z));
  rig.position.z = z;
  let maxX = 1.38;
  if (z <= -61.8) maxX = 3.45;
  else if (z <= -40.0) maxX = 1.15;
  rig.position.x = Math.max(-maxX, Math.min(maxX, rig.position.x));
  const dz = rig.position.z - (-66.8);
  if (Math.abs(rig.position.x) < 1.35 && Math.abs(dz) < 0.72) {
    rig.position.z = dz >= 0 ? -66.8 + 0.72 : -66.8 - 0.72;
  }
}

btnJump.addEventListener("click", () => {
  if (rig.position.z > -42) {
    rig.position.set(0, 0, -63.4);
    camYaw = 0; camPitch = -0.02;
    btnJump.textContent = "◂ Cistern";
  } else {
    rig.position.set(0, 0, -2.5);
    camYaw = 0; camPitch = -0.02;
    btnJump.textContent = "Vault ▸";
  }
});

/* ── Desktop & Quest VR Controls ───────────────────────────────────── */
const keys = new Set();
window.addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright", "shift"].includes(k)) keys.add(k);
  else if (k === "m") setSoundEnabled(!soundOn);
  else if (k === " ") { e.preventDefault(); triggerChordWave(); updateInstrumentReadouts(); }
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
    camPitch = Math.max(-1.15, Math.min(1.15, camPitch - dy * 0.0036));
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
const laserMat = new THREE.LineBasicMaterial({ color: 0xffc878, transparent: true, opacity: 0.65 });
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
const blendedBg = new THREE.Color();
let lastZoneLabel = "";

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
        const speed = (keys.has("shift") ? 6.2 : 3.4) * dt;
        rig.position.x += ((-Math.sin(camYaw) * f + Math.cos(camYaw) * s) / len) * speed;
        rig.position.z += ((-Math.cos(camYaw) * f - Math.sin(camYaw) * s) / len) * speed;
        clampRigToWalkway();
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
          const spd = 3.2 * dt;
          rig.position.addScaledVector(moveFwd, -ay * spd);
          rig.position.addScaledVector(moveRight, ax * spd);
          clampRigToWalkway();
        } else if (src.handedness === "right" && ax !== 0) {
          rig.rotation.y -= ax * 1.65 * dt;
        }
      }
    }
  }

  const m = MOODS[moodIdx], tide = TIDE_MODES[tideIdx], ap = APERTURE_MODES[apertureIdx];
  const k = Math.min(1, dt * 2.2);
  curCausticColor.lerp(m.caustic, k);
  curShaftColor.lerp(m.shaft, k);
  curVaultTint.lerp(m.tint, k);
  curVaultFog.lerp(m.fog, k);
  curTideSpeed += (tide.speed - curTideSpeed) * k;
  curTideAmp += (tide.amp - curTideAmp) * k;
  curShaftGain += (ap.shaft - curShaftGain) * k;
  curCausticGain += (ap.caustic - curCausticGain) * k;

  if (waveStrength > 0.002) {
    waveRadius += dt * 11.5;
    waveStrength *= Math.pow(0.28, dt);
  } else waveStrength = 0;
  haloPulse *= Math.pow(0.15, dt);

  cisternUniforms.uTime.value = t;
  cisternWaterUniforms.uTime.value = t;
  vaultUniforms.uTime.value = t;

  // Continuous meditative generative chord scheduler (active whenever Sound is on)
  if (soundOn && audioCtx && t >= nextGenChordTime) {
    strikeSynthChord(false);
    nextGenChordTime = t + tide.chordMin + Math.random() * (tide.chordMax - tide.chordMin);
  }
  vaultUniforms.uTideSpeed.value = curTideSpeed;
  vaultUniforms.uCausticGain.value = curCausticGain;
  vaultUniforms.uWaveRadius.value = waveRadius;
  vaultUniforms.uWaveStrength.value = waveStrength;

  vaultWaterUniforms.uTime.value = t;
  vaultWaterUniforms.uTideSpeed.value = curTideSpeed;
  vaultWaterUniforms.uTideAmp.value = curTideAmp;
  vaultWaterUniforms.uWaveRadius.value = waveRadius;
  vaultWaterUniforms.uWaveStrength.value = waveStrength;

  vaultShaftMat.color.copy(curShaftColor);
  vaultShaftMat.opacity = 0.055 * curShaftGain + haloPulse * 0.04;
  moteMat.color.copy(curShaftColor);
  moteMat.opacity = 0.45 * curShaftGain + 0.2;

  for (let i = 0; i < fanHubs.length; i++) {
    fanHubs[i].rotation.y = t * (0.55 + (i % 2) * 0.14) * (i % 2 === 0 ? 1 : -1);
  }
  haloOuter.rotation.y = t * 0.28;
  haloOuter.rotation.x = Math.sin(t * 0.42) * 0.25;
  haloOuter.material.color.copy(curCausticColor);
  haloOuter.scale.setScalar(1.0 + haloPulse * 0.14);
  haloInner.rotation.y = -t * 0.45;
  haloInner.rotation.z = Math.cos(t * 0.35) * 0.35;

  for (let i = 0; i < ledCount; i++) {
    const lm = ledMeta[i];
    const b = 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(t * lm.rate + lm.phase), 3.0);
    if (lm.isCyan) tmpCol.setRGB(0.28 * b, 0.88 * b, 1.0 * b);
    else tmpCol.setRGB(1.0 * b, 0.56 * b, 0.18 * b);
    ledMesh.setColorAt(i, tmpCol);
  }
  ledMesh.instanceColor.needsUpdate = true;

  const posArr = moteGeo.attributes.position.array;
  for (let i = 0; i < moteCount; i++) {
    posArr[i * 3 + 1] += dt * 0.14;
    if (posArr[i * 3 + 1] > 13.0) posArr[i * 3 + 1] = 0.4;
  }
  moteGeo.attributes.position.needsUpdate = true;

  const vaultMix = THREE.MathUtils.smoothstep(-rig.position.z, 38.0, 47.0);
  blendedBg.copy(CISTERN_FOG).lerp(curVaultFog, vaultMix);
  scene.background.copy(blendedBg);

  if (audioCtx && cisternGain && vaultGain) {
    const now = audioCtx.currentTime;
    cisternGain.gain.setTargetAtTime(0.26 * (1 - vaultMix * 0.85), now, 0.2);
    vaultGain.gain.setTargetAtTime(0.04 + 0.28 * vaultMix, now, 0.2);
    vaultFilter.frequency.setTargetAtTime(320 + curCausticGain * 340 + haloPulse * 500, now, 0.2);
  }

  const nextZone = rig.position.z > -40
    ? "DEEP CISTERN CATHEDRAL · WALK FORWARD TO THE VAULT"
    : rig.position.z > -46
      ? "THE THRESHOLD"
      : `WATER-LIGHT VAULT · ${m.name}`;
  if (nextZone !== lastZoneLabel) {
    lastZoneLabel = nextZone;
    zoneBannerEl.textContent = nextZone;
    btnJump.textContent = rig.position.z > -42 ? "Vault ▸" : "◂ Cistern";
  }

  renderer.render(scene, camera);
});

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

Promise.all([loadBakedMesh("cistern_bay"), loadBakedMesh("vault")]).then(([cistern, vault]) => {
  cisternUniforms.uLightmap.value = cistern.tex;
  cisternUniforms.uLightScale.value = cistern.meta.lightScale;
  for (let i = 0; i < 4; i++) {
    const bayMesh = new THREE.Mesh(cistern.geo, cisternMat);
    bayMesh.position.set(0, 0, -i * 10.0);
    scene.add(bayMesh);
  }
  vaultUniforms.uLightmap.value = vault.tex;
  vaultUniforms.uLightScale.value = vault.meta.lightScale;
  scene.add(new THREE.Mesh(vault.geo, vaultMat));

  statusEl.style.display = "none";
  requestAnimationFrame(() => fadeEl.classList.add("clear"));
}).catch((err) => {
  statusEl.textContent = "vault :: load error — " + (err?.message || String(err));
});
