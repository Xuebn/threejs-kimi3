import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { DemoDefinition, DemoSceneProps } from '@/core/types'

const VERT = /* glsl */ `
varying vec3 vNormal;
varying vec3 vViewDir;
varying vec3 vWorldPos;
uniform float uTime;
uniform float uGlitch;
float hash(float n) { return fract(sin(n) * 43758.5453123); }
void main() {
  vec3 p = position;
  // 按高度分带的随机抖动（故障位移）
  float band = floor((position.y + 2.0) * 14.0);
  float tick = floor(uTime * 12.0);
  float r = hash(band * 7.13 + tick * 91.7);
  float jump = step(1.0 - uGlitch * 0.25, r) * (hash(band + tick) - 0.5) * uGlitch * 0.35;
  p.x += jump;
  vec4 worldPos = modelMatrix * vec4(p, 1.0);
  vWorldPos = worldPos.xyz;
  vNormal = normalize(mat3(modelMatrix) * normal);
  vViewDir = normalize(cameraPosition - worldPos.xyz);
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`

const FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uTime;
uniform float uScanFreq;
uniform float uScanSpeed;
uniform float uFresnelPower;
uniform float uOpacity;
varying vec3 vNormal;
varying vec3 vViewDir;
varying vec3 vWorldPos;
void main() {
  float fresnel = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewDir))), uFresnelPower);
  float scan = 0.6 + 0.4 * sin(vWorldPos.y * uScanFreq - uTime * uScanSpeed);
  // 整体随机闪烁
  float flicker = 0.92 + 0.08 * sin(uTime * 47.0) * sin(uTime * 13.7);
  float alpha = (0.18 + fresnel * 0.9) * scan * flicker * uOpacity;
  vec3 color = uColor * (0.7 + fresnel * 1.6);
  gl_FragColor = vec4(color, alpha);
}
`

function Scene({ params }: DemoSceneProps) {
  const mat = useRef<THREE.ShaderMaterial>(null!)
  const mesh = useRef<THREE.Mesh>(null!)

  const uniforms = useMemo(
    () => ({
      uColor: { value: new THREE.Color('#38bdf8') },
      uTime: { value: 0 },
      uScanFreq: { value: 40 },
      uScanSpeed: { value: 3 },
      uFresnelPower: { value: 2.0 },
      uOpacity: { value: 0.85 },
      uGlitch: { value: 0.5 },
    }),
    [],
  )

  useFrame(({ clock }, delta) => {
    mesh.current.rotation.y += delta * 0.5
    const u = mat.current.uniforms
    u.uTime.value = clock.elapsedTime
    u.uColor.value.set(params.color as string)
    u.uScanFreq.value = params.scanFreq as number
    u.uScanSpeed.value = params.scanSpeed as number
    u.uFresnelPower.value = params.fresnelPower as number
    u.uOpacity.value = params.opacity as number
    u.uGlitch.value = params.glitch as number
  })

  return (
    <mesh ref={mesh}>
      <torusKnotGeometry args={[1, 0.3, 200, 32]} />
      <shaderMaterial
        ref={mat}
        vertexShader={VERT}
        fragmentShader={FRAG}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        side={THREE.DoubleSide}
        blending={THREE.AdditiveBlending}
      />
    </mesh>
  )
}

const demo: DemoDefinition = {
  id: 'shader/hologram',
  title: 'Hologram 全息投影',
  category: 'shader',
  tags: ['hologram', 'scanline', 'glitch', '科幻'],
  description: '扫描线 + 菲涅尔边缘 + 分带故障位移 + 闪烁，组合出经典科幻全息投影质感。',
  docs: [
    '扫描线：sin(worldY * freq - time * speed)，用世界坐标保证旋转时扫描线水平不动',
    '故障：按高度分带 hash 随机，满足阈值时对顶点做 x 向位移（顶点着色器实现）',
    '菲涅尔控制透明度分布：边缘更亮，符合"投影"观感',
    '加法混合 + depthWrite 关闭，叠加发光（Bloom）效果更佳',
  ],
  difficulty: 2,
  params: {
    color: { type: 'color', label: '全息色', default: '#38bdf8' },
    scanFreq: { type: 'number', label: '扫描线密度', min: 5, max: 120, step: 1, default: 40 },
    scanSpeed: { type: 'number', label: '扫描速度', min: 0, max: 12, step: 0.1, default: 3 },
    glitch: { type: 'number', label: '故障强度', min: 0, max: 2, step: 0.05, default: 0.5 },
    fresnelPower: { type: 'number', label: '菲涅尔 Power', min: 0.5, max: 6, step: 0.1, default: 2 },
    opacity: { type: 'number', label: '整体透明度', min: 0.1, max: 1, step: 0.05, default: 0.85 },
  },
  camera: { position: [0, 0.6, 4.2] },
  scene: Scene,
}
export default demo
