import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  _mat4,
  _quat,
  _v3,
  addStudioLighting,
  afterDraw,
  applyStudioEnvironment,
  createSakuraPetalGeometry,
  createStudioRenderer,
  disposeObjectTree,
  observeContainerResize,
  prefersReducedMotion,
  WASHI_BG_NUM,
} from './studioCore';

interface NotebookStackSceneProps {
  activeCategory: string;
  masteryBurstTrigger: number;
  className?: string;
}

const CAT_INDEX: Record<string, number> = {
  all: 0,
  vocabulary: 0,
  nuance: 1,
  grammar: 2,
  object: 3,
  jlpt: 4,
};

const CARD_COLORS = ['#ffffff', '#eef2f6', '#f7edea', '#edf3ef', '#f7f1e3'];

export function NotebookStackScene({
  activeCategory,
  masteryBurstTrigger,
  className = '',
}: NotebookStackSceneProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [fallback, setFallback] = useState(false);
  const activeRef = useRef(activeCategory);
  const burstRef = useRef(0);

  useEffect(() => {
    activeRef.current = activeCategory;
  }, [activeCategory]);

  useEffect(() => {
    if (masteryBurstTrigger > 0) burstRef.current = 1.0;
  }, [masteryBurstTrigger]);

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
    addStudioLighting(scene, isSoftwareGl, { shadowBound: 2.0 });

    const camera = new THREE.PerspectiveCamera(
      34,
      Math.max(container.clientWidth, 1) / Math.max(container.clientHeight, 1),
      0.1,
      20
    );
    camera.position.set(0.1, 1.35, 2.35);
    camera.lookAt(0, 0.25, 0);

    const stackGroup = new THREE.Group();
    const cards: THREE.Mesh[] = [];
    for (let i = 0; i < 5; i++) {
      const card = new THREE.Mesh(
        new THREE.BoxGeometry(1.12, 0.04, 0.72),
        new THREE.MeshStandardMaterial({ color: CARD_COLORS[i], roughness: 0.85, metalness: 0.02 })
      );
      card.position.y = i * 0.085;
      card.rotation.y = (i - 2) * 0.09;
      card.castShadow = true;
      card.receiveShadow = true;
      stackGroup.add(card);
      cards.push(card);
    }
    scene.add(stackGroup);

    // Sakura petal celebration burst via InstancedMesh
    const petalCount = 18;
    const petalMesh = new THREE.InstancedMesh(
      createSakuraPetalGeometry(),
      new THREE.MeshStandardMaterial({ color: '#e99eb0', roughness: 0.7, side: THREE.DoubleSide }),
      petalCount
    );
    petalMesh.frustumCulled = false;
    scene.add(petalMesh);

    const dirs = Array.from({ length: petalCount }, (_, i) => ({
      vx: Math.cos((i / petalCount) * Math.PI * 2) * (0.6 + (i % 3) * 0.25),
      vy: 0.85 + (i % 4) * 0.22,
      vz: Math.sin((i / petalCount) * Math.PI * 2) * (0.6 + (i % 3) * 0.25),
    }));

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

      const activeIdx = CAT_INDEX[activeRef.current] ?? 0;
      stackGroup.rotation.y = THREE.MathUtils.damp(
        stackGroup.rotation.y,
        (activeIdx - 2) * 0.22 + Math.sin(elapsed * 0.7) * 0.06,
        4.5,
        dt
      );
      cards.forEach((card, i) => {
        const lift = i === activeIdx ? 0.14 : 0;
        card.position.y = THREE.MathUtils.damp(card.position.y, i * 0.085 + lift, 6, dt);
        card.position.z = THREE.MathUtils.damp(card.position.z, i === activeIdx ? 0.18 : 0, 6, dt);
      });

      if (burstRef.current > 0) {
        burstRef.current = Math.max(0, burstRef.current - dt * 0.9);
        const progress = 1 - burstRef.current;
        const scale = Math.sin(progress * Math.PI) * 1.15;
        const euler = new THREE.Euler();
        for (let i = 0; i < petalCount; i++) {
          const d = dirs[i];
          _v3.set(d.vx * progress, 0.35 + d.vy * progress - progress * progress * 0.85, d.vz * progress);
          euler.set(progress * 4, progress * 3 + i, progress * 2);
          _quat.setFromEuler(euler);
          _mat4.compose(_v3, _quat, new THREE.Vector3(scale, scale, scale));
          petalMesh.setMatrixAt(i, _mat4);
        }
        petalMesh.instanceMatrix.needsUpdate = true;
      } else {
        for (let i = 0; i < petalCount; i++) {
          _mat4.makeScale(0, 0, 0);
          petalMesh.setMatrixAt(i, _mat4);
        }
        petalMesh.instanceMatrix.needsUpdate = true;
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
        <span className="font-jp text-2xl font-medium text-[#b83b2d]">帳</span>
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      className={`overflow-hidden rounded-lg border border-[#e4dfd3] bg-[#f9f7f2] ${className}`}
      aria-label="3D stacked washi notebook cards"
    />
  );
}
