import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import type { DemoDefinition, DemoSceneProps } from '@/core/types'

/**
 * 遮挡剔除对比实验
 * 城市楼群网格，四种剔除策略对比 DrawCalls（PerfHUD 实时可见）：
 * - none：全部渲染（frustumCulled=false）
 * - frustum：three.js 默认视锥剔除
 * - frustum+occlusion：角遮挡近似——近处高楼完全挡住远处矮楼则隐藏
 * - frustum+occlusion+distance：再加距离剔除
 */

interface Building {
  pos: THREE.Vector3
  height: number
  width: number
  mesh?: THREE.Mesh
}

function Scene({ params }: DemoSceneProps) {
  const { camera } = useThree()
  const groupRef = useRef<THREE.Group>(null!)
  const stats = useRef({ visible: 0, occluded: 0, outFrustum: 0 })

  const grid = params.grid as number
  const buildings = useMemo<Building[]>(() => {
    const rng = (i: number, n: number) => {
      const x = Math.sin(i * 127.1 + n * 311.7) * 43758.5453
      return x - Math.floor(x)
    }
    const half = (grid - 1) / 2
    const list: Building[] = []
    for (let x = 0; x < grid; x++) {
      for (let z = 0; z < grid; z++) {
        const i = x * grid + z
        list.push({
          pos: new THREE.Vector3((x - half) * 1.6, 0, (z - half) * 1.6),
          height: 0.8 + rng(i, 1) * 4.2,
          width: 0.9 + rng(i, 2) * 0.35,
        })
      }
    }
    return list
  }, [grid])

  const frustum = useMemo(() => new THREE.Frustum(), [])
  const projView = useMemo(() => new THREE.Matrix4(), [])
  const sphere = useMemo(() => new THREE.Sphere(), [])
  const occluders = useMemo(
    () => [] as Array<{ az: number; halfW: number; topElev: number; dist: number }>,
    [],
  )

  useFrame(({ clock }) => {
    const mode = params.mode as string
    // 相机环绕
    if (params.orbit) {
      const t = clock.elapsedTime * 0.25
      const r = grid * 1.35
      camera.position.set(Math.cos(t) * r, 6.5 + Math.sin(t * 0.6) * 2, Math.sin(t) * r)
      camera.lookAt(0, 1.5, 0)
    }

    const meshes = groupRef.current.children as THREE.Mesh[]
    const cullAll = mode === '无剔除'

    // 手动剔除模式：先准备视锥与排序
    let sorted: Array<{ b: Building; mesh: THREE.Mesh; dist: number }> | null = null
    if (!cullAll) {
      camera.updateMatrixWorld()
      projView.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      frustum.setFromProjectionMatrix(projView)
      sorted = []
      for (let i = 0; i < buildings.length; i++) {
        const b = buildings[i]
        const mesh = meshes[i]
        if (!mesh) continue
        sorted.push({ b, mesh, dist: camera.position.distanceTo(b.pos) })
      }
      sorted.sort((a, z) => a.dist - z.dist)
    }
    occluders.length = 0
    let visible = 0
    let occluded = 0
    let outFrustum = 0

    if (cullAll) {
      for (let i = 0; i < meshes.length; i++) {
        const mesh = meshes[i]
        if (!mesh) continue
        mesh.frustumCulled = false
        mesh.visible = true
        visible++
      }
    }
    for (const item of sorted ?? []) {
      const { b, mesh, dist } = item
      if (!mesh) continue
      mesh.frustumCulled = false // 手动控制
      // 1) 视锥测试（包围球）
      sphere.set(b.pos.clone().setY(b.height / 2), Math.max(b.height, b.width) * 0.75)
      if (!frustum.intersectsSphere(sphere)) {
        mesh.visible = false
        outFrustum++
        continue
      }
      // 2) 距离剔除
      if (mode.includes('距离') && dist > (params.distance as number)) {
        mesh.visible = false
        outFrustum++
        continue
      }
      // 3) 角遮挡测试（对视锥内物体，用更近的高楼做遮挡）
      if (mode.includes('遮挡')) {
        const dir = b.pos.clone().sub(camera.position)
        const az = Math.atan2(dir.x, dir.z)
        const elev = Math.atan2(b.height - camera.position.y, Math.hypot(dir.x, dir.z))
        let isOccluded = false
        for (const oc of occluders) {
          if (oc.dist >= dist) continue
          let dAz = Math.abs(az - oc.az)
          if (dAz > Math.PI) dAz = Math.PI * 2 - dAz
          if (dAz < oc.halfW && elev < oc.topElev) {
            isOccluded = true
            break
          }
        }
        if (isOccluded) {
          mesh.visible = false
          occluded++
          continue
        }
        // 可见且较高 → 成为后续楼体的遮挡体（限制数量控制开销）
        if (occluders.length < 90) {
          const angW = Math.atan2(b.width * 0.9, dist)
          occluders.push({ az, halfW: angW, topElev: elev, dist })
        }
      }
      mesh.visible = true
      visible++
    }
    stats.current = { visible, occluded, outFrustum }
  })

  const colors = ['#64748b', '#94a3b8', '#475569', '#cbd5e1']
  return (
    <>
      <ambientLight intensity={0.45} />
      <directionalLight position={[10, 16, 8]} intensity={1.2} />
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[grid * 2.2, grid * 2.2]} />
        <meshStandardMaterial color="#0d1420" roughness={0.9} />
      </mesh>
      <group ref={groupRef}>
        {buildings.map((b, i) => (
          <mesh key={i} position={[b.pos.x, b.height / 2, b.pos.z]}>
            <boxGeometry args={[b.width, b.height, b.width]} />
            <meshStandardMaterial color={colors[i % 4]} roughness={0.7} metalness={0.1} />
          </mesh>
        ))}
      </group>
      {/* 场景内统计牌（Canvas 纹理随帧刷新） */}
      <StatsBillboard stats={stats} total={buildings.length} />
    </>
  )
}

/** 场景内统计牌：Canvas 纹理每 300ms 刷新 */
function StatsBillboard({ stats, total }: { stats: React.RefObject<{ visible: number; occluded: number; outFrustum: number }>; total: number }) {
  const acc = useRef(0)
  const { canvas, texture } = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 512
    canvas.height = 200
    const texture = new THREE.CanvasTexture(canvas)
    return { canvas, texture }
  }, [])

  useFrame((_, delta) => {
    acc.current += delta
    if (acc.current < 0.3) return
    acc.current = 0
    const ctx = canvas.getContext('2d')!
    const s = stats.current!
    ctx.fillStyle = 'rgba(5,8,14,0.85)'
    ctx.fillRect(0, 0, 512, 200)
    ctx.fillStyle = '#22d3ee'
    ctx.font = 'bold 44px system-ui'
    ctx.fillText(`可见 ${s.visible} / ${total}`, 24, 62)
    ctx.fillStyle = '#94a3b8'
    ctx.font = '32px system-ui'
    ctx.fillText(`遮挡剔除 ${s.occluded} · 视锥外 ${s.outFrustum}`, 24, 118)
    ctx.fillStyle = '#64748b'
    ctx.fillText(`剔除率 ${(((total - s.visible) / total) * 100).toFixed(1)}%`, 24, 168)
    texture.needsUpdate = true
  })

  return (
    <mesh position={[0, 7.5, 0]} rotation={[-0.35, 0, 0]}>
      <planeGeometry args={[6.4, 2.5]} />
      <meshBasicMaterial map={texture} transparent opacity={0.95} side={THREE.DoubleSide} />
    </mesh>
  )
}

const demo: DemoDefinition = {
  id: 'rendering/occlusion-culling',
  title: 'Occlusion Culling 遮挡剔除',
  category: 'rendering',
  tags: ['剔除', '视锥', '遮挡查询', 'DrawCall 优化'],
  description: '城市楼群剔除策略对比实验：无剔除 / 视锥 / 视锥+角遮挡 / 视锥+角遮挡+距离，PerfHUD 直接看 DrawCalls 差异。',
  docs: [
    '视锥剔除：包围球 × Frustum 六平面测试，three.js 默认自带（本例手动实现以便叠加后续策略）',
    '角遮挡近似：按距离排序后，近处高楼的方位角覆盖区间完全挡住远处矮楼即判定被遮挡——O(N×遮挡体数)',
    '距离剔除：超出阈值的物体直接隐藏，开放世界常用',
    '对比关键看 PerfHUD 的 DrawCalls：无剔除 = 全部楼体，遮挡模式通常能砍掉 30-60%',
    '真实引擎用硬件遮挡查询（Occlusion Query）或 Hi-Z，本例是 CPU 侧的教学级近似',
  ],
  difficulty: 3,
  params: {
    mode: { type: 'select', label: '剔除模式', options: ['无剔除', '视锥', '视锥+遮挡', '视锥+遮挡+距离'], default: '视锥+遮挡' },
    grid: { type: 'number', label: '网格规模(边长)', min: 10, max: 50, step: 2, default: 30 },
    distance: { type: 'number', label: '距离剔除阈值', min: 10, max: 60, step: 2, default: 30 },
    orbit: { type: 'boolean', label: '相机环绕', default: true },
  },
  camera: { position: [18, 7, 18] },
  scene: Scene,
}
export default demo
