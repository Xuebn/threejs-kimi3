import { useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { NOISE_LIB } from '@/core/shader/chunks'
import { PerfCollector, PerfHUD } from '@/core/perf'

const VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`

function ShaderQuad({ source, values }: { source: string; values: Record<string, number | string> }) {
  const mat = useRef<THREE.ShaderMaterial>(null!)
  const size = useThree((s) => s.size)
  const mouse = useRef(new THREE.Vector2(0.5, 0.5))

  const uniforms = useMemo(() => {
    const u: Record<string, THREE.IUniform> = {
      uTime: { value: 0 },
      uResolution: { value: new THREE.Vector2(1, 1) },
      uMouse: { value: mouse.current },
    }
    for (const [k, v] of Object.entries(values)) {
      u[k] = { value: typeof v === 'string' ? new THREE.Color(v) : v }
    }
    return u
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source])

  useFrame(({ clock }) => {
    const u = mat.current.uniforms
    u.uTime.value = clock.elapsedTime
    ;(u.uResolution.value as THREE.Vector2).set(size.width, size.height)
    for (const [k, v] of Object.entries(values)) {
      if (!u[k]) continue
      if (typeof v === 'string') (u[k].value as THREE.Color).set(v)
      else u[k].value = v
    }
  })

  return (
    <mesh
      frustumCulled={false}
      onPointerMove={(e) => mouse.current.set(e.uv?.x ?? 0.5, e.uv?.y ?? 0.5)}
    >
      <planeGeometry args={[2, 2]} />
      <shaderMaterial
        key={source}
        ref={mat}
        vertexShader={VERT}
        fragmentShader={source}
        uniforms={uniforms}
        depthTest={false}
      />
    </mesh>
  )
}

export default function LabPreview({
  source,
  values,
}: {
  source: string
  values: Record<string, number | string>
}) {
  return (
    <div className="relative h-full w-full">
      <Canvas dpr={[1, 2]} gl={{ antialias: false, powerPreference: 'high-performance' }}>
        <color attach="background" args={['#05060a']} />
        <ShaderQuad source={source} values={values} />
        <PerfCollector />
      </Canvas>
      <PerfHUD />
      <div className="absolute right-3 bottom-3 rounded bg-black/50 px-2 py-0.5 font-mono text-[10px] text-zinc-500">
        noise lib: snoise / fbm {source.includes('snoise') ? '(已注入)' : '(未使用)'}
      </div>
    </div>
  )
}

export const NOISE_LIB_REF = NOISE_LIB
