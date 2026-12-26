import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { RegisterKey } from '../shared/types';
import {
  addStudioLighting,
  afterDraw,
  applyStudioEnvironment,
  createContactShadowPlane,
  createStudioRenderer,
  disposeObjectTree,
  observeContainerResize,
  prefersReducedMotion,
  WASHI_BG_NUM,
} from './studioCore';

interface SpeakingStageSceneProps {
  theme: 'cafe' | 'izakaya' | 'office';
  register: RegisterKey;
  userAmplitude: number; // 0..1
  senseiAmplitude: number; // 0..1
  isLiveActive: boolean;
  className?: string;
}

const THEME_COLORS = {
  cafe: { lantern: '#f0b86e', emissive: '#e08b36', beam: '#9e7448' },
  izakaya: { lantern: '#c84231', emissive: '#b83b2d', beam: '#6b4a30' },
  office: { lantern: '#39516d', emissive: '#2e4057', beam: '#b38b5d' },
};

export function SpeakingStageScene({
  theme,
  register,
  userAmplitude,
  senseiAmplitude,
  isLiveActive,
  className = '',
}: SpeakingStageSceneProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [fallback, setFallback] = useState(false);

  const themeRef = useRef(theme);
  const registerRef = useRef(register);
  const userAmpRef = useRef(userAmplitude);
  const senseiAmpRef = useRef(senseiAmplitude);
  const liveRef = useRef(isLiveActive);

  useEffect(() => {
    themeRef.current = theme;
  }, [theme]);
  useEffect(() => {
    registerRef.current = register;
  }, [register]);
  useEffect(() => {
    userAmpRef.current = userAmplitude;
  }, [userAmplitude]);
  useEffect(() => {
    senseiAmpRef.current = senseiAmplitude;
  }, [senseiAmplitude]);
  useEffect(() => {
    liveRef.current = isLiveActive;
  }, [isLiveActive]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    let isSoftwareGl = false;
    try {
      const created = createStudioRenderer(container);
      renderer = created.renderer;
      isSoftwareGl = created.isSoftwareGl;
    } catch {
      setFallback(true);
      return;
    }

    const reducedMotion = prefersReducedMotion();
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(WASHI_BG_NUM);
    scene.fog = new THREE.Fog(WASHI_BG_NUM, 6, 14);
    const envTex = applyStudioEnvironment(scene, renderer);
    addStudioLighting(scene, isSoftwareGl, { shadowBound: 2.8 });

    const camera = new THREE.PerspectiveCamera(
      36,
      Math.max(container.clientWidth, 1) / Math.max(container.clientHeight, 1),
      0.1,
      30
    );
    camera.position.set(0, 1.35, 3.3);
    camera.lookAt(0, 0.85, 0);

    scene.add(createContactShadowPlane(2.2, 0.22));

    // Cedar crossbeam frame holding the lantern
    const beamMat = new THREE.MeshStandardMaterial({ color: '#7d5b3e', roughness: 0.72 });
    const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.1, 0.12), beamMat);
    crossBeam.position.set(0, 1.72, 0);
    scene.add(crossBeam);

    // Side sliding shoji screens reacting to uchi-soto register distance
    const shojiMat = new THREE.MeshStandardMaterial({
      color: '#fcfaf3',
      roughness: 0.9,
      transparent: true,
      opacity: 0.78,
    });
    const makeScreen = () => {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.48, 0.03), shojiMat));
      for (const y of [-0.72, -0.24, 0.24, 0.72]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.03, 0.045), beamMat);
        bar.position.y = y;
        g.add(bar);
      }
      g.position.set(0, 0.78, -0.65);
      return g;
    };
    const leftShoji = makeScreen();
    const rightShoji = makeScreen();
    scene.add(leftShoji, rightShoji);

    // Swaying lantern resonator assembly
    const lanternPivot = new THREE.Group();
    lanternPivot.position.set(0, 1.68, 0);
    const cord = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.012, 0.34, 8),
      new THREE.MeshStandardMaterial({ color: '#24201c', roughness: 0.8 })
    );
    cord.position.y = -0.17;
    lanternPivot.add(cord);

    const lanternMat = new THREE.MeshStandardMaterial({
      color: THEME_COLORS.cafe.lantern,
      roughness: 0.65,
      emissive: THEME_COLORS.cafe.emissive,
      emissiveIntensity: 0.35,
    });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.38, 28, 22), lanternMat);
    body.scale.set(0.92, 1.28, 0.92);
    body.position.y = -0.78;
    body.castShadow = true;
    lanternPivot.add(body);

    for (let i = -2; i <= 2; i++) {
      const r = Math.sqrt(Math.max(0.12, 1 - (i * 0.28) ** 2)) * 0.352;
      const rib = new THREE.Mesh(
        new THREE.TorusGeometry(r, 0.008, 6, 28),
        new THREE.MeshStandardMaterial({ color: '#1f242b', roughness: 0.7 })
      );
      rib.rotation.x = Math.PI / 2;
      rib.position.y = -0.78 + i * 0.14;
      lanternPivot.add(rib);
    }
    const capTop = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.24, 0.07, 20),
      new THREE.MeshStandardMaterial({ color: '#1f242b', roughness: 0.45, metalness: 0.2 })
    );
    capTop.position.y = -0.34;
    lanternPivot.add(capTop);

    const capBot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.18, 0.07, 20),
      new THREE.MeshStandardMaterial({ color: '#1f242b', roughness: 0.45, metalness: 0.2 })
    );
    capBot.position.y = -1.22;
    lanternPivot.add(capBot);

    scene.add(lanternPivot);

    // 4 Concentric audio-reactive resonance rings
    const rings: THREE.Mesh[] = [];
    for (let i = 0; i < 4; i++) {
      const rMat = new THREE.MeshBasicMaterial({
        color: '#b83b2d',
        transparent: true,
        opacity: 0.18,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.45 + i * 0.16, 0.475 + i * 0.16, 48), rMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.04 + i * 0.005;
      scene.add(ring);
      rings.push(ring);
    }

    const tmpLanternColor = new THREE.Color();
    const tmpEmissiveColor = new THREE.Color();
    const tmpBeamColor = new THREE.Color();
    let smoothedAmp = 0;
    let elapsed = 0;
    let lastTime = performance.now();
    let rafId = 0;
    let disposed = false;
    const timers: number[] = [];

    const disposeResize = observeContainerResize(container, camera, renderer);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setFallback(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      if (!reducedMotion) elapsed += dt;

      const palette = THEME_COLORS[themeRef.current];
      const uAmp = userAmpRef.current;
      const sAmp = senseiAmpRef.current;
      const activeAmp = Math.max(uAmp, sAmp);
      smoothedAmp = THREE.MathUtils.damp(smoothedAmp, activeAmp, 10, dt);

      tmpLanternColor.set(palette.lantern);
      tmpEmissiveColor.set(uAmp > sAmp + 0.05 ? '#b83b2d' : sAmp > 0.05 ? '#2e4057' : palette.emissive);
      tmpBeamColor.set(palette.beam);
      lanternMat.color.lerp(tmpLanternColor, Math.min(1, dt * 4));
      lanternMat.emissive.lerp(tmpEmissiveColor, Math.min(1, dt * 6));
      beamMat.color.lerp(tmpBeamColor, Math.min(1, dt * 4));

      lanternMat.emissiveIntensity =
        0.28 + smoothedAmp * 1.15 + (liveRef.current ? 0.14 : 0) + Math.sin(elapsed * 1.6) * 0.06;

      // Ambient lantern sway energized by voice
      lanternPivot.rotation.z = Math.sin(elapsed * 0.9) * (0.04 + smoothedAmp * 0.09);
      lanternPivot.rotation.x = Math.cos(elapsed * 0.65) * 0.025;

      // Spatial uchi-soto panel separation
      const targetGap =
        registerRef.current === 'casual' ? 0.72 : registerRef.current === 'polite' ? 1.05 : 1.38;
      leftShoji.position.x = THREE.MathUtils.damp(leftShoji.position.x, -targetGap, 4.2, dt);
      rightShoji.position.x = THREE.MathUtils.damp(rightShoji.position.x, targetGap, 4.2, dt);

      // Audio-reactive ripple rings
      rings.forEach((ring, i) => {
        const wave = ((elapsed * (0.45 + smoothedAmp * 0.9) + i * 0.25) % 1);
        const scale = 0.85 + wave * (0.65 + smoothedAmp * 0.95);
        ring.scale.setScalar(scale);
        const mat = ring.material as THREE.MeshBasicMaterial;
        mat.color.copy(lanternMat.emissive);
        mat.opacity = (1 - wave) * (0.14 + smoothedAmp * 0.52);
      });

      renderer.render(scene, camera);
      if (isSoftwareGl) afterDraw(renderer, tick, (id) => timers.push(id));
      else rafId = requestAnimationFrame(tick);
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      timers.forEach((id) => window.clearTimeout(id));
      disposeResize();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      disposeObjectTree(scene);
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (fallback) {
    return (
      <div className={`flex flex-col items-center justify-center rounded-xl border border-[#e4dfd3] bg-[#f2efe7] p-6 ${className}`}>
        <span className="font-jp text-4xl font-semibold text-[#b83b2d]">声</span>
        <span className="mt-2 text-xs text-[#5b6068]">Speaking Resonance Stage</span>
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      className={`overflow-hidden rounded-xl border border-[#e4dfd3] bg-[#f9f7f2] ${className}`}
      aria-label="Audio-reactive 3D Japanese speaking atmosphere stage"
    />
  );
}
