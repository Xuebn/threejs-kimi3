import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Play, Pause, Plus, Trash2, ArrowLeft, ArrowRight, Upload, Film, Download, Repeat, Diamond,
} from 'lucide-react'
import { TransitionEngine } from '@/transitions/engine'
import { TRANSITIONS, getTransition, defaultParams } from '@/transitions/shaders'
import { TransitionTypeGrid } from '@/transitions/TypeGrid'
import { exportWebm as runExport, supportsWebCodecs } from '@/transitions/exporter'
import { SAMPLE_SLIDES, renderSlideCanvas } from '@/transitions/slides'
import {
  computeSegments, totalDuration, sampleAt, uid, formatTime,
  EASINGS, evalKeyframes,
  type SlideItem, type TransitionItem, type FrameSample, type EasingId,
} from '@/transitions/timeline'
import { KeyframeTrack } from '@/transitions/KeyframeTrack'

const PREVIEW_W = 960
const PREVIEW_H = 540

/** 上传图片注册表（ref → HTMLImageElement + 缩略图） */
const uploadRegistry = new Map<string, { img: HTMLImageElement; thumb: string }>()

function makeSlide(ref: string, name: string): SlideItem {
  return { id: uid(), name, ref }
}
function makeTransition(type = 'fade'): TransitionItem {
  return { id: uid(), type, duration: 1.2, params: defaultParams(getTransition(type)) }
}

export default function TransitionStudio() {
  const [slides, setSlides] = useState<SlideItem[]>(() => [
    makeSlide('sample:aurora', '极光'),
    makeSlide('sample:sunset', '落日'),
    makeSlide('sample:violet', '紫夜'),
  ])
  const [transitions, setTransitions] = useState<TransitionItem[]>(() => [makeTransition('burn'), makeTransition('circleopen')])
  const [hold, setHold] = useState(1.5)
  const [selTr, setSelTr] = useState(0)
  const [time, setTime] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [loop, setLoop] = useState(true)
  const [exporting, setExporting] = useState<number | null>(null)
  const [exportMethod, setExportMethod] = useState<'webcodecs' | 'mediarecorder' | null>(null)
  const [resolution, setResolution] = useState<'720p' | '1080p'>('1080p')

  const canvasRef = useRef<HTMLCanvasElement>(null)
  const engineRef = useRef<TransitionEngine | null>(null)
  const rafRef = useRef(0)
  const lastTsRef = useRef(0)
  const timeRef = useRef(0)
  const fileRef = useRef<HTMLInputElement>(null)

  const segs = useMemo(() => computeSegments(slides, transitions, hold), [slides, transitions, hold])
  const total = useMemo(() => totalDuration(segs), [segs])

  /** 解析 slide ref → 图像源 */
  const resolveSource = useCallback((ref: string, w: number, h: number): HTMLCanvasElement | HTMLImageElement | null => {
    if (ref.startsWith('sample:')) {
      const spec = SAMPLE_SLIDES.find((s) => s.key === ref.slice(7))
      return spec ? renderSlideCanvas(spec, w, h) : null
    }
    return uploadRegistry.get(ref)?.img ?? null
  }, [])

  /** 缩略图 */
  const thumbOf = useCallback((ref: string): string => {
    if (ref.startsWith('sample:')) {
      const spec = SAMPLE_SLIDES.find((s) => s.key === ref.slice(7))
      return spec ? renderSlideCanvas(spec, 160, 90).toDataURL('image/jpeg', 0.75) : ''
    }
    return uploadRegistry.get(ref)?.thumb ?? ''
  }, [])

  const renderSample = useCallback(
    (engine: TransitionEngine, s: FrameSample, w: number, h: number) => {
      const fromSrc = resolveSource(slides[s.fromIndex]?.ref ?? '', w, h)
      const toSrc = resolveSource(slides[s.toIndex]?.ref ?? '', w, h)
      if (!fromSrc || !toSrc) return
      const key = (idx: number) => `${slides[idx]?.ref}@${w}x${h}`
      const fromTex = engine.textureFrom(fromSrc, key(s.fromIndex))
      const toTex = engine.textureFrom(toSrc, key(s.toIndex))
      if (s.isHold) engine.renderStill(fromTex)
      else engine.renderFrame(fromTex, toTex, s.transitionId, s.progress, s.params)
    },
    [slides, resolveSource],
  )

  // 初始化预览引擎
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    canvas.width = PREVIEW_W
    canvas.height = PREVIEW_H
    const engine = new TransitionEngine(canvas)
    engine.setSize(PREVIEW_W, PREVIEW_H)
    engineRef.current = engine
    return () => {
      engine.dispose()
      engineRef.current = null
    }
  }, [])

  // 当前帧渲染
  useEffect(() => {
    const engine = engineRef.current
    if (!engine) return
    const s = sampleAt(segs, time)
    if (s) renderSample(engine, s, PREVIEW_W, PREVIEW_H)
  }, [time, segs, renderSample])

  // 播放循环
  useEffect(() => {
    if (!playing) return
    lastTsRef.current = performance.now()
    const tick = (ts: number) => {
      const dt = (ts - lastTsRef.current) / 1000
      lastTsRef.current = ts
      let t = timeRef.current + dt
      if (t >= total) {
        if (loop) t = 0
        else {
          t = total
          setPlaying(false)
        }
      }
      timeRef.current = t
      setTime(t)
      rafRef.current = requestAnimationFrame(tick)
    }
    rafRef.current = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(rafRef.current)
  }, [playing, total, loop])

  const seek = (t: number) => {
    timeRef.current = t
    setTime(t)
  }

  /** 添加幻灯片 */
  const addSlide = (ref: string, name: string) => {
    setSlides((prev) => {
      const next = [...prev, makeSlide(ref, name)]
      setTransitions((trs) => {
        const fixed = [...trs]
        while (fixed.length < next.length - 1) fixed.push(makeTransition(TRANSITIONS[fixed.length % TRANSITIONS.length].id))
        return fixed.slice(0, next.length - 1)
      })
      return next
    })
  }

  const removeSlide = (idx: number) => {
    if (slides.length <= 2) return
    setSlides((prev) => {
      const next = prev.filter((_, i) => i !== idx)
      setTransitions((trs) => {
        const fixed = trs.filter((_, i) => i !== idx - 1 && i !== idx)
        while (fixed.length < next.length - 1) fixed.splice(Math.min(idx - 1, fixed.length), 0, makeTransition())
        return fixed.slice(0, next.length - 1)
      })
      setSelTr((v) => Math.min(v, next.length - 2))
      return next
    })
  }

  const moveSlide = (idx: number, dir: -1 | 1) => {
    const j = idx + dir
    if (j < 0 || j >= slides.length) return
    setSlides((prev) => {
      const next = [...prev]
      ;[next[idx], next[j]] = [next[j], next[idx]]
      setTransitions((trs) => {
        // 交换涉及的转场（与 slide i 相邻的两个）
        const fixed = [...trs]
        const a = Math.min(idx, j) - 1
        const b = Math.min(idx, j)
        const c = Math.min(idx, j) + 1
        const involved = [a, b, c].filter((i) => i >= 0 && i < fixed.length)
        if (involved.length === 3) {
          ;[fixed[involved[0]], fixed[involved[2]]] = [fixed[involved[2]], fixed[involved[0]]]
        }
        return fixed
      })
      return next
    })
  }

  const updateTransition = (idx: number, patch: Partial<TransitionItem>) => {
    setTransitions((trs) => trs.map((t, i) => (i === idx ? { ...t, ...patch } : t)))
  }

  const onUpload = (file: File) => {
    const reader = new FileReader()
    reader.onload = () => {
      const img = new Image()
      img.onload = () => {
        const ref = `upload:${uid()}`
        // 缩略图
        const tc = document.createElement('canvas')
        tc.width = 160
        tc.height = 90
        const tctx = tc.getContext('2d')!
        const scale = Math.max(160 / img.width, 90 / img.height)
        tctx.drawImage(img, (160 - img.width * scale) / 2, (90 - img.height * scale) / 2, img.width * scale, img.height * scale)
        uploadRegistry.set(ref, { img, thumb: tc.toDataURL('image/jpeg', 0.75) })
        addSlide(ref, file.name.replace(/\.[^.]+$/, '').slice(0, 12) || '图片')
      }
      img.src = String(reader.result)
    }
    reader.readAsDataURL(file)
  }

  /** 确定性逐帧导出 webm（WebCodecs 离线优先，MediaRecorder 兜底） */
  const exportWebm = async () => {
    if (exporting !== null) return
    setPlaying(false)
    const W = resolution === '1080p' ? 1920 : 1280
    const H = resolution === '1080p' ? 1080 : 720
    setExporting(0)
    setExportMethod(null)
    try {
      const { blob, method } = await runExport(
        {
          segments: segs,
          render: (engine, t, w, h) => {
            const s = sampleAt(segs, t)
            if (s) renderSample(engine, s, w, h)
          },
          onProgress: setExporting,
        },
        { width: W, height: H, fps: 30 },
      )
      setExportMethod(method)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `transitions-${W}x${H}.webm`
      a.click()
      URL.revokeObjectURL(url)
    } finally {
      setExporting(null)
      setTimeout(() => setExportMethod(null), 4000)
    }
  }

  const sel = transitions[selTr]
  const selDef = sel ? getTransition(sel.type) : null
  /** 播放头在当前选中转场段内的归一化位置 */
  const trSeg = segs.filter((s) => s.kind === 'transition')[selTr]
  const trPlayhead =
    trSeg && trSeg.kind === 'transition'
      ? Math.min(Math.max((time - trSeg.start) / Math.max(trSeg.end - trSeg.start, 1e-6), 0), 1)
      : 0

  return (
    <div className="flex h-full flex-col">
      {/* 工具栏 */}
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-white/10 px-4">
        <Film size={16} className="text-cyan-400" />
        <span className="text-sm font-semibold text-white">Transition Studio</span>
        <span className="text-[10px] text-zinc-600">
          {slides.length} 页 · {transitions.length} 段转场 · 总长 {formatTime(total)}
        </span>
        <div className="ml-auto flex items-center gap-1.5">
          <button
            onClick={() => fileRef.current?.click()}
            className="rounded-md border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-zinc-300 hover:bg-white/10"
          >
            <Upload size={13} className="inline" /> 导入图片
          </button>
          <select
            value={resolution}
            onChange={(e) => setResolution(e.target.value as '720p' | '1080p')}
            className="rounded-md border border-white/10 bg-white/5 px-2 py-1.5 text-xs text-zinc-300 focus:outline-none"
          >
            <option value="720p">720p</option>
            <option value="1080p">1080p</option>
          </select>
          <button
            onClick={exportWebm}
            disabled={exporting !== null}
            className="rounded-md bg-cyan-500 px-3 py-1.5 text-xs font-medium text-black transition hover:bg-cyan-400 disabled:opacity-50"
          >
            <Download size={13} className="inline" />{' '}
            {exporting !== null ? `导出中 ${(exporting * 100).toFixed(0)}%` : '导出 WebM'}
          </button>
          {exportMethod && (
            <span className="text-[10px] text-emerald-400">
              已通过 {exportMethod === 'webcodecs' ? 'WebCodecs 离线编码' : 'MediaRecorder 实时'}导出
            </span>
          )}
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => {
              Array.from(e.target.files ?? []).forEach(onUpload)
              e.target.value = ''
            }}
          />
        </div>
      </div>

      <div className="flex min-h-0 flex-1">
        {/* 左：素材库 */}
        <div className="flex w-40 shrink-0 flex-col gap-2 overflow-auto border-r border-white/10 p-2">
          <div className="text-[10px] font-medium uppercase tracking-wider text-zinc-500">样例素材</div>
          {SAMPLE_SLIDES.map((s) => (
            <button
              key={s.key}
              onClick={() => addSlide(`sample:${s.key}`, s.name)}
              className="group relative overflow-hidden rounded-md border border-white/10 transition hover:border-cyan-500/50"
            >
              <img src={thumbOf(`sample:${s.key}`)} alt={s.name} className="block w-full" draggable={false} />
              <span className="absolute inset-0 flex items-center justify-center bg-black/50 opacity-0 transition group-hover:opacity-100">
                <Plus size={16} className="text-cyan-300" />
              </span>
              <span className="absolute bottom-0.5 left-1 text-[9px] text-white/80">{s.name}</span>
            </button>
          ))}
          <div className="mt-2 text-[10px] leading-relaxed text-zinc-600">点击素材追加到时间轴末尾，也可「导入图片」使用自己的图</div>
        </div>

        {/* 中：预览 + 时间轴 */}
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex min-h-0 flex-1 items-center justify-center bg-[#05060a] p-4">
            <canvas ref={canvasRef} className="max-h-full max-w-full rounded-lg border border-white/10" style={{ aspectRatio: '16/9', width: 'min(100%, 80vh * 1.777)' }} />
          </div>

          {/* 走带控制 */}
          <div className="flex shrink-0 items-center gap-3 border-t border-white/10 px-4 py-2">
            <button
              onClick={() => setPlaying((p) => !p)}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-cyan-500 text-black transition hover:bg-cyan-400"
            >
              {playing ? <Pause size={14} /> : <Play size={14} className="ml-0.5" />}
            </button>
            <button
              onClick={() => setLoop((v) => !v)}
              className={`rounded-md p-1.5 transition ${loop ? 'text-cyan-400' : 'text-zinc-600 hover:text-zinc-400'}`}
              title="循环播放"
            >
              <Repeat size={14} />
            </button>
            <span className="w-24 font-mono text-[11px] text-zinc-400">
              {formatTime(time)} / {formatTime(total)}
            </span>
            <input
              type="range"
              min={0}
              max={Math.max(total, 0.01)}
              step={0.01}
              value={time}
              onChange={(e) => {
                setPlaying(false)
                seek(Number(e.target.value))
              }}
              className="min-w-0 flex-1 accent-cyan-400"
            />
          </div>

          {/* 时间轴 */}
          <div className="flex h-28 shrink-0 items-stretch gap-1 overflow-x-auto border-t border-white/10 bg-white/[0.02] p-2">
            {slides.map((sl, i) => (
              <div key={sl.id} className="flex shrink-0 items-stretch gap-1">
                {/* slide 块 */}
                <div className="group relative w-24 overflow-hidden rounded-md border border-white/15">
                  <img src={thumbOf(sl.ref)} alt={sl.name} className="h-full w-full object-cover" draggable={false} />
                  <span className="absolute bottom-0.5 left-1 rounded bg-black/60 px-1 text-[9px] text-white/90">
                    {i + 1}·{sl.name}
                  </span>
                  <div className="absolute inset-x-0 top-0 flex justify-center gap-0.5 bg-black/60 py-0.5 opacity-0 transition group-hover:opacity-100">
                    <button onClick={() => moveSlide(i, -1)} className="rounded p-0.5 text-zinc-300 hover:text-cyan-300" title="前移">
                      <ArrowLeft size={11} />
                    </button>
                    <button onClick={() => removeSlide(i)} className="rounded p-0.5 text-zinc-300 hover:text-rose-400" title="删除">
                      <Trash2 size={11} />
                    </button>
                    <button onClick={() => moveSlide(i, 1)} className="rounded p-0.5 text-zinc-300 hover:text-cyan-300" title="后移">
                      <ArrowRight size={11} />
                    </button>
                  </div>
                </div>
                {/* transition 块 */}
                {i < transitions.length && (
                  <button
                    onClick={() => setSelTr(i)}
                    className={`relative flex w-20 flex-col items-center justify-center rounded-md border text-[10px] transition ${
                      selTr === i
                        ? 'border-cyan-500/60 bg-cyan-500/15 text-cyan-300'
                        : 'border-white/10 bg-white/5 text-zinc-400 hover:border-white/25'
                    }`}
                  >
                    <span className="font-medium">{getTransition(transitions[i].type).name}</span>
                    <span className="mt-0.5 text-[9px] opacity-70">{transitions[i].duration.toFixed(1)}s</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* 右：转场参数 */}
        <div className="flex w-64 shrink-0 flex-col gap-3 overflow-auto border-l border-white/10 p-3 text-xs">
          {sel && selDef ? (
            <>
              <div>
                <div className="mb-1.5 text-[10px] font-medium uppercase tracking-wider text-zinc-500">
                  转场 {selTr + 1}（{slides[selTr]?.name} → {slides[selTr + 1]?.name}）
                </div>
                <TransitionTypeGrid
                  selected={sel.type}
                  onSelect={(id) => updateTransition(selTr, { type: id, params: defaultParams(getTransition(id)) })}
                />
              </div>

              <label className="block">
                <div className="mb-1 flex justify-between text-zinc-400">
                  <span>时长</span>
                  <span className="font-mono text-cyan-300">{sel.duration.toFixed(1)}s</span>
                </div>
                <input
                  type="range"
                  min={0.3}
                  max={4}
                  step={0.1}
                  value={sel.duration}
                  onChange={(e) => updateTransition(selTr, { duration: Number(e.target.value) })}
                  className="w-full accent-cyan-400"
                />
              </label>

              <label className="block">
                <div className="mb-1 text-zinc-400">进度曲线（Easing）</div>
                <select
                  value={sel.easing ?? 'linear'}
                  onChange={(e) => updateTransition(selTr, { easing: e.target.value as EasingId })}
                  className="w-full rounded-md border border-white/10 bg-white/5 px-2 py-1.5 text-zinc-300 focus:outline-none"
                >
                  {(Object.keys(EASINGS) as EasingId[]).map((id) => (
                    <option key={id} value={id}>
                      {EASINGS[id].name}
                    </option>
                  ))}
                </select>
              </label>

              {selDef.params.map((p) => {
                const kf = sel.keyframes?.[p.key]
                const staticV = sel.params[p.key] ?? p.default
                const shownV = kf?.length ? evalKeyframes(kf, trPlayhead) : staticV
                /** 关键帧模式：滑杆在当前播放头处自动打/改关键帧 */
                const setValue = (v: number) => {
                  if (kf?.length) {
                    const near = kf.findIndex((f) => Math.abs(f.t - trPlayhead) < 0.04)
                    const next =
                      near >= 0
                        ? kf.map((f, i) => (i === near ? { ...f, v } : f))
                        : [...kf, { t: trPlayhead, v }]
                    updateTransition(selTr, { keyframes: { ...sel.keyframes, [p.key]: next.sort((a, b) => a.t - b.t) } })
                  } else {
                    updateTransition(selTr, { params: { ...sel.params, [p.key]: v } })
                  }
                }
                const toggleKf = () => {
                  if (kf?.length) {
                    const rest = { ...sel.keyframes }
                    delete rest[p.key]
                    updateTransition(selTr, { keyframes: Object.keys(rest).length ? rest : undefined })
                  } else {
                    updateTransition(selTr, {
                      keyframes: { ...sel.keyframes, [p.key]: [{ t: 0, v: staticV }, { t: 1, v: staticV }] },
                    })
                  }
                }
                return (
                  <div key={p.key}>
                    <div className="mb-1 flex items-center justify-between text-zinc-400">
                      <span className="flex items-center gap-1.5">
                        <button
                          onClick={toggleKf}
                          className={`rounded p-0.5 transition ${kf?.length ? 'text-cyan-400' : 'text-zinc-600 hover:text-zinc-400'}`}
                          title={kf?.length ? '关闭关键帧' : '开启关键帧'}
                        >
                          <Diamond size={10} fill={kf?.length ? 'currentColor' : 'none'} />
                        </button>
                        {p.label}
                      </span>
                      <span className="font-mono text-cyan-300">{shownV.toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min={p.min}
                      max={p.max}
                      step={p.step}
                      value={shownV}
                      onChange={(e) => setValue(Number(e.target.value))}
                      className="w-full accent-cyan-400"
                    />
                    {kf?.length ? (
                      <div className="mt-1">
                        <KeyframeTrack
                          frames={kf}
                          playhead={trPlayhead}
                          currentValue={shownV}
                          onChange={(frames) =>
                            updateTransition(selTr, { keyframes: { ...sel.keyframes, [p.key]: frames } })
                          }
                          onDisable={() => {
                            const rest = { ...sel.keyframes }
                            delete rest[p.key]
                            updateTransition(selTr, { keyframes: Object.keys(rest).length ? rest : undefined })
                          }}
                        />
                      </div>
                    ) : null}
                  </div>
                )
              })}

              <button
                onClick={() => setTransitions((trs) => trs.map((t) => ({ ...t, type: sel.type, params: { ...sel.params } })))}
                className="rounded-md border border-white/10 bg-white/5 px-2 py-1.5 text-zinc-300 transition hover:bg-white/10"
              >
                应用到全部转场
              </button>
            </>
          ) : (
            <div className="text-zinc-600">在时间轴上选择一段转场</div>
          )}

          <div className="mt-auto border-t border-white/10 pt-3">
            <label className="block">
              <div className="mb-1 flex justify-between text-zinc-400">
                <span>每页停留</span>
                <span className="font-mono text-cyan-300">{hold.toFixed(1)}s</span>
              </div>
              <input
                type="range"
                min={0.2}
                max={5}
                step={0.1}
                value={hold}
                onChange={(e) => setHold(Number(e.target.value))}
                className="w-full accent-cyan-400"
              />
            </label>
          </div>
        </div>
      </div>

      {/* 导出进度遮罩 */}
      {exporting !== null && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/70 backdrop-blur-sm">
          <div className="w-72 rounded-xl border border-white/10 bg-[#0b0d13] p-5">
            <div className="mb-2 text-sm text-white">逐帧渲染导出中…</div>
            <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
              <div className="h-full bg-cyan-400 transition-all" style={{ width: `${exporting * 100}%` }} />
            </div>
            <div className="mt-2 text-[11px] text-zinc-500">
              {resolution === '1080p' ? '1920×1080' : '1280×720'} · 30fps · VP9 · 固定步长逐帧采样
              {supportsWebCodecs() ? ' · WebCodecs 离线编码' : ' · MediaRecorder'}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
