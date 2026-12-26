import { useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { ContactShadows, Environment, Float, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';

function DeskProps({ stampPulse }: { stampPulse: number }) {
  const hankoRef = useRef<THREE.Mesh>(null);
  const lanternRef = useRef<THREE.Group>(null);
  const stampAnim = useRef(0);
  const lastPulse = useRef(stampPulse);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    if (stampPulse !== lastPulse.current) {
      lastPulse.current = stampPulse;
      stampAnim.current = 1;
    }
    if (hankoRef.current) {
      if (stampAnim.current > 0) {
        stampAnim.current = Math.max(0, stampAnim.current - dt * 1.8);
        hankoRef.current.position.y = 0.25 + Math.sin(stampAnim.current * Math.PI) * -0.11;
      } else {
        hankoRef.current.position.y = 0.25 + Math.sin(state.clock.elapsedTime * 1.2) * 0.01;
      }
    }
    if (lanternRef.current) {
      lanternRef.current.rotation.z = Math.sin(state.clock.elapsedTime * 1.1) * 0.05;
    }
  });

  return (
    <group>
      {/* Hinoki desk tray */}
      <mesh position={[0, -0.05, 0]} receiveShadow>
        <boxGeometry args={[3.4, 0.1, 2.2]} />
        <meshStandardMaterial color="#cbb089" roughness={0.72} />
      </mesh>
      {/* Open washi notebook */}
      <mesh position={[-0.05, 0.04, 0.1]} receiveShadow castShadow>
        <boxGeometry args={[1.65, 0.07, 1.15]} />
        <meshStandardMaterial color="#fbfaf5" roughness={0.92} />
      </mesh>
      {/* Crimson hanko imprint */}
      <mesh position={[0.45, 0.08, 0.35]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.13, 24]} />
        <meshStandardMaterial color="#b83b2d" roughness={0.85} />
      </mesh>
      {/* Hanko seal cylinder */}
      <mesh ref={hankoRef} position={[1.05, 0.25, 0.25]} castShadow>
        <cylinderGeometry args={[0.11, 0.11, 0.42, 24]} />
        <meshStandardMaterial color="#3c261c" roughness={0.48} />
      </mesh>
      {/* Matcha teacup */}
      <Float speed={1.6} rotationIntensity={0.05} floatIntensity={0.04}>
        <group position={[-1.12, 0.22, -0.25]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.24, 0.19, 0.38, 28]} />
            <meshStandardMaterial color="#5c6c61" roughness={0.42} />
          </mesh>
          <mesh position={[0, 0.15, 0]}>
            <cylinderGeometry args={[0.21, 0.21, 0.04, 24]} />
            <meshStandardMaterial color="#738f55" roughness={0.3} />
          </mesh>
        </group>
      </Float>
      {/* Streak paper lantern */}
      <group ref={lanternRef} position={[1.05, 0.78, -0.62]}>
        <mesh castShadow>
          <sphereGeometry args={[0.28, 24, 20]} />
          <meshStandardMaterial
            color="#f5e3c6"
            emissive="#e09a45"
            emissiveIntensity={0.45}
            roughness={0.8}
          />
        </mesh>
      </group>
    </group>
  );
}

export function StudyDeskR3F({ stampPulse }: { stampPulse: number }) {
  return (
    <Canvas shadows camera={{ position: [0.4, 2.15, 3.6], fov: 38 }}>
      <color attach="background" args={['#f2eee4']} />
      <ambientLight intensity={0.45} />
      <directionalLight position={[4, 6, 4]} intensity={1.3} castShadow />
      <Environment preset="studio" />
      <DeskProps stampPulse={stampPulse} />
      <ContactShadows position={[0, -0.1, 0]} opacity={0.32} scale={6} blur={2.4} />
      <OrbitControls enablePan={false} minDistance={2.2} maxDistance={6} maxPolarAngle={Math.PI / 2.1} />
    </Canvas>
  );
}
