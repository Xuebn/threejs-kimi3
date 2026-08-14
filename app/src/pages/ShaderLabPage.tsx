import { useEffect, useMemo, useRef, useState } from 'react'
// 只打包编辑器核心 + cpp 语言（GLSL 语法相近），避免全量 monaco 的语言服务
import * as monaco from 'monaco-editor/esm/vs/editor/editor.api'
import 'monaco-editor/esm/vs/basic-languages/cpp/cpp.contribution'
import { Download, RotateCcw, FlaskConical } from 'lucide-react'
import { TEMPLATES } from '@/lab/templates'
import { parseUniforms, assemble, compileCheck, lineOffset, type ParsedUniform } from '@/lab/uniforms'
import LabPreview from '@/lab/Preview'
import { NOISE_LIB } from '@/core/shader/chunks'

// 纯编辑+高亮不需要语言服务 worker，用空 worker 桩避免构建问题
;(self as unknown as { MonacoEnvironment: unknown }).MonacoEnvironment = {
  getWorker: () => new Worker(URL.createObjectURL(new Blob([''], { type: 'application/javascript' }))),
}

function buildExportTsx(code: string, withNoise: boolean): string {
  const esc = code.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${')
  return `// 由 Shader Playground 导出：放入 src/demos/custom/ 并在 src/core/registry.ts 注册即可
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { DemoDefinition, DemoSceneProps } from '@/core/types'
${withNoise ? `import { NOISE_LIB } from '@/core/shader/chunks'\n` : ''}
const VERT = /* glsl */ \`
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
\`

const FRAG = /* glsl */ \`
precision highp float;
varying vec2 vUv;
uniform float uTime;
uniform vec2 uResolution;
uniform vec2 uMouse;
${withNoise ? '\${NOISE_LIB}' : ''}
${esc}
\`

function Scene({ params }: DemoSceneProps) {
  const mat = useRef<THREE.ShaderMaterial>(null!)
  const uniforms = useMemo(() => ({
    uTime: { value: 0 },
    uResolution: { value: new THREE.Vector2(1, 1) },
    uMouse: { value: new THREE.Vector2(0.5, 0.5) },
  }), [])
  useFrame(({ clock }) => { mat.current.uniforms.uTime.value = clock.elapsedTime })
  return (
    <mesh frustumCulled={false}>
      <planeGeometry args={[2, 2]} />
      <shaderMaterial ref={mat} vertexShader={VERT} fragmentShader={FRAG} uniforms={uniforms} />
    </mesh>
  )
}

const demo: DemoDefinition = {
  id: 'custom/my-shader',
  title: '我的 Shader',
  category: 'shader',
  tags: ['custom', 'playground'],
  description: '由 Shader Playground 导出的自定义着色器。',
  docs: ['在 Playground 中继续迭代后再导出替换'],
  difficulty: 1,
  params: {},
  camera: { position: [0, 0, 1] },
  scene: Scene,
}
export default demo
`
}

export default function ShaderLabPage() {
  const [templateId, setTemplateId] = useState(TEMPLATES[0].id)
  const [code, setCode] = useState(TEMPLATES[0].code)
  const editorHost = useRef<HTMLDivElement>(null)
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null)

  // 挂载 monaco 编辑器
  useEffect(() => {
    if (!editorHost.current) return
    const ed = monaco.editor.create(editorHost.current, {
      value: TEMPLATES[0].code,
      language: 'cpp',
      theme: 'vs-dark',
      minimap: { enabled: false },
      fontSize: 13,
      scrollBeyondLastLine: false,
      automaticLayout: true,
      tabSize: 2,
    })
    editorRef.current = ed
    const sub = ed.onDidChangeModelContent(() => setCode(ed.getValue()))
    return () => {
      sub.dispose()
      ed.dispose()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const [withNoise, setWithNoise] = useState(TEMPLATES[0].withNoise)
  const [applied, setApplied] = useState(() => assemble(TEMPLATES[0].code, TEMPLATES[0].withNoise ? NOISE_LIB : null))
  const [error, setError] = useState<string | null>(null)
  const [values, setValues] = useState<Record<string, number | string>>({})

  // 解析 uniform（实时）
  const parsed: ParsedUniform[] = useMemo(() => parseUniforms(code), [code])

  // 新增 uniform 补默认值
  useEffect(() => {
    setValues((prev) => {
      const next = { ...prev }
      for (const p of parsed) if (!(p.name in next)) next[p.name] = p.def
      return next
    })
  }, [parsed])

  // 防抖热编译
  useEffect(() => {
    const h = setTimeout(() => {
      const src = assemble(code, withNoise ? NOISE_LIB : null)
      const { ok, log } = compileCheck(src)
      if (ok) {
        setApplied(src)
        setError(null)
      } else {
        setError(log)
      }
    }, 400)
    return () => clearTimeout(h)
  }, [code, withNoise])

  const applyTemplate = (id: string) => {
    const t = TEMPLATES.find((x) => x.id === id)!
    setTemplateId(id)
    setCode(t.code)
    setWithNoise(t.withNoise)
    editorRef.current?.setValue(t.code)
  }

  const exportDemo = () => {
    const blob = new Blob([buildExportTsx(code, withNoise)], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'MyShaderDemo.tsx'
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="flex h-full flex-col">
      {/* 工具栏 */}
      <div className="flex h-12 shrink-0 flex-wrap items-center gap-2 border-b border-white/10 px-4">
        <FlaskConical size={15} className="text-cyan-400" />
        <span className="text-sm font-semibold text-white">Shader Playground</span>
        <div className="ml-3 flex gap-1">
          {TEMPLATES.map((t) => (
            <button
              key={t.id}
              onClick={() => applyTemplate(t.id)}
              className={`rounded-md border px-2 py-1 text-[11px] transition ${
                templateId === t.id
                  ? 'border-cyan-500/40 bg-cyan-500/15 text-cyan-300'
                  : 'border-white/10 bg-white/5 text-zinc-400 hover:bg-white/10'
              }`}
            >
              {t.name}
            </button>
          ))}
        </div>
        <label className="ml-3 flex cursor-pointer items-center gap-1.5 text-[11px] text-zinc-400">
          <input type="checkbox" checked={withNoise} onChange={(e) => setWithNoise(e.target.checked)} className="accent-cyan-400" />
          注入噪声库 snoise/fbm
        </label>
        <div className="ml-auto flex gap-1.5">
          <button
            onClick={() => applyTemplate(templateId)}
            className="rounded-md border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-zinc-300 hover:bg-white/10"
          >
            <RotateCcw size={13} className="inline" /> 重置
          </button>
          <button
            onClick={exportDemo}
            className="rounded-md border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1.5 text-xs text-cyan-300 hover:bg-cyan-500/20"
          >
            <Download size={13} className="inline" /> 另存为新 Demo
          </button>
        </div>
      </div>

      <div className="flex min-h-0 flex-1">
        {/* 编辑器 */}
        <div className="flex w-1/2 flex-col border-r border-white/10">
          <div ref={editorHost} className="min-h-0 flex-1" />
          {error && (
            <div className="max-h-32 shrink-0 overflow-y-auto border-t border-rose-500/30 bg-rose-950/40 p-3">
              <div className="text-[11px] font-semibold text-rose-300">编译错误（行号 +{lineOffset(withNoise ? NOISE_LIB : null)} 为前置注入）</div>
              <pre className="mt-1 whitespace-pre-wrap font-mono text-[10px] leading-4 text-rose-200/80">{error}</pre>
            </div>
          )}
        </div>

        {/* 预览 + uniform 面板 */}
        <div className="flex w-1/2 flex-col">
          <div className="min-h-0 flex-1">
            <LabPreview source={applied} values={values} />
          </div>
          <div className="max-h-56 shrink-0 overflow-y-auto border-t border-white/10 p-3">
            <div className="mb-2 text-[10px] uppercase tracking-wider text-zinc-500">
              Uniforms · {parsed.length}（注释约定自动生成）
            </div>
            {parsed.length === 0 && (
              <div className="text-[11px] text-zinc-600">
                在代码中写 <code className="text-cyan-400">uniform float uX; // range: 0..10, 2.0</code> 或{' '}
                <code className="text-cyan-400">uniform vec3 uC; // color: #22d3ee</code> 即可生成控件
              </div>
            )}
            <div className="space-y-2">
              {parsed.map((p) =>
                p.kind === 'float' ? (
                  <div key={p.name} className="flex items-center gap-2">
                    <span className="w-28 truncate font-mono text-[11px] text-zinc-400">{p.name}</span>
                    <input
                      type="range"
                      min={p.min}
                      max={p.max}
                      step={(p.max - p.min) / 100}
                      value={(values[p.name] as number) ?? (p.def as number)}
                      onChange={(e) => setValues((v) => ({ ...v, [p.name]: parseFloat(e.target.value) }))}
                      className="flex-1 accent-cyan-400"
                    />
                    <span className="w-12 text-right font-mono text-[10px] text-zinc-400">
                      {((values[p.name] as number) ?? 0).toFixed(2)}
                    </span>
                  </div>
                ) : (
                  <div key={p.name} className="flex items-center gap-2">
                    <span className="w-28 truncate font-mono text-[11px] text-zinc-400">{p.name}</span>
                    <input
                      type="color"
                      value={(values[p.name] as string) ?? '#22d3ee'}
                      onChange={(e) => setValues((v) => ({ ...v, [p.name]: e.target.value }))}
                      className="h-6 w-12 cursor-pointer rounded border border-white/10 bg-transparent"
                    />
                    <span className="font-mono text-[10px] text-zinc-500">{(values[p.name] as string) ?? ''}</span>
                  </div>
                ),
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
