import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import type { DemoDefinition, DemoSceneProps } from '@/core/types'

const MAX_IMPACTS = 4

const VERT = /* glsl */ `
varying vec3 vNormal;
varying vec3 vPos;
varying vec3 vWorldPos;
void main() {
  vNormal = normalize(normalMatrix * normal);
  vPos = position;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`

const FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uTime;
uniform float uFresnelPower;
uniform float uHexScale;
uniform float uIntensity;
uniform vec4 uImpacts[${MAX_IMPACTS}]; // xyz=单位球面点, w=触发时间
varying vec3 vNormal;
varying vec3 vPos;
varying vec3 vWorldPos;

// 六边形蜂窝 tiling
float hexDist(vec2 p) {
  p = abs(p);
  return max(dot(p, normalize(vec2(1.0, 1.7320508))), p.x);
}
vec2 hexLocal(vec2 uv) {
  vec2 r = vec2(1.0, 1.7320508);
  vec2 h = r * 0.5;
  vec2 a = mod(uv, r) - h;
  vec2 b = mod(uv - h, r) - h;
  return dot(a, a) < dot(b, b) ? a : b;
}

void main() {
  vec3 viewDir = normalize(cameraPosition - vWorldPos);
  float fresnel = pow(1.0 - abs(dot(viewDir, normalize(vNormal))), uFresnelPower);

  // 球面经纬展开为 UV → 蜂窝格
  vec3 n = normalize(vPos);
  vec2 uv = vec2(atan(n.z, n.x) / 3.14159265, n.y) * uHexScale;
  vec2 gv = hexLocal(uv);
  float edge = 0.5 - hexDist(gv);
  float hexLine = 1.0 - smoothstep(0.0, 0.08, edge);

  // 冲击波纹：圆环扩散 + 蜂窝点亮 + 衰减
  float impact = 0.0;
  for (int i = 0; i < ${MAX_IMPACTS}; i++) {
    vec4 imp = uImpacts[i];
    float age = uTime - imp.w;
    if (age < 0.0 || age > 2.5 || imp.w < 0.0) continue;
    float d = distance(n, imp.xyz);              // 球面弦距
    float radius = age * 0.9;
    float ring = 1.0 - smoothstep(0.0, 0.12, abs(d - radius));
    float decay = exp(-age * 1.8);
    impact += ring * decay;
  }
  impact = min(impact, 1.5);

  float glow = fresnel * 0.9 + hexLine * (0.12 + impact * 1.4) + impact * 0.35;
  vec3 col = uColor * glow * uIntensity;
  float alpha = clamp(fresnel * 0.75 + hexLine * (0.1 + impact) + impact * 0.4, 0.0, 1.0);
  gl_FragColor = vec4(col, alpha);
}
`

function Scene({ params }: DemoSceneProps) {
  const matRef = useRef<THREE.ShaderMaterial>(null!)
  const nextImpact = useRef(0.5)
  const slot = useRef(0)

  const uniforms = useMemo(
    () => ({
      uColor: { value: new THREE.Color('#22d3ee') },
      uTime: { value: 0 },
      uFresnelPower: { value: 2.8 },
      uHexScale: { value: 10 },
      uIntensity: { value: 1.2 },
      uImpacts: { value: Array.from({ length: MAX_IMPACTS }, () => new THREE.Vector4(0, 0, 0, -1)) },
    }),
    [],
  )

  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    const u = matRef.current.uniforms
    u.uTime.value = t
    u.uColor.value.set(params.color as string)
    u.uFresnelPower.value = params.fresnelPower as number
    u.uHexScale.value = params.hexScale as number
    u.uIntensity.value = params.intensity as number
    // 按频率自动产生冲击点
    const freq = params.impactFreq as number
    if (freq > 0 && t >= nextImpact.current) {
      nextImpact.current = t + 1 / freq
      const v = new THREE.Vector3().randomDirection()
      u.uImpacts.value[slot.current].set(v.x, v.y, v.z, t)
      slot.current = (slot.current + 1) % MAX_IMPACTS
    }
  })

  return (
    <>
      <ambientLight intensity={0.3} />
      <pointLight position={[4, 4, 4]} intensity={30} color="#67e8f9" />
      {/* 护盾球 */}
      <mesh>
        <sphereGeometry args={[1.9, 96, 96]} />
        <shaderMaterial
          ref={matRef}
          vertexShader={VERT}
          fragmentShader={FRAG}
          uniforms={uniforms}
          transparent
          depthWrite={false}
          side={THREE.DoubleSide}
          blending={THREE.AdditiveBlending}
        />
      </mesh>
      {/* 被保护的核心 */}
      <mesh>
        <icosahedronGeometry args={[0.85, 1]} />
        <meshStandardMaterial color="#0e7490" roughness={0.25} metalness={0.7} emissive="#164e63" emissiveIntensity={0.4} />
      </mesh>
      <mesh rotation={[Math.PI / 2.4, 0, 0]}>
        <torusGeometry args={[2.6, 0.035, 12, 90]} />
        <meshStandardMaterial color="#155e75" roughness={0.4} metalness={0.6} />
      </mesh>
    </>
  )
}

const demo: DemoDefinition = {
  id: 'shader/energy-shield',
  title: 'Energy Shield 能量护盾',
  category: 'shader',
  tags: ['fresnel', '六边形蜂窝', '冲击波纹', 'additive'],
  description: '科幻能量护盾：Fresnel 边缘光 + 六边形蜂窝网格 + 冲击点圆环扩散并点亮蜂窝，加法混合发光。',
  docs: [
    '六边形 tiling：两套错位矩形网格取最近点，hexDist 求格内距离画网格线',
    '冲击系统：JS 侧环形缓冲区写入 4 个冲击点（球面坐标+触发时间），shader 内圆环扩散 × 指数衰减',
    '冲击波经过处蜂窝线被点亮——两套系统的耦合是本例核心',
    'Fresnel 用 abs(dot) 让球体正反面都有边缘光，配合 AdditiveBlending 出光晕感',
  ],
  difficulty: 3,
  params: {
    color: { type: 'color', label: '护盾颜色', default: '#22d3ee' },
    fresnelPower: { type: 'number', label: 'Fresnel 锐度', min: 1, max: 6, step: 0.1, default: 2.8 },
    hexScale: { type: 'number', label: '蜂窝密度', min: 4, max: 24, step: 1, default: 10 },
    impactFreq: { type: 'number', label: '冲击频率(0=关闭)', min: 0, max: 4, step: 0.1, default: 1.2 },
    intensity: { type: 'number', label: '整体亮度', min: 0.4, max: 3, step: 0.1, default: 1.2 },
  },
  camera: { position: [0, 1.2, 5.2] },
  scene: Scene,
}
export default demo
