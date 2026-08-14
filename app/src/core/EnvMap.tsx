import { useEffect } from 'react'
import * as THREE from 'three'
import { useThree } from '@react-three/fiber'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

/**
 * 环境贴图 — RoomEnvironment 程序化生成（离线、零下载）
 * PBR 材质的金属度/粗糙度反射立刻"活"起来
 */
export function EnvMap({ intensity = 1 }: { intensity?: number }) {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl)
    const tex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    scene.environment = tex
    scene.environmentIntensity = intensity
    return () => {
      scene.environment = null
      scene.environmentIntensity = 1
      tex.dispose()
      pmrem.dispose()
    }
  }, [gl, scene, intensity])
  return null
}

/** 三点光：主光(带阴影) + 冷色补光 + 顶光 */
export function StudioLights({ shadow = true }: { shadow?: boolean }) {
  return (
    <>
      <ambientLight intensity={0.22} />
      <directionalLight
        position={[6, 10, 4]}
        intensity={1.5}
        castShadow={shadow}
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-10}
        shadow-camera-right={10}
        shadow-camera-top={10}
        shadow-camera-bottom={-10}
        shadow-bias={-0.0002}
      />
      <directionalLight position={[-6, 5, -5]} intensity={0.4} color="#93c5fd" />
      <directionalLight position={[0, 8, -6]} intensity={0.25} color="#fde68a" />
    </>
  )
}
