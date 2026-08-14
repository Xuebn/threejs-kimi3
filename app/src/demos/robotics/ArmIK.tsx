import { useEffect, useState } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { Html, Grid } from '@react-three/drei'
import type { DemoDefinition, DemoSceneProps } from '@/core/types'
import { EnvMap, StudioLights } from '@/core/EnvMap'
import { DragTarget } from '@/core/DragTarget'

const SHOULDER_Y = 0.55

/** 两骨解析 IK：返回 [肩角, 肘弯角]（弧度，本地 XZ→XY 平面） */
function solveTwoBone(r: number, h: number, L1: number, L2: number): [number, number] {
  let D = Math.hypot(r, h)
  D = Math.min(Math.max(D, Math.abs(L1 - L2) + 0.001), L1 + L2 - 0.001)
  const aim = Math.atan2(h, r)
  const cosB = Math.min(Math.max((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1), 1)
  const shoulder = aim + Math.acos(cosB)
  const cosC = Math.min(Math.max((L1 * L1 + L2 * L2 - D * D) / (2 * L1 * L2), -1), 1)
  const elbow = -(Math.PI - Math.acos(cosC))
  return [shoulder, elbow]
}

function Arm({ yaw, shoulder, elbow, L1, L2, showAngles }: {
  yaw: number; shoulder: number; elbow: number; L1: number; L2: number; showAngles: boolean
}) {
  const deg = (r: number) => ((r * 180) / Math.PI).toFixed(0)
  return (
    <group>
      {/* 底座 */}
      <mesh position={[0, 0.15, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.55, 0.7, 0.3, 32]} />
        <meshStandardMaterial color="#334155" roughness={0.4} metalness={0.8} />
      </mesh>
      {/* 转台（绕 Y） */}
      <group rotation={[0, yaw, 0]}>
        <mesh position={[0, 0.42, 0]} castShadow>
          <cylinderGeometry args={[0.32, 0.4, 0.28, 24]} />
          <meshStandardMaterial color="#f59e0b" roughness={0.35} metalness={0.6} />
        </mesh>
        {/* 肩 → 上臂（本地 +X 方向，绕 Z 抬升） */}
        <group position={[0, SHOULDER_Y, 0]} rotation={[0, 0, shoulder]}>
          <mesh position={[L1 / 2, 0, 0]} castShadow>
            <boxGeometry args={[L1, 0.22, 0.26]} />
            <meshStandardMaterial color="#e2e8f0" roughness={0.3} metalness={0.7} />
          </mesh>
          <mesh position={[L1 / 2, 0.14, 0]}>
            <boxGeometry args={[L1 * 0.7, 0.04, 0.12]} />
            <meshStandardMaterial color="#22d3ee" emissive="#22d3ee" emissiveIntensity={0.6} roughness={0.3} />
          </mesh>
          {showAngles && (
            <Html position={[0, 0.35, 0]} center style={{ pointerEvents: 'none' }}>
              <div style={{ color: '#22d3ee', fontSize: 11, background: 'rgba(0,0,0,.6)', padding: '2px 6px', borderRadius: 6, whiteSpace: 'nowrap' }}>
                肩 {deg(shoulder)}°
              </div>
            </Html>
          )}
          {/* 肘 → 前臂 */}
          <group position={[L1, 0, 0]} rotation={[0, 0, elbow]}>
            <mesh castShadow>
              <sphereGeometry args={[0.17, 20, 20]} />
              <meshStandardMaterial color="#f59e0b" roughness={0.35} metalness={0.6} />
            </mesh>
            <mesh position={[L2 / 2, 0, 0]} castShadow>
              <boxGeometry args={[L2, 0.16, 0.2]} />
              <meshStandardMaterial color="#cbd5e1" roughness={0.3} metalness={0.7} />
            </mesh>
            {showAngles && (
              <Html position={[0, 0.3, 0]} center style={{ pointerEvents: 'none' }}>
                <div style={{ color: '#a78bfa', fontSize: 11, background: 'rgba(0,0,0,.6)', padding: '2px 6px', borderRadius: 6, whiteSpace: 'nowrap' }}>
                  肘 {deg(elbow)}°
                </div>
              </Html>
            )}
            {/* 末端执行器 */}
            <group position={[L2, 0, 0]}>
              <mesh castShadow>
                <sphereGeometry args={[0.12, 16, 16]} />
                <meshStandardMaterial color="#22d3ee" emissive="#22d3ee" emissiveIntensity={0.9} roughness={0.2} />
              </mesh>
            </group>
          </group>
        </group>
      </group>
    </group>
  )
}

function Scene({ params }: DemoSceneProps) {
  const L1 = params.upperLen as number
  const L2 = params.foreLen as number
  const mode = params.mode as string
  const [target, setTarget] = useState<[number, number, number]>([1.6, params.targetY as number, 0.8])
  const targetY = params.targetY as number
  useEffect(() => {
    setTarget((t) => [t[0], targetY, t[2]])
  }, [targetY])

  useFrame(({ clock }) => {
    if (mode === '自动画圆') {
      const t = clock.elapsedTime * 0.6
      setTarget((prev) => {
        const nx = Math.cos(t) * 1.7
        const nz = Math.sin(t) * 1.7
        return Math.abs(prev[0] - nx) > 1e-3 || Math.abs(prev[2] - nz) > 1e-3 ? [nx, targetY, nz] : prev
      })
    }
  })

  // 计算姿态
  let yaw: number, shoulder: number, elbow: number
  if (mode === 'FK 关节角') {
    const d2r = Math.PI / 180
    yaw = (params.fkYaw as number) * d2r
    shoulder = (params.fkShoulder as number) * d2r
    elbow = (params.fkElbow as number) * d2r
  } else {
    yaw = Math.atan2(-target[2], target[0])
    const r = Math.hypot(target[0], target[2])
    const h = target[1] - SHOULDER_Y
    ;[shoulder, elbow] = solveTwoBone(r, h, L1, L2)
  }

  return (
    <>
      <EnvMap />
      <StudioLights />
      <Grid position={[0, 0.01, 0]} args={[12, 12]} cellColor="#1e293b" sectionColor="#334155" fadeDistance={22} infiniteGrid={false} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[12, 12]} />
        <meshStandardMaterial color="#0b1220" roughness={0.9} metalness={0.1} />
      </mesh>

      <Arm yaw={yaw} shoulder={shoulder} elbow={elbow} L1={L1} L2={L2} showAngles={params.showAngles as boolean} />

      {mode !== 'FK 关节角' && (
        <>
          <DragTarget position={target} onChange={setTarget} />
          {/* 可达范围参考圈 */}
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
            <ringGeometry args={[L1 + L2 - 0.02, L1 + L2, 64]} />
            <meshBasicMaterial color="#22d3ee" transparent opacity={0.25} side={THREE.DoubleSide} />
          </mesh>
        </>
      )}
    </>
  )
}

const demo: DemoDefinition = {
  id: 'robotics/arm-ik',
  title: 'Robot Arm 机械臂 IK/FK',
  category: 'robotics',
  tags: ['IK', 'FK', '解析解', '两骨链', '拖拽'],
  description: '三自由度机械臂：解析解 IK（余弦定理两骨链）拖动目标球实时跟随，可切换 FK 关节角模式与自动画圆。',
  docs: [
    'IK 分层求解：底座偏航 yaw = atan2(-z, x) 把目标转到机械臂平面，平面内退化为两骨链',
    '两骨解析解：余弦定理求肩/肘角，O(1) 无迭代——工业机械臂首选，CCDIKSolver 是迭代派的替代',
    '肘部有两种构型（elbow up/down），本例固定 elbow-up，换符号即切换',
    '可达域：|L1-L2| ≤ D ≤ L1+L2，地面白圈 = 最大可达半径',
    'FK 模式：直接给定三关节角——对比"摆姿势"(FK) 与"拖目标"(IK) 两种工作流',
  ],
  difficulty: 3,
  params: {
    mode: { type: 'select', label: '模式', options: ['IK 拖拽目标', 'FK 关节角', '自动画圆'], default: 'IK 拖拽目标' },
    upperLen: { type: 'number', label: '上臂长', min: 0.8, max: 1.8, step: 0.1, default: 1.2 },
    foreLen: { type: 'number', label: '前臂长', min: 0.6, max: 1.6, step: 0.1, default: 1.0 },
    targetY: { type: 'number', label: '目标高度', min: 0.2, max: 2.2, step: 0.1, default: 0.8 },
    showAngles: { type: 'boolean', label: '显示关节角', default: true },
    fkYaw: { type: 'number', label: 'FK 底座偏航°', min: -180, max: 180, step: 1, default: -40 },
    fkShoulder: { type: 'number', label: 'FK 肩角°', min: -30, max: 150, step: 1, default: 55 },
    fkElbow: { type: 'number', label: 'FK 肘角°', min: -150, max: 0, step: 1, default: -70 },
  },
  camera: { position: [3.2, 2.6, 4.2] },
  scene: Scene,
}
export default demo
