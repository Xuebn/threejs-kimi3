import { lazy } from 'react'
import type { DemoDefinition } from '@/core/types'

/** Rapier（WASM）体积大，场景组件按需懒加载，不进首屏 bundle */
const FallingScene = lazy(() => import('./FallingScene'))

const demo: DemoDefinition = {
  id: 'physics/falling',
  title: 'Falling Objects 千球下落',
  category: 'physics',
  tags: ['rapier', '刚体', 'instancing', '压测'],
  description: 'Rapier 物理引擎驱动的实例化刚体雨：1500 个球体全部参与碰撞模拟，渲染仍只有 1 次 DrawCall。',
  docs: [
    'InstancedRigidBodies：物理刚体与 InstancedMesh 一一对应，引擎每帧回写矩阵',
    '15×15 分层投放避免初始穿透爆炸',
    'restitution（弹性）/ gravity 修改会重建物理世界（key 重挂载）',
    '「重置」按钮通过重挂载恢复初始状态——DemoRegistry 的通用 button 机制',
    '场景组件懒加载：Rapier WASM 只在打开本 Demo 时下载，不拖累首屏',
  ],
  difficulty: 2,
  params: {
    count: { type: 'number', label: '球体数量', min: 100, max: 1500, step: 50, default: 800 },
    restitution: { type: 'number', label: '弹性系数', min: 0, max: 0.9, step: 0.05, default: 0.35 },
    gravity: { type: 'number', label: '重力', min: 1, max: 25, step: 0.5, default: 9.81 },
    reset: { type: 'button', label: '重新投放' },
  },
  camera: { position: [0, 8, 16] },
  scene: FallingScene,
}
export default demo
