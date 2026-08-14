import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { DemoDefinition, DemoSceneProps } from '@/core/types'
import { NOISE_LIB } from '@/core/shader/chunks'

const VERT = /* glsl */ `
varying vec3 vPos;
varying vec3 vNormal;
void main() {
  vPos = position;
  vNormal = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

const FRAG = /* glsl */ `
uniform float uProgress;
uniform float uScale;
uniform float uEdgeWidth;
uniform vec3 uEdgeColor;
uniform vec3 uBaseColor;
varying vec3 vPos;
varying vec3 vNormal;
${NOISE_LIB}
void main() {
  float n = snoise(vPos * uScale) * 0.5 + 0.5;
  if (n < uProgress) discard;
  // 简易光照
  vec3 lightDir = normalize(vec3(0.6, 0.9, 0.5));
  float diff = max(dot(normalize(vNormal), lightDir), 0.0) * 0.75 + 0.25;
  vec3 base = uBaseColor * diff;
  // 边缘发光带
  float edge = 1.0 - smoothstep(uProgress, uProgress + uEdgeWidth, n);
  vec3 color = mix(base, uEdgeColor * 2.5, edge);
  gl_FragColor = vec4(color, 1.0);
}
`

function Scene({ params }: DemoSceneProps) {
  const mat = useRef<THREE.ShaderMaterial>(null!)
  const mesh = useRef<THREE.Mesh>(null!)

  const uniforms = useMemo(
    () => ({
      uProgress: { value: 0.35 },
      uScale: { value: 2.2 },
      uEdgeWidth: { value: 0.08 },
      uEdgeColor: { value: new THREE.Color('#f97316') },
      uBaseColor: { value: new THREE.Color('#64748b') },
    }),
    [],
  )

  useFrame(({ clock }, delta) => {
    mesh.current.rotation.y += delta * 0.25
    const u = mat.current.uniforms
    u.uScale.value = params.noiseScale as number
    u.uEdgeWidth.value = params.edgeWidth as number
    u.uEdgeColor.value.set(params.edgeColor as string)
    u.uBaseColor.value.set(params.baseColor as string)
    u.uProgress.value = params.auto
      ? Math.sin(clock.elapsedTime * 0.6) * 0.5 + 0.5
      : (params.progress as number)
  })

  return (
    <mesh ref={mesh}>
      <torusKnotGeometry args={[1, 0.34, 260, 40]} />
      <shaderMaterial ref={mat} vertexShader={VERT} fragmentShader={FRAG} uniforms={uniforms} side={THREE.DoubleSide} />
    </mesh>
  )
}

const demo: DemoDefinition = {
  id: 'shader/dissolve',
  title: 'Dissolve 消融',
  category: 'shader',
  tags: ['dissolve', 'noise', 'discard', '传送'],
  description: '用 3D Simplex 噪声做阈值裁剪（discard），配合边缘发光带实现物体消融/显现。',
  docs: [
    '核心：noise < threshold 的片元直接 discard，阈值推进即消融进度',
    '边缘带：距阈值 edgeWidth 内的片元混入高亮发光色（消融火线）',
    '噪声用物体空间坐标采样，旋转时消融图案固定在模型上',
    '应用：角色消失/传送、爆炸碎片、LOD 过渡、转场擦除',
  ],
  difficulty: 2,
  params: {
    auto: { type: 'boolean', label: '自动循环', default: true },
    progress: { type: 'number', label: '消融进度', min: 0, max: 1, step: 0.01, default: 0.35 },
    noiseScale: { type: 'number', label: '噪声尺度', min: 0.5, max: 8, step: 0.1, default: 2.2 },
    edgeWidth: { type: 'number', label: '边缘宽度', min: 0.01, max: 0.3, step: 0.01, default: 0.08 },
    edgeColor: { type: 'color', label: '边缘发光色', default: '#f97316' },
    baseColor: { type: 'color', label: '基色', default: '#64748b' },
  },
  camera: { position: [0, 0.5, 4.2] },
  scene: Scene,
}
export default demo
