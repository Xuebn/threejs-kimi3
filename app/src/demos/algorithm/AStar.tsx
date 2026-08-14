import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import type { ThreeEvent } from '@react-three/fiber'
import type { DemoDefinition, DemoSceneProps } from '@/core/types'
import { EnvMap, StudioLights } from '@/core/EnvMap'

const W = 26
const H = 17
const CELL = 0.42
const START = 1 * W + 1
const END = (H - 2) * W + (W - 2)

const COLORS = {
  empty: new THREE.Color('#111827'),
  wall: new THREE.Color('#475569'),
  open: new THREE.Color('#155e75'),
  closed: new THREE.Color('#1e3a5f'),
  path: new THREE.Color('#f59e0b'),
  current: new THREE.Color('#facc15'),
  start: new THREE.Color('#22c55e'),
  end: new THREE.Color('#ef4444'),
}

type RunState = 'idle' | 'running' | 'paused' | 'done' | 'failed'

/** 居中世界坐标（仅用于渲染摆放） */
function cellX(i: number) { return (i % W) - (W - 1) / 2 }
function cellZ(i: number) { return Math.floor(i / W) - (H - 1) / 2 }
/** 网格索引 0..W-1 / 0..H-1（用于搜索逻辑） */
function gridX(i: number) { return i % W }
function gridZ(i: number) { return Math.floor(i / W) }

function Scene({ params }: DemoSceneProps) {
  const { controls } = useThree() as unknown as { controls: { enabled: boolean } | null }
  const meshRef = useRef<THREE.InstancedMesh>(null!)

  const walls = useRef<Set<number>>(new Set())
  const run = useRef<RunState>('idle')
  const open = useRef<number[]>([])
  const gScore = useRef<Map<number, number>>(new Map())
  const cameFrom = useRef<Map<number, number>>(new Map())
  const closed = useRef<Set<number>>(new Set())
  const openSet = useRef<Set<number>>(new Set())
  const path = useRef<Set<number>>(new Set())
  const current = useRef(-1)
  const acc = useRef(0)
  const painting = useRef<null | boolean>(null) // true=画墙 false=擦除
  const stats = useRef({ explored: 0, pathLen: 0, state: '就绪' })
  const statsDiv = useRef<HTMLDivElement>(null)
  const statsAcc = useRef(0)

  const dummy = useMemo(() => new THREE.Object3D(), [])

  /** 重绘所有格子（442 个，代价可忽略） */
  const redraw = () => {
    const mesh = meshRef.current
    const t = performance.now() / 1000
    for (let i = 0; i < W * H; i++) {
      let color = COLORS.empty
      let h = 0.06
      if (walls.current.has(i)) { color = COLORS.wall; h = 0.5 }
      if (closed.current.has(i)) { color = COLORS.closed; h = 0.1 }
      if (openSet.current.has(i)) { color = COLORS.open; h = 0.14 }
      if (path.current.has(i)) { color = COLORS.path; h = 0.34 }
      if (i === current.current && run.current === 'running') {
        color = COLORS.current
        h = 0.2 + Math.sin(t * 6) * 0.06
      }
      if (i === START) { color = COLORS.start; h = 0.4 }
      if (i === END) { color = COLORS.end; h = 0.4 }
      dummy.position.set(cellX(i) * CELL, h / 2, cellZ(i) * CELL)
      dummy.scale.set(1, h / 0.06, 1)
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
      mesh.setColorAt(i, color)
    }
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  }

  const resetSearch = () => {
    open.current = []
    openSet.current.clear()
    gScore.current.clear()
    cameFrom.current.clear()
    closed.current.clear()
    path.current.clear()
    current.current = -1
    run.current = 'idle'
    stats.current = { explored: 0, pathLen: 0, state: '就绪' }
  }

  const beginSearch = () => {
    resetSearch()
    gScore.current.set(START, 0)
    open.current.push(START)
    openSet.current.add(START)
    run.current = 'running'
  }

  const heuristic = (i: number): number => {
    const dx = Math.abs(gridX(i) - gridX(END))
    const dz = Math.abs(gridZ(i) - gridZ(END))
    const mode = params.heuristic as string
    if (mode === '欧几里得') return Math.hypot(dx, dz)
    if (mode === '切比雪夫') return Math.max(dx, dz)
    return dx + dz // 曼哈顿
  }

  const step = () => {
    if (run.current !== 'running') return
    if (!open.current.length) {
      run.current = 'failed'
      stats.current.state = '失败：无可达路径'
      return
    }
    // 取 f 最小节点
    let bi = 0
    let bf = Infinity
    for (let k = 0; k < open.current.length; k++) {
      const n = open.current[k]
      const f = (gScore.current.get(n) ?? Infinity) + heuristic(n)
      if (f < bf) { bf = f; bi = k }
    }
    const cur = open.current.splice(bi, 1)[0]
    openSet.current.delete(cur)
    closed.current.add(cur)
    current.current = cur
    stats.current.explored = closed.current.size

    if (cur === END) {
      // 回溯路径
      let c = cur
      while (c !== START) {
        path.current.add(c)
        c = cameFrom.current.get(c)!
      }
      stats.current.pathLen = path.current.size
      stats.current.state = `完成：路径长 ${path.current.size}，探索 ${closed.current.size}`
      run.current = 'done'
      return
    }
    const diag = params.diagonal as boolean
    const cx = gridX(cur)
    const cz = gridZ(cur)
    const dirs: Array<[number, number, number]> = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1]]
    if (diag) dirs.push([1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2])
    for (const [dx, dz, cost] of dirs) {
      const nx = cx + dx
      const nz = cz + dz
      if (nx < 0 || nx >= W || nz < 0 || nz >= H) continue
      const ni = nz * W + nx
      if (walls.current.has(ni) || closed.current.has(ni)) continue
      // 对角移动要求两侧正交格子都不是墙（禁止穿墙角）
      if (dx !== 0 && dz !== 0) {
        if (walls.current.has(cz * W + nx) || walls.current.has(nz * W + cx)) continue
      }
      const ng = (gScore.current.get(cur) ?? Infinity) + cost
      if (ng < (gScore.current.get(ni) ?? Infinity)) {
        cameFrom.current.set(ni, cur)
        gScore.current.set(ni, ng)
        if (!openSet.current.has(ni)) {
          open.current.push(ni)
          openSet.current.add(ni)
        }
      }
    }
  }

  // 按钮触发
  const runToken = params.__run as number | undefined
  useEffect(() => {
    if (!runToken) return
    if (run.current === 'running') run.current = 'paused'
    else if (run.current === 'paused') run.current = 'running'
    else beginSearch()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runToken])
  const stepToken = params.__step as number | undefined
  useEffect(() => {
    if (!stepToken) return
    if (run.current === 'idle') { resetSearch(); gScore.current.set(START, 0); open.current.push(START); openSet.current.add(START); run.current = 'paused' }
    run.current = 'running'
    step()
    if (run.current === 'running') run.current = 'paused'
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stepToken])
  const clearToken = params.__clear as number | undefined
  useEffect(() => {
    if (!clearToken) return
    resetSearch()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clearToken])
  const mazeToken = params.__maze as number | undefined
  useEffect(() => {
    if (!mazeToken) return
    resetSearch()
    walls.current.clear()
    for (let i = 0; i < W * H; i++) {
      if (i === START || i === END) continue
      if (Math.random() < 0.28) walls.current.add(i)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mazeToken])
  const clearWallsToken = params.__clearWalls as number | undefined
  useEffect(() => {
    if (!clearWallsToken) return
    resetSearch()
    walls.current.clear()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clearWallsToken])

  useFrame((_, dt) => {
    if (run.current === 'running') {
      acc.current += dt * (params.speed as number)
      const steps = Math.floor(acc.current)
      acc.current -= steps
      for (let s = 0; s < Math.min(steps, 60); s++) step()
    }
    redraw()
    statsAcc.current += dt
    if (statsAcc.current > 0.2 && statsDiv.current) {
      statsAcc.current = 0
      const st = run.current === 'running' ? '搜索中…' : run.current === 'paused' ? '已暂停' : stats.current.state
      statsDiv.current.textContent = `${st} ｜ 已探索 ${stats.current.explored} ｜ 路径 ${stats.current.pathLen || '—'}`
    }
  })

  const paintCell = (e: ThreeEvent<PointerEvent>) => {
    const p = e.point
    const gx = Math.round(p.x / CELL + (W - 1) / 2)
    const gz = Math.round(p.z / CELL + (H - 1) / 2)
    if (gx < 0 || gx >= W || gz < 0 || gz >= H) return
    const i = gz * W + gx
    if (i === START || i === END) return
    if (painting.current === true) walls.current.add(i)
    else if (painting.current === false) walls.current.delete(i)
  }

  return (
    <>
      <EnvMap intensity={0.6} />
      <StudioLights />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow>
        <planeGeometry args={[16, 12]} />
        <meshStandardMaterial color="#0b1220" roughness={0.9} />
      </mesh>

      <instancedMesh
        ref={meshRef}
        args={[undefined, undefined, W * H]}
        onPointerDown={(e) => {
          e.stopPropagation()
          if (controls) controls.enabled = false
          const p = e.point
          const gx = Math.round(p.x / CELL + (W - 1) / 2)
          const gz = Math.round(p.z / CELL + (H - 1) / 2)
          const i = gz * W + gx
          painting.current = i >= 0 && i < W * H ? !walls.current.has(i) : true
          ;(e.target as Element).setPointerCapture(e.pointerId)
          paintCell(e)
        }}
        onPointerMove={(e) => {
          if (painting.current !== null) paintCell(e)
        }}
        onPointerUp={(e) => {
          painting.current = null
          ;(e.target as Element).releasePointerCapture?.(e.pointerId)
          if (controls) controls.enabled = true
        }}
      >
        <boxGeometry args={[CELL * 0.92, 0.06, CELL * 0.92]} />
        <meshStandardMaterial roughness={0.6} metalness={0.2} />
      </instancedMesh>

      <Html position={[0, 1.6, 0]} center style={{ pointerEvents: 'none' }}>
        <div
          ref={statsDiv}
          style={{
            color: '#e2e8f0', fontSize: 13, background: 'rgba(3,7,18,.75)', padding: '6px 14px',
            borderRadius: 8, whiteSpace: 'nowrap', border: '1px solid rgba(148,163,184,.25)',
          }}
        />
      </Html>
    </>
  )
}

const demo: DemoDefinition = {
  id: 'algorithm/astar',
  title: 'A* 寻路可视化',
  category: 'algorithm',
  tags: ['A*', '寻路', '启发式搜索', '网格', '画墙交互'],
  description: '经典 A* 网格寻路：搜索过程逐步可视（开放集青/关闭集蓝/路径橙），鼠标画墙实时改地图，支持对角移动与三种启发式。',
  docs: [
    'A* 核心：f(n) = g(n) + h(n)，每次从开放集取 f 最小节点扩展——h 可采纳则最优',
    '三种启发式对比：曼哈顿(4 方向最优)、欧几里得(任意角几何距离)、切比雪夫(8 方向)',
    '对角移动禁止"穿墙角"：要求两个正交相邻格都不是墙，否则路径会蹭墙',
    '画墙是 A* 最经典的交互：改完地图点「单步」可逐帧观察 f 值决策过程',
    '开放集用线性扫描取最小（教学可读性）；工程版应换二叉堆，O(log n)',
  ],
  difficulty: 3,
  params: {
    speed: { type: 'number', label: '搜索速度(步/秒)', min: 5, max: 200, step: 5, default: 60 },
    diagonal: { type: 'boolean', label: '允许对角移动', default: true },
    heuristic: { type: 'select', label: '启发式', options: ['曼哈顿', '欧几里得', '切比雪夫'], default: '切比雪夫' },
    run: { type: 'button', label: '开始 / 暂停' },
    step: { type: 'button', label: '单步执行' },
    maze: { type: 'button', label: '随机迷宫' },
    clear: { type: 'button', label: '清空搜索结果' },
    clearWalls: { type: 'button', label: '清空墙壁' },
  },
  camera: { position: [0, 6.5, 5.5] },
  scene: Scene,
}
export default demo
