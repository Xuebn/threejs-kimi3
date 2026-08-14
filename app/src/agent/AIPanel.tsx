import { useState } from 'react'
import { Sparkles, Replace, Plus, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { generateScene, EXAMPLE_PROMPTS, type GenerateResult } from './generateScene'
import { useEditorStore } from '@/core/scene/store'

export function AIPanel() {
  const [prompt, setPrompt] = useState('')
  const [result, setResult] = useState<GenerateResult | null>(null)
  const [applied, setApplied] = useState<'replace' | 'append' | null>(null)
  const loadScene = useEditorStore((s) => s.loadScene)
  const appendScene = useEditorStore((s) => s.appendScene)

  const run = (text: string) => {
    const p = text.trim()
    if (!p) return
    setPrompt(p)
    setResult(generateScene(p))
    setApplied(null)
  }

  const applyReplace = () => {
    if (!result) return
    loadScene(result.scene)
    setApplied('replace')
  }
  const applyAppend = () => {
    if (!result) return
    appendScene(result.scene)
    setApplied('append')
  }

  return (
    <div className="flex h-full flex-col gap-3 p-3 text-sm">
      <div className="flex items-center gap-1.5 text-cyan-300">
        <Sparkles className="h-4 w-4" />
        <span className="font-medium">AI 场景生成</span>
        <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 text-[10px] text-cyan-400">规则驱动 v0</span>
      </div>

      <textarea
        value={prompt}
        onChange={(e) => setPrompt(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) run(prompt)
        }}
        placeholder="描述你想要的场景，如：12 个楼组成的城市夜景，暖色灯光，带辉光"
        rows={3}
        className="w-full resize-none rounded-md border border-slate-700 bg-slate-900/70 p-2 text-[13px] text-slate-200 placeholder:text-slate-500 focus:border-cyan-500/60 focus:outline-none"
      />
      <Button size="sm" className="w-full" onClick={() => run(prompt)} disabled={!prompt.trim()}>
        生成场景（⌘/Ctrl + Enter）
      </Button>

      <div className="flex flex-wrap gap-1.5">
        {EXAMPLE_PROMPTS.map((p) => (
          <button
            key={p}
            onClick={() => run(p)}
            className="rounded-full border border-slate-700 bg-slate-800/60 px-2 py-0.5 text-[11px] text-slate-400 transition hover:border-cyan-500/50 hover:text-cyan-300"
          >
            {p}
          </button>
        ))}
      </div>

      {result && (
        <div className="flex min-h-0 flex-1 flex-col gap-2">
          <div className="min-h-0 flex-1 overflow-auto rounded-md border border-slate-700 bg-slate-900/50 p-2">
            <div className="mb-1 text-[11px] font-medium text-slate-400">解析结果</div>
            <ul className="space-y-0.5 text-[12px] text-slate-300">
              {result.summary.map((s, i) => (
                <li key={i} className="flex gap-1.5">
                  <span className="text-cyan-500">·</span>
                  <span>{s}</span>
                </li>
              ))}
            </ul>
            <div className="mt-2 border-t border-slate-800 pt-1.5 text-[11px] text-slate-500">
              共 {result.scene.objects.length} 个对象
              {result.scene.effects.bloom && ' · 辉光已开启'}
            </div>
          </div>

          <div className="flex gap-2">
            <Button size="sm" variant="outline" className="flex-1 gap-1" onClick={applyReplace}>
              <Replace className="h-3.5 w-3.5" />
              替换场景
            </Button>
            <Button size="sm" variant="outline" className="flex-1 gap-1" onClick={applyAppend}>
              <Plus className="h-3.5 w-3.5" />
              追加合并
            </Button>
          </div>

          {applied && (
            <div className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-1.5 text-[12px] text-emerald-300">
              {applied === 'replace' ? '已替换当前场景' : '已追加合并到当前场景（对象 id 已重排）'}
            </div>
          )}
        </div>
      )}

      {!result && (
        <div className="flex flex-1 items-center justify-center text-slate-600">
          <Loader2 className="mr-1.5 h-3.5 w-3.5" />
          <span className="text-[12px]">输入描述或点击示例开始</span>
        </div>
      )}

      <p className="border-t border-slate-800 pt-2 text-[10px] leading-relaxed text-slate-600">
        支持主题（城市/工厂/展台）、物体与数量（"8 个球体"）、布局（一排/圆圈/网格）、颜色（中文颜色词）、
        灯光氛围（暖色/霓虹）、辉光开关。输出 SceneDefinition v1，与 v1.3 真 Agent 协议兼容。
      </p>
    </div>
  )
}
