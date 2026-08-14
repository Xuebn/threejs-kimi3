import type { ComponentType } from 'react'

/** Demo 参数定义（schema 化，自动生成 Leva 面板） */
export type ParamDef =
  | { type: 'number'; label?: string; min: number; max: number; step: number; default: number }
  | { type: 'color'; label?: string; default: string }
  | { type: 'boolean'; label?: string; default: boolean }
  | { type: 'select'; label?: string; options: string[]; default: string }
  | { type: 'button'; label: string }

export type DemoCategory =
  | 'shader'
  | 'particle'
  | 'postprocess'
  | 'physics'
  | 'rendering'
  | 'transition'
  | 'robotics'
  | 'algorithm'
  | 'webgpu'
  | 'digital-human'

export const CATEGORY_META: Record<DemoCategory, { title: string; icon: string }> = {
  shader: { title: 'Shader', icon: 'Sparkles' },
  particle: { title: '粒子', icon: 'Stars' },
  postprocess: { title: '后期处理', icon: 'Aperture' },
  physics: { title: '物理', icon: 'Atom' },
  rendering: { title: '高级渲染', icon: 'Boxes' },
  transition: { title: '转场动画', icon: 'Clapperboard' },
  robotics: { title: '机器人', icon: 'Bot' },
  algorithm: { title: '算法', icon: 'Route' },
  webgpu: { title: 'WebGPU', icon: 'Cpu' },
  'digital-human': { title: '数字人', icon: 'UserRound' },
}

export type DemoParams = Record<string, number | string | boolean | (() => void)>

export interface DemoSceneProps {
  params: DemoParams
}

/** Demo 定义：注册即得路由/Gallery 卡片/参数面板/性能 HUD/文档 */
export interface DemoDefinition {
  id: string
  title: string
  category: DemoCategory
  tags: string[]
  description: string
  /** 文档要点（原理/关键技术） */
  docs: string[]
  difficulty: 1 | 2 | 3
  params: Record<string, ParamDef>
  camera?: { position: [number, number, number]; fov?: number }
  /** 'webgpu' 时用 WebGPURenderer（无 WebGPU 环境自动 forceWebGL 回退） */
  renderer?: 'webgpu'
  scene: ComponentType<DemoSceneProps>
}
