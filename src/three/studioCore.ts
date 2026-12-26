import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export const WASHI_BG_HEX = '#F9F7F2';
export const WASHI_BG_NUM = 0xf9f7f2;

export const _v3 = new THREE.Vector3();
export const _v3b = new THREE.Vector3();
export const _mat4 = new THREE.Matrix4();
export const _quat = new THREE.Quaternion();
export const _color = new THREE.Color();

let cachedIsSoftwareGl: boolean | null = null;

export function detectSoftwareGl(): boolean {
  if (cachedIsSoftwareGl !== null) return cachedIsSoftwareGl;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) {
      cachedIsSoftwareGl = true;
      return true;
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    cachedIsSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    return cachedIsSoftwareGl;
  } catch {
    cachedIsSoftwareGl = true;
    return true;
  }
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function createStudioRenderer(container: HTMLElement): {
  renderer: THREE.WebGLRenderer;
  isSoftwareGl: boolean;
} {
  const isSoftwareGl = detectSoftwareGl();
  const renderer = new THREE.WebGLRenderer({
    antialias: !isSoftwareGl,
    powerPreference: 'high-performance',
    alpha: false,
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setClearColor(WASHI_BG_NUM, 1);

  const w = Math.max(container.clientWidth, 1);
  const h = Math.max(container.clientHeight, 1);
  if (getComputedStyle(container).position === 'static') {
    container.style.position = 'relative';
  }
  renderer.setSize(w, h, false);
  renderer.domElement.style.position = 'absolute';
  renderer.domElement.style.inset = '0';
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  container.appendChild(renderer.domElement);

  return { renderer, isSoftwareGl };
}

/**
 * Observes container resizes without triggering ResizeObserver feedback loops:
 * - Skips no-op size changes
 * - Defers renderer.setSize(w, h, false) to the next animation frame
 * - Returns a cleanup callback to disconnect the observer and cancel pending frames
 */
export function observeContainerResize(
  container: HTMLElement,
  camera: THREE.PerspectiveCamera,
  renderer: THREE.WebGLRenderer
): () => void {
  let rafId = 0;
  let lastW = Math.max(container.clientWidth, 1);
  let lastH = Math.max(container.clientHeight, 1);
  let disposed = false;

  const ro = new ResizeObserver((entries) => {
    if (disposed) return;
    const entry = entries[0];
    const nextW = Math.max(Math.round(entry?.contentRect.width ?? container.clientWidth), 1);
    const nextH = Math.max(Math.round(entry?.contentRect.height ?? container.clientHeight), 1);
    if (nextW === lastW && nextH === lastH) return;
    lastW = nextW;
    lastH = nextH;

    if (rafId) cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(() => {
      rafId = 0;
      if (disposed) return;
      camera.aspect = lastW / lastH;
      camera.updateProjectionMatrix();
      renderer.setSize(lastW, lastH, false);
    });
  });

  ro.observe(container);

  return () => {
    disposed = true;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    ro.disconnect();
  };
}

export function applyStudioEnvironment(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer
): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  pmrem.dispose();
  return envTex;
}

export function addStudioLighting(
  scene: THREE.Scene,
  isSoftwareGl: boolean,
  opts?: { shadowBound?: number; keyColor?: number; keyIntensity?: number }
): {
  keyLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  rimLight: THREE.DirectionalLight;
} {
  const bound = opts?.shadowBound ?? 3.6;

  // Warm/cool contrast studio lighting rig
  const hemiLight = new THREE.HemisphereLight(0xf6f8fc, 0xddd2be, 1.05);
  hemiLight.position.set(0, 8, 0);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(
    opts?.keyColor ?? 0xfff3de,
    opts?.keyIntensity ?? 2.0
  );
  keyLight.position.set(3.8, 6.2, 4.2);
  keyLight.castShadow = !isSoftwareGl;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.near = 0.5;
  keyLight.shadow.camera.far = 18;
  keyLight.shadow.camera.left = -bound;
  keyLight.shadow.camera.right = bound;
  keyLight.shadow.camera.top = bound;
  keyLight.shadow.camera.bottom = -bound;
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.normalBias = 0.02;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xcddbf0, 0.8);
  rimLight.position.set(-4.2, 3.0, -3.6);
  scene.add(rimLight);

  return { keyLight, hemiLight, rimLight };
}

export function createContactShadowPlane(
  radius = 1.6,
  opacity = 0.28
): THREE.Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(128, 128, 10, 128, 128, 122);
    g.addColorStop(0, `rgba(38, 32, 24, ${opacity})`);
    g.addColorStop(0.55, `rgba(38, 32, 24, ${opacity * 0.42})`);
    g.addColorStop(1, 'rgba(38, 32, 24, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(radius * 2, radius * 2),
    new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.003;
  return mesh;
}

export function createWoodTexture(
  renderer: THREE.WebGLRenderer,
  baseHex = '#cfa87a',
  grainHex = '#b38654'
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = grainHex;
    for (let i = 0; i < 65; i++) {
      ctx.globalAlpha = 0.08 + ((i * 19) % 10) * 0.015;
      ctx.lineWidth = 1 + (i % 3);
      ctx.beginPath();
      const yBase = (i / 65) * 512;
      ctx.moveTo(0, yBase);
      for (let x = 0; x <= 512; x += 32) {
        ctx.lineTo(x, yBase + Math.sin(x * 0.014 + i * 0.7) * 5);
      }
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return tex;
}

export function createWashiPaperTexture(
  renderer: THREE.WebGLRenderer,
  withLines = true
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#fcfaf4';
    ctx.fillRect(0, 0, 512, 512);

    // Subtle paper fiber flecks
    ctx.fillStyle = 'rgba(130, 118, 98, 0.08)';
    for (let i = 0; i < 160; i++) {
      const x = (i * 97) % 512;
      const y = (i * 193) % 512;
      ctx.fillRect(x, y, 2 + (i % 4), 1);
    }

    if (withLines) {
      ctx.strokeStyle = 'rgba(46, 64, 87, 0.14)';
      ctx.lineWidth = 1.5;
      for (let y = 48; y < 500; y += 36) {
        ctx.beginPath();
        ctx.moveTo(28, y);
        ctx.lineTo(484, y);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(184, 59, 45, 0.25)';
      ctx.beginPath();
      ctx.moveTo(64, 24);
      ctx.lineTo(64, 488);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return tex;
}

export function createLabelTexture(
  renderer: THREE.WebGLRenderer,
  mainText: string,
  subText?: string,
  opts?: { bg?: string; fg?: string; accent?: string }
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = opts?.bg || '#fbf8f1';
    ctx.fillRect(0, 0, 512, 256);

    ctx.strokeStyle = opts?.accent || '#b83b2d';
    ctx.lineWidth = 6;
    ctx.strokeRect(18, 18, 476, 220);

    ctx.fillStyle = opts?.fg || '#1f242b';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const fontSize = mainText.length <= 3 ? 96 : mainText.length <= 6 ? 68 : 48;
    ctx.font = `600 ${fontSize}px "Noto Sans JP", "Plus Jakarta Sans", sans-serif`;
    ctx.fillText(mainText, 256, subText ? 108 : 128);

    if (subText) {
      ctx.fillStyle = '#5b6068';
      ctx.font = '500 28px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(subText, 256, 182);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return tex;
}

export function createHankoStampTexture(renderer: THREE.WebGLRenderer, glyph = '済'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 256, 256);
    ctx.strokeStyle = '#b83b2d';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(128, 128, 100, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#b83b2d';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 116px "Noto Sans JP", serif';
    ctx.fillText(glyph, 128, 134);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return tex;
}

/**
 * Software-WebGL fence pacing helper (waits for GPU commands then yields 80ms).
 */
export function afterDraw(
  renderer: THREE.WebGLRenderer,
  cb: () => void,
  registerTimer: (id: number) => void
): void {
  const gl = renderer.getContext() as WebGL2RenderingContext;
  if (!gl || typeof gl.fenceSync !== 'function') {
    const id = window.setTimeout(cb, 80);
    registerTimer(id);
    return;
  }
  const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush();
  const poll = () => {
    const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
    if (state === gl.UNSIGNALED) {
      registerTimer(window.setTimeout(poll, 5));
    } else {
      if (sync) gl.deleteSync(sync);
      registerTimer(window.setTimeout(cb, 80));
    }
  };
  registerTimer(window.setTimeout(poll, 5));
}

export function normalizeAndGroundObject(
  object: THREE.Object3D,
  targetSize = 1.25
): THREE.Object3D {
  const wrapper = new THREE.Group();
  const box = new THREE.Box3().setFromObject(object);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const maxDim = Math.max(size.x, size.y, size.z, 0.001);
  const scale = targetSize / maxDim;

  object.scale.multiplyScalar(scale);
  object.position.x -= center.x * scale;
  object.position.z -= center.z * scale;
  object.position.y -= box.min.y * scale;

  wrapper.add(object);
  return wrapper;
}

export function disposeObjectTree(root: THREE.Object3D): void {
  root.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (mesh.geometry && typeof mesh.geometry.dispose === 'function') {
      mesh.geometry.dispose();
    }
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of materials) {
      if (!mat) continue;
      const m = mat as THREE.MeshStandardMaterial;
      if (m.map) m.map.dispose();
      if (m.normalMap) m.normalMap.dispose();
      if (m.roughnessMap) m.roughnessMap.dispose();
      if (m.metalnessMap) m.metalnessMap.dispose();
      if (m.emissiveMap) m.emissiveMap.dispose();
      if (typeof m.dispose === 'function') m.dispose();
    }
  });
}

export function createSakuraPetalGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.05);
  shape.bezierCurveTo(0.05, -0.02, 0.055, 0.04, 0.015, 0.06);
  shape.lineTo(0, 0.04);
  shape.lineTo(-0.015, 0.06);
  shape.bezierCurveTo(-0.055, 0.04, -0.05, -0.02, 0, -0.05);
  return new THREE.ShapeGeometry(shape, 6);
}
