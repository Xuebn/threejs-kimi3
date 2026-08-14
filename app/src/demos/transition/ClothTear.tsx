import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { DemoDefinition, DemoSceneProps } from '@/core/types'
import { makeWall, WALL_A, WALL_B } from './wallTexture'

const COLS = 28
const ROWS = 18
const W = 16
const H = 10
const SX = W / (COLS - 1)
const SY = H / (ROWS - 1)
const N = COLS * ROWS

const CONSTRAINTS: Array<[number, number, number]> = []
for (let y = 0; y < ROWS; y++) {
  for (let x = 0; x < COLS; x++) {
    const i = y * COLS + x
    if (x < COLS - 1) CONSTRAINTS.push([i, i + 1, SX])
    if (y < ROWS - 1) CONSTRAINTS.push([i, i + COLS, SY])
  }
}

function hash(n: number) {
  const x = Math.sin(n * 127.1) * 43758.5453
  return x - Math.floor(x)
}

function Scene({ params }: DemoSceneProps) {
  const matRef = useRef<THREE.MeshStandardMaterial>(null!)
  const tearDir = params.tearDir as string
  const auto = params.auto as boolean

  const geometry = useMemo(() => new THREE.PlaneGeometry(W, H, COLS - 1, ROWS - 1), [])
  const { texA, texB } = useMemo(
    () => ({
      texA: makeWall(WALL_A.label, WALL_A.sub, WALL_A.c1, WALL_A.c2, WALL_A.accent).texture,
      texB: makeWall(WALL_B.label, WALL_B.sub, WALL_B.c1, WALL_B.c2, WALL_B.accent).texture,
    }),
    [],
  )

  // 顶行每个固定点的释放时刻（0~0.55），由撕裂方向决定
  const releaseTime = useMemo(() => {
    const arr = new Float32Array(N).fill(Infinity)
    const xc = (COLS - 1) / 2
    for (let x = 0; x < COLS; x++) {
      let d = 0
      if (tearDir === '从左到右') d = x / (COLS - 1)
      else if (tearDir === '从右到左') d = 1 - x / (COLS - 1)
      else if (tearDir === '中心向两边') d = Math.abs(x - xc) / xc
      else d = hash(x * 3.7)
      arr[x] = d * 0.55
    }
    return arr
  }, [tearDir])

  const sim = useMemo(() => {
    const src = geometry.attributes.position.array as Float32Array
    return {
      initial: new Float32Array(src),
      pos: new Float32Array(src),
      prev: new Float32Array(src),
      pinned: new Array<boolean>(N).fill(false),
    }
  }, [geometry])

  const state = useRef({ progress: 0, phase: 'tear' as 'tear' | 'hold', hold: 0 })

  const resetCloth = () => {
    sim.pos.set(sim.initial)
    sim.prev.set(sim.initial)
  }

  const reset = params.__replay ?? 0
  useEffect(() => {
    resetCloth()
    state.current = { progress: 0, phase: 'tear', hold: 0 }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reset])

  useFrame(({ clock }, delta) => {
    const t = clock.elapsedTime
    const s = state.current
    const duration = params.duration as number
    const wind = params.wind as number

    // 进度状态机
    if (auto) {
      if (s.phase === 'tear') {
        s.progress += delta / duration
        if (s.progress >= 1) { s.progress = 1; s.phase = 'hold'; s.hold = 0 }
      } else {
        s.hold += delta
        if (s.hold > 1.5) { s.phase = 'tear'; s.progress = 0; resetCloth() }
      }
    } else {
      s.progress = params.progress as number
    }
    const progress = s.progress

    // 固定点按进度逐级释放（手动模式可逆）
    for (let i = 0; i < N; i++) {
      sim.pinned[i] = releaseTime[i] !== Infinity && progress * 1.05 < releaseTime[i]
    }

    const dt = Math.min(delta, 1 / 30)
    const dt2 = dt * dt * 60
    const damping = 0.985
    const { pos, prev, pinned } = sim

    for (let i = 0; i < N; i++) {
      if (pinned[i]) continue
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
      // 已释放时长 → 风力渐强（掀起的"剥离感"）
      const rel = releaseTime[i] === Infinity ? 0 : Math.max(0, Math.min(1, (progress - releaseTime[i]) * 4))
      const lift = wind * rel
      const fx = (0.3 + progress * 0.8) * lift + Math.sin(t * 2.2 + y * 1.3) * 0.35 * lift
      const fy = (0.55 + progress * 1.4) * lift
      const fz = (0.4 + progress * 1.2) * lift + Math.cos(t * 1.7 + x * 0.9) * 0.4 * lift
      pos[i3] = x + vx + fx * dt2
      pos[i3 + 1] = y + vy + (fy - 9.8 * 0.16 * (1 - rel * 0.6)) * dt2
      pos[i3 + 2] = z + vz + fz * dt2
    }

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

    // 收尾阶段布料淡出
    const fade = 1 - Math.max(0, Math.min(1, (progress - 0.72) / 0.26))
    matRef.current.opacity = fade
  })

  return (
    <>
      <ambientLight intensity={0.7} />
      <directionalLight position={[4, 6, 6]} intensity={1.3} />
      {/* 底层：下一张图 */}
      <mesh position={[0, 0, -0.9]}>
        <planeGeometry args={[W, H]} />
        <meshBasicMaterial map={texB} />
      </mesh>
      {/* 表层：被撕走的布料（当前图） */}
      <mesh geometry={geometry} frustumCulled={false}>
        <meshStandardMaterial
          ref={matRef}
          map={texA}
          side={THREE.DoubleSide}
          roughness={0.8}
          metalness={0}
          transparent
        />
      </mesh>
    </>
  )
}

const demo: DemoDefinition = {
  id: 'transition/cloth-tear',
  title: '布料撕裂转场',
  category: 'transition',
  tags: ['转场', 'cloth', 'verlet', '撕裂'],
  description: '整张图片即布料：固定点按撕裂方向逐级释放，布面被风掀起飞走，露出下一张图——布料模拟的实战应用。',
  docs: [
    '每个顶行固定点预计算释放时刻（方向模式决定扫描顺序），progress 超过即脱钉',
    '风力按"已释放时长"渐强：先脱钉的边缘先被吹起，形成剥离波浪',
    '布面全程保持约束（整片飞走而非碎裂），收尾阶段 opacity 淡出',
    '底层放下一页纹理：布料飞走即完成转场，循环时重置 verlet 状态',
  ],
  difficulty: 3,
  params: {
    tearDir: {
      type: 'select',
      label: '撕裂方向',
      options: ['从左到右', '从右到左', '中心向两边', '随机'],
      default: '从左到右',
    },
    wind: { type: 'number', label: '风力', min: 1, max: 10, step: 0.1, default: 4.5 },
    duration: { type: 'number', label: '撕裂时长(s)', min: 1.5, max: 8, step: 0.1, default: 3.5 },
    auto: { type: 'boolean', label: '自动循环', default: true },
    progress: { type: 'number', label: '手动进度', min: 0, max: 1, step: 0.01, default: 0 },
    replay: { type: 'button', label: '重新播放' },
  },
  camera: { position: [0, 0, 12.5] },
  scene: Scene,
}
export default demo
