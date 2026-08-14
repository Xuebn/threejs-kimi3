import type { DemoDefinition, DemoCategory } from './types'

import fresnel from '@/demos/shader/Fresnel'
import dissolve from '@/demos/shader/Dissolve'
import hologram from '@/demos/shader/Hologram'
import water from '@/demos/shader/Water'
import fire from '@/demos/shader/Fire'
import galaxy from '@/demos/particle/Galaxy'
import gpuParticles from '@/demos/particle/GPUParticles'
import flowField from '@/demos/particle/FlowField'
import bloom from '@/demos/post/BloomFX'
import outline from '@/demos/post/OutlineFX'
import dof from '@/demos/post/DOF'
import ssao from '@/demos/post/SSAOFX'
import motionBlur from '@/demos/post/MotionBlur'
import energyShield from '@/demos/shader/EnergyShield'
import particleMorph from '@/demos/particle/ParticleMorph'
import occlusionCulling from '@/demos/rendering/OcclusionCulling'
import vehicle from '@/demos/physics/Vehicle'
import armIK from '@/demos/robotics/ArmIK'
import hexapod from '@/demos/robotics/Hexapod'
import fabrik from '@/demos/robotics/Fabrik'
import astar from '@/demos/algorithm/AStar'
import computeParticles from '@/demos/webgpu/ComputeParticles'
import tslMaterial from '@/demos/webgpu/TslMaterial'
import digitalGuide from '@/demos/digitalhuman/Guide'
import instancing from '@/demos/rendering/Instancing'
import lod from '@/demos/rendering/LOD'
import falling from '@/demos/physics/Falling'
import cloth from '@/demos/physics/Cloth'
import rope from '@/demos/physics/Rope'
import boxFlip from '@/demos/transition/BoxFlip'
import glitch from '@/demos/transition/Glitch'
import particleDissolve from '@/demos/transition/ParticleDissolve'
import clothTear from '@/demos/transition/ClothTear'

/** Demo Registry：新增 Demo = 新增文件 + 在这里注册一行 */
const demos: DemoDefinition[] = [
  boxFlip,
  glitch,
  particleDissolve,
  clothTear,
  fresnel,
  dissolve,
  hologram,
  water,
  fire,
  galaxy,
  gpuParticles,
  flowField,
  bloom,
  outline,
  dof,
  ssao,
  instancing,
  lod,
  falling,
  cloth,
  rope,
  vehicle,
  energyShield,
  particleMorph,
  motionBlur,
  occlusionCulling,
  armIK,
  hexapod,
  fabrik,
  astar,
  computeParticles,
  tslMaterial,
  digitalGuide,
]

const registry = new Map(demos.map((d) => [d.id, d]))

export const allDemos = demos
export const getDemo = (id: string | undefined) => (id ? registry.get(id) : undefined)

export function demosByCategory(): Array<[DemoCategory, DemoDefinition[]]> {
  const order: DemoCategory[] = ['transition', 'shader', 'webgpu', 'digital-human', 'particle', 'postprocess', 'physics', 'rendering', 'robotics', 'algorithm']
  return order
    .map((c) => [c, demos.filter((d) => d.category === c)] as [DemoCategory, DemoDefinition[]])
    .filter(([, list]) => list.length > 0)
}

export const CATEGORY_COLORS: Record<DemoCategory, string> = {
  transition: 'from-rose-500/20 to-rose-900/10 border-rose-500/30 text-rose-300',
  shader: 'from-cyan-500/20 to-cyan-900/10 border-cyan-500/30 text-cyan-300',
  particle: 'from-violet-500/20 to-violet-900/10 border-violet-500/30 text-violet-300',
  postprocess: 'from-amber-500/20 to-amber-900/10 border-amber-500/30 text-amber-300',
  physics: 'from-emerald-500/20 to-emerald-900/10 border-emerald-500/30 text-emerald-300',
  rendering: 'from-blue-500/20 to-blue-900/10 border-blue-500/30 text-blue-300',
  robotics: 'from-orange-500/20 to-orange-900/10 border-orange-500/30 text-orange-300',
  algorithm: 'from-teal-500/20 to-teal-900/10 border-teal-500/30 text-teal-300',
  webgpu: 'from-fuchsia-500/20 to-fuchsia-900/10 border-fuchsia-500/30 text-fuchsia-300',
  'digital-human': 'from-pink-500/20 to-pink-900/10 border-pink-500/30 text-pink-300',
}

export const CATEGORY_DOT: Record<DemoCategory, string> = {
  transition: 'bg-rose-400',
  shader: 'bg-cyan-400',
  particle: 'bg-violet-400',
  postprocess: 'bg-amber-400',
  physics: 'bg-emerald-400',
  rendering: 'bg-blue-400',
  robotics: 'bg-orange-400',
  algorithm: 'bg-teal-400',
  webgpu: 'bg-fuchsia-400',
  'digital-human': 'bg-pink-400',
}
