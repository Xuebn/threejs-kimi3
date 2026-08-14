import { lazy } from 'react'
import type { DemoDefinition } from '@/core/types'

/** Rapier（WASM）体积大，场景组件按需懒加载 */
const VehicleScene = lazy(() => import('./VehicleScene'))

const demo: DemoDefinition = {
  id: 'physics/vehicle',
  title: 'Vehicle 载具驾驶',
  category: 'physics',
  tags: ['rapier', 'raycast vehicle', '悬挂', '键盘驾驶'],
  description: 'Rapier 射线载具：车身刚体 + 4 条射线悬挂模拟轮胎，WASD/方向键驾驶，含坡道与障碍场地。',
  docs: [
    'DynamicRayCastVehicleController：rapier 原生载具控制器，轮胎不与地面碰撞，用射线长度模拟悬挂压缩',
    '每条悬挂独立参数：刚度/压缩阻尼/回弹阻尼/摩擦滑移——过弯侧倾来自悬挂的自然物理',
    '键盘状态用 window 监听收集在 ref 中，useFrame 内设置引擎力与转向角',
    'updateVehicle(dt) 每帧手动调用，在世界步进时把轮胎力写入车身刚体速度',
    '车轮视觉位置 = 底盘变换 × (连接点 + 悬挂方向 × 当前悬挂长度)',
  ],
  difficulty: 3,
  params: {
    engineForce: { type: 'number', label: '引擎力', min: 5, max: 60, step: 1, default: 28 },
    maxSteer: { type: 'number', label: '最大转向角', min: 0.15, max: 0.7, step: 0.05, default: 0.45 },
    suspensionStiffness: { type: 'number', label: '悬挂刚度', min: 10, max: 45, step: 1, default: 26 },
    drive: { type: 'select', label: '驱动方式', options: ['后驱', '四驱'], default: '后驱' },
    reset: { type: 'button', label: '重置车辆' },
  },
  camera: { position: [9, 6, 12] },
  scene: VehicleScene,
}
export default demo
