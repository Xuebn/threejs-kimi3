import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { DemoDefinition, DemoSceneProps } from '@/core/types'
import { makeWall, WALL_A, WALL_B, type Wall } from './wallTexture'

const WALL_W = 16
const WALL_H = 10
const MAX_DELAY = 0.45

/** 把图片采样为点云：每个采样点携带位置 + 颜色 */
function sampleWall(wall: Wall, step: number) {
  const { imageData, width, height } = wall
  const cols = Math.floor(width / step)
  const rows = Math.floor(height / step)
  const count = cols * rows
  const positions = new Float32Array(count * 3)
  const colors = new Float32Array(count * 3)
  let i3 = 0
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const px = c * step
      const py = r * step
      const p = (py * width + px) * 4
      positions[i3] = (px / width - 0.5) * WALL_W
      positions[i3 + 1] = (0.5 - py / height) * WALL_H
      positions[i3 + 2] = 0
      // canvas 是 sRGB，手动近似转线性，避免画面发灰
      colors[i3] = Math.pow(imageData.data[p] / 255, 2.2)
      colors[i3 + 1] = Math.pow(imageData.data[p + 1] / 255, 2.2)
      colors[i3 + 2] = Math.pow(imageData.data[p + 2] / 255, 2.2)
      i3 += 3
    }
  }
  return { positions, colors, count }
}

const VERT = /* glsl */ `
attribute vec3 aPosA;
attribute vec3 aPosB;
attribute vec3 aColA;
attribute vec3 aColB;
attribute vec4 aRand;
uniform float uProgress;
uniform float uTime;
uniform float uScatter;
uniform float uSize;
uniform float uMode; // 0 四散 / 1 上飘 / 2 汇聚
varying vec3 vColor;
varying float vAlpha;
void main() {
  float delay = aRand.w * ${MAX_DELAY};
  float t = clamp(uProgress * (1.0 + ${MAX_DELAY}) - delay, 0.0, 1.0);
  float e = t < 0.5 ? 4.0 * t * t * t : 1.0 - pow(-2.0 * t + 2.0, 3.0) * 0.5;
  float scatter = sin(e * 3.14159265) * uScatter; // 中段最散

  vec3 dir;
  if (uMode > 1.5) {
    dir = normalize(vec3(-aPosA.xy * 0.4, 0.35) + vec3(aRand.x - 0.5, aRand.y - 0.5, 0.0) * 0.3);
  } else if (uMode > 0.5) {
    dir = normalize(vec3((aRand.x - 0.5) * 0.4, 1.1 + aRand.y * 0.5, (aRand.z - 0.5) * 0.3));
  } else {
    dir = normalize(vec3(aRand.x - 0.5, aRand.y - 0.5, (aRand.z - 0.5) * 0.7) + 0.0001);
  }

  vec3 pos = mix(aPosA, aPosB, e) + dir * scatter * (0.4 + aRand.x * 0.8);
  pos.x += sin(uTime * 0.7 + aRand.y * 6.2831) * 0.035;
  pos.y += cos(uTime * 0.55 + aRand.z * 6.2831) * 0.035;

  vColor = mix(aColA, aColB, e);
  vAlpha = 1.0 - scatter * 0.22;

  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uSize * (0.5 + aRand.x * 0.8) * (30.0 / -mv.z);
}
`

const FRAG = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
void main() {
  float d = distance(gl_PointCoord, vec2(0.5));
  if (d > 0.5) discard;
  float alpha = smoothstep(0.5, 0.12, d) * vAlpha;
  gl_FragColor = vec4(vColor, alpha);
}
`

const DENSITY: Record<string, number> = { 低: 9, 中: 6, 高: 4 }

function Scene({ params }: DemoSceneProps) {
  const mat = useRef<THREE.ShaderMaterial>(null!)
  const state = useRef({ progress: 0, dir: 1 })
  const auto = params.auto as boolean
  const density = params.density as string

  const walls = useMemo(
    () => ({
      a: makeWall(WALL_A.label, WALL_A.sub, WALL_A.c1, WALL_A.c2, WALL_A.accent),
      b: makeWall(WALL_B.label, WALL_B.sub, WALL_B.c1, WALL_B.c2, WALL_B.accent),
    }),
    [],
  )

  const data = useMemo(() => {
    const step = DENSITY[density] ?? 6
    const A = sampleWall(walls.a, step)
    const B = sampleWall(walls.b, step)
    const n = Math.min(A.count, B.count)
    const rand = new Float32Array(n * 4)
    for (let i = 0; i < n * 4; i++) rand[i] = Math.random()
    return { A, B, rand, n }
  }, [walls, density])

  const uniforms = useMemo(
    () => ({
      uProgress: { value: 0 },
      uTime: { value: 0 },
      uScatter: { value: 1.6 },
      uSize: { value: 2.2 },
      uMode: { value: 0 },
    }),
    [],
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
    u.uScatter.value = params.scatter as number
    u.uSize.value = params.pointSize as number
    const mode = params.mode as string
    u.uMode.value = mode === '上飘' ? 1 : mode === '汇聚' ? 2 : 0
  })

  return (
    <points key={data.n} frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[data.A.positions.slice(0, data.n * 3), 3]} />
        <bufferAttribute attach="attributes-aPosA" args={[data.A.positions.slice(0, data.n * 3), 3]} />
        <bufferAttribute attach="attributes-aPosB" args={[data.B.positions.slice(0, data.n * 3), 3]} />
        <bufferAttribute attach="attributes-aColA" args={[data.A.colors.slice(0, data.n * 3), 3]} />
        <bufferAttribute attach="attributes-aColB" args={[data.B.colors.slice(0, data.n * 3), 3]} />
        <bufferAttribute attach="attributes-aRand" args={[data.rand, 4]} />
      </bufferGeometry>
      <shaderMaterial
        ref={mat}
        vertexShader={VERT}
        fragmentShader={FRAG}
        uniforms={uniforms}
        transparent
        depthWrite={false}
      />
    </points>
  )
}

const demo: DemoDefinition = {
  id: 'transition/particle-dissolve',
  title: '粒子消散转场',
  category: 'transition',
  tags: ['转场', '粒子', 'morph', '点云'],
  description: '图片被采样为像素点云：粒子携颜色四散/上飘，再汇聚成下一张图片——粒子系统的"传送门"应用。',
  docs: [
    '采样：canvas getImageData 按步长取像素 → aPosA/aPosB（目标位）+ aColA/aColB（颜色）',
    '顶点着色器插值 mix(aPosA, aPosB, e)，中段叠加 sin(e·π) 的散射位移',
    '每张图约 4~6 万点，1 次 DrawCall；颜色 sRGB→线性手动校正防发灰',
    '三种散射模式：四散 / 上飘（火焰消散感）/ 汇聚（内爆感），复用 Particle Morph 内核',
  ],
  difficulty: 3,
  params: {
    density: { type: 'select', label: '采样密度', options: ['低', '中', '高'], default: '中' },
    mode: { type: 'select', label: '散射模式', options: ['四散', '上飘', '汇聚'], default: '四散' },
    scatter: { type: 'number', label: '散射强度', min: 0, max: 5, step: 0.1, default: 1.6 },
    pointSize: { type: 'number', label: '粒子大小', min: 0.5, max: 6, step: 0.1, default: 2.2 },
    duration: { type: 'number', label: '单程时长(s)', min: 1, max: 8, step: 0.1, default: 3 },
    auto: { type: 'boolean', label: '自动往返', default: true },
    progress: { type: 'number', label: '手动进度', min: 0, max: 1, step: 0.01, default: 0 },
    replay: { type: 'button', label: '重新播放' },
  },
  camera: { position: [0, 0, 10.5] },
  scene: Scene,
}
export default demo
