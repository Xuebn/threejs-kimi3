import type { SceneDefinition, MeshDef, ModelDef, LightDef, GeoType } from '@/core/scene/types'

/**
 * AI 场景生成器 v0（规则驱动）
 * 真实 LLM 接入前的协议验证版：自然语言 → SceneDefinition
 * v1.3 替换为 LLM function calling，输出协议不变
 */

function uid() {
  return Math.random().toString(36).slice(2, 9)
}

type V3 = [number, number, number]

interface Parsed {
  theme: 'factory' | 'city' | 'scifi' | 'generic'
  objects: Array<{ kind: 'geo'; geo: GeoType } | { kind: 'model'; assetId: string }>
  count: number
  layout: 'grid' | 'row' | 'circle' | 'twoRows'
  mainColor: string
  lightColor: string
  lightMood: 'cool' | 'warm' | 'neon'
  bloom: boolean
  summary: string[]
}

const COLOR_WORDS: Array<[RegExp, string, string]> = [
  [/蓝|青|blue|cyan/i, '#38bdf8', '蓝青色'],
  [/红|red/i, '#ef4444', '红色'],
  [/紫|purple/i, '#a855f7', '紫色'],
  [/金|黄|暖|orange|warm/i, '#fbbf24', '暖金色'],
  [/绿|green/i, '#34d399', '绿色'],
  [/粉|pink/i, '#f472b6', '粉色'],
]

function parsePrompt(prompt: string): Parsed {
  const p = prompt.toLowerCase()
  const summary: string[] = []

  // 主题
  let theme: Parsed['theme'] = 'generic'
  if (/工厂|工业|factory|车间/.test(p)) {
    theme = 'factory'
    summary.push('主题：工业工厂')
  } else if (/城市|街区|city|楼|建筑/.test(p)) {
    theme = 'city'
    summary.push('主题：城市街区')
  } else if (/科幻|科技|未来|展台|scifi|太空/.test(p)) {
    theme = 'scifi'
    summary.push('主题：科幻展台')
  }

  // 物体
  const objects: Parsed['objects'] = []
  const geoWords: Array<[RegExp, GeoType, string]> = [
    [/立方|盒子|box/, 'box', '立方体'],
    [/球|sphere/, 'sphere', '球体'],
    [/圆柱/, 'cylinder', '圆柱'],
    [/圆锥/, 'cone', '圆锥'],
    [/纽结|环面|torus/, 'torusKnot', '环面纽结'],
    [/圆环(?!纽)/, 'torus', '圆环'],
    [/二十面/, 'icosahedron', '二十面体'],
  ]
  for (const [re, geo, label] of geoWords) {
    if (re.test(p)) {
      objects.push({ kind: 'geo', geo })
      summary.push(`物体：${label}`)
      break
    }
  }
  if (/鸭|duck/.test(p)) {
    objects.push({ kind: 'model', assetId: 'duck' })
    summary.push('物体：Duck 模型')
  }
  if (/头盔|helmet/.test(p)) {
    objects.push({ kind: 'model', assetId: 'helmet' })
    summary.push('物体：头盔模型')
  }
  if (/水壶|瓶子|bottle/.test(p)) {
    objects.push({ kind: 'model', assetId: 'bottle' })
    summary.push('物体：水壶模型')
  }

  // 数量
  const countMatch = p.match(/(\d+)\s*[个只座排]/)
  const count = countMatch ? Math.min(24, Math.max(1, parseInt(countMatch[1], 10))) : 0
  if (count > 0) summary.push(`数量：${count}`)

  // 布局
  let layout: Parsed['layout'] = 'grid'
  if (/一排|一行|一列/.test(p)) {
    layout = 'row'
    summary.push('布局：一字排开')
  } else if (/两排|两列/.test(p)) {
    layout = 'twoRows'
    summary.push('布局：两排')
  } else if (/圆圈|环形|围成|圆阵/.test(p)) {
    layout = 'circle'
    summary.push('布局：环形')
  }

  // 颜色
  let mainColor = '#38bdf8'
  let lightColor = '#ffffff'
  let lightMood: Parsed['lightMood'] = 'cool'
  for (const [re, color, label] of COLOR_WORDS) {
    if (re.test(p)) {
      mainColor = color
      summary.push(`主色：${label}`)
      break
    }
  }
  if (/暖|落日|黄昏/.test(p)) {
    lightMood = 'warm'
    lightColor = '#fbbf24'
    summary.push('灯光：暖色氛围')
  } else if (/霓虹|赛博|neon/.test(p)) {
    lightMood = 'neon'
    lightColor = '#e879f9'
    summary.push('灯光：霓虹')
  }

  // 效果
  const bloom = /辉光|发光|bloom|能量|霓虹|赛博/.test(p)
  if (bloom) summary.push('效果：Bloom 辉光')

  return { theme, objects, count, layout, mainColor, lightColor, lightMood, bloom, summary }
}

function layoutPositions(count: number, layout: Parsed['layout'], spacing: number): V3[] {
  const out: V3[] = []
  if (layout === 'circle') {
    const r = Math.max(2, (count * spacing) / (2 * Math.PI))
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2
      out.push([Math.cos(a) * r, 0.6, Math.sin(a) * r])
    }
    return out
  }
  const cols = layout === 'row' ? count : layout === 'twoRows' ? Math.ceil(count / 2) : Math.ceil(Math.sqrt(count))
  for (let i = 0; i < count; i++) {
    const x = (i % cols) - (cols - 1) / 2
    const z = Math.floor(i / cols) - Math.ceil(count / cols - 1) / 2
    out.push([x * spacing, 0.6, z * spacing])
  }
  return out
}

function makeMesh(geo: GeoType, position: V3, color: string, scale: V3 = [1, 1, 1]): MeshDef {
  return {
    id: uid(),
    kind: 'mesh',
    name: geo,
    geo,
    transform: { position, rotation: [0, 0, 0], scale },
    material: { color, roughness: 0.35, metalness: 0.3 },
    visible: true,
  }
}

function makeModel(assetId: string, position: V3, scale = 1): ModelDef {
  return {
    id: uid(),
    kind: 'model',
    name: assetId,
    assetId,
    transform: { position, rotation: [0, 0, 0], scale: [scale, scale, scale] },
    visible: true,
  }
}

function makeLight(
  lightType: LightDef['lightType'],
  position: V3,
  color: string,
  intensity: number,
  extra?: Partial<LightDef>,
): LightDef {
  return {
    id: uid(),
    kind: 'light',
    name: lightType,
    lightType,
    transform: { position, rotation: [0, 0, 0], scale: [1, 1, 1] },
    color,
    intensity,
    visible: true,
    ...extra,
  }
}

export interface GenerateResult {
  scene: SceneDefinition
  summary: string[]
}

export function generateScene(prompt: string): GenerateResult {
  const parsed = parsePrompt(prompt)
  const objects: SceneDefinition['objects'] = []
  const { mainColor, lightColor } = parsed

  // 内容物体
  if (parsed.theme === 'city') {
    // 城市：高矮错落的楼群
    const n = parsed.count || 12
    const positions = layoutPositions(n, 'grid', 2.2)
    positions.forEach((pos, i) => {
      const h = 1 + ((i * 7) % 4) * 0.9
      const jitter = ((i * 13) % 10) / 25 - 0.2
      objects.push(
        makeMesh('box', [pos[0] + jitter, h / 2, pos[2] - jitter], i % 3 === 0 ? '#475569' : '#334155', [0.9, h, 0.9]),
      )
    })
    if (objects[0]) (objects[0] as MeshDef).material.color = mainColor
  } else if (parsed.theme === 'factory') {
    // 工厂：设备网格 + 中央高台
    const n = parsed.count || 8
    const positions = layoutPositions(n, parsed.layout, 2)
    positions.forEach((pos, i) => {
      objects.push(makeMesh(i % 2 === 0 ? 'cylinder' : 'box', pos, i % 3 === 0 ? mainColor : '#64748b'))
    })
    objects.push(makeModel('bottle', [0, 0.9, 0], 0.9))
  } else if (parsed.objects.length > 0) {
    // 明确指定物体
    const spec = parsed.objects[0]
    const n = parsed.count || (parsed.layout !== 'grid' ? 6 : 1)
    const positions = layoutPositions(n, parsed.layout, 1.8)
    positions.forEach((pos) => {
      if (spec.kind === 'geo') objects.push(makeMesh(spec.geo, pos, mainColor))
      else objects.push(makeModel(spec.assetId, pos))
    })
    // 额外模型关键词直接加
    for (const spec of parsed.objects.slice(1)) {
      if (spec.kind === 'model') objects.push(makeModel(spec.assetId, [2.5, 0.6, 0]))
    }
  } else {
    // 默认：科幻展台
    objects.push(makeMesh('torusKnot', [0, 1.4, 0], mainColor))
    objects.push(makeModel('helmet', [2.8, 0.7, 0.5]))
    objects.push(makeModel('duck', [-2.8, 0.5, 0.5]))
    parsed.summary.push('默认内容：展台三件套')
  }

  // 地面
  objects.push({
    ...makeMesh('plane', [0, -0.01, 0], '#0f172a', [8, 8, 1]),
    name: '地面',
  })
  ;(objects[objects.length - 1] as MeshDef).transform.rotation = [-Math.PI / 2, 0, 0]
  ;(objects[objects.length - 1] as MeshDef).material.roughness = 0.9

  // 灯光
  objects.push(makeLight('directional', [5, 8, 4], '#ffffff', parsed.lightMood === 'warm' ? 1.1 : 1.5))
  if (parsed.lightMood !== 'cool') {
    objects.push(makeLight('point', [0, 3.5, 2], lightColor, 14, { distance: 18 }))
  } else {
    objects.push(makeLight('point', [-3, 3, 2], mainColor, 8, { distance: 14 }))
  }

  const scene: SceneDefinition = {
    version: 1,
    name: `AI 生成：${prompt.slice(0, 16)}`,
    effects: { bloom: parsed.bloom },
    objects,
  }
  return { scene, summary: parsed.summary }
}

export const EXAMPLE_PROMPTS = [
  '创建一个未来科技展台，霓虹蓝，带辉光',
  '12 个楼组成的城市夜景，暖色灯光，发光',
  '8 个球体围成一圈，紫色',
  '工业工厂，设备摆成两排',
]
