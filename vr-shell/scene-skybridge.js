// Sector 9 — 48m Megastructure Skybridge v3 — Lazy WebXR Scene Plugin
// Features: Open perpendicular cross-street (Z = -12..-36), 30 real-scale sculpted flying
// spinner cars flying cleanly between buildings (zero collisions), foggy glowing city floor
// below, 10 stylized neon ads, moving glass elevators, Mid-Span Console & Signal Matrix console.
export async function createScene(ctx) {
  const { THREE, renderer, scene, camera, rig, keys, isVR, switchScene, setBanner, setHudButtons, setLaserColor } = ctx;
  const root = new THREE.Group();
  const interactables = [];

  const SEARCH_MODES = ["SWEEP", "LOCK", "OFF"];
  const TRAFFIC_MODES = [
    { name: "CALM",  speed: 0.55 },
    { name: "RUSH",  speed: 1.00 },
    { name: "HYPER", speed: 1.75 },
  ];
  const WEATHER_MODES = [
    { name: "DRIZZLE",  rainSpeed: 13.0, rainOpacity: 0.24, fogDensity: 0.0068, thunder: false },
    { name: "DOWNPOUR", rainSpeed: 22.0, rainOpacity: 0.44, fogDensity: 0.0088, thunder: false },
    { name: "TEMPEST",  rainSpeed: 31.0, rainOpacity: 0.62, fogDensity: 0.0110, thunder: true  },
  ];
  let searchIdx = 0, trafficIdx = 1, weatherIdx = 1;
  let lightningFlash = 0.0, breachPulse = 0.0, nextLightningT = 6.0;

  /* ── Generative Rainy Blade Runner Web Audio ────────────────────── */
  let audioCtx = null, soundOn = false;
  let masterGain = null, rainGain = null, rainFilter = null, delayNode = null;
  let nextPadTime = 1.2, hudSoundBtn = null, hudWeatherBtn = null;

  function ensureAudio() {
    if (audioCtx) { if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {}); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    audioCtx = new AC();
    masterGain = audioCtx.createGain(); masterGain.gain.value = 0.0001; masterGain.connect(audioCtx.destination);
    delayNode = audioCtx.createDelay(1.4); delayNode.delayTime.value = 0.52;
    const fb = audioCtx.createGain(); fb.gain.value = 0.44;
    const dlp = audioCtx.createBiquadFilter(); dlp.type = "lowpass"; dlp.frequency.value = 1600;
    delayNode.connect(dlp); dlp.connect(fb); fb.connect(delayNode); dlp.connect(masterGain);

    const buf = audioCtx.createBuffer(1, audioCtx.sampleRate * 3, audioCtx.sampleRate);
    const d = buf.getChannelData(0); let last = 0;
    for (let i = 0; i < d.length; i++) { last = (last + 0.08 * (Math.random() * 2 - 1)) / 1.08; d[i] = last; }
    const rs = audioCtx.createBufferSource(); rs.buffer = buf; rs.loop = true;
    rainFilter = audioCtx.createBiquadFilter(); rainFilter.type = "bandpass"; rainFilter.frequency.value = 1350; rainFilter.Q.value = 0.42;
    rainGain = audioCtx.createGain(); rainGain.gain.value = 0.24;
    rs.connect(rainFilter); rainFilter.connect(rainGain); rainGain.connect(masterGain); rs.start();

    const wind = audioCtx.createOscillator(); wind.type = "triangle"; wind.frequency.value = 50;
    const wlp = audioCtx.createBiquadFilter(); wlp.type = "lowpass"; wlp.frequency.value = 120;
    const wg = audioCtx.createGain(); wg.gain.value = 0.14;
    wind.connect(wlp); wlp.connect(wg); wg.connect(masterGain); wind.start();
  }

  function setSoundEnabled(on) {
    soundOn = on;
    if (hudSoundBtn) { hudSoundBtn.textContent = on ? "Sound: On" : "Sound: Off"; hudSoundBtn.classList.toggle("active", on); }
    if (on) {
      ensureAudio();
      if (masterGain && audioCtx) { masterGain.gain.cancelScheduledValues(audioCtx.currentTime); masterGain.gain.setTargetAtTime(0.46, audioCtx.currentTime, 0.35); }
    } else if (masterGain && audioCtx) {
      masterGain.gain.cancelScheduledValues(audioCtx.currentTime); masterGain.gain.setTargetAtTime(0.0001, audioCtx.currentTime, 0.25);
    }
  }

  const NOCTURNE_SCALE = [110.0, 130.81, 146.83, 164.81, 196.0, 220.0, 261.63, 293.66];
  function playNocturneSwell(triumph = false) {
    if (!soundOn || !audioCtx || !masterGain) return;
    const now = audioCtx.currentTime;
    const notes = triumph ? [110.0, 164.81, 220.0, 261.63, 329.63, 392.0] : [NOCTURNE_SCALE[Math.floor(Math.random() * 3)], NOCTURNE_SCALE[3 + Math.floor(Math.random() * 2)], NOCTURNE_SCALE[5 + Math.floor(Math.random() * 3)]];
    const filt = audioCtx.createBiquadFilter(); filt.type = "lowpass";
    filt.frequency.setValueAtTime(220, now); filt.frequency.exponentialRampToValueAtTime(triumph ? 2400 : 1050, now + (triumph ? 1.1 : 3.2)); filt.frequency.exponentialRampToValueAtTime(260, now + 9.5); filt.Q.value = triumph ? 3.0 : 2.0;
    const env = audioCtx.createGain(); env.gain.setValueAtTime(0.0001, now); env.gain.linearRampToValueAtTime(triumph ? 0.18 : 0.10, now + (triumph ? 0.7 : 3.0)); env.gain.exponentialRampToValueAtTime(0.0005, now + 10.0);
    filt.connect(env); env.connect(masterGain); env.connect(delayNode);
    notes.forEach((hz, i) => {
      const osc = audioCtx.createOscillator(); osc.type = i % 2 === 0 ? "sawtooth" : "triangle"; osc.frequency.value = hz * (1 + (i - 1.5) * 0.0022);
      osc.connect(filt); osc.start(now + i * (triumph ? 0.08 : 0.22)); osc.stop(now + 10.4);
    });
  }
  function playNodeTone(idx) {
    if (!soundOn) setSoundEnabled(true);
    if (!audioCtx || !masterGain) return;
    const now = audioCtx.currentTime, hz = NOCTURNE_SCALE[idx % NOCTURNE_SCALE.length] * 2.0;
    const osc = audioCtx.createOscillator(); osc.type = "triangle"; osc.frequency.setValueAtTime(hz, now);
    const g = audioCtx.createGain(); g.gain.setValueAtTime(0.001, now); g.gain.linearRampToValueAtTime(0.14, now + 0.02); g.gain.exponentialRampToValueAtTime(0.0008, now + 0.42);
    osc.connect(g); g.connect(masterGain); g.connect(delayNode); osc.start(now); osc.stop(now + 0.45);
  }
  function playThunderRumble() {
    if (!soundOn || !audioCtx || !masterGain) return;
    const now = audioCtx.currentTime, buf = audioCtx.createBuffer(1, audioCtx.sampleRate * 3, audioCtx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = audioCtx.createBufferSource(); src.buffer = buf;
    const lp = audioCtx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.setValueAtTime(140, now); lp.frequency.exponentialRampToValueAtTime(42, now + 2.8);
    const g = audioCtx.createGain(); g.gain.setValueAtTime(0.001, now); g.gain.linearRampToValueAtTime(0.32, now + 0.18); g.gain.exponentialRampToValueAtTime(0.001, now + 2.9);
    src.connect(lp); lp.connect(g); g.connect(masterGain); src.start(now);
  }

  /* ── Load Forma->Cycles Baked 48m Spanning Skybridge ────────────── */
  const [meta, binBuf, lmTex] = await Promise.all([
    fetch("../skybridge/assets/skybridge.json?v=2").then((r) => r.json()),
    fetch("../skybridge/assets/skybridge.bin?v=2").then((r) => r.arrayBuffer()),
    new Promise((res, rej) => new THREE.TextureLoader().load("../skybridge/assets/skybridge_lightmap.jpg?v=2", (t) => { t.colorSpace = THREE.NoColorSpace; t.flipY = false; res(t); }, undefined, rej)),
  ]);
  const n = meta.verts, f32 = new Float32Array(binBuf);
  const bridgeGeo = new THREE.BufferGeometry();
  bridgeGeo.setAttribute("position", new THREE.BufferAttribute(f32.subarray(0, n * 3), 3));
  bridgeGeo.setAttribute("normal", new THREE.BufferAttribute(f32.subarray(n * 3, n * 6), 3));
  bridgeGeo.setAttribute("uv", new THREE.BufferAttribute(f32.subarray(n * 6, n * 8), 2));

  const BASE_FOG = new THREE.Color(0x06131d);
  scene.background = BASE_FOG.clone();
  const fog = new THREE.FogExp2(BASE_FOG.clone(), WEATHER_MODES[weatherIdx].fogDensity);
  scene.fog = fog;
  renderer.toneMappingExposure = 1.14;
  setLaserColor(0x7df0ff);

  const bridgeUniforms = { uLightmap: { value: lmTex }, uLightScale: { value: meta.lightScale }, uTime: { value: 0 }, uFlash: { value: 0 } };
  const bridgeMat = new THREE.ShaderMaterial({
    uniforms: bridgeUniforms,
    vertexShader: `varying vec2 vUv; varying vec3 vWorldPos, vWorldNorm; void main() { vUv = uv; vec4 wp = modelMatrix * vec4(position, 1.0); vWorldPos = wp.xyz; vWorldNorm = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: `
      uniform sampler2D uLightmap; uniform float uLightScale, uTime, uFlash;
      varying vec2 vUv; varying vec3 vWorldPos, vWorldNorm;
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
      void main() {
        vec3 lm = texture2D(uLightmap, vUv).rgb; vec3 light = lm * lm * uLightScale;
        vec3 albedo = vec3(0.36, 0.40, 0.44);
        float isDeck = smoothstep(0.75, 0.96, vWorldNorm.y) * step(-0.25, vWorldPos.y) * step(vWorldPos.y, 0.12);
        if (isDeck > 0.01) {
          vec2 gp = vWorldPos.xz;
          float grate = mix(0.56, 1.0, min(smoothstep(0.18,0.30,abs(fract(gp.x*9.0)-0.5)), smoothstep(0.10,0.22,abs(fract(gp.y*5.0)-0.5))));
          float pud = smoothstep(0.42, 0.72, noise(gp * 0.9));
          float rip = 0.5 + 0.5 * sin(gp.x*14.0+uTime*7.0)*cos(gp.y*14.0-uTime*6.0);
          albedo *= mix(1.0, grate * (0.85 - 0.22 * pud), isDeck);
          light += mix(vec3(0.18,0.80,1.0), vec3(1.0,0.25,0.72), 0.5+0.5*sin(gp.y*0.18+gp.x*0.5)) * pud * (0.18+0.10*rip) * isDeck;
        } else {
          albedo *= 0.86 + 0.14 * noise(vec2(vWorldPos.x+vWorldPos.z, vWorldPos.y)*3.0);
        }
        vec3 col = albedo * (light + vec3(0.018,0.028,0.036) + vec3(0.45,0.62,0.85)*uFlash);
        col = mix(col, vec3(0.024,0.075,0.115), clamp(1.0-exp(-length(cameraPosition-vWorldPos)*0.010), 0.0, 0.78));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  root.add(new THREE.Mesh(bridgeGeo, bridgeMat));

  // South Airlock Seamless In-VR Return Plaque + Bridge Lamps
  const rc = document.createElement("canvas"); rc.width = 512; rc.height = 192;
  const rg = rc.getContext("2d");
  rg.fillStyle = "rgba(6,12,18,0.92)"; rg.fillRect(0, 0, 512, 192);
  rg.strokeStyle = "#ffb85c"; rg.lineWidth = 6; rg.strokeRect(8, 8, 496, 176);
  rg.fillStyle = "#ffb85c"; rg.font = "700 46px ui-monospace, monospace"; rg.textAlign = "center"; rg.fillText("← CITYD CORE", 256, 86);
  rg.fillStyle = "rgba(232,240,248,0.82)"; rg.font = "600 26px ui-monospace, monospace"; rg.fillText("STAY IN VR · AIRLOCK", 256, 144);
  const rTex = new THREE.CanvasTexture(rc); rTex.colorSpace = THREE.SRGBColorSpace;
  const returnDoor = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 0.58), new THREE.MeshBasicMaterial({ map: rTex }));
  returnDoor.position.set(0, 1.55, 1.95); returnDoor.rotation.y = Math.PI;
  returnDoor.userData.interact = { label: "SOUTH AIRLOCK · RETURN TO CITYD CORE (STAY IN VR)", onClick: () => switchScene("core") };
  interactables.push(returnDoor); root.add(returnDoor);

  const airlockLamp = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.06, 0.14), new THREE.MeshBasicMaterial({ color: 0xffa84c }));
  airlockLamp.position.set(0, 2.86, 0.35); root.add(airlockLamp);
  const northLamp = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.06, 0.16), new THREE.MeshBasicMaterial({ color: 0x5ce6ff }));
  northLamp.position.set(0, 4.12, -46.4); root.add(northLamp);
  const archLightMat = new THREE.MeshBasicMaterial({ color: 0x4ae8ff });
  for (let i = 0; i < 4; i++) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.05, 0.08), archLightMat);
    bar.position.set(0, 3.50, -(8.2 + i * 10.5)); root.add(bar);
  }

  /* ── Fog-Shrouded Glowing City Floor Below (Y = -58 m) ──────────── */
  const cityFloorUniforms = { uTime: { value: 0 }, uFlash: { value: 0 } };
  const cityFloor = new THREE.Mesh(new THREE.PlaneGeometry(360, 360), new THREE.ShaderMaterial({
    uniforms: cityFloorUniforms,
    vertexShader: `varying vec3 vWorldPos; void main() { vec4 wp = modelMatrix * vec4(position, 1.0); vWorldPos = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: `
      uniform float uTime, uFlash; varying vec3 vWorldPos;
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      void main() {
        vec2 p = vWorldPos.xz;
        float aveX = smoothstep(0.86, 0.96, abs(sin(p.x * 0.16)));
        float aveZ = smoothstep(0.86, 0.96, abs(sin(p.y * 0.16)));
        float roads = max(aveX, aveZ);
        float px = smoothstep(0.88, 1.0, sin(p.x * 0.65 - uTime * 3.5)) * aveZ;
        float pz = smoothstep(0.88, 1.0, sin(p.y * 0.65 + uTime * 2.8)) * aveX;
        float rnd = hash(floor(p * 0.08));
        vec3 dg = rnd > 0.65 ? vec3(0.18,0.72,0.92) : rnd > 0.32 ? vec3(0.95,0.45,0.16) : vec3(0.85,0.22,0.65);
        vec3 col = vec3(0.015,0.032,0.048) + vec3(0.14,0.48,0.65)*roads*0.55 + vec3(1.0,0.58,0.22)*px*0.9 + vec3(0.45,0.92,1.0)*pz*0.85 + dg*(0.14+0.10*sin(uTime*0.8+rnd*20.0))*(1.0-roads);
        float haze = smoothstep(155.0, 18.0, length(p - vec2(0.0, -24.0)));
        col = mix(vec3(0.028,0.075,0.105) + vec3(0.12,0.20,0.28)*uFlash, col, haze * 0.72);
        gl_FragColor = vec4(col, 1.0);
      }`,
  }));
  cityFloor.rotation.x = -Math.PI / 2; cityFloor.position.set(0, -58, -24); root.add(cityFloor);
  for (const [sy, op, col] of [[-42, 0.14, 0x164458], [-50, 0.22, 0x0e2d3e]]) {
    const smog = new THREE.Mesh(new THREE.PlaneGeometry(340, 340), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, depthWrite: false }));
    smog.rotation.x = -Math.PI / 2; smog.position.set(0, sy, -24); root.add(smog);
  }

  /* ── Megablocks Framed Around an OPEN PERPENDICULAR CROSS-STREET (Z ∈ [-12, -36] COMPLETELY OPEN!) ─ */
  const towerUniforms = { uTime: { value: 0 }, uFlash: { value: 0 }, uFogColor: { value: BASE_FOG.clone() }, uFogDensity: { value: WEATHER_MODES[weatherIdx].fogDensity } };
  const towerMat = new THREE.ShaderMaterial({
    uniforms: towerUniforms,
    vertexShader: `varying vec3 vWorldPos, vWorldNorm; void main() { vec4 wp = modelMatrix * vec4(position, 1.0); vWorldPos = wp.xyz; vWorldNorm = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: `
      uniform float uTime, uFlash, uFogDensity; uniform vec3 uFogColor; varying vec3 vWorldPos, vWorldNorm;
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      void main() {
        vec3 concrete = vec3(0.030,0.044,0.058) * (0.75 + 0.25 * smoothstep(0.06, 0.12, fract(vWorldPos.y * 0.28))) + vec3(0.14,0.22,0.30)*uFlash;
        float isWall = 1.0 - step(0.65, abs(vWorldNorm.y));
        float u = abs(vWorldNorm.x) > 0.5 ? vWorldPos.z : vWorldPos.x;
        vec2 cell = floor(vec2(u*0.44, vWorldPos.y*0.28)), f = fract(vec2(u*0.44, vWorldPos.y*0.28));
        float pane = step(0.16,f.x)*step(f.x,0.84)*step(0.24,f.y)*step(f.y,0.72);
        float rnd = hash(cell), bm = step(0.42, hash(floor(cell*vec2(0.25,0.5))));
        float lit = step(0.70, rnd) * bm * pane * isWall * (0.88 + 0.12*sin(uTime*(0.4+rnd*2.5)+rnd*40.0));
        vec3 wc = rnd > 0.90 ? vec3(0.38,0.90,1.0) : rnd > 0.78 ? vec3(1.0,0.66,0.28) : vec3(0.86,0.92,0.98);
        vec3 col = concrete + wc * lit * 1.48;
        float fogAmt = 1.0 - exp(-pow(length(cameraPosition - vWorldPos) * uFogDensity, 1.32));
        col = mix(col, mix(uFogColor, vec3(0.035,0.12,0.17), smoothstep(5.0,-55.0,vWorldPos.y)) + vec3(0.16,0.24,0.32)*uFlash, clamp(fogAmt,0.0,0.94));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });

  // Notice: Z ∈ [-11, -37] is 100% OPEN across X ∈ [-95, +95] — a true perpendicular cyberpunk cross-street!
  const towerSpecs = [
    // South Side of Cross-Street (Z >= -10)
    [  0,  22,  16, 46, 220, 28], // South Tower behind entry airlock
    [-34,  18,   6, 22, 230, 24], // SW corner megablock
    [ 34,  22,   6, 22, 235, 24], // SE corner megablock
    [-64,  30,   2, 24, 250, 22], // Far West-South avenue block
    [ 64,  28,   2, 24, 250, 22], // Far East-South avenue block
    // North Side of Cross-Street (Z <= -38)
    [  0,  34, -66, 42, 240, 28], // North Tower connected to far end of 48m bridge
    [  0, 148, -66, 24,  40, 18], // North Tower stepped crown
    [-34,  26, -54, 22, 245, 24], // NW corner megablock
    [ 34,  30, -54, 22, 250, 24], // NE corner megablock
    [-64,  34, -50, 24, 260, 22], // Far West-North avenue block
    [ 64,  32, -50, 24, 260, 22], // Far East-North avenue block
    // Very distant receding towers way down the perpendicular cross-street (X = ±118, beyond car loop)
    [-118, 42, -24, 24, 280, 32],
    [ 118, 44, -24, 24, 280, 32],
  ];
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff2838 });
  towerSpecs.forEach(([x, y, z, w, h, d], i) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), towerMat);
    m.position.set(x, y, z); root.add(m);
    if (i > 0) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.48, 8, 8), beaconMat);
      b.position.set(x, y + h * 0.5 + 1.2, z); root.add(b);
    }
  });

  // Distant elevated highway viaduct along the perpendicular cross-street below (Y = -28, Z = -24)
  const viaduct = new THREE.Mesh(new THREE.BoxGeometry(190, 1.5, 4.2), towerMat);
  viaduct.position.set(0, -28, -24); root.add(viaduct);
  const vStrip = new THREE.Mesh(new THREE.BoxGeometry(190, 0.18, 0.18), new THREE.MeshBasicMaterial({ color: 0xff9a3c }));
  vStrip.position.set(0, -27.1, -21.85); root.add(vStrip);

  // 4 moving glass elevator cars on the corner megablocks facing the cross-street
  const elevators = [];
  [
    { x: -22.8, z:  -5.5, minY: -38, maxY: 65, spd: 5.5, col: 0x7df0ff },
    { x:  22.8, z:  -5.5, minY: -35, maxY: 75, spd: 6.2, col: 0xffb85c },
    { x: -22.8, z: -42.5, minY: -38, maxY: 70, spd: 4.8, col: 0xff48c8 },
    { x:  22.8, z: -42.5, minY: -32, maxY: 80, spd: 5.8, col: 0x7df0ff },
  ].forEach((e, idx) => {
    const sh = new THREE.Mesh(new THREE.BoxGeometry(0.25, 115, 1.2), new THREE.MeshBasicMaterial({ color: 0x0d2230, transparent: true, opacity: 0.45 }));
    sh.position.set(e.x, 18, e.z); root.add(sh);
    const car = new THREE.Mesh(new THREE.BoxGeometry(0.65, 3.2, 1.15), new THREE.MeshBasicMaterial({ color: e.col }));
    car.position.set(e.x, 0, e.z); root.add(car);
    elevators.push({ mesh: car, ...e, phase: idx * 1.7 });
  });

  /* ── 10 Stylized Neon Cyberpunk Advertisements Framing the Cross-Street ─ */
  function makeNeonAdTex(ad) {
    const c = document.createElement("canvas"); c.width = 384; c.height = 768;
    const g = c.getContext("2d");
    const bg = g.createLinearGradient(0, 0, 0, 768);
    bg.addColorStop(0, "rgba(6,12,22,0.90)"); bg.addColorStop(0.5, "rgba(12,20,34,0.78)"); bg.addColorStop(1, "rgba(5,10,18,0.92)");
    g.fillStyle = bg; g.fillRect(0, 0, 384, 768);
    g.shadowColor = ad.c1; g.shadowBlur = 18; g.strokeStyle = ad.c1; g.lineWidth = 8; g.strokeRect(14, 14, 356, 740);
    g.shadowBlur = 0; g.strokeStyle = ad.c2; g.lineWidth = 3; g.strokeRect(28, 28, 328, 712);

    g.save(); g.shadowColor = ad.c1; g.shadowBlur = 22; g.strokeStyle = ad.c1; g.fillStyle = ad.c2; g.lineWidth = 7;
    if (ad.icon === "eye") {
      g.beginPath(); g.moveTo(64, 185); g.quadraticCurveTo(192, 85, 320, 185); g.quadraticCurveTo(192, 285, 64, 185); g.stroke();
      g.beginPath(); g.arc(192, 185, 48, 0, Math.PI * 2); g.stroke();
      g.beginPath(); g.arc(192, 185, 18, 0, Math.PI * 2); g.fill();
    } else if (ad.icon === "ramen") {
      g.beginPath(); g.arc(192, 200, 92, 0, Math.PI); g.closePath(); g.stroke();
      g.strokeStyle = ad.c2;
      for (const sx of [145, 192, 239]) { g.beginPath(); g.moveTo(sx, 178); g.bezierCurveTo(sx - 18, 142, sx + 18, 120, sx, 86); g.stroke(); }
      g.beginPath(); g.moveTo(108, 188); g.lineTo(298, 134); g.stroke();
    } else if (ad.icon === "planet") {
      g.beginPath(); g.arc(192, 185, 68, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = ad.c2; g.beginPath(); g.ellipse(192, 185, 132, 34, -0.28, 0, Math.PI * 2); g.stroke();
    } else if (ad.icon === "dna") {
      for (let y = 76; y < 296; y += 26) {
        const dx = Math.sin(y * 0.05) * 68;
        g.strokeStyle = ad.c1; g.beginPath(); g.moveTo(192 - dx, y); g.lineTo(192 + dx, y); g.stroke();
        g.fillStyle = ad.c2; g.beginPath(); g.arc(192 - dx, y, 7, 0, Math.PI * 2); g.fill(); g.beginPath(); g.arc(192 + dx, y, 7, 0, Math.PI * 2); g.fill();
      }
    } else {
      for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(92, 110 + k * 56); g.lineTo(192, 162 + k * 56); g.lineTo(292, 110 + k * 56); g.stroke(); }
    }
    g.restore();

    g.save(); g.shadowColor = ad.c1; g.shadowBlur = 16; g.fillStyle = "#ffffff";
    g.font = "700 62px 'Hiragino Kaku Gothic ProN', 'Yu Gothic', sans-serif"; g.textAlign = "center";
    [...ad.jp].forEach((ch, idx) => g.fillText(ch, 192, 378 + idx * 72));
    g.restore();

    g.fillStyle = ad.c2; g.fillRect(36, 656, 312, 58);
    g.fillStyle = "#060b12"; g.font = "700 32px ui-monospace, monospace"; g.textAlign = "center"; g.fillText(ad.brand, 192, 696);
    g.fillStyle = "rgba(0,0,0,0.22)"; for (let y = 0; y < 768; y += 6) g.fillRect(0, y, 384, 2);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }

  const adSpecs = [
    { pos: [-22.6, 16,  -5.5], rotY:  Math.PI / 2, size: [7.5, 15], icon: "eye",    jp: "光学電脳", brand: "OPTIC-09",   c1: "#5ce6ff", c2: "#ff48c8" },
    { pos: [ 22.6, 14,  -5.5], rotY: -Math.PI / 2, size: [7.0, 14], icon: "ramen",  jp: "深夜拉麺", brand: "RAMEN 24H",  c1: "#ff5c38", c2: "#ffc56d" },
    { pos: [-34.0, 22, -41.6], rotY:  0,           size: [9.0, 18], icon: "planet", jp: "軌道殖民", brand: "OFF-WORLD",  c1: "#ffb85c", c2: "#5ce6ff" },
    { pos: [ 34.0, 20, -41.6], rotY:  0,           size: [9.0, 18], icon: "dna",    jp: "生体工学", brand: "SYNTH-BIO",  c1: "#ff48c8", c2: "#7dffa0" },
    { pos: [-34.0, 16,  -6.4], rotY:  Math.PI,     size: [8.4, 16], icon: "chev",   jp: "高速輸送", brand: "SECTOR 09",  c1: "#5ce6ff", c2: "#ffb85c" },
    { pos: [ 34.0, 16,  -6.4], rotY:  Math.PI,     size: [8.4, 16], icon: "eye",    jp: "ネオ東京", brand: "CYBERNET",   c1: "#ff48c8", c2: "#5ce6ff" },
    { pos: [-12.0, 26, -51.6], rotY:  0,           size: [9.0, 18], icon: "planet", jp: "電脳空間", brand: "RELAY-01",   c1: "#5ce6ff", c2: "#ff48c8" },
    { pos: [ 12.0, 24, -51.6], rotY:  0,           size: [9.0, 18], icon: "ramen",  jp: "合成茶屋", brand: "SYNTH-TEA",  c1: "#ffb85c", c2: "#ff48c8" },
    { pos: [-11.5, 22,   1.6], rotY:  Math.PI,     size: [8.0, 16], icon: "dna",    jp: "都市中枢", brand: "CITYD CORE", c1: "#7dffa0", c2: "#5ce6ff" },
    { pos: [ 11.5, 20,   1.6], rotY:  Math.PI,     size: [8.0, 16], icon: "chev",   jp: "高層連絡", brand: "SKYBRIDGE",  c1: "#ff48c8", c2: "#ffb85c" },
  ];
  const holoBillboards = adSpecs.map((ad) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(ad.size[0], ad.size[1]), new THREE.MeshBasicMaterial({ map: makeNeonAdTex(ad), transparent: true, opacity: 0.92, side: THREE.DoubleSide }));
    m.position.set(...ad.pos); m.rotation.y = ad.rotY; root.add(m); return m;
  });

  /* ── 30 Real-Scale Sculpted Cyberpunk Spinner Cars Flying STRICTLY Along the Open Cross-Street ─ */
  // Each car is ~4.8m long x 2.1m wide x 1.3m tall (clearly human-scale!) flying along X in Z ∈ [-15, -33],
  // well clear of all South (Z >= -10) and North (Z <= -38) buildings!
  const CAR_COUNT = 30;
  const matHull = new THREE.MeshStandardMaterial({ color: 0x161d26, roughness: 0.35, metalness: 0.78 });
  const matCanopy = new THREE.MeshBasicMaterial({ color: 0x1e4c62 });
  const matHead = new THREE.MeshBasicMaterial({ color: 0xd8f8ff });
  const matTail = new THREE.MeshBasicMaterial({ color: 0xff2c3c });
  const matHover = new THREE.MeshBasicMaterial({ color: 0x4ae8ff, transparent: true, opacity: 0.55 });

  function buildSpinnerCar() {
    const g = new THREE.Group();
    // Main aerodynamic wedge fuselage (4.8m x 0.75m x 2.05m, oriented along +X)
    const body = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.72, 2.05), matHull);
    g.add(body);
    // Cockpit canopy cabin (clearly sized for 1-2 occupants)
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.56, 1.55), matCanopy);
    cabin.position.set(-0.15, 0.56, 0);
    g.add(cabin);
    // Side thruster pods
    for (const sz of [-1.08, 1.08]) {
      const pod = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.44, 0.36), matHull);
      pod.position.set(-0.3, -0.08, sz);
      g.add(pod);
    }
    // Twin bright headlights at front (+X)
    for (const sz of [-0.72, 0.72]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 0.42), matHead);
      hl.position.set(2.42, -0.02, sz);
      g.add(hl);
    }
    // Wide glowing red rear tail-light bar + subtle thruster trail (-X)
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.24, 1.85), matTail);
    tail.position.set(-2.44, 0.04, 0);
    g.add(tail);
    // Underside cyan anti-grav glow pad
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 1.4), matHover);
    glow.rotation.x = Math.PI / 2;
    glow.position.set(0, -0.40, 0);
    g.add(glow);
    return g;
  }

  const spinners = [];
  // Dedicated aerial lanes strictly inside the open cross-street Z ∈ [-15.5, -32.5], both above & below the bridge!
  const carLanes = [
    { y: -32, z: -17, dir:  1, spd: 11.0 },
    { y: -22, z: -31, dir: -1, spd: 13.5 },
    { y: -12, z: -19, dir:  1, spd: 10.5 },
    { y:  13, z: -29, dir: -1, spd: 12.0 },
    { y:  22, z: -17, dir:  1, spd: 14.5 },
    { y:  34, z: -28, dir: -1, spd: 16.0 },
  ];
  for (let i = 0; i < CAR_COUNT; i++) {
    const lane = carLanes[i % carLanes.length];
    const car = buildSpinnerCar();
    const x = -96 + ((i * 31.7) % 192);
    const y = lane.y + ((i % 3) - 1) * 1.4;
    const z = lane.z + ((i % 2) - 0.5) * 1.8;
    car.position.set(x, y, z);
    if (lane.dir < 0) car.rotation.y = Math.PI;
    root.add(car);
    spinners.push({ mesh: car, dir: lane.dir, speed: lane.spd * (0.85 + (i % 4) * 0.12) });
  }

  /* ── Sweeping Searchlights & 1,600 Falling Rain Streaks ─────────── */
  const searchMat = new THREE.MeshBasicMaterial({ color: 0xbfefff, transparent: true, opacity: 0.068, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
  const searchPivot1 = new THREE.Group(); searchPivot1.position.set(-28, 6, -42);
  const beam1 = new THREE.Mesh(new THREE.ConeGeometry(5.5, 82, 20, 1, true), searchMat); beam1.position.y = 41; beam1.rotation.x = Math.PI;
  searchPivot1.add(beam1); root.add(searchPivot1);
  const searchPivot2 = new THREE.Group(); searchPivot2.position.set(28, -4, -6);
  const beam2 = new THREE.Mesh(new THREE.ConeGeometry(6.2, 88, 20, 1, true), searchMat); beam2.position.y = 44; beam2.rotation.x = Math.PI;
  searchPivot2.add(beam2); root.add(searchPivot2);

  const RAIN_COUNT = 1600, rainPos = new Float32Array(RAIN_COUNT * 6), rainDrops = [];
  for (let i = 0; i < RAIN_COUNT; i++) rainDrops.push({ x: (Math.random() - 0.5) * 28, y: -6 + Math.random() * 24, z: (Math.random() - 0.5) * 36, len: 0.45 + Math.random() * 0.55, spd: 0.8 + Math.random() * 0.5 });
  const rainGeo = new THREE.BufferGeometry(); rainGeo.setAttribute("position", new THREE.BufferAttribute(rainPos, 3));
  const rainMat = new THREE.LineBasicMaterial({ color: 0x9ce2ff, transparent: true, opacity: WEATHER_MODES[weatherIdx].rainOpacity, depthWrite: false });
  const rainLines = new THREE.LineSegments(rainGeo, rainMat); root.add(rainLines);

  /* ── Mid-Span Overlook Console (X = +1.85, Z = -24.0) ───────────── */
  const consoleGrp = new THREE.Group(); consoleGrp.position.set(1.85, 1.03, -24.0); consoleGrp.rotation.y = -Math.PI / 2; root.add(consoleGrp);
  function makeSwitchCanvas(title, val, hex) {
    const c = document.createElement("canvas"); c.width = 256; c.height = 128;
    const g = c.getContext("2d"), tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const draw = (v, col = hex) => {
      g.clearRect(0, 0, 256, 128); g.fillStyle = "rgba(5,12,18,0.90)"; g.fillRect(4, 4, 248, 120);
      g.strokeStyle = col; g.lineWidth = 4; g.strokeRect(6, 6, 244, 116);
      g.fillStyle = "rgba(220,238,248,0.72)"; g.font = "600 21px ui-monospace, monospace"; g.textAlign = "center"; g.fillText(title, 128, 44);
      g.fillStyle = col; g.font = "700 28px ui-monospace, monospace"; g.fillText(v, 128, 94); tex.needsUpdate = true;
    };
    draw(val, hex); return { tex, draw };
  }
  const swReadouts = [];
  function updateConsoleUI() {
    if (swReadouts.length < 3) return;
    swReadouts[0].draw(SEARCH_MODES[searchIdx], searchIdx === 2 ? "#687886" : "#7df0ff");
    swReadouts[1].draw(TRAFFIC_MODES[trafficIdx].name, "#ff5a6e");
    swReadouts[2].draw(WEATHER_MODES[weatherIdx].name, "#ffb85c");
    const w = WEATHER_MODES[weatherIdx];
    if (hudWeatherBtn) hudWeatherBtn.textContent = `Rain: ${w.name[0] + w.name.slice(1).toLowerCase()}`;
    rainMat.opacity = w.rainOpacity; fog.density = w.fogDensity; towerUniforms.uFogDensity.value = w.fogDensity;
    if (rainGain && audioCtx) { rainGain.gain.setTargetAtTime(0.14 + weatherIdx * 0.12, audioCtx.currentTime, 0.35); rainFilter.frequency.setTargetAtTime(950 + weatherIdx * 420, audioCtx.currentTime, 0.35); }
  }
  [{ key: "BEAMS", x: -0.38, color: "#7df0ff" }, { key: "TRAFFIC", x: 0.0, color: "#ff5a6e" }, { key: "WEATHER", x: 0.38, color: "#ffb85c" }].forEach((s, idx) => {
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 0.22), new THREE.MeshBasicMaterial({ color: s.color })); pad.position.set(s.x, 0.03, 0); consoleGrp.add(pad);
    const ro = makeSwitchCanvas(s.key, "—", s.color); swReadouts.push(ro);
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.17), new THREE.MeshBasicMaterial({ map: ro.tex, transparent: true })); plate.position.set(s.x, 0.23, 0); consoleGrp.add(plate);
    const hit = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.44, 0.34), new THREE.MeshBasicMaterial({ visible: false })); hit.position.set(s.x, 0.19, 0); consoleGrp.add(hit);
    const acts = [
      () => { searchIdx = (searchIdx + 1) % SEARCH_MODES.length; updateConsoleUI(); },
      () => { trafficIdx = (trafficIdx + 1) % TRAFFIC_MODES.length; updateConsoleUI(); },
      () => { weatherIdx = (weatherIdx + 1) % WEATHER_MODES.length; if (!soundOn) setSoundEnabled(true); updateConsoleUI(); },
    ];
    hit.userData.interact = { label: `MID-SPAN CONSOLE · ${s.key}`, onClick: acts[idx] };
    interactables.push(hit);
  });
  updateConsoleUI();

  /* ── North Relay Terrace: Replayable 4x4 SIGNAL MATRIX Console ──── */
  const GRID_N = 4;
  let sectorLevel = 1, breachedCount = 0, movesCount = 0, gridState = new Array(16).fill(1), initialGrid = [...gridState], sectorSolved = false;
  function toggleCross(arr, r, c) { for (const [rr, cc] of [[r, c], [r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]]) if (rr >= 0 && rr < 4 && cc >= 0 && cc < 4) arr[rr * 4 + cc] ^= 1; }
  const matrixCanvas = document.createElement("canvas"); matrixCanvas.width = 768; matrixCanvas.height = 640;
  const mCtx = matrixCanvas.getContext("2d"), matrixTex = new THREE.CanvasTexture(matrixCanvas); matrixTex.colorSpace = THREE.SRGBColorSpace;
  const matrixMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.56, 1.30), new THREE.MeshBasicMaterial({ map: matrixTex, transparent: true, side: THREE.DoubleSide }));
  matrixMesh.position.set(0, 1.88, -50.15); root.add(matrixMesh);

  function drawMatrixCanvas() {
    const W = 768, H = 640;
    mCtx.fillStyle = "rgba(4,12,20,0.94)"; mCtx.fillRect(0, 0, W, H);
    mCtx.strokeStyle = sectorSolved ? "#7dffa0" : "#5ce6ff"; mCtx.lineWidth = 6; mCtx.strokeRect(8, 8, W - 16, H - 16);
    mCtx.fillStyle = "rgba(92,230,255,0.10)"; mCtx.fillRect(12, 12, W - 24, 68);
    mCtx.fillStyle = sectorSolved ? "#7dffa0" : "#7df0ff"; mCtx.font = "700 28px ui-monospace, monospace"; mCtx.textAlign = "left";
    mCtx.fillText(`SIGNAL MATRIX // SECTOR ${String(sectorLevel).padStart(2, "0")}`, 28, 56);
    mCtx.textAlign = "right"; mCtx.fillStyle = "#ffb85c"; mCtx.fillText(`BREACHED: ${breachedCount}  MOVES: ${movesCount}`, W - 28, 56);
    const gx = 174, gy = 104, cell = 105;
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
      const locked = gridState[r * 4 + c] === 1, x = gx + c * cell + 6, y = gy + r * cell + 6, sz = cell - 12;
      mCtx.fillStyle = locked ? "rgba(74,232,255,0.22)" : "rgba(255,160,56,0.26)"; mCtx.fillRect(x, y, sz, sz);
      mCtx.strokeStyle = locked ? "#5ce6ff" : "#ff9a3c"; mCtx.lineWidth = 4; mCtx.strokeRect(x, y, sz, sz);
      mCtx.fillStyle = locked ? "#b8f6ff" : "#ffd296"; mCtx.font = "700 22px ui-monospace, monospace"; mCtx.textAlign = "center";
      mCtx.fillText(locked ? "LOCK" : "FLUX", x + sz / 2, y + sz / 2 + 8);
    }
    mCtx.fillStyle = sectorSolved ? "#7dffa0" : "rgba(210,236,248,0.80)"; mCtx.font = "600 20px ui-monospace, monospace"; mCtx.textAlign = "left";
    mCtx.fillText(sectorSolved ? "✓ SECTOR BREACHED — SKYLINE SYNCED" : "TAP NODE TO FLIP + NEIGHBORS · LOCK ALL CYAN", 28, 590);
    const drawBtn = (x, label, col) => { mCtx.fillStyle = "rgba(255,255,255,0.06)"; mCtx.fillRect(x, 554, 84, 52); mCtx.strokeStyle = col; mCtx.lineWidth = 3; mCtx.strokeRect(x, 554, 84, 52); mCtx.fillStyle = col; mCtx.font = "700 18px ui-monospace, monospace"; mCtx.textAlign = "center"; mCtx.fillText(label, x + 42, 586); };
    drawBtn(560, "RESET", "#ffb85c"); drawBtn(656, sectorSolved ? "NEXT▸" : "NEW", "#7dffa0");
    matrixTex.needsUpdate = true;
  }
  function generateSector(level) {
    gridState.fill(1); const steps = Math.min(9, 2 + level), used = new Set();
    for (let i = 0; i < steps; i++) { let idx = Math.floor(Math.random() * 16); while (used.has(idx)) idx = (idx + 1) % 16; used.add(idx); toggleCross(gridState, Math.floor(idx / 4), idx % 4); }
    if (gridState.every((v) => v === 1)) toggleCross(gridState, 1, 1);
    initialGrid = [...gridState]; movesCount = 0; sectorSolved = false; drawMatrixCanvas();
  }
  matrixMesh.userData.interact = {
    label: "SIGNAL MATRIX · CLICK NODE TO BREACH",
    onClick: (hit) => {
      if (!hit || !hit.uv) return;
      const cx = hit.uv.x * 768, cy = (1 - hit.uv.y) * 640;
      if (cy >= 548 && cy <= 614) {
        if (cx >= 556 && cx <= 648) { gridState = [...initialGrid]; movesCount = 0; sectorSolved = false; playNodeTone(0); drawMatrixCanvas(); return; }
        if (cx >= 652 && cx <= 748) { if (sectorSolved) sectorLevel++; generateSector(sectorLevel); playNodeTone(4); return; }
      }
      const col = Math.floor((cx - 174) / 105), row = Math.floor((cy - 104) / 105);
      if (row >= 0 && row < 4 && col >= 0 && col < 4) {
        if (sectorSolved) { sectorLevel++; generateSector(sectorLevel); playNodeTone(5); return; }
        toggleCross(gridState, row, col); movesCount++; playNodeTone(row * 4 + col);
        if (gridState.every((v) => v === 1)) { sectorSolved = true; breachedCount++; breachPulse = 1.0; playNocturneSwell(true); }
        drawMatrixCanvas();
      }
    },
  };
  interactables.push(matrixMesh);
  generateSector(1);

  /* ── Spawn, Locomotion & HUD ────────────────────────────────────── */
  const EYE_H = 1.62;
  let camYaw = 0, camPitch = -0.04;
  rig.position.set(0, 0, -2.0);
  camera.position.set(0, isVR() ? 0 : EYE_H, 0);

  function clampRig() {
    const z = Math.max(-49.2, Math.min(1.5, rig.position.z));
    rig.position.z = z;
    const maxX = (z <= -21.2 && z >= -26.8) ? 2.32 : z <= -45.8 ? 2.05 : z > -0.75 ? 0.85 : 1.04;
    rig.position.x = Math.max(-maxX, Math.min(maxX, rig.position.x));
    if (rig.position.x > 1.25 && Math.abs(rig.position.z - (-24.0)) < 0.85) rig.position.x = 1.25;
  }

  setBanner("SECTOR 9 SKYBRIDGE · 48M SPAN · CROSS-STREET TRAFFIC & SIGNAL MATRIX AT NORTH TERRACE");
  setHudButtons([
    { label: "← Core", sceneTarget: "core", href: "daemon-core.html" },
    { label: "Sound: Off", onClick: (b) => { hudSoundBtn = b; setSoundEnabled(!soundOn); } },
    { label: "Rain: Downpour", onClick: (b) => { hudWeatherBtn = b; weatherIdx = (weatherIdx + 1) % WEATHER_MODES.length; updateConsoleUI(); } },
    { label: "Mid-Span ▸", onClick: (b) => {
      if (rig.position.z > -18) { rig.position.set(0, 0, -24.0); camYaw = -0.5; camPitch = -0.05; b.textContent = "Relay ▸"; }
      else if (rig.position.z > -42) { rig.position.set(0, 0, -47.8); camYaw = 0; camPitch = 0.02; b.textContent = "◂ Airlock"; }
      else { rig.position.set(0, 0, -2.0); camYaw = 0; camPitch = -0.04; b.textContent = "Mid-Span ▸"; }
    } },
  ]);
  hudSoundBtn = document.querySelector("#hud-actions button:nth-of-type(1)");
  hudWeatherBtn = document.querySelector("#hud-actions button:nth-of-type(2)");

  const moveFwd = new THREE.Vector3(), moveRight = new THREE.Vector3();

  return {
    root,
    interactables,
    onKeyDown: (k) => { if (k === "m") setSoundEnabled(!soundOn); },
    onDragLook: (dx, dy) => { camYaw -= dx * 0.0036; camPitch = Math.max(-1.25, Math.min(1.25, camPitch - dy * 0.0036)); },
    onSessionStart: () => { camera.position.set(0, 0, 0); if (!soundOn) setSoundEnabled(true); },
    onSessionEnd: () => { camera.position.set(0, EYE_H, 0); },
    update: (dt, t) => {
      if (!isVR()) {
        camera.rotation.order = "YXZ"; camera.rotation.y = camYaw; camera.rotation.x = camPitch;
        if (keys.size > 0) {
          let f = 0, s = 0;
          if (keys.has("w") || keys.has("arrowup")) f += 1;
          if (keys.has("s") || keys.has("arrowdown")) f -= 1;
          if (keys.has("d") || keys.has("arrowright")) s += 1;
          if (keys.has("a") || keys.has("arrowleft")) s -= 1;
          if (f !== 0 || s !== 0) {
            const len = Math.hypot(f, s), spd = (keys.has("shift") ? 6.4 : 3.4) * dt;
            rig.position.x += ((-Math.sin(camYaw) * f + Math.cos(camYaw) * s) / len) * spd;
            rig.position.z += ((-Math.cos(camYaw) * f - Math.sin(camYaw) * s) / len) * spd;
            clampRig();
          }
        }
      } else {
        const session = renderer.xr.getSession();
        if (session) {
          for (const src of session.inputSources) {
            const gp = src.gamepad; if (!gp || gp.axes.length < 4) continue;
            const ax = Math.abs(gp.axes[2]) > 0.16 ? gp.axes[2] : 0;
            const ay = Math.abs(gp.axes[3]) > 0.16 ? gp.axes[3] : 0;
            if (src.handedness === "left" && (ax !== 0 || ay !== 0)) {
              camera.getWorldDirection(moveFwd); moveFwd.y = 0; moveFwd.normalize(); moveRight.set(-moveFwd.z, 0, moveFwd.x);
              rig.position.addScaledVector(moveFwd, -ay * 3.2 * dt); rig.position.addScaledVector(moveRight, ax * 3.2 * dt); clampRig();
            } else if (src.handedness === "right" && ax !== 0) rig.rotation.y -= ax * 1.65 * dt;
          }
        }
      }

      const wMode = WEATHER_MODES[weatherIdx];
      if (wMode.thunder && t >= nextLightningT) { lightningFlash = 1.0; nextLightningT = t + 6.5 + Math.random() * 9.0; setTimeout(playThunderRumble, 650); }
      lightningFlash *= Math.pow(0.015, dt); breachPulse *= Math.pow(0.18, dt);
      if (soundOn && audioCtx && t >= nextPadTime) { playNocturneSwell(false); nextPadTime = t + 8.5 + Math.random() * 5.0; }

      const fl = Math.min(1.2, lightningFlash + breachPulse * 0.45);
      bridgeUniforms.uTime.value = t; bridgeUniforms.uFlash.value = fl;
      towerUniforms.uTime.value = t; towerUniforms.uFlash.value = fl;
      cityFloorUniforms.uTime.value = t; cityFloorUniforms.uFlash.value = fl;
      scene.background.copy(BASE_FOG).addScalar(fl * 0.12); fog.color.copy(scene.background);

      for (const ev of elevators) {
        const mid = (ev.minY + ev.maxY) * 0.5, amp = (ev.maxY - ev.minY) * 0.5;
        ev.mesh.position.y = mid + Math.sin(t * (ev.spd / amp) + ev.phase) * amp;
      }

      // Move 30 real-scale flying spinner cars cleanly through the open perpendicular cross-street (X ∈ [-96, +96])
      const trSpd = TRAFFIC_MODES[trafficIdx].speed;
      for (const sp of spinners) {
        sp.mesh.position.x += sp.dir * sp.speed * trSpd * dt;
        if (sp.mesh.position.x > 96) sp.mesh.position.x = -96;
        if (sp.mesh.position.x < -96) sp.mesh.position.x = 96;
      }

      const sMode = SEARCH_MODES[searchIdx];
      searchPivot1.visible = searchPivot2.visible = sMode !== "OFF";
      searchMat.opacity = 0.068 + breachPulse * 0.09;
      if (sMode === "SWEEP") {
        searchPivot1.rotation.set(0.32 + Math.sin(t * 0.28) * 0.25, 0, -0.78 + Math.cos(t * 0.22) * 0.35);
        searchPivot2.rotation.set(-0.22 + Math.cos(t * 0.24) * 0.28, 0, 0.85 + Math.sin(t * 0.19) * 0.32);
      } else if (sMode === "LOCK") {
        searchPivot1.rotation.set(0.18, 0, -1.02); searchPivot2.rotation.set(0.10, 0, 1.08);
      }

      holoBillboards.forEach((b, i) => { b.material.opacity = Math.min(1.0, 0.86 + 0.10 * Math.sin(t * (2.0 + i * 0.6)) + breachPulse * 0.2); });
      beaconMat.color.setHex(Math.sin(t * 3.1) > 0.2 ? 0xff2838 : 0x26060a);

      rainLines.position.z = rig.position.z;
      const rp = rainGeo.attributes.position.array, rSpd = wMode.rainSpeed;
      for (let i = 0; i < RAIN_COUNT; i++) {
        const d = rainDrops[i]; d.y -= rSpd * d.spd * dt; if (d.y < -6.0) d.y = 18.0;
        const j = i * 6; rp[j] = d.x; rp[j + 1] = d.y; rp[j + 2] = d.z; rp[j + 3] = d.x + 0.08; rp[j + 4] = d.y - d.len; rp[j + 5] = d.z;
      }
      rainGeo.attributes.position.needsUpdate = true;
    },
    dispose: () => {
      try { if (audioCtx) audioCtx.close(); } catch (_) {}
      audioCtx = null;
    },
  };
}
