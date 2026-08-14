/**
 * Azure Speech TTS 集成（动态加载 SDK，仅在配置了 key 时下载）
 * 关键技巧：PushAudioOutputStream 丢弃默认播放 → 音频只经 TalkingHead 的音频图播放，
 *           viseme/wordBoundary 事件提供精确口型与字幕时间戳。
 */
import { azureVisemeToOculus, type VisemeName } from './zhLipsync'

export interface AzureSpeechResult {
  audioBuffer: AudioBuffer
  words: string[]
  wtimes: number[]
  wdurations: number[]
  visemes: VisemeName[]
  vtimes: number[]
  vdurations: number[]
}

export const AZURE_VOICES = [
  { id: 'zh-CN-XiaoxiaoNeural', label: '晓晓（女 · 温暖）' },
  { id: 'zh-CN-XiaoyiNeural', label: '晓伊（女 · 活泼）' },
  { id: 'zh-CN-YunxiNeural', label: '云希（男 · 清亮）' },
  { id: 'zh-CN-YunjianNeural', label: '云健（男 · 沉稳）' },
]

/** 情感风格（mstts:express-as）→ 中文标签 */
export const AZURE_STYLES: Record<string, { style: string; mood: string }> = {
  默认: { style: '', mood: 'neutral' },
  开心: { style: 'cheerful', mood: 'happy' },
  悲伤: { style: 'sad', mood: 'sad' },
  生气: { style: 'angry', mood: 'angry' },
  温柔: { style: 'gentle', mood: 'relaxed' },
}

export async function synthesizeWithViseme(
  text: string,
  key: string,
  region: string,
  voice: string,
  emotion = '默认',
): Promise<AzureSpeechResult> {
  const SDK = await import('microsoft-cognitiveservices-speech-sdk')

  const speechConfig = SDK.SpeechConfig.fromSubscription(key, region)
  speechConfig.speechSynthesisVoiceName = voice
  speechConfig.speechSynthesisOutputFormat =
    SDK.SpeechSynthesisOutputFormat.Audio24Khz48KBitRateMonoMp3

  const words: { t: string; ms: number; dur: number }[] = []
  const vis: { id: number; ms: number }[] = []

  // 丢弃默认播放（空回调输出流），音频由 TalkingHead 统一播放
  const sink = { write: () => undefined, close: () => undefined }
  const audioConfig = SDK.AudioConfig.fromStreamOutput(sink as never)
  const synthesizer = new SDK.SpeechSynthesizer(speechConfig, audioConfig)

  try {
    const result = await new Promise<{ audioData: ArrayBuffer }>((resolve, reject) => {
      synthesizer.visemeReceived = (_s, e) => {
        vis.push({ id: e.visemeId, ms: e.audioOffset / 10000 })
      }
      synthesizer.wordBoundary = (_s, e) => {
        words.push({ t: e.text, ms: e.audioOffset / 10000, dur: e.duration / 10000 })
      }
      // 情感 SSML：mstts:express-as 包裹（晓晓等神经音色支持 cheerful/sad/angry/gentle）
      const style = AZURE_STYLES[emotion]?.style
      const onOk = (r: unknown) => resolve(r as { audioData: ArrayBuffer })
      const onErr = (e: unknown) => reject(new Error(String(e)))
      if (style) {
        const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        const ssml =
          `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xmlns:mstts="https://www.w3.org/2001/mstts" xml:lang="zh-CN">` +
          `<voice name="${voice}"><mstts:express-as style="${style}">${esc(text)}</mstts:express-as></voice></speak>`
        synthesizer.speakSsmlAsync(ssml, onOk, onErr)
      } else {
        synthesizer.speakTextAsync(text, onOk, onErr)
      }
    })

    const ctx = new AudioContext()
    const audioBuffer = await ctx.decodeAudioData(result.audioData.slice(0))

    const visemes: VisemeName[] = []
    const vtimes: number[] = []
    const vdurations: number[] = []
    for (let i = 0; i < vis.length; i++) {
      visemes.push(azureVisemeToOculus(vis[i].id))
      vtimes.push(Math.round(vis[i].ms))
      const next = vis[i + 1]?.ms ?? vis[i].ms + 120
      vdurations.push(Math.round(Math.max(40, next - vis[i].ms)))
    }

    return {
      audioBuffer,
      words: words.map((w) => w.t),
      wtimes: words.map((w) => Math.round(w.ms)),
      wdurations: words.map((w) => Math.round(Math.max(60, w.dur))),
      visemes,
      vtimes,
      vdurations,
    }
  } finally {
    synthesizer.close()
  }
}

/* ---------------- 设置持久化（key 不出浏览器） ---------------- */
const STORAGE_KEY = 'vizlab.azureSpeech'

export interface AzureSettings {
  key: string
  region: string
  voice: string
}

export function loadAzureSettings(): AzureSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) return { voice: AZURE_VOICES[0].id, region: 'eastasia', ...JSON.parse(raw) }
  } catch { /* ignore */ }
  return { key: '', region: 'eastasia', voice: AZURE_VOICES[0].id }
}

export function saveAzureSettings(s: AzureSettings) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(s))
}
