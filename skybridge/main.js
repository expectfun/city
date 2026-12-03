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
const btnJump = $("btnJump");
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
  { name: "DRIZZLE",  rainSpeed: 13.0, rainOpacity: 0.24, fogDensity: 0.0072, thunder: false },
  { name: "DOWNPOUR", rainSpeed: 22.0, rainOpacity: 0.44, fogDensity: 0.0092, thunder: false },
  { name: "TEMPEST",  rainSpeed: 31.0, rainOpacity: 0.62, fogDensity: 0.0115, thunder: true  },
];

let searchIdx = 0;
let trafficIdx = 1;
let weatherIdx = 1;
let lightningFlash = 0.0;
let breachPulse = 0.0;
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

  const wind = audioCtx.createOscillator();
  wind.type = "triangle";
  wind.frequency.value = 50;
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

const NOCTURNE_SCALE = [110.0, 130.81, 146.83, 164.81, 196.0, 220.0, 261.63, 293.66];
function playNocturneSwell(triumph = false) {
  if (!soundOn || !audioCtx || !masterGain) return;
  const now = audioCtx.currentTime;
  const notes = triumph
    ? [110.0, 164.81, 220.0, 261.63, 329.63, 392.0]
    : [NOCTURNE_SCALE[Math.floor(Math.random() * 3)], NOCTURNE_SCALE[3 + Math.floor(Math.random() * 2)], NOCTURNE_SCALE[5 + Math.floor(Math.random() * 3)]];
  const filt = audioCtx.createBiquadFilter();
  filt.type = "lowpass";
  filt.frequency.setValueAtTime(220, now);
  filt.frequency.exponentialRampToValueAtTime(triumph ? 2400 : 1050, now + (triumph ? 1.1 : 3.2));
  filt.frequency.exponentialRampToValueAtTime(260, now + 9.5);
  filt.Q.value = triumph ? 3.0 : 2.0;

  const env = audioCtx.createGain();
  env.gain.setValueAtTime(0.0001, now);
  env.gain.linearRampToValueAtTime(triumph ? 0.18 : 0.10, now + (triumph ? 0.7 : 3.0));
  env.gain.exponentialRampToValueAtTime(0.0005, now + 10.0);
  filt.connect(env);
  env.connect(masterGain);
  env.connect(delayNode);

  notes.forEach((hz, i) => {
    const osc = audioCtx.createOscillator();
    osc.type = i % 2 === 0 ? "sawtooth" : "triangle";
    osc.frequency.value = hz * (1 + (i - 1.5) * 0.0022);
    osc.connect(filt);
    osc.start(now + i * (triumph ? 0.08 : 0.22));
    osc.stop(now + 10.4);
  });
}

function playNodeTone(idx) {
  if (!soundOn) setSoundEnabled(true);
  if (!audioCtx || !masterGain) return;
  const now = audioCtx.currentTime;
  const hz = NOCTURNE_SCALE[idx % NOCTURNE_SCALE.length] * 2.0;
  const osc = audioCtx.createOscillator();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(hz, now);
  osc.frequency.exponentialRampToValueAtTime(hz * 1.006, now + 0.28);
  const g = audioCtx.createGain();
  g.gain.setValueAtTime(0.001, now);
  g.gain.linearRampToValueAtTime(0.14, now + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0008, now + 0.42);
  osc.connect(g);
  g.connect(masterGain);
  g.connect(delayNode);
  osc.start(now);
  osc.stop(now + 0.45);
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
renderer.toneMappingExposure = 1.14;
renderer.xr.enabled = true;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const BASE_FOG = new THREE.Color(0x06131d);
scene.background = BASE_FOG.clone();
const fog = new THREE.FogExp2(BASE_FOG.clone(), WEATHER_MODES[weatherIdx].fogDensity);
scene.fog = fog;

const camera = new THREE.PerspectiveCamera(65, window.innerWidth / window.innerHeight, 0.08, 320);
const rig = new THREE.Group();
rig.position.set(0, 0, -2.0);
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

/* ── 1. Cycles-Baked 48m Spanning Skybridge Shader (Wet Grating) ───── */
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
      float isDeck = smoothstep(0.75, 0.96, vWorldNorm.y) * step(-0.25, vWorldPos.y) * step(vWorldPos.y, 0.12);
      if (isDeck > 0.01) {
        vec2 gp = vWorldPos.xz;
        float grateX = smoothstep(0.18, 0.30, abs(fract(gp.x * 9.0) - 0.5));
        float grateZ = smoothstep(0.10, 0.22, abs(fract(gp.y * 5.0) - 0.5));
        float grate = mix(0.56, 1.0, min(grateX, grateZ));
        float puddle = smoothstep(0.42, 0.72, noise(gp * 0.9));
        float ripple = 0.5 + 0.5 * sin(gp.x * 14.0 + uTime * 7.0) * cos(gp.y * 14.0 - uTime * 6.0);
        albedo *= mix(1.0, grate * (0.85 - 0.22 * puddle), isDeck);
        vec3 neonRefl = mix(vec3(0.18, 0.80, 1.0), vec3(1.0, 0.25, 0.72), 0.5 + 0.5 * sin(gp.y * 0.18 + gp.x * 0.5));
        light += neonRefl * puddle * (0.18 + 0.10 * ripple) * isDeck;
      } else {
        vec2 wp = vec2(vWorldPos.x + vWorldPos.z, vWorldPos.y);
        albedo *= 0.86 + 0.14 * noise(wp * 3.0);
      }

      vec3 col = albedo * (light + vec3(0.018, 0.028, 0.036) + vec3(0.45, 0.62, 0.85) * uFlash);
      float dist = length(cameraPosition - vWorldPos);
      float f = 1.0 - exp(-dist * 0.010);
      col = mix(col, vec3(0.024, 0.075, 0.115), clamp(f, 0.0, 0.78));
      gl_FragColor = vec4(col, 1.0);
    }
  `,
});

/* ── 2. Return Portal inside South Airlock + Bridge Guide Strips ───── */
function makePlaqueTex(title, sub, accent = "#ffb85c") {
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
  new THREE.MeshBasicMaterial({ map: makePlaqueTex("← CITYD CORE", "SOUTH AIRLOCK RETURN", "#ffb85c") })
);
returnDoor.position.set(0, 1.55, 1.95);
returnDoor.rotation.y = Math.PI;
scene.add(returnDoor);
registerInteractable(returnDoor, "SOUTH AIRLOCK · RETURN TO CITYD CORE", () => {
  fadeEl.classList.remove("clear");
  holdCity(false);
  setTimeout(() => { window.location.href = "daemon-core.html"; }, 350);
});

// Warm amber South Airlock lamp + Cyan/Magenta North Terrace canopy lights + Bridge arch strips
const airlockLamp = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.06, 0.14), new THREE.MeshBasicMaterial({ color: 0xffa84c }));
airlockLamp.position.set(0, 2.86, 0.35);
scene.add(airlockLamp);

const northLamp = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.06, 0.16), new THREE.MeshBasicMaterial({ color: 0x5ce6ff }));
northLamp.position.set(0, 4.12, -46.4);
scene.add(northLamp);

const archLightMat = new THREE.MeshBasicMaterial({ color: 0x4ae8ff });
for (let i = 0; i < 4; i++) {
  const az = -(8.2 + i * 10.5);
  const bar = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.05, 0.08), archLightMat);
  bar.position.set(0, 3.50, az);
  scene.add(bar);
}

/* ── 3. Fog-Shrouded Glowing City Ground Far Below (Y = -58 m) ─────── */
const cityFloorUniforms = {
  uTime: { value: 0 },
  uFlash: { value: 0 },
};
const cityFloorMat = new THREE.ShaderMaterial({
  uniforms: cityFloorUniforms,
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
    uniform float uFlash;
    varying vec3 vWorldPos;

    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

    void main() {
      vec2 p = vWorldPos.xz;
      // Glowing megacity avenue grid far below
      float aveX = smoothstep(0.86, 0.96, abs(sin(p.x * 0.16)));
      float aveZ = smoothstep(0.86, 0.96, abs(sin(p.y * 0.16)));
      float roads = max(aveX, aveZ);

      // Tiny moving neon traffic pulses along the avenues below
      float pulseX = smoothstep(0.88, 1.0, sin(p.x * 0.65 - uTime * 3.5)) * aveZ;
      float pulseZ = smoothstep(0.88, 1.0, sin(p.y * 0.65 + uTime * 2.8)) * aveX;

      // Scattered warm & cyan neon district pools
      vec2 block = floor(p * 0.08);
      float rnd = hash(block);
      vec3 distGlow = rnd > 0.65 ? vec3(0.18, 0.72, 0.92)
                    : rnd > 0.32 ? vec3(0.95, 0.45, 0.16)
                    : vec3(0.85, 0.22, 0.65);

      vec3 col = vec3(0.015, 0.032, 0.048);
      col += vec3(0.14, 0.48, 0.65) * roads * 0.55;
      col += vec3(1.0, 0.58, 0.22) * pulseX * 0.9;
      col += vec3(0.45, 0.92, 1.0) * pulseZ * 0.85;
      col += distGlow * (0.14 + 0.10 * sin(uTime * 0.8 + rnd * 20.0)) * (1.0 - roads);

      // Soft radial distance fade into deep misty horizon
      float r = length(p - vec2(0.0, -24.0));
      float haze = smoothstep(140.0, 18.0, r);
      vec3 smog = vec3(0.028, 0.075, 0.105) + vec3(0.12, 0.20, 0.28) * uFlash;
      col = mix(smog, col, haze * 0.72);
      gl_FragColor = vec4(col, 1.0);
    }
  `,
});
const cityFloor = new THREE.Mesh(new THREE.PlaneGeometry(340, 340), cityFloorMat);
cityFloor.rotation.x = -Math.PI / 2;
cityFloor.position.set(0, -58, -24);
scene.add(cityFloor);

// Layered translucent cyan/amber smog clouds hovering above the city floor
for (const [sy, op, col] of [[-42, 0.14, 0x164458], [-50, 0.22, 0x0e2d3e]]) {
  const smog = new THREE.Mesh(
    new THREE.PlaneGeometry(320, 320),
    new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, depthWrite: false })
  );
  smog.rotation.x = -Math.PI / 2;
  smog.position.set(0, sy, -24);
  scene.add(smog);
}

/* ── 4. Towering Megablocks, Moving Elevators & Cross-Canyon Viaducts ─ */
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
      float floorBand = smoothstep(0.06, 0.12, fract(vWorldPos.y * 0.28));
      vec3 concrete = vec3(0.030, 0.044, 0.058) * (0.75 + 0.25 * floorBand);
      concrete += vec3(0.14, 0.22, 0.30) * uFlash;

      float isWall = 1.0 - step(0.65, abs(vWorldNorm.y));
      float u = abs(vWorldNorm.x) > 0.5 ? vWorldPos.z : vWorldPos.x;
      vec2 cell = floor(vec2(u * 0.44, vWorldPos.y * 0.28));
      vec2 f = fract(vec2(u * 0.44, vWorldPos.y * 0.28));
      float pane = step(0.16, f.x) * step(f.x, 0.84) * step(0.24, f.y) * step(f.y, 0.72);
      float rnd = hash(cell);
      float blockMask = step(0.42, hash(floor(cell * vec2(0.25, 0.5))));
      float lit = step(0.70, rnd) * blockMask * pane * isWall;
      float flicker = 0.88 + 0.12 * sin(uTime * (0.4 + rnd * 2.5) + rnd * 40.0);

      vec3 winCol = rnd > 0.90 ? vec3(0.38, 0.90, 1.0)
                  : rnd > 0.78 ? vec3(1.0, 0.66, 0.28)
                  : vec3(0.86, 0.92, 0.98);
      vec3 col = concrete + winCol * lit * flicker * 1.48;

      float dist = length(cameraPosition - vWorldPos);
      float fogAmt = 1.0 - exp(-pow(dist * uFogDensity, 1.32));
      vec3 abyssTint = mix(uFogColor, vec3(0.035, 0.12, 0.17), smoothstep(5.0, -55.0, vWorldPos.y));
      col = mix(col, abyssTint + vec3(0.16, 0.24, 0.32) * uFlash, clamp(fogAmt, 0.0, 0.94));
      gl_FragColor = vec4(col, 1.0);
    }
  `,
});

const towerSpecs = [
  // South Tower behind our entry airlock (Z = +16)
  [  0,  22,  16, 46, 220, 28],
  // North Tower directly connected to the far end of the 48m skybridge (Z = -65)
  [  0,  34, -66, 42, 240, 28],
  [  0, 148, -66, 24,  40, 18], // stepped brutalist crown on North Tower
  // Left canyon wall megablocks flanking the 48m span
  [-24,  10,  -8, 18, 220, 22],
  [-28,  26, -34, 22, 240, 24],
  [-26,  18, -62, 20, 230, 22],
  [-48,  34, -22, 24, 260, 26],
  [-52,  24, -52, 26, 250, 26],
  // Right canyon wall megablocks flanking the 48m span
  [ 25,  14, -10, 18, 225, 22],
  [ 29,  32, -38, 22, 250, 24],
  [ 26,  20, -64, 20, 235, 22],
  [ 48,  36, -24, 24, 260, 26],
  [ 54,  26, -54, 26, 255, 26],
  // Distant canyon horizon skyscrapers beyond left/right avenues
  [-36,  42, -96, 26, 270, 26],
  [ 36,  46, -98, 28, 280, 26],
  [-38,  30,  24, 24, 240, 24],
  [ 38,  34,  24, 24, 240, 24],
];
const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff2838 });
towerSpecs.forEach(([x, y, z, w, h, d], i) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), towerMat);
  m.position.set(x, y, z);
  scene.add(m);
  if (i >= 2 && i < 15) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.48, 8, 8), beaconMat);
    b.position.set(x, y + h * 0.5 + 1.2, z);
    scene.add(b);
  }
});

// Distant elevated cross-canyon highway viaducts below the skybridge
for (const [vy, vz] of [[-22, -16], [-30, -34]]) {
  const vMesh = new THREE.Mesh(new THREE.BoxGeometry(92, 1.4, 3.6), towerMat);
  vMesh.position.set(0, vy, vz);
  scene.add(vMesh);
  const vStrip = new THREE.Mesh(new THREE.BoxGeometry(92, 0.16, 0.16), new THREE.MeshBasicMaterial({ color: 0xff9a3c }));
  vStrip.position.set(0, vy + 0.8, vz + 1.85);
  scene.add(vStrip);
}

// 4 glowing glass elevator cars moving smoothly up & down the flanking skyscrapers
const elevators = [];
const elevSpecs = [
  { x: -14.8, z: -12, minY: -40, maxY: 65, spd: 5.5, col: 0x7df0ff },
  { x:  15.8, z: -28, minY: -35, maxY: 75, spd: 6.2, col: 0xffb85c },
  { x: -16.8, z: -40, minY: -38, maxY: 70, spd: 4.8, col: 0xff48c8 },
  { x:  17.8, z: -44, minY: -32, maxY: 80, spd: 5.8, col: 0x7df0ff },
];
elevSpecs.forEach((e, idx) => {
  const shaft = new THREE.Mesh(
    new THREE.BoxGeometry(0.25, 115, 1.2),
    new THREE.MeshBasicMaterial({ color: 0x0d2230, transparent: true, opacity: 0.45 })
  );
  shaft.position.set(e.x, 18, e.z);
  scene.add(shaft);
  const car = new THREE.Mesh(new THREE.BoxGeometry(0.65, 3.2, 1.15), new THREE.MeshBasicMaterial({ color: e.col }));
  car.position.set(e.x, 0, e.z);
  scene.add(car);
  elevators.push({ mesh: car, ...e, phase: idx * 1.7 });
});

/* ── 5. Stylized Realistic Cyberpunk Neon Advertisements (10 Signs!) ─ */
function makeNeonAdTex(ad) {
  const c = document.createElement("canvas");
  c.width = 384; c.height = 768;
  const g = c.getContext("2d");

  // Dark translucent glass billboard backing
  const bg = g.createLinearGradient(0, 0, 0, 768);
  bg.addColorStop(0, "rgba(6, 12, 22, 0.90)");
  bg.addColorStop(0.5, "rgba(12, 20, 34, 0.78)");
  bg.addColorStop(1, "rgba(5, 10, 18, 0.92)");
  g.fillStyle = bg;
  g.fillRect(0, 0, 384, 768);

  // Double neon marquee border
  g.shadowColor = ad.c1;
  g.shadowBlur = 18;
  g.strokeStyle = ad.c1;
  g.lineWidth = 8;
  g.strokeRect(14, 14, 356, 740);
  g.shadowBlur = 0;
  g.strokeStyle = ad.c2;
  g.lineWidth = 3;
  g.strokeRect(28, 28, 328, 712);

  // Iconic neon illustration in upper half
  g.save();
  g.shadowColor = ad.c1;
  g.shadowBlur = 22;
  g.strokeStyle = ad.c1;
  g.fillStyle = ad.c2;
  g.lineWidth = 7;
  if (ad.icon === "eye") {
    g.beginPath();
    g.moveTo(64, 185);
    g.quadraticCurveTo(192, 85, 320, 185);
    g.quadraticCurveTo(192, 285, 64, 185);
    g.stroke();
    g.beginPath(); g.arc(192, 185, 48, 0, Math.PI * 2); g.stroke();
    g.fillStyle = ad.c2;
    g.beginPath(); g.arc(192, 185, 18, 0, Math.PI * 2); g.fill();
  } else if (ad.icon === "ramen") {
    g.beginPath(); g.arc(192, 200, 92, 0, Math.PI); g.closePath(); g.stroke();
    g.strokeStyle = ad.c2;
    for (const sx of [145, 192, 239]) {
      g.beginPath(); g.moveTo(sx, 178); g.bezierCurveTo(sx - 18, 142, sx + 18, 120, sx, 86); g.stroke();
    }
    g.beginPath(); g.moveTo(108, 188); g.lineTo(298, 134); g.stroke();
  } else if (ad.icon === "planet") {
    g.beginPath(); g.arc(192, 185, 68, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = ad.c2;
    g.beginPath(); g.ellipse(192, 185, 132, 34, -0.28, 0, Math.PI * 2); g.stroke();
  } else if (ad.icon === "dna") {
    for (let y = 76; y < 296; y += 26) {
      const dx = Math.sin(y * 0.05) * 68;
      g.strokeStyle = ad.c1;
      g.beginPath(); g.moveTo(192 - dx, y); g.lineTo(192 + dx, y); g.stroke();
      g.fillStyle = ad.c2;
      g.beginPath(); g.arc(192 - dx, y, 7, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(192 + dx, y, 7, 0, Math.PI * 2); g.fill();
    }
  } else {
    for (let k = 0; k < 3; k++) {
      g.beginPath();
      g.moveTo(92, 110 + k * 56);
      g.lineTo(192, 162 + k * 56);
      g.lineTo(292, 110 + k * 56);
      g.stroke();
    }
  }
  g.restore();

  // Vertical glowing Japanese katakana / kanji column
  g.save();
  g.shadowColor = ad.c1;
  g.shadowBlur = 16;
  g.fillStyle = "#ffffff";
  g.font = "700 62px 'Hiragino Kaku Gothic ProN', 'Yu Gothic', sans-serif";
  g.textAlign = "center";
  [...ad.jp].forEach((ch, idx) => {
    g.fillText(ch, 192, 378 + idx * 72);
  });
  g.restore();

  // Bottom brand strip
  g.fillStyle = ad.c2;
  g.fillRect(36, 656, 312, 58);
  g.fillStyle = "#060b12";
  g.font = "700 32px ui-monospace, monospace";
  g.textAlign = "center";
  g.fillText(ad.brand, 192, 696);

  // Subtle CRT/LED scanlines
  g.fillStyle = "rgba(0,0,0,0.22)";
  for (let y = 0; y < 768; y += 6) g.fillRect(0, y, 384, 2);

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const adSpecs = [
  { pos: [-14.7, 15, -10], rotY:  Math.PI / 2, size: [7.5, 15], icon: "eye",    jp: "光学電脳", brand: "OPTIC-09",   c1: "#5ce6ff", c2: "#ff48c8" },
  { pos: [ 15.7, 13, -14], rotY: -Math.PI / 2, size: [7.0, 14], icon: "ramen",  jp: "深夜拉麺", brand: "RAMEN 24H",  c1: "#ff5c38", c2: "#ffc56d" },
  { pos: [-16.6, 20, -34], rotY:  Math.PI / 2, size: [8.6, 17], icon: "planet", jp: "軌道殖民", brand: "OFF-WORLD",  c1: "#ffb85c", c2: "#5ce6ff" },
  { pos: [ 17.6, 18, -38], rotY: -Math.PI / 2, size: [8.4, 17], icon: "dna",    jp: "生体工学", brand: "SYNTH-BIO",  c1: "#ff48c8", c2: "#7dffa0" },
  { pos: [-15.8, -5, -24], rotY:  Math.PI / 2, size: [6.2, 12], icon: "chev",   jp: "高速輸送", brand: "SECTOR 09",  c1: "#5ce6ff", c2: "#ffb85c" },
  { pos: [ 15.8, -6, -26], rotY: -Math.PI / 2, size: [6.2, 12], icon: "eye",    jp: "ネオ東京", brand: "CYBERNET",   c1: "#ff48c8", c2: "#5ce6ff" },
  { pos: [-12.0, 26, -51.6], rotY: 0,          size: [9.0, 18], icon: "planet", jp: "電脳空間", brand: "RELAY-01",   c1: "#5ce6ff", c2: "#ff48c8" },
  { pos: [ 12.0, 24, -51.6], rotY: 0,          size: [9.0, 18], icon: "ramen",  jp: "合成茶屋", brand: "SYNTH-TEA",  c1: "#ffb85c", c2: "#ff48c8" },
  { pos: [-11.5, 22,  1.6],  rotY: Math.PI,   size: [8.0, 16], icon: "dna",    jp: "都市中枢", brand: "CITYD CORE", c1: "#7dffa0", c2: "#5ce6ff" },
  { pos: [ 11.5, 20,  1.6],  rotY: Math.PI,   size: [8.0, 16], icon: "chev",   jp: "高層連絡", brand: "SKYBRIDGE",  c1: "#ff48c8", c2: "#ffb85c" },
];
const holoBillboards = adSpecs.map((ad) => {
  const mat = new THREE.MeshBasicMaterial({
    map: makeNeonAdTex(ad),
    transparent: true, opacity: 0.92, side: THREE.DoubleSide,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(ad.size[0], ad.size[1]), mat);
  m.position.set(...ad.pos);
  m.rotation.y = ad.rotY;
  scene.add(m);
  return m;
});

/* ── 6. Flying Spinner Traffic Streams & Sweeping Searchlights ─────── */
const CAR_COUNT = 180;
const carHeadMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.95, 0.22, 0.22), new THREE.MeshBasicMaterial({ color: 0xbef5ff }), CAR_COUNT);
const carTailMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(2.6, 0.16, 0.16), new THREE.MeshBasicMaterial({ color: 0xff2c3c }), CAR_COUNT);
const cars = [];
const lanesY = [-44, -32, -20, -10, 14, 28, 46];
for (let i = 0; i < CAR_COUNT; i++) {
  cars.push({
    x: (Math.random() - 0.5) * 140,
    y: lanesY[i % lanesY.length] + (Math.random() - 0.5) * 3.5,
    z: -6 - Math.random() * 68,
    dir: i % 2 === 0 ? 1 : -1,
    speed: 7.5 + Math.random() * 14.0,
  });
}
scene.add(carHeadMesh, carTailMesh);

const searchMat = new THREE.MeshBasicMaterial({
  color: 0xbfefff, transparent: true, opacity: 0.068,
  side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
});
const searchPivot1 = new THREE.Group();
searchPivot1.position.set(-22, 6, -22);
const beam1 = new THREE.Mesh(new THREE.ConeGeometry(5.5, 82, 20, 1, true), searchMat);
beam1.position.y = 41; beam1.rotation.x = Math.PI;
searchPivot1.add(beam1);
scene.add(searchPivot1);

const searchPivot2 = new THREE.Group();
searchPivot2.position.set(24, -6, -38);
const beam2 = new THREE.Mesh(new THREE.ConeGeometry(6.2, 88, 20, 1, true), searchMat);
beam2.position.y = 44; beam2.rotation.x = Math.PI;
searchPivot2.add(beam2);
scene.add(searchPivot2);

/* ── 7. 1,600 Falling Rain Streaks Following the Player Along 48m ──── */
const RAIN_COUNT = 1600;
const rainPos = new Float32Array(RAIN_COUNT * 6);
const rainDrops = [];
for (let i = 0; i < RAIN_COUNT; i++) {
  rainDrops.push({
    x: (Math.random() - 0.5) * 28,
    y: -6 + Math.random() * 24,
    z: (Math.random() - 0.5) * 36,
    len: 0.45 + Math.random() * 0.55,
    spd: 0.8 + Math.random() * 0.5,
  });
}
const rainGeo = new THREE.BufferGeometry();
rainGeo.setAttribute("position", new THREE.BufferAttribute(rainPos, 3));
const rainMat = new THREE.LineBasicMaterial({
  color: 0x9ce2ff, transparent: true, opacity: WEATHER_MODES[weatherIdx].rainOpacity, depthWrite: false,
});
const rainLines = new THREE.LineSegments(rainGeo, rainMat);
scene.add(rainLines);

/* ── 8. Mid-Span Overlook Console (X = +1.85, Y = 1.03, Z = -24.0) ─── */
const consoleGrp = new THREE.Group();
consoleGrp.position.set(1.85, 1.03, -24.0);
consoleGrp.rotation.y = -Math.PI / 2;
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
  { key: "BEAMS",   x: -0.38, color: "#7df0ff" },
  { key: "TRAFFIC", x:  0.00, color: "#ff5a6e" },
  { key: "WEATHER", x:  0.38, color: "#ffb85c" },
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
  const pad = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 0.22), new THREE.MeshBasicMaterial({ color: s.color }));
  pad.position.set(s.x, 0.03, 0);
  consoleGrp.add(pad);
  const ro = makeSwitchCanvas(s.key, "—", s.color);
  swReadouts.push(ro);
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.17), new THREE.MeshBasicMaterial({ map: ro.tex, transparent: true }));
  plate.position.set(s.x, 0.23, 0);
  consoleGrp.add(plate);
  const hit = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.44, 0.34), new THREE.MeshBasicMaterial({ visible: false }));
  hit.position.set(s.x, 0.19, 0);
  consoleGrp.add(hit);
  const actions = [
    () => { searchIdx = (searchIdx + 1) % SEARCH_MODES.length; updateConsoleUI(); },
    () => { trafficIdx = (trafficIdx + 1) % TRAFFIC_MODES.length; updateConsoleUI(); },
    () => { weatherIdx = (weatherIdx + 1) % WEATHER_MODES.length; if (!soundOn) setSoundEnabled(true); updateConsoleUI(); },
  ];
  registerInteractable(hit, `MID-SPAN CONSOLE · ${s.key}`, actions[idx]);
});
btnWeather.addEventListener("click", () => { weatherIdx = (weatherIdx + 1) % WEATHER_MODES.length; updateConsoleUI(); });
updateConsoleUI();

/* ── 9. Replayable Activity: SIGNAL MATRIX Breach Console (North Terrace Z = -50.2) ─ */
const GRID_N = 4;
let sectorLevel = 1;
let breachedCount = 0;
let movesCount = 0;
let gridState = new Array(GRID_N * GRID_N).fill(1);
let initialGrid = [...gridState];
let sectorSolved = false;

function toggleCross(arr, r, c) {
  const pts = [[r, c], [r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]];
  for (const [rr, cc] of pts) {
    if (rr >= 0 && rr < GRID_N && cc >= 0 && cc < GRID_N) {
      arr[rr * GRID_N + cc] ^= 1;
    }
  }
}

function generateSector(level) {
  gridState.fill(1); // 1 = LOCKED (cyan), 0 = UNSTABLE (amber)
  const steps = Math.min(9, 2 + level);
  const used = new Set();
  for (let i = 0; i < steps; i++) {
    let idx = Math.floor(Math.random() * 16);
    while (used.has(idx)) idx = (idx + 1) % 16;
    used.add(idx);
    toggleCross(gridState, Math.floor(idx / GRID_N), idx % GRID_N);
  }
  if (gridState.every((v) => v === 1)) toggleCross(gridState, 1, 1);
  initialGrid = [...gridState];
  movesCount = 0;
  sectorSolved = false;
  drawMatrixCanvas();
}

const matrixCanvas = document.createElement("canvas");
matrixCanvas.width = 768; matrixCanvas.height = 640;
const mCtx = matrixCanvas.getContext("2d");
const matrixTex = new THREE.CanvasTexture(matrixCanvas);
matrixTex.colorSpace = THREE.SRGBColorSpace;

const matrixMesh = new THREE.Mesh(
  new THREE.PlaneGeometry(1.56, 1.30),
  new THREE.MeshBasicMaterial({ map: matrixTex, transparent: true, side: THREE.DoubleSide })
);
matrixMesh.position.set(0, 1.88, -50.15);
scene.add(matrixMesh);

function drawMatrixCanvas() {
  const W = 768, H = 640;
  mCtx.fillStyle = "rgba(4, 12, 20, 0.94)";
  mCtx.fillRect(0, 0, W, H);
  mCtx.strokeStyle = sectorSolved ? "#7dffa0" : "#5ce6ff";
  mCtx.lineWidth = 6;
  mCtx.strokeRect(8, 8, W - 16, H - 16);

  // Header
  mCtx.fillStyle = "rgba(92, 230, 255, 0.10)";
  mCtx.fillRect(12, 12, W - 24, 68);
  mCtx.fillStyle = sectorSolved ? "#7dffa0" : "#7df0ff";
  mCtx.font = "700 28px ui-monospace, monospace";
  mCtx.textAlign = "left";
  mCtx.fillText(`SIGNAL MATRIX // SECTOR ${String(sectorLevel).padStart(2, "0")}`, 28, 56);
  mCtx.textAlign = "right";
  mCtx.fillStyle = "#ffb85c";
  mCtx.fillText(`BREACHED: ${breachedCount}  MOVES: ${movesCount}`, W - 28, 56);

  // 4x4 Interactive Node Grid (x: 174..594, y: 104..524, cell = 105px)
  const gx = 174, gy = 104, cell = 105;
  for (let r = 0; r < GRID_N; r++) {
    for (let c = 0; c < GRID_N; c++) {
      const locked = gridState[r * GRID_N + c] === 1;
      const x = gx + c * cell + 6, y = gy + r * cell + 6, sz = cell - 12;
      mCtx.fillStyle = locked ? "rgba(74, 232, 255, 0.22)" : "rgba(255, 160, 56, 0.26)";
      mCtx.fillRect(x, y, sz, sz);
      mCtx.strokeStyle = locked ? "#5ce6ff" : "#ff9a3c";
      mCtx.lineWidth = 4;
      mCtx.strokeRect(x, y, sz, sz);
      mCtx.fillStyle = locked ? "#b8f6ff" : "#ffd296";
      mCtx.font = "700 22px ui-monospace, monospace";
      mCtx.textAlign = "center";
      mCtx.fillText(locked ? "LOCK" : "FLUX", x + sz / 2, y + sz / 2 + 8);
    }
  }

  // Footer instructions + RESET / NEXT SECTOR buttons (y: 548..614)
  mCtx.fillStyle = sectorSolved ? "#7dffa0" : "rgba(210, 236, 248, 0.80)";
  mCtx.font = "600 20px ui-monospace, monospace";
  mCtx.textAlign = "left";
  mCtx.fillText(sectorSolved ? "✓ SECTOR BREACHED — SKYLINE SYNCED" : "TAP NODE TO FLIP + NEIGHBORS · LOCK ALL CYAN", 28, 590);

  // RESET button (x: 560..648) & NEW/NEXT button (x: 656..744)
  const drawBtn = (x, label, col) => {
    mCtx.fillStyle = "rgba(255,255,255,0.06)";
    mCtx.fillRect(x, 554, 84, 52);
    mCtx.strokeStyle = col;
    mCtx.lineWidth = 3;
    mCtx.strokeRect(x, 554, 84, 52);
    mCtx.fillStyle = col;
    mCtx.font = "700 18px ui-monospace, monospace";
    mCtx.textAlign = "center";
    mCtx.fillText(label, x + 42, 586);
  };
  drawBtn(560, "RESET", "#ffb85c");
  drawBtn(656, sectorSolved ? "NEXT▸" : "NEW", "#7dffa0");
  matrixTex.needsUpdate = true;
}

function handleMatrixHit(uv) {
  const cx = uv.x * 768, cy = (1 - uv.y) * 640;
  // Footer buttons
  if (cy >= 548 && cy <= 614) {
    if (cx >= 556 && cx <= 648) {
      gridState = [...initialGrid];
      movesCount = 0;
      sectorSolved = false;
      playNodeTone(0);
      drawMatrixCanvas();
      return;
    }
    if (cx >= 652 && cx <= 748) {
      if (sectorSolved) sectorLevel++;
      generateSector(sectorLevel);
      playNodeTone(4);
      return;
    }
  }
  // 4x4 Grid
  const gx = 174, gy = 104, cell = 105;
  const col = Math.floor((cx - gx) / cell);
  const row = Math.floor((cy - gy) / cell);
  if (row >= 0 && row < GRID_N && col >= 0 && col < GRID_N) {
    if (sectorSolved) {
      sectorLevel++;
      generateSector(sectorLevel);
      playNodeTone(5);
      return;
    }
    toggleCross(gridState, row, col);
    movesCount++;
    playNodeTone(row * GRID_N + col);
    if (gridState.every((v) => v === 1)) {
      sectorSolved = true;
      breachedCount++;
      breachPulse = 1.0;
      playNocturneSwell(true);
    }
    drawMatrixCanvas();
  }
}

matrixMesh.userData.matrixInteractive = true;
interactables.push(matrixMesh);
matrixMesh.userData.interact = { label: "SIGNAL MATRIX · CLICK NODE TO BREACH", onClick: () => {} };
generateSector(1);

/* ── 10. Walkable 48m Spanning Bridge Bounds + Quick Jump ──────────── */
function clampRigToBridge() {
  const z = Math.max(-49.2, Math.min(1.5, rig.position.z));
  rig.position.z = z;
  let maxX = 1.04;
  if (z <= -21.2 && z >= -26.8) maxX = 2.32; // widened Mid-Span Overlook Bay
  else if (z <= -45.8) maxX = 2.05;          // North Relay Terrace
  else if (z > -0.75) maxX = 0.85;           // South Airlock doorway
  rig.position.x = Math.max(-maxX, Math.min(maxX, rig.position.x));
  // Soft collision around Mid-Span Console at (+1.85, -24.0)
  if (rig.position.x > 1.25 && Math.abs(rig.position.z - (-24.0)) < 0.85) {
    rig.position.x = 1.25;
  }
}

btnJump.addEventListener("click", () => {
  if (rig.position.z > -18) {
    rig.position.set(0, 0, -24.0);
    camYaw = -0.5; camPitch = -0.05;
    btnJump.textContent = "Relay ▸";
  } else if (rig.position.z > -42) {
    rig.position.set(0, 0, -47.8);
    camYaw = 0; camPitch = 0.02;
    btnJump.textContent = "◂ Airlock";
  } else {
    rig.position.set(0, 0, -2.0);
    camYaw = 0; camPitch = -0.04;
    btnJump.textContent = "Mid-Span ▸";
  }
});

/* ── Desktop & Quest VR Controls ───────────────────────────────────── */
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

function pickDesktopHit(cx, cy) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((cx - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((cy - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(interactables, false);
  return hits.length > 0 ? hits[0] : null;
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
  const hit = pickDesktopHit(e.clientX, e.clientY);
  if (hit && hit.object.userData.interact) {
    hoverTipEl.textContent = hit.object.userData.interact.label;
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
    const hit = pickDesktopHit(e.clientX, e.clientY);
    if (hit) {
      if (hit.object.userData.matrixInteractive && hit.uv) handleMatrixHit(hit.uv);
      else if (hit.object.userData.interact) hit.object.userData.interact.onClick();
    }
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
    if (hits.length > 0) {
      const h = hits[0];
      if (h.object.userData.matrixInteractive && h.uv) handleMatrixHit(h.uv);
      else if (h.object.userData.interact) h.object.userData.interact.onClick();
    }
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
        const speed = (keys.has("shift") ? 6.4 : 3.4) * dt;
        rig.position.x += ((-Math.sin(camYaw) * f + Math.cos(camYaw) * s) / len) * speed;
        rig.position.z += ((-Math.cos(camYaw) * f - Math.sin(camYaw) * s) / len) * speed;
        clampRigToBridge();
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
          clampRigToBridge();
        } else if (src.handedness === "right" && ax !== 0) {
          rig.rotation.y -= ax * 1.65 * dt;
        }
      }
    }
  }

  const wMode = WEATHER_MODES[weatherIdx];
  if (wMode.thunder && t >= nextLightningT) {
    lightningFlash = 1.0;
    nextLightningT = t + 6.5 + Math.random() * 9.0;
    setTimeout(playThunderRumble, 650);
  }
  lightningFlash *= Math.pow(0.015, dt);
  breachPulse *= Math.pow(0.18, dt);

  if (soundOn && audioCtx && t >= nextPadTime) {
    playNocturneSwell(false);
    nextPadTime = t + 8.5 + Math.random() * 5.0;
  }

  const flashTot = Math.min(1.2, lightningFlash + breachPulse * 0.45);
  bridgeUniforms.uTime.value = t;
  bridgeUniforms.uFlash.value = flashTot;
  towerUniforms.uTime.value = t;
  towerUniforms.uFlash.value = flashTot;
  cityFloorUniforms.uTime.value = t;
  cityFloorUniforms.uFlash.value = flashTot;
  scene.background.copy(BASE_FOG).addScalar(flashTot * 0.12);
  fog.color.copy(scene.background);

  // Moving glass elevators on flanking towers
  for (const ev of elevators) {
    const mid = (ev.minY + ev.maxY) * 0.5;
    const amp = (ev.maxY - ev.minY) * 0.5;
    ev.mesh.position.y = mid + Math.sin(t * (ev.spd / amp) + ev.phase) * amp;
  }

  // Flying spinner traffic streams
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
  searchMat.opacity = 0.068 + breachPulse * 0.09;
  if (sMode === "SWEEP") {
    searchPivot1.rotation.set(0.32 + Math.sin(t * 0.28) * 0.25, 0, -0.78 + Math.cos(t * 0.22) * 0.35);
    searchPivot2.rotation.set(-0.22 + Math.cos(t * 0.24) * 0.28, 0, 0.85 + Math.sin(t * 0.19) * 0.32);
  } else if (sMode === "LOCK") {
    searchPivot1.rotation.set(0.18, 0, -1.02);
    searchPivot2.rotation.set(0.10, 0, 1.08);
  }

  holoBillboards.forEach((b, i) => { b.material.opacity = Math.min(1.0, 0.86 + 0.10 * Math.sin(t * (2.0 + i * 0.6)) + breachPulse * 0.2); });
  beaconMat.color.setHex(Math.sin(t * 3.1) > 0.2 ? 0xff2838 : 0x26060a);

  // Keep rain curtain centered around the player along the 48m bridge
  rainLines.position.z = rig.position.z;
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

/* ── Boot: Load Forma→Cycles Baked 48m Skybridge Mesh & Lightmap ───── */
Promise.all([
  fetch("../skybridge/assets/skybridge.json?v=2").then((r) => r.json()),
  fetch("../skybridge/assets/skybridge.bin?v=2").then((r) => r.arrayBuffer()),
  new Promise((resolve, reject) => {
    new THREE.TextureLoader().load(
      "../skybridge/assets/skybridge_lightmap.jpg?v=2",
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
