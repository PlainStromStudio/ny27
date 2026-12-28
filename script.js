import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RectAreaLightUniformsLib } from "three/addons/lights/RectAreaLightUniformsLib.js";

var canStartFW = false;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(
  75,
  window.innerWidth / window.innerHeight,
  0.1,
  1000,
);
const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: "high-performance",
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);

scene.background = new THREE.Color(0x02040a);

const starCount = 2500;
const positions = new Float32Array(starCount * 3);
const phases = new Float32Array(starCount);
const speeds = new Float32Array(starCount);
const sizes = new Float32Array(starCount);

for (let i = 0; i < starCount; i++) {
  const radius = 250 + Math.random() * 250;
  const theta = Math.random() * Math.PI * 2;
  const phi = Math.acos(2 * Math.random() - 1);

  positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
  positions[i * 3 + 1] = radius * Math.cos(phi);
  positions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);

  phases[i] = Math.random() * Math.PI * 2;
  speeds[i] = 1.5 + Math.random() * 3.5;
  sizes[i] = 1.2 + Math.random() * 2.2;
}

const starGeo = new THREE.BufferGeometry();
starGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
starGeo.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));
starGeo.setAttribute("aSpeed", new THREE.BufferAttribute(speeds, 1));
starGeo.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));

const starUniforms = {
  uTime: { value: 0 },
};

const starMat = new THREE.ShaderMaterial({
  uniforms: starUniforms,
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  vertexShader: `
    attribute float aPhase;
    attribute float aSpeed;
    attribute float aSize;
    uniform float uTime;
    varying float vAlpha;

    void main() {
      float twinkle = 0.5 + 0.5 * sin(uTime * aSpeed + aPhase);
      vAlpha = 0.2 + 0.7 * twinkle;

      vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
      gl_PointSize = aSize * (300.0 / -mvPosition.z);
      gl_Position = projectionMatrix * mvPosition;
    }
  `,
  fragmentShader: `
    varying float vAlpha;

    void main() {
      float dist = length(gl_PointCoord - vec2(0.5));
      if (dist > 0.5) discard;
      float glow = smoothstep(0.5, 0.05, dist);

      gl_FragColor = vec4(0.85, 0.9, 1.0, glow * vAlpha);
    }
  `,
});

const stars = new THREE.Points(starGeo, starMat);
scene.add(stars);

const cloudUniforms = {
  uTime: { value: 0 },
  uCloudColor: { value: new THREE.Color(0x090e1c) },
  uHighlightColor: { value: new THREE.Color(0x18233a) },
};

const cloudMat = new THREE.ShaderMaterial({
  uniforms: cloudUniforms,
  side: THREE.BackSide,
  transparent: true,
  depthWrite: false,
  vertexShader: `
    varying vec3 vWorldPos;
    void main() {
      vec4 worldPosition = modelMatrix * vec4(position, 1.0);
      vWorldPos = worldPosition.xyz;
      gl_Position = projectionMatrix * viewMatrix * worldPosition;
    }
  `,
  fragmentShader: `
    uniform float uTime;
    uniform vec3 uCloudColor;
    uniform vec3 uHighlightColor;
    varying vec3 vWorldPos;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }

    float noise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
        mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
        u.y
      );
    }

    float fbm(vec2 p) {
      float v = 0.0;
      float a = 0.5;
      for (int i = 0; i < 4; i++) {
        v += a * noise(p);
        p *= 2.02;
        a *= 0.5;
      }
      return v;
    }

    void main() {
      vec3 dir = normalize(vWorldPos);
      float horizonMask = smoothstep(0.02, 0.35, dir.y);
      if (horizonMask <= 0.0) discard;

      vec2 uv = dir.xz / (dir.y + 0.35) * 1.4;
      vec2 drift = vec2(uTime * 0.015, uTime * 0.008);

      float n1 = fbm(uv + drift);
      float n2 = fbm(uv * 1.8 - drift * 0.6 + n1);
      float density = smoothstep(0.48, 0.82, n2) * horizonMask;

      vec3 col = mix(uCloudColor, uHighlightColor, smoothstep(0.45, 0.85, n1));
      gl_FragColor = vec4(col, density * 0.6);
    }
  `,
});

const cloudDome = new THREE.Mesh(
  new THREE.SphereGeometry(220, 24, 16),
  cloudMat,
);
scene.add(cloudDome);

const controls = new OrbitControls(camera, renderer.domElement);
controls.minPolarAngle = Math.PI / 2.2;
controls.maxPolarAngle = controls.minPolarAngle;
controls.minDistance = 20;
controls.maxDistance = 20;
controls.minZoom = 1;
controls.maxZoom = 1;
controls.enabled = false;
controls.target.set(0, 23, -0.1);
controls.update();

const groundGeo = new THREE.CircleGeometry(120, 48);
const groundMat = new THREE.MeshStandardMaterial({
  color: 0x05070c,
  roughness: 0.95,
  metalness: 0.05,
});

scene.fog = new THREE.FogExp2(0x040710, 0.018);

const ground = new THREE.Mesh(groundGeo, groundMat);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

RectAreaLightUniformsLib.init();
const light = new THREE.RectAreaLight(0x9fb6dd, 3.2, 8, 8);
light.position.set(0, 50, 0);
light.rotation.x = THREE.MathUtils.degToRad(-90);
scene.add(light);

const rimLight = new THREE.DirectionalLight(0x4a6694, 0.55);
rimLight.position.set(0, 18, -5);
scene.add(rimLight);

const frontFill = new THREE.DirectionalLight(0x6e88b85);
frontFill.position.set(10, 14, 28);
scene.add(frontFill);

const topLight = new THREE.DirectionalLight(0x8fa8d6, 5);
topLight.position.set(8, 22, 26);
scene.add(topLight);

function createStoneTexture(col1, col2) {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = col1;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 1200; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = Math.random() * 2;
    const shade = 22 + Math.floor(Math.random() * 36);
    ctx.fillStyle = `rgb(${shade}, ${shade + 1}, ${shade + 4})`;
    ctx.fillRect(x, y, r, r);
  }

  ctx.strokeStyle = col2;
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    let cx = Math.random() * size;
    let cy = Math.random() * size;
    ctx.moveTo(cx, cy);
    for (let s = 0; s < 3; s++) {
      cx += (Math.random() - 0.5) * 40;
      cy += (Math.random() - 0.5) * 40;
      ctx.lineTo(cx, cy);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;

  return tex;
}

const stoneTex = createStoneTexture("#4a4c52", "rgba(8, 10, 14, 0.75)");
const stoneMat = new THREE.MeshStandardMaterial({
  map: stoneTex,
  bumpMap: stoneTex,
  bumpScale: 0.08,
  color: 0x8b93a3,
  roughness: 0.85,
  metalness: 0.05,
  side: THREE.DoubleSide,
});

const stoneTexBox = createStoneTexture("#2d2e31", "rgba(0, 0, 0, 0.75)");
const stoneMatBox = new THREE.MeshStandardMaterial({
  map: stoneTexBox,
  bumpMap: stoneTexBox,
  bumpScale: 0.08,
  color: 0x8b93a3,
  roughness: 0.85,
  metalness: 0.05,
  side: THREE.DoubleSide,
});

{
  const rooftopGroup = new THREE.Group();
  rooftopGroup.position.set(-2.1, 0, 24.2);
  rooftopGroup.rotation.y = THREE.MathUtils.degToRad(45);

  const roofW = 14;
  const roofD = 8;
  const roofTopY = 23.4;

  const base = new THREE.Mesh(
    new THREE.BoxGeometry(roofW, roofTopY, roofD),
    stoneMatBox,
  );
  base.position.y = roofTopY / 2;
  base.castShadow = true;
  base.receiveShadow = true;
  rooftopGroup.add(base);

  const floor = new THREE.Mesh(
    new THREE.BoxGeometry(roofW + 0.1, 0.25, roofD + 0.1),
    stoneMatBox,
  );
  floor.position.y = roofTopY + 0.12;
  floor.receiveShadow = true;
  rooftopGroup.add(floor);

  const frontZ = -roofD / 2 + 0.25;
  const parapetWall = new THREE.Mesh(
    new THREE.BoxGeometry(roofW + 0.2, 0.75, 0.5),
    stoneMatBox,
  );
  parapetWall.position.set(0, roofTopY + 0.6, frontZ);
  parapetWall.castShadow = true;
  parapetWall.receiveShadow = true;
  rooftopGroup.add(parapetWall);

  const numSlabs = 10;
  const slabW = (roofW + 0.4) / numSlabs;
  for (let i = 0; i < numSlabs; i++) {
    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(slabW - 0.05, 0.22, 0.72),
      stoneMat,
    );
    slab.position.set(
      -(roofW + 0.4) / 2 + slabW * (i + 0.5),
      roofTopY + 1.05 + (Math.random() - 0.5) * 0.03,
      frontZ,
    );
    slab.rotation.set(
      (Math.random() - 0.5) * 0.03,
      (Math.random() - 0.5) * 0.04,
      (Math.random() - 0.5) * 0.03,
    );
    slab.castShadow = true;
    slab.receiveShadow = true;
    rooftopGroup.add(slab);
  }

  [-roofW / 2 + 0.25, roofW / 2 - 0.25].forEach((sideX) => {
    const sideWall = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 0.75, roofD),
      stoneMatBox,
    );
    sideWall.position.set(sideX, roofTopY + 0.6, 0);
    rooftopGroup.add(sideWall);

    const sideCap = new THREE.Mesh(
      new THREE.BoxGeometry(0.7, 0.2, roofD + 0.1),
      stoneMat,
    );
    sideCap.position.set(sideX, roofTopY + 1.05, 0);
    rooftopGroup.add(sideCap);
  });

  const acUnit = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.9, 1.2), stoneMat);
  acUnit.position.set(-4.2, roofTopY + 0.68, -1.6);
  acUnit.castShadow = true;
  acUnit.receiveShadow = true;
  rooftopGroup.add(acUnit);

  const ventTop = new THREE.Mesh(
    new THREE.CylinderGeometry(0.35, 0.35, 0.12, 12),
    stoneMatBox,
  );
  ventTop.position.set(-4.2, roofTopY + 1.18, -1.6);
  rooftopGroup.add(ventTop);

  const barPositions = [
    { w: 0.39, h: 0.05, d: 0.05, x: 2.2, y: roofTopY + 1.18, z: frontZ },
    { w: 0.05, h: 0.05, d: 0.39, x: 2.4, y: roofTopY + 1.18, z: frontZ },
    { w: 0.05, h: 0.05, d: 0.4, x: -2.2, y: roofTopY + 1.18, z: frontZ },
    { w: 0.4, h: 0.05, d: 0.05, x: -2.0, y: roofTopY + 1.18, z: frontZ },
  ];
  barPositions.forEach((b) => {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(b.w, b.h, b.d),
      stoneMatBox,
    );
    mesh.position.set(b.x, b.y, b.z);
    rooftopGroup.add(mesh);
  });

  scene.add(rooftopGroup);
}

{
  const skylineGroup = new THREE.Group();

  function createPixelWindowTex(
    bgHex,
    glowHex,
    accentHex,
    cols = 8,
    rows = 24,
    density = 0.45,
  ) {
    const canvas = document.createElement("canvas");
    canvas.width = 64;
    canvas.height = 128;
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingEnabled = false;

    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const cellW = canvas.width / cols;
    const cellH = canvas.height / rows;
    const winW = Math.max(1, Math.floor(cellW * 0.45));
    const winH = Math.max(1, Math.floor(cellH * 0.55));
    const padX = Math.floor((cellW - winW) * 0.5);
    const padY = Math.floor((cellH - winH) * 0.5);

    for (let r = 0; r < rows; r++) {
      const litRow = Math.random() < 0.14;
      for (let c = 0; c < cols; c++) {
        if (litRow || Math.random() < density) {
          const pick = Math.random();
          ctx.fillStyle =
            pick > 0.78 ? accentHex : pick > 0.25 ? glowHex : "#9bb8e8";
          ctx.fillRect(c * cellW + padX, r * cellH + padY, winW, winH);
        }
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  const darkRoofMat = new THREE.MeshStandardMaterial({
    color: 0x0b0f18,
    roughness: 0.9,
  });

  const towerMatA = new THREE.MeshStandardMaterial({
    map: createPixelWindowTex("#0a101d", "#ffd27d", "#34e8c8", 8, 28, 0.42),
    emissiveMap: createPixelWindowTex(
      "#0a101d",
      "#ffd27d",
      "#34e8c8",
      8,
      28,
      0.42,
    ),
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.85,
    roughness: 0.7,
  });

  const towerMatB = new THREE.MeshStandardMaterial({
    map: createPixelWindowTex("#0d1322", "#9ec5ff", "#ff6b6b", 6, 24, 0.48),
    emissiveMap: createPixelWindowTex(
      "#0d1322",
      "#9ec5ff",
      "#ff6b6b",
      6,
      24,
      0.48,
    ),
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.85,
    roughness: 0.7,
  });

  const supertallGroup = new THREE.Group();
  supertallGroup.position.set(1.5, 0, -28);

  const mainShaft = new THREE.Mesh(
    new THREE.BoxGeometry(3.6, 22, 3.6),
    towerMatA,
  );
  mainShaft.position.y = 11;
  supertallGroup.add(mainShaft);

  const upperShaft = new THREE.Mesh(
    new THREE.BoxGeometry(2.8, 3.2, 2.8),
    towerMatB,
  );
  upperShaft.position.y = 23.6;
  supertallGroup.add(upperShaft);

  const crownCap = new THREE.Mesh(
    new THREE.BoxGeometry(1.8, 1.0, 1.8),
    darkRoofMat,
  );
  crownCap.position.y = 25.7;
  supertallGroup.add(crownCap);

  skylineGroup.add(supertallGroup);

  const bcastGroup = new THREE.Group();
  bcastGroup.position.set(-22, 0, -24);

  const bcastBase = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 6.5, 2.2),
    towerMatA,
  );
  bcastBase.position.y = 3.25;
  bcastGroup.add(bcastBase);

  const bcastStem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.42, 7.5, 8),
    darkRoofMat,
  );
  bcastStem.position.y = 10.2;
  bcastGroup.add(bcastStem);

  const deckMat = new THREE.MeshStandardMaterial({
    color: 0x4fd1c5,
    emissive: 0x2bb6a8,
    emissiveIntensity: 0.9,
  });
  const obsDeck = new THREE.Mesh(
    new THREE.CylinderGeometry(1.35, 1.05, 0.9, 12),
    deckMat,
  );
  obsDeck.position.y = 13.8;
  bcastGroup.add(obsDeck);

  const spireMat = new THREE.MeshStandardMaterial({
    color: 0x7c8ca6,
    metalness: 0.5,
    roughness: 0.4,
  });
  const spire = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.16, 5.5, 6),
    spireMat,
  );
  spire.position.y = 17.0;
  bcastGroup.add(spire);

  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff3333 });
  const beacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 8, 8),
    beaconMat,
  );
  beacon.position.y = 19.8;
  bcastGroup.add(beacon);
  window._skylineBeacon = beacon;

  skylineGroup.add(bcastGroup);

  const mats = [towerMatA, towerMatB];
  const buckets = [[], []];

  for (let x = -75; x <= 75; x += 2.6) {
    for (let z = -50; z <= 0; z += 2.6) {
      const distFromCenter = Math.hypot(x, z);
      const distFromLedge = Math.hypot(x, z - 17);
      const distFromSupertall = Math.hypot(x - 1.5, z + 28);
      const distFromBcast = Math.hypot(x + 22, z + 24);

      if (
        distFromCenter < 8.5 ||
        distFromLedge < 6.0 ||
        distFromSupertall < 3.2 ||
        distFromBcast < 2.6
      ) {
        continue;
      }
      if (Math.random() < 0.14) continue;

      const w = 1.1 + Math.random() * 1.6;
      const d = 1.1 + Math.random() * 1.6;
      const tier = Math.random();
      const h =
        tier > 0.78
          ? 9.5 + Math.random() * 7.5
          : tier > 0.35
            ? 4.2 + Math.random() * 5.0
            : 1.4 + Math.random() * 2.5;

      const idx = Math.floor(Math.random() * mats.length);
      buckets[idx].push({
        x: x + (Math.random() - 0.5) * 0.45,
        y: h * 0.5,
        z: z + (Math.random() - 0.5) * 0.45,
        w,
        h,
        d,
      });
    }
  }

  const dummy = new THREE.Object3D();
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);

  buckets.forEach((list, i) => {
    if (!list.length) return;
    const mat = mats[i];
    const inst = new THREE.InstancedMesh(
      boxGeo,
      [mat, mat, darkRoofMat, darkRoofMat, mat, mat],
      list.length,
    );
    list.forEach((b, n) => {
      dummy.position.set(b.x, b.y, b.z);
      dummy.scale.set(b.w, b.h, b.d);
      dummy.updateMatrix();
      inst.setMatrixAt(n, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    skylineGroup.add(inst);
  });

  scene.add(skylineGroup);
}

const AudioCtx = window.AudioContext || window.webkitAudioContext;
let audioCtx = null;
let whistleBuffer = null;
let boomBuffer = null;
let soundsLoading = false;

async function loadSoundBuffers() {
  if (!audioCtx || soundsLoading || (whistleBuffer && boomBuffer)) return;
  soundsLoading = true;

  const whistleUrl = `${import.meta.env.BASE_URL}whistle.mp3`;
  const boomUrl = `${import.meta.env.BASE_URL}explosion.mp3`;

  try {
    const [wRes, bRes] = await Promise.all([fetch(whistleUrl), fetch(boomUrl)]);
    if (!wRes.ok || !bRes.ok) {
      throw new Error(`Audio fetch failed: whistle=${wRes.status}, boom=${bRes.status}`);
    }

    const [wArr, bArr] = await Promise.all([
      wRes.arrayBuffer(),
      bRes.arrayBuffer(),
    ]);

    [whistleBuffer, boomBuffer] = await Promise.all([
      audioCtx.decodeAudioData(wArr),
      audioCtx.decodeAudioData(bArr),
    ]);
  } catch (err) {
    console.error("Failed to load fireworks audio:", err);
  } finally {
    soundsLoading = false;
  }
}

function ensureAudio() {
  if (!audioCtx) {
    audioCtx = new AudioCtx();
    loadSoundBuffers();
  }
  if (audioCtx.state === "suspended") {
    audioCtx.resume();
  }
  if (!whistleBuffer || !boomBuffer) {
    loadSoundBuffers();
  }
}

function startWhistle() {
  if (!audioCtx || !whistleBuffer) return null;

  const src = audioCtx.createBufferSource();
  src.buffer = whistleBuffer;
  src.loop = true;

  src.playbackRate.value = 0.92 + Math.random() * 0.18;

  const gain = audioCtx.createGain();
  gain.gain.setValueAtTime(0.35, audioCtx.currentTime);

  src.connect(gain);
  gain.connect(audioCtx.destination);
  src.start();

  return { src, gain, stopped: false };
}

function stopWhistle(whistle) {
  if (!whistle || whistle.stopped || !audioCtx) return;
  whistle.stopped = true;

  const now = audioCtx.currentTime;
  whistle.gain.gain.cancelScheduledValues(now);
  whistle.gain.gain.setValueAtTime(
    Math.max(0.0001, whistle.gain.gain.value),
    now,
  );
  whistle.gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.02);

  try {
    whistle.src.stop(now + 0.025);
  } catch (_) {}
}

function playExplosionSound() {
  if (!audioCtx || !boomBuffer) return;

  const src = audioCtx.createBufferSource();
  src.buffer = boomBuffer;
  src.playbackRate.value = 0.9 + Math.random() * 0.2;

  const gain = audioCtx.createGain();
  gain.gain.setValueAtTime(0.6, audioCtx.currentTime);

  src.connect(gain);
  gain.connect(audioCtx.destination);
  src.start();
}

const MAX_PARTICLES = 6000;
const pPositions = new Float32Array(MAX_PARTICLES * 3);
const pColors = new Float32Array(MAX_PARTICLES * 3);
const pVelocities = new Float32Array(MAX_PARTICLES * 3);
const pLife = new Float32Array(MAX_PARTICLES);
const pMaxLife = new Float32Array(MAX_PARTICLES);
let pCursor = 0;

for (let i = 0; i < MAX_PARTICLES; i++) {
  pPositions[i * 3 + 1] = -9999;
}

const particleGeo = new THREE.BufferGeometry();
particleGeo.setAttribute("position", new THREE.BufferAttribute(pPositions, 3));
particleGeo.setAttribute("color", new THREE.BufferAttribute(pColors, 3));

const particleMat = new THREE.PointsMaterial({
  size: 0.42,
  vertexColors: true,
  transparent: true,
  opacity: 0.95,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
});

const particleSystem = new THREE.Points(particleGeo, particleMat);
particleSystem.frustumCulled = false;
scene.add(particleSystem);

function emitParticle(x, y, z, vx, vy, vz, color, life) {
  const i = pCursor;
  pCursor = (pCursor + 1) % MAX_PARTICLES;

  pPositions[i * 3] = x;
  pPositions[i * 3 + 1] = y;
  pPositions[i * 3 + 2] = z;

  pVelocities[i * 3] = vx;
  pVelocities[i * 3 + 1] = vy;
  pVelocities[i * 3 + 2] = vz;

  pColors[i * 3] = color.r;
  pColors[i * 3 + 1] = color.g;
  pColors[i * 3 + 2] = color.b;

  pLife[i] = life;
  pMaxLife[i] = life;
}

const rockets = [];
const gravity = 9.8;
const palette = [
  0xff595e, 0xffca3a, 0x8ac926, 0x1982c4, 0x6a4c93, 0xff9f1c, 0x4fd1c5,
];

function spawnFirework(targetX, targetZ) {
  ensureAudio();
  const color = new THREE.Color(
    palette[Math.floor(Math.random() * palette.length)],
  );

  const startX = targetX !== undefined ? targetX : (Math.random() - 0.5) * 70;
  const startZ = targetZ !== undefined ? targetZ : -45 + Math.random() * 45;
  const burstY = 16 + Math.random() * 20;

  const tiltAngle = Math.random() * 0.2;
  const azimuth = Math.random() * Math.PI * 2;
  const speed = Math.sqrt(2 * gravity * burstY) * (0.98 + Math.random() * 0.12);

  rockets.push({
    x: startX,
    y: 0.2,
    z: startZ,
    vx: Math.sin(tiltAngle) * Math.cos(azimuth) * speed,
    vy: Math.cos(tiltAngle) * speed,
    vz: Math.sin(tiltAngle) * Math.sin(azimuth) * speed,
    burstY,
    color,
    whistle: startWhistle(),
  });
}

function explodeRocket(r) {
  stopWhistle(r.whistle);
  playExplosionSound();

  const sparkCount = 90;
  for (let i = 0; i < sparkCount; i++) {
    const u = Math.random();
    const v = Math.random();
    const theta = u * 2 * Math.PI;
    const phi = Math.acos(2 * v - 1);
    const burstSpeed = 4 + Math.random() * 8;

    const vx = Math.sin(phi) * Math.cos(theta) * burstSpeed + r.vx * 0.15;
    const vy = Math.cos(phi) * burstSpeed + r.vy * 0.15;
    const vz = Math.sin(phi) * Math.sin(theta) * burstSpeed + r.vz * 0.15;

    emitParticle(r.x, r.y, r.z, vx, vy, vz, r.color, 1.0 + Math.random() * 0.7);
  }
}

renderer.domElement.addEventListener("pointerdown", (e) => {
  if (canStartFW) {
    spawnFirework();
  }
});

let messagenum = 0;
let messages = [
  "",
  "It has been a long year.",
  "Perhaps it feels like just another season drifting by,",
  "Or perhaps it carries memories you hold close to your heart.",
  "Either way,",
  "Every step we took,\nEvery storm we weathered,",
  "Was woven into His greater plan.",
  "Those who cling tightly to yesterday\nWill fade holding onto what is already gone,",
  "While those brave enough to let go\nWill step into the promise of tomorrow.",
  "There is no guarantee that today will outshine yesterday,\nOr that tomorrow will be gentler than today.",
  "Yet the choice to linger in the past or step forward into the dawn is yours,",
  "And God walks beside those who follow His light,\nThrough both the laughter and the tears.",
  "So, do not be afraid.",
  "With hope for all that lies ahead, I wish you a",
  "Happy New Year 2027!",
];

let isEnding = false;
let isAnimatingText = false;
const messageEl = document.getElementById("message");
const overlay = document.getElementById("trans");
const msgMusic = document.getElementById("msgMusic");
const nyMusic = document.getElementById("nyMusic");

function endOverlay() {
  if (isEnding) return;
  isEnding = true;

  fadeOutAndStop(msgMusic, 500);
  nyMusic.play();
  overlay.classList.add("animate");
  overlay.addEventListener(
    "animationend",
    () => {
      overlay.remove();
      canStartFW = true;
    },
    { once: true }
  );
}

overlay.addEventListener("click", () => {
  if (isEnding || isAnimatingText) return;
  messagenum += 1;

  if (messagenum === 1) {
    msgMusic.play();
  }

  if (messagenum >= messages.length) {
    endOverlay();
    return;
  }

  const lastIndex = messages.length - 1;
  const progress = lastIndex > 0 ? Math.min(messagenum / lastIndex, 1) : 1;
  const currentTop = 50 - (30 * progress);

  isAnimatingText = true;
  messageEl.classList.add("fade-out");

  setTimeout(() => {
    messageEl.textContent = messages[messagenum];
    messageEl.style.top = `${currentTop}%`;
    messageEl.classList.remove("fade-out");
    isAnimatingText = false;

    if (messagenum === messages.length - 1) {
      endOverlay();
    }
  }, 250);
});


function fadeOutAndStop(audio, duration) {
  if (audio.paused) return;

  const startVolume = audio.volume;
  const startTime = performance.now();

  function fadeStep(currentTime) {
    const elapsed = currentTime - startTime;
    const progress = Math.min(elapsed / duration, 1);

    audio.volume = startVolume * (1 - progress);

    if (progress < 1) {
      requestAnimationFrame(fadeStep);
    } else {
      audio.pause();
      audio.currentTime = 0;
      audio.volume = startVolume;
    }
  }

  requestAnimationFrame(fadeStep);
}

let autoTimer = 1.0;

function updateFireworks(delta) {
  autoTimer -= delta;
  if (autoTimer <= 0 && canStartFW) {
    spawnFirework();
    autoTimer = 1.2 + Math.random() * 1.0;
  }

  for (let i = rockets.length - 1; i >= 0; i--) {
    const r = rockets[i];
    r.vy -= gravity * delta;
    r.x += r.vx * delta;
    r.y += r.vy * delta;
    r.z += r.vz * delta;

    emitParticle(r.x, r.y, r.z, 0, -1, 0, r.color, 0.25);

    if (r.y >= r.burstY || r.vy <= 0) {
      explodeRocket(r);
      rockets.splice(i, 1);
    }
  }

  const drag = Math.max(0, 1 - delta * 1.3);
  for (let i = 0; i < MAX_PARTICLES; i++) {
    if (pLife[i] <= 0) continue;

    pLife[i] -= delta;
    if (pLife[i] <= 0) {
      pPositions[i * 3 + 1] = -9999;
      continue;
    }

    pVelocities[i * 3 + 1] -= gravity * 0.55 * delta;
    pVelocities[i * 3] *= drag;
    pVelocities[i * 3 + 1] *= drag;
    pVelocities[i * 3 + 2] *= drag;

    pPositions[i * 3] += pVelocities[i * 3] * delta;
    pPositions[i * 3 + 1] += pVelocities[i * 3 + 1] * delta;
    pPositions[i * 3 + 2] += pVelocities[i * 3 + 2] * delta;

    const fade = Math.max(0, pLife[i] / pMaxLife[i]);
    if (fade < 0.98) {
      pColors[i * 3] *= 0.96;
      pColors[i * 3 + 1] *= 0.96;
      pColors[i * 3 + 2] *= 0.96;
    }
  }

  particleGeo.attributes.position.needsUpdate = true;
  particleGeo.attributes.color.needsUpdate = true;
}

let lastTime = 0;

function animate(time) {
  requestAnimationFrame(animate);

  const seconds = time * 0.001;
  const delta = Math.min(seconds - lastTime, 0.1);
  lastTime = seconds;

  updateFireworks(delta);

  stars.rotation.y -= 0.0001;
  starUniforms.uTime.value = seconds;
  cloudUniforms.uTime.value = seconds;

  if (window._skylineBeacon) {
    window._skylineBeacon.visible = Math.sin(seconds * 2.5) > 0.2;
  }

  controls.target.set(
    0.8 * Math.sin(seconds * 0.2),
    23 + 0.1 * Math.sin(seconds * 0.3),
    -0.1,
  );
  controls.update();

  renderer.render(scene, camera);
}
requestAnimationFrame(animate);
