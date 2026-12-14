import * as THREE from "../daemon-core/vendor/three.module.js";
import { VRButton } from "../daemon-core/vendor/VRButton.js";

/* ── Soundproof booth: hold parent city soundtrack ─────────────────── */
function holdCity(on) {
  try {
    const api = window.parent !== window ? window.parent.__CITY_AUDIO_API__ : null;
    if (api && api.hold) api.hold(on);
  } catch (_) {}
}
holdCity(true);
window.addEventListener("pagehide", () => holdCity(false));
window.addEventListener("pageshow", (e) => { if (e.persisted) holdCity(true); });

/* ── Tracklist (same 9 sides / 18 tracks as places/booth.html) ─────── */
const POST_URL = "https://expectfun.github.io/longplay/cybersound/";
const SIDES = [
  { label: "Soundtracks", color: "#7df0ff", tracks: [
    ["jKCdNnAEpJY", "Vangelis — Blade Runner (Main Theme)"],
    ["Uf7Pn8GB_jI", "Kenji Kawai — Ghost in the Shell (opening)"],
  ] },
  { label: "Early electronics", color: "#ffc56d", tracks: [
    ["u_DZmgArjqU", "Kraftwerk — The Robots"],
    ["BEop9nuTSrg", "Tubeway Army — Are “Friends” Electric?"],
  ] },
  { label: "Hard electronics", color: "#ff5a5a", tracks: [
    ["AGHMS_zh0zM", "Nitzer Ebb — Join in the Chant"],
    ["RWjBPIbJMzY", "Front Line Assembly — Mindphaser"],
  ] },
  { label: "Billy Idol · Cyberpunk", color: "#ff9a3c", tracks: [
    ["lx2fZU5USus", "Billy Idol — Shock to the System"],
    ["dxPnsdMfG_0", "Billy Idol — Heroin"],
  ] },
  { label: "FSOL · Dead Cities", color: "#9bff6a", tracks: [
    ["1lTseaEvDSQ", "The Future Sound of London — Dead Cities"],
    ["8z0xT8GvK3g", "The Future Sound of London — My Kingdom"],
  ] },
  { label: "Deltron 3030", color: "#b18cff", tracks: [
    ["s7FxVSDLonY", "Deltron 3030 — Live on KEXP"],
    ["fwI1FqU_qk0", "clipping. — Change the Channel"],
  ] },
  { label: "Darksynth", color: "#ff4fd8", tracks: [
    ["F9L4q-0Pi4E", "2814 — Birth of a New Day"],
    ["er416Ad3R1g", "Carpenter Brut — Turbo Killer"],
  ] },
  { label: "Generative", color: "#4fffd2", tracks: [
    ["NKAtp6qMlSs", "Brian Eno — Reflection"],
    ["LVbZN2WN9pI", "Горы — Мясные машины"],
    ["Z6_ENp_fO_Y", "Telosapien — Working as Intended"],
  ] },
  { label: "Finale", color: "#ffffff", tracks: [
    ["bNXTFkj_HqI", "Claudia — Mean"],
  ] },
];

const QUEUE = [];
SIDES.forEach((side, s) => {
  side.tracks.forEach((t) => QUEUE.push({ id: t[0], title: t[1], side: s, color: side.color }));
});
function queueIndexOf(videoId) {
  return QUEUE.findIndex((q) => q.id === videoId);
}

/* ── DOM references ────────────────────────────────────────────────── */
const $ = (id) => document.getElementById(id);
const statusEl = $("status");
const hoverTipEl = $("hover-tip");
const nowEl = $("now");
const btnPrev = $("btnPrev");
const btnPlay = $("btnPlay");
const btnNext = $("btnNext");
const btnCrt = $("btnCrt");
const btnSit = $("btnSit");
const btnRead = $("btnRead");
const vrSlot = $("vrslot");

const ytDock = $("ytDock");
const ytHost = $("ytHost");
const crtPip = $("crtPip");
const crtPipTitle = $("crtPipTitle");
const crtPipSlot = $("crtPipSlot");
const crtPipIdle = $("crtPipIdle");
const btnPipExpand = $("btnPipExpand");
const btnPipClose = $("btnPipClose");

const readerEl = $("reader");
const readerScroll = $("readerScroll");
const articleMount = $("articleMount");
const btnCloseReader = $("btnCloseReader");
const feedSlot = $("feedSlot");
const feedIdle = $("feedIdle");
const termNowEl = $("termNow");
const termListEl = $("termList");
const tPrev = $("tPrev");
const tPlay = $("tPlay");
const tNext = $("tNext");

/* ── State ─────────────────────────────────────────────────────────── */
let currentTrack = -1;
let isPlaying = false;
let readerOpen = false;
let pipOpen = false;
let pipExpanded = false;
let isStanding = false;
let ytPlayer = null;
let ytReady = false;
let pendingTrack = -1;
let activeThumbImg = null;
let activeThumbId = "";

const cueButtons = [];
const sideListButtons = [];

/* ── YouTube IFrame API (non-blocking, reparentable) ───────────────── */
function syncYoutubeDock() {
  if (renderer && renderer.xr.isPresenting) {
    if (ytHost.parentElement !== ytDock) ytDock.appendChild(ytHost);
    return;
  }
  if (readerOpen) {
    if (ytHost.parentElement !== feedSlot) feedSlot.appendChild(ytHost);
  } else if (pipOpen) {
    if (ytHost.parentElement !== crtPipSlot) crtPipSlot.appendChild(ytHost);
  } else {
    if (ytHost.parentElement !== ytDock) ytDock.appendChild(ytHost);
  }
}

function loadYouTubeAPI() {
  if (window.YT && window.YT.Player) {
    initYouTubePlayer();
    return;
  }
  window.onYouTubeIframeAPIReady = () => initYouTubePlayer();
  const s = document.createElement("script");
  s.src = "https://www.youtube.com/iframe_api";
  s.async = true;
  document.head.appendChild(s);
}

function initYouTubePlayer() {
  if (ytPlayer) return;
  try {
    ytPlayer = new window.YT.Player("ytMount", {
      width: "100%",
      height: "100%",
      playerVars: { rel: 0, modestbranding: 1, playsinline: 1, origin: window.location.origin },
      events: {
        onReady: () => {
          ytReady = true;
          if (pendingTrack >= 0) {
            const idx = pendingTrack;
            pendingTrack = -1;
            playTrack(idx);
          }
        },
        onStateChange: (e) => {
          if (e.data === window.YT.PlayerState.PLAYING) {
            isPlaying = true;
            updateTrackUI();
          } else if (e.data === window.YT.PlayerState.PAUSED) {
            isPlaying = false;
            updateTrackUI();
          } else if (e.data === window.YT.PlayerState.ENDED) {
            playTrack((currentTrack + 1) % QUEUE.length);
          }
        },
      },
    });
  } catch (_) {}
}

function loadTrackThumbnail(videoId) {
  if (!videoId || activeThumbId === videoId) return;
  activeThumbId = videoId;
  activeThumbImg = null;
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.onload = () => {
    if (activeThumbId === videoId) {
      activeThumbImg = img;
      vrReaderDirty = true;
    }
  };
  img.onerror = () => {};
  img.src = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
}

function playTrack(idx) {
  if (idx < 0 || idx >= QUEUE.length) idx = 0;
  currentTrack = idx;
  const item = QUEUE[idx];
  loadTrackThumbnail(item.id);
  updateVinylLabel(item.color, item.title);
  if (ytReady && ytPlayer && ytPlayer.loadVideoById) {
    ytPlayer.loadVideoById(item.id);
    isPlaying = true;
  } else {
    pendingTrack = idx;
    isPlaying = true;
  }
  updateTrackUI();
}

function togglePlay() {
  if (currentTrack < 0) {
    playTrack(0);
    return;
  }
  if (!ytReady || !ytPlayer) {
    pendingTrack = currentTrack;
    return;
  }
  if (isPlaying) {
    ytPlayer.pauseVideo();
    isPlaying = false;
  } else {
    ytPlayer.playVideo();
    isPlaying = true;
  }
  updateTrackUI();
}

function playSide(sideIndex) {
  const idx = QUEUE.findIndex((q) => q.side === sideIndex);
  if (idx >= 0) playTrack(idx);
}

function updateTrackUI() {
  const item = currentTrack >= 0 ? QUEUE[currentTrack] : null;
  const label = item ? item.title : "Pick a record or press ▶";
  nowEl.textContent = item ? (isPlaying ? `▶ ${item.title}` : `❚❚ ${item.title}`) : label;
  termNowEl.textContent = item ? (isPlaying ? `▶ ${item.title}` : `❚❚ ${item.title}`) : "-- NO SIGNAL --";
  crtPipTitle.textContent = item ? `CRT // ${item.title}` : "CRT MONITOR // NO SIGNAL";

  const playGlyph = isPlaying ? "❚❚" : "▶";
  btnPlay.textContent = playGlyph;
  tPlay.textContent = `[${playGlyph}]`;

  crtPipIdle.hidden = !!item;
  feedIdle.hidden = !!item;

  sideListButtons.forEach((btn, i) => btn.classList.toggle("active", i === currentTrack));
  cueButtons.forEach(({ btn, idx }) => btn.classList.toggle("playing", idx === currentTrack && isPlaying));
  drawTerminalScreen();
  vrReaderDirty = true;
}

/* ── Build Sidebar Tracklist ───────────────────────────────────────── */
SIDES.forEach((side, sIdx) => {
  const head = document.createElement("li");
  head.className = "side-head";
  head.textContent = sIdx === SIDES.length - 1 ? "FINALE" : `SIDE ${String(sIdx + 1).padStart(2, "0")} · ${side.label}`;
  termListEl.appendChild(head);
  side.tracks.forEach(([vid, title]) => {
    const qIdx = queueIndexOf(vid);
    const li = document.createElement("li");
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = title;
    btn.addEventListener("click", () => playTrack(qIdx));
    li.appendChild(btn);
    termListEl.appendChild(li);
    sideListButtons[qIdx] = btn;
  });
});

/* ── CRT PiP Overlay Controls ──────────────────────────────────────── */
function setPipOpen(open) {
  pipOpen = open;
  crtPip.hidden = !open || readerOpen;
  btnCrt.classList.toggle("active", pipOpen);
  syncYoutubeDock();
}
function setPipExpanded(exp) {
  pipExpanded = exp;
  crtPip.classList.toggle("expanded", pipExpanded);
  btnPipExpand.textContent = pipExpanded ? "🗗" : "⛶";
}
btnCrt.addEventListener("click", () => setPipOpen(!pipOpen));
btnPipClose.addEventListener("click", () => setPipOpen(false));
btnPipExpand.addEventListener("click", () => setPipExpanded(!pipExpanded));

/* ── Fetch & Parse Essay (populates Desktop HTML + VR 3D Canvas) ───── */
const essayBlocks = [];
async function loadEssay() {
  try {
    const res = await fetch(POST_URL, { mode: "cors" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const html = await res.text();
    const doc = new DOMParser().parseFromString(html, "text/html");
    const root = doc.querySelector("article") || doc.querySelector("main") || doc.body;

    articleMount.innerHTML = "";
    essayBlocks.length = 0;
    // longplay's contents list and the # beside each heading are for its own page; this reader goes in order
    root.querySelectorAll("nav.toc, .h-link").forEach((n) => n.remove());

    const nodes = root.querySelectorAll("h1, h2, h3, p, blockquote, iframe, img");
    nodes.forEach((node) => {
      const tag = node.tagName.toLowerCase();
      if (tag === "iframe") {
        const src = node.getAttribute("src") || "";
        const m = src.match(/(?:embed\/|v=|youtu\.be\/)([A-Za-z0-9_-]{11})/);
        if (m) {
          const qIdx = queueIndexOf(m[1]);
          if (qIdx >= 0) {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "cue-btn";
            btn.textContent = `▶ ${QUEUE[qIdx].title}`;
            btn.addEventListener("click", () => playTrack(qIdx));
            articleMount.appendChild(btn);
            cueButtons.push({ btn, idx: qIdx });
            essayBlocks.push({ kind: "track", text: `▶ ${QUEUE[qIdx].title}`, idx: qIdx });
          }
        }
        return;
      }
      if (tag === "img") {
        const rawSrc = node.getAttribute("src") || "";
        if (!rawSrc) return;
        let absUrl = rawSrc;
        try { absUrl = new URL(rawSrc, POST_URL).href; } catch (_) {}
        const alt = (node.getAttribute("alt") || "").trim();

        const domImg = document.createElement("img");
        domImg.src = absUrl;
        domImg.alt = alt;
        domImg.loading = "lazy";
        articleMount.appendChild(domImg);

        const vrImg = new Image();
        vrImg.crossOrigin = "anonymous";
        const blk = { kind: "img", img: vrImg, alt, loaded: false };
        vrImg.onload = () => { blk.loaded = true; vrReaderDirty = true; };
        vrImg.onerror = () => {};
        vrImg.src = absUrl;
        essayBlocks.push(blk);
        return;
      }
      const txt = node.textContent.replace(/\s+/g, " ").trim();
      if (!txt) return;
      if (tag === "h1" && txt.toLowerCase().includes("как звучит")) return;

      const el = document.createElement(tag === "h1" ? "h2" : tag);
      el.textContent = txt;
      articleMount.appendChild(el);
      essayBlocks.push({ kind: tag, text: txt });
    });

    if (essayBlocks.length === 0) {
      articleMount.innerHTML = `<p>Read the full essay at <a href="${POST_URL}" target="_blank" rel="noopener">${POST_URL}</a>.</p>`;
      essayBlocks.push({ kind: "p", text: "Open longplay/cybersound to read the full essay." });
    }
    vrReaderDirty = true;
  } catch (_) {
    articleMount.innerHTML = `<p>Could not load essay offline. <a href="${POST_URL}" target="_blank" rel="noopener">Open original ↗</a></p>`;
    essayBlocks.length = 0;
    essayBlocks.push({ kind: "h2", text: "Как звучит киберпанк?" });
    essayBlocks.push({ kind: "p", text: "Essay could not be fetched right now. Pick a vinyl crate or track on the right to listen." });
    vrReaderDirty = true;
  }
}

/* ── Three.js Scene & Renderer ─────────────────────────────────────── */
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.xr.enabled = true;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x050910);
scene.fog = new THREE.FogExp2(0x060b14, 0.065);

const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.05, 40);
const rig = new THREE.Group();
rig.position.set(0, 0, 0.42);
rig.add(camera);
scene.add(rig);

const EYE_SEAT = 1.24;
const EYE_STAND = 1.64;
let eyeY = EYE_SEAT;
let camYaw = 0;
let camPitch = -0.10;
camera.position.set(0, eyeY, 0);

/* ── Procedural Textures ───────────────────────────────────────────── */
function makeWoodTex(baseHex = "#3a2518", grainHex = "#24150c") {
  const c = document.createElement("canvas");
  c.width = 512; c.height = 512;
  const g = c.getContext("2d");
  g.fillStyle = baseHex;
  g.fillRect(0, 0, 512, 512);
  g.strokeStyle = grainHex;
  for (let i = 0; i < 160; i++) {
    g.globalAlpha = 0.14 + Math.random() * 0.2;
    g.lineWidth = 1 + Math.random() * 3;
    const y = Math.random() * 512;
    g.beginPath();
    g.moveTo(0, y);
    g.bezierCurveTo(170, y + (Math.random() - 0.5) * 14, 340, y + (Math.random() - 0.5) * 14, 512, y);
    g.stroke();
  }
  g.globalAlpha = 0.18;
  for (let y = 0; y < 512; y += 64) {
    g.fillStyle = "#120a05";
    g.fillRect(0, y, 512, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makeFoamTex() {
  const c = document.createElement("canvas");
  c.width = 256; c.height = 256;
  const g = c.getContext("2d");
  g.fillStyle = "#14181e";
  g.fillRect(0, 0, 256, 256);
  const step = 32;
  for (let y = 0; y < 256; y += step) {
    for (let x = 0; x < 256; x += step) {
      const grad = g.createLinearGradient(x, y, x + step, y + step);
      grad.addColorStop(0, "#232a34");
      grad.addColorStop(0.5, "#151a22");
      grad.addColorStop(1, "#0b0e13");
      g.fillStyle = grad;
      g.fillRect(x + 1, y + 1, step - 2, step - 2);
      g.strokeStyle = "rgba(255,255,255,0.04)";
      g.beginPath();
      g.moveTo(x, y); g.lineTo(x + step, y + step);
      g.moveTo(x + step, y); g.lineTo(x, y + step);
      g.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  return tex;
}

function makeGrateTex() {
  const c = document.createElement("canvas");
  c.width = 256; c.height = 256;
  const g = c.getContext("2d");
  g.fillStyle = "#151a20";
  g.fillRect(0, 0, 256, 256);
  g.strokeStyle = "#36414f";
  g.lineWidth = 4;
  for (let i = 0; i <= 256; i += 24) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.stroke();
    g.beginPath(); g.moveTo(0, i); g.lineTo(256, i); g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 6);
  return tex;
}

function makePlaqueTex(line1, line2, accent = "#7df0ff") {
  const c = document.createElement("canvas");
  c.width = 512; c.height = 192;
  const g = c.getContext("2d");
  g.fillStyle = "#081218";
  g.fillRect(0, 0, 512, 192);
  g.strokeStyle = accent;
  g.lineWidth = 8;
  g.strokeRect(10, 10, 492, 172);
  g.fillStyle = accent;
  g.font = "700 54px 'IBM Plex Mono', monospace";
  g.textAlign = "center";
  g.fillText(line1, 256, 92);
  g.fillStyle = "rgba(232,238,246,0.75)";
  g.font = "600 26px 'IBM Plex Mono', monospace";
  g.fillText(line2, 256, 146);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const woodDarkTex = makeWoodTex("#352216", "#1d1008");
const woodDeskTex = makeWoodTex("#4a2f1d", "#2a180d");
const foamTex = makeFoamTex();
const grateTex = makeGrateTex();

const matWoodDark = new THREE.MeshStandardMaterial({ map: woodDarkTex, roughness: 0.78, metalness: 0.06 });
const matWoodDesk = new THREE.MeshStandardMaterial({ map: woodDeskTex, roughness: 0.56, metalness: 0.08 });
const matFoam = new THREE.MeshStandardMaterial({ map: foamTex, roughness: 0.94, metalness: 0.02 });
const matMetal = new THREE.MeshStandardMaterial({ color: 0x262c35, roughness: 0.44, metalness: 0.62 });
const matBrass = new THREE.MeshStandardMaterial({ color: 0xb98d4b, roughness: 0.34, metalness: 0.78 });
const matBeige = new THREE.MeshStandardMaterial({ color: 0xc2baa7, roughness: 0.68, metalness: 0.05 });
const matGlass = new THREE.MeshPhysicalMaterial({
  color: 0x9bd8e6, transparent: true, opacity: 0.16,
  roughness: 0.12, metalness: 0.08, side: THREE.DoubleSide, depthWrite: false,
});

/* ── Clickable Targets Registry ────────────────────────────────────── */
const interactables = [];
function registerInteractable(mesh, label, onClick) {
  mesh.userData.interact = { label, onClick };
  interactables.push(mesh);
}

/* ── Lighting ──────────────────────────────────────────────────────── */
scene.add(new THREE.AmbientLight(0x28364a, 0.95));

const ceilingLight = new THREE.PointLight(0xffcf96, 2.3, 6.5, 1.5);
ceilingLight.position.set(0, 2.36, 0.1);
scene.add(ceilingLight);

const neonLight = new THREE.PointLight(0xff42d4, 1.85, 4.6, 1.7);
neonLight.position.set(0, 1.78, -1.08);
scene.add(neonLight);

const termLight = new THREE.PointLight(0x6aff98, 0.85, 2.5, 1.8);
termLight.position.set(0.84, 1.08, -0.66);
scene.add(termLight);

const tubeLight = new THREE.PointLight(0xff9c48, 0.9, 2.2, 1.8);
tubeLight.position.set(-1.10, 0.96, -0.90);
scene.add(tubeLight);

/* ── Booth Dimensions ──────────────────────────────────────────────── */
const W = 2.90, H = 2.55, Z_FRONT = -1.30, Z_BACK = 1.35;
const X_LEFT = -W / 2, X_RIGHT = W / 2;

/* 1. Floor & Acoustic Ceiling */
const floorMesh = new THREE.Mesh(
  new THREE.PlaneGeometry(W, Z_BACK - Z_FRONT),
  new THREE.MeshStandardMaterial({ map: woodDarkTex, color: 0x6b5a4d, roughness: 0.82, metalness: 0.05 })
);
floorMesh.rotation.x = -Math.PI / 2;
floorMesh.position.set(0, 0, (Z_FRONT + Z_BACK) / 2);
scene.add(floorMesh);

const ceilingMesh = new THREE.Mesh(new THREE.PlaneGeometry(W, Z_BACK - Z_FRONT), matFoam);
ceilingMesh.rotation.x = Math.PI / 2;
ceilingMesh.position.set(0, H, (Z_FRONT + Z_BACK) / 2);
scene.add(ceilingMesh);

// Recessed warm ceiling light fixture (matching library-upstairs.jpg)
const ceilFixtureFrame = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.05, 0.44), matWoodDark);
ceilFixtureFrame.position.set(0, H - 0.025, 0.05);
scene.add(ceilFixtureFrame);
const ceilFixtureGlow = new THREE.Mesh(
  new THREE.PlaneGeometry(0.82, 0.34),
  new THREE.MeshBasicMaterial({ color: 0xffd7a4 })
);
ceilFixtureGlow.rotation.x = Math.PI / 2;
ceilFixtureGlow.position.set(0, H - 0.052, 0.05);
scene.add(ceilFixtureGlow);

/* 2. Front Wall (Desk, Crates, Diffuser, Neon, Gear) */
const frontWall = new THREE.Mesh(new THREE.BoxGeometry(W + 0.16, H, 0.08), matWoodDark);
frontWall.position.set(0, H / 2, Z_FRONT - 0.04);
scene.add(frontWall);

// Ribbed acoustic diffuser behind CRT
const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.44, 0.04), matFoam);
diffuser.position.set(0, 1.50, Z_FRONT + 0.02);
scene.add(diffuser);
for (let i = -5; i <= 5; i++) {
  const rib = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.42, 0.05), matWoodDark);
  rib.position.set(i * 0.10, 1.50, Z_FRONT + 0.03);
  scene.add(rib);
}

// Magenta neon tube above diffuser
const neonTube = new THREE.Mesh(
  new THREE.CylinderGeometry(0.018, 0.018, 0.96, 14),
  new THREE.MeshBasicMaterial({ color: 0xff62e0 })
);
neonTube.rotation.z = Math.PI / 2;
neonTube.position.set(0, 1.82, Z_FRONT + 0.06);
scene.add(neonTube);
for (const bx of [-0.46, 0.46]) {
  const brk = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.07), matMetal);
  brk.position.set(bx, 1.82, Z_FRONT + 0.035);
  scene.add(brk);
}

// Shelves + 6 Vinyl Crates + Lower Sleeve Bin (clickable to play Sides)
const upperShelf = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.045, 0.34), matWoodDark);
upperShelf.position.set(0, 1.98, Z_FRONT + 0.17);
scene.add(upperShelf);

function buildVinylCrate(x, y, z, w, h, d, sideIndex) {
  const grp = new THREE.Group();
  grp.position.set(x, y, z);
  const sideColor = new THREE.Color(SIDES[sideIndex].color);

  // Crate walls
  const base = new THREE.Mesh(new THREE.BoxGeometry(w, 0.025, d), matWoodDark);
  base.position.y = -h / 2 + 0.012;
  grp.add(base);
  for (const sx of [-w / 2 + 0.012, w / 2 - 0.012]) {
    const sw = new THREE.Mesh(new THREE.BoxGeometry(0.024, h, d), matWoodDark);
    sw.position.x = sx;
    grp.add(sw);
  }
  const frontLip = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.36, 0.02), matWoodDark);
  frontLip.position.set(0, -h * 0.32, d / 2 - 0.01);
  grp.add(frontLip);

  // Vinyl sleeves inside
  const count = 9;
  for (let i = 0; i < count; i++) {
    const t = (i / (count - 1)) - 0.5;
    const hueShift = (i % 3 === 0) ? sideColor : new THREE.Color().setHSL((sideIndex * 0.11 + i * 0.05) % 1, 0.42, 0.28);
    const sleeve = new THREE.Mesh(
      new THREE.BoxGeometry(0.016, h * 0.86, d * 0.84),
      new THREE.MeshStandardMaterial({ color: hueShift, roughness: 0.72 })
    );
    sleeve.position.set(t * (w - 0.08), 0.01, -0.01);
    sleeve.rotation.z = (Math.random() - 0.5) * 0.10;
    grp.add(sleeve);
  }

  // Click hit box
  const hit = new THREE.Mesh(new THREE.BoxGeometry(w, h, d + 0.04), new THREE.MeshBasicMaterial({ visible: false }));
  grp.add(hit);
  registerInteractable(hit, `PLAY SIDE ${sideIndex + 1}: ${SIDES[sideIndex].label}`, () => playSide(sideIndex));
  scene.add(grp);
}

// 4 upper crates (Sides 0..3)
buildVinylCrate(-0.96, 2.20, Z_FRONT + 0.18, 0.56, 0.36, 0.30, 0);
buildVinylCrate(-0.32, 2.20, Z_FRONT + 0.18, 0.56, 0.36, 0.30, 1);
buildVinylCrate( 0.32, 2.20, Z_FRONT + 0.18, 0.56, 0.36, 0.30, 2);
buildVinylCrate( 0.96, 2.20, Z_FRONT + 0.18, 0.56, 0.36, 0.30, 3);
// 2 middle flanking crates (Sides 4 & 5)
buildVinylCrate(-0.96, 1.62, Z_FRONT + 0.18, 0.54, 0.34, 0.30, 4);
buildVinylCrate( 0.96, 1.62, Z_FRONT + 0.18, 0.54, 0.34, 0.30, 5);
// Lower left sleeve bin (Side 6/7/8 cycling)
let lowerBinCycle = 6;
buildVinylCrate(-0.96, 1.18, Z_FRONT + 0.18, 0.50, 0.28, 0.28, 6);
// Small shelf under middle crates
for (const sx of [-0.96, 0.96]) {
  const ms = new THREE.Mesh(new THREE.BoxGeometry(0.60, 0.035, 0.32), matWoodDark);
  ms.position.set(sx, 1.43, Z_FRONT + 0.17);
  scene.add(ms);
}

// Desk + Left & Right Filing Drawer Pedestals + Wooden Listening Stool
const DESK_Y = 0.78;
const deskTop = new THREE.Mesh(new THREE.BoxGeometry(2.78, 0.055, 0.78), matWoodDesk);
deskTop.position.set(0, DESK_Y - 0.0275, Z_FRONT + 0.40);
scene.add(deskTop);

for (const px of [-1.05, 1.05]) {
  const ped = new THREE.Mesh(new THREE.BoxGeometry(0.56, DESK_Y - 0.06, 0.68), matMetal);
  ped.position.set(px, (DESK_Y - 0.06) / 2, Z_FRONT + 0.40);
  scene.add(ped);
  for (const dy of [0.20, 0.44, 0.62]) {
    const face = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.16, 0.02), matWoodDark);
    face.position.set(px, dy, Z_FRONT + 0.745);
    scene.add(face);
    const pull = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.018, 0.03), matBrass);
    pull.position.set(px, dy, Z_FRONT + 0.765);
    scene.add(pull);
  }
}

// Wooden Listening Stool (tucked slightly left-of-center under knee space)
const stool = new THREE.Group();
stool.position.set(-0.34, 0, -0.34);
const stoolSeat = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.18, 0.045, 20), matWoodDesk);
stoolSeat.position.y = 0.50;
stool.add(stoolSeat);
for (let i = 0; i < 4; i++) {
  const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
  const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.014, 0.50, 8), matWoodDark);
  leg.position.set(Math.cos(a) * 0.13, 0.25, Math.sin(a) * 0.13);
  leg.rotation.z = Math.cos(a) * 0.08;
  leg.rotation.x = -Math.sin(a) * 0.08;
  stool.add(leg);
}
scene.add(stool);

/* ── Vacuum Tube Amp (with animated dual VU meters) ────────────────── */
const ampGrp = new THREE.Group();
ampGrp.position.set(-1.10, DESK_Y, -0.92);
const ampBody = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.13, 0.24), matMetal);
ampBody.position.y = 0.065;
ampGrp.add(ampBody);

const vuCanvas = document.createElement("canvas");
vuCanvas.width = 256; vuCanvas.height = 96;
const vuCtx = vuCanvas.getContext("2d");
const vuTex = new THREE.CanvasTexture(vuCanvas);
vuTex.colorSpace = THREE.SRGBColorSpace;
const vuScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.085), new THREE.MeshBasicMaterial({ map: vuTex }));
vuScreen.position.set(0, 0.068, 0.122);
ampGrp.add(vuScreen);

const tubeGlowMat = new THREE.MeshBasicMaterial({ color: 0xffa64d });
const tubeGlassMat = new THREE.MeshPhysicalMaterial({ color: 0xffeedd, transparent: true, opacity: 0.35, roughness: 0.1 });
for (let i = 0; i < 4; i++) {
  const tx = -0.105 + i * 0.07;
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.085, 12), tubeGlassMat);
  glass.position.set(tx, 0.172, -0.02);
  ampGrp.add(glass);
  const fil = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.055, 8), tubeGlowMat);
  fil.position.set(tx, 0.165, -0.02);
  ampGrp.add(fil);
}
scene.add(ampGrp);

function drawVUMeters(t) {
  vuCtx.fillStyle = "#140e07";
  vuCtx.fillRect(0, 0, 256, 96);
  for (let m = 0; m < 2; m++) {
    const ox = m === 0 ? 12 : 136;
    vuCtx.fillStyle = "#ffcb77";
    vuCtx.fillRect(ox, 12, 108, 72);
    vuCtx.strokeStyle = "#3a220c";
    vuCtx.lineWidth = 2;
    vuCtx.beginPath();
    vuCtx.arc(ox + 54, 78, 44, Math.PI * 1.15, Math.PI * 1.85);
    vuCtx.stroke();
    const energy = isPlaying ? (0.35 + 0.45 * Math.abs(Math.sin(t * (3.7 + m * 1.3) + Math.sin(t * 9.1)))) : 0.05;
    const ang = -Math.PI * 0.85 + energy * Math.PI * 0.7;
    vuCtx.strokeStyle = "#190c04";
    vuCtx.lineWidth = 2.5;
    vuCtx.beginPath();
    vuCtx.moveTo(ox + 54, 78);
    vuCtx.lineTo(ox + 54 + Math.cos(ang) * 42, 78 + Math.sin(ang) * 42);
    vuCtx.stroke();
  }
  vuTex.needsUpdate = true;
}

/* ── Spinning 3D Vinyl Turntable ───────────────────────────────────── */
const deckGrp = new THREE.Group();
deckGrp.position.set(-0.58, DESK_Y, -0.74);
const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.055, 0.36), matMetal);
plinth.position.y = 0.0275;
deckGrp.add(plinth);

const platterGrp = new THREE.Group();
platterGrp.position.set(-0.04, 0.062, 0);
const platter = new THREE.Mesh(
  new THREE.CylinderGeometry(0.158, 0.164, 0.016, 40),
  new THREE.MeshStandardMaterial({ color: 0x8f99a6, roughness: 0.3, metalness: 0.82 })
);
platterGrp.add(platter);

const vinyl = new THREE.Mesh(
  new THREE.CylinderGeometry(0.148, 0.148, 0.005, 40),
  new THREE.MeshStandardMaterial({ color: 0x0b0d11, roughness: 0.22, metalness: 0.35 })
);
vinyl.position.y = 0.011;
platterGrp.add(vinyl);

const labelCanvas = document.createElement("canvas");
labelCanvas.width = 256; labelCanvas.height = 256;
const labelCtx = labelCanvas.getContext("2d");
const labelTex = new THREE.CanvasTexture(labelCanvas);
labelTex.colorSpace = THREE.SRGBColorSpace;
const vinylLabel = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.006, 28), new THREE.MeshBasicMaterial({ map: labelTex }));
vinylLabel.position.y = 0.012;
platterGrp.add(vinylLabel);

const spindle = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.024, 10), matBrass);
spindle.position.y = 0.016;
platterGrp.add(spindle);
deckGrp.add(platterGrp);

function updateVinylLabel(colorHex, title) {
  labelCtx.fillStyle = colorHex || "#7df0ff";
  labelCtx.fillRect(0, 0, 256, 256);
  labelCtx.fillStyle = "#0a0e14";
  labelCtx.beginPath(); labelCtx.arc(128, 128, 16, 0, Math.PI * 2); labelCtx.fill();
  labelCtx.font = "700 22px monospace";
  labelCtx.textAlign = "center";
  labelCtx.fillText("LONGPLAY", 128, 76);
  labelCtx.font = "600 16px monospace";
  labelCtx.fillText((title || "SIDE A").slice(0, 18), 128, 198);
  labelTex.needsUpdate = true;
}
updateVinylLabel("#7df0ff", "CYBERSOUND");

// Pivoting tonearm
const tonearmPivot = new THREE.Group();
tonearmPivot.position.set(0.165, 0.082, -0.105);
const armPost = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.04, 14), matBrass);
tonearmPivot.add(armPost);
const armRod = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.22, 10), matBrass);
armRod.rotation.x = Math.PI / 2;
armRod.position.set(0, 0.012, 0.11);
tonearmPivot.add(armRod);
const headshell = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.014, 0.042), matMetal);
headshell.position.set(-0.008, 0.008, 0.22);
headshell.rotation.y = 0.35;
tonearmPivot.add(headshell);
deckGrp.add(tonearmPivot);

const deckHit = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.14, 0.38), new THREE.MeshBasicMaterial({ visible: false }));
deckHit.position.y = 0.07;
deckGrp.add(deckHit);
registerInteractable(deckHit, "TURNTABLE · PLAY / PAUSE", () => togglePlay());
scene.add(deckGrp);

/* ── Retro CRT TV (with thumbnail + waveform canvas + PiP trigger) ─── */
const crtGrp = new THREE.Group();
crtGrp.position.set(0.10, DESK_Y, -1.04);
const crtCase = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.50, 0.42), new THREE.MeshStandardMaterial({ color: 0x1a1e24, roughness: 0.62, metalness: 0.25 }));
crtCase.position.y = 0.25;
crtGrp.add(crtCase);

const crtBezel = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.42, 0.04), matMetal);
crtBezel.position.set(0, 0.26, 0.20);
crtGrp.add(crtBezel);

const crtCanvas = document.createElement("canvas");
crtCanvas.width = 512; crtCanvas.height = 384;
const crtCtx = crtCanvas.getContext("2d");
const crtTex = new THREE.CanvasTexture(crtCanvas);
crtTex.colorSpace = THREE.SRGBColorSpace;
const crtScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.50, 0.36), new THREE.MeshBasicMaterial({ map: crtTex }));
crtScreen.position.set(0, 0.26, 0.222);
crtGrp.add(crtScreen);

registerInteractable(crtScreen, "CRT MONITOR · OPEN VIDEO OVERLAY", () => {
  if (renderer.xr.isPresenting) {
    if (currentTrack < 0) playTrack(0);
    else togglePlay();
  } else {
    setPipOpen(!pipOpen);
  }
});
scene.add(crtGrp);

function drawCrtScreen(t) {
  crtCtx.fillStyle = "#040d14";
  crtCtx.fillRect(0, 0, 512, 384);

  if (activeThumbImg && currentTrack >= 0) {
    crtCtx.save();
    crtCtx.globalAlpha = isPlaying ? 0.78 : 0.45;
    crtCtx.drawImage(activeThumbImg, 0, 0, 512, 384);
    crtCtx.restore();
    crtCtx.fillStyle = "rgba(4, 18, 28, 0.38)";
    crtCtx.fillRect(0, 0, 512, 384);
  }

  // Animated cyan waveform
  crtCtx.strokeStyle = isPlaying ? "#7df0ff" : "rgba(125, 240, 255, 0.35)";
  crtCtx.lineWidth = 3;
  crtCtx.beginPath();
  for (let x = 0; x <= 512; x += 8) {
    const amp = isPlaying ? (18 + 26 * Math.sin(t * 3.2 + x * 0.025) * Math.cos(t * 7.1 + x * 0.01)) : 3;
    const y = 240 + Math.sin(x * 0.045 + t * 8.5) * amp;
    if (x === 0) crtCtx.moveTo(x, y); else crtCtx.lineTo(x, y);
  }
  crtCtx.stroke();

  // Scanlines
  crtCtx.fillStyle = "rgba(0,0,0,0.22)";
  for (let y = 0; y < 384; y += 6) crtCtx.fillRect(0, y, 512, 2);

  // OSD bar
  crtCtx.fillStyle = "rgba(2, 12, 18, 0.74)";
  crtCtx.fillRect(0, 0, 512, 46);
  crtCtx.fillStyle = "#7df0ff";
  crtCtx.font = "600 18px 'IBM Plex Mono', monospace";
  const item = currentTrack >= 0 ? QUEUE[currentTrack] : null;
  crtCtx.fillText(item ? (isPlaying ? `▶ ${item.title}` : `❚❚ ${item.title}`).slice(0, 38) : "-- NO SIGNAL --", 16, 29);

  crtCtx.fillStyle = "rgba(125,240,255,0.75)";
  crtCtx.font = "600 14px 'IBM Plex Mono', monospace";
  crtCtx.fillText(item ? "CLICK CRT FOR LIVE VIDEO" : "PICK A VINYL CRATE OR PRESS PLAY", 16, 364);
  crtTex.needsUpdate = true;
}

/* ── Retro Green-Phosphor Terminal + Keyboard ──────────────────────── */
const termGrp = new THREE.Group();
termGrp.position.set(0.86, DESK_Y, -0.82);
termGrp.rotation.y = -0.24;

const termBox = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.38, 0.34), matBeige);
termBox.position.y = 0.21;
termGrp.add(termBox);
const termStand = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.05, 0.24), matBeige);
termStand.position.y = 0.025;
termGrp.add(termStand);

const termCanvas = document.createElement("canvas");
termCanvas.width = 512; termCanvas.height = 384;
const termCtx = termCanvas.getContext("2d");
const termTex = new THREE.CanvasTexture(termCanvas);
termTex.colorSpace = THREE.SRGBColorSpace;
const termScreenMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.35, 0.26), new THREE.MeshBasicMaterial({ map: termTex }));
termScreenMesh.position.set(0, 0.22, 0.172);
termGrp.add(termScreenMesh);

// Mechanical keyboard
const kbBase = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.036, 0.16), matBeige);
kbBase.position.set(0, 0.018, 0.26);
kbBase.rotation.x = 0.14;
termGrp.add(kbBase);
const kbKeys = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.018, 0.12), new THREE.MeshStandardMaterial({ color: 0x3b3f46, roughness: 0.8 }));
kbKeys.position.set(0, 0.038, 0.26);
kbKeys.rotation.x = 0.14;
termGrp.add(kbKeys);

registerInteractable(termScreenMesh, "TERMINAL · READ CYBERSOUND ESSAY", () => setReaderOpen(!readerOpen));
scene.add(termGrp);

function drawTerminalScreen() {
  termCtx.fillStyle = "#02160a";
  termCtx.fillRect(0, 0, 512, 384);
  termCtx.strokeStyle = "rgba(125,255,160,0.35)";
  termCtx.lineWidth = 3;
  termCtx.strokeRect(14, 14, 484, 356);
  termCtx.fillStyle = "#7dffa0";
  termCtx.font = "600 20px 'IBM Plex Mono', monospace";
  termCtx.fillText("LONGPLAY://CYBERSOUND", 30, 58);
  termCtx.fillStyle = "#b8ffcb";
  termCtx.font = "700 28px 'IBM Plex Mono', monospace";
  termCtx.fillText("Как звучит киберпанк?", 30, 112);
  termCtx.fillStyle = "rgba(125,255,160,0.78)";
  termCtx.font = "400 18px 'IBM Plex Mono', monospace";
  const item = currentTrack >= 0 ? QUEUE[currentTrack] : null;
  termCtx.fillText(item ? `> ${item.title.slice(0, 32)}` : "> 9 SIDES · 16 RECORDS", 30, 178);
  termCtx.fillText("> ESSAY + LIVE VIDEO FEED", 30, 214);
  termCtx.fillStyle = "#7dffa0";
  termCtx.fillRect(30, 286, 220, 44);
  termCtx.fillStyle = "#02160a";
  termCtx.font = "700 20px 'IBM Plex Mono', monospace";
  termCtx.fillText("CLICK TO READ ▸", 46, 315);
  termTex.needsUpdate = true;
}
drawTerminalScreen();

/* ── 3. Left Wall: Wood-Framed Glass Door → upstairs.html + 3D "← 2D BOOTH" Button ─ */
// Door framing around glass door (Z ∈ [-0.55, +0.45], Y ∈ [0, 2.25]) and sidelight (Z ∈ [-1.10, -0.68])
function addWallPanel(x, y, z, w, h, d, mat = matWoodDark) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  scene.add(m);
  return m;
}
// Left wall solid sections
addWallPanel(X_LEFT, H / 2, -1.20, 0.10, H, 0.22); // front corner post
addWallPanel(X_LEFT, H / 2, -0.61, 0.10, H, 0.14); // mullion between sidelight & door
addWallPanel(X_LEFT, H / 2,  0.90, 0.10, H, 0.90); // rear solid section beside door
addWallPanel(X_LEFT, 2.40,  -0.05, 0.10, 0.30, 1.12); // header above door
addWallPanel(X_LEFT, 2.40,  -0.89, 0.10, 0.30, 0.44); // header above sidelight
addWallPanel(X_LEFT, 0.36,  -0.89, 0.10, 0.72, 0.44); // kneewall under sidelight

// Sidelight glass
const sidelightGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 1.54), matGlass);
sidelightGlass.rotation.y = Math.PI / 2;
sidelightGlass.position.set(X_LEFT, 1.49, -0.89);
scene.add(sidelightGlass);

// Glass Door Leaf (clickable → upstairs.html)
const doorGrp = new THREE.Group();
doorGrp.position.set(X_LEFT + 0.01, 0, -0.05);
const doorGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 2.02), matGlass);
doorGlass.rotation.y = Math.PI / 2;
doorGlass.position.set(0, 1.14, 0);
doorGrp.add(doorGlass);

// Wood door stiles & rails
for (const dz of [-0.46, 0.46]) {
  const stile = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.24, 0.08), matWoodDesk);
  stile.position.set(0, 1.12, dz);
  doorGrp.add(stile);
}
for (const dy of [0.08, 2.20]) {
  const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.98), matWoodDesk);
  rail.position.set(0, dy, 0);
  doorGrp.add(rail);
}
// Brass lever handle
const handlePlate = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.16, 0.045), matBrass);
handlePlate.position.set(0.04, 1.02, 0.42);
doorGrp.add(handlePlate);
const handleLever = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.13, 10), matBrass);
handleLever.rotation.x = Math.PI / 2;
handleLever.position.set(0.075, 1.02, 0.36);
doorGrp.add(handleLever);

const doorHit = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.22, 0.96), new THREE.MeshBasicMaterial({ visible: false }));
doorHit.position.set(0.02, 1.12, 0);
doorGrp.add(doorHit);
registerInteractable(doorHit, "EXIT DOOR · UPPER LIBRARY", () => {
  holdCity(false);
  window.location.href = "upstairs.html";
});
scene.add(doorGrp);

// Physical 3D "← 2D BOOTH" Switch Plaque mounted right beside the door
const back2dTex = makePlaqueTex("← 2D BOOTH", "RETURN TO 2D VIEW", "#7df0ff");
const back2dMount = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.18, 0.44), matMetal);
back2dMount.position.set(X_LEFT + 0.065, 1.36, 0.72);
scene.add(back2dMount);
const back2dFace = new THREE.Mesh(new THREE.PlaneGeometry(0.40, 0.15), new THREE.MeshBasicMaterial({ map: back2dTex }));
back2dFace.rotation.y = Math.PI / 2;
back2dFace.position.set(X_LEFT + 0.085, 1.36, 0.72);
scene.add(back2dFace);
registerInteractable(back2dFace, "SWITCH · BACK TO 2D BOOTH", () => {
  holdCity(false);
  window.location.href = "booth.html";
});

/* ── Outside Left Diorama: Upper Library Stairwell (library-booth.jpg / library-upstairs.jpg) ─ */
const leftDiorama = new THREE.Group();
// Grated walkway floor
const walkway = new THREE.Mesh(
  new THREE.PlaneGeometry(3.4, 5.2),
  new THREE.MeshStandardMaterial({ map: grateTex, roughness: 0.65, metalness: 0.45 })
);
walkway.rotation.x = -Math.PI / 2;
walkway.position.set(-3.2, -0.01, 0);
leftDiorama.add(walkway);

// Concrete outer wall of upper library hall
const hallWall = new THREE.Mesh(
  new THREE.BoxGeometry(0.2, 4.4, 6.0),
  new THREE.MeshStandardMaterial({ color: 0x262a2e, roughness: 0.9 })
);
hallWall.position.set(-4.8, 1.4, -0.2);
leftDiorama.add(hallWall);

// Stairwell cutout & warm-lit stairs descending
const stairGlow = new THREE.PointLight(0xffb45c, 2.8, 7.5, 1.4);
stairGlow.position.set(-3.1, -0.6, -0.7);
leftDiorama.add(stairGlow);

for (let s = 0; s < 8; s++) {
  const step = new THREE.Mesh(
    new THREE.BoxGeometry(1.15, 0.07, 0.28),
    new THREE.MeshStandardMaterial({ color: 0x3b2d22, roughness: 0.7 })
  );
  step.position.set(-3.2, -0.18 - s * 0.20, -1.6 + s * 0.28);
  leftDiorama.add(step);
}
// Tubular metal stairwell handrail
for (const rz of [-1.7, -0.2, 1.1]) {
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.02, 8), matMetal);
  post.position.set(-2.45, 0.51, rz);
  leftDiorama.add(post);
}
for (const ry of [0.55, 0.98]) {
  const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 2.85, 8), matMetal);
  rail.rotation.x = Math.PI / 2;
  rail.position.set(-2.45, ry, -0.3);
  leftDiorama.add(rail);
}
// Overhead warm + magenta fluorescent strips outside (matching library-booth.jpg)
const hallWarmTube = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.05, 1.3), new THREE.MeshBasicMaterial({ color: 0xffd594 }));
hallWarmTube.position.set(-3.6, 2.55, -0.6);
leftDiorama.add(hallWarmTube);
const hallMagTube = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.05, 1.1), new THREE.MeshBasicMaterial({ color: 0xff52d9 }));
hallMagTube.position.set(-3.1, 2.48, -0.8);
leftDiorama.add(hallMagTube);

// Iconic neon vinyl-disc sign above the booth door exterior (from library-upstairs.jpg)
const vinylSignMat = new THREE.MeshBasicMaterial({ color: 0xff56df });
const signRing = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.018, 10, 32), vinylSignMat);
signRing.rotation.y = Math.PI / 2;
signRing.position.set(X_LEFT - 0.10, 2.66, -0.05);
leftDiorama.add(signRing);
scene.add(leftDiorama);

/* ── 4. Right Wall: Glass Wall + Library Stacks & Rainy Windows Diorama ─ */
addWallPanel(X_RIGHT, H / 2, -1.22, 0.10, H, 0.18);
addWallPanel(X_RIGHT, H / 2,  1.24, 0.10, H, 0.24);
addWallPanel(X_RIGHT, 2.45,   0.0,  0.10, 0.20, 2.45);
addWallPanel(X_RIGHT, 0.10,   0.0,  0.10, 0.20, 2.45);

// Animated rain/condensation streak canvas on the right glass wall
const rainCanvas = document.createElement("canvas");
rainCanvas.width = 256; rainCanvas.height = 512;
const rainCtx = rainCanvas.getContext("2d");
const rainTex = new THREE.CanvasTexture(rainCanvas);
const rainDrops = Array.from({ length: 48 }, () => ({
  x: Math.random() * 256,
  y: Math.random() * 512,
  len: 18 + Math.random() * 54,
  spd: 45 + Math.random() * 110,
}));

const rightGlass = new THREE.Mesh(
  new THREE.PlaneGeometry(2.36, 2.20),
  new THREE.MeshBasicMaterial({ map: rainTex, transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide })
);
rightGlass.rotation.y = -Math.PI / 2;
rightGlass.position.set(X_RIGHT, 1.28, 0.0);
scene.add(rightGlass);

function drawRainGlass(dt) {
  rainCtx.clearRect(0, 0, 256, 512);
  rainCtx.fillStyle = "rgba(8, 28, 38, 0.18)";
  rainCtx.fillRect(0, 0, 256, 512);
  rainCtx.strokeStyle = "rgba(140, 235, 255, 0.52)";
  rainCtx.lineWidth = 1.6;
  for (const d of rainDrops) {
    d.y = (d.y + d.spd * dt) % 512;
    rainCtx.beginPath();
    rainCtx.moveTo(d.x, d.y);
    rainCtx.lineTo(d.x, d.y + d.len);
    rainCtx.stroke();
  }
  rainTex.needsUpdate = true;
}

// Outside Right Diorama: Warmly lit Library Bookshelves + Tall Cyan Rainy Windows
const rightDiorama = new THREE.Group();
const libFloor = new THREE.Mesh(
  new THREE.PlaneGeometry(4.2, 6.2),
  new THREE.MeshStandardMaterial({ color: 0x161c22, roughness: 0.45, metalness: 0.2 })
);
libFloor.rotation.x = -Math.PI / 2;
libFloor.position.set(3.5, -0.01, 0);
rightDiorama.add(libFloor);

function addBookshelf(x, z, rotY = 0) {
  const sg = new THREE.Group();
  sg.position.set(x, 0, z);
  sg.rotation.y = rotY;
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.42, 2.25, 1.55), matWoodDark);
  frame.position.y = 1.125;
  sg.add(frame);
  // Rows of colorful books facing the booth
  const palette = [0x6b2f24, 0x2a4b5c, 0x6e5326, 0x3b4d30, 0x4f3257, 0x5c3c28];
  for (let r = 0; r < 5; r++) {
    const sy = 0.28 + r * 0.40;
    for (let b = 0; b < 11; b++) {
      const bh = 0.24 + (b % 3) * 0.04;
      const book = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, bh, 0.11),
        new THREE.MeshStandardMaterial({ color: palette[(r * 5 + b) % palette.length], roughness: 0.85 })
      );
      book.position.set(-0.14, sy, -0.62 + b * 0.125);
      sg.add(book);
    }
  }
  // Warm brass sconce lamp on shelf end (from library-upstairs.jpg)
  const sconce = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.11, 10), new THREE.MeshBasicMaterial({ color: 0xffc66e }));
  sconce.position.set(-0.24, 1.92, -0.72);
  sg.add(sconce);
  rightDiorama.add(sg);
}
addBookshelf(2.55, -0.65);
addBookshelf(2.55,  1.05);

const stacksLight = new THREE.PointLight(0xffb960, 2.2, 5.5, 1.5);
stacksLight.position.set(2.2, 1.85, 0.1);
rightDiorama.add(stacksLight);

// Tall cyan industrial library windows behind the stacks
const cityWinBackdrop = new THREE.Mesh(
  new THREE.PlaneGeometry(5.6, 4.4),
  new THREE.MeshBasicMaterial({ color: 0x0d3847 })
);
cityWinBackdrop.rotation.y = -Math.PI / 2;
cityWinBackdrop.position.set(4.9, 1.9, 0.0);
rightDiorama.add(cityWinBackdrop);

// Vertical & horizontal industrial window mullions
for (let wz = -2.4; wz <= 2.4; wz += 0.8) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.08, 4.4, 0.06), matMetal);
  m.position.set(4.82, 1.9, wz);
  rightDiorama.add(m);
}
for (let wy = 0.5; wy <= 3.5; wy += 0.75) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 5.6), matMetal);
  m.position.set(4.82, wy, 0);
  rightDiorama.add(m);
}
// Distant neon city signs glowing through the tall library windows
const neonSign1 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.35, 0.24), new THREE.MeshBasicMaterial({ color: 0x4ff4ff }));
neonSign1.position.set(5.15, 2.2, -0.9);
rightDiorama.add(neonSign1);
const neonSign2 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.95, 0.22), new THREE.MeshBasicMaterial({ color: 0xff4fd8 }));
neonSign2.position.set(5.15, 2.45, 0.85);
rightDiorama.add(neonSign2);
scene.add(rightDiorama);

/* ── 5. Back Wall (Behind Listener: Wood Paneling + Foam + Headphones + Vent) ─ */
const backWallMain = new THREE.Mesh(new THREE.BoxGeometry(W + 0.16, H, 0.08), matWoodDark);
backWallMain.position.set(0, H / 2, Z_BACK + 0.04);
scene.add(backWallMain);

// Acoustic foam panel on back wall
const backFoam = new THREE.Mesh(new THREE.BoxGeometry(1.55, 1.25, 0.04), matFoam);
backFoam.position.set(-0.22, 1.36, Z_BACK - 0.02);
scene.add(backFoam);

// Vintage over-ear headphones hanging on brass hook (from library-upstairs.jpg)
const hpGrp = new THREE.Group();
hpGrp.position.set(0.84, 1.48, Z_BACK - 0.04);
const hpHook = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.08, 10), matBrass);
hpHook.rotation.x = Math.PI / 2;
hpHook.position.set(0, 0.08, -0.02);
hpGrp.add(hpHook);
const hpBand = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.012, 10, 24, Math.PI), matMetal);
hpBand.position.set(0, 0.01, -0.04);
hpGrp.add(hpBand);
for (const hx of [-0.082, 0.082]) {
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.036, 16), matWoodDesk);
  cup.rotation.z = Math.PI / 2;
  cup.position.set(hx, -0.015, -0.04);
  hpGrp.add(cup);
}
// Coiled cord hanging down
const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.45, 8), matMetal);
cord.position.set(-0.082, -0.25, -0.03);
hpGrp.add(cord);
scene.add(hpGrp);

// Small industrial vent box near floor (from library-upstairs.jpg)
const ventBox = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.30, 0.14), matMetal);
ventBox.position.set(1.06, 0.24, Z_BACK - 0.07);
scene.add(ventBox);

/* ── VR Floating Holographic 2-Column Phosphor Reader ──────────────── */
const vrReaderCanvas = document.createElement("canvas");
vrReaderCanvas.width = 1600;
vrReaderCanvas.height = 1024;
const vrReaderCtx = vrReaderCanvas.getContext("2d");
const vrReaderTex = new THREE.CanvasTexture(vrReaderCanvas);
vrReaderTex.colorSpace = THREE.SRGBColorSpace;

const HOLO_W = 1.62, HOLO_H = 1.04;
const vrHoloGroup = new THREE.Group();
vrHoloGroup.position.set(0, 1.48, -0.34);
vrHoloGroup.visible = false;
scene.add(vrHoloGroup);

const vrReaderMesh = new THREE.Mesh(
  new THREE.PlaneGeometry(HOLO_W, HOLO_H),
  new THREE.MeshBasicMaterial({ map: vrReaderTex, transparent: true, opacity: 0.96, side: THREE.DoubleSide })
);
vrHoloGroup.add(vrReaderMesh);

// Glowing holographic outer frame & corner brackets
const holoBorderMat = new THREE.MeshBasicMaterial({ color: 0x7dffa0, transparent: true, opacity: 0.55 });
const holoCornerMat = new THREE.MeshBasicMaterial({ color: 0x7df0ff, transparent: true, opacity: 0.92 });
const bw = HOLO_W + 0.04, bh = HOLO_H + 0.04, bt = 0.008;
for (const sy of [-bh / 2, bh / 2]) {
  const bar = new THREE.Mesh(new THREE.BoxGeometry(bw, bt, bt), holoBorderMat);
  bar.position.set(0, sy, 0.004);
  vrHoloGroup.add(bar);
}
for (const sx of [-bw / 2, bw / 2]) {
  const bar = new THREE.Mesh(new THREE.BoxGeometry(bt, bh, bt), holoBorderMat);
  bar.position.set(sx, 0, 0.004);
  vrHoloGroup.add(bar);
}
for (const sx of [-1, 1]) {
  for (const sy of [-1, 1]) {
    const ch = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.016, 0.014), holoCornerMat);
    ch.position.set(sx * (bw / 2 - 0.045), sy * (bh / 2 + 0.004), 0.008);
    vrHoloGroup.add(ch);
    const cv = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.11, 0.014), holoCornerMat);
    cv.position.set(sx * (bw / 2 + 0.004), sy * (bh / 2 - 0.045), 0.008);
    vrHoloGroup.add(cv);
  }
}

// Faint holographic projection beams rising from the terminal screen to the hologram
const holoBeamGroup = new THREE.Group();
holoBeamGroup.visible = false;
const beamMat = new THREE.LineBasicMaterial({ color: 0x7dffa0, transparent: true, opacity: 0.32 });
const termOrigin = new THREE.Vector3(0.82, 1.00, -0.66);
const holoTargets = [
  new THREE.Vector3(-HOLO_W / 2, 1.48 - HOLO_H / 2, -0.34),
  new THREE.Vector3( HOLO_W / 2, 1.48 - HOLO_H / 2, -0.34),
  new THREE.Vector3(-HOLO_W / 2, 1.48 + HOLO_H / 2, -0.34),
  new THREE.Vector3( HOLO_W / 2, 1.48 + HOLO_H / 2, -0.34),
];
holoTargets.forEach((dst) => {
  const g = new THREE.BufferGeometry().setFromPoints([termOrigin, dst]);
  holoBeamGroup.add(new THREE.Line(g, beamMat));
});
scene.add(holoBeamGroup);

function setVrHoloVisible(on) {
  vrHoloGroup.visible = on;
  holoBeamGroup.visible = on;
}

let vrScrollY = 0;
let vrMaxScroll = 0;
let vrReaderDirty = true;

function wrapLines(ctx, text, maxW) {
  const words = text.split(" ");
  const lines = [];
  let line = "";
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function drawVrReader() {
  vrReaderDirty = false;
  const ctx = vrReaderCtx;
  const CW = 1600, CH = 1024;
  ctx.fillStyle = "#02160a";
  ctx.fillRect(0, 0, CW, CH);
  ctx.strokeStyle = "#7dffa0";
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, CW - 20, CH - 20);

  // Header bar
  ctx.fillStyle = "rgba(125,255,160,0.09)";
  ctx.fillRect(12, 12, CW - 24, 62);
  ctx.fillStyle = "#7dffa0";
  ctx.font = "700 24px 'IBM Plex Mono', monospace";
  ctx.fillText("LONGPLAY://CYBERSOUND — BOOTH TERMINAL (VR)", 34, 52);
  ctx.fillStyle = "#7df0ff";
  ctx.fillText("[TRIGGER: CLOSE / PLAY]  [RIGHT STICK: SCROLL]", 900, 52);

  // Divider between left essay column (x: 24..1060) and right sidebar (x: 1080..1576)
  ctx.strokeStyle = "rgba(125,255,160,0.28)";
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(1072, 76); ctx.lineTo(1072, CH - 16); ctx.stroke();

  // Left Column: Essay (clipped)
  ctx.save();
  ctx.beginPath();
  ctx.rect(24, 84, 1036, CH - 104);
  ctx.clip();

  let y = 128 - vrScrollY;
  ctx.fillStyle = "#b8ffcb";
  ctx.font = "700 38px 'IBM Plex Mono', monospace";
  ctx.fillText("Как звучит киберпанк?", 40, y);
  y += 56;

  for (const blk of essayBlocks) {
    if (blk.kind === "h2" || blk.kind === "h3") {
      y += 14;
      ctx.fillStyle = "#b8ffcb";
      ctx.font = "700 28px 'IBM Plex Mono', monospace";
      for (const ln of wrapLines(ctx, blk.text, 980)) {
        if (y > 60 && y < CH + 40) ctx.fillText(ln, 40, y);
        y += 38;
      }
      y += 8;
    } else if (blk.kind === "track") {
      ctx.fillStyle = blk.idx === currentTrack ? "#7df0ff" : "#7dffa0";
      ctx.font = "700 23px 'IBM Plex Mono', monospace";
      if (y > 60 && y < CH + 40) ctx.fillText(`[${blk.text}]`, 44, y);
      y += 40;
    } else if (blk.kind === "img") {
      if (blk.loaded && blk.img.naturalWidth > 0 && blk.img.naturalHeight > 0) {
        const aspect = blk.img.naturalWidth / blk.img.naturalHeight;
        let dw = Math.min(920, blk.img.naturalWidth);
        let dh = dw / aspect;
        if (dh > 420) {
          dh = 420;
          dw = dh * aspect;
        }
        const ix = 40 + (960 - dw) / 2;
        if (y + dh > 70 && y < CH + 40) {
          ctx.drawImage(blk.img, ix, y, dw, dh);
          ctx.strokeStyle = "rgba(125,255,160,0.45)";
          ctx.lineWidth = 2;
          ctx.strokeRect(ix, y, dw, dh);
        }
        y += dh + 26;
      }
    } else {
      ctx.fillStyle = "rgba(175,255,198,0.94)";
      ctx.font = "400 24px 'IBM Plex Mono', monospace";
      for (const ln of wrapLines(ctx, blk.text, 980)) {
        if (y > 60 && y < CH + 40) ctx.fillText(ln, 40, y);
        y += 34;
      }
      y += 14;
    }
  }
  vrMaxScroll = Math.max(0, (y + vrScrollY) - (CH - 60));
  ctx.restore();

  // Right Column: Video Thumbnail Feed + Controls + Tracklist
  const sx = 1096, sw = 472;
  ctx.fillStyle = "rgba(125,255,160,0.7)";
  ctx.font = "600 18px 'IBM Plex Mono', monospace";
  ctx.fillText("VIDEO FEED (VR PREVIEW)", sx, 108);

  // Thumbnail box (16:9)
  ctx.fillStyle = "#010906";
  ctx.fillRect(sx, 120, sw, 265);
  if (activeThumbImg && currentTrack >= 0) {
    ctx.drawImage(activeThumbImg, sx, 120, sw, 265);
    ctx.fillStyle = "rgba(0,0,0,0.22)";
    for (let sy = 120; sy < 385; sy += 6) ctx.fillRect(sx, sy, sw, 2);
  } else {
    ctx.fillStyle = "rgba(125,255,160,0.55)";
    ctx.font = "600 20px 'IBM Plex Mono', monospace";
    ctx.fillText("-- NO SIGNAL --", sx + 140, 255);
  }
  ctx.strokeStyle = "rgba(125,255,160,0.35)";
  ctx.strokeRect(sx, 120, sw, 265);

  const item = currentTrack >= 0 ? QUEUE[currentTrack] : null;
  ctx.fillStyle = "#b8ffcb";
  ctx.font = "600 20px 'IBM Plex Mono', monospace";
  ctx.fillText(item ? (isPlaying ? `▶ ${item.title}` : `❚❚ ${item.title}`).slice(0, 34) : "Pick a track below", sx, 420);

  // Control buttons row (y: 438..492)
  const ctrlLabels = ["⏮ PREV", isPlaying ? "❚❚ PAUSE" : "▶ PLAY", "⏭ NEXT", "× CLOSE"];
  const bw = (sw - 24) / 4;
  ctrlLabels.forEach((lbl, i) => {
    const bx = sx + i * (bw + 8);
    ctx.fillStyle = i === 3 ? "rgba(255,90,90,0.18)" : "rgba(125,255,160,0.12)";
    ctx.fillRect(bx, 438, bw, 46);
    ctx.strokeStyle = i === 3 ? "#ff7a7a" : "#7dffa0";
    ctx.strokeRect(bx, 438, bw, 46);
    ctx.fillStyle = i === 3 ? "#ffb0b0" : "#b8ffcb";
    ctx.font = "700 17px 'IBM Plex Mono', monospace";
    ctx.fillText(lbl, bx + 12, 467);
  });

  // Tracklist (y: 510..990)
  let ty = 528;
  QUEUE.slice(0, 14).forEach((q, idx) => {
    const active = idx === currentTrack;
    if (active) {
      ctx.fillStyle = "rgba(125,240,255,0.16)";
      ctx.fillRect(sx, ty - 22, sw, 30);
    }
    ctx.fillStyle = active ? "#7df0ff" : "rgba(125,255,160,0.88)";
    ctx.font = "400 18px 'IBM Plex Mono', monospace";
    ctx.fillText(`${String(idx + 1).padStart(2, "0")}. ${q.title.slice(0, 34)}`, sx + 8, ty);
    ty += 33;
  });

  vrReaderTex.needsUpdate = true;
}

function positionVrReader() {
  // Anchored cleanly in open air in front of the desk so nothing ever clips through it.
  // Step back in the booth if you want to take in the full holographic screen.
  vrHoloGroup.position.set(0, 1.48, -0.34);
  vrHoloGroup.rotation.set(0, 0, 0);
}

/* ── Open / Close Reader (Desktop HTML vs. VR 3D Panel) ────────────── */
function setReaderOpen(open) {
  readerOpen = open;
  if (renderer.xr.isPresenting) {
    readerEl.hidden = true;
    document.body.classList.remove("reader-open");
    setVrHoloVisible(open);
    if (open) {
      positionVrReader();
      drawVrReader();
    }
  } else {
    setVrHoloVisible(false);
    readerEl.hidden = !open;
    document.body.classList.toggle("reader-open", open);
    crtPip.hidden = open || !pipOpen;
    if (open) readerScroll.focus();
  }
  btnRead.classList.toggle("active", open);
  syncYoutubeDock();
}

btnRead.addEventListener("click", () => setReaderOpen(!readerOpen));
btnCloseReader.addEventListener("click", () => setReaderOpen(false));
btnPlay.addEventListener("click", togglePlay);
tPlay.addEventListener("click", togglePlay);
btnPrev.addEventListener("click", () => playTrack((currentTrack - 1 + QUEUE.length) % QUEUE.length));
tPrev.addEventListener("click", () => playTrack((currentTrack - 1 + QUEUE.length) % QUEUE.length));
btnNext.addEventListener("click", () => playTrack((currentTrack + 1) % QUEUE.length));
tNext.addEventListener("click", () => playTrack((currentTrack + 1) % QUEUE.length));

function toggleStand() {
  isStanding = !isStanding;
  btnSit.textContent = isStanding ? "Sit" : "Stand";
  btnSit.classList.toggle("active", isStanding);
}
btnSit.addEventListener("click", toggleStand);

/* ── Desktop Controls: WASD Movement + Drag Look + Click Raycast ───── */
const keys = new Set();
window.addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === "Escape") {
    if (readerOpen) { setReaderOpen(false); return; }
    if (pipOpen) { setPipOpen(false); return; }
  }
  if (readerOpen) return;
  const k = e.key.toLowerCase();
  if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(k)) {
    keys.add(k);
  } else if (k === "r") {
    setReaderOpen(true);
  } else if (k === "c") {
    toggleStand();
  } else if (k === " ") {
    e.preventDefault();
    togglePlay();
  }
});
window.addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));
window.addEventListener("blur", () => keys.clear());

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let dragging = false;
let dragMoved = false;
let lastX = 0, lastY = 0;

function pickDesktop(clientX, clientY) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(interactables, false);
  return hits.length > 0 ? hits[0].object : null;
}

renderer.domElement.addEventListener("pointerdown", (e) => {
  if (readerOpen) return;
  dragging = true;
  dragMoved = false;
  lastX = e.clientX;
  lastY = e.clientY;
});

window.addEventListener("pointermove", (e) => {
  if (readerOpen || renderer.xr.isPresenting) return;
  if (dragging) {
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    if (Math.abs(dx) + Math.abs(dy) > 3) dragMoved = true;
    lastX = e.clientX;
    lastY = e.clientY;
    camYaw -= dx * 0.0038;
    camPitch = Math.max(-1.05, Math.min(1.05, camPitch - dy * 0.0038));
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
  if (!dragMoved && !readerOpen && !renderer.xr.isPresenting) {
    const hit = pickDesktop(e.clientX, e.clientY);
    if (hit && hit.userData.interact) hit.userData.interact.onClick();
  }
});

/* ── Walkable Floor Clamping ───────────────────────────────────────── */
function clampRigToBooth() {
  rig.position.x = Math.max(-1.12, Math.min(1.12, rig.position.x));
  rig.position.z = Math.max(-0.14, Math.min(1.04, rig.position.z));
}

/* ── WebXR Controllers & Laser Pointer ─────────────────────────────── */
const vrControllers = [];
const laserGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -4)]);
const laserMat = new THREE.LineBasicMaterial({ color: 0x7df0ff, transparent: true, opacity: 0.7 });

for (let i = 0; i < 2; i++) {
  const ctrl = renderer.xr.getController(i);
  const line = new THREE.Line(laserGeo, laserMat);
  ctrl.add(line);
  ctrl.addEventListener("selectstart", () => handleVrSelect(ctrl));
  rig.add(ctrl);
  vrControllers.push(ctrl);
}

const tmpMat4 = new THREE.Matrix4();
function handleVrSelect(ctrl) {
  tmpMat4.identity().extractRotation(ctrl.matrixWorld);
  raycaster.ray.origin.setFromMatrixPosition(ctrl.matrixWorld);
  raycaster.ray.direction.set(0, 0, -1).applyMatrix4(tmpMat4);

  if (vrHoloGroup.visible) {
    const rHits = raycaster.intersectObject(vrReaderMesh, false);
    if (rHits.length > 0 && rHits[0].uv) {
      const u = rHits[0].uv.x;
      const v = 1 - rHits[0].uv.y;
      const cx = u * 1600;
      const cy = v * 1024;
      // Right column controls row (x: 1096..1568, y: 438..484)
      if (cx >= 1096 && cx <= 1568 && cy >= 438 && cy <= 488) {
        const idx = Math.floor(((cx - 1096) / 472) * 4);
        if (idx === 0) playTrack((currentTrack - 1 + QUEUE.length) % QUEUE.length);
        else if (idx === 1) togglePlay();
        else if (idx === 2) playTrack((currentTrack + 1) % QUEUE.length);
        else setReaderOpen(false);
        return;
      }
      // Right column tracklist (x: 1096..1568, y: 500..990)
      if (cx >= 1096 && cx <= 1568 && cy >= 500 && cy <= 990) {
        const tIdx = Math.floor((cy - 504) / 33);
        if (tIdx >= 0 && tIdx < Math.min(14, QUEUE.length)) {
          playTrack(tIdx);
          return;
        }
      }
      // Header bar click closes
      if (cy < 78) {
        setReaderOpen(false);
        return;
      }
      return;
    }
  }

  const hits = raycaster.intersectObjects(interactables, false);
  if (hits.length > 0 && hits[0].object.userData.interact) {
    hits[0].object.userData.interact.onClick();
  }
}

/* ── VR Button (only shown when immersive-vr is actually supported) ── */
if (navigator.xr && navigator.xr.isSessionSupported) {
  navigator.xr.isSessionSupported("immersive-vr").then((ok) => {
    if (!ok) return;
    const btn = VRButton.createButton(renderer);
    btn.id = "vr";
    vrSlot.appendChild(btn);
  }).catch(() => {});
}

renderer.xr.addEventListener("sessionstart", () => {
  camera.position.set(0, 0, 0);
  rig.position.set(0, 0, 0.42);
  setPipOpen(false);
  if (readerOpen) {
    readerEl.hidden = true;
    document.body.classList.remove("reader-open");
    setVrHoloVisible(true);
    positionVrReader();
    drawVrReader();
  }
  syncYoutubeDock();
});

renderer.xr.addEventListener("sessionend", () => {
  setVrHoloVisible(false);
  camera.position.set(0, eyeY, 0);
  if (readerOpen) {
    readerEl.hidden = false;
    document.body.classList.add("reader-open");
  }
  syncYoutubeDock();
});

/* ── Main Animation Loop ───────────────────────────────────────────── */
const clock = new THREE.Clock();
let crtTick = 0;
const moveFwd = new THREE.Vector3();
const moveRight = new THREE.Vector3();

renderer.setAnimationLoop(() => {
  const dt = Math.min(0.05, clock.getDelta());
  const elapsed = clock.elapsedTime;

  // Desktop look + smooth sit/stand + WASD movement
  if (!renderer.xr.isPresenting) {
    const targetEye = isStanding ? EYE_STAND : EYE_SEAT;
    eyeY += (targetEye - eyeY) * Math.min(1, dt * 8);
    camera.position.set(0, eyeY, 0);
    camera.rotation.order = "YXZ";
    camera.rotation.y = camYaw;
    camera.rotation.x = camPitch;

    if (!readerOpen && keys.size > 0) {
      let f = 0, s = 0;
      if (keys.has("w") || keys.has("arrowup")) f += 1;
      if (keys.has("s") || keys.has("arrowdown")) f -= 1;
      if (keys.has("d") || keys.has("arrowright")) s += 1;
      if (keys.has("a") || keys.has("arrowleft")) s -= 1;
      if (f !== 0 || s !== 0) {
        const len = Math.hypot(f, s);
        const speed = 1.45 * dt;
        rig.position.x += ((-Math.sin(camYaw) * f + Math.cos(camYaw) * s) / len) * speed;
        rig.position.z += ((-Math.cos(camYaw) * f - Math.sin(camYaw) * s) / len) * speed;
        clampRigToBooth();
      }
    }
  } else {
    // Quest VR thumbstick locomotion (left stick walk, right stick turn or scroll reader)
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
          const spd = 1.35 * dt;
          rig.position.addScaledVector(moveFwd, -ay * spd);
          rig.position.addScaledVector(moveRight, ax * spd);
          clampRigToBooth();
        } else if (src.handedness === "right") {
          if (vrHoloGroup.visible && ay !== 0) {
            vrScrollY = Math.max(0, Math.min(vrMaxScroll, vrScrollY + ay * 520 * dt));
            vrReaderDirty = true;
          }
          if (ax !== 0) {
            rig.rotation.y -= ax * 1.65 * dt;
          }
        }
      }
    }
    if (vrHoloGroup.visible && vrReaderDirty) drawVrReader();
  }

  // Vinyl platter & tonearm animation
  if (isPlaying) platterGrp.rotation.y -= dt * 3.45;
  const targetArmY = isPlaying ? -0.44 : 0.04;
  tonearmPivot.rotation.y += (targetArmY - tonearmPivot.rotation.y) * Math.min(1, dt * 6);

  // Subtle neon pulse & animated textures (~20fps for crisp performance)
  neonLight.intensity = 1.78 + Math.sin(elapsed * 4.2) * 0.10;
  crtTick += dt;
  if (crtTick >= 0.05) {
    drawCrtScreen(elapsed);
    drawVUMeters(elapsed);
    drawRainGlass(crtTick);
    crtTick = 0;
  }

  renderer.render(scene, camera);
});

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

/* ── Boot ──────────────────────────────────────────────────────────── */
statusEl.style.display = "none";
loadEssay();
loadYouTubeAPI();
updateTrackUI();
