import { Suspense } from 'react'
import { Link } from 'react-router'
import { Canvas } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { ArrowRight, Sparkles } from 'lucide-react'
import { allDemos, getDemo, CATEGORY_DOT } from '@/core/registry'
import { CATEGORY_META } from '@/core/types'
import fresnel from '@/demos/shader/Fresnel'

const FEATURED = ['transition/cloth-tear', 'transition/particle-dissolve', 'transition/box-flip', 'transition/glitch', 'particle/gpu-particles', 'physics/cloth']

function DemoCard({ id }: { id: string }) {
  const d = getDemo(id)!
  const meta = CATEGORY_META[d.category]
  return (
    <Link
      to={`/gallery/${d.id}`}
      className="group rounded-xl border border-white/10 bg-white/[0.03] p-4 transition hover:border-white/25 hover:bg-white/[0.06]"
    >
      <div className="flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 text-[11px] text-zinc-400">
          <span className={`h-1.5 w-1.5 rounded-full ${CATEGORY_DOT[d.category]}`} />
          {meta.title}
        </span>
        <span className="text-[11px] text-amber-400">{'★'.repeat(d.difficulty)}</span>
      </div>
      <div className="mt-2 font-medium text-zinc-100 group-hover:text-white">{d.title}</div>
      <p className="mt-1 line-clamp-2 text-xs leading-5 text-zinc-500">{d.description}</p>
    </Link>
  )
}

export default function Dashboard() {
  const HeroScene = fresnel.scene
  return (
    <div className="mx-auto max-w-6xl px-8 py-10">
      {/* Hero */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="flex flex-col justify-center">
          <div className="inline-flex items-center gap-2 text-xs text-cyan-400">
            <Sparkles size={13} /> WEB 3D VISUALIZATION LAB
          </div>
          <h1 className="mt-3 text-4xl font-bold leading-tight text-white">
            3D 可视化实验中心
          </h1>
          <p className="mt-3 max-w-md text-sm leading-6 text-zinc-400">
            可扩展的 Three.js 实验平台：Shader / 粒子 / 后期处理 / 物理 / 转场动画，
            所有 Demo 注册即得参数面板与性能 HUD。当前版本{' '}
            <span className="text-zinc-200">v0.15（数字人深化：VRM 形象 + 情感 SSML）</span>，已注册{' '}
            <span className="text-cyan-400">{allDemos.length} 个 Demo</span>。
          </p>
          <div className="mt-6 flex gap-3">
            <Link
              to="/gallery"
              className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-4 py-2 text-sm font-medium text-black transition hover:bg-cyan-400"
            >
              进入 Demo Gallery <ArrowRight size={15} />
            </Link>
            <Link
              to="/gallery/transition/box-flip"
              className="inline-flex items-center gap-2 rounded-lg border border-white/15 px-4 py-2 text-sm text-zinc-200 transition hover:bg-white/5"
            >
              招牌转场 Demo
            </Link>
          </div>
        </div>
        <div className="h-64 overflow-hidden rounded-xl border border-white/10 bg-[#05060a] lg:h-72">
          <Canvas dpr={[1, 2]} camera={{ position: [0, 0.6, 4], fov: 50 }}>
            <color attach="background" args={['#05060a']} />
            <Suspense fallback={null}>
              <HeroScene params={{ color: '#22d3ee', baseColor: '#0ea5e9', power: 3, intensity: 1.6 }} />
            </Suspense>
            <OrbitControls enableZoom={false} enablePan={false} />
          </Canvas>
        </div>
      </div>

      {/* 精选 */}
      <h2 className="mt-12 text-lg font-semibold text-white">精选 Demo</h2>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURED.map((id) => (
          <DemoCard key={id} id={id} />
        ))}
      </div>

      {/* 平台能力 */}
      <h2 className="mt-12 text-lg font-semibold text-white">平台模块</h2>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {[
          { name: 'Transition Studio', desc: '12 种开源转场 shader · 时间轴编排 · 逐帧确定性导出 1080p WebM', phase: 'v0.7 可用', to: '/studio' },
          { name: 'Scene Editor', desc: '拖放组装场景 · 场景树 · Gizmo · SceneDefinition 序列化', phase: 'v0.4 可用', to: '/editor' },
          { name: 'Shader Playground', desc: 'GLSL 热编译 · uniform 注释自动生成面板 · 可导出新 Demo', phase: 'v0.5 可用', to: '/shader-lab' },
          { name: 'Performance Lab', desc: '压测按钮组 · Instanced vs 普通 Mesh 对照实验', phase: 'v0.5 可用', to: '/performance' },
          { name: 'Asset Manager', desc: 'CC0 GLB 资产 · 3D 预览 · 一键加入编辑器', phase: 'v0.4 可用', to: '/assets' },
          { name: 'AI Agent', desc: '自然语言 → SceneDefinition → 自动搭建场景（编辑器内「AI 生成」面板）', phase: 'v0.6 规则版可用', to: '/editor' },
          { name: 'Demo Registry', desc: `${allDemos.length} 个 Demo 已注册 · 新增 Demo = 一个文件 + 一行注册`, phase: '已上线', to: '/gallery' },
        ].map((m) => (
          <Link
            key={m.name}
            to={m.to}
            className="rounded-xl border border-white/10 bg-white/[0.03] p-4 transition hover:border-white/25"
          >
            <div className="flex items-center justify-between">
              <span className="font-medium text-zinc-100">{m.name}</span>
              <span className="rounded-full border border-white/10 px-2 py-0.5 text-[10px] text-zinc-500">{m.phase}</span>
            </div>
            <p className="mt-1.5 text-xs leading-5 text-zinc-500">{m.desc}</p>
          </Link>
        ))}
      </div>
    </div>
  )
}
