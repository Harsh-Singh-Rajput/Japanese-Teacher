import { useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Environment } from '@react-three/drei';
import * as THREE from 'three';

const SPREAD: Record<'casual' | 'polite' | 'keigo', { angle: number; color: string }> = {
  casual: { angle: 1.55, color: '#b83b2d' },
  polite: { angle: 1.0, color: '#3b6e5c' },
  keigo: { angle: 0.52, color: '#2e4057' },
};

function FoldingFan({ register }: { register: 'casual' | 'polite' | 'keigo' }) {
  const ribsRef = useRef<Array<THREE.Mesh | null>>([]);
  const current = useRef(1.0);

  useFrame((_, delta) => {
    const target = SPREAD[register].angle;
    current.current = THREE.MathUtils.lerp(current.current, target, Math.min(1, delta * 5));
    const count = 9;
    ribsRef.current.forEach((mesh, i) => {
      if (!mesh) return;
      const t = i / (count - 1) - 0.5;
      mesh.rotation.z = -t * current.current;
    });
  });

  return (
    <group position={[0, -0.45, 0]}>
      {Array.from({ length: 9 }).map((_, i) => (
        <mesh
          key={i}
          ref={(el) => {
            ribsRef.current[i] = el;
          }}
          position={[0, 0.45, i * 0.008]}
        >
          <boxGeometry args={[0.14, 1.05, 0.015]} />
          <meshStandardMaterial color={i % 2 === 0 ? '#f9f7f2' : SPREAD[register].color} roughness={0.65} />
        </mesh>
      ))}
    </group>
  );
}

export function RegisterFanR3F({ register }: { register: 'casual' | 'polite' | 'keigo' }) {
  return (
    <Canvas camera={{ position: [0, 0.1, 2.5], fov: 36 }}>
      <color attach="background" args={['#f2eee4']} />
      <ambientLight intensity={0.6} />
      <directionalLight position={[2, 3, 4]} intensity={1.1} />
      <Environment preset="studio" />
      <FoldingFan register={register} />
    </Canvas>
  );
}
