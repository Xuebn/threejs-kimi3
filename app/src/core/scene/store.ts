import { create } from 'zustand'
import type {
  SceneDefinition,
  SceneObjectDef,
  MeshDef,
  ModelDef,
  LightDef,
  GeoType,
  LightType,
  TransformDef,
} from './types'
import { defaultTransform, emptyScene } from './types'
import { getAsset } from './assets'

const STORAGE_KEY = 'vizlab.editor.scene'

const GEO_LABEL: Record<GeoType, string> = {
  box: '立方体',
  sphere: '球体',
  cylinder: '圆柱',
  torus: '圆环',
  torusKnot: '环面纽结',
  cone: '圆锥',
  icosahedron: '二十面体',
  plane: '平面',
}
const LIGHT_LABEL: Record<LightType, string> = {
  directional: '方向光',
  point: '点光源',
  spot: '聚光灯',
}

function uid() {
  return Math.random().toString(36).slice(2, 9)
}

function loadInitial(): SceneDefinition {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (parsed && Array.isArray(parsed.objects)) return parsed as SceneDefinition
    }
  } catch {
    /* ignore */
  }
  // 默认示例场景
  const base = emptyScene()
  base.objects = [
    {
      id: uid(),
      kind: 'mesh',
      name: '环面纽结',
      geo: 'torusKnot',
      transform: { position: [0, 1.2, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
      material: { color: '#38bdf8', roughness: 0.3, metalness: 0.4 },
      visible: true,
    } as MeshDef,
    {
      id: uid(),
      kind: 'light',
      name: '方向光',
      lightType: 'directional',
      transform: { position: [4, 6, 3], rotation: [0, 0, 0], scale: [1, 1, 1] },
      color: '#ffffff',
      intensity: 1.6,
      visible: true,
    } as LightDef,
  ]
  return base
}

interface EditorStore {
  scene: SceneDefinition
  selectedId: string | null
  gizmoMode: 'translate' | 'rotate' | 'scale'

  select: (id: string | null) => void
  setGizmoMode: (m: 'translate' | 'rotate' | 'scale') => void
  addMesh: (geo: GeoType) => void
  addModel: (assetId: string) => void
  addLight: (lightType: LightType) => void
  removeObject: (id: string) => void
  toggleVisible: (id: string) => void
  updateObject: (id: string, patch: Partial<SceneObjectDef>) => void
  updateTransform: (id: string, t: TransformDef) => void
  setBloom: (v: boolean) => void
  loadScene: (def: SceneDefinition) => void
  appendScene: (def: SceneDefinition) => void
  clearScene: () => void
}

function persist(scene: SceneDefinition) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(scene))
  } catch {
    /* ignore */
  }
}

export const useEditorStore = create<EditorStore>((set, get) => ({
  scene: loadInitial(),
  selectedId: null,
  gizmoMode: 'translate',

  select: (id) => set({ selectedId: id }),
  setGizmoMode: (m) => set({ gizmoMode: m }),

  addMesh: (geo) =>
    set((s) => {
      const obj: MeshDef = {
        id: uid(),
        kind: 'mesh',
        name: GEO_LABEL[geo],
        geo,
        transform: defaultTransform(),
        material: { color: '#38bdf8', roughness: 0.4, metalness: 0.2 },
        visible: true,
      }
      const scene = { ...s.scene, objects: [...s.scene.objects, obj] }
      persist(scene)
      return { scene, selectedId: obj.id }
    }),

  addModel: (assetId) =>
    set((s) => {
      const asset = getAsset(assetId)
      if (!asset) return s
      const sc = asset.defaultScale
      const obj: ModelDef = {
        id: uid(),
        kind: 'model',
        name: asset.name,
        assetId,
        transform: { position: [0, 0.5, 0], rotation: [0, 0, 0], scale: [sc, sc, sc] },
        visible: true,
      }
      const scene = { ...s.scene, objects: [...s.scene.objects, obj] }
      persist(scene)
      return { scene, selectedId: obj.id }
    }),

  addLight: (lightType) =>
    set((s) => {
      const obj: LightDef = {
        id: uid(),
        kind: 'light',
        name: LIGHT_LABEL[lightType],
        lightType,
        transform: { position: [2, 3, 2], rotation: [0, 0, 0], scale: [1, 1, 1] },
        color: '#ffffff',
        intensity: lightType === 'directional' ? 1.6 : 8,
        angle: Math.PI / 5,
        distance: 12,
        visible: true,
      }
      const scene = { ...s.scene, objects: [...s.scene.objects, obj] }
      persist(scene)
      return { scene, selectedId: obj.id }
    }),

  removeObject: (id) =>
    set((s) => {
      const scene = { ...s.scene, objects: s.scene.objects.filter((o) => o.id !== id) }
      persist(scene)
      return { scene, selectedId: s.selectedId === id ? null : s.selectedId }
    }),

  toggleVisible: (id) =>
    set((s) => {
      const scene = {
        ...s.scene,
        objects: s.scene.objects.map((o) => (o.id === id ? { ...o, visible: !o.visible } : o)),
      }
      persist(scene)
      return { scene }
    }),

  updateObject: (id, patch) =>
    set((s) => {
      const scene = {
        ...s.scene,
        objects: s.scene.objects.map((o) => (o.id === id ? ({ ...o, ...patch } as SceneObjectDef) : o)),
      }
      persist(scene)
      return { scene }
    }),

  updateTransform: (id, t) => get().updateObject(id, { transform: t }),

  setBloom: (v) =>
    set((s) => {
      const scene = { ...s.scene, effects: { ...s.scene.effects, bloom: v } }
      persist(scene)
      return { scene }
    }),

  loadScene: (def) => {
    persist(def)
    set({ scene: def, selectedId: null })
  },

  // diff 式合并：重新分配 id 避免冲突，追加 objects，effects 取并集
  appendScene: (def) =>
    set((s) => {
      const incoming = def.objects.map((o) => ({ ...o, id: uid() }))
      const scene: SceneDefinition = {
        ...s.scene,
        effects: { ...s.scene.effects, bloom: s.scene.effects.bloom || def.effects.bloom },
        objects: [...s.scene.objects, ...incoming],
      }
      persist(scene)
      return { scene, selectedId: null }
    }),

  clearScene: () => {
    const scene = emptyScene()
    persist(scene)
    set({ scene, selectedId: null })
  },
}))
