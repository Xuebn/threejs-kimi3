import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { Physics, RigidBody, InstancedRigidBodies, CuboidCollider } from '@react-three/rapier'
import { Grid } from '@react-three/drei'
import type { DemoSceneProps } from '@/core/types'

const color = new THREE.Color()

export default function FallingScene({ params }: DemoSceneProps) {
  const count = params.count as number
  const restitution = params.restitution as number
  const gravity = params.gravity as number
  const meshRef = useRef<THREE.InstancedMesh>(null!)

  // 分层投放：每层 15x15，避免一次堆叠过深
  const instances = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        key: `ball-${i}`,
        position: [
          ((i % 15) - 7) * 0.95 + (Math.random() - 0.5) * 0.4,
          3 + Math.floor(i / 225) * 1.5 + Math.random() * 0.5,
          ((Math.floor(i / 15) % 15) - 7) * 0.95 + (Math.random() - 0.5) * 0.4,
        ] as [number, number, number],
        restitution,
      })),
    [count, restitution],
  )

  useEffect(() => {
    if (!meshRef.current) return
    for (let i = 0; i < count; i++) {
      color.setHSL((i / count + 0.55) % 1, 0.75, 0.55)
      meshRef.current.setColorAt(i, color)
    }
    meshRef.current.instanceColor!.needsUpdate = true
  }, [count])

  return (
    <>
      <ambientLight intensity={0.5} />
      <directionalLight position={[8, 14, 6]} intensity={1.3} />
      <Grid
        position={[0, 0.01, 0]}
        args={[16, 16]}
        cellColor="#1e293b"
        sectionColor="#334155"
        fadeDistance={30}
        infiniteGrid={false}
      />
      <Physics key={`${count}-${restitution}-${gravity}-${params.__reset ?? 0}`} gravity={[0, -gravity, 0]}>
        {/* 固定容器：地面 + 四面墙 */}
        <RigidBody type="fixed" colliders={false}>
          <CuboidCollider args={[8, 0.5, 8]} position={[0, -0.5, 0]} />
          <CuboidCollider args={[8, 5, 0.5]} position={[0, 2.5, 8]} />
          <CuboidCollider args={[8, 5, 0.5]} position={[0, 2.5, -8]} />
          <CuboidCollider args={[0.5, 5, 8]} position={[8, 2.5, 0]} />
          <CuboidCollider args={[0.5, 5, 8]} position={[-8, 2.5, 0]} />
        </RigidBody>
        <InstancedRigidBodies instances={instances} colliders="ball">
          <instancedMesh ref={meshRef} args={[undefined, undefined, count]} frustumCulled={false}>
            <sphereGeometry args={[0.26, 20, 20]} />
            <meshStandardMaterial roughness={0.35} metalness={0.1} />
          </instancedMesh>
        </InstancedRigidBodies>
      </Physics>
    </>
  )
}
