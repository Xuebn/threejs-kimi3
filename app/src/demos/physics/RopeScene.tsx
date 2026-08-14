import { createRef, useEffect, useMemo, useRef, type RefObject } from 'react'
import { Physics, RigidBody, CuboidCollider, useSphericalJoint, type RapierRigidBody } from '@react-three/rapier'
import { Grid } from '@react-three/drei'
import type { DemoSceneProps } from '@/core/types'

/** 单个球窝关节：a 的锚点 anchorA ↔ b 的锚点 anchorB */
function Joint({
  a,
  b,
  anchorA,
  anchorB,
}: {
  a: RefObject<RapierRigidBody | null>
  b: RefObject<RapierRigidBody | null>
  anchorA: [number, number, number]
  anchorB: [number, number, number]
}) {
  useSphericalJoint(a as RefObject<RapierRigidBody>, b as RefObject<RapierRigidBody>, [anchorA, anchorB])
  return null
}

const ANCHOR_Y = 6

export default function RopeScene({ params }: DemoSceneProps) {
  const segments = params.segments as number
  const spacing = params.spacing as number
  const gravity = params.gravity as number
  const damping = params.damping as number

  const anchorRef = useRef<RapierRigidBody>(null)
  // 稳定 ref 对象数组：段数变化时重建（配合 Physics key 重挂载）
  const bodyRefs = useMemo(
    () => Array.from({ length: segments }, () => createRef<RapierRigidBody>()),
    [segments],
  )

  // 「拨一下末端」：对最后一个刚体施加冲量
  const poke = params.__poke as number | undefined
  useEffect(() => {
    if (!poke) return
    const last = bodyRefs[segments - 1]?.current
    last?.applyImpulse({ x: 2.5 + segments * 0.15, y: 1.2, z: 2 }, true)
  }, [poke, segments, bodyRefs])

  const colors = useMemo(
    () => Array.from({ length: segments }, (_, i) => `hsl(${190 + (i / segments) * 130}, 80%, ${55 + (i / segments) * 10}%)`),
    [segments],
  )

  return (
    <>
      <ambientLight intensity={0.45} />
      <directionalLight position={[6, 12, 5]} intensity={1.3} />
      <Grid
        position={[0, 0.01, 0]}
        args={[14, 14]}
        cellColor="#1e293b"
        sectionColor="#334155"
        fadeDistance={26}
        infiniteGrid={false}
      />
      <Physics
        key={`${segments}-${spacing}-${gravity}-${damping}-${params.__reset ?? 0}`}
        gravity={[0, -gravity, 0]}
      >
        {/* 顶端固定锚点 */}
        <RigidBody ref={anchorRef} type="fixed" colliders="ball" position={[0, ANCHOR_Y, 0]}>
          <mesh>
            <boxGeometry args={[0.5, 0.24, 0.5]} />
            <meshStandardMaterial color="#64748b" roughness={0.5} metalness={0.6} />
          </mesh>
        </RigidBody>

        {/* 链节：初始水平排列，释放后摆荡 */}
        {Array.from({ length: segments }, (_, i) => (
          <RigidBody
            key={i}
            ref={bodyRefs[i]}
            colliders="ball"
            position={[(i + 1) * spacing, ANCHOR_Y, 0]}
            linearDamping={damping}
            angularDamping={damping * 0.5}
          >
            <mesh castShadow>
              <sphereGeometry args={[Math.min(spacing * 0.42, 0.28), 20, 20]} />
              <meshStandardMaterial
                color={colors[i]}
                roughness={0.3}
                metalness={0.2}
                emissive={colors[i]}
                emissiveIntensity={i === segments - 1 ? 0.5 : 0.12}
              />
            </mesh>
          </RigidBody>
        ))}

        {/* 关节：锚点(0,0,0)→第一节(-spacing,0,0)，此后 (spacing,0,0)→(-spacing,0,0) */}
        {bodyRefs.map((ref, i) =>
          i === 0 ? (
            <Joint key="first" a={anchorRef} b={ref} anchorA={[0, 0, 0]} anchorB={[-spacing, 0, 0]} />
          ) : (
            <Joint key={i} a={bodyRefs[i - 1]} b={ref} anchorA={[spacing, 0, 0]} anchorB={[-spacing, 0, 0]} />
          ),
        )}

        {/* 地面 */}
        <RigidBody type="fixed" colliders={false}>
          <CuboidCollider args={[7, 0.5, 7]} position={[0, -0.5, 0]} />
        </RigidBody>
      </Physics>
    </>
  )
}
