/**
 * 视频导出器 — 双路径：
 * 1. WebCodecs + webm-muxer：真离线导出，逐帧编码 VP9，速度 = 渲染速度（远快于实时）
 * 2. MediaRecorder 兜底：captureStream(0) + requestFrame + 实时 pacing
 * 两者都是确定性固定步长采样，画面内容一致
 */
import { Muxer, ArrayBufferTarget } from 'webm-muxer'
import { TransitionEngine } from './engine'
import { sampleAt, totalDuration, type Segment } from './timeline'

export interface ExportOptions {
  width: number
  height: number
  fps: number
  bitrate?: number
}

export interface ExportContext {
  segments: Segment[]
  render: (engine: TransitionEngine, time: number, w: number, h: number) => void
  onProgress: (ratio: number) => void
}

export function supportsWebCodecs(): boolean {
  return typeof VideoEncoder !== 'undefined'
}

/** 路径一：WebCodecs 离线导出（快） */
async function exportWithWebCodecs(ctx: ExportContext, opts: ExportOptions): Promise<Blob> {
  const { width: W, height: H, fps } = opts
  const bitrate = opts.bitrate ?? 14_000_000

  const muxer = new Muxer({
    target: new ArrayBufferTarget(),
    video: { codec: 'V_VP9', width: W, height: H, frameRate: fps },
    firstTimestampBehavior: 'offset',
  })
  const encoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (e) => console.error('VideoEncoder error', e),
  })
  encoder.configure({
    codec: 'vp09.00.10.08',
    width: W,
    height: H,
    bitrate,
    framerate: fps,
  })

  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const engine = new TransitionEngine(canvas)
  engine.setSize(W, H)

  const total = totalDuration(ctx.segments)
  const frames = Math.max(1, Math.round(total * fps))
  try {
    for (let f = 0; f <= frames; f++) {
      ctx.render(engine, f / fps, W, H)
      const frame = new VideoFrame(canvas, {
        timestamp: Math.round((f * 1e6) / fps),
        duration: Math.round(1e6 / fps),
      })
      encoder.encode(frame, { keyFrame: f % (fps * 2) === 0 })
      frame.close()
      ctx.onProgress(f / frames)
      // 每 16 帧让出主线程，避免长任务卡死 UI
      if (f % 16 === 15) await new Promise((r) => setTimeout(r, 0))
    }
    await encoder.flush()
    muxer.finalize()
    return new Blob([muxer.target.buffer], { type: 'video/webm' })
  } finally {
    engine.dispose()
    try { encoder.close() } catch { /* 已关闭 */ }
  }
}

/** 路径二：MediaRecorder 实时 pacing 兜底 */
async function exportWithMediaRecorder(ctx: ExportContext, opts: ExportOptions): Promise<Blob> {
  const { width: W, height: H, fps } = opts
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const engine = new TransitionEngine(canvas)
  engine.setSize(W, H)

  const stream = canvas.captureStream(0)
  const track = stream.getVideoTracks()[0] as MediaStreamTrack & { requestFrame?: () => void }
  const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ? 'video/webm;codecs=vp9' : 'video/webm'
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: opts.bitrate ?? 14_000_000 })
  const chunks: Blob[] = []
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data)
  const done = new Promise<Blob>((resolve) => {
    rec.onstop = () => resolve(new Blob(chunks, { type: 'video/webm' }))
  })
  rec.start(400)

  const total = totalDuration(ctx.segments)
  const frames = Math.max(1, Math.ceil(total * fps))
  const t0 = performance.now()
  try {
    for (let f = 0; f <= frames; f++) {
      ctx.render(engine, f / fps, W, H)
      track.requestFrame?.()
      const wait = t0 + (f * 1000) / fps - performance.now()
      if (wait > 0) await new Promise((r) => setTimeout(r, Math.min(wait, 100)))
      ctx.onProgress(f / frames)
    }
    await new Promise((r) => setTimeout(r, 150))
    rec.stop()
    return await done
  } finally {
    engine.dispose()
  }
}

export async function exportWebm(ctx: ExportContext, opts: ExportOptions): Promise<{ blob: Blob; method: 'webcodecs' | 'mediarecorder' }> {
  if (supportsWebCodecs()) {
    try {
      return { blob: await exportWithWebCodecs(ctx, opts), method: 'webcodecs' }
    } catch (e) {
      console.warn('WebCodecs 导出失败，回退 MediaRecorder', e)
    }
  }
  return { blob: await exportWithMediaRecorder(ctx, opts), method: 'mediarecorder' }
}

export { sampleAt }
