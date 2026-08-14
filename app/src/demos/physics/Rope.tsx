import { lazy } from 'react'
import type { DemoDefinition } from '@/core/types'

/** Rapier（WASM）体积大，场景组件按需懒加载 */
const RopeScene = lazy(() => import('./RopeScene'))

const demo: DemoDefinition = {
  id: 'physics/rope',
  title: 'Rope / Chain 摆链',
  category: 'physics',
  tags: ['rapier', '关节', 'spherical joint', '约束'],
  description: '球窝关节（Spherical Joint）串起的刚体链：顶端固定，初始水平释放后在重力下摆荡，可给末端施加冲量。',
  docs: [
    'useSphericalJoint(a, b, [anchorA, anchorB])：锚点定义在各自刚体的局部坐标系',
    '链条初始水平摆放，重力作用下自然下摆——观察约束求解器的稳定性',
    '「拨一下末端」对最后一个刚体施加冲量，波沿链条向回传播',
    '段数/节距/重力修改会重建物理世界（key 重挂载）',
    '线性阻尼让摆动逐渐收敛，调 0 可观察近似无阻尼的长时间摆动',
  ],
  difficulty: 2,
  params: {
    segments: { type: 'number', label: '链节数', min: 4, max: 20, step: 1, default: 12 },
    spacing: { type: 'number', label: '节距', min: 0.3, max: 1.0, step: 0.05, default: 0.55 },
    gravity: { type: 'number', label: '重力', min: 1, max: 25, step: 0.5, default: 9.81 },
    damping: { type: 'number', label: '线性阻尼', min: 0, max: 2, step: 0.05, default: 0.1 },
    poke: { type: 'button', label: '拨一下末端' },
    reset: { type: 'button', label: '重置' },
  },
  camera: { position: [0, 5.5, 11] },
  scene: RopeScene,
}
export default demo
