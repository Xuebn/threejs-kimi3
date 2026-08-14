import { useThree } from '@react-three/fiber'
import { Html } from '@react-three/drei'

type BackendLike = {
  backend?: { isWebGPUBackend?: boolean; isWebGLBackend?: boolean }
}

/** 检测当前渲染后端：'webgpu' | 'webgl2'(forceWebGL 回退) | null */
export function useBackendKind(): 'webgpu' | 'webgl2' | null {
  const gl = useThree((s) => s.gl) as unknown as BackendLike
  if (!gl?.backend) return null
  if (gl.backend.isWebGPUBackend) return 'webgpu'
  if (gl.backend.isWebGLBackend) return 'webgl2'
  return null
}

/** 场景内悬浮的后端标识牌 */
export function BackendBadge({ position = [0, 2.2, 0] as [number, number, number] }) {
  const kind = useBackendKind()
  return (
    <Html position={position} center style={{ pointerEvents: 'none' }}>
      <div
        style={{
          color: '#e2e8f0', fontSize: 12, background: 'rgba(3,7,18,.75)', padding: '5px 12px',
          borderRadius: 8, whiteSpace: 'nowrap', border: '1px solid rgba(148,163,184,.25)',
        }}
      >
        当前后端：
        {kind === 'webgpu' && <b style={{ color: '#4ade80' }}>WebGPU ⚡</b>}
        {kind === 'webgl2' && <b style={{ color: '#fbbf24' }}>WebGL2（回退模式）</b>}
        {kind === null && '…'}
      </div>
    </Html>
  )
}
