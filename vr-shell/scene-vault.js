// Deep Cistern Cathedral & Water-Light Vault — Lazy WebXR Scene Plugin
export async function createScene(ctx) {
  const { THREE, renderer, scene, camera, rig, keys, isVR, switchScene, setBanner, setHudButtons, setLaserColor } = ctx;
  const root = new THREE.Group();
  const interactables = [];

  const MOODS = [
    { name: "WALLACE AMBER", caustic: new THREE.Color(1.0, 0.68, 0.24), shaft: new THREE.Color(1.0, 0.74, 0.36), fog: new THREE.Color(0.045, 0.032, 0.018), tint: new THREE.Color(1.04, 0.94, 0.80), droneHz: [73.42, 110.0], chordHz: [146.83, 220.0, 261.63, 329.63, 392.0] },
    { name: "SEA WALL CYAN", caustic: new THREE.Color(0.32, 0.92, 1.0), shaft: new THREE.Color(0.42, 0.90, 1.0), fog: new THREE.Color(0.014, 0.038, 0.048), tint: new THREE.Color(0.80, 0.96, 1.06), droneHz: [87.31, 130.81], chordHz: [174.61, 207.65, 261.63, 311.13, 392.0] },
    { name: "SOLAR ECLIPSE", caustic: new THREE.Color(1.0, 0.34, 0.14), shaft: new THREE.Color(1.0, 0.42, 0.18), fog: new THREE.Color(0.052, 0.018, 0.014), tint: new THREE.Color(1.08, 0.82, 0.74), droneHz: [65.41, 98.0], chordHz: [130.81, 196.0, 233.08, 293.66, 311.13] },
    { name: "RAIN NOCTURNE", caustic: new THREE.Color(0.86, 0.42, 1.0), shaft: new THREE.Color(0.55, 0.72, 1.0), fog: new THREE.Color(0.030, 0.018, 0.045), tint: new THREE.Color(0.94, 0.86, 1.06), droneHz: [55.0, 82.41], chordHz: [110.0, 164.81, 196.0, 246.94, 261.63] },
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

  let moodIdx = 0, tideIdx = 1, apertureIdx = 1, chordCount = 0;
  const curCausticColor = MOODS[0].caustic.clone();
  const curShaftColor = MOODS[0].shaft.clone();
  const curVaultTint = MOODS[0].tint.clone();
  const curVaultFog = MOODS[0].fog.clone();
  let curTideSpeed = TIDE_MODES[1].speed, curTideAmp = TIDE_MODES[1].amp;
  let curShaftGain = APERTURE_MODES[1].shaft, curCausticGain = APERTURE_MODES[1].caustic;
  let waveRadius = 99.0, waveStrength = 0.0, haloPulse = 0.0;

  /* ── Continuous Meditative Generative Audio ─────────────────────── */
  let audioCtx = null, soundOn = false;
  let masterGain = null, cisternGain = null, vaultGain = null;
  let droneOsc1 = null, droneOsc2 = null, droneOsc3 = null;
  let vaultFilter = null, delayNode = null;
  let nextGenChordTime = 1.8;
  let hudSoundBtn = null;

  function ensureAudio() {
    if (audioCtx) { if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {}); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    audioCtx = new AC();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.0001;
    masterGain.connect(audioCtx.destination);

    delayNode = audioCtx.createDelay(1.2);
    delayNode.delayTime.value = 0.44;
    const fb = audioCtx.createGain(); fb.gain.value = 0.46;
    const dlp = audioCtx.createBiquadFilter(); dlp.type = "lowpass"; dlp.frequency.value = 1800;
    delayNode.connect(dlp); dlp.connect(fb); fb.connect(delayNode); dlp.connect(masterGain);

    cisternGain = audioCtx.createGain(); cisternGain.gain.value = 0.22; cisternGain.connect(masterGain);
    const hum = audioCtx.createOscillator(); hum.type = "triangle"; hum.frequency.value = 46;
    const hlp = audioCtx.createBiquadFilter(); hlp.type = "lowpass"; hlp.frequency.value = 110;
    hum.connect(hlp); hlp.connect(cisternGain); hum.start();

    const buf = audioCtx.createBuffer(1, audioCtx.sampleRate * 2, audioCtx.sampleRate);
    const data = buf.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < data.length; i++) { lastOut = (lastOut + 0.02 * (Math.random() * 2 - 1)) / 1.02; data[i] = lastOut; }
    const noise = audioCtx.createBufferSource(); noise.buffer = buf; noise.loop = true;
    const nbp = audioCtx.createBiquadFilter(); nbp.type = "bandpass"; nbp.frequency.value = 260; nbp.Q.value = 0.7;
    const ng = audioCtx.createGain(); ng.gain.value = 0.14;
    noise.connect(nbp); nbp.connect(ng); ng.connect(cisternGain); noise.start();

    vaultGain = audioCtx.createGain(); vaultGain.gain.value = 0.04;
    vaultFilter = audioCtx.createBiquadFilter(); vaultFilter.type = "lowpass"; vaultFilter.frequency.value = 420; vaultFilter.Q.value = 2.4;
    vaultFilter.connect(vaultGain); vaultGain.connect(masterGain); vaultGain.connect(delayNode);

    droneOsc1 = audioCtx.createOscillator(); droneOsc1.type = "sawtooth"; droneOsc1.frequency.value = MOODS[0].droneHz[0];
    droneOsc2 = audioCtx.createOscillator(); droneOsc2.type = "sawtooth"; droneOsc2.frequency.value = MOODS[0].droneHz[0] * 1.004;
    droneOsc3 = audioCtx.createOscillator(); droneOsc3.type = "triangle"; droneOsc3.frequency.value = MOODS[0].droneHz[1];
    const dg = audioCtx.createGain(); dg.gain.value = 0.14;
    droneOsc1.connect(dg); droneOsc2.connect(dg); droneOsc3.connect(dg); dg.connect(vaultFilter);
    droneOsc1.start(); droneOsc2.start(); droneOsc3.start();
  }

  function setSoundEnabled(on) {
    soundOn = on;
    if (hudSoundBtn) {
      hudSoundBtn.textContent = on ? "Sound: On" : "Sound: Off";
      hudSoundBtn.classList.toggle("active", on);
    }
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
    const now = audioCtx.currentTime, m = MOODS[moodIdx];
    droneOsc1.frequency.setTargetAtTime(m.droneHz[0], now, 0.45);
    droneOsc2.frequency.setTargetAtTime(m.droneHz[0] * 1.0045, now, 0.45);
    droneOsc3.frequency.setTargetAtTime(m.droneHz[1], now, 0.45);
  }

  function strikeSynthChord(manual = true) {
    if (manual && !soundOn) setSoundEnabled(true);
    if (!soundOn || !audioCtx || !masterGain) return;
    const now = audioCtx.currentTime, scale = MOODS[moodIdx].chordHz, ap = APERTURE_MODES[apertureIdx];
    const notes = manual ? scale : [scale[0], scale[1 + Math.floor(Math.random() * 2)], scale[3 + Math.floor(Math.random() * (scale.length - 3))]];
    const attack = manual ? 0.85 : 2.8 + Math.random() * 1.4;
    const dur = manual ? 6.4 : 8.5 + Math.random() * 3.5;
    const peak = manual ? 0.22 : 0.11;

    const filt = audioCtx.createBiquadFilter(); filt.type = "lowpass";
    filt.frequency.setValueAtTime(180, now);
    filt.frequency.exponentialRampToValueAtTime(ap.cutoff * (manual ? 1.35 : 0.85), now + attack);
    filt.frequency.exponentialRampToValueAtTime(240, now + dur);
    filt.Q.value = manual ? 3.2 : 1.6;
    const env = audioCtx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(peak, now + attack);
    env.gain.exponentialRampToValueAtTime(0.0006, now + dur);
    filt.connect(env); env.connect(masterGain); env.connect(delayNode);

    notes.forEach((hz, i) => {
      const osc = audioCtx.createOscillator();
      osc.type = i % 2 === 0 ? "sawtooth" : "triangle";
      osc.frequency.value = hz * (1 + (i - 1.5) * 0.0022);
      osc.connect(filt);
      osc.start(now + i * (manual ? 0.06 : 0.24));
      osc.stop(now + dur + 0.3);
    });
    if (!manual && Math.random() < ap.chimeProb) {
      const cOsc = audioCtx.createOscillator(); cOsc.type = "sine";
      cOsc.frequency.value = scale[Math.floor(Math.random() * scale.length)] * 2.0;
      const cEnv = audioCtx.createGain();
      const st = now + 1.2 + Math.random() * 2.4;
      cEnv.gain.setValueAtTime(0.0001, st);
      cEnv.gain.linearRampToValueAtTime(0.045, st + 0.45);
      cEnv.gain.exponentialRampToValueAtTime(0.0004, st + 4.8);
      cOsc.connect(cEnv); cEnv.connect(delayNode); cEnv.connect(masterGain);
      cOsc.start(st); cOsc.stop(st + 5.0);
    }
  }

  /* ── Load Baked Meshes ──────────────────────────────────────────── */
  async function loadBakedMesh(prefix) {
    const v = "2";
    const [meta, binBuf, tex] = await Promise.all([
      fetch(`../vault/assets/${prefix}.json?v=${v}`).then((r) => r.json()),
      fetch(`../vault/assets/${prefix}.bin?v=${v}`).then((r) => r.arrayBuffer()),
      new Promise((res, rej) => new THREE.TextureLoader().load(`../vault/assets/${prefix}_lightmap.jpg?v=${v}`, (t) => { t.colorSpace = THREE.NoColorSpace; t.flipY = false; res(t); }, undefined, rej)),
    ]);
    const n = meta.verts, f32 = new Float32Array(binBuf);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(f32.subarray(0, n * 3), 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(f32.subarray(n * 3, n * 6), 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(f32.subarray(n * 6, n * 8), 2));
    return { geo, tex, meta };
  }

  const [cistern, vault] = await Promise.all([loadBakedMesh("cistern_bay"), loadBakedMesh("vault")]);

  const CISTERN_FOG = new THREE.Color(0x051016);
  scene.background = CISTERN_FOG.clone();
  renderer.toneMappingExposure = 1.14;
  setLaserColor(0xffc878);

  const cisternUniforms = { uLightmap: { value: cistern.tex }, uLightScale: { value: cistern.meta.lightScale }, uTime: { value: 0 }, uFogColor: { value: CISTERN_FOG.clone() } };
  const cisternMat = new THREE.ShaderMaterial({
    uniforms: cisternUniforms,
    vertexShader: `varying vec2 vUv; varying vec3 vWorldPos; varying vec3 vWorldNorm; void main() { vUv = uv; vec4 wp = modelMatrix * vec4(position, 1.0); vWorldPos = wp.xyz; vWorldNorm = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: `
      uniform sampler2D uLightmap; uniform float uLightScale, uTime; uniform vec3 uFogColor;
      varying vec2 vUv; varying vec3 vWorldPos, vWorldNorm;
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
      void main(){
        vec3 lm=texture2D(uLightmap,vUv).rgb; vec3 light=lm*lm*uLightScale;
        vec2 gp=abs(vWorldNorm.y)>0.6?vWorldPos.xz:vec2(vWorldPos.x+vWorldPos.z,vWorldPos.y);
        float grain=0.86+0.14*noise(gp*2.4)+0.08*noise(gp*9.5);
        float seams=1.0-0.08*smoothstep(0.95,1.0,abs(sin(vWorldPos.y*2.1)));
        vec3 albedo=vec3(0.42,0.47,0.51)*grain*seams;
        float bayZ=mod(-vWorldPos.z,10.0)-5.0;
        float rShaft=length(vec2(vWorldPos.x,bayZ));
        float ang=atan(bayZ,vWorldPos.x)+uTime*0.65;
        float fanMod=mix(1.0,0.84+0.16*sin(ang*6.0),smoothstep(6.0,1.2,rShaft)*step(0.0,vWorldPos.y+0.5));
        vec3 col=albedo*(light*fanMod+vec3(0.015,0.028,0.036));
        col=mix(col,uFogColor,clamp(1.0-exp(-length(cameraPosition-vWorldPos)*0.026),0.0,0.92));
        gl_FragColor=vec4(col,1.0);
      }`,
  });
  for (let i = 0; i < 4; i++) {
    const m = new THREE.Mesh(cistern.geo, cisternMat);
    m.position.set(0, 0, -i * 10.0);
    root.add(m);
  }

  const vaultUniforms = {
    uLightmap: { value: vault.tex }, uLightScale: { value: vault.meta.lightScale }, uTime: { value: 0 },
    uCausticColor: { value: curCausticColor }, uVaultTint: { value: curVaultTint }, uFogColor: { value: curVaultFog },
    uTideSpeed: { value: curTideSpeed }, uCausticGain: { value: curCausticGain }, uWaveRadius: { value: waveRadius }, uWaveStrength: { value: waveStrength },
  };
  const vaultMat = new THREE.ShaderMaterial({
    uniforms: vaultUniforms,
    vertexShader: `varying vec2 vUv; varying vec3 vWorldPos, vWorldNorm; void main() { vUv = uv; vec4 wp = modelMatrix * vec4(position, 1.0); vWorldPos = wp.xyz; vWorldNorm = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: `
      uniform sampler2D uLightmap; uniform float uLightScale, uTime, uTideSpeed, uCausticGain, uWaveRadius, uWaveStrength;
      uniform vec3 uCausticColor, uVaultTint, uFogColor; varying vec2 vUv; varying vec3 vWorldPos, vWorldNorm;
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
      float caustic(vec2 p,float t){vec2 p1=p*0.42+vec2(t*0.24,-t*0.18),p2=p*0.58+vec2(-t*0.19,t*0.27);
        float w1=sin(p1.x*2.4+sin(p1.y*2.1+t*0.9))+cos(p1.y*2.7-sin(p1.x*1.9-t*0.7));
        float w2=sin(p2.x*3.1-cos(p2.y*2.6+t*1.1))+cos(p2.y*2.3+sin(p2.x*2.9+t*0.8));
        return pow(clamp(1.0-abs(w1*0.35+w2*0.35),0.0,1.0),4.2);}
      void main(){
        vec3 lm=texture2D(uLightmap,vUv).rgb; vec3 light=lm*lm*uLightScale;
        vec2 gp=abs(vWorldNorm.y)>0.6?vWorldPos.xz:vec2(vWorldPos.x+vWorldPos.z,vWorldPos.y);
        float grain=0.85+0.15*noise(gp*2.0)+0.08*noise(gp*8.0);
        vec3 albedo=vec3(0.46,0.43,0.39)*uVaultTint*grain*(1.0-0.09*smoothstep(0.96,1.0,abs(sin(vWorldPos.y*1.8))));
        float inV=smoothstep(-43.5,-47.0,vWorldPos.z);
        float notF=1.0-smoothstep(0.65,0.95,vWorldNorm.y);
        float hf=smoothstep(-0.3,1.2,vWorldPos.y)*(1.0-smoothstep(14.5,16.5,vWorldPos.y)*0.25);
        float ca=caustic(vec2(vWorldPos.x*0.85+vWorldPos.z*0.55,vWorldPos.y*0.95-vWorldPos.z*0.28),uTime*uTideSpeed)*inV*notF*hf*uCausticGain;
        float wave=exp(-pow((length(vWorldPos.xz-vec2(0.0,-66.8))-uWaveRadius)*0.45,2.0))*uWaveStrength*inV;
        vec3 col=albedo*(light+vec3(0.016,0.012,0.008))+uCausticColor*(ca*0.68+wave*0.95);
        col=mix(col,uFogColor,clamp(1.0-exp(-length(cameraPosition-vWorldPos)*0.022),0.0,0.88));
        gl_FragColor=vec4(col,1.0);
      }`,
  });
  root.add(new THREE.Mesh(vault.geo, vaultMat));

  /* ── Fans, Shafts, Railings, LEDs, Reflective Water & Mist ─────── */
  const fanHubs = [];
  const matDarkSteel = new THREE.MeshStandardMaterial({ color: 0x1a222a, roughness: 0.45, metalness: 0.68 });
  const matCyanEmit = new THREE.MeshBasicMaterial({ color: 0x5ce6ff });
  const matAmberEmit = new THREE.MeshBasicMaterial({ color: 0xffa644 });
  const cisternShaftMat = new THREE.MeshBasicMaterial({ color: 0x45d8ff, transparent: true, opacity: 0.055, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
  const cisternAmberShaftMat = new THREE.MeshBasicMaterial({ color: 0xff8c32, transparent: true, opacity: 0.042, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });

  for (let i = 0; i < 4; i++) {
    const zc = -(i * 10 + 5);
    const hub = new THREE.Group(); hub.position.set(0, 12.6, zc);
    hub.add(new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.35, 16), matDarkSteel));
    for (let b = 0; b < 6; b++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.08, 0.48), matDarkSteel);
      const a = (b / 6) * Math.PI * 2;
      blade.position.set(Math.cos(a) * 1.18, 0, Math.sin(a) * 1.18); blade.rotation.y = -a; blade.rotation.x = 0.24;
      hub.add(blade);
    }
    root.add(hub); fanHubs.push(hub);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(4.4, 14.5, 24, 1, true), cisternShaftMat);
    cone.position.set(0, 6.2, zc); root.add(cone);
    for (const sx of [-1, 1]) {
      const aCone = new THREE.Mesh(new THREE.ConeGeometry(2.6, 11.5, 16, 1, true), cisternAmberShaftMat);
      aCone.position.set(sx * 5.8, 4.6, zc); aCone.rotation.z = sx * 0.28; root.add(aCone);
    }
  }

  for (const sx of [-1, 1]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 40.0), matCyanEmit); strip.position.set(sx * 1.66, 0.17, -20.0); root.add(strip);
    const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 40.0, 8), matDarkSteel); tr.rotation.x = Math.PI / 2; tr.position.set(sx * 1.66, 1.02, -20.0); root.add(tr);
    const mr = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 40.0, 8), matDarkSteel); mr.rotation.x = Math.PI / 2; mr.position.set(sx * 1.66, 0.56, -20.0); root.add(mr);
    for (let pz = 0; pz >= -40; pz -= 2.5) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.96, 0.045), matDarkSteel); post.position.set(sx * 1.66, 0.54, pz); root.add(post);
    }
  }

  const ledCount = 8 * 72;
  const ledMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 0.06, 0.14), new THREE.MeshBasicMaterial({ color: 0xffffff }), ledCount);
  const ledMeta = [], dummy = new THREE.Object3D(), tmpCol = new THREE.Color();
  let li = 0;
  for (let bay = 0; bay < 4; bay++) {
    const bz = -(bay * 10 + 5);
    for (const sx of [-1, 1]) {
      for (let k = 0; k < 72; k++) {
        dummy.position.set(sx * 6.86, 0.2 + Math.floor(k / 6) * 0.65, bz - 1.7 + (k % 6) * 0.68);
        dummy.updateMatrix(); ledMesh.setMatrixAt(li, dummy.matrix);
        ledMeta.push({ isCyan: (k + bay) % 3 !== 0, phase: Math.random() * 6.28, rate: 0.7 + Math.random() * 2.4 });
        li++;
      }
      const fib = new THREE.Mesh(new THREE.BoxGeometry(0.05, 8.2, 0.05), sx < 0 ? matCyanEmit : matAmberEmit);
      fib.position.set(sx * 6.84, 3.8, bz); root.add(fib);
    }
  }
  root.add(ledMesh);

  // Entry bulkhead + Seamless In-VR Return Door to cityd Core
  const entryWall = new THREE.Mesh(new THREE.BoxGeometry(28.0, 16.0, 0.6), new THREE.MeshBasicMaterial({ color: 0x060b10 }));
  entryWall.position.set(0, 5.5, 0.5); root.add(entryWall);
  const rc = document.createElement("canvas"); rc.width = 512; rc.height = 192;
  const rg = rc.getContext("2d");
  rg.fillStyle = "rgba(4,10,15,0.92)"; rg.fillRect(0, 0, 512, 192);
  rg.strokeStyle = "#5ce6ff"; rg.lineWidth = 6; rg.strokeRect(8, 8, 496, 176);
  rg.fillStyle = "#5ce6ff"; rg.font = "700 46px ui-monospace, monospace"; rg.textAlign = "center"; rg.fillText("← CITYD CORE", 256, 86);
  rg.fillStyle = "rgba(232,240,248,0.82)"; rg.font = "600 26px ui-monospace, monospace"; rg.fillText("STAY IN VR · RETURN", 256, 144);
  const rTex = new THREE.CanvasTexture(rc); rTex.colorSpace = THREE.SRGBColorSpace;
  const returnDoor = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 0.66), new THREE.MeshBasicMaterial({ map: rTex }));
  returnDoor.position.set(0, 1.65, 0.16); returnDoor.rotation.y = Math.PI;
  returnDoor.userData.interact = { label: "RETURN TO CITYD CORE (STAY IN VR)", onClick: () => switchScene("core") };
  interactables.push(returnDoor);
  root.add(returnDoor);

  // Reflective Cistern Water + Low Mist
  const cisternWaterUniforms = { uTime: { value: 0 } };
  const cisternWater = new THREE.Mesh(new THREE.PlaneGeometry(29.0, 42.0), new THREE.ShaderMaterial({
    uniforms: cisternWaterUniforms,
    vertexShader: `varying vec3 vWorldPos; void main() { vec4 wp = modelMatrix * vec4(position, 1.0); vWorldPos = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: `
      uniform float uTime; varying vec3 vWorldPos;
      void main() {
        vec2 p = vWorldPos.xz;
        float r = sin(p.x*2.8+uTime*1.1)*cos(p.y*2.2-uTime*0.85)*0.5 + sin((p.x-p.y)*4.1+uTime*1.5)*0.25;
        float bayZ = mod(-p.y, 10.0) - 5.0;
        float teal = exp(-dot(vec2(p.x*0.28,bayZ*0.35),vec2(p.x*0.28,bayZ*0.35)))*(0.65+0.35*r);
        float amb = exp(-pow((abs(p.x)-7.4)*0.45,2.0))*exp(-pow(bayZ*0.32,2.0))*(0.65+0.35*r);
        float rail = exp(-pow((abs(p.x)-1.75)*2.2,2.0))*(0.55+0.45*r);
        vec3 col = vec3(0.010,0.022,0.028) + vec3(0.18,0.72,0.88)*teal*0.34 + vec3(1.0,0.48,0.14)*amb*0.42 + vec3(0.28,0.88,1.0)*rail*0.28;
        col = mix(col, vec3(0.020,0.062,0.086), clamp(1.0-exp(-length(cameraPosition-vWorldPos)*0.028),0.0,0.92));
        gl_FragColor = vec4(col, 1.0);
      }`,
  }));
  cisternWater.rotation.x = -Math.PI / 2; cisternWater.position.set(0, -2.2, -20.0); root.add(cisternWater);

  const cisternMist = new THREE.Mesh(new THREE.PlaneGeometry(28.0, 40.0), new THREE.MeshBasicMaterial({ color: 0x2a6678, transparent: true, opacity: 0.09, depthWrite: false, side: THREE.DoubleSide }));
  cisternMist.rotation.x = -Math.PI / 2; cisternMist.position.set(0, -1.35, -20.0); root.add(cisternMist);

  // Vault Mirror-Black Caustic Water, Diagonal Shafts & Dust Motes
  const vaultWaterUniforms = { uTime: { value: 0 }, uColor: { value: curCausticColor }, uTideSpeed: { value: curTideSpeed }, uTideAmp: { value: curTideAmp }, uWaveRadius: { value: waveRadius }, uWaveStrength: { value: waveStrength } };
  const vaultWater = new THREE.Mesh(new THREE.PlaneGeometry(28.0, 39.0), new THREE.ShaderMaterial({
    uniforms: vaultWaterUniforms,
    vertexShader: `varying vec3 vWorldPos; void main() { vec4 wp = modelMatrix * vec4(position, 1.0); vWorldPos = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: `
      uniform float uTime, uTideSpeed, uTideAmp, uWaveRadius, uWaveStrength; uniform vec3 uColor; varying vec3 vWorldPos;
      void main() {
        vec2 p = vWorldPos.xz; float t = uTime * uTideSpeed;
        float g = pow(clamp(0.55 + 0.45 * (sin(p.x*1.9+t*1.4)*cos(p.y*1.7-t*1.1) + sin((p.x+p.y)*2.6-t*1.8)*0.5) * uTideAmp, 0.0, 1.0), 5.0);
        float cr = smoothstep(13.5, 4.5, abs(p.x)) * (0.35 + 0.65 * pow(abs(sin(p.y*0.628)), 3.0));
        float ring = exp(-pow((length(p - vec2(0.0, -66.8)) - uWaveRadius) * 0.65, 2.0)) * uWaveStrength;
        vec3 col = vec3(0.010,0.012,0.014) + uColor * (g*0.16*uTideAmp + cr*0.12 + ring*1.35);
        gl_FragColor = vec4(col * (0.35 + 0.65 * (1.0 - smoothstep(12.0, 44.0, length(cameraPosition - vWorldPos)))), 1.0);
      }`,
  }));
  vaultWater.rotation.x = -Math.PI / 2; vaultWater.position.set(0, -0.22, -62.5); root.add(vaultWater);

  const vaultShaftMat = new THREE.MeshBasicMaterial({ color: curShaftColor.clone(), transparent: true, opacity: 0.07, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
  for (const sz of [-54.5, -62.5, -70.5]) {
    const sMesh = new THREE.Mesh(new THREE.ConeGeometry(4.8, 22.0, 20, 1, true), vaultShaftMat);
    sMesh.position.set(4.5, 7.6, sz); sMesh.rotation.z = 0.56; root.add(sMesh);
  }

  const moteCount = 260, motePos = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3] = (Math.random() - 0.5) * 20; motePos[i * 3 + 1] = 0.4 + Math.random() * 12.5; motePos[i * 3 + 2] = -46 - Math.random() * 32;
  }
  const moteGeo = new THREE.BufferGeometry(); moteGeo.setAttribute("position", new THREE.BufferAttribute(motePos, 3));
  const moteMat = new THREE.PointsMaterial({ color: curShaftColor.clone(), size: 0.09, transparent: true, opacity: 0.65, depthWrite: false, blending: THREE.AdditiveBlending });
  root.add(new THREE.Points(moteGeo, moteMat));

  /* ── 5-Key Light & Sound Instrument (Z = -66.8) ────────────────── */
  const instGroup = new THREE.Group(); instGroup.position.set(0, 1.12, -66.8); root.add(instGroup);
  const haloOuter = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.018, 12, 64), new THREE.MeshBasicMaterial({ color: 0xffb85c, transparent: true, opacity: 0.72 }));
  haloOuter.position.set(0, 1.55, 0); instGroup.add(haloOuter);
  const haloInner = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.014, 12, 48), new THREE.MeshBasicMaterial({ color: 0x7df0ff, transparent: true, opacity: 0.55 }));
  haloInner.position.set(0, 1.55, 0); instGroup.add(haloInner);

  const pillarSpecs = [
    { key: "SPECTRUM", x: -0.84, color: 0xffb85c },
    { key: "TIDE",     x: -0.42, color: 0x5ce6ff },
    { key: "CHORD",    x:  0.00, color: 0xffe0a0 },
    { key: "APERTURE", x:  0.42, color: 0xff9254 },
    { key: "SOUND",    x:  0.84, color: 0x7dffa0 },
  ];
  const pillarReadouts = [], pillarGlowMats = [];

  function makePillarCanvas(title, value, hex) {
    const c = document.createElement("canvas"); c.width = 256; c.height = 128;
    const g = c.getContext("2d"), tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const draw = (val, col = hex) => {
      g.clearRect(0, 0, 256, 128); g.fillStyle = "rgba(6,10,14,0.86)"; g.fillRect(4, 4, 248, 120);
      g.strokeStyle = col; g.lineWidth = 4; g.strokeRect(6, 6, 244, 116);
      g.fillStyle = "rgba(235,242,248,0.72)"; g.font = "600 22px ui-monospace, monospace"; g.textAlign = "center"; g.fillText(title, 128, 46);
      g.fillStyle = col; g.font = "700 26px ui-monospace, monospace"; g.fillText(val, 128, 94);
      tex.needsUpdate = true;
    };
    draw(value, hex);
    return { tex, draw };
  }
  function triggerChordWave() { chordCount++; waveRadius = 0.5; waveStrength = 1.0; haloPulse = 1.0; strikeSynthChord(true); }
  function updateInstrumentReadouts() {
    if (pillarReadouts.length < 5) return;
    const hex = `#${MOODS[moodIdx].caustic.getHexString()}`;
    pillarReadouts[0].draw(MOODS[moodIdx].name.split(" ")[1] || MOODS[moodIdx].name, hex);
    pillarReadouts[1].draw(TIDE_MODES[tideIdx].name, "#7df0ff");
    pillarReadouts[2].draw(chordCount > 0 ? `RESONATE #${chordCount}` : "STRIKE", hex);
    pillarReadouts[3].draw(APERTURE_MODES[apertureIdx].name, hex);
    pillarReadouts[4].draw(soundOn ? "PLAYING" : "SILENT", soundOn ? "#7dffa0" : "#6b7885");
    pillarGlowMats.forEach((m, i) => { if (i === 4) m.color.set(soundOn ? 0x7dffa0 : 0x263038); else m.color.copy(MOODS[moodIdx].caustic); });
  }

  pillarSpecs.forEach((spec, idx) => {
    const gMat = new THREE.MeshBasicMaterial({ color: spec.color }); pillarGlowMats.push(gMat);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.30, 0.26), new THREE.MeshStandardMaterial({ color: 0x10141a, roughness: 0.22, metalness: 0.72 }));
    body.position.set(spec.x, 0.15, 0); instGroup.add(body);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.04, 0.22), gMat); cap.position.set(spec.x, 0.32, 0); instGroup.add(cap);
    const ro = makePillarCanvas(spec.key, "—", "#ffb85c"); pillarReadouts.push(ro);
    const label = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.18), new THREE.MeshBasicMaterial({ map: ro.tex, transparent: true }));
    label.position.set(spec.x, 0.56, 0); instGroup.add(label);
    const hit = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.68, 0.34), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.set(spec.x, 0.34, 0); instGroup.add(hit);
    const actions = [
      () => { moodIdx = (moodIdx + 1) % MOODS.length; retuneDrone(); triggerChordWave(); updateInstrumentReadouts(); },
      () => { tideIdx = (tideIdx + 1) % TIDE_MODES.length; if (!soundOn) setSoundEnabled(true); updateInstrumentReadouts(); },
      () => { triggerChordWave(); updateInstrumentReadouts(); },
      () => { apertureIdx = (apertureIdx + 1) % APERTURE_MODES.length; if (!soundOn) setSoundEnabled(true); updateInstrumentReadouts(); },
      () => { setSoundEnabled(!soundOn); updateInstrumentReadouts(); },
    ];
    hit.userData.interact = { label: `INSTRUMENT · ${spec.key}`, onClick: actions[idx] };
    interactables.push(hit);
  });
  updateInstrumentReadouts();

  /* ── Spawn, Locomotion & HUD ────────────────────────────────────── */
  const EYE_H = 1.62;
  let camYaw = 0, camPitch = -0.02, lastZoneLabel = "";
  rig.position.set(0, 0, -2.5);
  camera.position.set(0, isVR() ? 0 : EYE_H, 0);

  function clampRig() {
    const z = Math.max(-69.3, Math.min(-0.8, rig.position.z));
    rig.position.z = z;
    const maxX = z <= -61.8 ? 3.45 : z <= -40.0 ? 1.15 : 1.38;
    rig.position.x = Math.max(-maxX, Math.min(maxX, rig.position.x));
    const dz = rig.position.z - (-66.8);
    if (Math.abs(rig.position.x) < 1.35 && Math.abs(dz) < 0.72) rig.position.z = dz >= 0 ? -66.8 + 0.72 : -66.8 - 0.72;
  }

  let hudJumpBtn = null;
  setHudButtons([
    { label: "← Core", sceneTarget: "core", href: "daemon-core.html" },
    { label: "Sound: Off", onClick: (b) => { hudSoundBtn = b; setSoundEnabled(!soundOn); } },
    { label: "Vault ▸", onClick: (b) => {
      hudJumpBtn = b;
      if (rig.position.z > -42) { rig.position.set(0, 0, -63.4); camYaw = 0; camPitch = -0.02; b.textContent = "◂ Cistern"; }
      else { rig.position.set(0, 0, -2.5); camYaw = 0; camPitch = -0.02; b.textContent = "Vault ▸"; }
    } },
  ]);
  hudSoundBtn = document.querySelector("#hud-actions button:nth-of-type(1)");
  hudJumpBtn = document.querySelector("#hud-actions button:nth-of-type(2)");

  const moveFwd = new THREE.Vector3(), moveRight = new THREE.Vector3(), blendedBg = new THREE.Color();

  return {
    root,
    interactables,
    onKeyDown: (k, e) => {
      if (k === "m") setSoundEnabled(!soundOn);
      else if (k === " ") { e.preventDefault(); triggerChordWave(); updateInstrumentReadouts(); }
    },
    onDragLook: (dx, dy) => { camYaw -= dx * 0.0036; camPitch = Math.max(-1.15, Math.min(1.15, camPitch - dy * 0.0036)); },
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
            const len = Math.hypot(f, s), spd = (keys.has("shift") ? 6.2 : 3.4) * dt;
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

      const m = MOODS[moodIdx], tide = TIDE_MODES[tideIdx], ap = APERTURE_MODES[apertureIdx], k = Math.min(1, dt * 2.2);
      curCausticColor.lerp(m.caustic, k); curShaftColor.lerp(m.shaft, k); curVaultTint.lerp(m.tint, k); curVaultFog.lerp(m.fog, k);
      curTideSpeed += (tide.speed - curTideSpeed) * k; curTideAmp += (tide.amp - curTideAmp) * k;
      curShaftGain += (ap.shaft - curShaftGain) * k; curCausticGain += (ap.caustic - curCausticGain) * k;
      if (waveStrength > 0.002) { waveRadius += dt * 11.5; waveStrength *= Math.pow(0.28, dt); } else waveStrength = 0;
      haloPulse *= Math.pow(0.15, dt);

      cisternUniforms.uTime.value = t; cisternWaterUniforms.uTime.value = t; vaultUniforms.uTime.value = t;
      vaultUniforms.uTideSpeed.value = curTideSpeed; vaultUniforms.uCausticGain.value = curCausticGain;
      vaultUniforms.uWaveRadius.value = waveRadius; vaultUniforms.uWaveStrength.value = waveStrength;
      vaultWaterUniforms.uTime.value = t; vaultWaterUniforms.uTideSpeed.value = curTideSpeed; vaultWaterUniforms.uTideAmp.value = curTideAmp;
      vaultWaterUniforms.uWaveRadius.value = waveRadius; vaultWaterUniforms.uWaveStrength.value = waveStrength;

      if (soundOn && audioCtx && t >= nextGenChordTime) {
        strikeSynthChord(false);
        nextGenChordTime = t + tide.chordMin + Math.random() * (tide.chordMax - tide.chordMin);
      }

      vaultShaftMat.color.copy(curShaftColor); vaultShaftMat.opacity = 0.055 * curShaftGain + haloPulse * 0.04;
      moteMat.color.copy(curShaftColor); moteMat.opacity = 0.45 * curShaftGain + 0.2;
      for (let i = 0; i < fanHubs.length; i++) fanHubs[i].rotation.y = t * (0.55 + (i % 2) * 0.14) * (i % 2 === 0 ? 1 : -1);
      haloOuter.rotation.y = t * 0.28; haloOuter.rotation.x = Math.sin(t * 0.42) * 0.25; haloOuter.material.color.copy(curCausticColor); haloOuter.scale.setScalar(1 + haloPulse * 0.14);
      haloInner.rotation.y = -t * 0.45; haloInner.rotation.z = Math.cos(t * 0.35) * 0.35;

      for (let i = 0; i < ledCount; i++) {
        const lm = ledMeta[i], b = 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(t * lm.rate + lm.phase), 3.0);
        if (lm.isCyan) tmpCol.setRGB(0.28 * b, 0.88 * b, 1.0 * b); else tmpCol.setRGB(1.0 * b, 0.56 * b, 0.18 * b);
        ledMesh.setColorAt(i, tmpCol);
      }
      ledMesh.instanceColor.needsUpdate = true;

      const pa = moteGeo.attributes.position.array;
      for (let i = 0; i < moteCount; i++) { pa[i * 3 + 1] += dt * 0.14; if (pa[i * 3 + 1] > 13.0) pa[i * 3 + 1] = 0.4; }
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
      const nextZone = rig.position.z > -40 ? "DEEP CISTERN CATHEDRAL · WALK TO THE VAULT" : rig.position.z > -46 ? "THE THRESHOLD" : `WATER-LIGHT VAULT · ${m.name}`;
      if (nextZone !== lastZoneLabel) {
        lastZoneLabel = nextZone; setBanner(nextZone);
        if (hudJumpBtn) hudJumpBtn.textContent = rig.position.z > -42 ? "Vault ▸" : "◂ Cistern";
      }
    },
    dispose: () => {
      try { if (audioCtx) audioCtx.close(); } catch (_) {}
      audioCtx = null;
    },
  };
}
