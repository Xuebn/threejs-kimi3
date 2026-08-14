import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { DemoDefinition, DemoSceneProps } from '@/core/types'

const COLS = 24
const ROWS = 15
const S = 0.17
const N = COLS * ROWS

/** 预计算结构约束（右 + 下） */
const CONSTRAINTS: Array<[number, number, number]> = []
for (let y = 0; y < ROWS; y++) {
  for (let x = 0; x < COLS; x++) {
    const i = y * COLS + x
    if (x < COLS - 1) CONSTRAINTS.push([i, i + 1, S])
    if (y < ROWS - 1) CONSTRAINTS.push([i, i + COLS, S])
  }
}

function makeClothTexture() {
  const cv = document.createElement('canvas')
  cv.width = cv.height = 256
  const ctx = cv.getContext('2d')!
  ctx.fillStyle = '#0e7490'
  ctx.fillRect(0, 0, 256, 256)
  ctx.fillStyle = '#0891b2'
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 8; x++) if ((x + y) % 2 === 0) ctx.fillRect(x * 32, y * 32, 32, 32)
  ctx.strokeStyle = 'rgba(255,255,255,0.25)'
  ctx.lineWidth = 2
  for (let i = 0; i <= 8; i++) {
    ctx.beginPath(); ctx.moveTo(i * 32, 0); ctx.lineTo(i * 32, 256); ctx.stroke()
    ctx.beginPath(); ctx.moveTo(0, i * 32); ctx.lineTo(256, i * 32); ctx.stroke()
  }
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  return tex
}

function Scene({ params }: DemoSceneProps) {
  const meshRef = useRef<THREE.Mesh>(null!)
  const matRef = useRef<THREE.MeshStandardMaterial>(null!)
  const pinMode = params.pinMode as string

  const geometry = useMemo(
    () => new THREE.PlaneGeometry((COLS - 1) * S, (ROWS - 1) * S, COLS - 1, ROWS - 1),
    [],
  )
  const texture = useMemo(makeClothTexture, [])

  // pos / prev / pinned 状态（pinMode 变化时重建）
  const sim = useMemo(() => {
    const src = geometry.attributes.position.array as Float32Array
    const pos = new Float32Array(src)
    const prev = new Float32Array(src)
    const pinned = new Array<boolean>(N).fill(false)
    for (let x = 0; x < COLS; x++) {
      if (pinMode === 'top') pinned[x] = true
      if (pinMode === 'corners' && (x === 0 || x === COLS - 1)) pinned[x] = true
    }
    return { pos, prev, pinned }
  }, [geometry, pinMode])

  useEffect(() => {
    // 把初始状态写回几何体
    ;(geometry.attributes.position.array as Float32Array).set(sim.pos)
    geometry.attributes.position.needsUpdate = true
    geometry.computeVertexNormals()
  }, [sim, geometry])

  useFrame(({ clock }, delta) => {
    const t = clock.elapsedTime
    const dt = Math.min(delta, 1 / 30)
    const dt2 = dt * dt * 60 // 归一化到 60fps 步长
    const wind = params.wind as number
    const gust = params.gust as number
    const gravity = params.gravity as number
    const damping = 0.985
    const { pos, prev, pinned } = sim

    // verlet 积分
    for (let i = 0; i < N; i++) {
      if (pinned[i]) continue
      const ix = i % COLS
      const iy = Math.floor(i / COLS)
      const i3 = i * 3
      const x = pos[i3]
      const y = pos[i3 + 1]
      const z = pos[i3 + 2]
      const vx = (x - prev[i3]) * damping
      const vy = (y - prev[i3 + 1]) * damping
      const vz = (z - prev[i3 + 2]) * damping
      prev[i3] = x
      prev[i3 + 1] = y
      prev[i3 + 2] = z
      const fx = Math.sin(t * gust + iy * 0.35) * wind * 0.25
      const fz = (Math.sin(t * gust * 1.3 + ix * 0.22) * 0.7 + 0.5) * wind
      pos[i3] = x + vx + fx * dt2
      pos[i3 + 1] = y + vy - gravity * 0.16 * dt2
      pos[i3 + 2] = z + vz + fz * dt2
    }

    // 约束求解（3 轮）
    for (let iter = 0; iter < 3; iter++) {
      for (const [a, b, rest] of CONSTRAINTS) {
        const a3 = a * 3
        const b3 = b * 3
        const dx = pos[b3] - pos[a3]
        const dy = pos[b3 + 1] - pos[a3 + 1]
        const dz = pos[b3 + 2] - pos[a3 + 2]
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6
        const diff = ((d - rest) / d) * 0.5
        const pa = pinned[a] ? 0 : 1
        const pb = pinned[b] ? 0 : 1
        pos[a3] += dx * diff * pa
        pos[a3 + 1] += dy * diff * pa
        pos[a3 + 2] += dz * diff * pa
        pos[b3] -= dx * diff * pb
        pos[b3 + 1] -= dy * diff * pb
        pos[b3 + 2] -= dz * diff * pb
      }
    }

    const attr = geometry.attributes.position
    ;(attr.array as Float32Array).set(pos)
    attr.needsUpdate = true
    geometry.computeVertexNormals()
    matRef.current.wireframe = params.wireframe as boolean
  })

  return (
    <>
      <ambientLight intensity={0.45} />
      <directionalLight position={[4, 6, 5]} intensity={1.4} />
      <mesh ref={meshRef} geometry={geometry} position={[0, 0, 0]}>
        <meshStandardMaterial ref={matRef} map={texture} side={THREE.DoubleSide} roughness={0.75} metalness={0} />
      </mesh>
    </>
  )
}

const demo: DemoDefinition = {
  id: 'physics/cloth',
  title: 'Cloth 布料模拟',
  category: 'physics',
  tags: ['cloth', 'verlet', '约束求解', '转场基础'],
  description: 'Verlet 积分 + 距离约束求解的经典布料：固定点、风力、阵风可调，是"布料撕裂转场"的技术内核。',
  docs: [
    'Verlet：不显式存速度，velocity = pos - prevPos，天然稳定且易加约束',
    '约束求解：每帧 3 轮把过长的边拉回静止长度（Jakobsen 方法）',
    '固定点模式：整排固定 = 旗帜/窗帘；两角固定 = 晾衣绳下垂',
    'dt 归一化到 60fps 步长，帧率波动不会让布料爆炸',
  ],
  difficulty: 3,
  params: {
    wind: { type: 'number', label: '风力', min: 0, max: 8, step: 0.1, default: 2.5 },
    gust: { type: 'number', label: '阵风频率', min: 0.2, max: 4, step: 0.1, default: 1.4 },
    gravity: { type: 'number', label: '重力', min: 1, max: 20, step: 0.5, default: 9.8 },
    pinMode: { type: 'select', label: '固定方式', options: ['top', 'corners', 'none'], default: 'top' },
    wireframe: { type: 'boolean', label: '线框模式', default: false },
  },
  camera: { position: [0, 0.5, 5.2] },
  scene: Scene,
}
export default demo
