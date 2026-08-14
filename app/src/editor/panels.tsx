import { Eye, EyeOff, Trash2, Box, Lightbulb, Sparkles } from 'lucide-react'
import { useEditorStore } from '@/core/scene/store'
import { ASSETS } from '@/core/scene/assets'
import type { GeoType, LightType, MeshDef, LightDef } from '@/core/scene/types'

const GEOS: Array<{ type: GeoType; label: string }> = [
  { type: 'box', label: '立方体' },
  { type: 'sphere', label: '球体' },
  { type: 'cylinder', label: '圆柱' },
  { type: 'torus', label: '圆环' },
  { type: 'torusKnot', label: '纽结' },
  { type: 'cone', label: '圆锥' },
  { type: 'icosahedron', label: '二十面体' },
  { type: 'plane', label: '平面' },
]
const LIGHTS: Array<{ type: LightType; label: string }> = [
  { type: 'directional', label: '方向光' },
  { type: 'point', label: '点光源' },
  { type: 'spot', label: '聚光灯' },
]

const btn =
  'rounded-md border border-white/10 bg-white/5 px-2 py-1.5 text-[11px] text-zinc-300 transition hover:bg-white/10 hover:text-white'

/* ---------------- 场景树 ---------------- */
export function SceneTree() {
  const objects = useEditorStore((s) => s.scene.objects)
  const selectedId = useEditorStore((s) => s.selectedId)
  const select = useEditorStore((s) => s.select)
  const toggleVisible = useEditorStore((s) => s.toggleVisible)
  const removeObject = useEditorStore((s) => s.removeObject)
  const bloom = useEditorStore((s) => s.scene.effects.bloom)
  const setBloom = useEditorStore((s) => s.setBloom)

  const meshes = objects.filter((o) => o.kind !== 'light')
  const lights = objects.filter((o) => o.kind === 'light')

  const Row = ({ id, name, visible, icon }: { id: string; name: string; visible: boolean; icon: React.ReactNode }) => (
    <div
      onClick={() => select(id)}
      className={`group flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-xs ${
        selectedId === id ? 'bg-cyan-500/15 text-cyan-300' : 'text-zinc-400 hover:bg-white/5 hover:text-zinc-200'
      }`}
    >
      <span className="shrink-0 opacity-70">{icon}</span>
      <span className={`flex-1 truncate ${visible ? '' : 'line-through opacity-50'}`}>{name}</span>
      <button
        onClick={(e) => {
          e.stopPropagation()
          toggleVisible(id)
        }}
        className="opacity-0 transition group-hover:opacity-100"
      >
        {visible ? <Eye size={13} /> : <EyeOff size={13} />}
      </button>
      <button
        onClick={(e) => {
          e.stopPropagation()
          removeObject(id)
        }}
        className="opacity-0 transition hover:text-rose-400 group-hover:opacity-100"
      >
        <Trash2 size={13} />
      </button>
    </div>
  )

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div className="border-b border-white/10 px-3 py-2 text-[10px] uppercase tracking-wider text-zinc-500">
        场景树
      </div>
      <div className="flex-1 overflow-y-auto p-2">
        <div className="mb-1 px-2 text-[10px] text-zinc-600">Objects · {meshes.length}</div>
        {meshes.map((o) => (
          <Row key={o.id} id={o.id} name={o.name} visible={o.visible} icon={<Box size={12} />} />
        ))}
        <div className="mb-1 mt-3 px-2 text-[10px] text-zinc-600">Lights · {lights.length}</div>
        {lights.map((o) => (
          <Row key={o.id} id={o.id} name={o.name} visible={o.visible} icon={<Lightbulb size={12} />} />
        ))}
        <div className="mb-1 mt-3 px-2 text-[10px] text-zinc-600">Effects</div>
        <button
          onClick={() => setBloom(!bloom)}
          className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-xs ${
            bloom ? 'bg-amber-500/15 text-amber-300' : 'text-zinc-400 hover:bg-white/5'
          }`}
        >
          <Sparkles size={12} /> Bloom 辉光
          <span className="ml-auto text-[10px]">{bloom ? 'ON' : 'OFF'}</span>
        </button>
      </div>
    </div>
  )
}

/* ---------------- 资产面板 ---------------- */
export function AssetPanel() {
  const addMesh = useEditorStore((s) => s.addMesh)
  const addLight = useEditorStore((s) => s.addLight)
  const addModel = useEditorStore((s) => s.addModel)
  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div className="border-b border-white/10 px-3 py-2 text-[10px] uppercase tracking-wider text-zinc-500">
        资产面板 · 点击添加
      </div>
      <div className="flex-1 overflow-y-auto p-2">
        <div className="mb-1 px-1 text-[10px] text-zinc-600">几何体</div>
        <div className="grid grid-cols-4 gap-1">
          {GEOS.map((g) => (
            <button key={g.type} className={btn} onClick={() => addMesh(g.type)}>
              {g.label}
            </button>
          ))}
        </div>
        <div className="mb-1 mt-3 px-1 text-[10px] text-zinc-600">灯光</div>
        <div className="grid grid-cols-3 gap-1">
          {LIGHTS.map((l) => (
            <button key={l.type} className={btn} onClick={() => addLight(l.type)}>
              {l.label}
            </button>
          ))}
        </div>
        <div className="mb-1 mt-3 px-1 text-[10px] text-zinc-600">模型（CC0）</div>
        <div className="space-y-1">
          {ASSETS.map((a) => (
            <button
              key={a.id}
              onClick={() => addModel(a.id)}
              className="w-full rounded-md border border-white/10 bg-white/5 px-2 py-1.5 text-left transition hover:bg-white/10"
            >
              <div className="text-[11px] text-zinc-200">{a.name}</div>
              <div className="text-[10px] text-zinc-500">
                {(a.triangles / 1000).toFixed(1)}K tris · {a.license}
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

/* ---------------- 属性检查器 ---------------- */
function NumberField({
  label,
  value,
  onChange,
  step = 0.1,
}: {
  label: string
  value: number
  onChange: (v: number) => void
  step?: number
}) {
  return (
    <label className="flex items-center gap-1">
      <span className="w-3 text-[10px] text-zinc-500">{label}</span>
      <input
        type="number"
        step={step}
        value={Number(value.toFixed(3))}
        onChange={(e) => {
          const v = parseFloat(e.target.value)
          if (!Number.isNaN(v)) onChange(v)
        }}
        className="w-full min-w-0 rounded border border-white/10 bg-black/40 px-1.5 py-1 text-[11px] text-zinc-200 outline-none focus:border-cyan-500/50"
      />
    </label>
  )
}

function SliderField({
  label,
  value,
  min,
  max,
  step,
  onChange,
}: {
  label: string
  value: number
  min: number
  max: number
  step: number
  onChange: (v: number) => void
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-14 shrink-0 text-[11px] text-zinc-500">{label}</span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="flex-1 accent-cyan-400"
      />
      <span className="w-10 text-right font-mono text-[10px] text-zinc-400">{value.toFixed(2)}</span>
    </div>
  )
}

export function PropertyPanel() {
  const { scene, selectedId, updateObject, updateTransform, removeObject } = useEditorStore()
  const obj = scene.objects.find((o) => o.id === selectedId)

  if (!obj) {
    return (
      <div className="flex h-full items-center justify-center p-4 text-center text-xs text-zinc-600">
        在视口或场景树中
        <br />
        选择一个对象
      </div>
    )
  }

  const t = obj.transform
  const setT = (part: Partial<typeof t>) => updateTransform(obj.id, { ...t, ...part } as typeof t)
  const vec3Row = (key: 'position' | 'rotation' | 'scale', labels: [string, string, string]) => (
    <div className="grid grid-cols-3 gap-1">
      {labels.map((l, i) => (
        <NumberField
          key={l}
          label={l}
          value={t[key][i]}
          step={key === 'rotation' ? 0.05 : 0.1}
          onChange={(v) => {
            const next = [...t[key]] as [number, number, number]
            next[i] = v
            setT({ [key]: next })
          }}
        />
      ))}
    </div>
  )

  return (
    <div className="h-full overflow-y-auto p-3">
      <div className="flex items-center justify-between">
        <input
          value={obj.name}
          onChange={(e) => updateObject(obj.id, { name: e.target.value })}
          className="w-full rounded border border-white/10 bg-transparent px-2 py-1 text-sm text-white outline-none focus:border-cyan-500/50"
        />
        <button
          onClick={() => removeObject(obj.id)}
          className="ml-2 shrink-0 rounded-md border border-rose-500/30 p-1.5 text-rose-400 hover:bg-rose-500/10"
        >
          <Trash2 size={13} />
        </button>
      </div>
      <div className="mt-1 text-[10px] uppercase tracking-wider text-zinc-600">
        {obj.kind} {obj.kind === 'light' && `· ${(obj as LightDef).lightType}`}
      </div>

      <div className="mt-3 space-y-3">
        <div>
          <div className="mb-1 text-[10px] text-zinc-500">位置 Position</div>
          {vec3Row('position', ['X', 'Y', 'Z'])}
        </div>
        <div>
          <div className="mb-1 text-[10px] text-zinc-500">旋转 Rotation (rad)</div>
          {vec3Row('rotation', ['X', 'Y', 'Z'])}
        </div>
        <div>
          <div className="mb-1 text-[10px] text-zinc-500">缩放 Scale</div>
          {vec3Row('scale', ['X', 'Y', 'Z'])}
        </div>
      </div>

      {obj.kind === 'mesh' && (
        <div className="mt-4 space-y-2 border-t border-white/10 pt-3">
          <div className="text-[10px] text-zinc-500">材质</div>
          <div className="flex items-center gap-2">
            <span className="w-14 text-[11px] text-zinc-500">颜色</span>
            <input
              type="color"
              value={(obj as MeshDef).material.color}
              onChange={(e) =>
                updateObject(obj.id, { material: { ...(obj as MeshDef).material, color: e.target.value } })
              }
              className="h-6 w-10 cursor-pointer rounded border border-white/10 bg-transparent"
            />
          </div>
          <SliderField
            label="粗糙度"
            min={0}
            max={1}
            step={0.01}
            value={(obj as MeshDef).material.roughness}
            onChange={(v) => updateObject(obj.id, { material: { ...(obj as MeshDef).material, roughness: v } })}
          />
          <SliderField
            label="金属度"
            min={0}
            max={1}
            step={0.01}
            value={(obj as MeshDef).material.metalness}
            onChange={(v) => updateObject(obj.id, { material: { ...(obj as MeshDef).material, metalness: v } })}
          />
        </div>
      )}

      {obj.kind === 'light' && (
        <div className="mt-4 space-y-2 border-t border-white/10 pt-3">
          <div className="text-[10px] text-zinc-500">灯光参数</div>
          <div className="flex items-center gap-2">
            <span className="w-14 text-[11px] text-zinc-500">颜色</span>
            <input
              type="color"
              value={(obj as LightDef).color}
              onChange={(e) => updateObject(obj.id, { color: e.target.value })}
              className="h-6 w-10 cursor-pointer rounded border border-white/10 bg-transparent"
            />
          </div>
          <SliderField
            label="强度"
            min={0}
            max={(obj as LightDef).lightType === 'directional' ? 5 : 30}
            step={0.1}
            value={(obj as LightDef).intensity}
            onChange={(v) => updateObject(obj.id, { intensity: v })}
          />
          {(obj as LightDef).lightType !== 'directional' && (
            <SliderField
              label="距离"
              min={1}
              max={40}
              step={0.5}
              value={(obj as LightDef).distance ?? 12}
              onChange={(v) => updateObject(obj.id, { distance: v })}
            />
          )}
          {(obj as LightDef).lightType === 'spot' && (
            <SliderField
              label="角度"
              min={0.1}
              max={1.4}
              step={0.02}
              value={(obj as LightDef).angle ?? 0.6}
              onChange={(v) => updateObject(obj.id, { angle: v })}
            />
          )}
        </div>
      )}

      {obj.kind === 'model' && (
        <div className="mt-4 border-t border-white/10 pt-3 text-[11px] leading-5 text-zinc-500">
          GLB 模型：材质随资产自带（v1 不可改），支持 transform 调整。
        </div>
      )}
    </div>
  )
}
