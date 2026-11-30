import * as React from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';

function noise(x: number, y: number, z: number) {
  return Math.sin(3.1 * x + 1.7) * Math.cos(2.6 * y) + 0.6 * Math.sin(4.2 * z + 2.1 * x) + 0.3 * Math.sin(7.3 * y + 3.1 * z);
}

function useGlobeGeometry() {
  return React.useMemo(() => {
    const geo = new THREE.IcosahedronGeometry(1.6, 5);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const c = new THREE.Color();
    const land = ['#15803D', '#22C55E', '#65A30D', '#A16207'];
    const ocean = ['#0369A1', '#0284C7'];
    let farmDir: THREE.Vector3 | null = null;
    for (let i = 0; i < pos.count; i += 3) {
      const v = new THREE.Vector3(
        (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3,
        (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3,
        (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3,
      ).normalize();
      const n = noise(v.x, v.y, v.z);
      let hex: string;
      if (Math.abs(v.y) > 0.9) hex = '#E2E8F0';
      else if (n > 0.25) {
        hex = land[Math.floor((Math.sin(v.x * 9 + v.z * 7) * 0.5 + 0.5) * 3.99)];
        if (!farmDir && v.y > 0.15 && v.y < 0.45 && v.z > 0.6) farmDir = v.clone();
      } else hex = ocean[n > -0.4 ? 1 : 0];
      c.set(hex);
      for (let j = 0; j < 3; j++) c.toArray(colors, (i + j) * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return { geo, farmDir: farmDir ?? new THREE.Vector3(0.3, 0.3, 0.9).normalize() };
  }, []);
}

function useConeGeometry(h: number) {
  return React.useMemo(() => {
    const g = new THREE.ConeGeometry(0.32, h, 32, 1, true);
    g.rotateX(-Math.PI / 2);
    g.translate(0, 0, h / 2);
    return g;
  }, [h]);
}

function World({ animate }: { animate: boolean }) {
  const { geo, farmDir } = useGlobeGeometry();
  const cone = useConeGeometry(1.1);
  const globe = React.useRef<THREE.Mesh>(null!);
  const sat = React.useRef<THREE.Group>(null!);
  const world = React.useRef<THREE.Group>(null!);
  const angle = React.useRef(0.6);
  const R = 2.25;
  const ring = React.useMemo(() => {
    const pts = Array.from({ length: 129 }, (_, a) => {
      const t = (a / 128) * Math.PI * 2;
      return new THREE.Vector3(Math.cos(t) * R, 0, Math.sin(t) * R);
    });
    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineDashedMaterial({ color: 0x15803d, dashSize: 0.08, gapSize: 0.06, transparent: true, opacity: 0.55 }),
    );
    line.computeLineDistances();
    return line;
  }, []);
  const center = React.useMemo(() => new THREE.Vector3(), []);
  const marker = React.useMemo(() => {
    const m = new THREE.Object3D();
    m.position.copy(farmDir.clone().multiplyScalar(1.62));
    m.lookAt(farmDir.clone().multiplyScalar(3));
    return { position: m.position.clone(), quaternion: m.quaternion.clone() };
  }, [farmDir]);

  const place = React.useCallback(() => {
    sat.current.position.set(Math.cos(angle.current) * R, 0, Math.sin(angle.current) * R);
    world.current.getWorldPosition(center);
    sat.current.lookAt(center);
  }, [center]);

  React.useLayoutEffect(() => place(), [place]);

  useFrame((_, dt) => {
    if (!animate) return;
    const d = Math.min(dt, 0.05);
    globe.current.rotation.y += d * 0.12;
    angle.current += d * 0.35;
    place();
  });

  // Đặt địa cầu vào khoảng trống bên phải khối chữ (rộng ~680 px), thu nhỏ khi thiếu chỗ.
  // Màn hẹp (< 1024 px): đưa lên giữa phía trên, chữ nằm bên dưới.
  const size = useThree((s) => s.size);
  const viewport = useThree((s) => s.viewport);
  const narrow = size.width < 1024;
  const vw = viewport.width;
  const textRight = -vw / 2 + (Math.min(size.width, 680 + 64) / size.width) * vw;
  const free = vw / 2 - textRight;
  const fit = Math.min(1, free / 5.2);
  const position: [number, number, number] = narrow ? [0, 1.9, -2] : [textRight + free / 2, -0.1, 0];
  return (
    <group ref={world} position={position} scale={narrow ? 0.62 : fit}>
      <mesh ref={globe} geometry={geo}>
        <meshStandardMaterial vertexColors flatShading roughness={0.9} />
        <mesh position={marker.position} quaternion={marker.quaternion}>
          <ringGeometry args={[0.07, 0.12, 32]} />
          <meshBasicMaterial color="#A16207" side={THREE.DoubleSide} />
        </mesh>
      </mesh>
      <mesh>
        <sphereGeometry args={[1.75, 48, 48]} />
        <meshBasicMaterial color="#BAE6FD" transparent opacity={0.22} side={THREE.BackSide} />
      </mesh>
      <group rotation={[0.35, 0, 0.42]}>
        <primitive object={ring} />
        <group ref={sat}>
          <mesh>
            <boxGeometry args={[0.16, 0.16, 0.22]} />
            <meshStandardMaterial color="#CA8A04" metalness={0.4} roughness={0.4} />
          </mesh>
          {[0.27, -0.27].map((x) => (
            <mesh key={x} position={[x, 0, 0]}>
              <boxGeometry args={[0.34, 0.01, 0.14]} />
              <meshStandardMaterial color="#0369A1" metalness={0.2} roughness={0.5} />
            </mesh>
          ))}
          <mesh geometry={cone}>
            <meshBasicMaterial color="#22C55E" transparent opacity={0.18} side={THREE.DoubleSide} depthWrite={false} />
          </mesh>
        </group>
      </group>
    </group>
  );
}

function Invalidate({ deps }: { deps: unknown[] }) {
  const invalidate = useThree((s) => s.invalidate);
  React.useEffect(() => invalidate(), deps); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

export default function GlobeScene({ reducedMotion }: { reducedMotion: boolean }) {
  return (
    <Canvas
      aria-hidden
      dpr={[1, 2]}
      resize={{ offsetSize: true }}
      frameloop={reducedMotion ? 'demand' : 'always'}
      camera={{ position: [0, 0.5, 8.5], fov: 35, near: 0.1, far: 100 }}
      gl={{ antialias: true, alpha: true }}
      style={{ position: 'absolute', inset: 0 }}
    >
      <ambientLight intensity={1.1} />
      <directionalLight position={[-3, 4, 5]} intensity={2.2} color="#FFF4D6" />
      <World animate={!reducedMotion} />
      <Invalidate deps={[reducedMotion]} />
    </Canvas>
  );
}
