import { Suspense, useMemo, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router'
import { Canvas } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { WebGPURenderer } from 'three/webgpu'
import { useControls } from 'leva'
import { ArrowLeft, BookOpen, X } from 'lucide-react'
import { getDemo } from '@/core/registry'
import { CATEGORY_META, type DemoParams } from '@/core/types'
import { toLevaSchema } from '@/core/params'
import { PerfCollector, PerfHUD } from '@/core/perf'

export default function DemoPage() {
  const params = useParams()
  const id = params['*']
  const demo = getDemo(id)
  const [resetToken, setResetToken] = useState(0)
  const [buttonTokens, setButtonTokens] = useState<Record<string, number>>({})
  const [showDocs, setShowDocs] = useState(true)

  // schema 只依赖 demo 本身；按钮按 key 分发独立 token（__<key>），key 为 reset 时兼容旧的 __reset 重挂载
  const schema = useMemo(
    () =>
      demo
        ? toLevaSchema(demo.params, (key) => {
            if (key === 'reset') setResetToken((s) => s + 1)
            setButtonTokens((s) => ({ ...s, [key]: (s[key] ?? 0) + 1 }))
          })
        : {},
    [demo],
  )
  // eslint-disable-next-line react-hooks/rules-of-hooks
  const values = useControls(schema as Record<string, never>, [schema]) as unknown as DemoParams

  if (!demo) return <Navigate to="/gallery" replace />

  const Scene = demo.scene
  const sceneParams: DemoParams = { ...values, __reset: resetToken }
  for (const [k, v] of Object.entries(buttonTokens)) sceneParams[`__${k}`] = v
  const cat = CATEGORY_META[demo.category]

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#05060a]">
      <Canvas
        key={demo.id}
        dpr={[1, 2]}
        shadows
        gl={
          demo.renderer === 'webgpu'
            ? // WebGPURenderer：无 WebGPU 环境时 forceWebGL 回退 WebGL2 后端（TSL 双端编译）
              // 注意：R3F 的 gl 工厂收到的是 defaultProps 对象（含 canvas），不是 canvas 本身
              (async (props: { canvas: HTMLCanvasElement }) => {
                const renderer = new WebGPURenderer({
                  ...props,
                  forceWebGL: !('gpu' in navigator),
                })
                await renderer.init()
                return renderer
              }) as never
            : { antialias: true, powerPreference: 'high-performance' }
        }
        camera={{ position: demo.camera?.position ?? [3, 3, 5], fov: demo.camera?.fov ?? 50 }}
      >
        <color attach="background" args={['#05060a']} />
        <Suspense fallback={null}>
          <Scene params={sceneParams} />
        </Suspense>
        <OrbitControls makeDefault enableDamping dampingFactor={0.08} />
        <PerfCollector />
      </Canvas>

      {/* 顶部信息栏 */}
      <div className="absolute left-4 top-4 z-10 max-w-md">
        <Link
          to="/gallery"
          className="mb-2 inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-black/50 px-2.5 py-1 text-xs text-zinc-300 backdrop-blur-sm transition hover:bg-black/70 hover:text-white"
        >
          <ArrowLeft size={13} /> Gallery
        </Link>
        <div className="rounded-xl border border-white/10 bg-black/55 p-4 backdrop-blur-md">
          <div className="flex items-center gap-2">
            <h1 className="text-lg font-semibold text-white">{demo.title}</h1>
            <span className="rounded-full border border-white/15 px-2 py-0.5 text-[10px] text-zinc-400">
              {cat.title}
            </span>
            <span className="text-[11px] text-amber-400">{'★'.repeat(demo.difficulty)}</span>
          </div>
          <p className="mt-1.5 text-xs leading-5 text-zinc-400">{demo.description}</p>
          <button
            onClick={() => setShowDocs((v) => !v)}
            className="mt-2 inline-flex items-center gap-1 text-[11px] text-cyan-400 hover:text-cyan-300"
          >
            <BookOpen size={12} /> {showDocs ? '收起技术要点' : '展开技术要点'}
          </button>
          {showDocs && (
            <ul className="mt-2 space-y-1.5 border-t border-white/10 pt-2">
              {demo.docs.map((d, i) => (
                <li key={i} className="flex gap-1.5 text-[11px] leading-4 text-zinc-400">
                  <span className="mt-0.5 h-1 w-1 shrink-0 rounded-full bg-cyan-400/70" />
                  {d}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* 关闭文档的浮动按钮占位（保持布局简单） */}
      <div className="absolute right-4 top-4 z-10 hidden">
        <X size={14} />
      </div>

      <PerfHUD />
    </div>
  )
}
