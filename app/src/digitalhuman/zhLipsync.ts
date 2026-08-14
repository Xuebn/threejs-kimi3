/**
 * zhLipsync：中文 → Oculus viseme 口型时间轴（自研教学模块）
 *
 * 原理：汉字 → 拼音（声母/韵母）→ viseme 映射
 * - 声母按发音部位映射：双唇 b/p/m→PP，唇齿 f→FF，舌尖 d/t/l→DD …
 * - 韵母按主元音映射：a→aa，o→O，e→E，i→I，u/ü→U
 * - 每个汉字生成 [声母 viseme, 韵母 viseme] 两帧，标点处插入 sil 并延长时间
 *
 * 用于 Web Speech API 兜底轨：Azure 轨直接用 Azure 的 viseme 事件（更准）。
 */
import { pinyin } from 'pinyin-pro'

export const VISEME_NAMES = [
  'aa', 'E', 'I', 'O', 'U', 'PP', 'SS', 'TH', 'DD', 'FF', 'kk', 'nn', 'RR', 'CH', 'sil',
] as const
export type VisemeName = (typeof VISEME_NAMES)[number]

/** 声母 → viseme（按发音部位） */
const INITIAL_MAP: Record<string, VisemeName> = {
  b: 'PP', p: 'PP', m: 'PP',
  f: 'FF',
  d: 'DD', t: 'DD', l: 'DD',
  n: 'nn',
  g: 'kk', k: 'kk', h: 'kk',
  j: 'CH', q: 'CH', x: 'CH',
  zh: 'CH', ch: 'CH', sh: 'SS', r: 'RR',
  z: 'SS', c: 'SS', s: 'SS',
}

/** 韵母 → viseme（按主元音；ü 优先于 e 判断） */
function finalToViseme(fin: string): VisemeName {
  if (!fin) return 'sil'
  if (fin.includes('v') || fin.includes('ü')) return 'U'
  if (fin.includes('a')) return 'aa'
  if (fin.includes('o')) return 'O'
  if (fin.includes('e')) return 'E'
  if (fin.includes('i')) return 'I'
  if (fin.includes('u')) return 'U'
  return 'E'
}

export interface LipsyncTimeline {
  words: string[]
  wtimes: number[]
  wdurations: number[]
  visemes: VisemeName[]
  vtimes: number[]
  vdurations: number[]
  durationMs: number
}

/** Azure visemeId(0-21) → Oculus viseme 名称 */
const AZURE_TO_OCULUS: VisemeName[] = [
  'sil', // 0 silence
  'aa', // 1 ae, ax, ah
  'aa', // 2 ɑ
  'O', // 3 ɔ
  'E', // 4 ɛ, ʏ, ʌ
  'RR', // 5 ɝ
  'I', // 6 j, i, ɪ
  'U', // 7 w, u
  'O', // 8 oʊ
  'aa', // 9 aʊ
  'O', // 10 ɔɪ
  'aa', // 11 aɪ
  'kk', // 12 h
  'RR', // 13 ɹ
  'DD', // 14 l
  'SS', // 15 s, z
  'CH', // 16 ʃ, tʃ, dʒ, ʒ
  'TH', // 17 θ, ð
  'FF', // 18 f, v
  'DD', // 19 d, t, n
  'kk', // 20 k, g, ŋ
  'PP', // 21 p, b, m
]
export function azureVisemeToOculus(id: number): VisemeName {
  return AZURE_TO_OCULUS[id] ?? 'sil'
}

/**
 * 中文文本 → viseme 时间轴
 * @param text 输入文本
 * @param msPerChar 每字时长（毫秒，语速越快越短），默认 240
 */
export function textToLipsync(text: string, msPerChar = 240): LipsyncTimeline {
  const chars = Array.from(text.replace(/\s+/g, ''))
  const words: string[] = []
  const wtimes: number[] = []
  const wdurations: number[] = []
  const visemes: VisemeName[] = []
  const vtimes: number[] = []
  const vdurations: number[] = []

  let t = 0
  // 整句拼音（逐字 initial/final）
  const hanzi = chars.filter((c) => /[一-鿿]/.test(c))
  const initials = hanzi.length
    ? pinyin(hanzi.join(''), { pattern: 'initial', toneType: 'none', type: 'array' })
    : []
  const finals = hanzi.length
    ? pinyin(hanzi.join(''), { pattern: 'final', toneType: 'none', type: 'array' })
    : []
  let hz = 0

  const push = (v: VisemeName, time: number, dur: number) => {
    visemes.push(v)
    vtimes.push(Math.round(time))
    vdurations.push(Math.round(dur))
  }

  for (const ch of chars) {
    if (/[一-鿿]/.test(ch)) {
      const ini = initials[hz] ?? ''
      const fin = finals[hz] ?? ''
      hz++
      const vi = (INITIAL_MAP[ini] ?? 'sil') as VisemeName
      const vf = finalToViseme(fin)
      words.push(ch)
      wtimes.push(Math.round(t))
      wdurations.push(Math.round(msPerChar))
      // 声母占 35%，韵母占 65%
      if (vi !== 'sil') push(vi, t, msPerChar * 0.35)
      push(vf, t + msPerChar * 0.35, msPerChar * 0.65)
      t += msPerChar
    } else if (/[，。！？；、：…—]/.test(ch)) {
      // 标点：插入 sil 并停顿
      push('sil', t, msPerChar * 0.8)
      t += msPerChar * 0.8
    } else if (/[0-9a-zA-Z]/.test(ch)) {
      // 字母数字按中开口处理
      words.push(ch)
      wtimes.push(Math.round(t))
      wdurations.push(Math.round(msPerChar))
      push('aa', t, msPerChar * 0.7)
      t += msPerChar
    }
    // 其他符号跳过
  }
  // 结尾 sil
  push('sil', t, 150)
  return { words, wtimes, wdurations, visemes, vtimes, vdurations, durationMs: Math.round(t + 150) }
}
