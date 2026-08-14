import { Suspense, useMemo } from 'react'
import { useNavigate } from 'react-router'
import { Canvas } from '@react-three/fiber'
import * as THREE from 'three'
import { OrbitControls, useGLTF, Center } from '@react-three/drei'
import { Plus } from 'lucide-react'
import { ASSETS, type AssetEntry } from '@/core/scene/assets'
import { useEditorStore } from '@/core/scene/store'

function Preview({ file }: { file: string }) {
  const { scene } = useGLTF(`${import.meta.env.BASE_URL}${file}`)
  const scale = useMemo(() => {
    const box = new THREE.Box3().setFromObject(scene)
    const size = new THREE.Vector3()
    box.getSize(size)
    const maxDim = Math.max(size.x, size.y, size.z)
    return maxDim > 0 ? 1.6 / maxDim : 1
  }, [scene])
  return (
    <Center>
      <group scale={scale}>
        <primitive object={scene} />
      </group>
    </Center>
  )
}

function AssetCard({ asset }: { asset: AssetEntry }) {
  const addModel = useEditorStore((s) => s.addModel)
  const navigate = useNavigate()
  return (
    <div className="overflow-hidden rounded-xl border border-white/10 bg-white/[0.03]">
      <div className="h-44 bg-[#05060a]">
        <Canvas dpr={[1, 1.5]} camera={{ position: [1.6, 1.2, 2.4], fov: 45 }}>
          <color attach="background" args={['#05060a']} />
          <ambientLight intensity={0.5} />
          <hemisphereLight intensity={0.5} color="#bfdbfe" groundColor="#1e293b" />
          <directionalLight position={[4, 6, 3]} intensity={1.4} />
          <Suspense fallback={null}>
            <Preview file={asset.file} />
          </Suspense>
          <OrbitControls enableZoom={false} autoRotate autoRotateSpeed={2.5} />
        </Canvas>
      </div>
      <div className="p-4">
        <div className="flex items-center justify-between">
          <span className="font-medium text-zinc-100">{asset.name}</span>
          <span className="rounded-full border border-white/10 px-2 py-0.5 text-[10px] text-zinc-500">
            {asset.category}
          </span>
        </div>
        <p className="mt-1.5 text-xs leading-5 text-zinc-500">{asset.description}</p>
        <div className="mt-3 flex items-center justify-between text-[11px] text-zinc-500">
          <span>
            {(asset.triangles / 1000).toFixed(1)}K tris · {asset.license} · {asset.source}
          </span>
        </div>
        <button
          onClick={() => {
            addModel(asset.id)
            navigate('/editor')
          }}
          className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-cyan-500/90 px-3 py-1.5 text-xs font-medium text-black transition hover:bg-cyan-400"
        >
          <Plus size={13} /> 添加到编辑器
        </button>
      </div>
    </div>
  )
}

export default function AssetsPage() {
  return (
    <div className="mx-auto max-w-6xl px-8 py-8">
      <h1 className="text-2xl font-bold text-white">Asset Manager</h1>
      <p className="mt-1 text-sm text-zinc-500">
        当前为 CC0 示例资产（glTF-Binary 直出）。后续接入 gltf-transform 批量压缩（DRACO + KTX2）与 IndexedDB 上传。
      </p>
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {ASSETS.map((a) => (
          <AssetCard key={a.id} asset={a} />
        ))}
      </div>
    </div>
  )
}
