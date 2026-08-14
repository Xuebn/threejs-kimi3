import { useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { Grid } from '@react-three/drei'
import type { DemoDefinition, DemoSceneProps } from '@/core/types'
import { EnvMap, StudioLights } from '@/core/EnvMap'
import { DragTarget } from '@/core/DragTarget'

const BASE = new THREE.Vector3(0, 2.2, 0)

/** FABRIK：前向+后向各一趟为一轮迭代 */
function fabrik(points: THREE.Vector3[], segLen: number, target: THREE.Vector3) {
  const n = points.length - 1
  // 不可达：直接朝目标伸直
  if (BASE.distanceTo(target) > segLen * n) {
    const dir = target.clone().sub(BASE).normalize()
    for (let i = 1; i <= n; i++) points[i].copy(points[i - 1]).addScaledVector(dir, segLen)
    return
  }
  // 后向：末端 → 基座
  points[n].copy(target)
  for (let i = n - 1; i >= 0; i--) {
    const dir = points[i].clone().sub(points[i + 1]).normalize()
    points[i].copy(points[i + 1]).addScaledVector(dir, segLen)
  }
  // 前向：基座 → 末端
  points[0].copy(BASE)
  for (let i = 1; i <= n; i++) {
    const dir = points[i].clone().sub(points[i - 1]).normalize()
    points[i].copy(points[i - 1]).addScaledVector(dir, segLen)
  }
}

const _a = new THREE.Vector3()
const _b = new THREE.Vector3()
const _d = new THREE.Vector3()
const _m = new THREE.Vector3()
const _q = new THREE.Quaternion()
const _Y = new THREE.Vector3(0, 1, 0)

function Scene({ params }: DemoSceneProps) {
  const segCount = params.segments as number
  const segLen = params.segLen as number
  const [target, setTarget] = useState<[number, number, number]>([1.5, 1.4, 1])
  const tVec = useMemo(() => new THREE.Vector3(...target), []) // 每帧手动同步，不随渲染重建
  const orbitMeshRef = useRef<THREE.Mesh>(null)
  const jointRefs = useRef<(THREE.Mesh | null)[]>([])
  const boneRefs = useRef<(THREE.Mesh | null)[]>([])

  const points = useMemo(() => {
    const pts: THREE.Vector3[] = []
    for (let i = 0; i <= 24; i++) pts.push(BASE.clone().add(new THREE.Vector3(i * 0.28, 0, 0)))
    return pts
  }, [])

  useFrame(({ clock }) => {
    if (params.autoOrbit) {
      const t = clock.elapsedTime * 0.7
      tVec.set(Math.cos(t) * 2.2, 1 + Math.sin(t * 1.3) * 0.6, Math.sin(t) * 2.2)
      orbitMeshRef.current?.position.copy(tVec)
    } else {
      tVec.set(...target)
    }
    // 逐步逼近（每帧迭代 iterations 次，复用上帧结果 → 平滑追随）
    for (let k = 0; k < (params.iterations as number); k++) fabrik(points, segLen, tVec)
    // 更新网格
    for (let i = 0; i <= segCount; i++) {
      const jm = jointRefs.current[i]
      if (jm) jm.position.copy(points[i])
      if (i < segCount) {
        const bm = boneRefs.current[i]
        if (bm) {
          _a.copy(points[i])
          _b.copy(points[i + 1])
          _d.subVectors(_b, _a)
          const len = _d.length()
          _m.addVectors(_a, _b).multiplyScalar(0.5)
          bm.position.copy(_m)
          _q.setFromUnitVectors(_Y, _d.normalize())
          bm.quaternion.copy(_q)
          bm.scale.set(1, len, 1)
        }
      }
    }
  })

  const color = params.color as string
  return (
    <>
      <EnvMap />
      <StudioLights />
      <Grid position={[0, 0.01, 0]} args={[12, 12]} cellColor="#1e293b" sectionColor="#334155" fadeDistance={22} infiniteGrid={false} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[12, 12]} />
        <meshStandardMaterial color="#0b1220" roughness={0.9} />
      </mesh>

      {/* 基座 */}
      <mesh position={BASE} castShadow>
        <sphereGeometry args={[0.16, 20, 20]} />
        <meshStandardMaterial color="#f59e0b" roughness={0.4} metalness={0.6} />
      </mesh>
      <mesh position={[BASE.x, BASE.y / 2, BASE.z]} castShadow>
        <cylinderGeometry args={[0.09, 0.14, BASE.y, 16]} />
        <meshStandardMaterial color="#334155" roughness={0.5} metalness={0.7} />
      </mesh>

      {/* 链节（池化 25 个，按参数显隐） */}
      {Array.from({ length: 25 }, (_, i) => (
        <group key={i}>
          <mesh
            ref={(el) => { jointRefs.current[i] = el }}
            visible={i <= segCount}
            castShadow
          >
            <sphereGeometry args={[i === segCount ? 0.11 : 0.075, 14, 14]} />
            <meshStandardMaterial
              color={i === segCount ? '#22d3ee' : color}
              emissive={i === segCount ? '#22d3ee' : color}
              emissiveIntensity={i === segCount ? 0.9 : 0.25}
              roughness={0.3}
              metalness={0.5}
            />
          </mesh>
          {i < 24 && (
            <mesh
              ref={(el) => { boneRefs.current[i] = el }}
              visible={i < segCount}
              castShadow
            >
              <cylinderGeometry args={[0.045, 0.038, 1, 10]} />
              <meshStandardMaterial color="#64748b" roughness={0.35} metalness={0.75} />
            </mesh>
          )}
        </group>
      ))}

      {params.autoOrbit ? (
        <mesh ref={orbitMeshRef}>
          <sphereGeometry args={[0.2, 24, 24]} />
          <meshStandardMaterial color="#fb7185" emissive="#fb7185" emissiveIntensity={0.7} roughness={0.3} />
        </mesh>
      ) : (
        <DragTarget position={target} onChange={setTarget} color="#fb7185" />
      )}
    </>
  )
}

const demo: DemoDefinition = {
  id: 'robotics/fabrik',
  title: 'FABRIK 触手链',
  category: 'robotics',
  tags: ['FABRIK', '多节链', 'IK', '触手'],
  description: 'FABRIK（前向-后向往返 IK）驱动的多节链：拖动目标球，链条像触手一样平滑追随，与 CCD 迭代对比的经典算法。',
  docs: [
    'FABRIK 一轮 = 后向（末端拉到目标，逐节回收到基座）+ 前向（基座固定，逐节重新放出）',
    '与 CCD 对比：FABRIK 无三角函数、不振荡、姿态更自然——触手/尾巴/绳索首选',
    '不可达时直接朝目标伸直（距离判定分支）',
    '每帧只迭代少数几轮并复用上帧结果 → 平滑收敛的"追随感"',
    '关节池化渲染：最多 25 节，节数参数只切换可见性，避免重建几何',
  ],
  difficulty: 3,
  params: {
    segments: { type: 'number', label: '链节数', min: 4, max: 24, step: 1, default: 12 },
    segLen: { type: 'number', label: '节长', min: 0.15, max: 0.45, step: 0.05, default: 0.28 },
    iterations: { type: 'number', label: '每帧迭代', min: 1, max: 16, step: 1, default: 4 },
    color: { type: 'color', label: '链颜色', default: '#a78bfa' },
    autoOrbit: { type: 'boolean', label: '目标自动环绕', default: false },
  },
  camera: { position: [3.4, 2.6, 4.6] },
  scene: Scene,
}
export default demo
