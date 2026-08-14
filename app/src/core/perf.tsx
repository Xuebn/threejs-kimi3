import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { usePerfStore } from './store'

/** 挂在 Canvas 内：每帧累计，500ms 节流写入 store（不触发每帧 React 渲染） */
export function PerfCollector() {
  const set = usePerfStore((s) => s.set)
  const acc = useRef({ frames: 0, last: 0 })

  useFrame(({ gl }) => {
    const now = performance.now()
    const a = acc.current
    if (a.last === 0) a.last = now
    a.frames++
    const elapsed = now - a.last
    if (elapsed >= 500) {
      const fps = (a.frames * 1000) / elapsed
      const info = gl.info
      const mem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory
      set({
        fps: Math.round(fps),
        ms: Math.round((elapsed / a.frames) * 10) / 10,
        calls: info.render.calls,
        triangles: info.render.triangles,
        geometries: info.memory.geometries,
        textures: info.memory.textures,
        memoryMB: mem ? Math.round(mem.usedJSHeapSize / 1048576) : 0,
      })
      a.frames = 0
      a.last = now
    }
  })
  return null
}

function fmtTris(n: number) {
  if (n >= 1e6) return (n / 1e6).toFixed(1) + 'M'
  if (n >= 1e3) return (n / 1e3).toFixed(0) + 'K'
  return String(n)
}

/** 常驻性能 HUD（覆盖在画布上，读 store） */
export function PerfHUD() {
  const { fps, ms, calls, triangles, geometries, textures, memoryMB } = usePerfStore()
  const fpsColor = fps >= 55 ? 'text-emerald-400' : fps >= 30 ? 'text-amber-400' : 'text-rose-400'
  return (
    <div className="pointer-events-none absolute left-3 bottom-3 z-10 rounded-lg border border-white/10 bg-black/60 px-3 py-2 font-mono text-[11px] leading-5 text-zinc-300 backdrop-blur-sm">
      <div className="flex items-baseline gap-2">
        <span className={`text-xl font-bold ${fpsColor}`}>{fps}</span>
        <span className="text-zinc-500">FPS · {ms}ms</span>
      </div>
      <div className="mt-1 grid grid-cols-2 gap-x-4">
        <span className="text-zinc-500">DrawCalls</span>
        <span className="text-right">{calls}</span>
        <span className="text-zinc-500">Triangles</span>
        <span className="text-right">{fmtTris(triangles)}</span>
        <span className="text-zinc-500">Geo / Tex</span>
        <span className="text-right">
          {geometries} / {textures}
        </span>
        {memoryMB > 0 && (
          <>
            <span className="text-zinc-500">JS Heap</span>
            <span className="text-right">{memoryMB}MB</span>
          </>
        )}
      </div>
    </div>
  )
}
