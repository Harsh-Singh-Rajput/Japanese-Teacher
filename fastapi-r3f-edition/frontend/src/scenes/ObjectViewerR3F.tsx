import { Suspense } from 'react';
import { Canvas } from '@react-three/fiber';
import { ContactShadows, Environment, OrbitControls, useGLTF } from '@react-three/drei';
import { API_BASE } from '../lib/api';

interface PartRecipe {
  id: string;
  geometry: string;
  dimensions?: number[];
  position?: [number, number, number];
  rotation?: [number, number, number];
  color?: string;
  roughness?: number;
  metalness?: number;
}

export interface BlueprintData {
  slug: string;
  objectName: string;
  japaneseLabel: string;
  romaji: string;
  meaning: string;
  etiquetteTip: string;
  sourceTier: string;
  glbUrl?: string;
  parts?: PartRecipe[];
}

function RemoteGlbModel({ url }: { url: string }) {
  const { scene } = useGLTF(`${API_BASE}${url}`);
  return <primitive object={scene} scale={1.15} />;
}

function ProceduralBlueprint({ parts }: { parts: PartRecipe[] }) {
  if (!parts.length) {
    // Tier 4 wooden Ema plaque fallback
    return (
      <group>
        <mesh castShadow position={[0, 0.25, 0]}>
          <boxGeometry args={[1.3, 0.85, 0.14]} />
          <meshStandardMaterial color="#cfa97e" roughness={0.78} />
        </mesh>
        <mesh position={[0, 0.25, 0.08]}>
          <boxGeometry args={[1.1, 0.65, 0.02]} />
          <meshStandardMaterial color="#f9f7f2" roughness={0.9} />
        </mesh>
      </group>
    );
  }
  return (
    <group>
      {parts.map((part) => {
        const d = part.dimensions || [0.5, 0.5, 0.5];
        return (
          <mesh
            key={part.id}
            position={part.position || [0, 0.25, 0]}
            rotation={part.rotation || [0, 0, 0]}
            castShadow
          >
            {part.geometry === 'sphere' ? (
              <sphereGeometry args={[d[0] || 0.3, 24, 18]} />
            ) : part.geometry === 'cylinder' ? (
              <cylinderGeometry args={[d[0] || 0.25, d[1] || d[0] || 0.25, d[2] || 0.5, 24]} />
            ) : part.geometry === 'cone' ? (
              <coneGeometry args={[d[0] || 0.3, d[1] || 0.6, 20]} />
            ) : part.geometry === 'torus' ? (
              <torusGeometry args={[d[0] || 0.3, d[1] || 0.08, 16, 32]} />
            ) : (
              <boxGeometry args={[d[0] || 0.4, d[1] || 0.4, d[2] || 0.4]} />
            )}
            <meshStandardMaterial
              color={part.color || '#2e4057'}
              roughness={part.roughness ?? 0.62}
              metalness={part.metalness ?? 0.05}
            />
          </mesh>
        );
      })}
    </group>
  );
}

export function ObjectViewerR3F({ blueprint }: { blueprint: BlueprintData }) {
  return (
    <Canvas shadows camera={{ position: [1.8, 1.4, 2.3], fov: 38 }}>
      <color attach="background" args={['#f2eee4']} />
      <ambientLight intensity={0.55} />
      <directionalLight position={[3, 5, 4]} intensity={1.2} castShadow />
      <Environment preset="studio" />
      <Suspense fallback={<ProceduralBlueprint parts={blueprint.parts || []} />}>
        {blueprint.glbUrl ? (
          <RemoteGlbModel url={blueprint.glbUrl} />
        ) : (
          <ProceduralBlueprint parts={blueprint.parts || []} />
        )}
      </Suspense>
      <ContactShadows position={[0, -0.2, 0]} opacity={0.3} scale={5} blur={2.4} />
      <OrbitControls enablePan={false} />
    </Canvas>
  );
}
