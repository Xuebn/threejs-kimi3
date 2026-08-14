import { useEffect, useRef, useState } from 'react'
import { Html } from '@react-three/drei'
import type { DemoDefinition, DemoSceneProps } from '@/core/types'
import { textToLipsync } from '@/digitalhuman/zhLipsync'
import {
  AZURE_STYLES,
  AZURE_VOICES,
  loadAzureSettings,
  saveAzureSettings,
  synthesizeWithViseme,
  type AzureSettings,
} from '@/digitalhuman/azureTts'
import { VrmAvatar, type VrmDriver } from '@/digitalhuman/VrmAvatar'
import { StudioLights } from '@/core/EnvMap'

/* eslint-disable @typescript-eslint/no-explicit-any */

const PRESETS: { label: string; text: string }[] = [
  {
    label: '平台介绍',
    text: '欢迎来到三维可视化实验中心。这里有三十三个可交互示例，覆盖着色器、粒子、后期处理、物理、机器人、寻路算法和最新的 WebGPU。点击左侧画廊，随便挑一个玩玩吧。',
  },
  {
    label: '讲解本 Demo',
    text: '我有两种形态：写实形象由 TalkingHead 驱动，二次元形象由 three-vrm 驱动。我的口型可以来自微软语音的视素事件，也可以来自自研的拼音视素映射。你还能切换我的情绪，开心、悲伤、生气、温柔都可以。',
  },
  {
    label: '情绪演示',
    text: '同一个我，可以用完全不同的语气说话。现在试试切换情感参数，让我开心起来，或者温柔一点，再让我重新讲一遍这段话。',
  },
]

/** RPM(TalkingHead) 支持的情绪名 */
const RPM_MOOD: Record<string, string> = {
  neutral: 'neutral', happy: 'happy', sad: 'sad', angry: 'angry', relaxed: 'love',
}

function Scene({ params }: DemoSceneProps) {
  const isVrm = params.avatar === '二次元（VRM）'
  const emotion = params.emotion as string

  const containerRef = useRef<HTMLDivElement>(null)
  const headRef = useRef<any>(null)
  const vrmRef = useRef<VrmDriver>(null)
  const audioCtxRef = useRef<AudioContext | null>(null)
  const [status, setStatus] = useState('头像加载中…')
  const [busy, setBusy] = useState(false)
  const [subtitle, setSubtitle] = useState('')
  const [text, setText] = useState(PRESETS[0].text)
  const [azure, setAzure] = useState<AzureSettings>(() => loadAzureSettings())
  const [showSettings, setShowSettings] = useState(false)
  const [draft, setDraft] = useState<AzureSettings>(() => loadAzureSettings())

  // ---- TalkingHead（写实 RPM 轨）：库自带动画循环/相机/三点光/idle ----
  useEffect(() => {
    let disposed = false
    let head: any = null
    ;(async () => {
      try {
        const { TalkingHead } = await import('@met4citizen/talkinghead')
        if (disposed || !containerRef.current) return
        head = new TalkingHead(containerRef.current, {
          cameraView: 'upper',
          lipsyncModules: [],
          modelFPS: 30,
          cameraRotateEnable: true,
          cameraZoomEnable: true,
          lightAmbientIntensity: 1.6,
          lightDirectIntensity: 18,
        })
        await head.showAvatar({
          url: './models/brunette.glb',
          body: 'F',
          avatarMood: 'happy',
          lipsyncLang: 'en',
        })
        if (disposed) return
        headRef.current = head
        setStatus(azure.key ? '就绪（Azure 高配轨）' : '就绪（Web Speech 兜底轨）')
      } catch (e) {
        setStatus('加载失败：' + (e as Error).message)
      }
    })()
    return () => {
      disposed = true
      try { head?.stop() } catch { /* noop */ }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ---- 情感联动：RPM setMood / VRM setEmotion ----
  useEffect(() => {
    const mood = AZURE_STYLES[emotion]?.mood ?? 'neutral'
    try { headRef.current?.setMood(RPM_MOOD[mood] ?? 'neutral') } catch { /* noop */ }
    vrmRef.current?.setEmotion(mood)
  }, [emotion])

  const stopAll = () => {
    try { headRef.current?.stopSpeaking() } catch { /* noop */ }
    try { vrmRef.current?.stopSpeaking() } catch { /* noop */ }
    try { speechSynthesis.cancel() } catch { /* noop */ }
    setBusy(false)
    setSubtitle('')
  }

  const speak = async () => {
    const t = text.trim()
    if (busy || !t) return
    if (isVrm && !vrmRef.current) return
    if (!isVrm && !headRef.current) return
    stopAll()
    setBusy(true)
    setSubtitle('')
    const onSub = (s: string) => setSubtitle(s)

    // 高配轨：Azure viseme 事件直驱（情感走 mstts:express-as SSML）
    if (azure.key && azure.region) {
      try {
        setStatus('Azure 合成中…')
        const r = await synthesizeWithViseme(t, azure.key, azure.region, azure.voice, emotion)
        setStatus(`讲解中（Azure viseme · ${emotion}）`)
        if (isVrm) {
          const durationMs = (r.vtimes.at(-1) ?? 0) + (r.vdurations.at(-1) ?? 0) + 200
          vrmRef.current!.speak({ timeline: { ...r, durationMs }, audioBuffer: r.audioBuffer, onSubtitle: onSub })
        } else {
          headRef.current.speakAudio(
            {
              audio: r.audioBuffer,
              words: r.words, wtimes: r.wtimes, wdurations: r.wdurations,
              visemes: r.visemes, vtimes: r.vtimes, vdurations: r.vdurations,
            },
            {},
            onSub,
          )
        }
        setBusy(false)
        return
      } catch (e) {
        setStatus('Azure 失败，回退 Web Speech：' + (e as Error).message)
      }
    }
    // 兜底轨：Web Speech 出声 + zhLipsync 驱动口型
    const rate = params.rate as number
    const tl = textToLipsync(t, Math.round(240 / rate))
    if (!audioCtxRef.current) audioCtxRef.current = new AudioContext()
    setStatus(`讲解中（zhLipsync 近似口型 · ${emotion}）`)
    if (isVrm) {
      vrmRef.current!.speak({ timeline: tl, audioBuffer: null, onSubtitle: onSub })
    } else {
      const ctx = audioCtxRef.current
      const buf = ctx.createBuffer(1, Math.ceil((ctx.sampleRate * tl.durationMs) / 1000), ctx.sampleRate)
      headRef.current.speakAudio(
        {
          audio: buf,
          words: tl.words, wtimes: tl.wtimes, wdurations: tl.wdurations,
          visemes: tl.visemes, vtimes: tl.vtimes, vdurations: tl.vdurations,
        },
        {},
        onSub,
      )
    }
    const u = new SpeechSynthesisUtterance(t)
    u.lang = 'zh-CN'
    u.rate = rate
    u.onend = () => setBusy(false)
    u.onerror = () => setBusy(false)
    speechSynthesis.speak(u)
  }

  const btn: React.CSSProperties = {
    background: '#0ea5e9', color: '#fff', border: 'none', borderRadius: 8,
    padding: '8px 14px', fontSize: 13, cursor: 'pointer',
  }
  const btnGhost: React.CSSProperties = {
    ...btn, background: 'rgba(148,163,184,.15)', color: '#cbd5e1',
    border: '1px solid rgba(148,163,184,.25)',
  }
  const input: React.CSSProperties = {
    width: '100%', background: 'rgba(15,23,42,.9)', color: '#e2e8f0',
    border: '1px solid rgba(148,163,184,.3)', borderRadius: 8,
    padding: '8px 10px', fontSize: 13, outline: 'none',
  }

  return (
    <>
      {/* 写实轨：TalkingHead 挂载容器（VRM 模式时隐藏） */}
      <Html fullscreen zIndexRange={[10, 0]}>
        <div ref={containerRef} style={{ position: 'absolute', inset: 0, display: isVrm ? 'none' : 'block' }} />
      </Html>

      {/* 二次元轨：VRM 在本 R3F 场景内渲染 */}
      {isVrm && (
        <>
          <StudioLights />
          <VrmAvatar
            ref={vrmRef}
            url="./models/sample.vrm"
            onReady={(ok, msg) => setStatus(ok ? (azure.key ? '就绪（Azure 高配轨）' : '就绪（Web Speech 兜底轨）') : 'VRM 加载失败：' + msg)}
          />
        </>
      )}

      {/* 控制面板（右上角） */}
      <Html style={{ pointerEvents: 'none' }} zIndexRange={[20, 10]} calculatePosition={(_el, _cam, size) => [size.width - 336, 90, 0]}>
        <div style={{
          width: 320, pointerEvents: 'auto',
          background: 'rgba(3,7,18,.82)', border: '1px solid rgba(148,163,184,.2)',
          borderRadius: 12, padding: 14, backdropFilter: 'blur(8px)',
          fontFamily: 'system-ui, sans-serif',
        }}>
          <div style={{ color: '#e2e8f0', fontSize: 13, marginBottom: 8 }}>
            状态：<span style={{ color: status.includes('失败') ? '#f87171' : '#4ade80' }}>{status}</span>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
            {PRESETS.map((p) => (
              <button key={p.label} style={btnGhost} onClick={() => setText(p.text)}>{p.label}</button>
            ))}
          </div>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={4}
            style={{ ...input, resize: 'vertical' }}
            placeholder="输入要让讲解员说的话…"
          />
          <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
            <button style={{ ...btn, opacity: busy ? 0.5 : 1 }} onClick={speak} disabled={busy}>▶ 开讲</button>
            <button style={btnGhost} onClick={stopAll}>■ 停止</button>
            <button style={{ ...btnGhost, marginLeft: 'auto' }} onClick={() => { setDraft(azure); setShowSettings(true) }}>⚙ TTS 设置</button>
          </div>
          <div style={{ color: '#64748b', fontSize: 11, marginTop: 10, lineHeight: 1.6 }}>
            {azure.key ? `当前：Azure ${azure.voice.replace('zh-CN-', '')} @ ${azure.region} · 情感 ${emotion}` : '当前：Web Speech 兜底轨（配置 Azure key 解锁 viseme 精确口型 + 情感 SSML）'}
          </div>
        </div>
      </Html>

      {/* 设置面板（居中模态） */}
      {showSettings && (
        <Html center style={{ pointerEvents: 'auto' }} zIndexRange={[30, 20]} calculatePosition={(_el, _cam, size) => [size.width / 2, size.height / 2, 0]}>
          <div style={{
            width: 380, background: 'rgba(10,15,26,.97)', border: '1px solid rgba(148,163,184,.3)',
            borderRadius: 14, padding: 18, fontFamily: 'system-ui, sans-serif',
          }}>
            <div style={{ color: '#e2e8f0', fontSize: 15, fontWeight: 600, marginBottom: 12 }}>Azure Speech 设置</div>
            <div style={{ color: '#94a3b8', fontSize: 12, marginBottom: 4 }}>Speech Key（仅存浏览器 localStorage，不上传）</div>
            <input style={input} type="password" value={draft.key} placeholder="Azure Speech 资源 Key" onChange={(e) => setDraft({ ...draft, key: e.target.value.trim() })} />
            <div style={{ color: '#94a3b8', fontSize: 12, margin: '10px 0 4px' }}>区域（如 eastasia / southeastasia）</div>
            <input style={input} value={draft.region} onChange={(e) => setDraft({ ...draft, region: e.target.value.trim() })} />
            <div style={{ color: '#94a3b8', fontSize: 12, margin: '10px 0 4px' }}>音色</div>
            <select style={input} value={draft.voice} onChange={(e) => setDraft({ ...draft, voice: e.target.value })}>
              {AZURE_VOICES.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
            </select>
            <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
              <button style={btn} onClick={() => {
                setAzure(draft)
                saveAzureSettings(draft)
                setShowSettings(false)
                setStatus(draft.key ? '就绪（Azure 高配轨）' : '就绪（Web Speech 兜底轨）')
              }}>保存</button>
              <button style={btnGhost} onClick={() => { setDraft({ ...draft, key: '' }); }}>清除 key</button>
              <button style={{ ...btnGhost, marginLeft: 'auto' }} onClick={() => setShowSettings(false)}>关闭</button>
            </div>
            <div style={{ color: '#64748b', fontSize: 11, marginTop: 12, lineHeight: 1.6 }}>
              免费 F0 层每月 50 万字符神经语音，Azure 门户创建 Speech 资源即可获得 key/region。情感参数对 Azure 轨生效（SSML mstts:express-as），同时联动头像情绪表情。
            </div>
          </div>
        </Html>
      )}

      {/* 字幕条（底部居中） */}
      <Html center style={{ pointerEvents: 'none' }} zIndexRange={[20, 10]} calculatePosition={(_el, _cam, size) => [size.width / 2, size.height - 90, 0]}>
        <div style={{
          maxWidth: 640, color: '#f8fafc', fontSize: 15, lineHeight: 1.7, textAlign: 'center',
          background: 'rgba(3,7,18,.6)', padding: '8px 18px', borderRadius: 10,
          fontFamily: 'system-ui, sans-serif', minHeight: 24,
        }}>
          {subtitle}
        </div>
      </Html>
    </>
  )
}

const demo: DemoDefinition = {
  id: 'digital-human/guide',
  title: '数字人讲解员',
  category: 'digital-human',
  tags: ['数字人', 'TalkingHead', 'three-vrm', 'Azure TTS', 'viseme 口型', '情感 SSML'],
  description: '双形态数字人讲解员：写实（TalkingHead + RPM）/ 二次元（three-vrm）一键切换；Azure viseme 精确口型 + mstts:express-as 情感 SSML，零配置走 zhLipsync 拼音映射兜底。',
  docs: [
    '低成本数字人公式 = 模型（RPM GLB / VRM）+ 驱动（TalkingHead / three-vrm）+ TTS——Audio2Face 是服务端重方案，这条路纯前端',
    '双形态共用同一份语音管线：Azure viseme 事件（0-21）→ Oculus 15 视素；TalkingHead 直接吃，VRM 轨再映射到 aa/ee/ih/ou/oh 预置表情',
    '情感双通道：Azure 轨用 mstts:express-as（cheerful/sad/angry/gentle）改变语气；头像侧 RPM setMood / VRM 情绪表情同步联动',
    'VRM 轨自研点：眨眼随机定时器（180ms 三角包络）、头部正弦微动、视线跟随相机——这些 TalkingHead 自带的能力在 three-vrm 里要自己实现',
    '兜底轨：Web Speech 拿不到音频流，改为它出声、zhLipsync 拼音→视素映射算口型时间轴——近似但零配置',
    '头像资产：RPM 示例模型（CC BY-NC 4.0）+ three-vrm 官方示例 VRM（10.7MB）——注意 gltf-transform 会丢弃 VRMC_vrm 扩展，VRM 文件不能用它压缩',
  ],
  difficulty: 3,
  params: {
    avatar: { type: 'select', label: '形象', options: ['写实（RPM）', '二次元（VRM）'], default: '写实（RPM）' },
    emotion: { type: 'select', label: '情感', options: ['默认', '开心', '悲伤', '生气', '温柔'], default: '默认' },
    rate: { type: 'number', label: '语速（兜底轨）', min: 0.6, max: 1.6, step: 0.1, default: 1.0 },
  },
  camera: { position: [0.5, 0.4, 3.4] },
  scene: Scene,
}
export default demo
