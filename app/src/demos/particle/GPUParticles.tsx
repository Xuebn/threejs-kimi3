import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { DemoDefinition, DemoSceneProps } from '@/core/types'

const VERT = /* glsl */ `
attribute vec4 aSeed;
uniform float uTime;
uniform float uSpeed;
uniform float uSize;
uniform float uSpread;
uniform float uTurbulence;
varying float vMix;
void main() {
  vec3 p = position * uSpread;
  // 绕 Y 轴公转（每粒子角速度不同）
  float ang = uTime * uSpeed * (0.25 + aSeed.w * 0.75);
  float c = cos(ang), s = sin(ang);
  p.xz = mat2(c, -s, s, c) * p.xz;
  // 垂直浮动 + 径向呼吸
  p.y += sin(uTime * (0.4 + aSeed.x) + aSeed.y * 6.2831) * uTurbulence;
  p.xz *= 1.0 + 0.18 * sin(uTime * 0.5 + aSeed.y * 6.2831);
  vMix = aSeed.z;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uSize * (0.4 + aSeed.x * 0.6) * (18.0 / -mv.z);
}
`

const FRAG = /* glsl */ `
uniform vec3 uColorA;
uniform vec3 uColorB;
varying float vMix;
void main() {
  float d = distance(gl_PointCoord, vec2(0.5));
  if (d > 0.5) discard;
  float alpha = smoothstep(0.5, 0.02, d);
  vec3 color = mix(uColorA, uColorB, vMix);
  gl_FragColor = vec4(color, alpha * 0.85);
}
`

function Scene({ params }: DemoSceneProps) {
  const mat = useRef<THREE.ShaderMaterial>(null!)
  const count = params.count as number

  const { positions, seeds } = useMemo(() => {
    const positions = new Float32Array(count * 3)
    const seeds = new Float32Array(count * 4)
    for (let i = 0; i < count; i++) {
      // 圆盘分布
      const r = Math.sqrt(Math.random())
      const theta = Math.random() * Math.PI * 2
      positions[i * 3] = Math.cos(theta) * r
      positions[i * 3 + 1] = (Math.random() - 0.5) * 1.6
      positions[i * 3 + 2] = Math.sin(theta) * r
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
      uSpeed: { value: 0.5 },
      uSize: { value: 2 },
      uSpread: { value: 7 },
      uTurbulence: { value: 1 },
      uColorA: { value: new THREE.Color('#22d3ee') },
      uColorB: { value: new THREE.Color('#e879f9') },
    }),
    [],
  )

  useFrame(({ clock }) => {
    const u = mat.current.uniforms
    u.uTime.value = clock.elapsedTime
    u.uSpeed.value = params.speed as number
    u.uSize.value = params.pointSize as number
    u.uSpread.value = params.spread as number
    u.uTurbulence.value = params.turbulence as number
    u.uColorA.value.set(params.colorA as string)
    u.uColorB.value.set(params.colorB as string)
  })

  return (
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
  )
}

const demo: DemoDefinition = {
  id: 'particle/gpu-particles',
  title: 'GPU Particles 10 万粒子',
  category: 'particle',
  tags: ['gpu', '100k', 'buffer-geometry', '性能'],
  description: '10 万+ 粒子的运动完全在顶点着色器中计算（零 CPU 更新），配合加法混合的数据流视觉效果。',
  docs: [
    'CPU 只上传一次 position + aSeed，运动由 uTime 在顶点着色器推导 → 每帧零主线程开销',
    'aSeed(vec4) 携带每粒子随机参数：公转速度、浮动相位、颜色混合、大小',
    '矩阵运算 p.xz = mat2(c,-s,s,c) * p.xz 即绕 Y 轴旋转',
    '观察 HUD：20 万粒子 DrawCalls 仍为 1，Triangles 不随粒子数增长',
  ],
  difficulty: 2,
  params: {
    count: { type: 'number', label: '粒子数', min: 10000, max: 200000, step: 10000, default: 100000 },
    spread: { type: 'number', label: '扩散半径', min: 2, max: 16, step: 0.5, default: 7 },
    speed: { type: 'number', label: '公转速度', min: 0, max: 2, step: 0.05, default: 0.5 },
    turbulence: { type: 'number', label: '湍流幅度', min: 0, max: 4, step: 0.1, default: 1 },
    pointSize: { type: 'number', label: '粒子大小', min: 0.5, max: 8, step: 0.1, default: 2 },
    colorA: { type: 'color', label: '颜色 A', default: '#22d3ee' },
    colorB: { type: 'color', label: '颜色 B', default: '#e879f9' },
  },
  camera: { position: [0, 3.5, 10] },
  scene: Scene,
}
export default demo
