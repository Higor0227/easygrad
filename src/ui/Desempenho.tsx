import { useRef, useState } from 'react'
import { tentativas, type Historico, type SemestreHistorico } from '../core/historico'
import { Cartao, fmt, Icone, Titulo } from './comum'
import { lerHistoricoPdf } from './useHistorico'

const COR_IA = '#257de0'
const COR_IAA = '#f47230'

const temNota = (s: SemestreHistorico) => s.disciplinas.some((d) => d.nota !== null)
const fmtIndice = (n: number | null | undefined) => (n == null ? '—' : n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }))

function Importador({ aoImportar }: { aoImportar: (h: Historico) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [lendo, setLendo] = useState(false)
  const ler = async (f: File | undefined) => {
    if (!f) return
    setErro(null)
    setLendo(true)
    try {
      aoImportar(await lerHistoricoPdf(f))
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não consegui ler este PDF.')
    } finally {
      setLendo(false)
    }
  }
  return (
    <Cartao className="mx-auto max-w-2xl">
      <Titulo sub="Notas, reprovações e a evolução do seu índice, a partir do histórico escolar do CAGR.">Desempenho</Titulo>
      <ol className="mb-4 list-inside list-decimal space-y-1 text-sm text-texto-2">
        <li>
          No{' '}
          <a className="text-acento hover:underline" href="https://cagr.sistemas.ufsc.br/modules/aluno/" target="_blank" rel="noreferrer">
            CAGR
          </a>
          , abra o <b>Histórico Escolar</b> e baixe o PDF (Histórico Síntese).
        </li>
        <li>Envie o PDF aqui.</li>
      </ol>
      <button
        type="button"
        onClick={() => input.current?.click()}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault()
          ler(e.dataTransfer.files[0])
        }}
        className="flex w-full flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-borda px-6 py-10 hover:border-acento-claro"
      >
        <span className="flex size-10 items-center justify-center rounded-full bg-acento-trilho text-acento">
          <Icone nome="upload" className="size-5" />
        </span>
        <span className="font-medium">{lendo ? 'Lendo…' : 'Arraste o PDF do histórico ou clique para escolher'}</span>
      </button>
      <input ref={input} type="file" accept="application/pdf,.pdf" className="hidden" onChange={(e) => ler(e.target.files?.[0])} />
      {erro && <p className="mt-3 rounded-xl bg-critico-fundo px-4 py-3 text-sm text-critico">{erro}</p>}
      <p className="mt-4 flex items-start gap-1.5 text-xs text-texto-2">
        <Icone nome="cadeado" className="mt-0.5 size-3.5 shrink-0" />
        O PDF é lido no seu navegador. Só semestres, disciplinas, notas e índices são guardados; CPF, RG e outros dados pessoais do documento são descartados.
      </p>
    </Cartao>
  )
}

/** IA por semestre e IAA acumulado no mesmo eixo de 0 a 10, com dica ao passar o mouse. */
function GraficoIndices({ semestres }: { semestres: SemestreHistorico[] }) {
  const [hover, setHover] = useState<number | null>(null)
  const W = 640
  const H = 240
  const m = { l: 28, r: 44, t: 14, b: 26 }
  const iw = W - m.l - m.r
  const ih = H - m.t - m.b
  const n = semestres.length
  const x = (i: number) => m.l + (n === 1 ? iw / 2 : (i * iw) / (n - 1))
  const y = (v: number) => m.t + ih - (v / 10) * ih
  const serie = (k: 'ia' | 'iaa') =>
    semestres.map((s, i) => ({ i, v: temNota(s) ? s[k] : null })).filter((p): p is { i: number; v: number } => p.v != null)
  const caminho = (pts: { i: number; v: number }[]) => pts.map((p, j) => `${j ? 'L' : 'M'}${x(p.i)},${y(p.v)}`).join('')
  const ia = serie('ia')
  const iaa = serie('iaa')
  const ultimo = (pts: { i: number; v: number }[]) => pts[pts.length - 1]
  const s = hover != null ? semestres[hover] : null
  const [lIa, lIaa] = [ultimo(ia), ultimo(iaa)]
  // Afasta os rótulos finais se ficarem muito próximos.
  const yIa = lIa ? y(lIa.v) : 0
  let yIaa = lIaa ? y(lIaa.v) : 0
  if (lIa && lIaa && Math.abs(yIa - yIaa) < 14) yIaa = yIa + (yIaa >= yIa ? 14 : -14)

  return (
    <div className="relative">
      <div className="mb-2 flex flex-wrap gap-4 text-xs text-texto-2">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-0.5 w-4 rounded" style={{ background: COR_IA }} /> IA do semestre
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-0.5 w-4 rounded" style={{ background: COR_IAA }} /> IAA (acumulado)
        </span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Evolução do IA e do IAA por semestre">
        {[0, 2, 4, 6, 8, 10].map((v) => (
          <g key={v}>
            <line x1={m.l} x2={W - m.r} y1={y(v)} y2={y(v)} stroke="#e4e7ec" strokeDasharray={v === 0 ? undefined : '2 4'} />
            <text x={m.l - 8} y={y(v)} dy="0.32em" textAnchor="end" fontSize="10" fill="#8a909c">
              {v}
            </text>
          </g>
        ))}
        {semestres.map((sm, i) => (
          <text key={sm.periodo} x={x(i)} y={H - 6} textAnchor="middle" fontSize="10" fill="#8a909c">
            {n > 8 && i % 2 === 1 && i !== n - 1 ? '' : sm.periodo}
          </text>
        ))}
        {hover != null && <line x1={x(hover)} x2={x(hover)} y1={m.t} y2={m.t + ih} stroke="#8a909c" strokeWidth="1" />}
        <path d={caminho(iaa)} fill="none" stroke={COR_IAA} strokeWidth="2" strokeLinejoin="round" />
        <path d={caminho(ia)} fill="none" stroke={COR_IA} strokeWidth="2" strokeLinejoin="round" />
        {ia.map((p) => (
          <circle key={`a${p.i}`} cx={x(p.i)} cy={y(p.v)} r={hover === p.i ? 5 : 4} fill={COR_IA} stroke="#fff" strokeWidth="2" />
        ))}
        {iaa.map((p) => (
          <circle key={`b${p.i}`} cx={x(p.i)} cy={y(p.v)} r={hover === p.i ? 5 : 4} fill={COR_IAA} stroke="#fff" strokeWidth="2" />
        ))}
        {lIa && (
          <text x={x(lIa.i) + 9} y={yIa} dy="0.32em" fontSize="11" fill="#191919">
            IA
          </text>
        )}
        {lIaa && (
          <text x={x(lIaa.i) + 9} y={yIaa} dy="0.32em" fontSize="11" fill="#191919">
            IAA
          </text>
        )}
        {semestres.map((sm, i) => (
          <rect
            key={`h${sm.periodo}`}
            x={x(i) - iw / Math.max(1, n - 1) / 2}
            y={m.t}
            width={iw / Math.max(1, n - 1)}
            height={ih}
            fill="transparent"
            onMouseEnter={() => setHover(i)}
            onMouseLeave={() => setHover(null)}
          />
        ))}
      </svg>
      {s && hover != null && (
        <div
          className="pointer-events-none absolute top-8 z-10 w-44 -translate-x-1/2 rounded-lg border border-borda bg-superficie px-3 py-2 text-xs shadow-lg"
          style={{ left: `${Math.min(85, Math.max(15, (x(hover) / W) * 100))}%` }}
        >
          <p className="font-semibold">{s.periodo}</p>
          <p className="mt-1 flex justify-between">
            <span className="flex items-center gap-1.5">
              <span className="size-2 rounded-full" style={{ background: COR_IA }} />
              IA
            </span>
            <span className="num">{temNota(s) ? fmtIndice(s.ia) : '—'}</span>
          </p>
          <p className="flex justify-between">
            <span className="flex items-center gap-1.5">
              <span className="size-2 rounded-full" style={{ background: COR_IAA }} />
              IAA
            </span>
            <span className="num">{temNota(s) ? fmtIndice(s.iaa) : '—'}</span>
          </p>
          <p className="mt-1 text-texto-2">
            {s.disciplinas.length} disciplinas · {s.disciplinas.filter((d) => d.situacao.startsWith('reprovada')).length} reprovações
          </p>
        </div>
      )}
    </div>
  )
}

/** Carga cursada por semestre: aprovada × reprovada. */
function GraficoCarga({ semestres }: { semestres: SemestreHistorico[] }) {
  const dados = semestres.map((s) => ({
    periodo: s.periodo,
    aprov: s.disciplinas.filter((d) => d.situacao === 'aprovada' || d.situacao === 'validada').reduce((a, d) => a + d.ch, 0),
    reprov: s.disciplinas.filter((d) => d.situacao.startsWith('reprovada')).reduce((a, d) => a + d.ch, 0),
  }))
  const max = Math.max(1, ...dados.map((d) => d.aprov + d.reprov))
  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-4 text-xs text-texto-2">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-ok" /> Aprovada
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-critico" /> Reprovada
        </span>
      </div>
      <ul className="space-y-2">
        {dados.map((d) => (
          <li key={d.periodo} className="grid grid-cols-[4rem_1fr_5.5rem] items-center gap-3 text-xs" title={`${d.periodo}: ${d.aprov} h/a aprovadas, ${d.reprov} h/a reprovadas`}>
            <span className="text-texto-2">{d.periodo}</span>
            <span className="flex h-3 gap-0.5">
              {d.aprov > 0 && <span className="rounded-sm bg-ok" style={{ width: `${(d.aprov / max) * 100}%` }} />}
              {d.reprov > 0 && <span className="rounded-sm bg-critico" style={{ width: `${(d.reprov / max) * 100}%` }} />}
            </span>
            <span className="num text-right text-texto-2">
              {fmt(d.aprov)}
              {d.reprov > 0 && <span className="text-critico"> / {fmt(d.reprov)}</span>} h/a
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function Desempenho({ historico, aoImportar, aoApagar }: { historico: Historico | null; aoImportar: (h: Historico) => void; aoApagar: () => void }) {
  if (!historico) return <Importador aoImportar={aoImportar} />
  const sems = historico.semestres
  const ultimo = [...sems].reverse().find(temNota)
  const todas = sems.flatMap((s) => s.disciplinas)
  const aprov = todas.filter((d) => d.situacao === 'aprovada').length
  const reprov = todas.filter((d) => d.situacao.startsWith('reprovada'))
  const chReprov = reprov.reduce((a, d) => a + d.ch, 0)
  const repetidas = tentativas(historico)
    .filter((t) => t.vezes.length > 1 || t.vezes.some((v) => v.situacao.startsWith('reprovada')))
    .sort((a, b) => b.vezes.length - a.vezes.length || a.codigo.localeCompare(b.codigo))

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { r: 'IAA', v: fmtIndice(ultimo?.iaa), d: 'Índice de aproveitamento acumulado' },
          { r: 'IAP', v: fmtIndice(ultimo?.iap), d: 'Média só das aprovadas' },
          { r: 'Aprovações', v: String(aprov), d: `em ${sems.length} semestres` },
          {
            r: 'Reprovações',
            v: String(reprov.length),
            d: `${fmt(chReprov)} h/a refeitas · ${Math.round((reprov.length / Math.max(1, aprov + reprov.length)) * 100)}% das tentativas`,
          },
        ].map((t) => (
          <Cartao key={t.r} className="!p-4">
            <p className="text-xs text-texto-2">{t.r}</p>
            <p className="mt-1 text-2xl font-semibold">{t.v}</p>
            <p className="mt-0.5 text-xs text-texto-2">{t.d}</p>
          </Cartao>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-5">
        <Cartao className="lg:col-span-3">
          <Titulo sub="Passe o mouse sobre um semestre para ver os valores.">Evolução do índice</Titulo>
          <GraficoIndices semestres={sems} />
        </Cartao>
        <Cartao className="lg:col-span-2">
          <Titulo sub="Horas-aula aprovadas e reprovadas em cada semestre.">Carga por semestre</Titulo>
          <GraficoCarga semestres={sems} />
        </Cartao>
      </div>

      <div className="grid gap-5 lg:grid-cols-5">
        <Cartao className="lg:col-span-2">
          <Titulo sub="Disciplinas com reprovação, e cada tentativa.">Reprovações</Titulo>
          {repetidas.length === 0 ? (
            <p className="text-sm text-texto-2">Nenhuma reprovação. 🎉</p>
          ) : (
            <ul className="divide-y divide-borda">
              {repetidas.map((t) => (
                <li key={t.codigo} className="py-2.5">
                  <p className="text-sm">
                    <span className="font-mono text-xs text-texto-2">{t.codigo}</span> <span className="font-medium">{t.nome}</span>
                  </p>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {t.vezes.map((v) => {
                      const ok = v.situacao === 'aprovada' || v.situacao === 'validada'
                      return (
                        <span
                          key={v.periodo}
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs ${ok ? 'bg-ok-fundo text-ok-texto' : 'bg-critico-fundo text-critico'}`}
                        >
                          <Icone nome={ok ? 'ok' : 'fechar'} className="size-3" />
                          {v.periodo} · {v.nota}
                        </span>
                      )
                    })}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Cartao>

        <Cartao className="lg:col-span-3">
          <div className="mb-4 flex items-start justify-between gap-3">
            <Titulo sub="Todas as disciplinas cursadas, por semestre.">Histórico</Titulo>
            <button onClick={aoApagar} className="shrink-0 text-xs text-texto-2 hover:underline">
              Trocar PDF
            </button>
          </div>
          <div className="space-y-2">
            {[...sems].reverse().map((s, i) => (
              <details key={s.periodo} open={i === 0} className="rounded-xl border border-borda">
                <summary className="flex cursor-pointer items-center justify-between gap-3 px-3 py-2 text-sm select-none">
                  <span className="font-medium">{s.periodo}</span>
                  <span className="text-xs text-texto-2">
                    IA {temNota(s) ? fmtIndice(s.ia) : '—'} · {s.disciplinas.length} {s.disciplinas.length === 1 ? "disciplina" : "disciplinas"}
                  </span>
                </summary>
                <table className="w-full border-t border-borda text-sm">
                  <thead>
                    <tr className="text-left text-xs text-texto-2">
                      <th className="px-3 py-1.5 font-normal">Disciplina</th>
                      <th className="px-2 py-1.5 text-right font-normal">h/a</th>
                      <th className="px-3 py-1.5 text-right font-normal">Nota</th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.disciplinas.map((d) => {
                      const ruim = d.situacao.startsWith('reprovada')
                      return (
                        <tr key={d.codigo + d.notaTexto} className="border-t border-borda/60">
                          <td className="px-3 py-1.5">
                            <span className="font-mono text-xs text-texto-2">{d.codigo}</span> {d.nome}
                            {d.tipo === 'Ex' && <span className="ml-1 text-xs text-texto-3">(extracurricular)</span>}
                          </td>
                          <td className="num px-2 py-1.5 text-right text-texto-2">{d.ch}</td>
                          <td className={`num px-3 py-1.5 text-right font-medium ${ruim ? 'text-critico' : ''}`}>
                            {d.situacao === 'validada' ? 'Validada' : d.notaTexto}
                            {d.frequencia === 'FI' && ' (FI)'}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </details>
            ))}
          </div>
        </Cartao>
      </div>
    </div>
  )
}
