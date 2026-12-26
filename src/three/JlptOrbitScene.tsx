import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { JlptLevel } from '../shared/types';
import {
  addStudioLighting,
  afterDraw,
  applyStudioEnvironment,
  createContactShadowPlane,
  createLabelTexture,
  createStudioRenderer,
  disposeObjectTree,
  observeContainerResize,
  prefersReducedMotion,
  WASHI_BG_NUM,
} from './studioCore';

interface JlptOrbitSceneProps {
  activeLevel: JlptLevel | 'all';
  searching: boolean;
  className?: string;
}

const LEVELS: JlptLevel[] = ['N5', 'N4', 'N3', 'N2', 'N1'];

export function JlptOrbitScene({
  activeLevel,
  searching,
  className = '',
}: JlptOrbitSceneProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [fallback, setFallback] = useState(false);
  const activeLevelRef = useRef<JlptLevel | 'all'>(activeLevel);
  const searchingRef = useRef(searching);

  useEffect(() => {
    activeLevelRef.current = activeLevel;
  }, [activeLevel]);

  useEffect(() => {
    searchingRef.current = searching;
  }, [searching]);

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
    addStudioLighting(scene, isSoftwareGl, { shadowBound: 2.4 });

    const camera = new THREE.PerspectiveCamera(
      34,
      Math.max(container.clientWidth, 1) / Math.max(container.clientHeight, 1),
      0.1,
      24
    );
    camera.position.set(0, 1.32, 3.05);
    camera.lookAt(0, 0.56, 0);

    scene.add(createContactShadowPlane(1.75, 0.22));

    // Daruma figure centered in the orbit
    const daruma = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.SphereGeometry(0.42, 26, 20),
      new THREE.MeshStandardMaterial({ color: '#b83b2d', roughness: 0.42, metalness: 0.06 })
    );
    body.scale.set(1, 1.12, 0.94);
    body.position.y = 0.46;
    body.castShadow = true;
    daruma.add(body);

    const face = new THREE.Mesh(
      new THREE.SphereGeometry(0.26, 20, 16),
      new THREE.MeshStandardMaterial({ color: '#f5ead8', roughness: 0.78 })
    );
    face.scale.set(1.05, 0.76, 0.5);
    face.position.set(0, 0.56, 0.29);
    daruma.add(face);

    const leftEye = new THREE.Mesh(
      new THREE.CircleGeometry(0.056, 16),
      new THREE.MeshStandardMaterial({ color: '#1f242b', roughness: 0.4 })
    );
    leftEye.position.set(-0.09, 0.57, 0.425);
    daruma.add(leftEye);

    const rightEye = new THREE.Mesh(
      new THREE.RingGeometry(0.036, 0.056, 16),
      new THREE.MeshStandardMaterial({ color: '#1f242b', roughness: 0.45 })
    );
    rightEye.position.set(0.09, 0.57, 0.425);
    daruma.add(rightEye);

    const goldTrim = new THREE.Mesh(
      new THREE.TorusGeometry(0.3, 0.022, 10, 28),
      new THREE.MeshStandardMaterial({ color: '#d4ab53', roughness: 0.22, metalness: 0.9 })
    );
    goldTrim.rotation.x = Math.PI / 2;
    goldTrim.position.y = 0.22;
    daruma.add(goldTrim);
    scene.add(daruma);

    // Search compass halo spinning during live Google Search
    const searchRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.95, 0.014, 8, 48, Math.PI * 1.45),
      new THREE.MeshStandardMaterial({
        color: '#cfa34b',
        roughness: 0.22,
        metalness: 0.9,
        emissive: '#cfa34b',
        emissiveIntensity: 0.1,
      })
    );
    searchRing.rotation.x = Math.PI / 2 - 0.18;
    searchRing.position.y = 0.56;
    scene.add(searchRing);

    // Five orbiting carved level medallions (N5 -> N1)
    const orbitGroup = new THREE.Group();
    orbitGroup.position.y = 0.56;
    const medallions: THREE.Mesh[] = [];
    LEVELS.forEach((lvl, i) => {
      const tex = createLabelTexture(renderer, lvl, undefined, {
        bg: '#fcfaf4',
        fg: '#1f242b',
        accent: '#2e4057',
      });
      const mat = new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.55,
        metalness: 0.08,
      });
      const disc = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.24, 0.04), mat);
      const angle = (i / LEVELS.length) * Math.PI * 2;
      disc.position.set(Math.sin(angle) * 1.15, 0, Math.cos(angle) * 1.15);
      disc.castShadow = true;
      orbitGroup.add(disc);
      medallions.push(disc);
    });
    scene.add(orbitGroup);

    let orbitAngle = 0;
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

      // Orbit target focuses the active JLPT medallion toward the viewer
      const idx = LEVELS.indexOf(activeLevelRef.current as JlptLevel);
      if (searchingRef.current && !reducedMotion) {
        orbitAngle += dt * 1.85;
        searchRing.rotation.z += dt * 2.6;
        (searchRing.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.72;
      } else {
        const targetAngle = idx >= 0 ? -(idx / LEVELS.length) * Math.PI * 2 : elapsed * 0.16;
        orbitAngle = THREE.MathUtils.damp(orbitAngle, targetAngle, 4.2, dt);
        searchRing.rotation.z += dt * 0.2;
        (searchRing.material as THREE.MeshStandardMaterial).emissiveIntensity = THREE.MathUtils.damp(
          (searchRing.material as THREE.MeshStandardMaterial).emissiveIntensity,
          0.12,
          5,
          dt
        );
      }

      orbitGroup.rotation.y = orbitAngle;
      medallions.forEach((m, i) => {
        m.lookAt(camera.position);
        const isActive = i === idx;
        const targetScale = isActive ? 1.24 : 0.92;
        const s = THREE.MathUtils.damp(m.scale.x, targetScale, 5.5, dt);
        m.scale.setScalar(s);
        m.position.y = Math.sin(elapsed * 1.5 + i * 1.1) * 0.05 + (isActive ? 0.08 : 0);
      });

      daruma.rotation.z = Math.sin(elapsed * 1.2) * (searchingRef.current ? 0.1 : 0.035);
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
        <span className="font-jp text-4xl font-semibold text-[#b83b2d]">福</span>
        <span className="mt-2 font-mono-num text-xs text-[#5b6068]">JLPT {activeLevel}</span>
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      className={`overflow-hidden rounded-xl border border-[#e4dfd3] bg-[#f9f7f2] ${className}`}
      aria-label="Interactive 3D Daruma and JLPT level orbit stage"
    />
  );
}
