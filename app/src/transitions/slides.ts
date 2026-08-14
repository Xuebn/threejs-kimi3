/**
 * 样例幻灯片生成器 — 程序化 Canvas 纹理（渐变/网格/图案+大字标签）
 * 1280x720，转场时纹理差异大、效果易观察
 */

export interface SlideSpec {
  key: string
  name: string
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
}

function bg(ctx: CanvasRenderingContext2D, w: number, h: number, c1: string, c2: string, angle = 0.3) {
  const g = ctx.createLinearGradient(0, 0, w * Math.cos(angle), h)
  g.addColorStop(0, c1)
  g.addColorStop(1, c2)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, w, h)
}

function label(ctx: CanvasRenderingContext2D, w: number, h: number, main: string, sub: string, color = '#ffffff') {
  ctx.fillStyle = color
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = `bold ${Math.round(h * 0.22)}px "Noto Sans SC", system-ui, sans-serif`
  ctx.fillText(main, w / 2, h / 2 - h * 0.04)
  ctx.font = `${Math.round(h * 0.055)}px "Noto Sans SC", system-ui, sans-serif`
  ctx.globalAlpha = 0.75
  ctx.fillText(sub, w / 2, h / 2 + h * 0.14)
  ctx.globalAlpha = 1
}

function grid(ctx: CanvasRenderingContext2D, w: number, h: number, step: number, color: string, alpha = 0.18) {
  ctx.strokeStyle = color
  ctx.globalAlpha = alpha
  ctx.lineWidth = 1
  ctx.beginPath()
  for (let x = 0; x <= w; x += step) { ctx.moveTo(x, 0); ctx.lineTo(x, h) }
  for (let y = 0; y <= h; y += step) { ctx.moveTo(0, y); ctx.lineTo(w, y) }
  ctx.stroke()
  ctx.globalAlpha = 1
}

function circles(ctx: CanvasRenderingContext2D, w: number, h: number, n: number, color: string) {
  ctx.strokeStyle = color
  ctx.globalAlpha = 0.35
  for (let i = 1; i <= n; i++) {
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(w / 2, h / 2, (i * Math.min(w, h)) / (n * 2.2), 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.globalAlpha = 1
}

function bars(ctx: CanvasRenderingContext2D, w: number, h: number, n: number, color: string) {
  ctx.fillStyle = color
  ctx.globalAlpha = 0.25
  const bw = w / (n * 2)
  for (let i = 0; i < n; i += 2) ctx.fillRect(i * bw * 1.0 + bw * 0.5 * i, 0, bw, h)
  ctx.globalAlpha = 1
}

export const SAMPLE_SLIDES: SlideSpec[] = [
  {
    key: 'aurora', name: '极光',
    draw: (c, w, h) => {
      bg(c, w, h, '#0ea5e9', '#065f46')
      circles(c, w, h, 7, '#a7f3d0')
      label(c, w, h, '极光', 'SLIDE 01 · AURORA')
    },
  },
  {
    key: 'sunset', name: '落日',
    draw: (c, w, h) => {
      bg(c, w, h, '#f97316', '#7c2d12', 1.2)
      bars(c, w, h, 14, '#ffedd5')
      label(c, w, h, '落日', 'SLIDE 02 · SUNSET')
    },
  },
  {
    key: 'violet', name: '紫夜',
    draw: (c, w, h) => {
      bg(c, w, h, '#8b5cf6', '#1e1b4b', 0.8)
      grid(c, w, h, 64, '#ddd6fe')
      label(c, w, h, '紫夜', 'SLIDE 03 · VIOLET')
    },
  },
  {
    key: 'mint', name: '薄荷',
    draw: (c, w, h) => {
      bg(c, w, h, '#34d399', '#134e4a', -0.5)
      circles(c, w, h, 5, '#ecfdf5')
      grid(c, w, h, 96, '#a7f3d0', 0.1)
      label(c, w, h, '薄荷', 'SLIDE 04 · MINT', '#f0fdfa')
    },
  },
  {
    key: 'crimson', name: '绯红',
    draw: (c, w, h) => {
      bg(c, w, h, '#e11d48', '#450a0a', 0.1)
      bars(c, w, h, 20, '#fecdd3')
      label(c, w, h, '绯红', 'SLIDE 05 · CRIMSON')
    },
  },
  {
    key: 'graphite', name: '石墨',
    draw: (c, w, h) => {
      bg(c, w, h, '#475569', '#0f172a', 1.6)
      grid(c, w, h, 48, '#94a3b8', 0.22)
      label(c, w, h, '石墨', 'SLIDE 06 · GRAPHITE')
    },
  },
]

const cache = new Map<string, HTMLCanvasElement>()

export function renderSlideCanvas(spec: SlideSpec, w = 1280, h = 720): HTMLCanvasElement {
  const ck = `${spec.key}@${w}x${h}`
  const hit = cache.get(ck)
  if (hit) return hit
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  spec.draw(ctx, w, h)
  cache.set(ck, canvas)
  return canvas
}

export function slideThumbnail(spec: SlideSpec, w = 160): string {
  const h = Math.round((w * 9) / 16)
  return renderSlideCanvas(spec, w, h).toDataURL('image/jpeg', 0.8)
}
