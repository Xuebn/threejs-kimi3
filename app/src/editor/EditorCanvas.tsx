import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { OrbitControls, Grid, TransformControls, useGLTF, useHelper, Center } from '@react-three/drei'
import { EffectComposer, Bloom } from '@react-three/postprocessing'
import { useEditorStore } from '@/core/scene/store'
import { getAsset } from '@/core/scene/assets'
import type { MeshDef, ModelDef, LightDef, GeoType } from '@/core/scene/types'
import { PerfCollector, PerfHUD } from '@/core/perf'

function GeoElement({ geo }: { geo: GeoType }) {
  switch (geo) {
    case 'box':
      return <boxGeometry args={[1, 1, 1]} />
    case 'sphere':
      return <sphereGeometry args={[0.55, 32, 32]} />
    case 'cylinder':
      return <cylinderGeometry args={[0.5, 0.5, 1.2, 32]} />
    case 'torus':
      return <torusGeometry args={[0.55, 0.22, 24, 48]} />
    case 'torusKnot':
      return <torusKnotGeometry args={[0.45, 0.16, 128, 24]} />
    case 'cone':
      return <coneGeometry args={[0.55, 1.2, 32]} />
    case 'icosahedron':
      return <icosahedronGeometry args={[0.6, 0]} />
    case 'plane':
      return <planeGeometry args={[2, 2]} />
  }
}

function MeshObject({ def, selected }: { def: MeshDef; selected: boolean }) {
  const select = useEditorStore((s) => s.select)
  const ref = useRef<THREE.Mesh>(null!)
  useHelper(selected && ref, THREE.BoxHelper, '#22d3ee')
  return (
    <mesh
      ref={ref}
      userData={{ editorId: def.id }}
      position={def.transform.position}
      rotation={def.transform.rotation}
      scale={def.transform.scale}
      visible={def.visible}
      onClick={(e) => {
        e.stopPropagation()
        select(def.id)
      }}
    >
      <GeoElement geo={def.geo} />
      <meshStandardMaterial
        color={def.material.color}
        roughness={def.material.roughness}
        metalness={def.material.metalness}
        side={def.geo === 'plane' ? THREE.DoubleSide : THREE.FrontSide}
      />
    </mesh>
  )
}

function ModelObject({ def, selected }: { def: ModelDef; selected: boolean }) {
  const select = useEditorStore((s) => s.select)
  const asset = getAsset(def.assetId)
  const url = `${import.meta.env.BASE_URL}${asset?.file ?? ''}`
  const { scene } = useGLTF(url)
  const cloned = useMemo(() => scene.clone(true), [scene])
  // 归一化：不同资产原始尺寸差异大，缩放到最长边 ~1.2
  const normScale = useMemo(() => {
    const box = new THREE.Box3().setFromObject(cloned)
    const size = new THREE.Vector3()
    box.getSize(size)
    const maxDim = Math.max(size.x, size.y, size.z)
    return maxDim > 0 ? 1.2 / maxDim : 1
  }, [cloned])
  const ref = useRef<THREE.Group>(null!)
  useHelper(selected && ref, THREE.BoxHelper, '#22d3ee')
  return (
    <group
      ref={ref}
      userData={{ editorId: def.id }}
      position={def.transform.position}
      rotation={def.transform.rotation}
      scale={def.transform.scale}
      visible={def.visible}
      onClick={(e) => {
        e.stopPropagation()
        select(def.id)
      }}
    >
      <Center top>
        <group scale={normScale}>
          <primitive object={cloned} />
        </group>
      </Center>
    </group>
  )
}

function LightObject({ def, selected }: { def: LightDef; selected: boolean }) {
  const select = useEditorStore((s) => s.select)
  const ref = useRef<THREE.Group>(null!)
  useHelper(selected && ref, THREE.BoxHelper, '#22d3ee')
  if (!def.visible) return null
  return (
    <group
      ref={ref}
      userData={{ editorId: def.id }}
      position={def.transform.position}
      rotation={def.transform.rotation}
      onClick={(e) => {
        e.stopPropagation()
        select(def.id)
      }}
    >
      {def.lightType === 'directional' && <directionalLight color={def.color} intensity={def.intensity} />}
      {def.lightType === 'point' && (
        <pointLight color={def.color} intensity={def.intensity} distance={def.distance} />
      )}
      {def.lightType === 'spot' && (
        <spotLight color={def.color} intensity={def.intensity} angle={def.angle} distance={def.distance} />
      )}
      {/* 可选中的灯泡标记 */}
      <mesh>
        <sphereGeometry args={[0.14, 12, 12]} />
        <meshBasicMaterial color={def.color} />
      </mesh>
      <mesh>
        <sphereGeometry args={[0.22, 12, 12]} />
        <meshBasicMaterial color={def.color} transparent opacity={0.25} />
      </mesh>
    </group>
  )
}

function SceneObjects() {
  const objects = useEditorStore((s) => s.scene.objects)
  const selectedId = useEditorStore((s) => s.selectedId)
  return (
    <>
      {objects.map((o) => {
        const selected = o.id === selectedId
        if (o.kind === 'mesh') return <MeshObject key={o.id} def={o} selected={selected} />
        if (o.kind === 'model')
          return (
            <Suspense key={o.id} fallback={null}>
              <ModelObject def={o} selected={selected} />
            </Suspense>
          )
        return <LightObject key={o.id} def={o} selected={selected} />
      })}
    </>
  )
}

/** 在 scene graph 中按 userData.editorId 查找对象（供 Gizmo 附着） */
function useFindObject(selectedId: string | null, deps: unknown) {
  const scene = useThree((s) => s.scene)
  const [target, setTarget] = useState<THREE.Object3D | null>(null)
  useEffect(() => {
    if (!selectedId) {
      setTarget(null)
      return
    }
    let found: THREE.Object3D | null = null
    scene.traverse((obj) => {
      if (obj.userData.editorId === selectedId) found = obj
    })
    setTarget(found)
    // 对象增删、GLB 加载完成后都可能改变查找结果
  }, [selectedId, scene, deps])
  return target
}

function SelectionGizmo() {
  const selectedId = useEditorStore((s) => s.selectedId)
  const mode = useEditorStore((s) => s.gizmoMode)
  const updateTransform = useEditorStore((s) => s.updateTransform)
  const objects = useEditorStore((s) => s.scene.objects)
  const target = useFindObject(selectedId, objects)

  if (!target || !selectedId) return null
  return (
    <TransformControls
      object={target}
      mode={mode}
      onObjectChange={() => {
        updateTransform(selectedId, {
          position: [target.position.x, target.position.y, target.position.z],
          rotation: [target.rotation.x, target.rotation.y, target.rotation.z],
          scale: [target.scale.x, target.scale.y, target.scale.z],
        })
      }}
    />
  )
}

export default function EditorCanvas() {
  const select = useEditorStore((s) => s.select)
  const bloom = useEditorStore((s) => s.scene.effects.bloom)
  return (
    <div className="relative h-full w-full">
      <Canvas
        dpr={[1, 2]}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
        camera={{ position: [5, 4, 7], fov: 50 }}
        onPointerMissed={() => select(null)}
      >
        <color attach="background" args={['#0a0c12']} />
        <ambientLight intensity={0.35} />
        <Grid args={[30, 30]} cellColor="#1c2333" sectionColor="#334155" fadeDistance={34} infiniteGrid />
        <axesHelper args={[2]} />
        <Suspense fallback={null}>
          <SceneObjects />
          <SelectionGizmo />
          {bloom && (
            <EffectComposer>
              <Bloom mipmapBlur intensity={1.1} luminanceThreshold={0.3} />
            </EffectComposer>
          )}
        </Suspense>
        <OrbitControls makeDefault enableDamping dampingFactor={0.08} />
        <PerfCollector />
      </Canvas>
      <PerfHUD />
    </div>
  )
}
