import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { Physics, RigidBody, CuboidCollider, useRapier, type RapierRigidBody } from '@react-three/rapier'
import { Grid } from '@react-three/drei'
import type { DemoSceneProps } from '@/core/types'

const WHEEL_CONN: Array<[number, number, number]> = [
  [0.75, -0.05, 0.42], // 前右
  [0.75, -0.05, -0.42], // 前左
  [-0.75, -0.05, 0.42], // 后右
  [-0.75, -0.05, -0.42], // 后左
]
const REST_LENGTH = 0.32
const WHEEL_R = 0.28

function Car({ params }: DemoSceneProps) {
  const { world } = useRapier()
  const chassisRef = useRef<RapierRigidBody>(null)
  const controllerRef = useRef<ReturnType<typeof world.createVehicleController> | null>(null)
  const wheelRefs = useRef<(THREE.Group | null)[]>([])
  const keys = useRef<Record<string, boolean>>({})
  const steer = useRef(0)

  // 键盘
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      keys.current[e.code] = true
    }
    const up = (e: KeyboardEvent) => {
      keys.current[e.code] = false
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
  }, [])

  // 创建载具控制器
  useEffect(() => {
    const chassis = chassisRef.current
    if (!chassis) return
    const controller = world.createVehicleController(chassis)
    for (const conn of WHEEL_CONN) {
      controller.addWheel({ x: conn[0], y: conn[1], z: conn[2] }, { x: 0, y: -1, z: 0 }, { x: 0, y: 0, z: 1 }, REST_LENGTH, WHEEL_R)
    }
    controllerRef.current = controller
    return () => {
      world.removeVehicleController(controller)
      controllerRef.current = null
    }
  }, [world])

  // 重置
  const resetTick = params.__reset as number | undefined
  useEffect(() => {
    if (!resetTick || !chassisRef.current) return
    chassisRef.current.setTranslation({ x: 0, y: 1.4, z: 0 }, true)
    chassisRef.current.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true)
    chassisRef.current.setLinvel({ x: 0, y: 0, z: 0 }, true)
    chassisRef.current.setAngvel({ x: 0, y: 0, z: 0 }, true)
  }, [resetTick])

  const q = useMemo(() => new THREE.Quaternion(), [])
  const v = useMemo(() => new THREE.Vector3(), [])
  const wheelSpin = useRef([0, 0, 0, 0])

  useFrame((_, delta) => {
    const controller = controllerRef.current
    const chassis = chassisRef.current
    if (!controller || !chassis) return

    const stiff = params.suspensionStiffness as number
    const engine = params.engineForce as number
    const maxSteer = params.maxSteer as number
    const awd = params.drive === '四驱'
    for (let i = 0; i < 4; i++) {
      controller.setWheelSuspensionStiffness(i, stiff)
      controller.setWheelSuspensionCompression(i, 2.4)
      controller.setWheelSuspensionRelaxation(i, 4.6)
      controller.setWheelFrictionSlip(i, 1.4)
      controller.setWheelSideFrictionStiffness(i, 1.2)
    }

    // 输入
    const k = keys.current
    const fwd = k['KeyW'] || k['ArrowUp'] ? 1 : 0
    const back = k['KeyS'] || k['ArrowDown'] ? 1 : 0
    const left = k['KeyA'] || k['ArrowLeft'] ? 1 : 0
    const right = k['KeyD'] || k['ArrowRight'] ? 1 : 0
    steer.current += ((left - right) * maxSteer - steer.current) * Math.min(1, delta * 8)
    controller.setWheelSteering(0, steer.current)
    controller.setWheelSteering(1, steer.current)
    const force = (fwd - back) * engine
    // 后驱：2,3 轮；四驱：全部
    controller.setWheelEngineForce(0, awd ? force * 0.5 : 0)
    controller.setWheelEngineForce(1, awd ? force * 0.5 : 0)
    controller.setWheelEngineForce(2, awd ? force * 0.5 : force)
    controller.setWheelEngineForce(3, awd ? force * 0.5 : force)

    controller.updateVehicle(delta)

    // 车轮视觉同步
    const ct = chassis.translation()
    const cr = chassis.rotation()
    q.set(cr.x, cr.y, cr.z, cr.w)
    for (let i = 0; i < 4; i++) {
      const g = wheelRefs.current[i]
      if (!g) continue
      const susp = controller.wheelSuspensionLength(i) ?? REST_LENGTH
      v.set(WHEEL_CONN[i][0], WHEEL_CONN[i][1] - susp, WHEEL_CONN[i][2]).applyQuaternion(q)
      g.position.set(ct.x + v.x, ct.y + v.y, ct.z + v.z)
      const st = controller.wheelSteering(i) ?? 0
      wheelSpin.current[i] += (force * delta) / WHEEL_R * 0.1
      g.quaternion.copy(q)
      g.rotateY(st)
      g.rotateZ(wheelSpin.current[i])
    }
  })

  return (
    <>
      {/* 底盘 */}
      <RigidBody ref={chassisRef} colliders={false} position={[0, 1.4, 0]} mass={120} canSleep={false}>
        <CuboidCollider args={[0.85, 0.22, 0.5]} position={[0, 0, 0]} />
        <mesh castShadow>
          <boxGeometry args={[1.7, 0.42, 1.0]} />
          <meshStandardMaterial color="#f59e0b" roughness={0.35} metalness={0.3} />
        </mesh>
        <mesh position={[-0.15, 0.36, 0]} castShadow>
          <boxGeometry args={[0.85, 0.32, 0.85]} />
          <meshStandardMaterial color="#0f172a" roughness={0.2} metalness={0.6} />
        </mesh>
      </RigidBody>
      {/* 车轮视觉 */}
      {WHEEL_CONN.map((_, i) => (
        <group
          key={i}
          ref={(el) => {
            wheelRefs.current[i] = el
          }}
        >
          <mesh castShadow rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[WHEEL_R, WHEEL_R, 0.24, 20]} />
            <meshStandardMaterial color="#1e293b" roughness={0.6} />
          </mesh>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[WHEEL_R * 0.55, WHEEL_R * 0.55, 0.26, 12]} />
            <meshStandardMaterial color="#94a3b8" roughness={0.3} metalness={0.7} />
          </mesh>
        </group>
      ))}
    </>
  )
}

function Track() {
  return (
    <>
      {/* 地面 */}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[15, 0.5, 15]} position={[0, -0.5, 0]} />
      </RigidBody>
      <Grid position={[0, 0.02, 0]} args={[30, 30]} cellColor="#1e293b" sectionColor="#334155" fadeDistance={40} infiniteGrid={false} />
      {/* 坡道 */}
      <RigidBody type="fixed" colliders={false} position={[4, 0, -3]} rotation={[0, 0, 0.0]}>
        <CuboidCollider args={[2.2, 0.15, 1.6]} position={[0, 0.55, 0]} rotation={[0, 0, -0.35]} />
      </RigidBody>
      <mesh position={[4, 0.55, -3]} rotation={[0, 0, -0.35]}>
        <boxGeometry args={[4.4, 0.3, 3.2]} />
        <meshStandardMaterial color="#334155" roughness={0.8} />
      </mesh>
      {/* 障碍箱 */}
      {[
        [2, 0.4, 3.5],
        [-2.5, 0.4, 2],
        [0, 0.4, -5],
        [-4, 0.4, -1.5],
      ].map((p, i) => (
        <RigidBody key={i} colliders="cuboid" position={p as [number, number, number]} mass={8}>
          <mesh castShadow>
            <boxGeometry args={[0.8, 0.8, 0.8]} />
            <meshStandardMaterial color="#475569" roughness={0.7} />
          </mesh>
        </RigidBody>
      ))}
    </>
  )
}

export default function VehicleScene({ params }: DemoSceneProps) {
  return (
    <>
      <ambientLight intensity={0.5} />
      <directionalLight position={[8, 14, 6]} intensity={1.3} />
      <Physics key={`veh-${params.__reset ?? 0}`} gravity={[0, -9.81, 0]}>
        <Car params={params} />
        <Track />
      </Physics>
    </>
  )
}
