/**
 * 转场渲染引擎 — 独立 three.js 渲染器（不依赖 R3F）
 * 全屏三角形 + 每转场缓存一个 ShaderMaterial
 * 支持确定性逐帧渲染（导出视频用）
 */
import * as THREE from 'three'
import { buildFragment, getTransition } from './shaders'

const VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`

export class TransitionEngine {
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private materials = new Map<string, THREE.ShaderMaterial>()
  private mesh: THREE.Mesh
  private texCache = new Map<string, THREE.Texture>()
  private canvas: HTMLCanvasElement

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true })
    this.renderer.setPixelRatio(1)
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
    this.mesh = new THREE.Mesh(geo, undefined)
    this.mesh.frustumCulled = false
    this.scene.add(this.mesh)
  }

  setSize(w: number, h: number) {
    this.renderer.setSize(w, h, false)
  }

  private material(transitionId: string, params: Record<string, number>): THREE.ShaderMaterial {
    const def = getTransition(transitionId)
    let mat = this.materials.get(def.id)
    if (!mat) {
      mat = new THREE.ShaderMaterial({
        vertexShader: VERT,
        fragmentShader: buildFragment(def),
        uniforms: {
          uFrom: { value: null },
          uTo: { value: null },
          uProgress: { value: 0 },
          uRes: { value: new THREE.Vector2(1, 1) },
          u0: { value: 0 },
          u1: { value: 0 },
          u2: { value: 0 },
        },
      })
      this.materials.set(def.id, mat)
    }
    for (const p of def.params) {
      const u = mat.uniforms[p.key]
      if (u) u.value = params[p.key] ?? p.default
    }
    return mat
  }

  textureFrom(source: HTMLCanvasElement | HTMLImageElement, key: string): THREE.Texture {
    let tex = this.texCache.get(key)
    if (!tex) {
      tex = new THREE.Texture(source)
      tex.colorSpace = THREE.SRGBColorSpace
      tex.minFilter = THREE.LinearFilter
      tex.magFilter = THREE.LinearFilter
      tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping
      this.texCache.set(key, tex)
    }
    tex.needsUpdate = true
    return tex
  }

  /** 渲染一帧：from/to 纹理 + 转场 + 进度 */
  renderFrame(from: THREE.Texture, to: THREE.Texture, transitionId: string, progress: number, params: Record<string, number>) {
    const mat = this.material(transitionId, params)
    mat.uniforms.uFrom.value = from
    mat.uniforms.uTo.value = to
    mat.uniforms.uProgress.value = progress
    ;(mat.uniforms.uRes.value as THREE.Vector2).set(this.canvas.width, this.canvas.height)
    this.mesh.material = mat
    this.renderer.render(this.scene, this.camera)
  }

  /** 单图直出（hold 段） */
  renderStill(tex: THREE.Texture) {
    this.renderFrame(tex, tex, 'fade', 0, {})
  }

  dispose() {
    this.materials.forEach((m) => m.dispose())
    this.texCache.forEach((t) => t.dispose())
    this.renderer.dispose()
  }
}
