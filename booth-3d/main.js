// 3D / WebXR Listening Booth — cozy rain-streaked cyberpunk booth with spinning
// 3D vinyl turntable, glowing vacuum-tube amp, magenta neon bar, CRT visualizer,
// green-phosphor terminal (HTML reader overlay on Desktop, crisp 3D floating
// phosphor reader panel in Quest VR), and live YouTube vinyl playback.
import * as THREE from "../daemon-core/vendor/three.module.js";
import { VRButton } from "../daemon-core/vendor/VRButton.js";

const POST_URL = "https://expectfun.github.io/longplay/cybersound/";
const QUEUE = [
  { id: "jKCdNnAEpJY", title: "Vangelis — Blade Runner (Main Theme)", color: "#7df0ff" },
  { id: "Uf7Pn8GB_jI", title: "Kenji Kawai — Ghost in the Shell", color: "#7df0ff" },
  { id: "u_DZmgArjqU", title: "Kraftwerk — The Robots", color: "#ffc56d" },
  { id: "BEop9nuTSrg", title: "Tubeway Army — Are 'Friends' Electric?", color: "#ffc56d" },
  { id: "AGHMS_zh0zM", title: "Nitzer Ebb — Join in the Chant", color: "#ff5a5a" },
  { id: "RWjBPIbJMzY", title: "Front Line Assembly — Mindphaser", color: "#ff5a5a" },
  { id: "lx2fZU5USus", title: "Billy Idol — Shock to the System", color: "#ff9a3c" },
  { id: "dxPnsdMfG_0", title: "Billy Idol — Heroin", color: "#ff9a3c" },
  { id: "1lTseaEvDSQ", title: "FSOL — Dead Cities", color: "#9bff6a" },
  { id: "8z0xT8GvK3g", title: "FSOL — My Kingdom", color: "#9bff6a" },
  { id: "s7FxVSDLonY", title: "Deltron 3030 — Live on KEXP", color: "#b18cff" },
  { id: "F9L4q-0Pi4E", title: "2814 — Birth of a New Day", color: "#ff4fd8" },
  { id: "er416Ad3R1g", title: "Carpenter Brut — Turbo Killer", color: "#ff4fd8" },
  { id: "NKAtp6qMlSs", title: "Brian Eno — Reflection", color: "#4fffd2" },
  { id: "LVbZN2WN9pI", title: "Горы — Мясные машины", color: "#4fffd2" },
  { id: "XQVRQJjFDvc", title: "Claudia — Mean", color: "#ffffff" },
];

// Hold the city background music silent while inside the soundproof booth
try {
  const api = window.parent !== window ? window.parent.__CITY_AUDIO_API__ : null;
  if (api && api.hold) api.hold(true);
  addEventListener("pagehide", () => { try { api?.hold(false); } catch (_) {} });
} catch (_) {}

const statusEl = document.getElementById("status");
const tipEl = document.getElementById("hover-tip");
const nowLabel = document.getElementById("nowLabel");
const readerEl = document.getElementById("reader");
const articleMount = document.getElementById("articleMount");
const feedSlot = document.getElementById("feedSlot");
const ytHost = document.getElementById("ytHost");
const trackListEl = document.getElementById("trackList");

// ---------- YouTube Vinyl Audio / Video Player ----------
let ytPlayer = null;
let ytReady = false;
let pendingTrack = -1;
let currentTrack = -1;
let isPlaying = false;

window.onYouTubeIframeAPIReady = () => {
  ytPlayer = new window.YT.Player("ytMount", {
    width: "320",
    height: "180",
    playerVars: { rel: 0, modestbranding: 1, playsinline: 1 },
    events: {
      onReady: () => {
        ytReady = true;
        if (pendingTrack >= 0) loadTrack(pendingTrack);
      },
      onStateChange: (e) => {
        if (e.data === 1) setPlayingState(true);
        else if (e.data === 2) setPlayingState(false);
        else if (e.data === 0) nextTrack();
      },
    },
  });
};
{
  const s = document.createElement("script");
  s.src = "https://www.youtube.com/iframe_api";
  document.head.append(s);
}

const trackBtns = [];
QUEUE.forEach((tr, idx) => {
  const li = document.createElement("li");
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = `${String(idx + 1).padStart(2, "0")} · ${tr.title}`;
  b.onclick = () => loadTrack(idx);
  li.append(b);
  trackListEl.append(li);
  trackBtns.push(b);
});

function setPlayingState(on) {
  isPlaying = on;
  const sym = on ? "⏸" : "▶";
  document.getElementById("btnPlay").textContent = sym;
  document.getElementById("rPlay").textContent = `[${sym}]`;
  drawVRReader();
}

function loadTrack(idx) {
  currentTrack = ((idx % QUEUE.length) + QUEUE.length) % QUEUE.length;
  const tr = QUEUE[currentTrack];
  nowLabel.textContent = tr.title;
  vinylLabelMat.color.set(tr.color);
  trackBtns.forEach((b, i) => b.classList.toggle("active", i === currentTrack));
  if (ytReady && ytPlayer) {
    ytPlayer.loadVideoById(tr.id);
    setPlayingState(true);
  } else {
    pendingTrack = currentTrack;
    setPlayingState(true);
  }
  drawSmallTermScreen();
  drawVRReader();
}

function togglePlay() {
  if (currentTrack < 0) { loadTrack(0); return; }
  if (!ytReady || !ytPlayer) return;
  if (isPlaying) { ytPlayer.pauseVideo(); setPlayingState(false); }
  else { ytPlayer.playVideo(); setPlayingState(true); }
}
function nextTrack() { loadTrack(currentTrack < 0 ? 0 : currentTrack + 1); }
function prevTrack() { loadTrack(currentTrack < 0 ? 0 : currentTrack - 1); }

// ---------- Load Real Blog Post for Both Desktop HTML Overlay & VR 3D Reader ----------
let postLines = [
  "Как звучит киберпанк?",
  "",
  "Загрузка текста /longplay/cybersound…",
];

function wrapTextLines(text, maxChars) {
  const out = [];
  for (const para of text.split(/\n+/)) {
    const clean = para.trim();
    if (!clean) { out.push(""); continue; }
    const words = clean.split(/\s+/);
    let line = "";
    for (const w of words) {
      if (line.length + w.length + 1 > maxChars) {
        if (line) out.push(line);
        line = w;
      } else {
        line = line ? line + " " + w : w;
      }
    }
    if (line) out.push(line);
    out.push("");
  }
  return out;
}

fetch(POST_URL)
  .then((r) => r.text())
  .then((html) => {
    const doc = new DOMParser().parseFromString(html, "text/html");
    const root = doc.querySelector("article") || doc.querySelector("main") || doc.body;
    // Populate crisp Desktop HTML reader
    const nodes = root.querySelectorAll("h2, p, blockquote, li");
    const frag = document.createDocumentFragment();
    const plainChunks = ["КАК ЗВУЧИТ КИБЕРПАНК?", "longplay://cybersound", ""];
    nodes.forEach((n) => {
      const txt = n.textContent.trim();
      if (!txt) return;
      const el = document.createElement(n.tagName === "H2" ? "h2" : n.tagName === "BLOCKQUOTE" ? "blockquote" : "p");
      el.textContent = txt;
      frag.append(el);
      if (n.tagName === "H2") plainChunks.push("", "══ " + txt.toUpperCase() + " ══", "");
      else plainChunks.push(txt);
    });
    articleMount.innerHTML = "";
    articleMount.append(frag);
    postLines = wrapTextLines(plainChunks.join("\n"), 58);
    drawVRReader();
  })
  .catch(() => {
    articleMount.innerHTML = `<p>Could not fetch ${POST_URL} directly. <a href="${POST_URL}" target="_blank" rel="noopener">Open original ↗</a></p>`;
    postLines = wrapTextLines("КАК ЗВУЧИТ КИБЕРПАНК?\n\nCould not fetch post text (offline/CORS).", 58);
    drawVRReader();
  });

// ---------- Three.js 3D Listening Booth Scene ----------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.AgXToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType("local");
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x050a0f);
scene.fog = new THREE.FogExp2(0x050a0f, 0.08);

const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.05, 60);
const rig = new THREE.Group();
// Seated inside the booth facing the wooden desk (-Z)
rig.position.set(0.0, 1.24, 0.92);
rig.add(camera);
scene.add(rig);

// Cozy cyberpunk booth lighting (magenta neon bar + warm tube amp + cyan CRT + green terminal)
scene.add(new THREE.AmbientLight(0x1e2c36, 0.85));
const neonLight = new THREE.PointLight(0xff4fd8, 5.5, 6.5, 1.6);
neonLight.position.set(0.0, 1.85, -0.78);
scene.add(neonLight);
const ampLight = new THREE.PointLight(0xff9c3c, 2.8, 3.2, 1.8);
ampLight.position.set(-0.85, 0.96, -0.58);
scene.add(ampLight);
const termLight = new THREE.PointLight(0x7dffa0, 2.2, 2.8, 1.8);
termLight.position.set(0.65, 1.05, -0.45);
scene.add(termLight);
const doorWarmLight = new THREE.PointLight(0xffa450, 3.2, 6, 1.5);
doorWarmLight.position.set(-2.1, 1.7, 0.0);
scene.add(doorWarmLight);

// Materials
const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x2b1d14, roughness: 0.65, metalness: 0.05 });
const deskWoodMat = new THREE.MeshStandardMaterial({ color: 0x3f2a1d, roughness: 0.52, metalness: 0.06 });
const foamMat = new THREE.MeshStandardMaterial({ color: 0x181c22, roughness: 0.92, metalness: 0.04 });
const metalMat = new THREE.MeshStandardMaterial({ color: 0x242a30, roughness: 0.35, metalness: 0.72 });
const beigePlasticMat = new THREE.MeshStandardMaterial({ color: 0x9aa094, roughness: 0.55, metalness: 0.08 });
const vinylMat = new THREE.MeshStandardMaterial({ color: 0x0a0b0e, roughness: 0.22, metalness: 0.35 });
const vinylLabelMat = new THREE.MeshBasicMaterial({ color: 0xff4fd8 });

// Booth Room Shell (3.2m W x 2.55m H x 2.8m D)
const floor = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.0), new THREE.MeshStandardMaterial({ color: 0x121519, roughness: 0.75 }));
floor.rotation.x = -Math.PI / 2;
scene.add(floor);

const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.0), foamMat);
ceiling.rotation.x = Math.PI / 2;
ceiling.position.y = 2.55;
scene.add(ceiling);

const backWall = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.6), new THREE.MeshStandardMaterial({ color: 0x1a1e24, roughness: 0.85 }));
backWall.position.set(0, 1.3, -1.12);
scene.add(backWall);

// Acoustic foam slats behind the TV
for (let i = 0; i < 9; i++) {
  const slat = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.04, 0.05), foamMat);
  slat.position.set(0.0, 1.25 + i * 0.065, -1.08);
  scene.add(slat);
}

// Iconic Magenta Neon Tube above the acoustic panel
const neonTube = new THREE.Mesh(
  new THREE.CylinderGeometry(0.022, 0.022, 0.92, 16),
  new THREE.MeshBasicMaterial({ color: 0xff66e0 }),
);
neonTube.rotation.z = Math.PI / 2;
neonTube.position.set(0.0, 1.9, -1.04);
scene.add(neonTube);

// Left Glass Door + Warm Hallway Backdrop (clickable -> upstairs.html)
const interactives = [];
const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.35, 1.35), darkWoodMat);
doorFrame.position.set(-1.62, 1.18, 0.05);
scene.add(doorFrame);
const doorGlass = new THREE.Mesh(
  new THREE.PlaneGeometry(1.15, 2.05),
  new THREE.MeshBasicMaterial({ color: 0x8a5628, transparent: true, opacity: 0.28, side: THREE.DoubleSide }),
);
doorGlass.rotation.y = Math.PI / 2;
doorGlass.position.set(-1.56, 1.2, 0.05);
doorGlass.userData = { action: "exit", label: "Exit Booth → Library" };
scene.add(doorGlass);
interactives.push(doorGlass);

// Right Rain-Streaked Glass Window overlooking the dim cyberpunk library
const rainCanvas = document.createElement("canvas");
rainCanvas.width = 256;
rainCanvas.height = 512;
const rainCtx = rainCanvas.getContext("2d");
const rainTex = new THREE.CanvasTexture(rainCanvas);
rainTex.wrapS = rainTex.wrapT = THREE.RepeatWrapping;
const rainDrops = Array.from({ length: 46 }, () => ({
  x: Math.random() * 256,
  y: Math.random() * 512,
  len: 18 + Math.random() * 55,
  spd: 55 + Math.random() * 110,
}));
function updateRain(dt) {
  rainCtx.fillStyle = "rgba(8, 24, 30, 0.35)";
  rainCtx.fillRect(0, 0, 256, 512);
  rainCtx.strokeStyle = "rgba(140, 232, 242, 0.55)";
  rainCtx.lineWidth = 2;
  for (const d of rainDrops) {
    d.y = (d.y + d.spd * dt) % 512;
    rainCtx.beginPath();
    rainCtx.moveTo(d.x, d.y);
    rainCtx.lineTo(d.x, d.y + d.len);
    rainCtx.stroke();
  }
  rainTex.needsUpdate = true;
}
const rightWindow = new THREE.Mesh(
  new THREE.PlaneGeometry(2.3, 2.4),
  new THREE.MeshBasicMaterial({ map: rainTex, transparent: true, opacity: 0.72, side: THREE.DoubleSide }),
);
rightWindow.rotation.y = -Math.PI / 2;
rightWindow.position.set(1.6, 1.25, -0.05);
scene.add(rightWindow);

// Warm Wooden Desk + Cabinets
const deskTop = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.065, 0.92), deskWoodMat);
deskTop.position.set(0.0, 0.78, -0.62);
scene.add(deskTop);
for (const dx of [-0.95, 0.95]) {
  const cab = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.74, 0.8), metalMat);
  cab.position.set(dx, 0.37, -0.62);
  scene.add(cab);
}

// Wooden Shelf + Crates of Vinyl Records above the desk
const shelf = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.04, 0.42), darkWoodMat);
shelf.position.set(0.0, 2.02, -0.92);
scene.add(shelf);
const sleeveColors = [0xff4fd8, 0x7df0ff, 0xffc56d, 0xff5a5a, 0x9bff6a, 0xb18cff, 0x4fffd2];
function addCrate(x, y, z) {
  const cg = new THREE.Group();
  cg.position.set(x, y, z);
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.36, 0.36), darkWoodMat);
  cg.add(box);
  for (let i = 0; i < 8; i++) {
    const rec = new THREE.Mesh(
      new THREE.BoxGeometry(0.022, 0.32, 0.32),
      new THREE.MeshStandardMaterial({ color: sleeveColors[(i + Math.abs(Math.round(x * 10))) % sleeveColors.length], roughness: 0.6 }),
    );
    rec.position.set(-0.16 + i * 0.045, 0.02, 0.03);
    rec.rotation.z = (i % 3 - 1) * 0.06;
    cg.add(rec);
  }
  scene.add(cg);
}
addCrate(-0.82, 2.22, -0.9);
addCrate(-0.28, 2.22, -0.9);
addCrate(0.28, 2.22, -0.9);
addCrate(0.82, 2.22, -0.9);
addCrate(-0.92, 1.56, -0.9);
addCrate(0.92, 1.56, -0.9);

// ---------- Hero Prop 1: Glowing Vacuum-Tube Amp (left of turntable) ----------
const ampGroup = new THREE.Group();
ampGroup.position.set(-0.92, 0.815, -0.62);
ampGroup.add(new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.24), metalMat));
const vuMeters = [];
for (const vx of [-0.07, 0.07]) {
  const vu = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.055), new THREE.MeshBasicMaterial({ color: 0xffb858 }));
  vu.position.set(vx, 0.01, 0.122);
  ampGroup.add(vu);
  vuMeters.push(vu);
}
for (let t = 0; t < 4; t++) {
  const tube = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.018, 0.075, 10),
    new THREE.MeshBasicMaterial({ color: 0xff8c28 }),
  );
  tube.position.set(-0.09 + t * 0.06, 0.105, -0.02);
  ampGroup.add(tube);
}
scene.add(ampGroup);

// ---------- Hero Prop 2: Spinning 3D Vinyl Turntable ----------
const deckGroup = new THREE.Group();
deckGroup.position.set(-0.36, 0.815, -0.46);
const deckBase = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.075, 0.42), metalMat);
deckBase.position.y = 0.0375;
deckBase.userData = { action: "play", label: "Turntable — Play / Pause" };
deckGroup.add(deckBase);
interactives.push(deckBase);

const platter = new THREE.Group();
platter.position.set(-0.04, 0.085, 0);
const vinylDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.165, 0.012, 36), vinylMat);
const vinylLabel = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.015, 24), vinylLabelMat);
const vinylGlint = new THREE.Mesh(
  new THREE.BoxGeometry(0.15, 0.016, 0.012),
  new THREE.MeshBasicMaterial({ color: 0x3b4852 }),
);
vinylGlint.position.x = 0.06;
platter.add(vinylDisc, vinylLabel, vinylGlint);
deckGroup.add(platter);

const toneArmPivot = new THREE.Group();
toneArmPivot.position.set(0.2, 0.11, -0.14);
const toneArm = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.25, 8), new THREE.MeshStandardMaterial({ color: 0xc8d0d6, metalness: 0.85, roughness: 0.2 }));
toneArm.rotation.x = Math.PI / 2;
toneArm.position.z = 0.12;
toneArmPivot.add(toneArm);
deckGroup.add(toneArmPivot);
scene.add(deckGroup);

// ---------- Hero Prop 3: Retro CRT Television (live cyan phosphor visualizer) ----------
const tvGroup = new THREE.Group();
tvGroup.position.set(0.04, 1.07, -0.82);
tvGroup.add(new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.52, 0.46), metalMat));

const crtCanvas = document.createElement("canvas");
crtCanvas.width = 512;
crtCanvas.height = 384;
const crtCtx = crtCanvas.getContext("2d");
const crtTex = new THREE.CanvasTexture(crtCanvas);
crtTex.colorSpace = THREE.SRGBColorSpace;
const crtMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.4), new THREE.MeshBasicMaterial({ map: crtTex }));
crtMesh.position.z = 0.235;
crtMesh.userData = { action: "next", label: "CRT — Next Record" };
tvGroup.add(crtMesh);
interactives.push(crtMesh);
scene.add(tvGroup);

function drawCRTVisualizer(t) {
  const c = crtCtx;
  c.fillStyle = "#040d14";
  c.fillRect(0, 0, 512, 384);
  // Subtle cyan phosphor wave
  c.strokeStyle = isPlaying ? "#7df0ff" : "rgba(125, 240, 255, 0.35)";
  c.lineWidth = 4;
  c.beginPath();
  for (let x = 0; x <= 512; x += 6) {
    const amp = isPlaying ? 58 + 26 * Math.sin(t * 3.2) : 6;
    const y = 192 + Math.sin(x * 0.032 + t * 6.5) * amp * Math.sin((x / 512) * Math.PI)
      + (isPlaying ? Math.sin(x * 0.085 - t * 11) * 18 : 0);
    if (x === 0) c.moveTo(x, y);
    else c.lineTo(x, y);
  }
  c.stroke();
  c.fillStyle = "rgba(125, 240, 255, 0.85)";
  c.font = "600 18px monospace";
  c.textAlign = "center";
  const label = currentTrack >= 0 ? QUEUE[currentTrack].title : "-- NO SIGNAL · CLICK TURNTABLE --";
  c.fillText(label.slice(0, 38), 256, 344);
  crtTex.needsUpdate = true;
}

// ---------- Hero Prop 4: Green-Phosphor Computer Terminal + Keyboard ----------
const termGroup = new THREE.Group();
termGroup.position.set(0.68, 0.815, -0.52);
termGroup.rotation.y = -0.22;
const termBodyMesh = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.42, 0.38), beigePlasticMat);
termBodyMesh.position.y = 0.22;
termGroup.add(termBodyMesh);

const smallTermCanvas = document.createElement("canvas");
smallTermCanvas.width = 512;
smallTermCanvas.height = 384;
const stCtx = smallTermCanvas.getContext("2d");
const smallTermTex = new THREE.CanvasTexture(smallTermCanvas);
smallTermTex.colorSpace = THREE.SRGBColorSpace;
const smallTermScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.26), new THREE.MeshBasicMaterial({ map: smallTermTex }));
smallTermScreen.position.set(0, 0.24, 0.194);
smallTermScreen.userData = { action: "read", label: "Terminal — Read Post" };
termGroup.add(smallTermScreen);
interactives.push(smallTermScreen);

const keyboard = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.04, 0.18), beigePlasticMat);
keyboard.position.set(0, 0.02, 0.3);
keyboard.rotation.x = 0.08;
termGroup.add(keyboard);
scene.add(termGroup);

function drawSmallTermScreen() {
  const c = stCtx;
  c.fillStyle = "#031a0d";
  c.fillRect(0, 0, 512, 384);
  c.strokeStyle = "rgba(125, 255, 160, 0.4)";
  c.lineWidth = 4;
  c.strokeRect(10, 10, 492, 364);
  c.fillStyle = "#7dffa0";
  c.font = "600 24px monospace";
  c.fillText("LONGPLAY://CYBERSOUND", 28, 58);
  c.font = "600 34px monospace";
  c.fillText("Как звучит", 28, 128);
  c.fillText("киберпанк?", 28, 174);
  c.font = "400 20px monospace";
  c.fillStyle = "rgba(125, 255, 160, 0.75)";
  const tr = currentTrack >= 0 ? QUEUE[currentTrack].title.slice(0, 26) : "16 RECORDS · READY";
  c.fillText("> " + tr, 28, 248);
  c.fillStyle = "#7dffa0";
  c.font = "600 28px monospace";
  c.fillText("[ CLICK TO READ ▸ ]", 28, 330);
  smallTermTex.needsUpdate = true;
}
drawSmallTermScreen();

// ---------- High-Res Floating 3D Phosphor Reader Panel (for Immersive Quest VR!) ----------
const VR_W = 1400;
const VR_H = 1020;
const vrReaderCanvas = document.createElement("canvas");
vrReaderCanvas.width = VR_W;
vrReaderCanvas.height = VR_H;
const vrRCtx = vrReaderCanvas.getContext("2d");
const vrReaderTex = new THREE.CanvasTexture(vrReaderCanvas);
vrReaderTex.colorSpace = THREE.SRGBColorSpace;
const vrReaderMesh = new THREE.Mesh(
  new THREE.PlaneGeometry(1.42, 1.04),
  new THREE.MeshBasicMaterial({ map: vrReaderTex, side: THREE.DoubleSide }),
);
vrReaderMesh.position.set(0, 1.32, -0.18);
vrReaderMesh.visible = false;
scene.add(vrReaderMesh);

let vrReaderOpen = false;
let vrScrollLine = 0;
let vrReaderHover = null;
const VR_BAR_BTNS = [
  { id: "prev", x: 30, y: 930, w: 150, h: 64, label: "[ ⏮ PREV ]" },
  { id: "play", x: 196, y: 930, w: 170, h: 64, label: "[ ▶ PLAY ]" },
  { id: "next", x: 382, y: 930, w: 150, h: 64, label: "[ ⏭ NEXT ]" },
  { id: "close", x: 1150, y: 930, w: 220, h: 64, label: "[ CLOSE ✕ ]" },
];

function drawVRReader() {
  const c = vrRCtx;
  c.fillStyle = "#02160b";
  c.fillRect(0, 0, VR_W, VR_H);
  c.strokeStyle = "rgba(125, 255, 160, 0.55)";
  c.lineWidth = 4;
  c.strokeRect(8, 8, VR_W - 16, VR_H - 16);

  // Header
  c.fillStyle = "rgba(125, 255, 160, 0.72)";
  c.font = "600 24px monospace";
  c.textAlign = "left";
  c.fillText("LONGPLAY://CYBERSOUND  ·  R-STICK SCROLL", 32, 46);
  c.strokeStyle = "rgba(125, 255, 160, 0.25)";
  c.beginPath();
  c.moveTo(24, 66);
  c.lineTo(VR_W - 24, 66);
  c.stroke();

  // Body text (crisp large monospace for effortless VR reading!)
  c.font = "400 30px monospace";
  const lineH = 42;
  const maxVisible = 19;
  const start = Math.max(0, Math.min(Math.floor(vrScrollLine), Math.max(0, postLines.length - maxVisible)));
  for (let i = 0; i < maxVisible && start + i < postLines.length; i++) {
    const ln = postLines[start + i];
    c.fillStyle = ln.startsWith("══") || i + start === 0 ? "#c8ffd6" : "#7dffa0";
    c.fillText(ln, 38, 114 + i * lineH);
  }

  // Footer track info & clickable VR buttons
  c.strokeStyle = "rgba(125, 255, 160, 0.25)";
  c.beginPath();
  c.moveTo(24, 912);
  c.lineTo(VR_W - 24, 912);
  c.stroke();

  c.fillStyle = "rgba(125, 255, 160, 0.8)";
  c.font = "400 24px monospace";
  const nowTxt = currentTrack >= 0 ? QUEUE[currentTrack].title.slice(0, 34) : "No record playing";
  c.fillText("♪ " + nowTxt, 560, 970);

  for (const b of VR_BAR_BTNS) {
    const hov = vrReaderHover === b.id;
    c.fillStyle = hov ? "#7dffa0" : "rgba(125, 255, 160, 0.12)";
    c.strokeStyle = "#7dffa0";
    c.lineWidth = 2;
    c.fillRect(b.x, b.y, b.w, b.h);
    c.strokeRect(b.x, b.y, b.w, b.h);
    c.fillStyle = hov ? "#02160b" : "#7dffa0";
    c.font = "600 24px monospace";
    c.textAlign = "center";
    const lbl = b.id === "play" ? (isPlaying ? "[ ⏸ PAUSE ]" : "[ ▶ PLAY ]") : b.label;
    c.fillText(lbl, b.x + b.w / 2, b.y + 40);
  }
  c.textAlign = "left";
  vrReaderTex.needsUpdate = true;
}

// ---------- Desktop HTML Reader Overlay ----------
let desktopReaderOpen = false;
function openReader() {
  if (renderer.xr.isPresenting) {
    vrReaderOpen = true;
    vrReaderMesh.visible = true;
    drawVRReader();
    return;
  }
  desktopReaderOpen = true;
  readerEl.hidden = false;
  document.body.classList.add("reader-open");
  feedSlot.append(ytHost);
}
function closeReader() {
  desktopReaderOpen = false;
  readerEl.hidden = true;
  document.body.classList.remove("reader-open");
  document.body.append(ytHost);
}

// HUD & Reader buttons
document.getElementById("btnPlay").onclick = togglePlay;
document.getElementById("btnPrev").onclick = prevTrack;
document.getElementById("btnNext").onclick = nextTrack;
document.getElementById("btnRead").onclick = openReader;
document.getElementById("rPlay").onclick = togglePlay;
document.getElementById("rPrev").onclick = prevTrack;
document.getElementById("rNext").onclick = nextTrack;
document.getElementById("readerClose").onclick = closeReader;

addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === "Escape" && desktopReaderOpen) closeReader();
  else if (e.key.toLowerCase() === "r" && !desktopReaderOpen) openReader();
  else if (e.key === " " && !desktopReaderOpen) { togglePlay(); e.preventDefault(); }
});

// ---------- Desktop Look + Raycast Clicks ----------
let yaw = 0, pitch = -0.05;
let drag = null, dragMoved = false;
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
  yaw = THREE.MathUtils.clamp(yaw + dx * 0.004, -1.45, 1.45);
  pitch = THREE.MathUtils.clamp(pitch + dy * 0.004, -0.75, 0.75);
  drag = { x: e.clientX, y: e.clientY };
});
renderer.domElement.addEventListener("pointerup", (e) => {
  if (!dragMoved && !desktopReaderOpen) {
    mouseNdc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    raycaster.setFromCamera(mouseNdc, camera);
    const hits = raycaster.intersectObjects(interactives, false);
    if (hits.length > 0) runAction(hits[0].object.userData.action);
  }
  drag = null;
});

function runAction(action) {
  if (action === "play") togglePlay();
  else if (action === "next") nextTrack();
  else if (action === "read") openReader();
  else if (action === "exit") window.location.href = "upstairs.html";
}

// ---------- WebXR VR Laser + Controls ----------
const vrRayPositions = new Float32Array(6);
const vrRayGeo = new THREE.BufferGeometry();
vrRayGeo.setAttribute("position", new THREE.BufferAttribute(vrRayPositions, 3));
const vrRayLine = new THREE.Line(vrRayGeo, new THREE.LineBasicMaterial({ color: 0x7dffa0, transparent: true, opacity: 0.65 }));
vrRayLine.frustumCulled = false;
vrRayLine.visible = false;
scene.add(vrRayLine);

const vrHands = { left: null, right: null };
if (navigator.xr?.isSessionSupported) {
  navigator.xr.isSessionSupported("immersive-vr").then((ok) => {
    if (!ok) return;
    const btn = VRButton.createButton(renderer);
    btn.id = "vr";
    document.getElementById("vrslot").append(btn);
  }).catch(() => {});
}
renderer.xr.addEventListener("sessionstart", () => {
  closeReader();
  vrReaderOpen = false;
  vrReaderMesh.visible = false;
});
renderer.xr.addEventListener("sessionend", () => {
  vrHands.left = vrHands.right = null;
  vrRayLine.visible = false;
  vrReaderMesh.visible = false;
});

let vrHoveredAction = null;
for (let i = 0; i < 2; i++) {
  const ctrl = renderer.xr.getController(i);
  ctrl.addEventListener("connected", (e) => {
    const h = e.data?.handedness;
    if (h === "left" || h === "right") vrHands[h] = ctrl;
  });
  ctrl.addEventListener("disconnected", () => {
    if (vrHands.left === ctrl) vrHands.left = null;
    if (vrHands.right === ctrl) vrHands.right = null;
  });
  ctrl.addEventListener("select", () => {
    if (vrHands.left === ctrl) return;
    if (vrReaderOpen && vrReaderHover) {
      if (vrReaderHover === "prev") prevTrack();
      else if (vrReaderHover === "play") togglePlay();
      else if (vrReaderHover === "next") nextTrack();
      else if (vrReaderHover === "close") { vrReaderOpen = false; vrReaderMesh.visible = false; }
      return;
    }
    if (vrHoveredAction) runAction(vrHoveredAction);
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

// ---------- Loop ----------
const timer = new THREE.Timer();
const Y = new THREE.Vector3(0, 1, 0);
const X = new THREE.Vector3(1, 0, 0);
const qYaw = new THREE.Quaternion();
const qPitch = new THREE.Quaternion();
const _ro = new THREE.Vector3();
const _rd = new THREE.Vector3();
const _rq = new THREE.Quaternion();
let elapsed = 0;

renderer.setAnimationLoop(() => {
  timer.update();
  const dt = Math.min(timer.getDelta(), 0.05);
  elapsed += dt;
  const inVR = renderer.xr.isPresenting;

  updateRain(dt);
  drawCRTVisualizer(elapsed);

  // Spin vinyl & swing tonearm onto record while playing
  if (isPlaying) platter.rotation.y -= dt * 3.4;
  const targetArm = isPlaying ? -0.34 : 0.05;
  toneArmPivot.rotation.y += (targetArm - toneArmPivot.rotation.y) * (1 - Math.exp(-6 * dt));

  // Warm vacuum-tube VU meter pulse
  vuMeters.forEach((vu, idx) => {
    const b = isPlaying ? 0.85 + 0.35 * Math.sin(elapsed * (9 + idx * 3.7)) : 0.55;
    vu.material.color.setRGB(1.0 * b, 0.72 * b, 0.34 * b);
  });

  if (!inVR) {
    qYaw.setFromAxisAngle(Y, yaw);
    qPitch.setFromAxisAngle(X, pitch);
    camera.quaternion.copy(qYaw).multiply(qPitch);
    vrRayLine.visible = false;

    if (!drag && !desktopReaderOpen) {
      raycaster.setFromCamera(mouseNdc, camera);
      const hits = raycaster.intersectObjects(interactives, false);
      if (hits.length > 0) {
        tipEl.textContent = hits[0].object.userData.label;
        tipEl.classList.add("show");
        renderer.domElement.classList.add("hover-hit");
      } else {
        tipEl.classList.remove("show");
        renderer.domElement.classList.remove("hover-hit");
      }
    } else {
      tipEl.classList.remove("show");
    }
  } else {
    // VR right-stick scroll for the 3D phosphor reader panel
    const session = renderer.xr.getSession();
    if (session && vrReaderOpen) {
      for (const src of session.inputSources) {
        if (src.handedness === "right" && src.gamepad) {
          const ay = src.gamepad.axes.length >= 4 ? src.gamepad.axes[3] : src.gamepad.axes[1] || 0;
          if (Math.abs(ay) > 0.15) {
            vrScrollLine = Math.max(0, Math.min(Math.max(0, postLines.length - 19), vrScrollLine + ay * dt * 14));
            drawVRReader();
          }
        }
      }
    }

    // VR right-hand laser raycast
    vrHoveredAction = null;
    let newBtnHover = null;
    if (vrHands.right) {
      vrHands.right.getWorldPosition(_ro);
      vrHands.right.getWorldQuaternion(_rq);
      _rd.set(0, 0, -1).applyQuaternion(_rq).normalize();
      raycaster.set(_ro, _rd);
      let len = 2.6;
      if (vrReaderOpen) {
        const hits = raycaster.intersectObject(vrReaderMesh, false);
        if (hits.length > 0 && hits[0].uv) {
          len = hits[0].distance;
          const cx = hits[0].uv.x * VR_W;
          const cy = (1 - hits[0].uv.y) * VR_H;
          for (const b of VR_BAR_BTNS) {
            if (cx >= b.x && cx <= b.x + b.w && cy >= b.y && cy <= b.y + b.h) newBtnHover = b.id;
          }
        }
      } else {
        const hits = raycaster.intersectObjects(interactives, false);
        if (hits.length > 0) {
          len = hits[0].distance;
          vrHoveredAction = hits[0].object.userData.action;
        }
      }
      if (newBtnHover !== vrReaderHover) {
        vrReaderHover = newBtnHover;
        if (vrReaderOpen) drawVRReader();
      }
      vrRayPositions[0] = _ro.x; vrRayPositions[1] = _ro.y; vrRayPositions[2] = _ro.z;
      vrRayPositions[3] = _ro.x + _rd.x * len; vrRayPositions[4] = _ro.y + _rd.y * len; vrRayPositions[5] = _ro.z + _rd.z * len;
      vrRayGeo.attributes.position.needsUpdate = true;
      vrRayLine.visible = true;
    }
  }

  renderer.render(scene, camera);
});

statusEl.remove();
