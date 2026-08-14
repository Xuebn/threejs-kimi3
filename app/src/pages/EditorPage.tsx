import { useRef, useState } from 'react'
import { Download, Upload, Trash2, Move, RotateCw, Maximize2, Sparkles } from 'lucide-react'
import { useEditorStore } from '@/core/scene/store'
import { validateScene } from '@/core/scene/types'
import EditorCanvas from '@/editor/EditorCanvas'
import { SceneTree, AssetPanel, PropertyPanel } from '@/editor/panels'
import { AIPanel } from '@/agent/AIPanel'

export default function EditorPage() {
  const { scene, gizmoMode, setGizmoMode, loadScene, clearScene } = useEditorStore()
  const [showAI, setShowAI] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const exportJSON = () => {
    const blob = new Blob([JSON.stringify(scene, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${scene.name || 'scene'}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  const importJSON = (file: File) => {
    const reader = new FileReader()
    reader.onload = () => {
      try {
        const data = JSON.parse(String(reader.result))
        if (validateScene(data)) loadScene(data)
        else alert('不是合法的 SceneDefinition v1 文件')
      } catch {
        alert('JSON 解析失败')
      }
    }
    reader.readAsText(file)
  }

  const toolBtn = (active: boolean) =>
    `rounded-md border px-2.5 py-1.5 text-xs transition ${
      active
        ? 'border-cyan-500/40 bg-cyan-500/15 text-cyan-300'
        : 'border-white/10 bg-white/5 text-zinc-300 hover:bg-white/10'
    }`

  return (
    <div className="flex h-full flex-col">
      {/* 工具栏 */}
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-white/10 px-4">
        <span className="text-sm font-semibold text-white">Scene Editor</span>
        <span className="text-[10px] text-zinc-600">SceneDefinition v1 · {scene.objects.length} 对象</span>
        <div className="ml-4 flex gap-1">
          <button className={toolBtn(gizmoMode === 'translate')} onClick={() => setGizmoMode('translate')}>
            <Move size={13} className="inline" /> 移动
          </button>
          <button className={toolBtn(gizmoMode === 'rotate')} onClick={() => setGizmoMode('rotate')}>
            <RotateCw size={13} className="inline" /> 旋转
          </button>
          <button className={toolBtn(gizmoMode === 'scale')} onClick={() => setGizmoMode('scale')}>
            <Maximize2 size={13} className="inline" /> 缩放
          </button>
        </div>
        <div className="ml-auto flex gap-1.5">
          <button
            onClick={() => setShowAI((v) => !v)}
            className={
              showAI
                ? 'rounded-md border border-cyan-500/40 bg-cyan-500/15 px-2.5 py-1.5 text-xs text-cyan-300'
                : 'rounded-md border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-zinc-300 hover:bg-white/10'
            }
          >
            <Sparkles size={13} className="inline" /> AI 生成
          </button>
          <button
            onClick={exportJSON}
            className="rounded-md border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-zinc-300 hover:bg-white/10"
          >
            <Download size={13} className="inline" /> 导出 JSON
          </button>
          <button
            onClick={() => fileRef.current?.click()}
            className="rounded-md border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-zinc-300 hover:bg-white/10"
          >
            <Upload size={13} className="inline" /> 导入
          </button>
          <button
            onClick={() => {
              if (confirm('清空当前场景？')) clearScene()
            }}
            className="rounded-md border border-rose-500/30 px-2.5 py-1.5 text-xs text-rose-400 hover:bg-rose-500/10"
          >
            <Trash2 size={13} className="inline" /> 清空
          </button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept=".json"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) importJSON(f)
            e.target.value = ''
          }}
        />
      </div>

      {/* 三栏 */}
      <div className="flex min-h-0 flex-1">
        <div className="flex w-56 shrink-0 flex-col border-r border-white/10">
          <div className="min-h-0 flex-1">
            <SceneTree />
          </div>
          <div className="h-64 shrink-0 border-t border-white/10">
            <AssetPanel />
          </div>
        </div>
        <div className="min-w-0 flex-1">
          <EditorCanvas />
        </div>
        <div className="w-64 shrink-0 border-l border-white/10">
          {showAI ? <AIPanel /> : <PropertyPanel />}
        </div>
      </div>
    </div>
  )
}
