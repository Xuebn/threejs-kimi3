import { NavLink, Outlet } from 'react-router'
import { LayoutDashboard, Images, Boxes, FlaskConical, Gauge, Package, Film } from 'lucide-react'

const NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/gallery', label: 'Demo Gallery', icon: Images },
  { to: '/studio', label: 'Transition Studio', icon: Film },
  { to: '/editor', label: 'Scene Editor', icon: Boxes },
  { to: '/shader-lab', label: 'Shader Lab', icon: FlaskConical },
  { to: '/performance', label: 'Performance', icon: Gauge },
  { to: '/assets', label: 'Assets', icon: Package },
]

export default function AppLayout() {
  return (
    <div className="h-screen w-screen overflow-hidden bg-[#0a0b10] text-zinc-200">
      {/* 侧边导航 */}
      <aside className="fixed inset-y-0 left-0 z-20 flex w-56 flex-col border-r border-white/10 bg-[#0c0d13]">
        <div className="flex h-14 items-center gap-2 border-b border-white/10 px-4">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-gradient-to-br from-cyan-400 to-violet-500 text-xs font-bold text-black">
            3D
          </div>
          <div>
            <div className="text-sm font-semibold text-white">Viz Lab</div>
            <div className="text-[10px] text-zinc-500">v0.15 · 数字人深化</div>
          </div>
        </div>
        <nav className="flex-1 space-y-0.5 p-2">
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.end}
              className={({ isActive }) =>
                `flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] transition ${
                  isActive ? 'bg-white/10 text-white' : 'text-zinc-400 hover:bg-white/5 hover:text-zinc-200'
                }`
              }
            >
              <n.icon size={15} />
              {n.label}
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-white/10 p-3 text-[10px] leading-4 text-zinc-600">
          React Three Fiber · Shader
          <br />
          Rapier · Postprocessing
        </div>
      </aside>

      {/* 主区域 */}
      <main className="ml-56 h-full overflow-y-auto">
        <Outlet />
      </main>
    </div>
  )
}
