/**
 * VrmAvatar：VRM 二次元形象驱动器（three-vrm + R3F）
 * 与 TalkingHead 共用同一份 Oculus viseme 时间轴：
 *   元音 aa/E/I/O/U → VRM 预置表情 aa/ee/ih/ou/oh，辅音与 sil → 闭口
 * 自带 idle 眨眼 / 头部微动 / 视线跟随相机 / 情感表情。
 */
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { VRMLoaderPlugin } from '@pixiv/three-vrm'
import type { VRM } from '@pixiv/three-vrm'
import type { LipsyncTimeline, VisemeName } from './zhLipsync'

export interface SpeakPayload {
  timeline: LipsyncTimeline
  /** Azure 轨的音频（null = Web Speech 轨，声音由浏览器自己出） */
  audioBuffer?: AudioBuffer | null
  onSubtitle?: (s: string) => void
}

export interface VrmDriver {
  speak(p: SpeakPayload): void
  stopSpeaking(): void
  setEmotion(mood: string): void
}

/** Oculus viseme → VRM 表情 [表情名, 权重]；辅音/沉默返回 null（闭口） */
function visemeToExpr(v: VisemeName): [string, number] | null {
  switch (v) {
    case 'aa': return ['aa', 1]
    case 'E': return ['ee', 0.9]
    case 'I': return ['ih', 0.9]
    case 'O': return ['oh', 0.9]
    case 'U': return ['ou', 0.9]
    default: return null
  }
}

const EMOTION_EXPR: Record<string, string> = {
  happy: 'happy', sad: 'sad', angry: 'angry', relaxed: 'relaxed', neutral: 'neutral',
}

interface Props {
  url: string
  onReady?: (ok: boolean, msg?: string) => void
}

export const VrmAvatar = forwardRef<VrmDriver, Props>(function VrmAvatar({ url, onReady }, ref) {
  const scene = useThree((s) => s.scene)
  const camera = useThree((s) => s.camera)
  const vrmRef = useRef<VRM | null>(null)
  const stateRef = useRef({
    // 口型队列
    queue: [] as { t: number; d: number; expr: string | null; w: number }[],
    words: [] as { t: number; s: string }[],
    speakStart: 0,
    speaking: false,
    onSubtitle: undefined as ((s: string) => void) | undefined,
    // 眨眼
    nextBlink: 0,
    blinkStart: -1,
    // 情感
    moodExpr: 'neutral',
    // 音频
    source: null as AudioBufferSourceNode | null,
    audioCtx: null as AudioContext | null,
  })

  const loader = useMemo(() => {
    const l = new GLTFLoader()
    l.register((parser) => new VRMLoaderPlugin(parser))
    return l
  }, [])

  useEffect(() => {
    let disposed = false
    loader.loadAsync(url).then((gltf) => {
      if (disposed) return
      const vrm = gltf.userData.vrm as VRM
      vrmRef.current = vrm
      // 自动取景：先归一化身高到 1.55m（示例模型原生偏大），再上胸对原点、右移避开 docs 面板
      const bbox = new THREE.Box3().setFromObject(vrm.scene)
      const h = bbox.max.y - bbox.min.y
      const s = 1.55 / h
      vrm.scene.scale.setScalar(s)
      vrm.scene.position.y = -bbox.min.y * s - 1.55 * 0.58
      vrm.scene.position.x = 0.55
      scene.add(vrm.scene)
      vrm.lookAt && (vrm.lookAt.target = camera)
      onReady?.(true)
    }).catch((e) => onReady?.(false, String(e)))
    return () => {
      disposed = true
      const vrm = vrmRef.current
      if (vrm) {
        scene.remove(vrm.scene)
        vrm.scene.traverse((o) => {
          const mesh = o as THREE.Mesh
          if (mesh.geometry) mesh.geometry.dispose()
        })
        vrmRef.current = null
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url])

  useImperativeHandle(ref, (): VrmDriver => ({
    speak({ timeline, audioBuffer, onSubtitle }) {
      const st = stateRef.current
      this.stopSpeaking()
      st.speakStart = performance.now()
      st.speaking = true
      st.onSubtitle = onSubtitle
      st.queue = timeline.visemes.map((v, i) => {
        const m = visemeToExpr(v)
        return { t: timeline.vtimes[i], d: timeline.vdurations[i], expr: m?.[0] ?? null, w: m?.[1] ?? 0 }
      })
      st.words = timeline.words.map((w, i) => ({ t: timeline.wtimes[i], s: w }))
      if (audioBuffer) {
        if (!st.audioCtx) st.audioCtx = new AudioContext()
        const src = st.audioCtx.createBufferSource()
        src.buffer = audioBuffer
        src.connect(st.audioCtx.destination)
        src.start()
        st.source = src
      }
    },
    stopSpeaking() {
      const st = stateRef.current
      st.queue = []
      st.words = []
      st.speaking = false
      try { st.source?.stop() } catch { /* noop */ }
      st.source = null
      const em = vrmRef.current?.expressionManager
      if (em) for (const e of ['aa', 'ee', 'ih', 'ou', 'oh']) em.setValue(e, 0)
      st.onSubtitle?.('')
    },
    setEmotion(mood) {
      stateRef.current.moodExpr = EMOTION_EXPR[mood] ?? 'neutral'
    },
  }))

  useFrame((_, dt) => {
    const vrm = vrmRef.current
    if (!vrm) return
    const st = stateRef.current
    const em = vrm.expressionManager
    if (!em) return
    const now = performance.now()
    const lerp = Math.min(1, dt * 14)

    // ---- 口型：当前应激活的 viseme ----
    const targets: Record<string, number> = { aa: 0, ee: 0, ih: 0, ou: 0, oh: 0 }
    if (st.speaking) {
      const t = now - st.speakStart
      for (const q of st.queue) {
        if (t >= q.t && t < q.t + q.d && q.expr) targets[q.expr] = q.w
      }
      // 字幕逐字
      if (st.onSubtitle) {
        let cur = ''
        for (const w of st.words) if (t >= w.t) cur = w.s
        if (cur) st.onSubtitle(cur)
      }
      const last = st.queue[st.queue.length - 1]
      if (!last || t > last.t + last.d + 300) {
        st.speaking = false
        st.onSubtitle?.('')
      }
    }
    for (const [e, tv] of Object.entries(targets)) {
      em.setValue(e, THREE.MathUtils.lerp(em.getValue(e) ?? 0, tv, lerp))
    }

    // ---- 眨眼（随机 2-5s，180ms 三角包络）----
    if (now > st.nextBlink) {
      st.nextBlink = now + 2000 + Math.random() * 3000
      st.blinkStart = now
    }
    const bt = (now - st.blinkStart) / 180
    const blink = bt >= 0 && bt <= 1 ? Math.sin(bt * Math.PI) : 0
    em.setValue('blink', blink)

    // ---- 情感表情 ----
    for (const e of ['happy', 'sad', 'angry', 'relaxed']) {
      const tv = st.moodExpr === e ? 0.55 : 0
      em.setValue(e, THREE.MathUtils.lerp(em.getValue(e) ?? 0, tv, dt * 4))
    }

    // ---- idle 头部微动 ----
    const head = vrm.humanoid?.getNormalizedBoneNode('head')
    if (head) {
      head.rotation.x = Math.sin(now / 2400) * 0.035
      head.rotation.z = Math.sin(now / 3100) * 0.025
    }
    vrm.update(dt)
  })

  return null
})
