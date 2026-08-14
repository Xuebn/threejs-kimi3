export interface ShaderTemplate {
  id: string
  name: string
  code: string
  withNoise: boolean
}

/** uniform 注释约定：
 *  uniform float uSpeed; // range: 0..5, 1.2   → 滑杆
 *  uniform vec3 uColor;  // color: #22d3ee      → 色板
 */
export const TEMPLATES: ShaderTemplate[] = [
  {
    id: 'plasma',
    name: '等离子渐变（入门）',
    withNoise: false,
    code: `// 在 main() 中可用：vUv / uTime / uResolution / uMouse
// uniform 注释约定会自动生成右侧调节面板

uniform float uSpeed;   // range: 0..5, 1.0
uniform float uScale;   // range: 2..20, 8.0
uniform vec3 uColorA;   // color: #22d3ee
uniform vec3 uColorB;   // color: #7c3aed

void main() {
  vec2 uv = vUv * uScale;
  float t = uTime * uSpeed;
  float v = sin(uv.x + t) + sin((uv.y + t) * 0.5) + sin((uv.x + uv.y + t) * 0.4);
  v = v * 0.5 + 0.5;
  vec3 col = mix(uColorA, uColorB, v / 1.5);
  // 鼠标位置发光
  float d = distance(vUv, uMouse);
  col += vec3(0.15) * smoothstep(0.3, 0.0, d);
  gl_FragColor = vec4(col, 1.0);
}
`,
  },
  {
    id: 'fbm-cloud',
    name: 'FBM 云雾（噪声库）',
    withNoise: true,
    code: `// 已注入平台噪声库：snoise(vec3) / fbm(vec3, octaves)
uniform float uSpeed;   // range: 0..2, 0.4
uniform float uScale;   // range: 1..10, 3.0
uniform float uWarp;    // range: 0..3, 1.2
uniform vec3 uSky;      // color: #0ea5e9
uniform vec3 uCloud;    // color: #f8fafc

void main() {
  vec3 p = vec3(vUv * uScale, uTime * uSpeed);
  float q = fbm(p, 5);
  float n = fbm(p + q * uWarp, 5) * 0.5 + 0.5;
  vec3 col = mix(uSky, uCloud, smoothstep(0.35, 0.75, n));
  gl_FragColor = vec4(col, 1.0);
}
`,
  },
  {
    id: 'grid-warp',
    name: '流动网格（进阶）',
    withNoise: true,
    code: `// 噪声扭曲的网格 + 流动亮线
uniform float uSpeed;   // range: 0..3, 0.8
uniform float uCells;   // range: 4..40, 14.0
uniform float uWarp;    // range: 0..2, 0.6
uniform vec3 uLine;     // color: #34d399

float gridLine(vec2 uv) {
  vec2 g = abs(fract(uv) - 0.5);
  float line = min(g.x, g.y);
  return 1.0 - smoothstep(0.0, 0.06, line);
}

void main() {
  vec2 uv = vUv * uCells;
  float n = snoise(vec3(vUv * 3.0, uTime * uSpeed * 0.4));
  uv += n * uWarp * 2.0;
  float grid = gridLine(uv);
  // 沿 y 流动的能量脉冲
  float pulse = smoothstep(0.02, 0.0, abs(fract(vUv.y - uTime * uSpeed * 0.2) - 0.5) - 0.02);
  vec3 col = uLine * grid * (0.4 + pulse * 1.6);
  col += uLine * 0.04;
  gl_FragColor = vec4(col, 1.0);
}
`,
  },
]
