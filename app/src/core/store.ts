import { create } from 'zustand'

export interface PerfStats {
  fps: number
  ms: number
  calls: number
  triangles: number
  geometries: number
  textures: number
  memoryMB: number
}

interface PerfStore extends PerfStats {
  set: (s: Partial<PerfStats>) => void
}

/** 性能数据走独立 store，500ms 节流更新，不进高频 React 渲染 */
export const usePerfStore = create<PerfStore>((set) => ({
  fps: 0,
  ms: 0,
  calls: 0,
  triangles: 0,
  geometries: 0,
  textures: 0,
  memoryMB: 0,
  set: (s) => set(s),
}))
