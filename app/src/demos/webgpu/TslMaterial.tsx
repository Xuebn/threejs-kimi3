import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { Canvas, useFrame } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import {
  float, vec2, color, time, uv, mod, abs, dot, normalize,
  pow, smoothstep, normalView, positionViewDirection,
} from 'three/tsl'
import type { DemoDefinition, DemoSceneProps } from '@/core/types'
import { BackendBadge } from '@/webgpu/backend'

/* ---------------- 共享视觉：Fresnel + 六边形蜂窝 + 呼吸脉冲 ---------------- */

const GLSL_VERT = /* glsl */ `
varying vec3 vNormal;
varying vec3 vView;
varying vec2 vUv;
void main() {
  vNormal = normalMatrix * normal;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vView = -mv.xyz;
  vUv = uv;
  gl_Position = projectionMatrix * mv;
}
`

const GLSL_FRAG = /* glsl */ `
uniform float uTime;
uniform vec3 uColor;
varying vec3 vNormal;
varying vec3 vView;
varying vec2 vUv;

float hexDist(vec2 p) {
  p = abs(p);
  return max(dot(p, normalize(vec2(1.0, 1.7320508))), p.x);
}

void main() {
  float fresnel = pow(1.0 - clamp(dot(normalize(vNormal), normalize(vView)), 0.0, 1.0), 2.5);
  vec2 r = vec2(1.0, 1.7320508);
  vec2 h = r * 0.5;
  vec2 suv = vUv * vec2(14.0, 8.0);
  vec2 a = mod(suv, r) - h;
  vec2 b = mod(suv - h, r) - h;
  float d = min(hexDist(a), hexDist(b));
  float edge = smoothstep(0.42, 0.5, d);
  float pulse = (sin(uTime * 2.0) * 0.5 + 0.5) * 0.15;
  vec3 col = uColor * (fresnel * 1.1 + edge * 0.55 + pulse);
  gl_FragColor = vec4(col, 1.0);
}
`

function makeTslShield(hexColor: string) {
  const mat = new MeshBasicNodeMaterial({
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })
  // Fresnel：normalView / positionViewDirection 是 TSL 内置节点，免去手写 varying
  const fresnel = pow(
    float(1.0).sub(dot(normalize(normalView), positionViewDirection).clamp(0, 1)),
    2.5,
  )
  // 六边形距离场：dot(normalize(1,1.732), ap) = (ap.x + ap.y*1.732)/2，全用节点算子方法
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const hexDist = (p: any): any => {
    const ap = abs(p) as any
    return ap.x.add(ap.y.mul(1.7320508)).mul(0.5).max(ap.x)
  }
  const r = vec2(1.0, 1.7320508)
  const h = r.mul(0.5)
  const suv = uv().mul(vec2(14.0, 8.0))
  const a = mod(suv, r).sub(h)
  const b = mod(suv.sub(h), r).sub(h)
  const d = hexDist(a).min(hexDist(b))
  const edge = smoothstep(0.42, 0.5, d)
  const pulse = time.mul(2).sin().mul(0.5).add(0.5).mul(0.15)
  mat.colorNode = color(hexColor).mul(fresnel.mul(1.1).add(edge.mul(0.55)).add(pulse))
  return mat
}

/** 左侧对照组：独立 WebGL 上下文的迷你画布（WebGPURenderer 不支持手写 ShaderMaterial，
 *  这本身就是教学内容的一部分） */
function GLSLSphere({ color }: { color: string }) {
  const ref = useRef<THREE.Mesh>(null!)
  const uniforms = useMemo(
    () => ({ uTime: { value: 0 }, uColor: { value: new THREE.Color(color) } }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )
  useFrame((_, dt) => {
    ref.current.rotation.y += dt * 0.4
    ref.current.rotation.x = Math.sin(Date.now() / 3000) * 0.2
    uniforms.uTime.value += dt
    uniforms.uColor.value.set(color)
  })
  return (
    <mesh ref={ref}>
      <sphereGeometry args={[1, 64, 64]} />
      <shaderMaterial
        vertexShader={GLSL_VERT}
        fragmentShader={GLSL_FRAG}
        uniforms={uniforms}
        transparent
        blending={THREE.AdditiveBlending}
        depthWrite={false}
      />
    </mesh>
  )
}

function Label({ position, title, sub, accent }: { position: [number, number, number]; title: string; sub: string; accent: string }) {
  return (
    <Html position={position} center style={{ pointerEvents: 'none' }}>
      <div style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>
        <div style={{ color: accent, fontSize: 14, fontWeight: 700 }}>{title}</div>
        <div style={{ color: '#94a3b8', fontSize: 11, marginTop: 2 }}>{sub}</div>
      </div>
    </Html>
  )
}

function Scene({ params }: DemoSceneProps) {
  const tslRef = useRef<THREE.Mesh>(null!)
  const tslMat = useMemo(() => makeTslShield(params.color as string), // eslint-disable-line react-hooks/exhaustive-deps
    [])

  useFrame((_, dt) => {
    tslRef.current.rotation.y += dt * 0.4
    tslRef.current.rotation.x = Math.sin(Date.now() / 3000) * 0.2
  })

  return (
    <>
      <BackendBadge position={[0.8, 2.6, 0]} />
      {/* 左：GLSL 对照组（独立 WebGL 上下文的嵌入画布） */}
      <Html position={[-2.1, 0, 0]} center style={{ pointerEvents: 'none' }} zIndexRange={[5, 0]}>
        <div style={{ width: 300, height: 300 }}>
          <Canvas
            dpr={[1, 2]}
            camera={{ position: [0, 0, 3.2], fov: 45 }}
            gl={{ antialias: true, alpha: true }}
            style={{ background: 'transparent' }}
          >
            <GLSLSphere color={params.color as string} />
          </Canvas>
        </div>
      </Html>
      {/* 右：TSL NodeMaterial（同一份代码编译到 WGSL/GLSL） */}
      <mesh ref={tslRef} position={[1.4, 0, 0]} material={tslMat}>
        <sphereGeometry args={[1, 64, 64]} />
      </mesh>
      <Label position={[-2.1, -1.6, 0]} title="GLSL ShaderMaterial" sub="独立 WebGL 上下文 · 手写 varying/uniform" accent="#fbbf24" />
      <Label position={[1.4, 1.8, 0]} title="TSL NodeMaterial" sub="JS 节点图 · WGSL + GLSL 双端编译" accent="#4ade80" />
    </>
  )
}

const demo: DemoDefinition = {
  id: 'webgpu/tsl-material',
  title: 'TSL vs GLSL 材质对比',
  category: 'webgpu',
  renderer: 'webgpu',
  tags: ['WebGPU', 'TSL', 'NodeMaterial', 'GLSL', '迁移对照'],
  description: '同一视觉效果（Fresnel + 六边形蜂窝）的两种实现对照：手写 GLSL（独立 WebGL 上下文）vs TSL 节点材质——TSL 一份代码双端编译，是 three.js 着色器的新主路径。',
  docs: [
    'WebGPURenderer 不支持手写 ShaderMaterial——左侧 GLSL 球只能放在独立 WebGL 上下文里，这个限制本身就是最重要的迁移事实',
    'TSL 核心思想：材质即 JS 节点图，编译期按后端生成 WGSL 或 GLSL——与左球视觉一致正是同构证明',
    'GLSL 版需要手写 varying 传递法线/视线/uv；TSL 直接给 normalView、positionViewDirection、uv() 内置节点',
    '迁移成本主要在 plumbing（uniform/varying 改写），数学函数几乎一一对应：mod/dot/normalize 全都有',
    'uv 数学注意点：TSL 的 mod() 与 GLSL 语义一致，六边形 tiling 公式可直接平移',
  ],
  difficulty: 2,
  params: {
    color: { type: 'color', label: '护盾颜色', default: '#22d3ee' },
  },
  camera: { position: [0, 0.4, 5.5] },
  scene: Scene,
}
export default demo
