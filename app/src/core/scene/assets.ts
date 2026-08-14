/** 资产清单（对应 assets.manifest.json 的 TS 版，后续供 AI Agent 语义检索） */

export interface AssetEntry {
  id: string
  name: string
  category: '示例模型' | '工业' | '城市' | '科幻'
  file: string
  triangles: number
  /** 建议初始缩放（模型原始尺寸差异大） */
  defaultScale: number
  description: string
  source: string
  license: string
}

export const ASSETS: AssetEntry[] = [
  {
    id: 'duck',
    name: 'Duck 橡皮鸭',
    category: '示例模型',
    file: 'assets/Duck.glb',
    triangles: 12600,
    defaultScale: 0.8,
    description: 'glTF 官方吉祥物，PBR 材质 + 贴图的标准测试模型',
    source: 'Khronos glTF-Sample-Assets',
    license: 'CC0',
  },
  {
    id: 'helmet',
    name: 'Damaged Helmet 战损头盔',
    category: '科幻',
    file: 'assets/DamagedHelmet.glb',
    triangles: 14556,
    defaultScale: 1.4,
    description: 'PBR 全流程演示模型：法线/金属度/粗糙度/自发光贴图',
    source: 'Khronos glTF-Sample-Assets',
    license: 'CC0',
  },
  {
    id: 'bottle',
    name: 'Water Bottle 运动水壶',
    category: '工业',
    file: 'assets/WaterBottle.glb',
    triangles: 23716,
    defaultScale: 0.9,
    description: '透明材质 + 高细节产品级模型，适合测试折射与清漆层',
    source: 'Khronos glTF-Sample-Assets',
    license: 'CC0',
  },
]

export const getAsset = (id: string) => ASSETS.find((a) => a.id === id)
