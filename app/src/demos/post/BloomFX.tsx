import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { EffectComposer, Bloom } from '@react-three/postprocessing'
import type { DemoDefinition, DemoSceneProps } from '@/core/types'

const COUNT = 26

function Scene({ params }: DemoSceneProps) {
  const group = useRef<THREE.Group>(null!)

  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    group.current.children.forEach((child, i) => {
      const a = t * 0.35 + (i / COUNT) * Math.PI * 2
      const r = 2.2 + Math.sin(i * 3.7) * 0.9
      child.position.set(Math.cos(a) * r, Math.sin(t * 0.8 + i) * 1.1, Math.sin(a) * r)
      child.rotation.x = t + i
      child.rotation.y = t * 0.7 + i
    })
  })

  const emissiveIntensity = params.emissive as number
  return (
    <>
      <ambientLight intensity={0.15} />
      <group ref={group}>
        {Array.from({ length: COUNT }, (_, i) => (
          <mesh key={i}>
            {i % 3 === 0 ? (
              <torusGeometry args={[0.22, 0.08, 12, 24]} />
            ) : i % 3 === 1 ? (
              <icosahedronGeometry args={[0.22, 0]} />
            ) : (
              <boxGeometry args={[0.3, 0.3, 0.3]} />
            )}
            <meshStandardMaterial
              color="#0f172a"
              emissive={['#22d3ee', '#e879f9', '#fbbf24', '#34d399'][i % 4]}
              emissiveIntensity={emissiveIntensity}
            />
          </mesh>
        ))}
      </group>
      <EffectComposer>
        <Bloom
          mipmapBlur
          intensity={params.intensity as number}
          luminanceThreshold={params.threshold as number}
          luminanceSmoothing={0.2}
          radius={params.radius as number}
        />
      </EffectComposer>
    </>
  )
}

const demo: DemoDefinition = {
  id: 'postprocess/bloom',
  title: 'Bloom 辉光',
  category: 'postprocess',
  tags: ['bloom', 'postprocessing', '发光'],
  description: '基于亮度阈值的高斯泛光：自发光材质超过阈值的部分被提取、模糊、叠加回原图。',
  docs: [
    'pipeline：场景 → 亮度提取(luminanceThreshold) → 多级 mip 模糊(mipmapBlur) → 加法叠加',
    'threshold 决定"什么算亮"，intensity 决定泛光强度，radius 决定扩散范围',
    '配合 emissiveIntensity > 1 的材质才能冲出阈值（HDR 颜色）',
    '代价：全屏后处理 pass，移动端建议降 radius 或关闭',
  ],
  difficulty: 1,
  params: {
    intensity: { type: 'number', label: '泛光强度', min: 0, max: 4, step: 0.05, default: 1.4 },
    threshold: { type: 'number', label: '亮度阈值', min: 0, max: 1, step: 0.01, default: 0.25 },
    radius: { type: 'number', label: '扩散半径', min: 0, max: 1, step: 0.01, default: 0.7 },
    emissive: { type: 'number', label: '材质自发光', min: 0.5, max: 8, step: 0.1, default: 3 },
  },
  camera: { position: [0, 2, 7] },
  scene: Scene,
}
export default demo
