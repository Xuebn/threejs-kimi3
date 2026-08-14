import { useEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { DemoDefinition, DemoSceneProps } from '@/core/types'

const dummy = new THREE.Object3D()
const color = new THREE.Color()
const cA = new THREE.Color('#22d3ee')
const cB = new THREE.Color('#a855f7')

function Scene({ params }: DemoSceneProps) {
  const mesh = useRef<THREE.InstancedMesh>(null!)
  const count = params.count as number
  const grid = Math.ceil(Math.sqrt(count))

  // 每实例颜色：按到中心距离渐变（一次性写入）
  useEffect(() => {
    const half = (grid - 1) / 2
    for (let i = 0; i < count; i++) {
      const x = (i % grid) - half
      const z = Math.floor(i / grid) - half
      const d = Math.sqrt(x * x + z * z) / (grid * 0.7)
      color.copy(cA).lerp(cB, Math.min(1, d))
      mesh.current.setColorAt(i, color)
    }
    mesh.current.instanceColor!.needsUpdate = true
  }, [count, grid])

  useFrame(({ clock }) => {
    const t = clock.elapsedTime * (params.speed as number)
    const amp = params.amplitude as number
    const half = (grid - 1) / 2
    for (let i = 0; i < count; i++) {
      const x = (i % grid) - half
      const z = Math.floor(i / grid) - half
      const d = Math.sqrt(x * x + z * z)
      const y = Math.sin(d * 0.55 - t * 2.2) * amp + Math.sin(t + i * 0.01) * amp * 0.15
      const s = 0.7 + 0.3 * Math.sin(d * 0.55 - t * 2.2)
      dummy.position.set(x, y, z)
      dummy.scale.setScalar(Math.max(0.05, s))
      dummy.updateMatrix()
      mesh.current.setMatrixAt(i, dummy.matrix)
    }
    mesh.current.instanceMatrix.needsUpdate = true
  })

  return (
    <>
      <ambientLight intensity={0.5} />
      <directionalLight position={[6, 10, 4]} intensity={1.4} />
      <instancedMesh key={count} ref={mesh} args={[undefined, undefined, count]} frustumCulled={false}>
        <boxGeometry args={[0.55, 0.55, 0.55]} />
        <meshStandardMaterial roughness={0.35} metalness={0.15} />
      </instancedMesh>
    </>
  )
}

const demo: DemoDefinition = {
  id: 'rendering/instancing',
  title: 'Instancing 万级实例',
  category: 'rendering',
  tags: ['instanced-mesh', '性能', 'draw-call'],
  description: '2 万个立方体 = 1 次 DrawCall。InstancedMesh 把相同几何体的渲染合并，矩阵/颜色按实例传入。',
  docs: [
    '普通 Mesh 2 万个 = 2 万次 DrawCall（必卡死）；InstancedMesh 始终 1 次',
    'instanceMatrix：每帧用 dummy Object3D 批量更新（2 万次矩阵组合 CPU 可承受）',
    'instanceColor：setColorAt 一次写入即可，静态颜色不要每帧更新',
    '观察 HUD：实例数从 100 拉到 20000，DrawCalls 几乎不变',
  ],
  difficulty: 2,
  params: {
    count: { type: 'number', label: '实例数量', min: 100, max: 20000, step: 100, default: 10000 },
    speed: { type: 'number', label: '波动速度', min: 0, max: 3, step: 0.05, default: 1 },
    amplitude: { type: 'number', label: '波动幅度', min: 0, max: 3, step: 0.05, default: 1 },
  },
  camera: { position: [9, 8, 12] },
  scene: Scene,
}
export default demo
