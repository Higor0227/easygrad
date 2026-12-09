import type { ReactNode } from 'react'
import type { StatusDisciplina } from '../core/engine'

export const fmt = (n: number) => n.toLocaleString('pt-BR')
export const pct = (n: number, d: number) => (d > 0 ? Math.min(100, (n / d) * 100) : 0)
export const fmtPct = (n: number) => `${n.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`

type NomeIcone = 'ok' | 'relogio' | 'livre' | 'cadeado' | 'alerta' | 'seta' | 'upload' | 'fechar' | 'info'

export function Icone({ nome, className = 'size-4' }: { nome: NomeIcone; className?: string }) {
  const p = {
    ok: <path d="M4 10.5l3.5 3.5L16 5.5" />,
    relogio: (
      <>
        <circle cx="10" cy="10" r="7" />
        <path d="M10 6v4l2.5 2" />
      </>
    ),
    livre: (
      <>
        <rect x="4" y="9" width="12" height="8" rx="1.5" />
        <path d="M7 9V6.5a3 3 0 015.8-1" />
      </>
    ),
    cadeado: (
      <>
        <rect x="4" y="9" width="12" height="8" rx="1.5" />
        <path d="M7 9V6.5a3 3 0 016 0V9" />
      </>
    ),
    alerta: (
      <>
        <path d="M10 3l8 14H2z" />
        <path d="M10 8v4M10 14.5v.01" />
      </>
    ),
    seta: <path d="M4 10h12M12 6l4 4-4 4" />,
    upload: (
      <>
        <path d="M10 13V3M6 7l4-4 4 4" />
        <path d="M3 13v3a1 1 0 001 1h12a1 1 0 001-1v-3" />
      </>
    ),
    fechar: <path d="M5 5l10 10M15 5L5 15" />,
    info: (
      <>
        <circle cx="10" cy="10" r="7" />
        <path d="M10 9v5M10 6.5v.01" />
      </>
    ),
  }[nome]
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      {p}
    </svg>
  )
}

export const infoStatus: Record<StatusDisciplina, { rotulo: string; icone: NomeIcone; classe: string; cartao: string }> = {
  aprovada: { rotulo: 'Aprovada', icone: 'ok', classe: 'text-ok-texto bg-ok-fundo', cartao: 'bg-ok-fundo border-ok/30' },
  validada: { rotulo: 'Validada', icone: 'ok', classe: 'text-ok-texto bg-ok-fundo', cartao: 'bg-ok-fundo border-ok/30' },
  cursando: { rotulo: 'Cursando', icone: 'relogio', classe: 'text-acento-forte bg-cursando-fundo', cartao: 'bg-cursando-fundo border-cursando/40' },
  liberada: { rotulo: 'Liberada', icone: 'livre', classe: 'text-texto bg-white ring-1 ring-inset ring-texto/25', cartao: 'bg-superficie border-texto/40' },
  bloqueada: { rotulo: 'Bloqueada', icone: 'cadeado', classe: 'text-texto-2 bg-bloqueada-fundo', cartao: 'bg-bloqueada-fundo border-borda text-texto-2' },
}

export function ChipStatus({ status, compacto = false }: { status: StatusDisciplina; compacto?: boolean }) {
  const s = infoStatus[status]
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ${s.classe}`}>
      <Icone nome={s.icone} className="size-3.5" />
      {!compacto && s.rotulo}
    </span>
  )
}

export function Cartao({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-2xl border border-borda bg-superficie p-5 ${className}`}>{children}</section>
}

export function Titulo({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <div className="mb-4">
      <h2 className="text-base font-semibold">{children}</h2>
      {sub && <p className="mt-0.5 text-sm text-texto-2">{sub}</p>}
    </div>
  )
}

/**
 * Medidor: trilho claro do mesmo azul, parte feita sólida, parte prevista (cursando) listrada.
 */
export function Barra({ feito, previsto, meta, rotulo }: { feito: number; previsto: number; meta: number; rotulo: string }) {
  const a = pct(feito, meta)
  const b = Math.max(0, pct(previsto, meta) - a)
  const completo = feito >= meta && meta > 0
  return (
    <div
      className="flex h-2 w-full gap-0.5 overflow-hidden rounded-full bg-acento-trilho"
      role="meter"
      aria-label={rotulo}
      aria-valuemin={0}
      aria-valuemax={meta}
      aria-valuenow={feito}
      title={`${fmt(feito)} de ${fmt(meta)} h/a${previsto > feito ? ` (+${fmt(previsto - feito)} cursando)` : ''}`}
    >
      {a > 0 && <div className={`h-full rounded-full ${completo ? 'bg-ok' : 'bg-acento'}`} style={{ width: `${a}%` }} />}
      {b > 0 && <div className="listrado h-full rounded-full" style={{ width: `${b}%` }} />}
    </div>
  )
}

export function Legenda() {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-texto-2">
      <span className="inline-flex items-center gap-1.5">
        <span className="inline-block h-2 w-4 rounded-full bg-acento" /> Integralizado
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="listrado inline-block h-2 w-4 rounded-full" /> Cursando agora
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="inline-block h-2 w-4 rounded-full bg-acento-trilho" /> Falta
      </span>
    </div>
  )
}

export function Vazio({ children }: { children: ReactNode }) {
  return <p className="rounded-xl bg-fundo px-4 py-6 text-center text-sm text-texto-2">{children}</p>
}
