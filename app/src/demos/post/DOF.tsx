import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { EffectComposer, DepthOfField } from '@react-three/postprocessing'
import type { DemoDefinition, DemoSceneProps } from '@/core/types'

const COUNT = 14

function Scene({ params }: DemoSceneProps) {
  const group = useRef<THREE.Group>(null!)

  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    group.current.children.forEach((child, i) => {
      child.position.y = Math.sin(t * 0.9 + i * 1.3) * 0.35
      child.rotation.y = t * 0.4 + i
    })
  })

  return (
    <>
      <ambientLight intensity={0.4} />
      <directionalLight position={[5, 8, 4]} intensity={1.2} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.2, -6]}>
        <planeGeometry args={[40, 40]} />
        <meshStandardMaterial color="#0c0f16" roughness={0.85} />
      </mesh>
      <group ref={group}>
        {Array.from({ length: COUNT }, (_, i) => {
          const z = 2 - i * 1.35
          const x = Math.sin(i * 1.1) * 1.6
          return (
            <mesh key={i} position={[x, 0, z]}>
              {i % 2 === 0 ? <torusKnotGeometry args={[0.3, 0.1, 90, 12]} /> : <icosahedronGeometry args={[0.42, 0]} />}
              <meshStandardMaterial
                color={['#38bdf8', '#a78bfa', '#f472b6', '#34d399'][i % 4]}
                roughness={0.3}
                metalness={0.3}
              />
            </mesh>
          )
        })}
      </group>
      <EffectComposer>
        <DepthOfField
          focusDistance={params.focusDistance as number}
          focalLength={params.focalLength as number}
          bokehScale={params.bokehScale as number}
        />
      </EffectComposer>
    </>
  )
}

const demo: DemoDefinition = {
  id: 'postprocess/dof',
  title: 'DOF 景深',
  category: 'postprocess',
  tags: ['dof', 'bokeh', '景深'],
  description: '模拟相机镜头景深：焦点平面锐利、前后景按距离虚化（bokeh），一排纵深排列的物体直观展示焦外成像。',
  docs: [
    '原理：基于深度缓冲的 CoC（Circle of Confusion）计算，离焦越远模糊半径越大',
    'focusDistance / focalLength 为归一化值（相对相机近远平面）',
    'bokehScale 控制焦外光斑大小，是"电影感"的主要来源',
    '代价较高：全屏模糊 + 深度分离，移动端建议降 bokehScale',
  ],
  difficulty: 1,
  params: {
    focusDistance: { type: 'number', label: '焦点距离', min: 0, max: 0.1, step: 0.001, default: 0.02 },
    focalLength: { type: 'number', label: '焦距', min: 0.005, max: 0.2, step: 0.005, default: 0.05 },
    bokehScale: { type: 'number', label: '焦外光斑', min: 0, max: 12, step: 0.5, default: 5 },
  },
  camera: { position: [0, 1.4, 5.5] },
  scene: Scene,
}
export default demo
