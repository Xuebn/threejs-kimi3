import { useMemo, useState } from 'react'
import * as THREE from 'three'
import { EffectComposer, Outline, Selection, Select } from '@react-three/postprocessing'
import type { DemoDefinition, DemoSceneProps } from '@/core/types'

const SHAPES = [
  { name: 'box', pos: [-3, 0.5, 0] as const },
  { name: 'sphere', pos: [-1.5, 0.5, 0.8] as const },
  { name: 'knot', pos: [0, 0.6, -0.4] as const },
  { name: 'cone', pos: [1.5, 0.5, 0.8] as const },
  { name: 'icosa', pos: [3, 0.5, 0] as const },
]

function hex(c: string) {
  return parseInt(c.replace('#', ''), 16)
}

function Scene({ params }: DemoSceneProps) {
  const [selected, setSelected] = useState<number>(2)

  const geometries = useMemo(
    () => [
      new THREE.BoxGeometry(0.8, 0.8, 0.8),
      new THREE.SphereGeometry(0.5, 32, 32),
      new THREE.TorusKnotGeometry(0.32, 0.11, 100, 16),
      new THREE.ConeGeometry(0.45, 0.9, 24),
      new THREE.IcosahedronGeometry(0.5, 0),
    ],
    [],
  )

  return (
    <Selection>
      <ambientLight intensity={0.4} />
      <directionalLight position={[4, 6, 3]} intensity={1.2} />
      {/* 地面 */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]}>
        <planeGeometry args={[20, 20]} />
        <meshStandardMaterial color="#11131a" roughness={0.9} />
      </mesh>
      {SHAPES.map((s, i) => (
        <Select key={s.name} enabled={selected === i}>
          <mesh
            geometry={geometries[i]}
            position={[s.pos[0], s.pos[1], s.pos[2]]}
            onClick={(e) => {
              e.stopPropagation()
              setSelected(i)
            }}
          >
            <meshStandardMaterial color={['#38bdf8', '#a78bfa', '#64748b', '#f472b6', '#34d399'][i]} roughness={0.4} metalness={0.2} />
          </mesh>
        </Select>
      ))}
      <EffectComposer autoClear={false} multisampling={4}>
        <Outline
          blur={params.blur as boolean}
          edgeStrength={params.edgeStrength as number}
          width={params.width as number}
          visibleEdgeColor={hex(params.visibleColor as string)}
          hiddenEdgeColor={hex(params.hiddenColor as string)}
          xRay={params.xRay as boolean}
        />
      </EffectComposer>
    </Selection>
  )
}

const demo: DemoDefinition = {
  id: 'postprocess/outline',
  title: 'Outline 选中高亮',
  category: 'postprocess',
  tags: ['outline', 'selection', '编辑器'],
  description: '基于模板缓冲的轮廓描边：点击任意物体高亮，支持遮挡部分透显（xRay）——编辑器点选反馈的标准方案。',
  docs: [
    'Selection/Select 上下文管理选中集合，Outline effect 自动对集合内物体描边',
    'visibleEdgeColor / hiddenEdgeColor 分别控制可见与被遮挡部分的描边色',
    'xRay 开启后被挡住的轮廓也会显示，编辑器必备',
    '本效果将在 Scene Editor（Phase 4）中直接复用',
  ],
  difficulty: 2,
  params: {
    edgeStrength: { type: 'number', label: '描边强度', min: 1, max: 20, step: 0.5, default: 6 },
    width: { type: 'number', label: '描边宽度', min: 200, max: 3000, step: 100, default: 1200 },
    blur: { type: 'boolean', label: '柔化', default: true },
    xRay: { type: 'boolean', label: '遮挡透显', default: true },
    visibleColor: { type: 'color', label: '可见边颜色', default: '#22d3ee' },
    hiddenColor: { type: 'color', label: '遮挡边颜色', default: '#0e7490' },
  },
  camera: { position: [0, 2.6, 6] },
  scene: Scene,
}
export default demo
