import { useMemo } from 'react'
import { EffectComposer, SSAO } from '@react-three/postprocessing'
import type { DemoDefinition, DemoSceneProps } from '@/core/types'

/**
 * SSAO 屏幕空间环境光遮蔽
 * 大量紧贴/穿插的几何体 + 地面接触缝，AO 强弱一眼可辨
 */
function Scene({ params }: DemoSceneProps) {
  const count = params.count as number

  const boxes = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        // 确定性伪随机（避免每次渲染跳动）
        const r = (n: number) => {
          const x = Math.sin(i * 127.1 + n * 311.7) * 43758.5453
          return x - Math.floor(x)
        }
        const gx = (i % 6) - 2.5
        const gz = Math.floor(i / 6) - Math.floor(count / 12)
        const h = 0.4 + r(1) * 2.2
        return {
          pos: [gx * 1.1 + (r(2) - 0.5) * 0.5, h / 2, gz * 1.1 + (r(3) - 0.5) * 0.5] as [number, number, number],
          scale: [0.5 + r(4) * 0.5, h, 0.5 + r(5) * 0.5] as [number, number, number],
          rot: r(6) * Math.PI,
          color: ['#94a3b8', '#cbd5e1', '#64748b', '#e2e8f0'][i % 4],
        }
      }),
    [count],
  )

  return (
    <>
      <ambientLight intensity={0.5} />
      <directionalLight position={[6, 10, 4]} intensity={1.1} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[24, 24]} />
        <meshStandardMaterial color="#1a2030" roughness={0.9} />
      </mesh>
      {boxes.map((b, i) => (
        <mesh key={i} position={b.pos} scale={b.scale} rotation={[0, b.rot, 0]} castShadow receiveShadow>
          <boxGeometry args={[1, 1, 1]} />
          <meshStandardMaterial color={b.color} roughness={0.75} metalness={0.05} />
        </mesh>
      ))}
      {/* 几个球体穿插在盒子间，制造曲面接触阴影 */}
      {Array.from({ length: 8 }, (_, i) => (
        <mesh key={`s${i}`} position={[((i % 4) - 1.5) * 1.6, 0.45, (Math.floor(i / 4) - 0.5) * 2.4]} castShadow>
          <sphereGeometry args={[0.45, 24, 24]} />
          <meshStandardMaterial color="#38bdf8" roughness={0.4} />
        </mesh>
      ))}

      {params.enabled ? (
        <EffectComposer enableNormalPass>
          <SSAO
            samples={params.samples as number}
            radius={params.radius as number}
            intensity={params.intensity as number}
            luminanceInfluence={params.luminanceInfluence as number}
            worldDistanceThreshold={20}
            worldDistanceFalloff={5}
            worldProximityThreshold={0.4}
            worldProximityFalloff={0.1}
          />
        </EffectComposer>
      ) : null}
    </>
  )
}

const demo: DemoDefinition = {
  id: 'post/ssao',
  title: 'SSAO 环境光遮蔽',
  category: 'postprocess',
  tags: ['ssao', 'ao', '环境光遮蔽', '后期'],
  description: '屏幕空间环境光遮蔽：几何体接触缝与角落处计算遮蔽阴影，大幅增强空间层次感。可开关对比。',
  docs: [
    'SSAO 基于深度+法线缓冲，在每像素周围采样估计遮蔽程度，无需预烘焙',
    'radius（采样半径）控制阴影的"扩散范围"，过大会产生浮空感',
    'intensity 控制遮蔽强度，luminanceInfluence 让亮部少受 AO 影响',
    'worldProximity/Threshold 系列参数抑制远距离物体的错误遮蔽',
    '成本与 samples 成正比——PerfHUD 可观察开关前后的帧率差',
  ],
  difficulty: 2,
  params: {
    enabled: { type: 'boolean', label: '启用 SSAO（对比开关）', default: true },
    count: { type: 'number', label: '盒子数量', min: 12, max: 60, step: 4, default: 36 },
    samples: { type: 'number', label: '采样数', min: 4, max: 32, step: 2, default: 16 },
    radius: { type: 'number', label: '采样半径', min: 0.02, max: 0.5, step: 0.01, default: 0.15 },
    intensity: { type: 'number', label: '强度', min: 0.5, max: 8, step: 0.5, default: 3 },
    luminanceInfluence: { type: 'number', label: '亮度影响', min: 0, max: 1, step: 0.05, default: 0.6 },
  },
  camera: { position: [6, 5, 8] },
  scene: Scene,
}
export default demo
