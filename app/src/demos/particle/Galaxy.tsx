import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { DemoDefinition, DemoSceneProps } from '@/core/types'

const VERT = /* glsl */ `
uniform float uSize;
uniform float uTime;
attribute float aScale;
attribute vec3 aColor;
varying vec3 vColor;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uSize * aScale * (16.0 / -mv.z);
  vColor = aColor;
}
`

const FRAG = /* glsl */ `
varying vec3 vColor;
void main() {
  float d = distance(gl_PointCoord, vec2(0.5));
  if (d > 0.5) discard;
  float alpha = smoothstep(0.5, 0.05, d);
  gl_FragColor = vec4(vColor, alpha);
}
`

function Scene({ params }: DemoSceneProps) {
  const points = useRef<THREE.Points>(null!)
  const mat = useRef<THREE.ShaderMaterial>(null!)

  const count = params.count as number
  const radius = params.radius as number
  const branches = params.branches as number
  const spin = params.spin as number
  const randomness = params.randomness as number
  const concentration = params.concentration as number

  const { positions, colors, scales } = useMemo(() => {
    const positions = new Float32Array(count * 3)
    const colors = new Float32Array(count * 3)
    const scales = new Float32Array(count)
    const cIn = new THREE.Color('#ff6030')
    const cOut = new THREE.Color('#4f7fff')
    const mixed = new THREE.Color()
    for (let i = 0; i < count; i++) {
      const r = Math.pow(Math.random(), concentration) * radius
      const branchAngle = ((i % branches) / branches) * Math.PI * 2
      const spinAngle = r * spin
      const rx = (Math.random() - 0.5) * randomness * r * 0.6
      const ry = (Math.random() - 0.5) * randomness * r * 0.35
      const rz = (Math.random() - 0.5) * randomness * r * 0.6
      positions[i * 3] = Math.cos(branchAngle + spinAngle) * r + rx
      positions[i * 3 + 1] = ry
      positions[i * 3 + 2] = Math.sin(branchAngle + spinAngle) * r + rz
      mixed.copy(cIn).lerp(cOut, r / radius)
      colors[i * 3] = mixed.r
      colors[i * 3 + 1] = mixed.g
      colors[i * 3 + 2] = mixed.b
      scales[i] = Math.random()
    }
    return { positions, colors, scales }
  }, [count, radius, branches, spin, randomness, concentration])

  const uniforms = useMemo(() => ({ uSize: { value: 3 }, uTime: { value: 0 } }), [])

  useFrame(({ clock }, delta) => {
    points.current.rotation.y += delta * (params.speed as number)
    mat.current.uniforms.uSize.value = params.pointSize as number
    mat.current.uniforms.uTime.value = clock.elapsedTime
  })

  return (
    <points ref={points} key={`${count}-${radius}-${branches}-${spin}-${randomness}-${concentration}`}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        <bufferAttribute attach="attributes-aColor" args={[colors, 3]} />
        <bufferAttribute attach="attributes-aScale" args={[scales, 1]} />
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
  id: 'particle/galaxy',
  title: 'Galaxy 星系生成器',
  category: 'particle',
  tags: ['galaxy', 'points', 'procedural'],
  description: '参数化螺旋星系：分支、自旋、随机度、集中度实时可调，全部在 BufferGeometry 中一次生成。',
  docs: [
    '分支角度 = (i % branches) / branches * 2π，自旋角与半径成正比形成旋臂',
    'pow(random, concentration) 控制粒子向核心集中',
    '颜色沿半径从核心暖色渐变到外围冷色（aColor attribute）',
    '点精灵用 gl_PointCoord 裁圆 + 加法混合，5 万粒子轻松 60FPS',
  ],
  difficulty: 1,
  params: {
    count: { type: 'number', label: '粒子数', min: 1000, max: 100000, step: 1000, default: 45000 },
    radius: { type: 'number', label: '半径', min: 2, max: 12, step: 0.1, default: 6 },
    branches: { type: 'number', label: '旋臂数', min: 2, max: 8, step: 1, default: 4 },
    spin: { type: 'number', label: '自旋', min: -3, max: 3, step: 0.05, default: 1.1 },
    randomness: { type: 'number', label: '随机度', min: 0, max: 1.5, step: 0.01, default: 0.45 },
    concentration: { type: 'number', label: '集中度', min: 1, max: 5, step: 0.1, default: 2.4 },
    speed: { type: 'number', label: '旋转速度', min: 0, max: 0.6, step: 0.01, default: 0.08 },
    pointSize: { type: 'number', label: '粒子大小', min: 1, max: 10, step: 0.1, default: 3 },
  },
  camera: { position: [3, 4.5, 7] },
  scene: Scene,
}
export default demo
