import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { ChevronDown, ChevronUp, Stamp } from 'lucide-react';
import {
  _mat4,
  _quat,
  _v3,
  addStudioLighting,
  afterDraw,
  applyStudioEnvironment,
  createContactShadowPlane,
  createHankoStampTexture,
  createSakuraPetalGeometry,
  createStudioRenderer,
  createWashiPaperTexture,
  createWoodTexture,
  disposeObjectTree,
  observeContainerResize,
  prefersReducedMotion,
  WASHI_BG_NUM,
} from './studioCore';

interface StudyDeskSceneProps {
  streakDays: number;
  stampTrigger: number;
  onStampClick?: () => void;
  className?: string;
}

type DeskPreset = 'overview' | 'tea' | 'hanko';

const PRESETS: Record<DeskPreset, { pos: [number, number, number]; target: [number, number, number]; label: string }> = {
  overview: { pos: [0.35, 2.35, 3.65], target: [0, 0.3, 0], label: 'Overview' },
  tea: { pos: [-1.4, 1.45, 2.1], target: [-0.95, 0.38, -0.25], label: 'Tea Corner' },
  hanko: { pos: [1.35, 1.25, 1.95], target: [0.85, 0.25, 0.25], label: 'Hanko Stamp' },
};

export function StudyDeskScene({
  streakDays,
  stampTrigger,
  onStampClick,
  className = '',
}: StudyDeskSceneProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [preset, setPreset] = useState<DeskPreset>('overview');
  const [dockOpen, setDockOpen] = useState(true);
  const [webglLost, setWebglLost] = useState(false);

  const presetRef = useRef<DeskPreset>('overview');
  const stampAnimRef = useRef(0);
  const streakRef = useRef(streakDays);
  const cameraGoalActiveRef = useRef(false);

  useEffect(() => {
    presetRef.current = preset;
    cameraGoalActiveRef.current = true;
  }, [preset]);

  useEffect(() => {
    streakRef.current = streakDays;
  }, [streakDays]);

  useEffect(() => {
    if (stampTrigger > 0) {
      stampAnimRef.current = 1.0;
    }
  }, [stampTrigger]);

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
      setWebglLost(true);
      return;
    }

    const reducedMotion = prefersReducedMotion();
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(WASHI_BG_NUM);
    scene.fog = new THREE.Fog(WASHI_BG_NUM, 7.5, 15);

    const envTex = applyStudioEnvironment(scene, renderer);
    const { keyLight } = addStudioLighting(scene, isSoftwareGl, { shadowBound: 3.2 });

    const camera = new THREE.PerspectiveCamera(
      34,
      Math.max(container.clientWidth, 1) / Math.max(container.clientHeight, 1),
      0.1,
      40
    );
    camera.position.set(...PRESETS.overview.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = 2.0;
    controls.maxDistance = 6.2;
    controls.maxPolarAngle = Math.PI * 0.48;
    controls.target.set(...PRESETS.overview.target);
    controls.addEventListener('start', () => {
      cameraGoalActiveRef.current = false;
    });

    // Studio contact shadow plane
    scene.add(createContactShadowPlane(2.8, 0.25));

    // 1. Hinoki chabudai desk & tray
    const hinokiTex = createWoodTexture(renderer, '#d7b483', '#b38a56');
    const deskMat = new THREE.MeshStandardMaterial({
      map: hinokiTex,
      roughness: 0.62,
      metalness: 0.04,
    });
    const tray = new THREE.Group();
    const slab = new THREE.Mesh(new THREE.BoxGeometry(3.15, 0.12, 1.95), deskMat);
    slab.position.y = 0.06;
    slab.receiveShadow = true;
    slab.castShadow = true;
    tray.add(slab);

    const rimMat = new THREE.MeshStandardMaterial({
      color: '#a37745',
      roughness: 0.72,
      metalness: 0.05,
    });
    for (const z of [-0.95, 0.95]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(3.15, 0.07, 0.06), rimMat);
      bar.position.set(0, 0.145, z);
      bar.castShadow = true;
      tray.add(bar);
    }
    for (const x of [-1.545, 1.545]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, 1.84), rimMat);
      bar.position.set(x, 0.145, 0);
      bar.castShadow = true;
      tray.add(bar);
    }
    scene.add(tray);

    // 2. Washi ruled study notebook open in the center
    const pageTex = createWashiPaperTexture(renderer, true);
    const pageMat = new THREE.MeshStandardMaterial({
      map: pageTex,
      roughness: 0.92,
      metalness: 0.0,
    });
    const coverMat = new THREE.MeshStandardMaterial({
      color: '#2e4057',
      roughness: 0.78,
      metalness: 0.05,
    });
    const notebook = new THREE.Group();
    const cover = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.032, 1.08), coverMat);
    cover.position.y = 0.136;
    cover.receiveShadow = true;
    cover.castShadow = true;
    notebook.add(cover);

    const leftPage = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.022, 0.98), pageMat);
    leftPage.position.set(-0.34, 0.162, 0);
    leftPage.receiveShadow = true;
    notebook.add(leftPage);

    const rightPage = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.022, 0.98), pageMat);
    rightPage.position.set(0.34, 0.162, 0);
    rightPage.receiveShadow = true;
    notebook.add(rightPage);

    // Red ribbon bookmark
    const ribbon = new THREE.Mesh(
      new THREE.BoxGeometry(0.024, 0.008, 1.08),
      new THREE.MeshStandardMaterial({ color: '#b83b2d', roughness: 0.7 })
    );
    ribbon.position.set(0.0, 0.175, 0.06);
    notebook.add(ribbon);

    // Hanko imprint decal on the right page
    const stampImprintTex = createHankoStampTexture(renderer, '済');
    const stampImprintMat = new THREE.MeshBasicMaterial({
      map: stampImprintTex,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const stampImprint = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.24), stampImprintMat);
    stampImprint.rotation.x = -Math.PI / 2;
    stampImprint.position.set(0.38, 0.175, 0.18);
    notebook.add(stampImprint);

    // Soft crimson ripple ring on stamp
    const stampRipple = new THREE.Mesh(
      new THREE.RingGeometry(0.11, 0.145, 32),
      new THREE.MeshBasicMaterial({
        color: '#b83b2d',
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    stampRipple.rotation.x = -Math.PI / 2;
    stampRipple.position.set(0.38, 0.178, 0.18);
    notebook.add(stampRipple);

    scene.add(notebook);

    // 3. Ceramic Yunomi teacup + coaster + rising steam ribbons
    const teaGroup = new THREE.Group();
    teaGroup.position.set(-1.02, 0.12, -0.22);
    const coaster = new THREE.Mesh(
      new THREE.CylinderGeometry(0.25, 0.23, 0.032, 24),
      new THREE.MeshStandardMaterial({ color: '#7a583a', roughness: 0.72 })
    );
    coaster.position.y = 0.016;
    coaster.castShadow = true;
    teaGroup.add(coaster);

    const cupPts = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.14, 0),
      new THREE.Vector2(0.16, 0.06),
      new THREE.Vector2(0.20, 0.28),
      new THREE.Vector2(0.19, 0.44),
      new THREE.Vector2(0.165, 0.44),
      new THREE.Vector2(0.17, 0.28),
      new THREE.Vector2(0.12, 0.08),
      new THREE.Vector2(0, 0.08),
    ];
    const cup = new THREE.Mesh(
      new THREE.LatheGeometry(cupPts, 28),
      new THREE.MeshStandardMaterial({ color: '#ece5d7', roughness: 0.52, side: THREE.DoubleSide })
    );
    cup.position.y = 0.03;
    cup.castShadow = true;
    teaGroup.add(cup);

    const glaze = new THREE.Mesh(
      new THREE.CylinderGeometry(0.198, 0.192, 0.15, 28, 1, true),
      new THREE.MeshStandardMaterial({ color: '#3b556b', roughness: 0.2, metalness: 0.08 })
    );
    glaze.position.y = 0.3;
    teaGroup.add(glaze);

    const teaLiquid = new THREE.Mesh(
      new THREE.CircleGeometry(0.162, 22),
      new THREE.MeshStandardMaterial({ color: '#769148', roughness: 0.14, metalness: 0.08 })
    );
    teaLiquid.rotation.x = -Math.PI / 2;
    teaLiquid.position.y = 0.39;
    teaGroup.add(teaLiquid);

    const steamMeshes: THREE.Mesh[] = [];
    for (let i = 0; i < 3; i++) {
      const steam = new THREE.Mesh(
        new THREE.TorusGeometry(0.048 + i * 0.015, 0.008, 6, 16, Math.PI * 1.15),
        new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45 })
      );
      steam.position.set((i - 1) * 0.04, 0.52 + i * 0.12, 0);
      teaGroup.add(steam);
      steamMeshes.push(steam);
    }
    scene.add(teaGroup);

    // 4. Inkstone (suzuri) & bamboo calligraphy brush
    const brushGroup = new THREE.Group();
    brushGroup.position.set(-0.98, 0.12, 0.52);
    const inkstone = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.055, 0.28),
      new THREE.MeshStandardMaterial({ color: '#272a2e', roughness: 0.42, metalness: 0.18 })
    );
    inkstone.position.y = 0.028;
    inkstone.castShadow = true;
    brushGroup.add(inkstone);

    const inkPool = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.085, 0.01, 18),
      new THREE.MeshStandardMaterial({ color: '#111316', roughness: 0.08, metalness: 0.12 })
    );
    inkPool.position.set(-0.08, 0.056, 0);
    brushGroup.add(inkPool);

    const brushShaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.016, 0.018, 0.78, 12),
      new THREE.MeshStandardMaterial({ color: '#cfa56d', roughness: 0.58 })
    );
    brushShaft.rotation.z = Math.PI / 2;
    brushShaft.position.set(0.28, 0.072, -0.02);
    brushShaft.castShadow = true;
    brushGroup.add(brushShaft);

    const bristle = new THREE.Mesh(
      new THREE.ConeGeometry(0.022, 0.12, 12),
      new THREE.MeshStandardMaterial({ color: '#1c1f24', roughness: 0.85 })
    );
    bristle.rotation.z = Math.PI / 2;
    bristle.position.set(-0.14, 0.072, -0.02);
    brushGroup.add(bristle);
    scene.add(brushGroup);

    // 5. Animated Hanko Signature Stamp & Shuniku Ink Pad
    const hankoPad = new THREE.Group();
    hankoPad.position.set(1.06, 0.12, -0.18);
    const padOuter = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.22, 0.068, 24),
      new THREE.MeshStandardMaterial({ color: '#24211e', roughness: 0.45, metalness: 0.25 })
    );
    padOuter.position.y = 0.034;
    padOuter.castShadow = true;
    hankoPad.add(padOuter);

    const padInk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.16, 0.02, 22),
      new THREE.MeshStandardMaterial({ color: '#b83b2d', roughness: 0.78 })
    );
    padInk.position.y = 0.068;
    hankoPad.add(padInk);
    scene.add(hankoPad);

    const hankoStamp = new THREE.Group();
    hankoStamp.position.set(1.02, 0.12, 0.34);
    const hankoBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.072, 0.095, 0.52, 22),
      new THREE.MeshStandardMaterial({ color: '#b23b2c', roughness: 0.32, metalness: 0.08 })
    );
    hankoBody.position.y = 0.26;
    hankoBody.castShadow = true;
    hankoStamp.add(hankoBody);

    const hankoCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.072, 16, 12),
      new THREE.MeshStandardMaterial({ color: '#9c2f22', roughness: 0.25, metalness: 0.08 })
    );
    hankoCap.position.y = 0.52;
    hankoStamp.add(hankoCap);

    const hankoBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.098, 0.098, 0.045, 22),
      new THREE.MeshStandardMaterial({ color: '#d4ab53', roughness: 0.2, metalness: 0.92 })
    );
    hankoBand.position.y = 0.09;
    hankoStamp.add(hankoBand);
    scene.add(hankoStamp);

    // 6. Small warm streak lantern at the back corner
    const lanternGroup = new THREE.Group();
    lanternGroup.position.set(1.12, 0.12, -0.66);
    const stand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.16, 0.04, 18),
      new THREE.MeshStandardMaterial({ color: '#262320', roughness: 0.55, metalness: 0.2 })
    );
    stand.position.y = 0.02;
    lanternGroup.add(stand);

    const lanternMat = new THREE.MeshStandardMaterial({
      color: '#fbf0dc',
      roughness: 0.72,
      emissive: '#f2b866',
      emissiveIntensity: 0.38,
    });
    const lanternGlobe = new THREE.Mesh(new THREE.SphereGeometry(0.17, 18, 14), lanternMat);
    lanternGlobe.scale.set(0.88, 1.35, 0.88);
    lanternGlobe.position.y = 0.3;
    lanternGlobe.castShadow = true;
    lanternGroup.add(lanternGlobe);

    const lanternCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 0.12, 0.04, 16),
      new THREE.MeshStandardMaterial({ color: '#262320', roughness: 0.55, metalness: 0.2 })
    );
    lanternCap.position.y = 0.54;
    lanternGroup.add(lanternCap);
    scene.add(lanternGroup);

    // 7. Drifting sakura petals via InstancedMesh
    const petalCount = 24;
    const petalGeo = createSakuraPetalGeometry();
    const petalMat = new THREE.MeshStandardMaterial({
      color: '#f5cfd6',
      roughness: 0.75,
      side: THREE.DoubleSide,
    });
    const petals = new THREE.InstancedMesh(petalGeo, petalMat, petalCount);
    petals.frustumCulled = false;

    const petalSeeds = Array.from({ length: petalCount }, (_, i) => ({
      x: ((i * 73) % 100) / 28 - 1.75,
      y: 0.6 + ((i * 41) % 100) / 48,
      z: ((i * 59) % 100) / 36 - 1.35,
      speed: 0.2 + ((i * 17) % 10) * 0.03,
      phase: i * 1.1,
      scale: 0.85 + ((i * 13) % 10) * 0.03,
    }));
    const tintColor = new THREE.Color();
    for (let i = 0; i < petalCount; i++) {
      tintColor.setHSL(0.97 + (i % 5) * 0.008, 0.62, 0.87 + (i % 3) * 0.03);
      petals.setColorAt(i, tintColor);
    }
    if (petals.instanceColor) petals.instanceColor.needsUpdate = true;
    scene.add(petals);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const timers: number[] = [];
    const registerTimer = (id: number) => timers.push(id);
    let rafId = 0;
    let disposed = false;
    let elapsed = 0;
    let lastTime = performance.now();

    const disposeResize = observeContainerResize(container, camera, renderer);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglLost(true);
    };
    const onContextRestored = () => setWebglLost(false);
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      if (!reducedMotion) elapsed += dt;

      // Damped camera preset transitions
      if (cameraGoalActiveRef.current) {
        const goal = PRESETS[presetRef.current];
        camera.position.x = THREE.MathUtils.damp(camera.position.x, goal.pos[0], 4.5, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, goal.pos[1], 4.5, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, goal.pos[2], 4.5, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, goal.target[0], 4.5, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, goal.target[1], 4.5, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, goal.target[2], 4.5, dt);
        if (
          Math.abs(camera.position.x - goal.pos[0]) < 0.01 &&
          Math.abs(camera.position.y - goal.pos[1]) < 0.01 &&
          Math.abs(camera.position.z - goal.pos[2]) < 0.01
        ) {
          cameraGoalActiveRef.current = false;
        }
      }
      controls.update();

      // Steam ribbons curling upward
      steamMeshes.forEach((m, idx) => {
        const cycle = ((elapsed * 0.42 + idx * 0.33) % 1);
        m.position.y = 0.46 + cycle * 0.56;
        m.position.x = Math.sin(elapsed * 1.4 + idx * 2.1) * 0.045;
        m.rotation.z = elapsed * 0.7 + idx;
        m.scale.setScalar(0.75 + cycle * 0.7);
        (m.material as THREE.MeshBasicMaterial).opacity = Math.sin(cycle * Math.PI) * 0.42;
      });

      // Sakura petals drifting softly
      const euler = new THREE.Euler();
      for (let i = 0; i < petalCount; i++) {
        const s = petalSeeds[i];
        const fall = ((s.y - elapsed * s.speed * 0.32) % 2.1 + 2.1) % 2.1;
        const px = s.x + Math.sin(elapsed * 0.8 + s.phase) * 0.24;
        const pz = s.z + Math.cos(elapsed * 0.65 + s.phase) * 0.16;
        _v3.set(px, 0.22 + fall, pz);
        euler.set(
          Math.sin(elapsed + s.phase) * 0.8,
          elapsed * 0.6 + s.phase,
          Math.cos(elapsed * 0.9 + s.phase) * 0.6
        );
        _quat.setFromEuler(euler);
        _mat4.compose(_v3, _quat, new THREE.Vector3(s.scale, s.scale, s.scale));
        petals.setMatrixAt(i, _mat4);
      }
      petals.instanceMatrix.needsUpdate = true;

      // Streak-linked lantern warmth
      const warmBoost = Math.min(0.95, 0.3 + streakRef.current * 0.06);
      lanternMat.emissiveIntensity = warmBoost + Math.sin(elapsed * 2.0) * 0.06;
      keyLight.intensity = 1.98 + Math.sin(elapsed * 0.6) * 0.05;

      // Hanko Stamp spring press animation (lifts -> moves onto page -> presses -> returns)
      if (stampAnimRef.current > 0) {
        stampAnimRef.current = Math.max(0, stampAnimRef.current - dt * 0.9);
        const t = 1 - stampAnimRef.current; // 0 -> 1
        if (t < 0.35) {
          const p = t / 0.35;
          hankoStamp.position.x = THREE.MathUtils.lerp(1.02, 0.38, p);
          hankoStamp.position.z = THREE.MathUtils.lerp(0.34, 0.18, p);
          hankoStamp.position.y = 0.12 + Math.sin(p * Math.PI) * 0.45;
          hankoStamp.rotation.z = Math.sin(p * Math.PI) * -0.14;
        } else if (t < 0.58) {
          const p = (t - 0.35) / 0.23;
          hankoStamp.position.set(0.38, 0.18 + (1 - Math.sin(p * Math.PI)) * 0.12, 0.18);
          hankoStamp.rotation.z = -0.06;
          stampRipple.scale.setScalar(1 + p * 2.2);
          (stampRipple.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.6;
        } else {
          const p = (t - 0.58) / 0.42;
          hankoStamp.position.x = THREE.MathUtils.lerp(0.38, 1.02, p);
          hankoStamp.position.z = THREE.MathUtils.lerp(0.18, 0.34, p);
          hankoStamp.position.y = 0.12 + Math.sin(p * Math.PI) * 0.36;
          hankoStamp.rotation.z = 0;
          (stampRipple.material as THREE.MeshBasicMaterial).opacity = 0;
        }
      } else {
        hankoStamp.position.y = 0.12;
        hankoStamp.rotation.z = Math.sin(elapsed * 0.8) * 0.015;
      }

      renderer.render(scene, camera);
      if (isSoftwareGl) {
        afterDraw(renderer, tick, registerTimer);
      } else {
        rafId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      timers.forEach((id) => window.clearTimeout(id));
      disposeResize();
      controls.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      disposeObjectTree(scene);
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (webglLost) {
    return (
      <div
        className={`relative flex flex-col items-center justify-center rounded-xl border border-[#e4dfd3] bg-[#f2efe7] p-8 text-center ${className}`}
      >
        <span className="font-jp text-5xl font-semibold text-[#b83b2d]">学</span>
        <p className="mt-3 text-sm font-medium text-[#1f242b]">Interactive Japanese Study Desk</p>
        <p className="mt-1 max-w-xs text-xs text-[#5b6068]">
          3D preview paused on this device. All lessons, voice coaching, and JLPT search remain active.
        </p>
      </div>
    );
  }

  return (
    <div
      className={`relative overflow-hidden rounded-xl border border-[#e4dfd3] bg-[#f9f7f2] ${className}`}
    >
      {/* Dedicated WebGL canvas container isolated from HUD controls */}
      <div ref={mountRef} className="h-full w-full" aria-label="Interactive 3D Japanese study desk" />

      {/* Quiet minimal bottom control dock — zero backdrop-filter over WebGL */}
      <div className="pointer-events-none absolute inset-x-0 bottom-3 flex flex-col items-center gap-1.5 px-3">
        <button
          type="button"
          onClick={() => setDockOpen((v) => !v)}
          className="pointer-events-auto inline-flex items-center gap-1 rounded-md border border-[#d4cdc0] bg-[#f9f7f2]/95 px-2.5 py-1 text-[11px] font-medium text-[#5b6068] transition-colors hover:text-[#1f242b] whitespace-nowrap shrink-0"
        >
          {dockOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronUp className="h-3 w-3" />}
          {dockOpen ? 'Hide View' : 'Camera'}
        </button>

        {dockOpen && (
          <div className="pointer-events-auto flex items-center gap-1 rounded-lg border border-[#e4dfd3] bg-[#ffffff]/95 p-1 shadow-sm">
            {(Object.keys(PRESETS) as DeskPreset[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setPreset(key)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  preset === key
                    ? 'bg-[#2e4057] text-white'
                    : 'text-[#5b6068] hover:bg-[#f2efe7] hover:text-[#1f242b]'
                }`}
              >
                {PRESETS[key].label}
              </button>
            ))}
            <span className="mx-1 h-4 w-px bg-[#e4dfd3]" aria-hidden="true" />
            <button
              type="button"
              onClick={() => {
                stampAnimRef.current = 1.0;
                onStampClick?.();
              }}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#b83b2d] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#9e3023] whitespace-nowrap shrink-0"
            >
              <Stamp className="h-3.5 w-3.5" />
              Stamp
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
