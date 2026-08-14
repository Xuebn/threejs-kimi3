/**
 * 时间轴模型 — 纯函数，可单测
 * 结构：slide(hold) → transition → slide(hold) → transition → ...
 */

export interface SlideItem {
  id: string
  name: string
  /** 'sample:<key>' 或 'upload:<id>' */
  ref: string
}

export interface Keyframe {
  /** 归一化时间 0..1（转场段内） */
  t: number
  v: number
}

export type EasingId = 'linear' | 'easeIn' | 'easeOut' | 'easeInOut' | 'easeInCubic' | 'easeOutCubic' | 'easeInOutCubic' | 'easeOutBack'

export const EASINGS: Record<EasingId, { name: string; fn: (t: number) => number }> = {
  linear: { name: '线性', fn: (t) => t },
  easeIn: { name: '缓入', fn: (t) => t * t },
  easeOut: { name: '缓出', fn: (t) => 1 - (1 - t) * (1 - t) },
  easeInOut: { name: '缓入缓出', fn: (t) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t)) },
  easeInCubic: { name: '缓入³', fn: (t) => t * t * t },
  easeOutCubic: { name: '缓出³', fn: (t) => 1 - Math.pow(1 - t, 3) },
  easeInOutCubic: { name: '缓入缓出³', fn: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2) },
  easeOutBack: {
    name: '回弹',
    fn: (t) => {
      const c1 = 1.70158
      const c3 = c1 + 1
      return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2)
    },
  },
}

export interface TransitionItem {
  id: string
  type: string
  duration: number // 秒
  params: Record<string, number>
  /** 进度 easing，默认 linear */
  easing?: EasingId
  /** 参数关键帧：有则按关键帧插值，覆盖静态 params */
  keyframes?: Record<string, Keyframe[]>
}

export type Segment =
  | { kind: 'hold'; start: number; end: number; slideIndex: number }
  | { kind: 'transition'; start: number; end: number; fromIndex: number; toIndex: number; transition: TransitionItem }

export function computeSegments(slides: SlideItem[], transitions: TransitionItem[], holdDuration: number): Segment[] {
  const segs: Segment[] = []
  let t = 0
  for (let i = 0; i < slides.length; i++) {
    segs.push({ kind: 'hold', start: t, end: t + holdDuration, slideIndex: i })
    t += holdDuration
    if (i < transitions.length) {
      const tr = transitions[i]
      segs.push({ kind: 'transition', start: t, end: t + tr.duration, fromIndex: i, toIndex: i + 1, transition: tr })
      t += tr.duration
    }
  }
  return segs
}

export function totalDuration(segs: Segment[]): number {
  return segs.length ? segs[segs.length - 1].end : 0
}

export interface FrameSample {
  fromIndex: number
  toIndex: number
  transitionId: string
  progress: number
  params: Record<string, number>
  isHold: boolean
}

/** 给定全局时间，采样该帧应渲染的内容 */
export function sampleAt(segs: Segment[], time: number): FrameSample | null {
  if (!segs.length) return null
  const t = Math.min(Math.max(time, 0), totalDuration(segs) - 1e-6)
  for (const s of segs) {
    if (t >= s.start && t < s.end) {
      if (s.kind === 'hold') {
        return { fromIndex: s.slideIndex, toIndex: s.slideIndex, transitionId: 'fade', progress: 0, params: {}, isHold: true }
      }
      const raw = (t - s.start) / Math.max(s.end - s.start, 1e-6)
      const { easedProgress, params } = evalTransitionFrame(s.transition, raw)
      return {
        fromIndex: s.fromIndex,
        toIndex: s.toIndex,
        transitionId: s.transition.type,
        progress: easedProgress,
        params,
        isHold: false,
      }
    }
  }
  const last = segs[segs.length - 1]
  const idx = last.kind === 'hold' ? last.slideIndex : last.toIndex
  return { fromIndex: idx, toIndex: idx, transitionId: 'fade', progress: 0, params: {}, isHold: true }
}

/** 对转场进度应用 easing */
export function applyEasing(progress: number, easing?: EasingId): number {
  const fn = EASINGS[easing ?? 'linear']?.fn ?? EASINGS.linear.fn
  return Math.min(Math.max(fn(Math.min(Math.max(progress, 0), 1)), -0.5), 1.5)
}

/** 关键帧线性插值（段内 smoothstep 平滑）；frames 需按 t 升序 */
export function evalKeyframes(frames: Keyframe[], t: number): number {
  if (!frames.length) return 0
  if (t <= frames[0].t) return frames[0].v
  if (t >= frames[frames.length - 1].t) return frames[frames.length - 1].v
  for (let i = 0; i < frames.length - 1; i++) {
    const a = frames[i]
    const b = frames[i + 1]
    if (t >= a.t && t <= b.t) {
      const span = Math.max(b.t - a.t, 1e-6)
      const x = (t - a.t) / span
      return a.v + (b.v - a.v) * (x * x * (3 - 2 * x)) // smoothstep 段内平滑
    }
  }
  return frames[frames.length - 1].v
}

/**
 * 求某一帧的最终渲染参数：
 * - easedProgress = easing(rawProgress)，作为 shader uProgress
 * - 每个参数：有关键帧则按【原始进度】插值（关键帧跟随时间轴而非 easing 后曲线）
 */
export function evalTransitionFrame(
  transition: TransitionItem,
  rawProgress: number,
): { easedProgress: number; params: Record<string, number> } {
  const params: Record<string, number> = { ...transition.params }
  if (transition.keyframes) {
    for (const [key, frames] of Object.entries(transition.keyframes)) {
      if (frames.length) params[key] = evalKeyframes(frames, rawProgress)
    }
  }
  return { easedProgress: applyEasing(rawProgress, transition.easing), params }
}

export function uid(): string {
  return Math.random().toString(36).slice(2, 9)
}

export function formatTime(s: number): string {
  const m = Math.floor(s / 60)
  const sec = s - m * 60
  return `${m}:${sec.toFixed(1).padStart(4, '0')}`
}
