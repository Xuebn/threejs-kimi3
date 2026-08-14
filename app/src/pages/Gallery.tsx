import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Search } from 'lucide-react'
import { demosByCategory, CATEGORY_DOT } from '@/core/registry'
import { CATEGORY_META } from '@/core/types'

export default function Gallery() {
  const [q, setQ] = useState('')
  const groups = useMemo(() => {
    const all = demosByCategory()
    if (!q.trim()) return all
    const kw = q.trim().toLowerCase()
    return all
      .map(([c, list]) => [
        c,
        list.filter(
          (d) =>
            d.title.toLowerCase().includes(kw) ||
            d.description.toLowerCase().includes(kw) ||
            d.tags.some((t) => t.toLowerCase().includes(kw)),
        ),
      ] as typeof all[number])
      .filter(([, list]) => (list as unknown[]).length > 0)
  }, [q])

  return (
    <div className="mx-auto max-w-6xl px-8 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white">Demo Gallery</h1>
          <p className="mt-1 text-sm text-zinc-500">每个 Demo 都带参数面板、性能 HUD 与技术文档</p>
        </div>
        <div className="relative">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="搜索 demo / 标签…"
            className="w-64 rounded-lg border border-white/10 bg-white/5 py-2 pl-9 pr-3 text-sm text-zinc-200 outline-none placeholder:text-zinc-600 focus:border-cyan-500/50"
          />
        </div>
      </div>

      {groups.map(([category, list]) => (
        <section key={category} className="mt-8">
          <h2 className="flex items-center gap-2 text-base font-semibold text-zinc-200">
            <span className={`h-2 w-2 rounded-full ${CATEGORY_DOT[category]}`} />
            {CATEGORY_META[category].title}
            <span className="text-xs font-normal text-zinc-600">{list.length}</span>
          </h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {list.map((d) => (
              <Link
                key={d.id}
                to={`/gallery/${d.id}`}
                className="group rounded-xl border border-white/10 bg-white/[0.03] p-4 transition hover:border-white/25 hover:bg-white/[0.06]"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-amber-400">{'★'.repeat(d.difficulty)}</span>
                  <div className="flex gap-1">
                    {d.tags.slice(0, 3).map((t) => (
                      <span key={t} className="rounded-full border border-white/10 px-1.5 py-0.5 text-[10px] text-zinc-500">
                        {t}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="mt-1.5 font-medium text-zinc-100 group-hover:text-white">{d.title}</div>
                <p className="mt-1 line-clamp-2 text-xs leading-5 text-zinc-500">{d.description}</p>
              </Link>
            ))}
          </div>
        </section>
      ))}

      {groups.length === 0 && (
        <div className="mt-20 text-center text-sm text-zinc-600">没有匹配的 Demo</div>
      )}
    </div>
  )
}
