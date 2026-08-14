import { useEffect, useRef } from 'react'
import { TRANSITIONS, defaultParams } from './shaders'
import { TransitionEngine } from './engine'
import { SAMPLE_SLIDES, renderSlideCanvas } from './slides'

const TW = 192
const TH = 108

/**
 * 转场类型选择网格 — 每格实时循环播放该转场的微缩动画
 * 共享一个离屏引擎顺序渲染 12 格，再 drawImage 到各 canvas（~15fps）
 */
export function TransitionTypeGrid({
  selected,
  onSelect,
}: {
  selected: string
  onSelect: (id: string) => void
}) {
  const canvasRefs = useRef<(HTMLCanvasElement | null)[]>([])

  useEffect(() => {
    const off = document.createElement('canvas')
    off.width = TW
    off.height = TH
    const engine = new TransitionEngine(off)
    engine.setSize(TW, TH)
    const ca = renderSlideCanvas(SAMPLE_SLIDES[0], TW, TH)
    const cb = renderSlideCanvas(SAMPLE_SLIDES[1], TW, TH)
    const ta = engine.textureFrom(ca, 'thumb:a')
    const tb = engine.textureFrom(cb, 'thumb:b')

    let raf = 0
    let last = 0
    const loop = (ts: number) => {
      raf = requestAnimationFrame(loop)
      if (ts - last < 66) return
      last = ts
      // 2.4s 一个循环：首尾各停留 15%，中段播放转场
      const p = (ts % 2400) / 2400
      const eased = p < 0.15 ? 0 : p > 0.85 ? 1 : (p - 0.15) / 0.7
      for (let i = 0; i < TRANSITIONS.length; i++) {
        const cv = canvasRefs.current[i]
        if (!cv) continue
        const t = TRANSITIONS[i]
        engine.renderFrame(ta, tb, t.id, eased, defaultParams(t))
        cv.getContext('2d')?.drawImage(off, 0, 0, cv.width, cv.height)
      }
    }
    raf = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(raf)
      engine.dispose()
    }
  }, [])

  return (
    <div className="grid grid-cols-3 gap-1">
      {TRANSITIONS.map((t, i) => (
        <button
          key={t.id}
          onClick={() => onSelect(t.id)}
          className={`group relative overflow-hidden rounded-md border transition ${
            selected === t.id ? 'border-cyan-500/70 ring-1 ring-cyan-500/40' : 'border-white/10 hover:border-white/30'
          }`}
          title={t.name}
        >
          <canvas
            ref={(el) => {
              canvasRefs.current[i] = el
            }}
            width={TW}
            height={TH}
            className="block aspect-video w-full"
          />
          <span
            className={`absolute inset-x-0 bottom-0 bg-black/65 py-0.5 text-center text-[9px] ${
              selected === t.id ? 'text-cyan-300' : 'text-zinc-300'
            }`}
          >
            {t.name}
          </span>
        </button>
      ))}
    </div>
  )
}
