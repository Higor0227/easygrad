import { useMemo, useState } from 'react'
import type { Motor } from '../core/engine'
import { codigosDe, exprParaTexto } from '../core/expr'
import { Cartao, ChipStatus, Icone, infoStatus } from './comum'
import { explicarFalta } from './Falta'

function fechamento(inicio: string, vizinhos: (c: string) => string[]): Set<string> {
  const r = new Set<string>()
  const pilha = [...vizinhos(inicio)]
  while (pilha.length) {
    const c = pilha.pop()!
    if (r.has(c)) continue
    r.add(c)
    pilha.push(...vizinhos(c))
  }
  return r
}

export function Mapa({ motor }: { motor: Motor }) {
  const [sel, setSel] = useState<string | null>(null)
  const [ocultarFeitas, setOcultarFeitas] = useState(false)
  const obrig = motor.obrigatorias()
  const fases = [...new Set(obrig.map((d) => d.fase!))].sort((a, b) => a - b)

  const { antes, depois } = useMemo(() => {
    if (!sel) return { antes: new Set<string>(), depois: new Set<string>() }
    return {
      antes: fechamento(sel, (c) => codigosDe(motor.porCodigo.get(c)?.prereq ?? null)),
      depois: fechamento(sel, (c) => motor.dependentes(c).map((d) => d.codigo)),
    }
  }, [sel, motor])

  const naMatriz = (set: Set<string>) => obrig.filter((x) => set.has(x.codigo)).length
  const d = sel ? motor.porCodigo.get(sel) : null
  const st = d ? motor.status(d.codigo) : null

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {(['aprovada', 'cursando', 'liberada', 'bloqueada'] as const).map((s) => (
            <ChipStatus key={s} status={s} />
          ))}
        </div>
        <label className="flex items-center gap-2 text-sm text-texto-2">
          <input type="checkbox" checked={ocultarFeitas} onChange={(e) => setOcultarFeitas(e.target.checked)} className="accent-acento" />
          Ocultar concluídas
        </label>
      </div>

      {d && st && (
        <Cartao className="relative">
          <button onClick={() => setSel(null)} className="absolute top-3 right-3 rounded-full p-1.5 text-texto-2 hover:bg-fundo" aria-label="Fechar detalhes">
            <Icone nome="fechar" />
          </button>
          <div className="flex flex-wrap items-center gap-2 pr-8">
            <span className="font-mono text-sm text-texto-2">{d.codigo}</span>
            <h2 className="text-lg font-semibold">{d.nome}</h2>
            <ChipStatus status={st} />
          </div>
          <dl className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <dt className="text-xs text-texto-2">Carga</dt>
              <dd>
                {d.ch} h/a · fase {d.fase}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-texto-2">Pré-requisitos</dt>
              <dd>{exprParaTexto(d.prereq) || 'Nenhum'}</dd>
            </div>
            <div>
              <dt className="text-xs text-texto-2">Equivalentes</dt>
              <dd>{d.equivalencias.join(' ou ') || '—'}</dd>
            </div>
            <div>
              <dt className="text-xs text-texto-2">Situação no SisAcad</dt>
              <dd>{d.observacao || 'A cursar'}</dd>
            </div>
          </dl>
          {st === 'bloqueada' && (
            <p className="mt-3 text-sm">
              <span className="text-texto-2">Falta: </span>
              {motor
                .faltando(d.prereq)
                .map((f) => explicarFalta(motor, f))
                .map((f) => (f.codigo ? `${f.codigo} ${f.texto}` : f.texto))
                .join(' · ')}
            </p>
          )}
          <p className="mt-2 text-sm">
            <span className="text-texto-2">Libera diretamente: </span>
            {motor
              .dependentes(d.codigo)
              .map((x) => `${x.codigo} ${x.nome}`)
              .join(' · ') || 'nenhuma'}
          </p>
          <p className="mt-3 flex flex-wrap gap-4 text-xs text-texto-2">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-3 rounded border-2 border-alerta" /> Vem antes ({naMatriz(antes)})
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-3 rounded border-2 border-acento" /> Depende dela na matriz ({naMatriz(depois)})
            </span>
          </p>
        </Cartao>
      )}

      <div className="-mx-4 overflow-x-auto px-4 pb-2">
        <div className="grid min-w-max auto-cols-[10.5rem] grid-flow-col gap-3">
          {fases.map((f) => {
            const discs = obrig.filter((x) => x.fase === f && !(ocultarFeitas && motor.estado.concluidas.has(x.codigo)))
            const feitas = obrig.filter((x) => x.fase === f && motor.estado.concluidas.has(x.codigo)).length
            const total = obrig.filter((x) => x.fase === f).length
            return (
              <div key={f} className="flex flex-col gap-2">
                <div className="flex items-baseline justify-between px-1">
                  <h3 className="text-sm font-semibold">Fase {f}</h3>
                  <span className="text-xs text-texto-2">
                    {feitas}/{total}
                  </span>
                </div>
                {discs.map((x) => {
                  const s = motor.status(x.codigo)
                  const destaque = sel === x.codigo ? 'ring-2 ring-texto' : antes.has(x.codigo) ? 'ring-2 ring-alerta' : depois.has(x.codigo) ? 'ring-2 ring-acento' : ''
                  const apagado = sel && !destaque ? 'opacity-35' : ''
                  return (
                    <button
                      key={x.codigo}
                      onClick={() => setSel(sel === x.codigo ? null : x.codigo)}
                      className={`rounded-xl border p-2.5 text-left transition hover:shadow-sm ${infoStatus[s].cartao} ${destaque} ${apagado}`}
                      title={`${x.codigo} ${x.nome}: ${infoStatus[s].rotulo}`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-mono text-[11px] text-texto-2">{x.codigo}</span>
                        <Icone nome={infoStatus[s].icone} className="size-3.5 shrink-0" />
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-[13px] leading-snug font-medium">{x.nome}</p>
                      <p className="mt-1 text-[11px] text-texto-2">{x.ch} h/a</p>
                    </button>
                  )
                })}
              </div>
            )
          })}
        </div>
      </div>
      {!sel && <p className="text-center text-xs text-texto-2">Toque numa disciplina para ver o que ela exige e o que ela libera.</p>}
    </div>
  )
}
