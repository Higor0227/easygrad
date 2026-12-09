import type { Motor, ResultadoCriterio } from '../core/engine'
import { somarPeriodo } from '../core/engine'
import { Barra, Cartao, ChipStatus, fmt, fmtPct, Icone, Legenda, pct, Titulo } from './comum'

function Anel({ valor, previsto }: { valor: number; previsto: number }) {
  const r = 52
  const c = 2 * Math.PI * r
  const arco = (p: number) => `${(Math.min(100, p) / 100) * c} ${c}`
  return (
    <svg viewBox="0 0 120 120" className="size-36 shrink-0 -rotate-90 sm:size-40" aria-hidden>
      <circle cx="60" cy="60" r={r} fill="none" strokeWidth="10" className="stroke-acento-trilho" />
      <circle cx="60" cy="60" r={r} fill="none" strokeWidth="10" strokeLinecap="round" className="stroke-acento-claro" strokeDasharray={arco(previsto)} />
      <circle cx="60" cy="60" r={r} fill="none" strokeWidth="10" strokeLinecap="round" className="stroke-acento" strokeDasharray={arco(valor)} />
    </svg>
  )
}

function Indicador({ rotulo, valor, detalhe }: { rotulo: string; valor: string; detalhe?: string }) {
  return (
    <div className="rounded-xl bg-fundo px-4 py-3">
      <p className="text-xs text-texto-2">{rotulo}</p>
      <p className="mt-0.5 text-xl font-semibold">{valor}</p>
      {detalhe && <p className="mt-0.5 text-xs text-texto-2">{detalhe}</p>}
    </div>
  )
}

function textoSituacao(hoje: ResultadoCriterio, prev: ResultadoCriterio) {
  if (hoje.ok) return { texto: 'Concluído', classe: 'text-ok-texto', icone: 'ok' as const }
  if (prev.ok) return { texto: 'Conclui se passar no que está cursando', classe: 'text-acento-forte', icone: 'relogio' as const }
  const partes: string[] = []
  if (prev.resta > 0) partes.push(`faltam ${fmt(prev.resta)} h/a`)
  if (prev.areas?.restam) partes.push(`mais ${prev.areas.restam} ${prev.areas.restam === 1 ? 'área' : 'áreas'}`)
  return { texto: partes.join(' · ').replace(/^./, (x) => x.toUpperCase()), classe: 'text-texto', icone: 'alerta' as const }
}

export function Painel({ motor, irPara }: { motor: Motor; irPara: (aba: 'falta' | 'mapa' | 'optativas') => void }) {
  const { dados } = motor
  const tot = motor.total('integralizada')
  const totPrev = motor.total('prevista')
  const prev = motor.previsao()
  const caminho = motor.caminhoCritico()
  const niveis = motor.niveis()
  const cadeias = motor.cadeias()
  const nomeArea = (id: string) => dados.curriculo.areas.find((a) => a.id === id)?.nome ?? id
  const criterios = dados.criterios.filter((c) => c.min > 0)
  const gargalos = [...cadeias]
    .filter(([cod, n]) => n >= 2 && motor.status(cod) !== 'cursando')
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
  const usados = dados.aluno.periodosCursados
  const max = dados.aluno.periodosMax ?? dados.curriculo.periodosMax

  return (
    <div className="grid gap-5 lg:grid-cols-3">
      {/* Destaque */}
      <Cartao className="lg:col-span-3">
        <div className="flex flex-col gap-6 md:flex-row md:items-center">
          <div className="flex items-center gap-5">
            <div className="relative">
              <Anel valor={pct(tot.feito, tot.meta)} previsto={pct(totPrev.feito, tot.meta)} />
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-3xl font-semibold tracking-tight sm:text-4xl">{fmtPct(pct(tot.feito, tot.meta))}</span>
                <span className="text-xs text-texto-2">do curso</span>
              </div>
            </div>
            <div>
              <p className="text-sm text-texto-2">Carga horária integralizada</p>
              <p className="mt-1 text-2xl font-semibold">
                {fmt(tot.feito)} <span className="text-base font-normal text-texto-2">de {fmt(tot.meta)} h/a</span>
              </p>
              {totPrev.feito > tot.feito && (
                <p className="mt-1 text-sm text-acento-forte">+{fmt(totPrev.feito - tot.feito)} h/a cursando agora</p>
              )}
              <p className="mt-1 text-sm text-texto-2">Faltam {fmt(prev.resta)} h/a depois deste semestre</p>
            </div>
          </div>
          <div className="grid flex-1 grid-cols-2 gap-3 xl:grid-cols-4">
            <Indicador
              rotulo="Formatura mais cedo"
              valor={prev.minimo.periodo ?? '—'}
              detalhe={`${prev.minimo.semestres} semestres · ${prev.limitante === 'carga' ? 'limitado pela carga horária' : 'limitado pelos pré-requisitos'}`}
            />
            <Indicador rotulo="No ritmo médio" valor={prev.medio.periodo ?? '—'} detalhe={`${fmt(dados.curriculo.haMedia)} h/a por semestre`} />
            <Indicador
              rotulo="Semestres usados"
              valor={usados != null ? `${usados} de ${max}` : '—'}
              detalhe={prev.ultimoPeriodoPermitido ? `Prazo máximo: ${prev.ultimoPeriodoPermitido}` : undefined}
            />
            <Indicador
              rotulo="IAA"
              valor={dados.aluno.iaa?.toLocaleString('pt-BR') ?? '—'}
              detalhe={dados.aluno.previsaoFormatura ? `Previsão do SisAcad: ${dados.aluno.previsaoFormatura}` : undefined}
            />
          </div>
        </div>
      </Cartao>

      {/* Requisitos */}
      <Cartao className="lg:col-span-2">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold">Requisitos para se formar</h2>
            <p className="mt-0.5 text-sm text-texto-2">Cada exigência do seu currículo, com quanto falta.</p>
          </div>
          <Legenda />
        </div>
        <ul className="divide-y divide-borda">
          {criterios.map((c) => {
            const hoje = motor.criterio(c.id, 'integralizada')
            const pr = motor.criterio(c.id, 'prevista')
            const s = textoSituacao(hoje, pr)
            return (
              <li key={c.id} className="py-3 first:pt-0 last:pb-0">
                <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <p className="text-sm font-medium">
                    {c.nome}
                    <span className="ml-2 font-mono text-xs text-texto-3">{c.id}</span>
                  </p>
                  <p className={`flex items-center gap-1 text-sm ${s.classe}`}>
                    <Icone nome={s.icone} className="size-3.5" />
                    {s.texto}
                  </p>
                </div>
                <Barra feito={hoje.ajust} previsto={pr.ajust} meta={c.min} rotulo={c.nome} />
                <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-texto-2">
                  <span className="num">
                    {fmt(hoje.ajust)} / {fmt(c.min)} h/a
                  </span>
                  {pr.areas && (
                    <span className="flex flex-wrap items-center gap-1">
                      Áreas: {pr.areas.cobertas.length}/{pr.areas.exigidas}
                      {pr.areas.cobertas.map((a) => (
                        <span key={a} className="rounded-full bg-ok-fundo px-1.5 py-0.5 text-[11px] text-ok-texto" title={nomeArea(a)}>
                          {nomeArea(a)}
                        </span>
                      ))}
                    </span>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
        <button onClick={() => irPara('falta')} className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-acento hover:underline">
          Ver tudo o que falta <Icone nome="seta" className="size-4" />
        </button>
      </Cartao>

      <div className="flex flex-col gap-5">
        {/* Caminho crítico */}
        <Cartao>
          <Titulo sub="A sequência de pré-requisitos mais longa que ainda falta. Atrasar qualquer uma delas atrasa a formatura.">
            Caminho crítico
          </Titulo>
          {caminho.length === 0 ? (
            <p className="text-sm text-texto-2">Nenhuma cadeia pendente.</p>
          ) : (
            <ol className="relative ml-2 border-l-2 border-acento-trilho">
              {caminho.map((d) => {
                const st = motor.status(d.codigo)
                const n = st === 'cursando' ? 0 : (niveis.get(d.codigo) ?? 1)
                const periodo = dados.aluno.periodoCorrente ? somarPeriodo(dados.aluno.periodoCorrente, n) : ''
                return (
                  <li key={d.codigo} className="relative mb-3 pl-5 last:mb-0">
                    <span className={`absolute -left-[7px] top-1.5 size-3 rounded-full ring-4 ring-superficie ${st === 'cursando' ? 'bg-acento' : 'bg-acento-claro'}`} />
                    <p className="text-xs text-texto-2">
                      {periodo} {st === 'cursando' ? '· agora' : 'ou depois'}
                    </p>
                    <p className="text-sm font-medium">
                      <span className="font-mono text-xs text-texto-2">{d.codigo}</span> {d.nome}
                    </p>
                  </li>
                )
              })}
            </ol>
          )}
          {prev.porCadeia > 0 && (
            <p className="mt-4 rounded-lg bg-fundo px-3 py-2 text-xs text-texto-2">
              Pelos pré-requisitos, faltam no mínimo <b className="text-texto">{prev.porCadeia} semestres</b>. Pela carga horária, no mínimo{' '}
              <b className="text-texto">{prev.porCarga}</b>.
            </p>
          )}
        </Cartao>

        {/* Gargalos */}
        <Cartao>
          <Titulo sub="Disciplinas pendentes que destravam a maior cadeia de outras. Priorize estas.">Prioridades</Titulo>
          {gargalos.length === 0 ? (
            <p className="text-sm text-texto-2">Nada travando.</p>
          ) : (
            <ul className="space-y-2">
              {gargalos.map(([cod, n]) => {
                const d = motor.porCodigo.get(cod)!
                return (
                  <li key={cod} className="flex items-start justify-between gap-3">
                    <span className="min-w-0 text-sm">
                      <span className="font-mono text-xs text-texto-2">{cod}</span> {d.nome}
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <span className="text-xs text-texto-2" title="Semestres de disciplinas que dependem desta">
                        {n} níveis
                      </span>
                      <ChipStatus status={motor.status(cod)} compacto />
                    </span>
                  </li>
                )
              })}
            </ul>
          )}
          <button onClick={() => irPara('mapa')} className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-acento hover:underline">
            Abrir mapa do curso <Icone nome="seta" className="size-4" />
          </button>
        </Cartao>
      </div>
    </div>
  )
}
