import { useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Environment } from '@react-three/drei';
import * as THREE from 'three';

function StageMesh({ amplitude }: { amplitude: number }) {
  const lanternRef = useRef<THREE.Mesh>(null);
  const ringRef = useRef<THREE.Mesh>(null);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const pulse = 1 + amplitude * 0.35 + Math.sin(t * 2) * 0.025;
    if (lanternRef.current) {
      lanternRef.current.scale.set(pulse, pulse * 1.05, pulse);
      lanternRef.current.rotation.z = Math.sin(t * 1.3) * 0.06;
    }
    if (ringRef.current) {
      ringRef.current.rotation.z = t * 0.4;
      ringRef.current.scale.setScalar(1 + amplitude * 0.5);
    }
  });

  return (
    <group>
      <mesh ref={lanternRef} position={[0, 0.2, 0]}>
        <sphereGeometry args={[0.55, 28, 22]} />
        <meshStandardMaterial
          color="#f4d8b3"
          emissive="#c96b38"
          emissiveIntensity={0.4 + amplitude * 0.8}
          roughness={0.75}
        />
      </mesh>
      <mesh ref={ringRef} position={[0, 0.2, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.92, 0.025, 16, 48]} />
        <meshStandardMaterial color="#2e4057" roughness={0.5} />
      </mesh>
    </group>
  );
}

export function SpeakingStageR3F({ amplitude }: { amplitude: number }) {
  return (
    <Canvas camera={{ position: [0, 0.6, 3.0], fov: 38 }}>
      <color attach="background" args={['#f2eee4']} />
      <ambientLight intensity={0.5} />
      <directionalLight position={[3, 5, 3]} intensity={1.1} />
      <Environment preset="studio" />
      <StageMesh amplitude={amplitude} />
    </Canvas>
  );
}
