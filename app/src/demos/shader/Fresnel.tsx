import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { DemoDefinition, DemoSceneProps } from '@/core/types'

const VERT = /* glsl */ `
varying vec3 vNormal;
varying vec3 vViewDir;
void main() {
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vNormal = normalize(mat3(modelMatrix) * normal);
  vViewDir = normalize(cameraPosition - worldPos.xyz);
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`

const FRAG = /* glsl */ `
uniform vec3 uColor;
uniform vec3 uBase;
uniform float uPower;
uniform float uIntensity;
varying vec3 vNormal;
varying vec3 vViewDir;
void main() {
  float rim = pow(1.0 - max(dot(normalize(vNormal), normalize(vViewDir)), 0.0), uPower);
  vec3 color = uBase * 0.06 + uColor * rim * uIntensity;
  gl_FragColor = vec4(color, 1.0);
}
`

function Scene({ params }: DemoSceneProps) {
  const mat = useRef<THREE.ShaderMaterial>(null!)
  const mesh = useRef<THREE.Mesh>(null!)

  const uniforms = useMemo(
    () => ({
      uColor: { value: new THREE.Color('#22d3ee') },
      uBase: { value: new THREE.Color('#0ea5e9') },
      uPower: { value: 3.0 },
      uIntensity: { value: 1.6 },
    }),
    [],
  )

  useFrame((_, delta) => {
    mesh.current.rotation.y += delta * 0.4
    mesh.current.rotation.x += delta * 0.12
    const u = mat.current.uniforms
    u.uColor.value.set(params.color as string)
    u.uBase.value.set(params.baseColor as string)
    u.uPower.value = params.power as number
    u.uIntensity.value = params.intensity as number
  })

  return (
    <>
      <mesh ref={mesh}>
        <torusKnotGeometry args={[1, 0.32, 220, 36]} />
        <shaderMaterial ref={mat} vertexShader={VERT} fragmentShader={FRAG} uniforms={uniforms} />
      </mesh>
    </>
  )
}

const demo: DemoDefinition = {
  id: 'shader/fresnel',
  title: 'Fresnel Rim Light 边缘光',
  category: 'shader',
  tags: ['fresnel', 'rim-light', '发光'],
  description: '通过视线方向与法线的点积计算边缘发光，是科幻/能量体渲染的基础技法。',
  docs: [
    '核心：rim = pow(1 - dot(N, V), power)，视线越接近切线方向越亮',
    'N 用 modelMatrix 变换到世界空间（等比缩放下无需法线矩阵）',
    'cameraPosition 是 three 自动注入的 uniform，直接在顶点着色器可用',
    '应用：能量护盾、选中高亮、大气层、全息材质的边缘增强项',
  ],
  difficulty: 1,
  params: {
    color: { type: 'color', label: '边缘光颜色', default: '#22d3ee' },
    baseColor: { type: 'color', label: '基色', default: '#0ea5e9' },
    power: { type: 'number', label: '衰减 Power', min: 0.5, max: 8, step: 0.1, default: 3 },
    intensity: { type: 'number', label: '强度', min: 0, max: 5, step: 0.05, default: 1.6 },
  },
  camera: { position: [0, 0.6, 4] },
  scene: Scene,
}
export default demo
