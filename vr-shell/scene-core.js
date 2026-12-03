// cityd Core — Lazy WebXR Scene Plugin for the Persistent VR Shell
// Finite 4-flight Overlook Well shaft + 7.5s descent (works in BOTH Desktop 3D and Immersive VR!)
// into the dark reflecting core chamber with seamless in-VR portals to Vault & Skybridge.
export async function createScene(ctx) {
  const { THREE, renderer, scene, camera, rig, keys, isVR, switchScene, exitTo2D, setBanner, setHudButtons, setLaserColor, opts } = ctx;
  const root = new THREE.Group();
  const interactables = [];

  const WHITE = [0.85, 0.86, 0.86];
  const TEAL = [0.02, 0.28, 0.34];
  const FOG = [0.004, 0.014, 0.022];
  const STRIP = [0.75 * 5.5, 0.96 * 5.5, 1.0 * 5.5];

  const PORTALS = [
    { name: "Deep Cistern · Vault", scene: "vault", img: "../vault/assets/vault_lightmap.jpg", accent: 0xffb85c },
    { name: "Sector 9 · Skybridge", scene: "skybridge", img: "../pics/rooftop-main.jpg", accent: 0x7df0ff },
    { name: "Station (2D)", href: "station.html", img: "../pics/station-hall.jpg", accent: 0x7df0ff },
    { name: "Street (2D)", href: "street.html", img: "../pics/street-main.jpg", accent: 0xffc56d },
    { name: "Library (2D)", href: "library.html", img: "../pics/library-room.jpg", accent: 0xffc56d },
    { name: "Bar (2D)", href: "bar.html", img: "../pics/bar-neon.jpg", accent: 0x7df0ff },
    { name: "Arcade (2D)", href: "arcade.html", img: "../pics/arcade-main.jpg", accent: 0xffc56d },
    { name: "Terminal · Exit (2D)", href: "daemon.html", img: "../pics/daemon-room.jpg", accent: 0x4bff9c },
  ];

  const [meta, bin, lightmap] = await Promise.all([
    fetch("../daemon-core/assets/module.json").then((r) => r.json()),
    fetch("../daemon-core/assets/module.bin").then((r) => r.arrayBuffer()),
    new THREE.TextureLoader().loadAsync("../daemon-core/assets/lightmap.png"),
  ]);
  const H = meta.moduleHeight;

  scene.background = new THREE.Color().setRGB(...FOG, THREE.LinearSRGBColorSpace);
  scene.fog = new THREE.FogExp2(new THREE.Color().setRGB(...FOG, THREE.LinearSRGBColorSpace), 0.016);
  renderer.toneMappingExposure = 0.85;
  setLaserColor(0x7df0ff);

  root.add(new THREE.AmbientLight(0x163240, 0.75));
  const coreLightCyan = new THREE.PointLight(0x7df0ff, 18, 45, 1.5);
  coreLightCyan.position.set(0, 4.2, 0);
  root.add(coreLightCyan);
  const coreLightAmber = new THREE.PointLight(0xffb454, 12, 35, 1.6);
  coreLightAmber.position.set(0, 2.6, 0);
  root.add(coreLightAmber);

  // Overhead Finite Overlook Well Shaft (4 flights above the chamber)
  lightmap.colorSpace = THREE.NoColorSpace;
  const f32 = new Float32Array(bin);
  const bN = meta.counts.bakedVerts, sN = meta.counts.stripVerts;
  const toYup = (src) => {
    const out = new Float32Array(src.length);
    for (let i = 0; i < src.length; i += 3) {
      out[i] = src[i]; out[i + 1] = src[i + 2]; out[i + 2] = -src[i + 1];
    }
    return out;
  };
  const bakedGeo = new THREE.BufferGeometry();
  bakedGeo.setAttribute("position", new THREE.BufferAttribute(toYup(f32.subarray(0, bN * 3)), 3));
  bakedGeo.setAttribute("uv", new THREE.BufferAttribute(f32.subarray(bN * 3, bN * 5), 2));
  const stripGeo = new THREE.BufferGeometry();
  stripGeo.setAttribute("position", new THREE.BufferAttribute(toYup(f32.subarray(bN * 5, bN * 5 + sN * 3)), 3));

  const bakedMat = new THREE.ShaderMaterial({
    uniforms: {
      uLM: { value: lightmap },
      uScale: { value: meta.lightScale },
      uWhite: { value: new THREE.Vector3(...WHITE) },
      uTeal: { value: new THREE.Vector3(...TEAL) },
      uFog: { value: new THREE.Vector3(...FOG) },
    },
    vertexShader: `varying vec2 vUv; varying float vDist; void main() { vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vDist = length(mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform sampler2D uLM; uniform float uScale; uniform vec3 uWhite, uTeal, uFog; varying vec2 vUv; varying float vDist;
      void main() {
        vec3 lm = texture2D(uLM, vUv).rgb;
        vec3 lit = lm * lm * uScale;
        float t = smoothstep(8.0, 58.0, vDist);
        vec3 col = mix(uWhite, uTeal, t) * lit;
        col = mix(col, uFog, smoothstep(12.0, 78.0, vDist));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const stripMat = new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(...STRIP, THREE.LinearSRGBColorSpace) });

  for (let i = 0; i < 6; i++) {
    const m = new THREE.Mesh(bakedGeo, bakedMat);
    m.position.y = 14 + i * H;
    root.add(m);
    const s = new THREE.Mesh(stripGeo, stripMat);
    s.position.y = 14 + i * H;
    root.add(s);
  }

  // Dark Reflecting Core Chamber Floor & Pulsing Daemon Core
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(24, 48),
    new THREE.MeshStandardMaterial({ color: 0x050c12, roughness: 0.24, metalness: 0.72 })
  );
  floor.rotation.x = -Math.PI / 2;
  root.add(floor);

  for (const [r, col] of [[2.8, 0x7df0ff], [8.6, 0xffb85c], [12.4, 0x265c6b]]) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(r - 0.05, r + 0.05, 64), new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.02;
    root.add(ring);
  }

  const coreGrp = new THREE.Group();
  coreGrp.position.set(0, 3.2, 0);
  const coreIco = new THREE.Mesh(new THREE.IcosahedronGeometry(1.05, 1), new THREE.MeshBasicMaterial({ color: 0x7df0ff, wireframe: true }));
  const coreInner = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), new THREE.MeshBasicMaterial({ color: 0xffb85c }));
  coreGrp.add(coreIco, coreInner);
  root.add(coreGrp);

  // Orbiting Clickable / VR-Triggerable Portals
  const portalGroup = new THREE.Group();
  root.add(portalGroup);
  const loader = new THREE.TextureLoader();

  function makeTagTex(label, accentHex) {
    const c = document.createElement("canvas");
    c.width = 512; c.height = 96;
    const g = c.getContext("2d");
    g.fillStyle = "rgba(4, 10, 16, 0.90)";
    g.fillRect(0, 0, 512, 96);
    g.strokeStyle = accentHex;
    g.lineWidth = 4;
    g.strokeRect(4, 4, 504, 88);
    g.fillStyle = accentHex;
    g.font = "700 32px ui-monospace, monospace";
    g.textAlign = "center";
    g.fillText(label, 256, 60);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  PORTALS.forEach((p, idx) => {
    const ang = (idx / PORTALS.length) * Math.PI * 2;
    const rad = 8.4;
    const pg = new THREE.Group();
    pg.position.set(Math.sin(ang) * rad, 2.35, -Math.cos(ang) * rad);
    pg.lookAt(0, 2.35, 0);

    const frame = new THREE.Mesh(new THREE.BoxGeometry(2.86, 1.72, 0.06), new THREE.MeshBasicMaterial({ color: p.accent }));
    pg.add(frame);

    const screenMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    loader.load(p.img, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      screenMat.map = tex;
      screenMat.needsUpdate = true;
    }, undefined, () => {});
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(2.74, 1.60), screenMat);
    screen.position.z = 0.04;
    pg.add(screen);

    const hex = `#${new THREE.Color(p.accent).getHexString()}`;
    const tag = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.44), new THREE.MeshBasicMaterial({ map: makeTagTex(p.name, hex), transparent: true }));
    tag.position.set(0, -1.16, 0.05);
    pg.add(tag);

    screen.userData.interact = {
      label: p.scene ? `ENTER 3D/VR · ${p.name}` : `EXIT TO 2D · ${p.name}`,
      onClick: () => {
        if (p.scene) switchScene(p.scene);
        else exitTo2D(p.href);
      },
    };
    interactables.push(screen);
    portalGroup.add(pg);
  });

  // Descent State (supports smooth drop in BOTH Desktop 3D and Immersive VR!)
  let dropping = !opts.waitToDrop;
  let dropT = 0;
  const DROP_DUR = 7.5;
  let camYaw = 0, camPitch = -0.35;
  const EYE_H = 1.68;

  if (opts.waitToDrop) {
    rig.position.set(0, 82, 0);
    camera.position.set(0, isVR() ? 0 : EYE_H, 0);
  } else {
    rig.position.set(0, 82, 0);
    camera.position.set(0, isVR() ? 0 : EYE_H, 0);
  }

  function startDrop() {
    dropping = true;
    dropT = 0;
    rig.position.set(0, 82, 0);
  }

  setBanner("CITYD CORE · CLICK ANY PORTAL TO TRAVEL (STAY IN VR FOR VAULT & SKYBRIDGE)");
  setHudButtons([
    { label: "Replay Drop", title: "Replay shaft descent", onClick: startDrop },
    { label: "Deep Cistern ▸", sceneTarget: "vault", href: "vault.html", style: "border-color:rgba(255,190,105,0.55);color:#ffd596;" },
    { label: "Skybridge ▸", sceneTarget: "skybridge", href: "skybridge.html", style: "border-color:rgba(125,240,255,0.55);color:#7df0ff;" },
    { label: "Terminal (2D)", href: "daemon.html" },
    { label: "Station (2D)", href: "station.html" },
  ]);

  const moveFwd = new THREE.Vector3(), moveRight = new THREE.Vector3();

  return {
    root,
    interactables,
    startDrop,
    onDragLook: (dx, dy) => {
      camYaw -= dx * 0.0036;
      camPitch = Math.max(-1.35, Math.min(1.35, camPitch - dy * 0.0036));
    },
    onSessionStart: () => {
      camera.position.set(0, 0, 0);
    },
    onSessionEnd: () => {
      camera.position.set(0, EYE_H, 0);
    },
    update: (dt, t) => {
      coreIco.rotation.y = t * 0.38;
      coreIco.rotation.x = t * 0.22;
      coreInner.rotation.y = -t * 0.65;
      portalGroup.rotation.y = t * 0.045;

      if (dropping) {
        dropT = Math.min(1, dropT + dt / DROP_DUR);
        const ease = 1 - Math.pow(1 - dropT, 2.4);
        rig.position.set(0, THREE.MathUtils.lerp(82, 0, ease), THREE.MathUtils.lerp(0, 5.2, Math.pow(dropT, 3.0)));
        if (!isVR()) {
          camPitch = THREE.MathUtils.lerp(-1.15, -0.05, THREE.MathUtils.smoothstep(dropT, 0.55, 1.0));
        }
        if (dropT >= 1) dropping = false;
      }

      if (!isVR()) {
        camera.position.set(0, EYE_H, 0);
        camera.rotation.order = "YXZ";
        camera.rotation.y = camYaw;
        camera.rotation.x = camPitch;
        if (!dropping && keys.size > 0) {
          let f = 0, s = 0;
          if (keys.has("w") || keys.has("arrowup")) f += 1;
          if (keys.has("s") || keys.has("arrowdown")) f -= 1;
          if (keys.has("d") || keys.has("arrowright")) s += 1;
          if (keys.has("a") || keys.has("arrowleft")) s -= 1;
          if (f !== 0 || s !== 0) {
            const len = Math.hypot(f, s), spd = 3.5 * dt;
            rig.position.x += ((-Math.sin(camYaw) * f + Math.cos(camYaw) * s) / len) * spd;
            rig.position.z += ((-Math.cos(camYaw) * f - Math.sin(camYaw) * s) / len) * spd;
            const r = Math.hypot(rig.position.x, rig.position.z);
            if (r > 13.5) { rig.position.x *= 13.5 / r; rig.position.z *= 13.5 / r; }
          }
        }
      } else if (!dropping) {
        const session = renderer.xr.getSession();
        if (session) {
          for (const src of session.inputSources) {
            const gp = src.gamepad;
            if (!gp || gp.axes.length < 4) continue;
            const ax = Math.abs(gp.axes[2]) > 0.16 ? gp.axes[2] : 0;
            const ay = Math.abs(gp.axes[3]) > 0.16 ? gp.axes[3] : 0;
            if (src.handedness === "left" && (ax !== 0 || ay !== 0)) {
              camera.getWorldDirection(moveFwd);
              moveFwd.y = 0; moveFwd.normalize();
              moveRight.set(-moveFwd.z, 0, moveFwd.x);
              rig.position.addScaledVector(moveFwd, -ay * 3.0 * dt);
              rig.position.addScaledVector(moveRight, ax * 3.0 * dt);
              const r = Math.hypot(rig.position.x, rig.position.z);
              if (r > 13.5) { rig.position.x *= 13.5 / r; rig.position.z *= 13.5 / r; }
            } else if (src.handedness === "right" && ax !== 0) {
              rig.rotation.y -= ax * 1.65 * dt;
            }
          }
        }
      }
    },
    dispose: () => {},
  };
}
