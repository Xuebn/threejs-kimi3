import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import type { DemoDefinition, DemoSceneProps } from '@/core/types'

/** 速度材质：输出 (当前裁剪空间位置 - 上一帧裁剪空间位置).xy */
const VELOCITY_VERT = /* glsl */ `
uniform mat4 uPrevMVP;
varying vec4 vCurClip;
varying vec4 vPrevClip;
void main() {
  vCurClip = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  vPrevClip = uPrevMVP * vec4(position, 1.0);
  gl_Position = vCurClip;
}
`
const VELOCITY_FRAG = /* glsl */ `
varying vec4 vCurClip;
varying vec4 vPrevClip;
void main() {
  vec2 cur = vCurClip.xy / vCurClip.w;
  vec2 prev = vPrevClip.xy / vPrevClip.w;
  gl_FragColor = vec4((cur - prev) * 0.5, 0.0, 1.0);
}
`

/** 合成材质：沿速度方向多抽头模糊 */
const COMPOSITE_FRAG = /* glsl */ `
uniform sampler2D tScene;
uniform sampler2D tVelocity;
uniform float uStrength;
uniform float uSamples;
varying vec2 vUv;
void main() {
  vec2 v = texture2D(tVelocity, vUv).xy * uStrength;
  vec4 col = texture2D(tScene, vUv);
  float n = uSamples;
  for (float i = 1.0; i < 16.0; i++) {
    if (i >= n) break;
    float t = i / (n - 1.0) - 0.5; // 以当前帧为中心双向拖影
    col += texture2D(tScene, vUv - v * t * 2.0);
  }
  gl_FragColor = col / n;
}
`
const FS_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`

interface Moving {
  mesh: THREE.Mesh
  prev: THREE.Matrix4
  velMat: THREE.ShaderMaterial
  update: (t: number) => void
}

function Scene({ params }: DemoSceneProps) {
  const { gl, scene, camera, size } = useThree()
  const groupRef = useRef<THREE.Group>(null!)
  const movings = useRef<Moving[]>([])

  const pipeline = useMemo(() => {
    const sceneRT = new THREE.WebGLRenderTarget(2, 2, { samples: 4 })
    const velRT = new THREE.WebGLRenderTarget(2, 2)
    const compMat = new THREE.ShaderMaterial({
      vertexShader: FS_VERT,
      fragmentShader: COMPOSITE_FRAG,
      uniforms: {
        tScene: { value: sceneRT.texture },
        tVelocity: { value: velRT.texture },
        uStrength: { value: 1.2 },
        uSamples: { value: 10 },
      },
      depthTest: false,
      depthWrite: false,
    })
    const fsGeo = new THREE.BufferGeometry()
    fsGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
    const fsScene = new THREE.Scene()
    const fsMesh = new THREE.Mesh(fsGeo, compMat)
    fsMesh.frustumCulled = false
    fsScene.add(fsMesh)
    const fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
    return { sceneRT, velRT, compMat, fsScene, fsCam }
  }, [])

  const registerMoving = (mesh: THREE.Mesh | null, update: (t: number) => void) => {
    if (!mesh || movings.current.some((m) => m.mesh === mesh)) return
    movings.current.push({
      mesh,
      prev: new THREE.Matrix4(),
      velMat: new THREE.ShaderMaterial({
        vertexShader: VELOCITY_VERT,
        fragmentShader: VELOCITY_FRAG,
        uniforms: { uPrevMVP: { value: new THREE.Matrix4() } },
      }),
      update,
    })
  }

  useFrame(({ clock }) => {
    const t = clock.elapsedTime * (params.speed as number)
    const enabled = params.enabled as boolean

    if (!enabled) {
      // 关闭时直接渲染原始场景（priority=1 已接管渲染循环，须手动出图）
      gl.setRenderTarget(null)
      gl.render(scene, camera)
      return
    }

    // 1. 更新运动物体的当前变换
    for (const m of movings.current) m.update(t)
    scene.updateMatrixWorld()

    const dpr = gl.getPixelRatio()
    const w = Math.floor(size.width * dpr)
    const h = Math.floor(size.height * dpr)
    if (pipeline.sceneRT.width !== w || pipeline.sceneRT.height !== h) {
      pipeline.sceneRT.setSize(w, h)
      pipeline.velRT.setSize(w, h)
    }

    // 2. 正常渲染到 sceneRT
    gl.setRenderTarget(pipeline.sceneRT)
    gl.render(scene, camera)

    // 3. 换速度材质渲染到 velRT（静态物体 uPrevMVP = 当前 MVP → 速度为 0）
    const swapped: Array<{ mesh: THREE.Mesh; orig: THREE.Material | THREE.Material[] }> = []
    const vp = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh
      if (!mesh.isMesh || mesh.userData.__noVelocity) return
      swapped.push({ mesh, orig: mesh.material })
      const mv = movings.current.find((m) => m.mesh === mesh)
      if (mv) {
        ;(mv.velMat.uniforms.uPrevMVP.value as THREE.Matrix4).multiplyMatrices(vp, mv.prev)
        mesh.material = mv.velMat
      } else {
        // 静态：复用第一个速度材质槽但 prev = 当前矩阵
        const mat = staticVelMat()
        ;(mat.uniforms.uPrevMVP.value as THREE.Matrix4).multiplyMatrices(vp, mesh.matrixWorld)
        mesh.material = mat
      }
    })
    gl.setRenderTarget(pipeline.velRT)
    gl.render(scene, camera)
    for (const s of swapped) s.mesh.material = s.orig

    // 4. 合成到屏幕
    pipeline.compMat.uniforms.uStrength.value = params.strength as number
    pipeline.compMat.uniforms.uSamples.value = params.samples as number
    gl.setRenderTarget(null)
    gl.render(pipeline.fsScene, pipeline.fsCam)

    // 5. 记录本帧矩阵供下一帧作 prev
    for (const m of movings.current) m.prev.copy(m.mesh.matrixWorld)
  }, 1)

  // 静态速度材质（所有静态 mesh 共享）
  const staticVel = useRef<THREE.ShaderMaterial | null>(null)
  const staticVelMat = () => {
    if (!staticVel.current) {
      staticVel.current = new THREE.ShaderMaterial({
        vertexShader: VELOCITY_VERT,
        fragmentShader: VELOCITY_FRAG,
        uniforms: { uPrevMVP: { value: new THREE.Matrix4() } },
      })
    }
    return staticVel.current
  }

  return (
    <>
      <ambientLight intensity={0.5} />
      <directionalLight position={[5, 8, 4]} intensity={1.2} />
      <gridHelper args={[20, 20, '#1e293b', '#0f172a']} position={[0, -1.6, 0]} />
      <group ref={groupRef}>
        {/* 轨道旋转的纽结 */}
        <mesh
          ref={(m) =>
            registerMoving(m, (t) => {
              const r = 2.6
              m!.position.set(Math.cos(t * 1.4) * r, 0.6, Math.sin(t * 1.4) * r)
              m!.rotation.set(t * 2, t * 3, 0)
            })
          }
        >
          <torusKnotGeometry args={[0.4, 0.13, 128, 20]} />
          <meshStandardMaterial color="#22d3ee" roughness={0.3} metalness={0.4} />
        </mesh>
        {/* 左右穿梭的盒子 */}
        <mesh
          ref={(m) =>
            registerMoving(m, (t) => {
              m!.position.set(Math.sin(t * 2.2) * 3.4, -0.6, 0)
              m!.rotation.y = t * 4
            })
          }
        >
          <boxGeometry args={[0.7, 0.7, 0.7]} />
          <meshStandardMaterial color="#a78bfa" roughness={0.35} metalness={0.3} />
        </mesh>
        {/* 上下弹跳的球 */}
        <mesh
          ref={(m) =>
            registerMoving(m, (t) => {
              m!.position.set(0, Math.abs(Math.sin(t * 2.6)) * 3 - 1.2, 1.5)
            })
          }
        >
          <sphereGeometry args={[0.45, 32, 32]} />
          <meshStandardMaterial color="#fb7185" roughness={0.3} metalness={0.2} />
        </mesh>
      </group>
    </>
  )
}

const demo: DemoDefinition = {
  id: 'post/motion-blur',
  title: 'Motion Blur 运动模糊',
  category: 'postprocess',
  tags: ['速度缓冲', 'velocity buffer', '多 pass', '运动模糊'],
  description: '基于速度缓冲的运动模糊：每帧把各像素的屏幕空间速度渲染到 RT，合成 pass 沿速度方向多抽头采样形成拖影。',
  docs: [
    '速度缓冲：每个运动物体记录上一帧 matrixWorld，shader 输出 (curClip - prevClip).xy',
    '静态物体速度为 0（uPrevMVP = 当前 MVP），相机不动时背景保持清晰',
    '合成 pass 以当前帧为中心双向采样——比单向拖尾更接近真实快门曝光',
    'useFrame priority=1 接管渲染循环：scene→RT、速度→RT、合成→屏幕 三 pass',
    '该方案不含相机速度项（相机静止是本例前提），完整版需加入相机矩阵差',
  ],
  difficulty: 3,
  params: {
    enabled: { type: 'boolean', label: '启用运动模糊', default: true },
    strength: { type: 'number', label: '模糊强度', min: 0, max: 3, step: 0.1, default: 1.2 },
    samples: { type: 'number', label: '采样数', min: 4, max: 16, step: 1, default: 10 },
    speed: { type: 'number', label: '运动速度', min: 0.2, max: 3, step: 0.1, default: 1 },
  },
  camera: { position: [0, 2.2, 7.5] },
  scene: Scene,
}
export default demo
