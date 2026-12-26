import { useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Environment, Text } from '@react-three/drei';
import * as THREE from 'three';

const LEVELS = ['N5', 'N4', 'N3', 'N2', 'N1'];

function DarumaOrbit({ activeLevel, searching }: { activeLevel: string; searching: boolean }) {
  const orbitRef = useRef<THREE.Group>(null);

  useFrame((_, delta) => {
    if (orbitRef.current) {
      orbitRef.current.rotation.y += delta * (searching ? 2.1 : 0.32);
    }
  });

  return (
    <group>
      {/* Daruma body */}
      <mesh position={[0, 0, 0]}>
        <sphereGeometry args={[0.58, 28, 24]} />
        <meshStandardMaterial color="#b83b2d" roughness={0.42} />
      </mesh>
      <mesh position={[0, 0.08, 0.44]}>
        <sphereGeometry args={[0.28, 20, 18]} />
        <meshStandardMaterial color="#f6efe2" roughness={0.68} />
      </mesh>
      {/* Orbiting JLPT level medallions */}
      <group ref={orbitRef}>
        {LEVELS.map((lvl, idx) => {
          const angle = (idx / LEVELS.length) * Math.PI * 2;
          const selected = activeLevel === lvl;
          return (
            <group key={lvl} position={[Math.cos(angle) * 1.35, 0.08, Math.sin(angle) * 1.35]}>
              <mesh>
                <cylinderGeometry args={[0.22, 0.22, 0.06, 24]} />
                <meshStandardMaterial color={selected ? '#2e4057' : '#e4dfd3'} roughness={0.55} />
              </mesh>
              <Text
                position={[0, 0, 0.05]}
                fontSize={0.14}
                color={selected ? '#ffffff' : '#1f242b'}
                anchorX="center"
                anchorY="middle"
              >
                {lvl}
              </Text>
            </group>
          );
        })}
      </group>
    </group>
  );
}

export function JlptOrbitR3F({ activeLevel, searching }: { activeLevel: string; searching: boolean }) {
  return (
    <Canvas camera={{ position: [0, 1.15, 3.6], fov: 38 }}>
      <color attach="background" args={['#f2eee4']} />
      <ambientLight intensity={0.55} />
      <directionalLight position={[3, 4, 4]} intensity={1.15} />
      <Environment preset="studio" />
      <DarumaOrbit activeLevel={activeLevel} searching={searching} />
    </Canvas>
  );
}
