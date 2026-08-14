import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { DemoDefinition, DemoSceneProps } from '@/core/types'
import { makeWall, WALL_A, WALL_B } from './wallTexture'

const VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0); // 全屏三角形/平面，直接写裁剪空间
}
`

const FRAG = /* glsl */ `
uniform sampler2D uTexA;
uniform sampler2D uTexB;
uniform float uProgress;
uniform float uTime;
uniform float uIntensity;
uniform float uRGB;
uniform float uSlices;
varying vec2 vUv;
float hash(float n) { return fract(sin(n) * 43758.5453123); }
float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
void main() {
  vec2 uv = vUv;
  float p = uProgress;
  float energy = p * (1.0 - p) * 4.0; // 转场中段故障最剧烈
  float tick = floor(uTime * 16.0);

  // 1) 横向切片位移
  float slice = floor(uv.y * uSlices);
  float r = hash(slice * 7.13 + tick * 91.7);
  float on = step(1.0 - uIntensity * 0.45 * energy - uIntensity * 0.06, r);
  uv.x += on * (hash(slice + tick * 3.1) - 0.5) * 0.22 * uIntensity * (0.25 + energy);

  // 2) 方块位移（数字噪块）
  vec2 block = floor(uv * vec2(14.0, 9.0));
  float br = hash2(block + tick);
  if (br > 1.0 - 0.14 * uIntensity * energy) {
    uv = fract(uv + vec2(hash(br * 7.7), hash(br * 13.3)) * 0.24 - 0.12);
  }

  // 3) A→B 擦除：带噪声边的横向推进
  float edgeNoise = hash(floor(uv.y * 90.0)) * 0.12;
  float m = smoothstep(p - 0.04, p + 0.04, uv.x + edgeNoise - 0.06);

  // 4) RGB 色差
  float rgb = uRGB * (0.0015 + 0.018 * energy);
  vec4 colA = vec4(
    texture2D(uTexA, uv + vec2(rgb, 0.0)).r,
    texture2D(uTexA, uv).g,
    texture2D(uTexA, uv - vec2(rgb, 0.0)).b, 1.0);
  vec4 colB = vec4(
    texture2D(uTexB, uv + vec2(rgb, 0.0)).r,
    texture2D(uTexB, uv).g,
    texture2D(uTexB, uv - vec2(rgb, 0.0)).b, 1.0);
  vec4 col = mix(colA, colB, m);

  // 5) 扫描线 + 亮度抖动
  col.rgb *= 0.88 + 0.12 * sin(uv.y * 720.0);
  col.rgb *= 0.94 + 0.06 * hash(tick);
  gl_FragColor = col;
}
`

function Scene({ params }: DemoSceneProps) {
  const mat = useRef<THREE.ShaderMaterial>(null!)
  const state = useRef({ progress: 0, dir: 1 })
  const auto = params.auto as boolean

  const { texA, texB } = useMemo(
    () => ({
      texA: makeWall(WALL_A.label, WALL_A.sub, WALL_A.c1, WALL_A.c2, WALL_A.accent).texture,
      texB: makeWall(WALL_B.label, WALL_B.sub, WALL_B.c1, WALL_B.c2, WALL_B.accent).texture,
    }),
    [],
  )
  const uniforms = useMemo(
    () => ({
      uTexA: { value: texA },
      uTexB: { value: texB },
      uProgress: { value: 0 },
      uTime: { value: 0 },
      uIntensity: { value: 1 },
      uRGB: { value: 1 },
      uSlices: { value: 28 },
    }),
    [texA, texB],
  )

  const reset = params.__replay ?? 0
  useEffect(() => {
    state.current.progress = 0
    state.current.dir = 1
  }, [reset])

  useFrame(({ clock }, delta) => {
    const s = state.current
    const duration = params.duration as number
    if (auto) {
      s.progress += (delta / duration) * s.dir
      if (s.progress >= 1) { s.progress = 1; s.dir = -1 }
      else if (s.progress <= 0) { s.progress = 0; s.dir = 1 }
    } else {
      s.progress = params.progress as number
    }
    const u = mat.current.uniforms
    u.uProgress.value = s.progress
    u.uTime.value = clock.elapsedTime
    u.uIntensity.value = params.intensity as number
    u.uRGB.value = params.rgbShift as number
    u.uSlices.value = params.slices as number
  })

  return (
    <mesh frustumCulled={false}>
      <planeGeometry args={[2, 2]} />
      <shaderMaterial ref={mat} vertexShader={VERT} fragmentShader={FRAG} uniforms={uniforms} depthTest={false} />
    </mesh>
  )
}

const demo: DemoDefinition = {
  id: 'transition/glitch',
  title: 'Glitch 故障转场',
  category: 'transition',
  tags: ['转场', 'glitch', 'rgb-shift', '全屏pass'],
  description: '全屏后处理风格的故障擦除：横向切片位移 + 方块噪点 + RGB 色差 + 扫描线，能量集中在转场中段。',
  docs: [
    '全屏渲染：顶点直接写裁剪空间 vec4(position.xy,0,1)，绕过相机——任何场景都能套这层 pass',
    '能量曲线 p*(1-p)*4：故障强度在转场 50% 处达到峰值，两端收敛',
    'A→B 擦除与故障解耦：uv.x 过噪声边阈值即切换到下一帧画面',
    'RGB 色差：三通道分别以 ±offset 采样，错位量随能量变化',
  ],
  difficulty: 2,
  params: {
    intensity: { type: 'number', label: '故障强度', min: 0, max: 2.5, step: 0.05, default: 1 },
    rgbShift: { type: 'number', label: 'RGB 错位', min: 0, max: 2.5, step: 0.05, default: 1 },
    slices: { type: 'number', label: '切片密度', min: 8, max: 64, step: 1, default: 28 },
    duration: { type: 'number', label: '单程时长(s)', min: 0.5, max: 4, step: 0.1, default: 1.4 },
    auto: { type: 'boolean', label: '自动往返', default: true },
    progress: { type: 'number', label: '手动进度', min: 0, max: 1, step: 0.01, default: 0 },
    replay: { type: 'button', label: '重新播放' },
  },
  camera: { position: [0, 0, 1] },
  scene: Scene,
}
export default demo
