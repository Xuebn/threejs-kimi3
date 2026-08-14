import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { Grid } from '@react-three/drei'
import type { DemoDefinition, DemoSceneProps } from '@/core/types'
import { EnvMap, StudioLights } from '@/core/EnvMap'

/**
 * 六足行走（procedural gait）
 * 三脚步态：{FL, MR, BL} 与 {FR, ML, BR} 两组交替
 * 每腿 = 水平外展 + 两骨解析 IK，足端落地即"种"在地面，超出步幅则抬起重种
 */

const FEMUR = 0.62
const TIBIA = 0.95
const OUT = 0.5 // 腿根外展距离
const WALK_R = 3.2 // 绕场半径

// 障碍地形：固定几个平台（x, z, w, d, top）
// 障碍位于行走圆轨道（R=3.2）上，机身必须翻越
const OBSTACLES: Array<[number, number, number, number, number]> = [
  [3.05, -0.95, 1.7, 1.5, 0.3],
  [-2.55, 1.9, 1.7, 1.5, 0.45],
  [-0.6, -3.1, 1.6, 1.4, 0.22],
]

function terrainHeight(x: number, z: number, obstacles: boolean): number {
  if (!obstacles) return 0
  for (const [cx, cz, w, d, top] of OBSTACLES) {
    if (Math.abs(x - cx) < w / 2 && Math.abs(z - cz) < d / 2) return top
  }
  return 0
}

interface Leg {
  hipLocal: THREE.Vector3 // 机身局部坐标
  planted: THREE.Vector3 // 世界坐标
  from: THREE.Vector3
  to: THREE.Vector3
  swing: number // 1=站立, <1=摆动进度
  group: 0 | 1
  side: 1 | -1
  foot: THREE.Vector3 // 当前足端（渲染用）
}

const _UP = new THREE.Vector3(0, 1, 0)
/** 两骨 IK：求膝关节位置（腿平面内、膝盖恒朝上） */
function solveKnee(hip: THREE.Vector3, foot: THREE.Vector3, outward: THREE.Vector3, out: THREE.Vector3): void {
  const rawDist = hip.distanceTo(foot)
  const d = Math.min(Math.max(rawDist, Math.abs(FEMUR - TIBIA) + 0.01), FEMUR + TIBIA - 0.01)
  const n = foot.clone().sub(hip).divideScalar(Math.max(rawDist, 1e-6)) // 必须单位化
  // 腿平面法线：n × up；n 接近竖直时退化，用腿根外展方向兜底
  const m = new THREE.Vector3().crossVectors(n, _UP)
  if (m.lengthSq() < 1e-4) m.copy(outward)
  m.normalize()
  // 平面内与 n 垂直的方向，取朝上的分量 → 膝盖必然上弯（昆虫式）
  const perp = new THREE.Vector3().crossVectors(m, n).normalize()
  if (perp.y < 0) perp.negate()
  const cosA = Math.min(Math.max((FEMUR * FEMUR + d * d - TIBIA * TIBIA) / (2 * FEMUR * d), -1), 1)
  const a = Math.acos(cosA)
  const kneeDir = n.multiplyScalar(Math.cos(a)).addScaledVector(perp, Math.sin(a))
  out.copy(hip).addScaledVector(kneeDir, FEMUR)
}

function Scene({ params }: DemoSceneProps) {
  const bodyRef = useRef<THREE.Group>(null!)
  const legMeshes = useRef<Array<{ femur: THREE.Mesh | null; tibia: THREE.Mesh | null; foot: THREE.Mesh | null }>>([])
  const angle = useRef(0)

  const legs = useMemo<Leg[]>(() => {
    // 顺序: 0=FL 1=FR 2=ML 3=MR 4=BL 5=BR（三脚步态分组 {0,3,4} {1,2,5}）
    const defs: Array<[number, number, 0 | 1, 1 | -1]> = [
      [0.55, 0.34, 0, 1], [0.55, -0.34, 1, -1],
      [0, 0.38, 1, 1], [0, -0.38, 0, -1],
      [-0.55, 0.34, 0, 1], [-0.55, -0.34, 1, -1],
    ]
    // 初始落点 = 机身初始位姿 (WALK_R, y, 0) @ yaw=-π/2 下的髋部 + 外展
    const yaw0 = -Math.PI / 2
    const rot = (v: THREE.Vector3) =>
      new THREE.Vector3(v.x * Math.cos(yaw0) + v.z * Math.sin(yaw0), 0, -v.x * Math.sin(yaw0) + v.z * Math.cos(yaw0))
    return defs.map(([x, z, group, side]) => {
      const hipL = new THREE.Vector3(x, 0, z)
      const hipW = rot(hipL).add(new THREE.Vector3(WALK_R, 0, 0))
      const out = rot(hipL.clone().normalize()).multiplyScalar(OUT)
      const p = hipW.clone().add(out)
      return {
        hipLocal: hipL,
        planted: p.clone(),
        from: new THREE.Vector3(),
        to: new THREE.Vector3(),
        swing: 1,
        group,
        side,
        foot: p.clone(),
      }
    })
  }, [])

  const tmp = useMemo(() => ({
    hip: new THREE.Vector3(), knee: new THREE.Vector3(), outward: new THREE.Vector3(),
    rest: new THREE.Vector3(), bodyPos: new THREE.Vector3(), bodyQ: new THREE.Quaternion(),
    up: new THREE.Vector3(0, 1, 0), fwd: new THREE.Vector3(), mid: new THREE.Vector3(),
    dir: new THREE.Vector3(),
  }), [])

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const speed = params.speed as number
    const stepLen = params.stepLen as number
    const liftH = params.liftH as number
    const rideH = params.rideH as number
    const obstacles = params.terrain === '障碍地形'
    const swingSpeed = params.swingSpeed as number

    // 机身沿圆轨道前进
    angle.current += dt * speed * 0.35
    const a = angle.current
    const bx = Math.cos(a) * WALK_R
    const bz = Math.sin(a) * WALK_R
    const yaw = -a - Math.PI / 2 // 机身 +X 对准运动切线方向

    // 先更新腿（用上一帧机身位姿）
    const body = bodyRef.current
    tmp.bodyPos.set(bx, body.position.y, bz)
    tmp.bodyQ.setFromAxisAngle(tmp.up, yaw)
    body.updateMatrixWorld()

    let plantedSumY = 0
    let plantedCount = 0
    let frontY = 0, backY = 0, leftY = 0, rightY = 0
    let frontN = 0, backN = 0, leftN = 0, rightN = 0

    const swingingGroups = [false, false]
    for (const leg of legs) if (leg.swing < 1) swingingGroups[leg.group] = true

    legs.forEach((leg, i) => {
      // 髋部世界坐标
      tmp.hip.copy(leg.hipLocal).applyQuaternion(tmp.bodyQ).add(tmp.bodyPos)
      // 期望落点：髋部向外 + 向运动前方引出半步
      tmp.outward.copy(leg.hipLocal).setY(0).normalize().applyQuaternion(tmp.bodyQ)
      tmp.fwd.set(-Math.sin(a), 0, Math.cos(a))
      tmp.rest.copy(tmp.hip).addScaledVector(tmp.outward, OUT).addScaledVector(tmp.fwd, stepLen * 0.6)
      tmp.rest.y = terrainHeight(tmp.rest.x, tmp.rest.z, obstacles)

      // 触发摆动：落点偏差过大且同组允许
      const dx = tmp.rest.x - leg.planted.x
      const dz = tmp.rest.z - leg.planted.z
      if (leg.swing >= 1 && !swingingGroups[leg.group] && dx * dx + dz * dz > stepLen * stepLen) {
        leg.swing = 0
        leg.from.copy(leg.planted)
        leg.to.copy(tmp.rest)
        swingingGroups[leg.group] = true
      }
      // 摆动推进
      if (leg.swing < 1) {
        leg.swing = Math.min(1, leg.swing + dt * swingSpeed)
        const p = leg.swing
        leg.foot.lerpVectors(leg.from, leg.to, p)
        leg.foot.y += Math.sin(p * Math.PI) * liftH
        if (leg.swing >= 1) leg.planted.copy(leg.to)
      } else {
        leg.foot.copy(leg.planted)
      }

      // 机身姿态采样
      if (leg.swing >= 1) {
        plantedSumY += leg.planted.y
        plantedCount++
        if (leg.hipLocal.x > 0.3) { frontY += leg.planted.y; frontN++ }
        if (leg.hipLocal.x < -0.3) { backY += leg.planted.y; backN++ }
        if (leg.side > 0) { leftY += leg.planted.y; leftN++ } else { rightY += leg.planted.y; rightN++ }
      }

      // IK 求膝
      solveKnee(tmp.hip, leg.foot, tmp.outward, tmp.knee)
      const meshes = legMeshes.current[i]
      if (meshes?.femur) orientSegment(meshes.femur, tmp.hip, tmp.knee)
      if (meshes?.tibia) orientSegment(meshes.tibia, tmp.knee, leg.foot)
      if (meshes?.foot) meshes.foot.position.copy(leg.foot)
    })

    // 机身高度与俯仰/侧倾（贴合地形）
    const groundY = plantedCount ? plantedSumY / plantedCount : 0
    const targetH = groundY + rideH
    body.position.set(bx, THREE.MathUtils.lerp(body.position.y, targetH, 0.08), bz)
    const f = frontN ? frontY / frontN : groundY
    const b = backN ? backY / backN : groundY
    const l = leftN ? leftY / leftN : groundY
    const r = rightN ? rightY / rightN : groundY
    const pitch = Math.atan2(b - f, 1.1) * 0.7
    const roll = Math.atan2(r - l, 0.76) * 0.7
    const qYaw = new THREE.Quaternion().setFromAxisAngle(tmp.up, yaw)
    const qPitch = new THREE.Quaternion().setFromAxisAngle(tmp.dir.set(0, 0, 1), pitch)
    const qRoll = new THREE.Quaternion().setFromAxisAngle(tmp.dir.set(1, 0, 0), roll)
    body.quaternion.slerp(qYaw.multiply(qPitch).multiply(qRoll), 0.1)
  })

  return (
    <>
      <EnvMap />
      <StudioLights />
      <Grid position={[0, 0.01, 0]} args={[12, 12]} cellColor="#1e293b" sectionColor="#334155" fadeDistance={24} infiniteGrid={false} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[12, 12]} />
        <meshStandardMaterial color="#0b1220" roughness={0.9} />
      </mesh>
      {/* 障碍平台 */}
      {params.terrain === '障碍地形' &&
        OBSTACLES.map(([x, z, w, d, top], i) => (
          <mesh key={i} position={[x, top / 2, z]} castShadow receiveShadow>
            <boxGeometry args={[w, top, d]} />
            <meshStandardMaterial color="#1e293b" roughness={0.8} />
          </mesh>
        ))}

      {/* 机身 */}
      <group ref={bodyRef} position={[WALK_R, params.rideH as number, 0]}>
        <mesh castShadow>
          <boxGeometry args={[1.5, 0.28, 0.85]} />
          <meshStandardMaterial color="#475569" roughness={0.35} metalness={0.7} />
        </mesh>
        <mesh position={[0.55, 0.1, 0]} castShadow>
          <boxGeometry args={[0.5, 0.2, 0.6]} />
          <meshStandardMaterial color="#334155" roughness={0.4} metalness={0.6} />
        </mesh>
        {/* 双眼 */}
        <mesh position={[0.78, 0.14, 0.15]}>
          <sphereGeometry args={[0.06, 12, 12]} />
          <meshStandardMaterial color="#22d3ee" emissive="#22d3ee" emissiveIntensity={2} />
        </mesh>
        <mesh position={[0.78, 0.14, -0.15]}>
          <sphereGeometry args={[0.06, 12, 12]} />
          <meshStandardMaterial color="#22d3ee" emissive="#22d3ee" emissiveIntensity={2} />
        </mesh>
        {/* 背部警示灯 */}
        <mesh position={[0, 0.2, 0]}>
          <boxGeometry args={[0.5, 0.06, 0.2]} />
          <meshStandardMaterial color="#f59e0b" emissive="#f59e0b" emissiveIntensity={1.2} />
        </mesh>
      </group>

      {/* 六条腿（世界坐标驱动） */}
      {legs.map((_, i) => (
        <group key={i}>
          <mesh
            ref={(el) => { legMeshes.current[i] = { ...legMeshes.current[i], femur: el } }}
            castShadow
          >
            <cylinderGeometry args={[0.05, 0.04, 1, 8]} />
            <meshStandardMaterial color="#94a3b8" roughness={0.35} metalness={0.7} />
          </mesh>
          <mesh
            ref={(el) => { legMeshes.current[i] = { ...legMeshes.current[i], tibia: el } }}
            castShadow
          >
            <cylinderGeometry args={[0.04, 0.025, 1, 8]} />
            <meshStandardMaterial color="#f59e0b" roughness={0.4} metalness={0.5} />
          </mesh>
          <mesh
            ref={(el) => { legMeshes.current[i] = { ...legMeshes.current[i], foot: el } }}
          >
            <sphereGeometry args={[0.055, 10, 10]} />
            <meshStandardMaterial color="#22d3ee" emissive="#22d3ee" emissiveIntensity={0.8} />
          </mesh>
        </group>
      ))}
    </>
  )
}

/** 把单位长度圆柱（Y 轴）对齐到 a→b 线段 */
const _segDir = new THREE.Vector3()
const _segMid = new THREE.Vector3()
const _segQ = new THREE.Quaternion()
const _Y = new THREE.Vector3(0, 1, 0)
function orientSegment(mesh: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3) {
  _segDir.subVectors(b, a)
  const len = _segDir.length()
  if (len < 1e-6) return
  _segMid.addVectors(a, b).multiplyScalar(0.5)
  mesh.position.copy(_segMid)
  _segQ.setFromUnitVectors(_Y, _segDir.normalize())
  mesh.quaternion.copy(_segQ)
  mesh.scale.set(1, len, 1)
}

const demo: DemoDefinition = {
  id: 'robotics/hexapod',
  title: 'Hexapod 六足行走',
  category: 'robotics',
  tags: ['步态', 'tripod gait', 'IK 腿', '地形适应', '程序化动画'],
  description: '程序化六足机器人：三脚步态交替行进，每条腿两骨解析 IK，机身随地形俯仰侧倾，可爬楼梯障碍。',
  docs: [
    '三脚步态：{前左,中右,后左} 与 {前右,中左,后右} 两组交替支撑——自然界最稳定的六足步态',
    '足端状态机：站立(种在地面) → 偏差超步幅 → 摆动(正弦抬腿弧) → 重种，全程无关键帧',
    '机身姿态：由支撑足高度拟合平面，得出俯仰/侧倾——过障碍时自然倾斜',
    '每腿独立两骨解析 IK（Rodrigues 旋转求膝位置），与机械臂同一套数学',
    '全部程序化生成，无骨骼绑定——参数化教学比外部 rigged 模型更合适',
  ],
  difficulty: 3,
  params: {
    speed: { type: 'number', label: '行走速度', min: 0, max: 2, step: 0.1, default: 0.9 },
    stepLen: { type: 'number', label: '步幅阈值', min: 0.15, max: 0.8, step: 0.05, default: 0.4 },
    liftH: { type: 'number', label: '抬脚高度', min: 0.05, max: 0.5, step: 0.05, default: 0.22 },
    rideH: { type: 'number', label: '机身高度', min: 0.3, max: 0.9, step: 0.05, default: 0.55 },
    swingSpeed: { type: 'number', label: '摆腿速度', min: 2, max: 10, step: 0.5, default: 5 },
    terrain: { type: 'select', label: '地形', options: ['平地', '障碍地形'], default: '障碍地形' },
  },
  camera: { position: [4.5, 3.2, 5.5] },
  scene: Scene,
}
export default demo
