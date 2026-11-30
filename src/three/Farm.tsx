import * as React from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, type ThreeEvent } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import type { HerdSpot } from '@/engine/simulate';

const COLS = 6;
const ROWS = 4;
const N = COLS * ROWS;
const CROPS_PER_PLOT = 15;

export const plotPos = Array.from({ length: N }, (_, i) => ({
  x: -5.0 + (i % COLS) * 2.0,
  z: -2.25 + Math.floor(i / COLS) * 1.5,
}));

const SPOTS: Record<HerdSpot, { x: number; z: number }> = {
  A: { x: -3.6, z: -6.6 },
  B: { x: 3.2, z: -6.6 },
  barn: { x: -9.6, z: -3.4 },
};
const COW_OFF: [number, number][] = [[-1.4, -0.6], [-0.5, 0.7], [0.4, -0.4], [1.3, 0.5], [0.9, -1.0], [-1.0, 0.1]];
const TREES: [number, number][] = [[-9, 2], [-8.6, 4.2], [9.2, -6], [9.6, 2.4], [-1, -9.4], [5.8, -9.2], [-6.5, -9.3]];

export interface FarmSceneProps {
  /** Màu của từng thửa theo lớp dữ liệu đang chọn. */
  colors: string[];
  /** NDVI từng thửa để vẽ độ cao/màu lúa. */
  ndvi: number[];
  /** Hiện khung "1 pixel MODIS" trùm cả trang trại. */
  coarsePixel: boolean;
  selected: number;
  herd: HerdSpot;
  onSelect: (i: number) => void;
  reducedMotion: boolean;
}

function Plots({ colors, onSelect, snap }: { colors: string[]; onSelect: (i: number) => void; snap: boolean }) {
  const ref = React.useRef<THREE.InstancedMesh>(null!);
  const cur = React.useMemo(() => Array.from({ length: N }, () => new THREE.Color('#ffffff')), []);
  const target = React.useMemo(() => Array.from({ length: N }, () => new THREE.Color('#ffffff')), []);

  React.useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    plotPos.forEach((p, i) => {
      m.makeTranslation(p.x, 0.16, p.z);
      ref.current.setMatrixAt(i, m);
      ref.current.setColorAt(i, cur[i]);
    });
    ref.current.instanceMatrix.needsUpdate = true;
    // Vùng bao dùng để dò tia (bấm chọn thửa) phải tính lại sau khi đặt vị trí các thửa,
    // nếu không nó vẫn là vùng nhỏ quanh gốc toạ độ và chỉ bấm gần tâm mới trúng.
    ref.current.computeBoundingBox();
    ref.current.computeBoundingSphere();
  }, [cur]);

  React.useEffect(() => {
    colors.forEach((c, i) => target[i].set(c));
  }, [colors, target]);

  useFrame((_, dt) => {
    const f = snap ? 1 : 1 - Math.exp(-Math.min(dt, 0.05) * 7);
    for (let i = 0; i < N; i++) {
      cur[i].lerp(target[i], f);
      ref.current.setColorAt(i, cur[i]);
    }
    if (ref.current.instanceColor) ref.current.instanceColor.needsUpdate = true;
  });

  const click = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 4 || e.instanceId == null) return; // kéo xoay camera, không phải bấm
    e.stopPropagation();
    onSelect(e.instanceId);
  };

  return (
    <instancedMesh ref={ref} args={[undefined, undefined, N]} receiveShadow onClick={click}
      onPointerOver={() => (document.body.style.cursor = 'pointer')}
      onPointerOut={() => (document.body.style.cursor = '')}>
      <boxGeometry args={[1.8, 0.12, 1.3]} />
      <meshStandardMaterial color="#ffffff" roughness={0.85} />
    </instancedMesh>
  );
}

function Crops({ ndvi }: { ndvi: number[] }) {
  const ref = React.useRef<THREE.InstancedMesh>(null!);
  React.useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const p = new THREE.Vector3();
    const c = new THREE.Color();
    let k = 0;
    for (let j = 0; j < N; j++) {
      const nd = ndvi[j];
      const h = 0.4 + nd * 1.2;
      for (let a = 0; a < 5; a++)
        for (let b = 0; b < 3; b++) {
          p.set(plotPos[j].x - 0.64 + a * 0.32, 0.22 + 0.15 * h, plotPos[j].z - 0.36 + b * 0.36);
          s.set(1, h, 1);
          m.compose(p, q, s);
          ref.current.setMatrixAt(k, m);
          c.set(nd > 0.6 ? '#2F7D32' : nd > 0.45 ? '#6B8E23' : '#A68A2A');
          ref.current.setColorAt(k, c);
          k++;
        }
    }
    ref.current.instanceMatrix.needsUpdate = true;
    if (ref.current.instanceColor) ref.current.instanceColor.needsUpdate = true;
  }, [ndvi]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, N * CROPS_PER_PLOT]}>
      <coneGeometry args={[0.05, 0.3, 5]} />
      <meshStandardMaterial color="#ffffff" roughness={0.8} />
    </instancedMesh>
  );
}

function Cows({ herd, snap }: { herd: HerdSpot; snap: boolean }) {
  const refs = React.useRef<(THREE.Group | null)[]>([]);
  const goal = React.useMemo(() => new THREE.Vector3(), []);
  const tmp = React.useMemo(() => new THREE.Vector3(), []);
  const init = React.useRef(true);
  useFrame((_, dt) => {
    const spot = SPOTS[herd];
    refs.current.forEach((cow, i) => {
      if (!cow) return;
      goal.set(spot.x + COW_OFF[i][0], 0, spot.z + COW_OFF[i][1]);
      if (snap || init.current) {
        cow.position.copy(goal);
        return;
      }
      tmp.copy(goal).sub(cow.position);
      if (tmp.length() > 0.02) {
        cow.rotation.y = Math.atan2(-tmp.z, tmp.x);
        cow.position.addScaledVector(tmp, Math.min(1, Math.min(dt, 0.05) * 1.6));
      }
    });
    init.current = false;
  });
  return (
    <>
      {COW_OFF.map((_, i) => (
        <group key={i} ref={(g) => { refs.current[i] = g; }} rotation={[0, i * 1.1, 0]}>
          <mesh position={[0, 0.32, 0]} castShadow>
            <boxGeometry args={[0.56, 0.32, 0.3]} />
            <meshStandardMaterial color="#F8FAFC" />
          </mesh>
          <mesh position={[0.36, 0.42, 0]}>
            <boxGeometry args={[0.2, 0.2, 0.2]} />
            <meshStandardMaterial color="#3F3F46" />
          </mesh>
        </group>
      ))}
    </>
  );
}

function Pasture({ x, z, color }: { x: number; z: number; color: string }) {
  const edges = React.useMemo(() => new THREE.EdgesGeometry(new THREE.BoxGeometry(5.5, 0.5, 3.4)), []);
  return (
    <>
      <mesh position={[x, 0.03, z]} receiveShadow>
        <boxGeometry args={[5.5, 0.06, 3.4]} />
        <meshStandardMaterial color={color} roughness={0.9} />
      </mesh>
      <lineSegments geometry={edges} position={[x, 0.25, z]}>
        <lineBasicMaterial color="#8B5A2B" />
      </lineSegments>
    </>
  );
}

function Scenery() {
  const trunk = React.useMemo(() => new THREE.CylinderGeometry(0.08, 0.1, 0.6, 6), []);
  const leaf = React.useMemo(() => new THREE.IcosahedronGeometry(0.55, 0), []);
  const trunkMat = React.useMemo(() => new THREE.MeshStandardMaterial({ color: '#8B5A2B' }), []);
  const leafMat = React.useMemo(() => new THREE.MeshStandardMaterial({ color: '#2F855A', flatShading: true }), []);
  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[60, 50]} />
        <meshStandardMaterial color="#A7D99B" roughness={0.95} />
      </mesh>
      <mesh position={[0, 0.05, 0]} receiveShadow>
        <boxGeometry args={[12.6, 0.1, 6.6]} />
        <meshStandardMaterial color="#B08850" roughness={0.9} />
      </mesh>
      <mesh position={[7.2, 0.03, -1.5]}>
        <boxGeometry args={[1.1, 0.06, 12]} />
        <meshStandardMaterial color="#38BDF8" roughness={0.3} />
      </mesh>
      <mesh position={[-7.4, 0.02, -2.5]}>
        <boxGeometry args={[1.3, 0.04, 14]} />
        <meshStandardMaterial color="#E7DCC3" />
      </mesh>
      <Pasture x={-3.6} z={-6.6} color="#7CC36A" />
      <Pasture x={3.2} z={-6.6} color="#C9C27A" />
      <mesh position={[-9.6, 0.75, -5.6]} castShadow>
        <boxGeometry args={[2.4, 1.5, 2.0]} />
        <meshStandardMaterial color="#B45309" />
      </mesh>
      <mesh position={[-9.6, 2.0, -5.6]} rotation={[0, Math.PI / 4, 0]} castShadow>
        <coneGeometry args={[1.75, 1.0, 4]} />
        <meshStandardMaterial color="#7C2D12" />
      </mesh>
      {TREES.map(([x, z]) => (
        <group key={`${x},${z}`} position={[x, 0, z]}>
          <mesh geometry={trunk} material={trunkMat} position={[0, 0.3, 0]} />
          <mesh geometry={leaf} material={leafMat} position={[0, 0.9, 0]} castShadow />
        </group>
      ))}
    </>
  );
}

function CoarsePixel({ visible }: { visible: boolean }) {
  const edges = React.useMemo(() => new THREE.EdgesGeometry(new THREE.BoxGeometry(12.8, 1.4, 6.8)), []);
  return (
    <group position={[0, 0.7, 0]} visible={visible}>
      <lineSegments geometry={edges}>
        <lineBasicMaterial color="#A16207" />
      </lineSegments>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.7, 0]}>
        <planeGeometry args={[12.8, 6.8]} />
        <meshBasicMaterial color="#EAB308" transparent opacity={0.16} depthWrite={false} />
      </mesh>
    </group>
  );
}

export default function FarmScene(props: FarmSceneProps) {
  const { colors, ndvi, coarsePixel, selected, herd, onSelect, reducedMotion } = props;
  const sel = plotPos[selected];
  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      resize={{ offsetSize: true }}
      camera={{ position: [16, 23, 14.5], fov: 30, near: 0.1, far: 200 }}
      gl={{ antialias: true }}
      onCreated={({ gl, scene }) => {
        gl.setClearColor('#DFF3E4');
        scene.fog = new THREE.Fog('#DFF3E4', 34, 70);
      }}
      style={{ position: 'absolute', inset: 0, touchAction: 'none' }}
    >
      <ambientLight intensity={0.9} />
      <hemisphereLight args={['#ffffff', '#9CCC8A', 0.6]} />
      <directionalLight
        position={[-9, 16, 8]}
        intensity={2.1}
        color="#FFF1D0"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-16}
        shadow-camera-right={16}
        shadow-camera-top={16}
        shadow-camera-bottom={-16}
      />
      <Scenery />
      <mesh position={[sel.x, 0.1, sel.z]}>
        <boxGeometry args={[2.0, 0.08, 1.5]} />
        <meshBasicMaterial color="#CA8A04" />
      </mesh>
      <Plots colors={colors} onSelect={onSelect} snap={reducedMotion} />
      <Crops ndvi={ndvi} />
      <Cows herd={herd} snap={reducedMotion} />
      <CoarsePixel visible={coarsePixel} />
      <OrbitControls
        target={[0, 0, -0.8]}
        enablePan={false}
        minDistance={14}
        maxDistance={40}
        minPolarAngle={0.35}
        maxPolarAngle={1.1}
        minAzimuthAngle={-0.3}
        maxAzimuthAngle={1.5}
        enableDamping={!reducedMotion}
      />
    </Canvas>
  );
}
