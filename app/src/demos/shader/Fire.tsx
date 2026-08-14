import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { DemoDefinition, DemoSceneProps } from '@/core/types'
import { NOISE_LIB } from '@/core/shader/chunks'

const VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

const FRAG = /* glsl */ `
uniform float uTime;
uniform float uScale;
uniform float uSpeed;
uniform float uWarp;
uniform float uIntensity;
uniform vec3 uColorHot;
uniform vec3 uColorMid;
varying vec2 vUv;
${NOISE_LIB}
void main() {
  vec2 st = vUv;
  // 域扭曲：噪声扭曲噪声，火焰的"舔舐"感来源
  vec3 p = vec3(st.x * uScale, st.y * uScale * 0.55 - uTime * uSpeed, uTime * 0.25);
  float q = fbm(p, 4);
  float n = fbm(p + q * uWarp, 4);

  // 火形：底部宽顶部收窄 + 中心更热
  float shape = (1.0 - st.y) * (0.55 + 0.45 * (1.0 - abs(st.x - 0.5) * 2.0));
  float flame = n * uIntensity * shape * 1.6 - st.y * st.y * 0.55;
  float intensity = clamp(flame, 0.0, 1.0);
  intensity = pow(intensity, 1.35);

  // 颜色 LUT：黑 → 深红 → 橙 → 黄白
  vec3 col = vec3(0.0);
  col = mix(col, uColorMid, smoothstep(0.02, 0.32, intensity));
  col = mix(col, vec3(1.0, 0.45, 0.08), smoothstep(0.32, 0.58, intensity));
  col = mix(col, uColorHot, smoothstep(0.58, 0.9, intensity));

  float alpha = smoothstep(0.0, 0.16, intensity);
  gl_FragColor = vec4(col * 1.6, alpha);
}
`

function Scene({ params }: DemoSceneProps) {
  const mat = useRef<THREE.ShaderMaterial>(null!)

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uScale: { value: 3.2 },
      uSpeed: { value: 1.4 },
      uWarp: { value: 1.1 },
      uIntensity: { value: 1.15 },
      uColorHot: { value: new THREE.Color('#fef9c3') },
      uColorMid: { value: new THREE.Color('#991b1b') },
    }),
    [],
  )

  useFrame(({ clock }) => {
    const u = mat.current.uniforms
    u.uTime.value = clock.elapsedTime
    u.uScale.value = params.scale as number
    u.uSpeed.value = params.speed as number
    u.uWarp.value = params.warp as number
    u.uIntensity.value = params.intensity as number
    u.uColorHot.value.set(params.hotColor as string)
    u.uColorMid.value.set(params.midColor as string)
  })

  return (
    <group>
      {/* 三块交叉面片模拟体积感 */}
      {[0, Math.PI / 3, (Math.PI * 2) / 3].map((ry) => (
        <mesh key={ry} rotation={[0, ry, 0]}>
          <planeGeometry args={[2.6, 3.6]} />
          <shaderMaterial
            ref={ry === 0 ? mat : undefined}
            vertexShader={VERT}
            fragmentShader={FRAG}
            uniforms={uniforms}
            transparent
            depthWrite={false}
            blending={THREE.AdditiveBlending}
            side={THREE.DoubleSide}
          />
        </mesh>
      ))}
      {/* 底部发光"火盆" */}
      <mesh position={[0, -1.85, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[1.1, 32]} />
        <meshBasicMaterial color="#7c2d12" transparent opacity={0.6} />
      </mesh>
    </group>
  )
}

const demo: DemoDefinition = {
  id: 'shader/fire',
  title: 'Fire 火焰',
  category: 'shader',
  tags: ['fire', 'fbm', 'domain-warping', '噪声'],
  description: 'FBM 噪声 + 域扭曲（domain warping）+ 颜色梯度 LUT 的程序化火焰，三块交叉面片伪造体积感。',
  docs: [
    '域扭曲：q = fbm(p) 再去扭曲第二个 fbm 的输入，是火焰"舔舐"流动的关键',
    '火形 = 噪声 × 形状函数：y 向衰减 + 中心更热 + 底宽顶窄',
    '颜色 LUT：黑→深红→橙→黄白 四段 smoothstep 渐变（温度映射）',
    '加法混合 + 交叉面片：廉价体积感；叠加 Bloom 效果更佳',
  ],
  difficulty: 2,
  params: {
    scale: { type: 'number', label: '噪声尺度', min: 1, max: 8, step: 0.1, default: 4.0 },
    speed: { type: 'number', label: '上升速度', min: 0, max: 4, step: 0.05, default: 1.7 },
    warp: { type: 'number', label: '扭曲强度', min: 0, max: 3, step: 0.05, default: 1.1 },
    intensity: { type: 'number', label: '烈度', min: 0.4, max: 2.5, step: 0.05, default: 1.15 },
    hotColor: { type: 'color', label: '高温色', default: '#fef9c3' },
    midColor: { type: 'color', label: '中温色', default: '#991b1b' },
  },
  camera: { position: [0, 0.4, 5.5] },
  scene: Scene,
}
export default demo
