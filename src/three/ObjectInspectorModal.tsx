import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { BookmarkPlus, Volume2, X, Layers, Sparkles } from 'lucide-react';
import type { LessonObjectTag, Object3DBlueprint, Object3DHotspot } from '../shared/types';
import {
  addStudioLighting,
  afterDraw,
  applyStudioEnvironment,
  createContactShadowPlane,
  createStudioRenderer,
  disposeObjectTree,
  normalizeAndGroundObject,
  observeContainerResize,
  prefersReducedMotion,
  WASHI_BG_NUM,
} from './studioCore';
import { buildObjectFromBlueprint, type AnimatedPartHandle } from './objectBuilders';
import { apiFetch, playBase64Audio } from '../lib/api';

interface ObjectInspectorModalProps {
  target: LessonObjectTag | null;
  onClose: () => void;
  onSaveToNotebook?: (bp: Object3DBlueprint) => void;
  isAuthenticated: boolean;
}

export function ObjectInspectorModal({
  target,
  onClose,
  onSaveToNotebook,
  isAuthenticated,
}: ObjectInspectorModalProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [blueprint, setBlueprint] = useState<Object3DBlueprint | null>(null);
  const [loading, setLoading] = useState(false);
  const [explode, setExplode] = useState(0);
  const [preferCraftView, setPreferCraftView] = useState(false);
  const [activeHotspot, setActiveHotspot] = useState<Object3DHotspot | null>(null);
  const [activeTierLabel, setActiveTierLabel] = useState('Loading 3D...');
  const [speaking, setSpeaking] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const explodeRef = useRef(0);
  useEffect(() => {
    explodeRef.current = explode;
  }, [explode]);

  useEffect(() => {
    if (!target) {
      setBlueprint(null);
      setActiveHotspot(null);
      setExplode(0);
      setPreferCraftView(false);
      setSavedNotice(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setActiveTierLabel('Resolving 3D model...');

    const qs = new URLSearchParams({
      name: target.meaning || target.slug,
      jp: target.labelJp,
      reading: target.reading,
      romaji: target.romaji,
      meaning: target.meaning,
      etiquette: target.etiquetteTip,
    });

    apiFetch<{ object: Object3DBlueprint }>(`/api/objects/${encodeURIComponent(target.slug)}?${qs.toString()}`)
      .then((res) => {
        if (cancelled) return;
        setBlueprint(res.object);
        setActiveHotspot(res.object.hotspots?.[0] || null);
      })
      .catch(() => {
        if (cancelled) return;
        setBlueprint({
          slug: target.slug,
          objectName: target.meaning,
          japaneseLabel: target.labelJp,
          reading: target.reading,
          romaji: target.romaji,
          meaning: target.meaning,
          culturalNote: 'Practice describing this object politely in context.',
          etiquetteTip: target.etiquetteTip,
          sourceTier: 'plaque',
          parts: [],
          hotspots: [],
        });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [target]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container || !blueprint) return;

    let renderer: THREE.WebGLRenderer;
    let isSoftwareGl = false;
    try {
      const created = createStudioRenderer(container);
      renderer = created.renderer;
      isSoftwareGl = created.isSoftwareGl;
    } catch {
      return;
    }

    const reducedMotion = prefersReducedMotion();
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(WASHI_BG_NUM);
    const envTex = applyStudioEnvironment(scene, renderer);
    addStudioLighting(scene, isSoftwareGl, { shadowBound: 2.2 });

    const camera = new THREE.PerspectiveCamera(
      36,
      Math.max(container.clientWidth, 1) / Math.max(container.clientHeight, 1),
      0.1,
      25
    );
    camera.position.set(1.55, 1.35, 2.25);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = 1.1;
    controls.maxDistance = 4.6;
    controls.target.set(0, 0.42, 0);
    controls.autoRotate = !isSoftwareGl && !reducedMotion;
    controls.autoRotateSpeed = 0.85;

    scene.add(createContactShadowPlane(1.15, 0.28));

    let subjectGroup: THREE.Object3D | null = null;
    let handles: AnimatedPartHandle[] = [];
    let currentExplode = 0;
    let disposed = false;

    const mountProcedural = () => {
      if (disposed) return;
      if (subjectGroup) {
        scene.remove(subjectGroup);
        disposeObjectTree(subjectGroup);
      }
      const built = buildObjectFromBlueprint(renderer, blueprint);
      handles = built.handles;
      subjectGroup = normalizeAndGroundObject(built.group, 1.15);
      scene.add(subjectGroup);
      setActiveTierLabel(
        blueprint.sourceTier === 'ai_synthesized'
          ? 'AI 3D Blueprint · Cached'
          : blueprint.sourceTier === 'plaque'
            ? 'Wooden Ema Kanji Plaque'
            : 'Procedural Japanese Craft'
      );
    };

    // Tier 1: Auto-load open-license CC0 GLB via SSRF-safe server proxy with instant fallback
    if (blueprint.glbUrl && !preferCraftView) {
      setActiveTierLabel('Streaming CC0 .glb model...');
      mountProcedural(); // Show craft instantly while GLB downloads
      const loader = new GLTFLoader();
      loader.load(
        blueprint.glbUrl,
        (gltf) => {
          if (disposed) {
            disposeObjectTree(gltf.scene);
            return;
          }
          if (subjectGroup) {
            scene.remove(subjectGroup);
            disposeObjectTree(subjectGroup);
          }
          handles = [];
          gltf.scene.traverse((child) => {
            const mesh = child as THREE.Mesh;
            if (mesh.isMesh) {
              mesh.castShadow = true;
              mesh.receiveShadow = true;
              handles.push({
                object: mesh,
                basePos: mesh.position.clone(),
                baseRot: mesh.rotation.clone(),
                explodeOffset: mesh.position.clone().normalize().multiplyScalar(0.28),
                motion: 'none',
              });
            }
          });
          subjectGroup = normalizeAndGroundObject(gltf.scene, 1.25);
          scene.add(subjectGroup);
          setActiveTierLabel(`CC0 .glb Model · ${blueprint.glbLicense || 'Open License'}`);
        },
        undefined,
        () => {
          // Graceful silent fallback already displayed
          if (!disposed) {
            setActiveTierLabel('Procedural Japanese Craft');
          }
        }
      );
    } else {
      mountProcedural();
    }

    let elapsed = 0;
    let lastTime = performance.now();
    let rafId = 0;
    const timers: number[] = [];

    const disposeResize = observeContainerResize(container, camera, renderer);

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      if (!reducedMotion) elapsed += dt;

      currentExplode = THREE.MathUtils.damp(currentExplode, explodeRef.current, 6, dt);

      handles.forEach((h, i) => {
        h.object.position.x = h.basePos.x + h.explodeOffset.x * currentExplode;
        h.object.position.y = h.basePos.y + h.explodeOffset.y * currentExplode;
        h.object.position.z = h.basePos.z + h.explodeOffset.z * currentExplode;

        if (!reducedMotion) {
          if (h.motion === 'bob' || h.motion === 'float') {
            h.object.position.y += Math.sin(elapsed * 1.8 + i) * 0.025;
          } else if (h.motion === 'sway') {
            h.object.rotation.z = h.baseRot.z + Math.sin(elapsed * 1.3 + i) * 0.04;
          } else if (h.motion === 'spin') {
            h.object.rotation.y = h.baseRot.y + elapsed * 0.9;
          } else if (h.motion === 'steam') {
            const c = ((elapsed * 0.45 + i * 0.3) % 1);
            h.object.position.y = h.basePos.y + c * 0.25;
          }
        }
      });

      controls.update();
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
      controls.dispose();
      disposeObjectTree(scene);
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [blueprint, preferCraftView]);

  if (!target) return null;

  const speakWord = async (text: string) => {
    setSpeaking(true);
    try {
      const res = await apiFetch<{ data: string; mimeType: string }>('/api/voice/tts', {
        method: 'POST',
        body: JSON.stringify({ text, pace: 'natural', voice: 'Kore' }),
      });
      await playBase64Audio(res.data, res.mimeType);
    } catch {
      // Fallback: leave silent if audio unavailable
    } finally {
      setSpeaking(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1f242b]/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`3D inspector for ${target.meaning}`}
      onClick={onClose}
    >
      <div
        className="animate-rise relative grid w-full max-w-4xl grid-cols-1 overflow-hidden rounded-xl border border-[#d4cdc0] bg-[#f9f7f2] shadow-xl lg:grid-cols-[1.25fr_1fr]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Left: 3D Stage */}
        <div className="relative flex flex-col border-b border-[#e4dfd3] lg:border-b-0 lg:border-r">
          <div className="flex items-center justify-between border-b border-[#e4dfd3] bg-white px-4 py-2.5 text-xs text-[#5b6068]">
            <span>{activeTierLabel}</span>
            {blueprint?.glbUrl && (
              <button
                type="button"
                onClick={() => setPreferCraftView((v) => !v)}
                className="font-medium text-[#2e4057] hover:underline whitespace-nowrap shrink-0"
              >
                {preferCraftView ? 'Try .glb Model' : 'Japanese Craft View'}
              </button>
            )}
          </div>

          <div ref={mountRef} className="h-80 w-full bg-[#f9f7f2] lg:h-[420px]" />

          {/* Bottom Controls */}
          <div className="flex items-center gap-4 border-t border-[#e4dfd3] bg-white px-4 py-3">
            <label className="flex flex-1 items-center gap-2.5 text-xs text-[#5b6068]">
              <Layers className="h-3.5 w-3.5 shrink-0 text-[#2e4057]" />
              <span className="whitespace-nowrap">Explode Parts</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={explode}
                onChange={(e) => setExplode(Number(e.target.value))}
                className="w-full accent-[#b83b2d]"
              />
              <span className="font-mono-num w-8 text-right text-[#1f242b]">
                {Math.round(explode * 100)}%
              </span>
            </label>
          </div>
        </div>

        {/* Right: Japanese Breakdown, Hotspots & Cultural Etiquette */}
        <div className="flex max-h-[520px] flex-col overflow-y-auto bg-white p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-jp text-3xl font-semibold text-[#1f242b]">
                {blueprint?.japaneseLabel || target.labelJp}
              </p>
              <p className="mt-1 text-xs text-[#5b6068]">
                {blueprint?.reading || target.reading} · {blueprint?.romaji || target.romaji}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-md p-1.5 text-[#5b6068] hover:bg-[#f2efe7] hover:text-[#1f242b]"
              aria-label="Close 3D object inspector"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <p className="mt-2 text-sm font-medium text-[#2e4057]">
            {blueprint?.meaning || target.meaning}
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={speaking}
              onClick={() => speakWord(blueprint?.japaneseLabel || target.labelJp)}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#b83b2d] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#9e3023] disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <Volume2 className="h-3.5 w-3.5" />
              {speaking ? 'Playing...' : 'Hear Word'}
            </button>
            {onSaveToNotebook && blueprint && (
              <button
                type="button"
                disabled={!isAuthenticated || savedNotice}
                onClick={() => {
                  onSaveToNotebook(blueprint);
                  setSavedNotice(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#d4cdc0] px-3.5 py-2 text-xs font-medium text-[#1f242b] transition-colors hover:bg-[#f2efe7] disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <BookmarkPlus className="h-3.5 w-3.5" />
                {savedNotice ? 'Saved' : isAuthenticated ? 'Save Object' : 'Sign in to Save'}
              </button>
            )}
          </div>

          {loading && (
            <p className="mt-4 inline-flex items-center gap-1.5 text-xs text-[#5b6068]">
              <Sparkles className="h-3.5 w-3.5 text-[#b83b2d]" />
              Synthesizing object details...
            </p>
          )}

          {/* Part Hotspots */}
          {blueprint?.hotspots && blueprint.hotspots.length > 0 && (
            <div className="mt-5 border-t border-[#e4dfd3] pt-4">
              <p className="text-xs font-semibold text-[#1f242b]">Key Parts & Vocabulary</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {blueprint.hotspots.map((hs) => (
                  <button
                    key={hs.id}
                    type="button"
                    onClick={() => {
                      setActiveHotspot(hs);
                      speakWord(hs.labelJp);
                    }}
                    className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      activeHotspot?.id === hs.id
                        ? 'border-[#2e4057] bg-[#2e4057] text-white'
                        : 'border-[#e4dfd3] bg-[#f9f7f2] text-[#1f242b] hover:border-[#2e4057]/50'
                    }`}
                  >
                    <span className="font-jp">{hs.labelJp}</span> · {hs.meaning}
                  </button>
                ))}
              </div>
              {activeHotspot && (
                <div className="mt-3 rounded-lg bg-[#f9f7f2] p-3 text-xs text-[#1f242b]">
                  <p className="font-medium">
                    <span className="font-jp text-sm">{activeHotspot.labelJp}</span> ({activeHotspot.reading} · {activeHotspot.romaji})
                  </p>
                  <p className="mt-1 text-[#5b6068]">{activeHotspot.tip}</p>
                </div>
              )}
            </div>
          )}

          {/* Real-World Cultural Etiquette */}
          <div className="mt-5 border-t border-[#e4dfd3] pt-4 text-xs leading-relaxed text-[#5b6068]">
            <p className="font-semibold text-[#2e4057]">Cultural Context</p>
            <p className="mt-1">{blueprint?.culturalNote}</p>
            <p className="mt-3 font-semibold text-[#9a6b26]">Etiquette Tip</p>
            <p className="mt-1">{blueprint?.etiquetteTip || target.etiquetteTip}</p>
          </div>

          {blueprint?.glbAuthor && !preferCraftView && (
            <p className="mt-4 border-t border-[#e4dfd3] pt-3 text-[11px] text-[#5b6068]">
              3D asset credit: {blueprint.glbAuthor} · {blueprint.glbLicense || 'Open License'}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
