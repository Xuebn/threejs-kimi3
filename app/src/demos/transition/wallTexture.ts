import * as THREE from 'three'

export interface Wall {
  texture: THREE.CanvasTexture
  imageData: ImageData
  width: number
  height: number
}

/** 程序化生成"图片墙"纹理（后续可替换为任意真实图片/视频纹理 + getImageData 采样） */
export function makeWall(label: string, sub: string, c1: string, c2: string, accent: string): Wall {
  const W = 1600
  const H = 960
  const cv = document.createElement('canvas')
  cv.width = W
  cv.height = H
  const ctx = cv.getContext('2d')!
  const g = ctx.createLinearGradient(0, 0, W, H)
  g.addColorStop(0, c1)
  g.addColorStop(1, c2)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)
  // 装饰圆环
  ctx.strokeStyle = 'rgba(255,255,255,0.16)'
  for (let i = 0; i < 7; i++) {
    ctx.lineWidth = 2 + i * 1.5
    ctx.beginPath()
    ctx.arc(1250, 300, 60 + i * 42, 0, Math.PI * 2)
    ctx.stroke()
  }
  // 斜线纹理
  ctx.strokeStyle = 'rgba(255,255,255,0.05)'
  ctx.lineWidth = 14
  for (let i = -12; i < 24; i++) {
    ctx.beginPath()
    ctx.moveTo(i * 140, 1000)
    ctx.lineTo(i * 140 + 700, -40)
    ctx.stroke()
  }
  ctx.fillStyle = 'rgba(255,255,255,0.95)'
  ctx.font = '700 150px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(label, 800, 470)
  ctx.fillStyle = accent
  ctx.font = '500 52px system-ui, sans-serif'
  ctx.fillText(sub, 800, 570)
  const texture = new THREE.CanvasTexture(cv)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return { texture, imageData: ctx.getImageData(0, 0, W, H), width: W, height: H }
}

export const WALL_A = { label: 'PAGE A', sub: 'SHADER · PARTICLE · PHYSICS', c1: '#0f766e', c2: '#0e7490', accent: '#99f6e4' }
export const WALL_B = { label: 'PAGE B', sub: 'TRANSITION LAB', c1: '#7c2d12', c2: '#9d174d', accent: '#fecdd3' }
