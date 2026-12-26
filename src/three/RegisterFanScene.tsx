import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { RegisterKey } from '../shared/types';
import {
  addStudioLighting,
  afterDraw,
  applyStudioEnvironment,
  createStudioRenderer,
  createWoodTexture,
  disposeObjectTree,
  observeContainerResize,
  prefersReducedMotion,
  WASHI_BG_NUM,
} from './studioCore';

interface RegisterFanSceneProps {
  register: RegisterKey;
  speakingActive?: boolean;
  className?: string;
}

const REGISTER_TARGET: Record<
  RegisterKey,
  { spread: number; screenGap: number; accent: string; lightColor: number }
> = {
  casual: { spread: 1.55, screenGap: 0.42, accent: '#b83b2d', lightColor: 0xffe2c6 },
  polite: { spread: 1.05, screenGap: 0.72, accent: '#3b6e5c', lightColor: 0xfff5e6 },
  keigo: { spread: 0.62, screenGap: 1.05, accent: '#2e4057', lightColor: 0xe6effa },
};

export function RegisterFanScene({
  register,
  speakingActive = false,
  className = '',
}: RegisterFanSceneProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [fallback, setFallback] = useState(false);
  const registerRef = useRef<RegisterKey>(register);
  const speakingRef = useRef(speakingActive);

  useEffect(() => {
    registerRef.current = register;
  }, [register]);

  useEffect(() => {
    speakingRef.current = speakingActive;
  }, [speakingActive]);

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
    const envTex = applyStudioEnvironment(scene, renderer);
    const { keyLight } = addStudioLighting(scene, isSoftwareGl, { shadowBound: 2.2 });

    const camera = new THREE.PerspectiveCamera(
      34,
      Math.max(container.clientWidth, 1) / Math.max(container.clientHeight, 1),
      0.1,
      20
    );
    camera.position.set(0, 0.78, 2.55);
    camera.lookAt(0, 0.42, 0);

    // Sliding miniature shoji lattice representing uchi-soto social distance
    const frameMat = new THREE.MeshStandardMaterial({ color: '#a87d4b', roughness: 0.68 });
    const shojiPaperMat = new THREE.MeshStandardMaterial({
      color: '#fcfaf2',
      roughness: 0.9,
      transparent: true,
      opacity: 0.88,
    });
    const makePanel = () => {
      const p = new THREE.Group();
      p.add(new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.92, 0.028), shojiPaperMat));
      for (const x of [-0.31, 0, 0.31]) {
        const s = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.94, 0.04), frameMat);
        s.position.x = x;
        p.add(s);
      }
      for (const y of [-0.46, 0, 0.46]) {
        const s = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.028, 0.04), frameMat);
        s.position.y = y;
        p.add(s);
      }
      p.position.set(0, 0.46, -0.35);
      return p;
    };
    const leftScreen = makePanel();
    const rightScreen = makePanel();
    scene.add(leftScreen, rightScreen);

    // Articulated bamboo sensu folding fan
    const fanGroup = new THREE.Group();
    fanGroup.position.set(0, 0.1, 0.15);
    const ribMat = new THREE.MeshStandardMaterial({
      map: createWoodTexture(renderer, '#d7b483', '#a67f4d'),
      roughness: 0.62,
    });
    const leafMat = new THREE.MeshStandardMaterial({
      color: '#b83b2d',
      roughness: 0.72,
      side: THREE.DoubleSide,
    });
    const numRibs = 9;
    const ribs: THREE.Group[] = [];
    for (let i = 0; i < numRibs; i++) {
      const pivot = new THREE.Group();
      const stick = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.66, 0.015), ribMat);
      stick.position.y = 0.33;
      pivot.add(stick);
      const blade = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.34), leafMat);
      blade.position.set(0, 0.48, i * 0.002 - 0.008);
      pivot.add(blade);
      fanGroup.add(pivot);
      ribs.push(pivot);
    }
    const brassPivot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.036, 0.08, 16),
      new THREE.MeshStandardMaterial({ color: '#cfa34b', roughness: 0.2, metalness: 0.92 })
    );
    brassPivot.rotation.x = Math.PI / 2;
    fanGroup.add(brassPivot);
    scene.add(fanGroup);

    // Subtle audio ripple ring
    const rippleMat = new THREE.MeshBasicMaterial({
      color: '#b83b2d',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
    });
    const ripple = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.35, 36), rippleMat);
    ripple.rotation.x = -Math.PI / 2;
    ripple.position.y = 0.02;
    scene.add(ripple);

    const targetColor = new THREE.Color();
    const targetLightColor = new THREE.Color();
    let currentSpread = REGISTER_TARGET[registerRef.current].spread;
    let currentGap = REGISTER_TARGET[registerRef.current].screenGap;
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

      const cfg = REGISTER_TARGET[registerRef.current];
      currentSpread = THREE.MathUtils.damp(currentSpread, cfg.spread, 5.2, dt);
      currentGap = THREE.MathUtils.damp(currentGap, cfg.screenGap, 4.5, dt);

      ribs.forEach((pivot, i) => {
        const t = i / (numRibs - 1) - 0.5;
        pivot.rotation.z = -t * currentSpread + Math.sin(elapsed * 1.1) * 0.02;
      });
      leftScreen.position.x = -currentGap;
      rightScreen.position.x = currentGap;

      targetColor.set(cfg.accent);
      leafMat.color.lerp(targetColor, Math.min(1, dt * 6));
      rippleMat.color.copy(leafMat.color);
      targetLightColor.setHex(cfg.lightColor);
      keyLight.color.lerp(targetLightColor, Math.min(1, dt * 5));

      if (speakingRef.current && !reducedMotion) {
        const wave = (elapsed * 1.8) % 1;
        ripple.scale.setScalar(0.8 + wave * 2.1);
        rippleMat.opacity = (1 - wave) * 0.55;
      } else {
        rippleMat.opacity = THREE.MathUtils.damp(rippleMat.opacity, 0, 6, dt);
      }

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
      <div className={`flex items-center justify-center rounded-lg border border-[#e4dfd3] bg-[#f2efe7] p-4 ${className}`}>
        <span className="font-jp text-2xl font-medium text-[#2e4057]">扇</span>
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      className={`overflow-hidden rounded-lg border border-[#e4dfd3] bg-[#f9f7f2] ${className}`}
      aria-label="3D folding fan reflecting Japanese politeness register"
    />
  );
}
