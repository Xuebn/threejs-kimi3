import { useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { Html } from '@react-three/drei'
import type { DemoDefinition, DemoSceneProps } from '@/core/types'

const LEVEL_DEF = [
  { seg: [0.85, 0.3, 220, 32] as const, color: '#22c55e', label: 'HIGH' },
  { seg: [0.85, 0.3, 60, 10] as const, color: '#eab308', label: 'MID' },
  { seg: [0.85, 0.3, 14, 4] as const, color: '#ef4444', label: 'LOW' },
]

function Scene({ params }: DemoSceneProps) {
  const groupRef = useRef<THREE.Group>(null!)
  const [level, setLevel] = useState(0)
  const near = params.nearDist as number
  const far = params.farDist as number
  const debug = params.debugColors as boolean
  const wire = params.wireframe as boolean

  const lod = useMemo(() => {
    const l = new THREE.LOD()
    LEVEL_DEF.forEach((def, i) => {
      const [a, b, c, d] = def.seg
      const geo = new THREE.TorusKnotGeometry(a, b, c, d)
      const mat = new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.35, metalness: 0.2 })
      const mesh = new THREE.Mesh(geo, mat)
      mesh.name = def.label
      l.addLevel(mesh, i === 0 ? 0 : i === 1 ? near : far)
    })
    return l
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [near, far])

  // 材质参数实时应用
  useMemo(() => {
    lod.levels.forEach(({ object }, i) => {
      const mat = (object as THREE.Mesh).material as THREE.MeshStandardMaterial
      mat.color.set(debug ? LEVEL_DEF[i].color : '#38bdf8')
      mat.wireframe = wire
    })
  }, [lod, debug, wire])

  useFrame(({ camera }, delta) => {
    groupRef.current.rotation.y += delta * 0.25
    // 计算当前激活等级（与 LOD 判定同逻辑：比较距离）
    const d = camera.position.length()
    const lv = d < near ? 0 : d < far ? 1 : 2
    setLevel((prev) => (prev === lv ? prev : lv))
  })

  return (
    <>
      <ambientLight intensity={0.45} />
      <directionalLight position={[5, 8, 4]} intensity={1.3} />
      <group ref={groupRef}>
        <primitive object={lod} />
      </group>
      {/* 距离标尺环：提示两个切换距离 */}
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[near - 0.03, near + 0.03, 64]} />
        <meshBasicMaterial color="#eab308" transparent opacity={0.35} side={THREE.DoubleSide} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[far - 0.04, far + 0.04, 64]} />
        <meshBasicMaterial color="#ef4444" transparent opacity={0.35} side={THREE.DoubleSide} />
      </mesh>
      <Html position={[0, 2.2, 0]} center>
        <div
          style={{
            padding: '4px 12px',
            borderRadius: 8,
            border: '1px solid rgba(255,255,255,0.15)',
            background: 'rgba(0,0,0,0.6)',
            color: LEVEL_DEF[level].color,
            fontFamily: 'monospace',
            fontSize: 13,
            whiteSpace: 'nowrap',
          }}
        >
          LOD: {LEVEL_DEF[level].label} · 滚轮缩放切换
        </div>
      </Html>
    </>
  )
}

const demo: DemoDefinition = {
  id: 'rendering/lod',
  title: 'LOD 多级细节',
  category: 'rendering',
  tags: ['lod', '优化', '距离剔除'],
  description: 'THREE.LOD 按相机距离切换三档模型：近处 1.4 万面、中距 1.2 千面、远处 200 面。缩放相机观察切换瞬间。',
  docs: [
    'lod.addLevel(mesh, distance)：距离内取最高精度，跨过阈值即降档',
    '地面两个光环 = 切换距离的可视化（黄 = HIGH→MID，红 = MID→LOW）',
    '开启 debug 色：绿/黄/红直观标记当前渲染的是哪一档',
    '收益：远处物体面数降两个数量级；进阶可与 Dissolve 做无感过渡',
  ],
  difficulty: 2,
  params: {
    nearDist: { type: 'number', label: '近距阈值', min: 3, max: 8, step: 0.5, default: 5 },
    farDist: { type: 'number', label: '远距阈值', min: 8, max: 18, step: 0.5, default: 11 },
    debugColors: { type: 'boolean', label: 'debug 色（绿/黄/红）', default: true },
    wireframe: { type: 'boolean', label: '线框模式', default: false },
  },
  camera: { position: [0, 1.5, 7] },
  scene: Scene,
}
export default demo
