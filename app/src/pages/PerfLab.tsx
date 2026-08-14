import { Suspense, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { EffectComposer, Bloom } from '@react-three/postprocessing'
import * as THREE from 'three'
import { PerfCollector, PerfHUD } from '@/core/perf'

const dummy = new THREE.Object3D()

/** InstancedMesh：N 个盒子 = 1 次 DrawCall */
function WaveBoxes({ count, castShadow }: { count: number; castShadow: boolean }) {
  const mesh = useRef<THREE.InstancedMesh>(null!)
  const grid = Math.ceil(Math.sqrt(count))

  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    const half = (grid - 1) / 2
    for (let i = 0; i < count; i++) {
      const x = (i % grid) - half
      const z = Math.floor(i / grid) - half
      const d = Math.sqrt(x * x + z * z)
      dummy.position.set(x, Math.sin(d * 0.5 - t * 2) * 0.8, z)
      dummy.updateMatrix()
      mesh.current.setMatrixAt(i, dummy.matrix)
    }
    mesh.current.instanceMatrix.needsUpdate = true
  })

  return (
    <instancedMesh key={count} ref={mesh} args={[undefined, undefined, count]} frustumCulled={false} castShadow={castShadow}>
      <boxGeometry args={[0.5, 0.5, 0.5]} />
      <meshStandardMaterial color="#38bdf8" roughness={0.4} />
    </instancedMesh>
  )
}

/** 普通 Mesh：N 个盒子 = N 次 DrawCall（对照组） */
function NaiveBoxes({ count }: { count: number }) {
  const refs = useRef<Array<THREE.Mesh | null>>([])
  const grid = Math.ceil(Math.sqrt(count))
  const shared = useMemo(
    () => ({
      geo: new THREE.BoxGeometry(0.5, 0.5, 0.5),
      mat: new THREE.MeshStandardMaterial({ color: '#f472b6', roughness: 0.4 }),
    }),
    [],
  )

  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    const half = (grid - 1) / 2
    for (let i = 0; i < count; i++) {
      const m = refs.current[i]
      if (!m) continue
      const x = (i % grid) - half
      const z = Math.floor(i / grid) - half
      const d = Math.sqrt(x * x + z * z)
      m.position.y = Math.sin(d * 0.5 - t * 2) * 0.8
    }
  })

  return (
    <group>
      {Array.from({ length: count }, (_, i) => {
        const x = (i % grid) - (grid - 1) / 2
        const z = Math.floor(i / grid) - (grid - 1) / 2
        return (
          <mesh key={i} ref={(el) => (refs.current[i] = el)} geometry={shared.geo} material={shared.mat} position={[x, 0, z]} />
        )
      })}
    </group>
  )
}

function ParticleStorm({ count }: { count: number }) {
  const positions = useMemo(() => {
    const arr = new Float32Array(count * 3)
    for (let i = 0; i < count * 3; i++) arr[i] = (Math.random() - 0.5) * 30
    return arr
  }, [count])
  return (
    <points key={count}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial size={0.05} color="#e879f9" transparent opacity={0.7} blending={THREE.AdditiveBlending} depthWrite={false} />
    </points>
  )
}

export default function PerfLab() {
  const [count, setCount] = useState(3000)
  const [mode, setMode] = useState<'instanced' | 'naive'>('instanced')
  const [bloomOn, setBloomOn] = useState(false)
  const [shadowsOn, setShadowsOn] = useState(false)
  const [particleCount, setParticleCount] = useState(0)

  const btn =
    'rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-zinc-200 transition hover:bg-white/10 hover:text-white'

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#05060a]">
      <Canvas
        key={String(shadowsOn)}
        dpr={[1, 2]}
        shadows={shadowsOn}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
        camera={{ position: [10, 9, 14], fov: 50 }}
      >
        <color attach="background" args={['#05060a']} />
        <ambientLight intensity={0.45} />
        <directionalLight position={[8, 14, 6]} intensity={1.3} castShadow={shadowsOn} shadow-mapSize={[1024, 1024]} />
        <Suspense fallback={null}>
          {mode === 'instanced' ? (
            <WaveBoxes key={`i-${count}`} count={count} castShadow={shadowsOn} />
          ) : (
            <NaiveBoxes key={`n-${count}`} count={count} />
          )}
          {particleCount > 0 && <ParticleStorm count={particleCount} />}
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -2.2, 0]} receiveShadow={shadowsOn}>
            <planeGeometry args={[60, 60]} />
            <meshStandardMaterial color="#0b0e14" roughness={0.9} />
          </mesh>
          {bloomOn && (
            <EffectComposer>
              <Bloom mipmapBlur intensity={1.2} luminanceThreshold={0.2} />
            </EffectComposer>
          )}
        </Suspense>
        <OrbitControls makeDefault enableDamping />
        <PerfCollector />
      </Canvas>

      {/* 左：压测 */}
      <div className="absolute left-4 top-4 z-10 w-64 rounded-xl border border-white/10 bg-black/55 p-4 backdrop-blur-md">
        <h1 className="text-base font-semibold text-white">Performance Lab</h1>
        <p className="mt-1 text-[11px] leading-4 text-zinc-500">逐项叠加负载，观察左下角指标变化。</p>
        <div className="mt-3 space-y-2">
          <div className="text-[10px] uppercase tracking-wider text-zinc-500">几何负载</div>
          <div className="flex flex-wrap gap-1.5">
            <button className={btn} onClick={() => setCount((c) => Math.min(20000, c + 1000))}>+1000</button>
            <button className={btn} onClick={() => setCount((c) => Math.min(20000, c + 10000))}>+10000</button>
            <button className={btn} onClick={() => setCount(1000)}>重置</button>
          </div>
          <div className="pt-1 text-[10px] uppercase tracking-wider text-zinc-500">粒子</div>
          <div className="flex flex-wrap gap-1.5">
            <button className={btn} onClick={() => setParticleCount((c) => Math.min(200000, c + 50000))}>+5 万</button>
            <button className={btn} onClick={() => setParticleCount(0)}>清空</button>
          </div>
          <div className="pt-1 text-[10px] uppercase tracking-wider text-zinc-500">渲染特性</div>
          <div className="flex flex-wrap gap-1.5">
            <button className={`${btn} ${bloomOn ? 'border-amber-400/40 text-amber-300' : ''}`} onClick={() => setBloomOn((v) => !v)}>
              Bloom {bloomOn ? 'ON' : 'OFF'}
            </button>
            <button className={`${btn} ${shadowsOn ? 'border-amber-400/40 text-amber-300' : ''}`} onClick={() => setShadowsOn((v) => !v)}>
              Shadows {shadowsOn ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>
      </div>

      {/* 右：对照实验 */}
      <div className="absolute right-4 top-4 z-10 w-72 rounded-xl border border-white/10 bg-black/55 p-4 backdrop-blur-md">
        <div className="text-[10px] uppercase tracking-wider text-cyan-400">对照实验</div>
        <div className="mt-1 text-sm font-semibold text-white">InstancedMesh vs 普通 Mesh</div>
        <div className="mt-3 flex gap-1.5">
          <button
            className={`${btn} flex-1 ${mode === 'instanced' ? 'border-cyan-400/50 text-cyan-300' : ''}`}
            onClick={() => setMode('instanced')}
          >
            Instanced
          </button>
          <button
            className={`${btn} flex-1 ${mode === 'naive' ? 'border-rose-400/50 text-rose-300' : ''}`}
            onClick={() => {
              setMode('naive')
              setCount((c) => Math.min(c, 3000))
            }}
          >
            普通 Mesh
          </button>
        </div>
        <div className="mt-2 flex gap-1.5">
          {[500, 1000, 3000].map((n) => (
            <button key={n} className={`${btn} flex-1 ${count === n ? 'border-white/30 text-white' : ''}`} onClick={() => setCount(n)}>
              {n}
            </button>
          ))}
        </div>
        <div className="mt-3 space-y-1.5 border-t border-white/10 pt-2 text-[11px] leading-4 text-zinc-500">
          <div>
            当前：<span className="text-zinc-200">{count.toLocaleString()}</span> 盒子 ·{' '}
            <span className={mode === 'instanced' ? 'text-cyan-300' : 'text-rose-300'}>
              {mode === 'instanced' ? 'InstancedMesh' : '普通 Mesh'}
            </span>
          </div>
          <div>
            预期 DrawCalls：<span className="text-zinc-200">{mode === 'instanced' ? '≈3（含地面）' : `≈${(count + 3).toLocaleString()}`}</span>
          </div>
          <div className="pt-1 text-zinc-600">
            结论：3000 个普通 Mesh 的 DrawCall 数即可拖垮中端设备；InstancedMesh 到 2 万仍是 1 次 DrawCall。
          </div>
        </div>
      </div>

      <PerfHUD />
    </div>
  )
}
