/**
 * 转场 Shader 库 — 移植自 GL-Transitions（MIT 协议开源）与经典 FBM 算法
 * 每个转场 = 一段 GLSL transition() 函数 + 参数定义
 * 约定 uniform：uFrom/uTo（纹理）、uProgress（0..1）、uRes（画布分辨率）
 * 参数 uniform 命名 u0/u1/u2，由 params 定义映射到滑杆
 */

export interface TransitionParamDef {
  key: string // 对应 uniform 名（u0/u1/u2）
  label: string
  min: number
  max: number
  step: number
  default: number
}

export interface TransitionDef {
  id: string
  name: string
  glsl: string // 实现 vec4 transition(vec2 uv)
  params: TransitionParamDef[]
}

/** 组装完整 fragment shader */
export function buildFragment(def: TransitionDef): string {
  const uniformDecls = def.params.map((p) => `uniform float ${p.key};`).join('\n')
  return /* glsl */ `
precision highp float;
uniform sampler2D uFrom;
uniform sampler2D uTo;
uniform float uProgress;
uniform vec2 uRes;
${uniformDecls}
varying vec2 vUv;

vec4 getFromColor(vec2 uv) { return texture2D(uFrom, uv); }
vec4 getToColor(vec2 uv) { return texture2D(uTo, uv); }

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec3 mod289(vec3 x){ return x - floor(x * (1.0/289.0)) * 289.0; }
vec4 mod289(vec4 x){ return x - floor(x * (1.0/289.0)) * 289.0; }
vec4 permute(vec4 x){ return mod289(((x*34.0)+1.0)*x); }
vec4 taylorInvSqrt(vec4 r){ return 1.79284291400159 - 0.85373472095314 * r; }
float snoise(vec3 v){
  const vec2 C = vec2(1.0/6.0, 1.0/3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
  vec3 i = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;
  i = mod289(i);
  vec4 p = permute(permute(permute(i.z + vec4(0.0, i1.z, i2.z, 1.0)) + i.y + vec4(0.0, i1.y, i2.y, 1.0)) + i.x + vec4(0.0, i1.x, i2.x, 1.0));
  float n_ = 0.142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;
  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);
  vec4 norm = taylorInvSqrt(vec4(dot(p0,p0), dot(p1,p1), dot(p2,p2), dot(p3,p3)));
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
  vec4 m = max(0.6 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m*m, vec4(dot(p0,x0), dot(p1,x1), dot(p2,x2), dot(p3,x3)));
}
float fbm(vec3 p){
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { v += a * snoise(p); p *= 2.03; a *= 0.5; }
  return v;
}

${def.glsl}

void main() {
  gl_FragColor = transition(vUv);
}
`
}

const P = (key: string, label: string, min: number, max: number, step: number, def: number): TransitionParamDef => ({
  key, label, min, max, step, default: def,
})

export const TRANSITIONS: TransitionDef[] = [
  {
    id: 'fade',
    name: '交叉淡化',
    params: [P('u0', '暗部先行', 0, 0.5, 0.01, 0.15)],
    glsl: /* glsl */ `
vec4 transition(vec2 uv) {
  vec4 a = getFromColor(uv);
  vec4 b = getToColor(uv);
  // 亮度偏置：暗部先过渡，高光最后，更有胶片感
  float lum = dot(a.rgb, vec3(0.299, 0.587, 0.114));
  float t = clamp((uProgress - (1.0 - lum) * u0) / max(1.0 - u0, 0.05), 0.0, 1.0);
  return mix(a, b, smoothstep(0.0, 1.0, t));
}`,
  },
  {
    id: 'directional',
    name: '方向擦除',
    params: [P('u0', '角度', 0, 6.283, 0.01, 0), P('u1', '羽化', 0.001, 0.4, 0.005, 0.08)],
    glsl: /* glsl */ `
vec4 transition(vec2 uv) {
  vec2 dir = normalize(vec2(cos(u0), sin(u0)));
  // 像素在擦除方向上的归一化投影 [0,1]
  float f = dot(uv - 0.5, dir) * 0.5 + 0.5;
  // uProgress 越过该像素的投影值时切换到新图（带羽化）
  float m = clamp((uProgress * (1.0 + 2.0 * u1) - f) / max(2.0 * u1, 0.001) + 0.5, 0.0, 1.0);
  return mix(getFromColor(uv), getToColor(uv), m);
}`,
  },
  {
    id: 'circleopen',
    name: '圆形展开',
    params: [P('u0', '羽化', 0.001, 0.3, 0.005, 0.05)],
    glsl: /* glsl */ `
vec4 transition(vec2 uv) {
  float aspect = uRes.x / uRes.y;
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);
  float dist = length(p);
  float maxR = length(vec2(aspect, 1.0) * 0.5);
  float r = uProgress * (maxR + u0);
  float m = smoothstep(r - u0, r + u0, dist);
  return mix(getToColor(uv), getFromColor(uv), m);
}`,
  },
  {
    id: 'blinds',
    name: '百叶窗',
    params: [P('u0', '叶片数', 3, 30, 1, 10), P('u1', '方向(0竖/1横)', 0, 1, 1, 0)],
    glsl: /* glsl */ `
vec4 transition(vec2 uv) {
  float coord = mix(uv.x, uv.y, u1);
  float slat = fract(coord * u0);
  float m = step(slat, uProgress);
  return mix(getFromColor(uv), getToColor(uv), m);
}`,
  },
  {
    id: 'pixelize',
    name: '像素化',
    params: [P('u0', '方块数(横)', 8, 80, 1, 40)],
    glsl: /* glsl */ `
vec4 transition(vec2 uv) {
  float aspect = uRes.x / uRes.y;
  vec2 sq = vec2(u0, max(1.0, u0 / aspect));
  // 中点像素化最重，首尾清晰
  float k = clamp(sin(uProgress * 3.14159) * 1.6, 0.0, 1.0);
  vec2 suv = mix(uv, (floor(uv * sq) + 0.5) / sq, k);
  return uProgress < 0.5 ? getFromColor(suv) : getToColor(suv);
}`,
  },
  {
    id: 'ripple',
    name: '涟漪扩散',
    params: [P('u0', '振幅', 0, 0.2, 0.005, 0.05), P('u1', '频率', 5, 60, 1, 30)],
    glsl: /* glsl */ `
vec4 transition(vec2 uv) {
  float aspect = uRes.x / uRes.y;
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);
  float dist = length(p);
  vec2 dir = dist > 0.0001 ? (p / dist) / vec2(aspect, 1.0) : vec2(0.0);
  // 环形波纹位移，随波前推进衰减
  float ring = sin((dist - uProgress * 1.2) * u1) * u0 * uProgress * (1.0 - uProgress) * 4.0;
  vec2 uvd = clamp(uv + dir * ring, 0.0, 1.0);
  // 径向波前揭示
  float front = uProgress * 1.25;
  float m = clamp(smoothstep(dist, dist + 0.2, front), 0.0, 1.0);
  return mix(getFromColor(uvd), getToColor(uvd), m);
}`,
  },
  {
    id: 'wind',
    name: '疾风扫过',
    params: [P('u0', '边缘随机', 0, 0.5, 0.01, 0.2)],
    glsl: /* glsl */ `
vec4 transition(vec2 uv) {
  // 每行随机延迟，扫过阈值随 uProgress 左→右推进
  float r = hash12(vec2(floor(uv.y * 40.0), 3.7)) * u0;
  float th = uProgress * (1.0 + u0);
  float m = smoothstep(uv.x + r - 0.02, uv.x + r + 0.02, th);
  return mix(getFromColor(uv), getToColor(uv), m);
}`,
  },
  {
    id: 'crosswarp',
    name: '交叉扭曲',
    params: [P('u0', '强度', 0.1, 2, 0.05, 0.8)],
    glsl: /* glsl */ `
vec4 transition(vec2 uv) {
  float x = uProgress;
  // 两图互相穿过：旧图右移+挤压，新图从左侧进入
  float s = sin(x * 3.14159) * u0 * 0.3;
  vec2 ua = uv + vec2(x * u0 * 0.6, 0.0) + (uv - 0.5) * s * vec2(1.0, -0.5);
  vec2 ub = uv - vec2((1.0 - x) * u0 * 0.6, 0.0) - (uv - 0.5) * s * vec2(1.0, -0.5);
  return mix(getFromColor(clamp(ua, 0.0, 1.0)), getToColor(clamp(ub, 0.0, 1.0)), smoothstep(0.2, 0.8, x));
}`,
  },
  {
    id: 'blocks',
    name: '矩阵方块',
    params: [P('u0', '列数', 4, 32, 1, 14), P('u1', '随机延迟', 0.05, 0.8, 0.05, 0.4)],
    glsl: /* glsl */ `
vec4 transition(vec2 uv) {
  float aspect = uRes.x / uRes.y;
  vec2 grid = vec2(u0, max(1.0, floor(u0 / aspect)));
  vec2 cell = floor(uv * grid);
  float rnd = hash12(cell + 7.0);
  float t = clamp((uProgress * (1.0 + u1) - rnd * u1) / max(1.0 - u1, 0.05), 0.0, 1.0);
  return mix(getFromColor(uv), getToColor(uv), step(0.5, t));
}`,
  },
  {
    id: 'burn',
    name: '燃烧溶解',
    params: [P('u0', '火焰宽度', 0.02, 0.4, 0.01, 0.15), P('u1', '噪声尺度', 1, 8, 0.1, 3.5)],
    glsl: /* glsl */ `
vec4 transition(vec2 uv) {
  float n = fbm(vec3(uv * u1, 1.7)) * 0.5 + 0.5;
  float t = uProgress * (1.0 + u0 * 2.0) - u0;
  float m = smoothstep(t - u0, t + u0, n);
  // 火焰边缘色
  float edge = smoothstep(t - u0, t, n) - smoothstep(t, t + u0, n);
  vec3 fire = mix(vec3(1.0, 0.85, 0.2), vec3(1.0, 0.25, 0.05), smoothstep(t - u0, t, n));
  vec4 col = mix(getToColor(uv), getFromColor(uv), m);
  col.rgb += fire * edge * 1.6;
  return col;
}`,
  },
  {
    id: 'morph',
    name: '噪声形变',
    params: [P('u0', '强度', 0.05, 1.5, 0.05, 0.6), P('u1', '噪声尺度', 1, 10, 0.1, 4.0)],
    glsl: /* glsl */ `
vec4 transition(vec2 uv) {
  float amp = sin(uProgress * 3.14159) * u0;
  vec2 offA = vec2(snoise(vec3(uv * u1, 0.0)), snoise(vec3(uv * u1, 11.3))) * amp * 0.5;
  vec2 offB = vec2(snoise(vec3(uv * u1, 5.7)), snoise(vec3(uv * u1, 23.1))) * amp * 0.5;
  vec4 a = getFromColor(clamp(uv + offA, 0.0, 1.0));
  vec4 b = getToColor(clamp(uv - offB, 0.0, 1.0));
  return mix(a, b, smoothstep(0.15, 0.85, uProgress));
}`,
  },
  {
    id: 'glitch',
    name: '故障切片',
    params: [P('u0', '强度', 0.02, 0.5, 0.01, 0.15), P('u1', '切片数', 4, 40, 1, 16)],
    glsl: /* glsl */ `
vec4 transition(vec2 uv) {
  float amp = sin(uProgress * 3.14159);
  float row = floor(uv.y * u1);
  float shift = (hash12(vec2(row, floor(uProgress * 8.0))) - 0.5) * u0 * amp;
  vec2 uvA = vec2(fract(uv.x + shift), uv.y);
  vec2 uvB = vec2(fract(uv.x - shift), uv.y);
  float m = step(1.0 - uProgress, (row + 1.0) / u1);
  vec4 a = getFromColor(uvA);
  vec4 b = getToColor(uvB);
  // RGB 分离
  a.r = getFromColor(vec2(fract(uvA.x + 0.008 * amp), uvA.y)).r;
  b.b = getToColor(vec2(fract(uvB.x - 0.008 * amp), uvB.y)).b;
  return mix(a, b, m);
}`,
  },
]

export const TRANSITION_MAP = new Map(TRANSITIONS.map((t) => [t.id, t]))

export function getTransition(id: string): TransitionDef {
  return TRANSITION_MAP.get(id) ?? TRANSITIONS[0]
}

export function defaultParams(def: TransitionDef): Record<string, number> {
  const out: Record<string, number> = {}
  for (const p of def.params) out[p.key] = p.default
  return out
}
