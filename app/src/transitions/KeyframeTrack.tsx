import { useRef } from 'react'
import type { Keyframe } from './timeline'

/**
 * 关键帧轨道 — 单参数的时间-值关键帧编辑
 * 点击空白：在该处打关键帧（取当前滑杆值）
 * 拖动圆点：移动时间；双击圆点：删除
 */
export function KeyframeTrack({
  frames,
  playhead,
  currentValue,
  onChange,
  onDisable,
}: {
  frames: Keyframe[]
  playhead: number // 0..1
  currentValue: number
  onChange: (frames: Keyframe[]) => void
  onDisable: () => void
}) {
  const trackRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<number | null>(null)

  const tOf = (clientX: number): number => {
    const rect = trackRef.current!.getBoundingClientRect()
    return Math.min(Math.max((clientX - rect.left) / rect.width, 0), 1)
  }

  const sorted = [...frames].sort((a, b) => a.t - b.t)

  const onPointerDown = (e: React.PointerEvent) => {
    const t = tOf(e.clientX)
    // 命中检测：8% 宽度内的最近点
    let hit = -1
    let best = 0.08
    sorted.forEach((f, i) => {
      const d = Math.abs(f.t - t)
      if (d < best) {
        best = d
        hit = i
      }
    })
    if (hit >= 0) {
      dragRef.current = hit
      ;(e.target as HTMLElement).setPointerCapture(e.pointerId)
    } else {
      const next = [...sorted, { t, v: currentValue }].sort((a, b) => a.t - b.t)
      onChange(next)
      dragRef.current = next.findIndex((f) => f.t === t)
      ;(e.target as HTMLElement).setPointerCapture(e.pointerId)
    }
  }

  const onPointerMove = (e: React.PointerEvent) => {
    if (dragRef.current === null) return
    const t = tOf(e.clientX)
    const next = sorted.map((f, i) => (i === dragRef.current ? { ...f, t } : f)).sort((a, b) => a.t - b.t)
    dragRef.current = next.findIndex((f, i) => f.t === t && Math.abs((sorted[i]?.v ?? f.v) - f.v) < 1e-9)
    onChange(next)
  }

  const onPointerUp = () => {
    dragRef.current = null
  }

  const onDoubleClick = (e: React.MouseEvent) => {
    const t = tOf(e.clientX)
    let hit = -1
    let best = 0.08
    sorted.forEach((f, i) => {
      const d = Math.abs(f.t - t)
      if (d < best) {
        best = d
        hit = i
      }
    })
    if (hit < 0) return
    const next = sorted.filter((_, i) => i !== hit)
    if (next.length === 0) onDisable()
    else onChange(next)
  }

  return (
    <div
      ref={trackRef}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onDoubleClick={onDoubleClick}
      className="relative h-5 cursor-crosshair rounded border border-cyan-500/25 bg-cyan-500/5"
      title="点击打关键帧 · 拖动移动 · 双击删除"
    >
      {/* 播放头 */}
      <div className="absolute inset-y-0 w-px bg-white/50" style={{ left: `${playhead * 100}%` }} />
      {sorted.map((f, i) => (
        <div
          key={i}
          className="absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rotate-45 rounded-[2px] bg-cyan-400 shadow hover:bg-cyan-300"
          style={{ left: `${f.t * 100}%` }}
          title={`t=${f.t.toFixed(2)} v=${f.v.toFixed(2)}`}
        />
      ))}
    </div>
  )
}
