import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import { SpriteNodeMaterial, StorageInstancedBufferAttribute } from 'three/webgpu'
import {
  Fn, If, instanceIndex, storage, uniform, vec3, float, hash,
  length, normalize, mix, color, deltaTime, smoothstep, dot, uint, sin, cos,
} from 'three/tsl'
import type { DemoDefinition, DemoSceneProps } from '@/core/types'
import { BackendBadge, useBackendKind } from '@/webgpu/backend'

const COUNTS: Record<string, number> = { '10 万': 100_000, '30 万': 300_000, '100 万': 1_000_000 }

type ComputeRenderer = THREE.WebGLRenderer & { compute(node: unknown): void }

interface SimProps {
  attractor: React.RefObject<THREE.Vector3>
  mode: string
  strength: number
  damping: number
}

/* ---------------- WebGPU compute 路径：百万粒子全在显存 ---------------- */
function GpuParticles({ count, sim }: { count: number; sim: SimProps }) {
  const gl = useThree((s) => s.gl) as unknown as ComputeRenderer

  const sys = useMemo(() => {
    // storage buffer：粒子位置/速度全程驻留显存，CPU 零回读
    const positionBuffer = storage(new StorageInstancedBufferAttribute(new Float32Array(count * 3), 3), 'vec3', count)
    const velocityBuffer = storage(new StorageInstancedBufferAttribute(new Float32Array(count * 3), 3), 'vec3', count)

    // 初始化 kernel：hash 伪随机球内分布（连初始数据都在 GPU 生成）
    const computeInit = Fn(() => {
      const pos = positionBuffer.element(instanceIndex)
      const vel = velocityBuffer.element(instanceIndex)
      const u = hash(instanceIndex)
      const v = hash(instanceIndex.add(uint(1013)))
      const w = hash(instanceIndex.add(uint(2027)))
      const theta = u.mul(Math.PI * 2)
      const phi = v.mul(Math.PI)
      const r = w.pow(1 / 3).mul(2.6)
      pos.assign(
        vec3(
          r.mul(sin(phi)).mul(cos(theta)),
          r.mul(cos(phi)),
          r.mul(sin(phi)).mul(sin(theta)),
        ),
      )
      vel.assign(vec3(0, 0, 0))
    })().compute(count)

    // 每帧 kernel：引力/斥力 + 阻尼 + 边界反弹
    const uAttractor = uniform(new THREE.Vector3())
    const uMode = uniform(1)
    const uStrength = uniform(3)
    const uDamping = uniform(0.985)
    const computeUpdate = Fn(() => {
      const pos = positionBuffer.element(instanceIndex)
      const vel = velocityBuffer.element(instanceIndex)
      const dt = deltaTime.min(0.033)
      const toC = uAttractor.sub(pos)
      const dist = length(toC).max(0.25)
      const acc = normalize(toC).mul(uMode.mul(uStrength).div(dist.mul(dist)))
      vel.addAssign(acc.mul(dt))
      vel.mulAssign(uDamping)
      pos.addAssign(vel.mul(dt))
      const R = float(3.4)
      If(length(pos).greaterThan(R), () => {
        const n = normalize(pos)
        pos.assign(n.mul(R))
        // 沿法线反射并衰减
        vel.assign(vel.sub(n.mul(dot(vel, n).mul(1.7))))
      })
    })().compute(count)

    // 渲染：Points + SpriteNodeMaterial，顶点阶段直接读同一 storage buffer
    const geom = new THREE.BufferGeometry()
    geom.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3))
    const mat = new SpriteNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
    mat.positionNode = positionBuffer.element(instanceIndex)
    mat.scaleNode = float(0.02)
    const speed = length(velocityBuffer.element(instanceIndex))
    mat.colorNode = mix(color('#38bdf8'), color('#f472b6'), smoothstep(0.4, 4, speed))

    const points = new THREE.Points(geom, mat)
    points.frustumCulled = false
    return { positionBuffer, velocityBuffer, computeInit, computeUpdate, uAttractor, uMode, uStrength, uDamping, geom, mat, points }
  }, [count])

  useEffect(() => {
    gl.compute(sys.computeInit)
    return () => {
      sys.geom.dispose()
      sys.mat.dispose()
      sys.positionBuffer.value.dispose()
      sys.velocityBuffer.value.dispose()
    }
  }, [gl, sys])

  useFrame(() => {
    sys.uAttractor.value.copy(sim.attractor.current)
    sys.uMode.value = sim.mode === '排斥' ? -1 : 1
    sys.uStrength.value = sim.strength
    sys.uDamping.value = sim.damping
    gl.compute(sys.computeUpdate)
  })

  return <primitive object={sys.points} />
}

/* ---------------- CPU 回退路径：1.5 万粒子（直观呈现算力差距） ---------------- */
const CPU_N = 15_000

function CpuParticles({ sim }: { sim: SimProps }) {
  const ref = useRef<THREE.Points>(null!)
  const data = useMemo(() => {
    const pos = new Float32Array(CPU_N * 3)
    const vel = new Float32Array(CPU_N * 3)
    const v = new THREE.Vector3()
    for (let i = 0; i < CPU_N; i++) {
      v.randomDirection().multiplyScalar(Math.cbrt(Math.random()) * 2.6)
      pos[i * 3] = v.x
      pos[i * 3 + 1] = v.y
      pos[i * 3 + 2] = v.z
    }
    return { pos, vel }
  }, [])

  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.033)
    const a = sim.attractor.current
    const m = sim.mode === '排斥' ? -1 : 1
    const { pos, vel } = data
    for (let i = 0; i < CPU_N; i++) {
      const ix = i * 3
      const dx = a.x - pos[ix]
      const dy = a.y - pos[ix + 1]
      const dz = a.z - pos[ix + 2]
      const dist = Math.max(Math.hypot(dx, dy, dz), 0.25)
      const f = (m * sim.strength) / (dist * dist)
      vel[ix] = (vel[ix] + (dx / dist) * f * dt) * sim.damping
      vel[ix + 1] = (vel[ix + 1] + (dy / dist) * f * dt) * sim.damping
      vel[ix + 2] = (vel[ix + 2] + (dz / dist) * f * dt) * sim.damping
      pos[ix] += vel[ix] * dt
      pos[ix + 1] += vel[ix + 1] * dt
      pos[ix + 2] += vel[ix + 2] * dt
      const d2 = Math.hypot(pos[ix], pos[ix + 1], pos[ix + 2])
      if (d2 > 3.4) {
        const s = 3.4 / d2
        pos[ix] *= s
        pos[ix + 1] *= s
        pos[ix + 2] *= s
      }
    }
    ref.current.geometry.attributes.position.needsUpdate = true
  })

  return (
    <>
      <points ref={ref} frustumCulled={false}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[data.pos, 3]} />
        </bufferGeometry>
        <pointsMaterial size={0.02} color="#38bdf8" transparent blending={THREE.AdditiveBlending} depthWrite={false} sizeAttenuation />
      </points>
      <Html position={[0, -3.4, 0]} center style={{ pointerEvents: 'none' }}>
        <div
          style={{
            color: '#fcd34d', fontSize: 12, background: 'rgba(3,7,18,.8)', padding: '5px 12px',
            borderRadius: 8, whiteSpace: 'nowrap', border: '1px solid rgba(252,211,77,.3)',
          }}
        >
          无 WebGPU → CPU 回退模拟（1.5 万粒子）｜ 换支持 WebGPU 的浏览器体验 100 万
        </div>
      </Html>
    </>
  )
}

/* ---------------- 场景 ---------------- */
function Scene({ params }: DemoSceneProps) {
  const kind = useBackendKind()
  const attractor = useRef(new THREE.Vector3(0, 0, 0))
  const markerRef = useRef<THREE.Mesh>(null!)
  const sim: SimProps = {
    attractor,
    mode: params.mode as string,
    strength: params.strength as number,
    damping: params.damping as number,
  }
  const count = COUNTS[params.count as string] ?? 300_000

  useFrame(() => {
    markerRef.current.position.copy(attractor.current)
  })

  return (
    <>
      <BackendBadge position={[0, 3.6, 0]} />
      {/* 隐形拾取平面：指针即引力中心 */}
      <mesh onPointerMove={(e) => attractor.current.copy(e.point)} visible={false}>
        <planeGeometry args={[60, 60]} />
      </mesh>
      {/* 吸引子标记 */}
      <mesh ref={markerRef}>
        <sphereGeometry args={[0.06, 16, 16]} />
        <meshBasicMaterial color="#f8fafc" />
      </mesh>
      {kind === 'webgpu' ? (
        <GpuParticles key={count} count={count} sim={sim} />
      ) : (
        <CpuParticles sim={sim} />
      )}
    </>
  )
}

const demo: DemoDefinition = {
  id: 'webgpu/compute-particles',
  title: 'WebGPU Compute 百万粒子',
  category: 'webgpu',
  renderer: 'webgpu',
  tags: ['WebGPU', 'TSL', 'Compute Shader', 'Storage Buffer', '百万粒子'],
  description: 'TSL compute shader 驱动 10万~100万 粒子：状态全程驻留显存、零 CPU 回读；无 WebGPU 环境自动回退 CPU 模拟（1.5 万），直观呈现算力代差。',
  docs: [
    'TSL（Three Shading Language）：一份 JS 节点代码，编译期生成 WGSL（WebGPU）或 GLSL（WebGL2）双端产物',
    'compute 是 WebGPU 独有能力：StorageInstancedBufferAttribute 让粒子位置/速度永不回读 CPU——这是与 FBO ping-pong（纹理编码状态）的本质区别',
    'instanceIndex 同时用于 compute 写入与顶点读取：同一块 storage buffer 连接模拟与渲染，零拷贝',
    '回退策略分层：navigator.gpu 缺失 → forceWebGL 回退渲染；compute 不可用 → CPU 模拟降级，保证任何环境可探索',
    '对比 particle/gpu-particles（FBO，10 万）：同场景切换粒子数，PerfHUD 直接看两个时代的差距',
  ],
  difficulty: 3,
  params: {
    count: { type: 'select', label: '粒子数量（WebGPU）', options: ['10 万', '30 万', '100 万'], default: '30 万' },
    mode: { type: 'select', label: '力场模式', options: ['吸引', '排斥'], default: '吸引' },
    strength: { type: 'number', label: '力场强度', min: 0.5, max: 8, step: 0.1, default: 3 },
    damping: { type: 'number', label: '阻尼', min: 0.9, max: 0.999, step: 0.001, default: 0.985 },
  },
  camera: { position: [0, 0, 7] },
  scene: Scene,
}
export default demo
