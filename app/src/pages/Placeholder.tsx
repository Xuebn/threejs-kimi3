import { Link } from 'react-router'
import { ArrowLeft } from 'lucide-react'

interface Props {
  title: string
  phase: string
  desc: string
  features: string[]
}

export default function Placeholder({ title, phase, desc, features }: Props) {
  return (
    <div className="mx-auto flex h-full max-w-3xl flex-col items-center justify-center px-8 py-16 text-center">
      <span className="rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3 py-1 text-xs text-cyan-300">{phase}</span>
      <h1 className="mt-4 text-3xl font-bold text-white">{title}</h1>
      <p className="mt-3 max-w-md text-sm leading-6 text-zinc-400">{desc}</p>
      <div className="mt-8 grid w-full gap-2 text-left sm:grid-cols-2">
        {features.map((f) => (
          <div key={f} className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2.5 text-xs text-zinc-400">
            {f}
          </div>
        ))}
      </div>
      <Link
        to="/gallery"
        className="mt-10 inline-flex items-center gap-2 rounded-lg border border-white/15 px-4 py-2 text-sm text-zinc-200 transition hover:bg-white/5"
      >
        <ArrowLeft size={15} /> 先去 Demo Gallery
      </Link>
    </div>
  )
}
