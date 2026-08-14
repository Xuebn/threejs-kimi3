import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { DemoDefinition, DemoSceneProps } from '@/core/types'
import { makeWall, WALL_A, WALL_B } from './wallTexture'

const COLS = 20
const ROWS = 12
const MAX_DELAY = 0.55

function hash(n: number) {
  const x = Math.sin(n * 127.1) * 43758.5453
  return x - Math.floor(x)
}

function buildGeometry(mode: string) {
  const base = new THREE.BoxGeometry(0.92, 0.92, 0.14)
  const geo = new THREE.InstancedBufferGeometry()
  geo.index = base.index
  geo.setAttribute('position', base.attributes.position)
  geo.setAttribute('uv', base.attributes.uv)

  const total = COLS * ROWS
  const offsets = new Float32Array(total * 3)
  const delays = new Float32Array(total)
  const grids = new Float32Array(total * 2)
  const xc = (COLS - 1) / 2
  const yc = (ROWS - 1) / 2
  const maxDist = Math.sqrt(xc * xc + yc * yc)

  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const i = row * COLS + col
      offsets[i * 3] = col - xc
      offsets[i * 3 + 1] = yc - row
      offsets[i * 3 + 2] = 0
      grids[i * 2] = col
      grids[i * 2 + 1] = ROWS - 1 - row // 自下而上的行号，用于 v 坐标

      let d = 0
      switch (mode) {
        case '从左到右':
          d = col / (COLS - 1)
          break
        case '从右到左':
          d = 1 - col / (COLS - 1)
          break
        case '中心扩散':
          d = Math.sqrt((col - xc) ** 2 + (row - yc) ** 2) / maxDist
          break
        case '四周汇聚':
          d = 1 - Math.sqrt((col - xc) ** 2 + (row - yc) ** 2) / maxDist
          break
        case '对角':
          d = (col + row) / (COLS + ROWS - 2)
          break
        default:
          d = hash(i)
      }
      delays[i] = d * MAX_DELAY
    }
  }
  geo.setAttribute('aOffset', new THREE.InstancedBufferAttribute(offsets, 3))
  geo.setAttribute('aDelay', new THREE.InstancedBufferAttribute(delays, 1))
  geo.setAttribute('aGrid', new THREE.InstancedBufferAttribute(grids, 2))
  geo.instanceCount = total
  base.dispose()
  return geo
}

const VERT = /* glsl */ `
attribute vec3 aOffset;
attribute float aDelay;
attribute vec2 aGrid;
uniform float uProgress;
varying vec2 vLocal;
varying vec2 vGrid;
varying float vAngle;
void main() {
  float t = clamp(uProgress * (1.0 + ${MAX_DELAY}) - aDelay, 0.0, 1.0);
  // easeInOutCubic
  float e = t < 0.5 ? 4.0 * t * t * t : 1.0 - pow(-2.0 * t + 2.0, 3.0) * 0.5;
  float angle = e * 3.14159265;
  float c = cos(angle);
  float s = sin(angle);
  vLocal = position.xy / 0.92 + 0.5;
  vGrid = aGrid;
  vAngle = angle;
  vec3 p = vec3(position.x, c * position.y - s * position.z, s * position.y + c * position.z);
  p.z += sin(e * 3.14159265) * 0.45; // 翻转途中向镜头拱起
  p += aOffset;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}
`

const FRAG = /* glsl */ `
uniform sampler2D uTexA;
uniform sampler2D uTexB;
varying vec2 vLocal;
varying vec2 vGrid;
varying float vAngle;
void main() {
  // 用局部坐标映射整面墙的 uv；翻到背面时镜像 u
  float lx = vAngle > 1.5707963 ? 1.0 - vLocal.x : vLocal.x;
  vec2 uv = vec2((lx + vGrid.x) / ${COLS}.0, (vLocal.y + vGrid.y) / ${ROWS}.0);
  vec4 col = vAngle > 1.5707963 ? texture2D(uTexB, uv) : texture2D(uTexA, uv);
  float shade = 0.62 + 0.38 * abs(cos(vAngle));
  gl_FragColor = vec4(col.rgb * shade, 1.0);
}
`

function Scene({ params }: DemoSceneProps) {
  const mat = useRef<THREE.ShaderMaterial>(null!)
  const state = useRef({ progress: 0, dir: 1 })
  const direction = params.direction as string
  const auto = params.auto as boolean

  const geometry = useMemo(() => buildGeometry(direction), [direction])
  useEffect(() => () => geometry.dispose(), [geometry])

  const { texA, texB } = useMemo(
    () => ({
      texA: makeWall(WALL_A.label, WALL_A.sub, WALL_A.c1, WALL_A.c2, WALL_A.accent).texture,
      texB: makeWall(WALL_B.label, WALL_B.sub, WALL_B.c1, WALL_B.c2, WALL_B.accent).texture,
    }),
    [],
  )

  const uniforms = useMemo(
    () => ({
      uProgress: { value: 0 },
      uTexA: { value: texA },
      uTexB: { value: texB },
    }),
    [texA, texB],
  )

  // 重置信号（replay 按钮）
  const reset = params.__replay ?? 0
  useEffect(() => {
    state.current.progress = 0
    state.current.dir = 1
  }, [reset])

  useFrame((_, delta) => {
    const s = state.current
    const duration = params.duration as number
    if (auto) {
      s.progress += (delta / duration) * s.dir
      if (s.progress >= 1) {
        s.progress = 1
        s.dir = -1
      } else if (s.progress <= 0) {
        s.progress = 0
        s.dir = 1
      }
      mat.current.uniforms.uProgress.value = s.progress
    } else {
      mat.current.uniforms.uProgress.value = params.progress as number
    }
  })

  return (
    <mesh geometry={geometry} frustumCulled={false}>
      <shaderMaterial ref={mat} vertexShader={VERT} fragmentShader={FRAG} uniforms={uniforms} />
    </mesh>
  )
}

const demo: DemoDefinition = {
  id: 'transition/box-flip',
  title: 'Box 翻转图片墙转场',
  category: 'transition',
  tags: ['转场', 'instancing', '图片墙', 'wave'],
  description: '20×12 的 Box 图片墙：每个 Box 按波浪延迟绕 X 轴翻转，正面贴图 A、背面贴图 B，完成整页切换。',
  docs: [
    '240 个 Box = 1 个 InstancedBufferGeometry + 1 次 DrawCall，翻转全部在顶点着色器完成',
    '波浪：aDelay 由方向模式（左→右/中心扩散/随机…）预计算，uProgress 推进触发',
    '双图映射：vLocal（Box 局部坐标）+ aGrid（格子坐标）拼出整墙 uv，背面自动镜像',
    'easeInOutCubic + 途中向镜头拱起 0.45，制造"纸牌翻页"的纵深感',
  ],
  difficulty: 3,
  params: {
    direction: {
      type: 'select',
      label: '波浪方向',
      options: ['从左到右', '从右到左', '中心扩散', '四周汇聚', '对角', '随机'],
      default: '中心扩散',
    },
    duration: { type: 'number', label: '单程时长(s)', min: 0.8, max: 6, step: 0.1, default: 2.2 },
    auto: { type: 'boolean', label: '自动往返', default: true },
    progress: { type: 'number', label: '手动进度', min: 0, max: 1, step: 0.01, default: 0 },
    replay: { type: 'button', label: '重新播放' },
  },
  camera: { position: [0, 0, 13.5] },
  scene: Scene,
}
export default demo
