import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { DemoDefinition, DemoSceneProps } from '@/core/types'

const VERT = /* glsl */ `
uniform float uTime;
uniform float uHeight;
uniform float uFreq;
uniform float uSpeed;
varying vec3 vNormal;
varying vec3 vViewDir;
varying float vElev;

// 三个方向叠加的正弦波
float waveH(vec2 p, float t) {
  float h = 0.0;
  h += sin(p.x * uFreq * 0.9 + t * uSpeed * 1.2) * 0.55;
  h += sin((p.x * 0.6 + p.y) * uFreq * 1.7 - t * uSpeed * 1.7) * 0.3;
  h += sin(p.y * uFreq * 2.9 + t * uSpeed * 2.3) * 0.15;
  return h * uHeight;
}

vec3 calcNormal(vec2 p, float t) {
  float e = 0.08;
  float hx = waveH(p + vec2(e, 0.0), t) - waveH(p - vec2(e, 0.0), t);
  float hz = waveH(p + vec2(0.0, e), t) - waveH(p - vec2(0.0, e), t);
  return normalize(vec3(-hx / (2.0 * e), 1.0, -hz / (2.0 * e)));
}

void main() {
  vec3 pos = position;
  float t = uTime;
  float h = waveH(pos.xz, t);
  pos.y += h;
  vElev = h;
  vNormal = calcNormal(pos.xz, t);
  vec4 worldPos = modelMatrix * vec4(pos, 1.0);
  vViewDir = normalize(cameraPosition - worldPos.xyz);
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`

const FRAG = /* glsl */ `
uniform vec3 uDeep;
uniform vec3 uShallow;
uniform float uSpec;
uniform float uFresnelPower;
varying vec3 vNormal;
varying vec3 vViewDir;
varying float vElev;
void main() {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(vViewDir);
  float fresnel = pow(1.0 - max(dot(N, V), 0.0), uFresnelPower);
  vec3 col = mix(uDeep, uShallow, clamp(fresnel * 0.85 + vElev * 0.35 + 0.15, 0.0, 1.0));
  // 太阳高光
  vec3 L = normalize(vec3(0.5, 0.8, 0.3));
  float spec = pow(max(dot(reflect(-L, N), V), 0.0), 90.0) * uSpec;
  col += vec3(1.0, 0.97, 0.9) * spec;
  gl_FragColor = vec4(col, 0.94);
}
`

function Scene({ params }: DemoSceneProps) {
  const mat = useRef<THREE.ShaderMaterial>(null!)

  const geometry = useMemo(() => {
    const g = new THREE.PlaneGeometry(24, 24, 160, 160)
    g.rotateX(-Math.PI / 2) // 直接得到 XZ 平面（y 向上），法线计算更直观
    return g
  }, [])

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uHeight: { value: 0.35 },
      uFreq: { value: 0.9 },
      uSpeed: { value: 1.2 },
      uDeep: { value: new THREE.Color('#083344') },
      uShallow: { value: new THREE.Color('#22d3ee') },
      uSpec: { value: 1.2 },
      uFresnelPower: { value: 2.5 },
    }),
    [],
  )

  useFrame(({ clock }) => {
    const u = mat.current.uniforms
    u.uTime.value = clock.elapsedTime
    u.uHeight.value = params.waveHeight as number
    u.uFreq.value = params.waveFreq as number
    u.uSpeed.value = params.speed as number
    u.uDeep.value.set(params.deepColor as string)
    u.uShallow.value.set(params.shallowColor as string)
    u.uSpec.value = params.specular as number
    u.uFresnelPower.value = params.fresnelPower as number
    mat.current.wireframe = params.wireframe as boolean
  })

  return (
    <mesh geometry={geometry}>
      <shaderMaterial
        ref={mat}
        vertexShader={VERT}
        fragmentShader={FRAG}
        uniforms={uniforms}
        transparent
      />
    </mesh>
  )
}

const demo: DemoDefinition = {
  id: 'shader/water',
  title: 'Water 水面',
  category: 'shader',
  tags: ['water', 'wave', 'fresnel', 'specular'],
  description: '三向正弦波叠加的顶点波浪 + 有限差分解析法线 + 菲涅尔深浅水混合 + 太阳高光。',
  docs: [
    '顶点波浪：3 个不同方向/频率/振幅的正弦叠加，胜过单波的机械感',
    '法线不靠几何体计算：对波高场做有限差分（e 邻域采样）直接求梯度',
    '菲涅尔项混合深水/浅水色：掠射角更浅更亮，符合真实水体观感',
    '高光：reflect(-L, N)·V 的 90 次幂，产生细碎的阳光碎金',
  ],
  difficulty: 2,
  params: {
    waveHeight: { type: 'number', label: '波高', min: 0, max: 1.2, step: 0.01, default: 0.35 },
    waveFreq: { type: 'number', label: '波频', min: 0.2, max: 3, step: 0.05, default: 0.9 },
    speed: { type: 'number', label: '波速', min: 0, max: 4, step: 0.05, default: 1.2 },
    deepColor: { type: 'color', label: '深水色', default: '#083344' },
    shallowColor: { type: 'color', label: '浅水色', default: '#22d3ee' },
    specular: { type: 'number', label: '高光强度', min: 0, max: 3, step: 0.05, default: 1.2 },
    fresnelPower: { type: 'number', label: '菲涅尔 Power', min: 0.5, max: 6, step: 0.1, default: 2.5 },
    wireframe: { type: 'boolean', label: '线框模式', default: false },
  },
  camera: { position: [0, 4.5, 9] },
  scene: Scene,
}
export default demo
