/** SceneDefinition v1 —— Editor 序列化 / AI Agent 生成 / Demo 场景复用的共同协议 */

export type GeoType =
  | 'box'
  | 'sphere'
  | 'cylinder'
  | 'torus'
  | 'torusKnot'
  | 'cone'
  | 'icosahedron'
  | 'plane'

export type LightType = 'directional' | 'point' | 'spot'

export interface TransformDef {
  position: [number, number, number]
  rotation: [number, number, number]
  scale: [number, number, number]
}

export interface MaterialDef {
  color: string
  roughness: number
  metalness: number
}

interface BaseDef {
  id: string
  name: string
  transform: TransformDef
  visible: boolean
}

export interface MeshDef extends BaseDef {
  kind: 'mesh'
  geo: GeoType
  material: MaterialDef
}

export interface ModelDef extends BaseDef {
  kind: 'model'
  assetId: string
}

export interface LightDef extends BaseDef {
  kind: 'light'
  lightType: LightType
  color: string
  intensity: number
  /** spot 专用 */
  angle?: number
  /** point/spot 衰减距离 */
  distance?: number
}

export type SceneObjectDef = MeshDef | ModelDef | LightDef

export interface SceneDefinition {
  version: 1
  name: string
  effects: { bloom: boolean }
  objects: SceneObjectDef[]
}

export const defaultTransform = (): TransformDef => ({
  position: [0, 0.5, 0],
  rotation: [0, 0, 0],
  scale: [1, 1, 1],
})

export const emptyScene = (): SceneDefinition => ({
  version: 1,
  name: '未命名场景',
  effects: { bloom: false },
  objects: [],
})

/** 导入时的轻量校验 */
export function validateScene(data: unknown): data is SceneDefinition {
  if (typeof data !== 'object' || data === null) return false
  const d = data as SceneDefinition
  if (d.version !== 1 || !Array.isArray(d.objects)) return false
  return d.objects.every(
    (o) => o && typeof o.id === 'string' && ['mesh', 'model', 'light'].includes(o.kind) && o.transform,
  )
}
