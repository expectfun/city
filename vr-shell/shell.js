// Shared Persistent WebXR Multi-Scene Shell for expectfun/city
// Owns ONE WebGLRenderer + ONE persistent immersive-vr session and swaps
// lazy-loaded 3D scene modules (core <-> vault <-> skybridge) with smooth
// in-VR black fades and full GPU/audio disposal on each switch.
import * as THREE from "../daemon-core/vendor/three.module.js";
import { VRButton } from "../daemon-core/vendor/VRButton.js";

/* ── Hold parent 2D city shell soundtrack while in 3D/VR ───────────── */
export function holdCity(on) {
  try {
    const api = window.parent !== window ? window.parent.__CITY_AUDIO_API__ : null;
    if (api && api.hold) api.hold(on);
  } catch (_) {}
}
holdCity(true);
window.addEventListener("pagehide", () => holdCity(false));
window.addEventListener("pageshow", (e) => { if (e.persisted) holdCity(true); });

/* ── DOM Elements ──────────────────────────────────────────────────── */
const $ = (id) => document.getElementById(id);
const statusEl = $("status");
const hoverTipEl = $("hover-tip");
const bannerEl = $("zone-banner");
const hudEl = $("hud");
const hudActionsEl = $("hud-actions");
const vrSlot = $("vrslot");
const fadeEl = $("fade");
const vrPromptEl = $("vr-prompt");
const btnEnterVrDrop = $("btnEnterVrDrop");
const btnFlat3d = $("btnFlat3d");

/* ── Renderer, Camera, Rig & In-VR Fade Sphere ─────────────────────── */
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.xr.enabled = true;
try { renderer.xr.setReferenceSpaceType("local-floor"); } catch (_) {
  try { renderer.xr.setReferenceSpaceType("local"); } catch (__) {}
}
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x04080d);

const camera = new THREE.PerspectiveCamera(64, window.innerWidth / window.innerHeight, 0.05, 320);
const rig = new THREE.Group();
rig.add(camera);
scene.add(rig);

// In-VR black fade sphere attached to camera so scene transitions fade smoothly inside the headset
const vrFadeMat = new THREE.MeshBasicMaterial({
  color: 0x000000, transparent: true, opacity: 0.0,
  side: THREE.BackSide, depthTest: false, depthWrite: false,
});
const vrFadeSphere = new THREE.Mesh(new THREE.SphereGeometry(0.35, 12, 8), vrFadeMat);
vrFadeSphere.renderOrder = 999;
vrFadeSphere.visible = false;
camera.add(vrFadeSphere);

let vrFadeAlpha = 0.0;
let vrFadeTarget = 0.0;

/* ── Persistent Desktop & WebXR Input ──────────────────────────────── */
const keys = new Set();
window.addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright", "shift"].includes(k)) keys.add(k);
  if (activeScene && activeScene.onKeyDown) activeScene.onKeyDown(k, e);
});
window.addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));
window.addEventListener("blur", () => keys.clear());

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let dragging = false, dragMoved = false, lastX = 0, lastY = 0;

function pickDesktopHit(cx, cy) {
  if (!activeScene || !activeScene.interactables || activeScene.interactables.length === 0) return null;
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((cx - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((cy - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(activeScene.interactables, false);
  return hits.length > 0 ? hits[0] : null;
}

renderer.domElement.addEventListener("pointerdown", (e) => {
  dragging = true; dragMoved = false; lastX = e.clientX; lastY = e.clientY;
});
window.addEventListener("pointermove", (e) => {
  if (renderer.xr.isPresenting || !activeScene) return;
  if (dragging) {
    const dx = e.clientX - lastX, dy = e.clientY - lastY;
    if (Math.abs(dx) + Math.abs(dy) > 3) dragMoved = true;
    lastX = e.clientX; lastY = e.clientY;
    if (activeScene.onDragLook) activeScene.onDragLook(dx, dy);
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
  if (!dragMoved && !renderer.xr.isPresenting && activeScene) {
    const hit = pickDesktopHit(e.clientX, e.clientY);
    if (hit && hit.object.userData.interact) {
      hit.object.userData.interact.onClick(hit);
    }
  }
});

// Persistent WebXR controllers + laser pointers
const laserGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -6)]);
const laserMat = new THREE.LineBasicMaterial({ color: 0x7df0ff, transparent: true, opacity: 0.68 });
const tmpMat4 = new THREE.Matrix4();
for (let i = 0; i < 2; i++) {
  const ctrl = renderer.xr.getController(i);
  ctrl.add(new THREE.Line(laserGeo, laserMat));
  ctrl.addEventListener("selectstart", () => {
    if (switching || !activeScene || !activeScene.interactables) return;
    tmpMat4.identity().extractRotation(ctrl.matrixWorld);
    raycaster.ray.origin.setFromMatrixPosition(ctrl.matrixWorld);
    raycaster.ray.direction.set(0, 0, -1).applyMatrix4(tmpMat4);
    const hits = raycaster.intersectObjects(activeScene.interactables, false);
    if (hits.length > 0 && hits[0].object.userData.interact) {
      hits[0].object.userData.interact.onClick(hits[0]);
    }
  });
  rig.add(ctrl);
}

/* ── VR Button & Headset Detection ─────────────────────────────────── */
let xrSupported = false;
async function detectXR() {
  try {
    if (navigator.xr && navigator.xr.isSessionSupported) {
      xrSupported = await navigator.xr.isSessionSupported("immersive-vr");
    }
  } catch (_) {
    xrSupported = false;
  }
  if (xrSupported && vrSlot) {
    try {
      const btn = VRButton.createButton(renderer);
      btn.id = "vr";
      vrSlot.appendChild(btn);
    } catch (_) {}
  }
}

async function enterImmersiveVR() {
  if (!navigator.xr) return false;
  try {
    const session = await navigator.xr.requestSession("immersive-vr", {
      optionalFeatures: ["local-floor", "bounded-floor", "hand-tracking"],
    });
    await renderer.xr.setSession(session);
    return true;
  } catch (_) {
    return false;
  }
}

renderer.xr.addEventListener("sessionstart", () => {
  if (vrPromptEl) vrPromptEl.hidden = true;
  if (activeScene && activeScene.onSessionStart) activeScene.onSessionStart();
});
renderer.xr.addEventListener("sessionend", () => {
  if (activeScene && activeScene.onSessionEnd) activeScene.onSessionEnd();
});

/* ── Lazy Scene Registry & GPU Disposal ────────────────────────────── */
const SCENE_LOADERS = {
  core:      () => import("./scene-core.js?v=1"),
  vault:     () => import("./scene-vault.js?v=1"),
  skybridge: () => import("./scene-skybridge.js?v=1"),
};

let activeScene = null;
let activeName = "";
let switching = false;

function disposeObject3D(root) {
  root.traverse((obj) => {
    if (obj.geometry) obj.geometry.dispose();
    if (obj.material) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        for (const k of Object.keys(m)) {
          const val = m[k];
          if (val && val.isTexture) val.dispose();
        }
        if (m.uniforms) {
          for (const u of Object.values(m.uniforms)) {
            if (u && u.value && u.value.isTexture) u.value.dispose();
          }
        }
        m.dispose();
      }
    }
  });
}

function setBanner(text) {
  if (bannerEl) bannerEl.textContent = text || "";
}

function setHudButtons(items) {
  if (!hudActionsEl) return;
  hudActionsEl.innerHTML = "";
  for (const it of items) {
    if (it.href) {
      const a = document.createElement("a");
      a.href = it.href;
      a.textContent = it.label;
      if (it.title) a.title = it.title;
      if (it.style) a.setAttribute("style", it.style);
      a.addEventListener("click", (e) => {
        if (it.sceneTarget) {
          e.preventDefault();
          switchScene(it.sceneTarget);
        } else {
          holdCity(false);
        }
      });
      hudActionsEl.appendChild(a);
    } else {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = it.label;
      if (it.id) b.id = it.id;
      if (it.title) b.title = it.title;
      if (it.active) b.classList.add("active");
      if (it.style) b.setAttribute("style", it.style);
      b.addEventListener("click", () => it.onClick(b));
      hudActionsEl.appendChild(b);
    }
  }
}

function exitTo2D(href) {
  if (switching) return;
  switching = true;
  if (fadeEl) fadeEl.classList.remove("clear");
  vrFadeTarget = 1.0;
  holdCity(false);
  const go = () => { window.location.href = href; };
  if (renderer.xr.isPresenting) {
    const s = renderer.xr.getSession();
    if (s) {
      s.end().catch(() => {}).finally(() => setTimeout(go, 250));
      return;
    }
  }
  setTimeout(go, 360);
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function switchScene(name, opts = {}) {
  if (switching || !SCENE_LOADERS[name]) return;
  switching = true;
  hoverTipEl.classList.remove("show");
  renderer.domElement.classList.remove("hover-hit");

  const inVR = renderer.xr.isPresenting;
  if (activeScene) {
    if (inVR) vrFadeTarget = 1.0;
    else if (fadeEl) fadeEl.classList.remove("clear");
    await wait(360);
    try { if (activeScene.dispose) activeScene.dispose(); } catch (_) {}
    if (activeScene.root) {
      scene.remove(activeScene.root);
      disposeObject3D(activeScene.root);
    }
    activeScene = null;
  }

  if (statusEl && !inVR) {
    statusEl.style.display = "grid";
    statusEl.textContent = name === "core" ? "cityd :: initializing core…"
      : name === "vault" ? "Descending to Deep Cistern…"
      : "Pressurizing Sector 9 airlock…";
  }

  try {
    const mod = await SCENE_LOADERS[name]();
    rig.position.set(0, 0, 0);
    rig.rotation.set(0, 0, 0);
    camera.rotation.set(0, 0, 0);
    scene.fog = null;

    const ctx = {
      THREE, renderer, scene, camera, rig, keys,
      isVR: () => renderer.xr.isPresenting,
      switchScene, exitTo2D, setBanner, setHudButtons,
      setLaserColor: (hex) => laserMat.color.setHex(hex),
      holdCity,
      opts,
    };

    const inst = await mod.createScene(ctx);
    activeScene = inst;
    activeName = name;
    if (inst.root) scene.add(inst.root);
    if (renderer.xr.isPresenting && inst.onSessionStart) inst.onSessionStart();

    if (statusEl) statusEl.style.display = "none";
    vrFadeTarget = 0.0;
    if (fadeEl) requestAnimationFrame(() => fadeEl.classList.add("clear"));
  } catch (err) {
    if (statusEl && !renderer.xr.isPresenting) {
      statusEl.style.display = "grid";
      statusEl.textContent = "scene :: error — " + (err?.message || String(err));
    }
  } finally {
    switching = false;
  }
}

/* ── Main Persistent Animation Loop ────────────────────────────────── */
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(0.05, clock.getDelta());
  const t = clock.elapsedTime;

  // Smooth in-VR black fade sphere
  if (Math.abs(vrFadeAlpha - vrFadeTarget) > 0.004) {
    vrFadeAlpha += (vrFadeTarget - vrFadeAlpha) * Math.min(1, dt * 8.0);
  } else {
    vrFadeAlpha = vrFadeTarget;
  }
  vrFadeSphere.visible = renderer.xr.isPresenting && vrFadeAlpha > 0.008;
  vrFadeMat.opacity = vrFadeAlpha;

  if (activeScene && activeScene.update) {
    activeScene.update(dt, t);
  }
  renderer.render(scene, camera);
});

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

/* ── Boot Entrypoint ───────────────────────────────────────────────── */
export async function bootShell(defaultScene = "core") {
  const params = new URLSearchParams(window.location.search);
  const initial = SCENE_LOADERS[params.get("scene")] ? params.get("scene") : defaultScene;
  await detectXR();

  // If on a VR headset opening `core`, pause at the top of the shaft and offer
  // [ ENTER VR & DROP ] vs [ 3D BROWSER ] so the user experiences the drop in immersive VR!
  if (xrSupported && initial === "core" && vrPromptEl && btnEnterVrDrop && btnFlat3d) {
    await switchScene("core", { waitToDrop: true });
    vrPromptEl.hidden = false;
    btnEnterVrDrop.addEventListener("click", async () => {
      vrPromptEl.hidden = true;
      await enterImmersiveVR();
      if (activeScene && activeScene.startDrop) activeScene.startDrop();
    }, { once: true });
    btnFlat3d.addEventListener("click", () => {
      vrPromptEl.hidden = true;
      if (activeScene && activeScene.startDrop) activeScene.startDrop();
    }, { once: true });
  } else {
    await switchScene(initial, { waitToDrop: false });
  }
}
