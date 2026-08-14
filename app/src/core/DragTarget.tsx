import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useThree } from '@react-three/fiber'
import type { ThreeEvent } from '@react-three/fiber'

/**
 * 可拖拽目标球 — 在 y=position[1] 的水平面上拖动
 * 拖拽期间自动禁用 OrbitControls
 */
export function DragTarget({
  position,
  onChange,
  color = '#f59e0b',
  radius = 0.2,
}: {
  position: [number, number, number]
  onChange: (p: [number, number, number]) => void
  color?: string
  radius?: number
}) {
  const camera = useThree((s) => s.camera)
  const gl = useThree((s) => s.gl)
  const controls = useThree((s) => s.controls) as unknown as { enabled: boolean } | null
  const dragging = useRef(false)
  const ray = useMemo(() => new THREE.Raycaster(), [])
  const plane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), [])
  const hit = useMemo(() => new THREE.Vector3(), [])
  const ndc = useMemo(() => new THREE.Vector2(), [])

  const moveTo = (clientX: number, clientY: number) => {
    const rect = gl.domElement.getBoundingClientRect()
    ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1)
    ray.setFromCamera(ndc, camera)
    plane.constant = -position[1]
    if (ray.ray.intersectPlane(plane, hit)) onChange([hit.x, position[1], hit.z])
  }

  return (
    <mesh
      position={position}
      onPointerDown={(e: ThreeEvent<PointerEvent>) => {
        e.stopPropagation()
        dragging.current = true
        ;(e.target as Element).setPointerCapture(e.pointerId)
        if (controls) controls.enabled = false
        moveTo(e.clientX, e.clientY)
      }}
      onPointerMove={(e: ThreeEvent<PointerEvent>) => {
        if (dragging.current) moveTo(e.clientX, e.clientY)
      }}
      onPointerUp={(e: ThreeEvent<PointerEvent>) => {
        dragging.current = false
        ;(e.target as Element).releasePointerCapture?.(e.pointerId)
        if (controls) controls.enabled = true
      }}
    >
      <sphereGeometry args={[radius, 24, 24]} />
      <meshStandardMaterial
        color={color}
        emissive={color}
        emissiveIntensity={0.7}
        roughness={0.3}
        metalness={0.2}
      />
    </mesh>
  )
}
