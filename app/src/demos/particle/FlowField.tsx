import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { DemoDefinition, DemoSceneProps } from '@/core/types'
import { SNOISE_3D } from '@/core/shader/chunks'

const FADE_VERT = /* glsl */ `
void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }
`
const FADE_FRAG = /* glsl */ `
uniform float uOpacity;
void main() { gl_FragColor = vec4(0.02, 0.024, 0.04, uOpacity); }
`

/** 帧反馈拖尾：不关颜色清屏 + 每帧盖一层半透明黑幕，旧帧指数衰减 */
function TrailFeedback({ decay }: { decay: number }) {
  const gl = useThree((s) => s.gl)
  const mat = useRef<THREE.ShaderMaterial>(null!)

  useEffect(() => {
    const prev = gl.autoClearColor
    gl.autoClearColor = false
    return () => {
      gl.autoClearColor = prev
    }
  }, [gl])

  const uniforms = useMemo(() => ({ uOpacity: { value: 0.15 } }), [])
  useFrame(() => {
    mat.current.uniforms.uOpacity.value = 1 - decay
  })

  return (
    <mesh renderOrder={999} frustumCulled={false}>
      <planeGeometry args={[2, 2]} />
      <shaderMaterial
        ref={mat}
        vertexShader={FADE_VERT}
        fragmentShader={FADE_FRAG}
        uniforms={uniforms}
        transparent
        depthTest={false}
        depthWrite={false}
      />
    </mesh>
  )
}

const VERT = /* glsl */ `
attribute vec4 aSeed;
uniform float uTime;
uniform float uSpeed;
uniform float uSpread;
uniform float uFreq;
uniform float uStep;
uniform float uSize;
uniform vec3 uColorA;
uniform vec3 uColorB;
varying vec3 vColor;
varying float vAlpha;
${SNOISE_3D}

vec3 snoiseVec3(vec3 x) {
  return vec3(
    snoise(x),
    snoise(x + vec3(123.4, 234.5, 345.6)),
    snoise(x + vec3(456.7, 567.8, 678.9))
  );
}

// 旋度噪声：无散度流场，粒子不会聚集或发散，形成连续流线
vec3 curlNoise(vec3 p) {
  const float e = 0.18;
  vec3 dx = (snoiseVec3(p + vec3(e, 0.0, 0.0)) - snoiseVec3(p - vec3(e, 0.0, 0.0))) / (2.0 * e);
  vec3 dy = (snoiseVec3(p + vec3(0.0, e, 0.0)) - snoiseVec3(p - vec3(0.0, e, 0.0))) / (2.0 * e);
  vec3 dz = (snoiseVec3(p + vec3(0.0, 0.0, e)) - snoiseVec3(p - vec3(0.0, 0.0, e))) / (2.0 * e);
  return normalize(vec3(dy.z - dz.y, dz.x - dx.z, dx.y - dy.x) + 0.0001);
}

void main() {
  vec3 p = position * uSpread;
  // 每粒子的生命相位：沿自己的积分曲线走 steps 步
  float life = fract(aSeed.w + uTime * uSpeed * 0.055);
  int steps = 1 + int(life * 23.0);
  vec3 flowOffset = vec3(0.0, uTime * 0.12, uTime * 0.05);
  for (int i = 0; i < 24; i++) {
    if (i >= steps) break;
    p += curlNoise(p * uFreq + flowOffset) * uStep;
  }
  vAlpha = sin(life * 3.14159265) * 0.9;
  vColor = mix(uColorA, uColorB, aSeed.z);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uSize * (0.5 + aSeed.x * 0.8) * (30.0 / -mv.z);
}
`

const FRAG = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
void main() {
  float d = distance(gl_PointCoord, vec2(0.5));
  if (d > 0.5) discard;
  float alpha = smoothstep(0.5, 0.08, d) * vAlpha;
  gl_FragColor = vec4(vColor, alpha);
}
`

function Scene({ params }: DemoSceneProps) {
  const mat = useRef<THREE.ShaderMaterial>(null!)
  const count = params.count as number

  const { positions, seeds } = useMemo(() => {
    const positions = new Float32Array(count * 3)
    const seeds = new Float32Array(count * 4)
    for (let i = 0; i < count; i++) {
      const r = Math.cbrt(Math.random())
      const theta = Math.random() * Math.PI * 2
      const phi = Math.acos(2 * Math.random() - 1)
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta)
      positions[i * 3 + 1] = r * Math.cos(phi) * 0.6
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta)
      seeds[i * 4] = Math.random()
      seeds[i * 4 + 1] = Math.random()
      seeds[i * 4 + 2] = Math.random()
      seeds[i * 4 + 3] = Math.random()
    }
    return { positions, seeds }
  }, [count])

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uSpeed: { value: 1 },
      uSpread: { value: 7 },
      uFreq: { value: 0.35 },
      uStep: { value: 0.14 },
      uSize: { value: 1.6 },
      uColorA: { value: new THREE.Color('#22d3ee') },
      uColorB: { value: new THREE.Color('#818cf8') },
    }),
    [],
  )

  useFrame(({ clock }) => {
    const u = mat.current.uniforms
    u.uTime.value = clock.elapsedTime
    u.uSpeed.value = params.speed as number
    u.uSpread.value = params.spread as number
    u.uFreq.value = params.fieldScale as number
    u.uStep.value = params.step as number
    u.uSize.value = params.pointSize as number
    u.uColorA.value.set(params.colorA as string)
    u.uColorB.value.set(params.colorB as string)
  })

  return (
    <>
      <points key={count} frustumCulled={false}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[positions, 3]} />
          <bufferAttribute attach="attributes-aSeed" args={[seeds, 4]} />
        </bufferGeometry>
        <shaderMaterial
          ref={mat}
          vertexShader={VERT}
          fragmentShader={FRAG}
          uniforms={uniforms}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </points>
      {(params.trails as boolean) && <TrailFeedback decay={params.trailDecay as number} />}
    </>
  )
}

const demo: DemoDefinition = {
  id: 'particle/flow-field',
  title: 'Flow Field 流场',
  category: 'particle',
  tags: ['flow-field', 'curl-noise', '流线', 'AI数据流'],
  description: '旋度噪声（curl noise）驱动的无散度流场：每粒子在顶点着色器中沿自己的积分曲线行走，形成连续的 AI 数据流线条。',
  docs: [
    'curl noise：对向量势场求旋度 → 无散度场，粒子永不相交聚集，天然"流线"',
    '积分曲线：顶点着色器内做 ≤24 步欧拉积分，每粒子按生命相位走不同步数',
    'sin(life·π) 让粒子在轨迹两端淡入淡出，循环无缝',
    '拖尾：Afterimage 后处理帧反馈，开/关对比两种观感',
  ],
  difficulty: 3,
  params: {
    count: { type: 'number', label: '粒子数', min: 5000, max: 60000, step: 5000, default: 30000 },
    spread: { type: 'number', label: '扩散半径', min: 3, max: 14, step: 0.5, default: 7 },
    fieldScale: { type: 'number', label: '流场尺度', min: 0.1, max: 1.2, step: 0.05, default: 0.25 },
    step: { type: 'number', label: '积分步长', min: 0.04, max: 0.4, step: 0.01, default: 0.18 },
    speed: { type: 'number', label: '流速', min: 0, max: 3, step: 0.05, default: 1 },
    pointSize: { type: 'number', label: '粒子大小', min: 0.5, max: 5, step: 0.1, default: 1.6 },
    trails: { type: 'boolean', label: '拖尾', default: true },
    trailDecay: { type: 'number', label: '拖尾衰减', min: 0.5, max: 0.98, step: 0.01, default: 0.85 },
    colorA: { type: 'color', label: '颜色 A', default: '#22d3ee' },
    colorB: { type: 'color', label: '颜色 B', default: '#818cf8' },
  },
  camera: { position: [0, 3, 10] },
  scene: Scene,
}
export default demo
