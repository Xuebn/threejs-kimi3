/** uniform 注释约定解析 + GLSL 编译预检 */

export interface ParsedUniform {
  name: string
  kind: 'float' | 'color'
  min: number
  max: number
  def: number | string
}

export function parseUniforms(src: string): ParsedUniform[] {
  const out: ParsedUniform[] = []
  const floatRe =
    /uniform\s+float\s+(u\w+)\s*;\s*\/\/\s*range:\s*(-?[\d.]+)\s*\.\.\s*(-?[\d.]+)(?:\s*,\s*(-?[\d.]+))?/g
  let m: RegExpExecArray | null
  while ((m = floatRe.exec(src))) {
    const min = parseFloat(m[2])
    const max = parseFloat(m[3])
    out.push({
      name: m[1],
      kind: 'float',
      min,
      max,
      def: m[4] !== undefined ? parseFloat(m[4]) : (min + max) / 2,
    })
  }
  const colorRe = /uniform\s+vec3\s+(u\w+)\s*;\s*\/\/\s*color(?::\s*(#[0-9a-fA-F]{3,6}))?/g
  while ((m = colorRe.exec(src))) {
    out.push({ name: m[1], kind: 'color', min: 0, max: 0, def: m[2] ?? '#22d3ee' })
  }
  return out
}

export const PRELUDE = `precision highp float;
varying vec2 vUv;
uniform float uTime;
uniform vec2 uResolution;
uniform vec2 uMouse;
`

export function assemble(userCode: string, noiseLib: string | null) {
  return PRELUDE + (noiseLib ?? '') + '\n' + userCode
}

/** 行号换算：编译错误行号 → 用户代码行号 */
export function lineOffset(noiseLib: string | null) {
  return PRELUDE.split('\n').length - 1 + (noiseLib ? noiseLib.split('\n').length : 0)
}

let _canvas: HTMLCanvasElement | null = null

/** 用离屏 WebGL 上下文做编译预检（不影响主画布） */
export function compileCheck(source: string): { ok: boolean; log: string | null } {
  if (!_canvas) _canvas = document.createElement('canvas')
  const gl = _canvas.getContext('webgl')
  if (!gl) return { ok: true, log: null }
  const sh = gl.createShader(gl.FRAGMENT_SHADER)
  if (!sh) return { ok: true, log: null }
  gl.shaderSource(sh, source)
  gl.compileShader(sh)
  const ok = gl.getShaderParameter(sh, gl.COMPILE_STATUS) as boolean
  const log = ok ? null : (gl.getShaderInfoLog(sh) ?? '未知编译错误')
  gl.deleteShader(sh)
  return { ok, log }
}
