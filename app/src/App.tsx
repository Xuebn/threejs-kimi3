import { Suspense, lazy } from 'react'
import { Routes, Route, Navigate } from 'react-router'
import AppLayout from '@/app/AppLayout'
import Dashboard from '@/pages/Dashboard'
import Gallery from '@/pages/Gallery'
import DemoPage from '@/pages/DemoPage'
import PerfLab from '@/pages/PerfLab'
import EditorPage from '@/pages/EditorPage'
import AssetsPage from '@/pages/AssetsPage'
import TransitionStudio from '@/pages/TransitionStudio'

/** Shader Lab 携带 Monaco（体积大），路由级懒加载 */
const ShaderLabPage = lazy(() => import('@/pages/ShaderLabPage'))

export default function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<Dashboard />} />
        <Route path="gallery" element={<Gallery />} />
        <Route path="gallery/*" element={<DemoPage />} />
        <Route path="performance" element={<PerfLab />} />
        <Route path="editor" element={<EditorPage />} />
        <Route path="studio" element={<TransitionStudio />} />
        <Route
          path="shader-lab"
          element={
            <Suspense
              fallback={
                <div className="flex h-full items-center justify-center text-sm text-zinc-500">
                  加载 Shader Playground（Monaco 编辑器）…
                </div>
              }
            >
              <ShaderLabPage />
            </Suspense>
          }
        />
        <Route path="assets" element={<AssetsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
