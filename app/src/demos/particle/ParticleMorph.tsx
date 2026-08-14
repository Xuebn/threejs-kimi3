import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { MeshSurfaceSampler } from 'three/examples/jsm/math/MeshSurfaceSampler.js'
import type { DemoDefinition, DemoSceneProps } from '@/core/types'

const COUNT = 9000

const VERT = /* glsl */ `
attribute vec3 aTarget;
attribute float aSeed;
uniform float uProgress;
uniform float uSize;
uniform float uTime;
uniform float uSwirl;
varying float vMix;
varying float vSeed;
void main() {
  float p = uProgress;
  float ease = p * p * (3.0 - 2.0 * p);
  vec3 pos = mix(position, aTarget, ease);
  // 过渡中段加螺旋扰动，避免"直线插值"的廉价感
  float mid = sin(p * 3.14159265);
  float ang = mid * uSwirl + aSeed * 6.28318;
  float c = cos(ang), s = sin(ang);
  pos.xz = mat2(c, -s, s, c) * pos.xz;
  pos.y += mid * 0.35 * sin(aSeed * 17.0 + uTime * 2.0);
  vMix = ease;
  vSeed = aSeed;
  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  gl_PointSize = uSize * (2.2 / -mv.z);
  gl_Position = projectionMatrix * mv;
}
`

const FRAG = /* glsl */ `
uniform vec3 uColorA;
uniform vec3 uColorB;
varying float vMix;
varying float vSeed;
void main() {
  vec2 d = gl_PointCoord - 0.5;
  if (dot(d, d) > 0.25) discard;
  vec3 col = mix(uColorA, uColorB, vMix) * (0.8 + vSeed * 0.4);
  gl_FragColor = vec4(col, 1.0);
}
`

interface Shape {
  name: string
  geo: THREE.BufferGeometry
  color: string
}

function samplePoints(geo: THREE.BufferGeometry, n: number): Float32Array {
  const mesh = new THREE.Mesh(geo)
  const sampler = new MeshSurfaceSampler(mesh).build()
  const out = new Float32Array(n * 3)
  const p = new THREE.Vector3()
  for (let i = 0; i < n; i++) {
    sampler.sample(p)
    out[i * 3] = p.x
    out[i * 3 + 1] = p.y
    out[i * 3 + 2] = p.z
  }
  geo.dispose()
  return out
}

function Scene({ params }: DemoSceneProps) {
  const matRef = useRef<THREE.ShaderMaterial>(null!)
  const pointsRef = useRef<THREE.Points>(null!)
  const anim = useRef({ from: 0, to: 1, t: 1 }) // t=1 表示静止
  const timer = useRef(2)

  const shapes = useMemo<Shape[]>(
    () => [
      { name: '球体', geo: new THREE.SphereGeometry(1.7, 48, 48), color: '#22d3ee' },
      { name: '环面纽结', geo: new THREE.TorusKnotGeometry(1.25, 0.4, 160, 24), color: '#a78bfa' },
      { name: '立方体', geo: new THREE.BoxGeometry(2.3, 2.3, 2.3, 28, 28, 28), color: '#34d399' },
      { name: '圆锥', geo: new THREE.ConeGeometry(1.6, 2.6, 48, 24), color: '#fb7185' },
    ],
    [],
  )
  const samples = useMemo(() => shapes.map((s) => samplePoints(s.geo, COUNT)), [shapes])

  const geometry = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(samples[0].slice(), 3))
    g.setAttribute('aTarget', new THREE.BufferAttribute(samples[1].slice(), 3))
    const seeds = new Float32Array(COUNT)
    for (let i = 0; i < COUNT; i++) seeds[i] = Math.random()
    g.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1))
    return g
  }, [samples])

  const uniforms = useMemo(
    () => ({
      uProgress: { value: 1 },
      uSize: { value: 14 },
      uTime: { value: 0 },
      uSwirl: { value: 2.2 },
      uColorA: { value: new THREE.Color(shapes[0].color) },
      uColorB: { value: new THREE.Color(shapes[1].color) },
    }),
    [shapes],
  )

  const startMorph = (toIdx: number) => {
    const g = geometry
    const a = anim.current
    if (a.to === toIdx && a.t >= 1) return
    // 把当前插值结果烘焙进 position，作为新起点（无跳变）
    const pos = g.getAttribute('position') as THREE.BufferAttribute
    const tgt = g.getAttribute('aTarget') as THREE.BufferAttribute
    const p = a.t * a.t * (3 - 2 * a.t)
    for (let i = 0; i < pos.count * 3; i++) {
      pos.array[i] = (pos.array[i] as number) + ((tgt.array[i] as number) - (pos.array[i] as number)) * p
    }
    pos.needsUpdate = true
    tgt.array.set(samples[toIdx])
    tgt.needsUpdate = true
    matRef.current.uniforms.uColorA.value.copy(matRef.current.uniforms.uColorB.value as THREE.Color)
    matRef.current.uniforms.uColorB.value.set(shapes[toIdx].color)
    a.from = a.to
    a.to = toIdx
    a.t = 0
  }

  // 手动选择目标
  const targetParam = params.target as number
  useEffect(() => {
    if (targetParam >= 0 && targetParam < shapes.length) startMorph(targetParam)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetParam])

  useFrame(({ clock }, delta) => {
    const a = anim.current
    const u = matRef.current.uniforms
    u.uTime.value = clock.elapsedTime
    u.uSize.value = params.size as number
    u.uSwirl.value = params.swirl as number
    if (a.t < 1) {
      a.t = Math.min(1, a.t + delta / (params.duration as number))
      u.uProgress.value = a.t
    } else if (params.autoCycle) {
      timer.current -= delta
      if (timer.current <= 0) {
        timer.current = params.interval as number
        startMorph((a.to + 1) % shapes.length)
      }
    }
    pointsRef.current.rotation.y = clock.elapsedTime * 0.15
  })

  return (
    <points ref={pointsRef} geometry={geometry} frustumCulled={false}>
      <shaderMaterial
        ref={matRef}
        vertexShader={VERT}
        fragmentShader={FRAG}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
      {/* 占位：geometry 通过 props 注入，材质在上面 */}
    </points>
  )
}

const demo: DemoDefinition = {
  id: 'particle/morph',
  title: 'Particle Morph 粒子形变',
  category: 'particle',
  tags: ['morph', '顶点插值', 'MeshSurfaceSampler', '9000 粒子'],
  description: '9000 个粒子在球体/环面纽结/立方体/圆锥四种采样点云之间形变，过渡中段加入螺旋扰动避免直线插值的廉价感。',
  docs: [
    'MeshSurfaceSampler：在任意几何体表面均匀采样点云（蒙特卡洛 + 面积加权）',
    '换目标时把当前插值结果烘焙回 position 属性作为新起点——任意时刻切换都无跳变',
    '顶点着色器只做 mix + 旋转扰动，全部计算在 GPU，CPU 每帧零开销',
    'gl_PointSize 按 1/深度 衰减，系数调小避免近处粒子过曝成一团白',
  ],
  difficulty: 3,
  params: {
    target: { type: 'number', label: '目标形状(0球1纽结2立方3锥)', min: 0, max: 3, step: 1, default: 1 },
    autoCycle: { type: 'boolean', label: '自动循环', default: true },
    interval: { type: 'number', label: '循环间隔', min: 1, max: 6, step: 0.5, default: 2.5 },
    duration: { type: 'number', label: '形变时长', min: 0.5, max: 4, step: 0.1, default: 1.8 },
    swirl: { type: 'number', label: '螺旋扰动', min: 0, max: 6, step: 0.1, default: 2.2 },
    size: { type: 'number', label: '粒子大小', min: 4, max: 30, step: 1, default: 14 },
  },
  camera: { position: [0, 0.5, 6.5] },
  scene: Scene,
}
export default demo
