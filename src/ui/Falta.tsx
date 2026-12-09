import type { Motor } from '../core/engine'
import type { Disciplina } from '../core/types'
import { Barra, Cartao, ChipStatus, fmt, Icone, Titulo, Vazio } from './comum'

/** Explica um item que falta num pré-requisito: código de disciplina ou "p1>=2000". */
export function explicarFalta(motor: Motor, item: string) {
  const m = /^([a-z]\d+)>=(\d+)$/.exec(item)
  if (!m) {
    const d = motor.porCodigo.get(item)
    return { chave: item, codigo: item, texto: d?.nome ?? 'disciplina fora do currículo', status: motor.status(item) }
  }
  const [, ref, min] = m
  const nome =
    motor.dados.criterios.find((c) => c.id === ref)?.nome ?? motor.dados.curriculo.etiquetas.find((e) => e.id === ref)?.nome ?? ref
  return {
    chave: item,
    codigo: null,
    texto: `${fmt(Number(min))} h/a em ${nome} (você tem ${fmt(motor.valorReferencia(ref))})`,
    status: null,
  }
}

function LinhaDisciplina({ motor, d, mostrarFalta = true }: { motor: Motor; d: Disciplina; mostrarFalta?: boolean }) {
  const st = motor.status(d.codigo)
  const faltas = st === 'bloqueada' && mostrarFalta ? motor.faltando(d.prereq).map((f) => explicarFalta(motor, f)) : []
  return (
    <li className="flex flex-col gap-1 py-2.5 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
      <div className="min-w-0">
        <p className="text-sm">
          <span className="font-mono text-xs text-texto-2">{d.codigo}</span> <span className="font-medium">{d.nome}</span>
          <span className="ml-2 text-xs whitespace-nowrap text-texto-3">{d.ch} h/a</span>
        </p>
        {faltas.length > 0 && (
          <p className="mt-0.5 text-xs text-texto-2">
            Precisa de:{' '}
            {faltas.map((f, i) => (
              <span key={f.chave}>
                {i > 0 && ', '}
                {f.codigo ? (
                  <span title={f.texto}>
                    <span className="font-mono">{f.codigo}</span>
                    {f.status === 'cursando' && <span className="text-acento-forte"> (cursando)</span>}
                  </span>
                ) : (
                  f.texto
                )}
              </span>
            ))}
          </p>
        )}
      </div>
      <ChipStatus status={st} />
    </li>
  )
}

export function Falta({ motor, irPara }: { motor: Motor; irPara: (aba: 'optativas') => void }) {
  const { dados } = motor
  const pendentes = motor.obrigatorias().filter((d) => !motor.estado.concluidas.has(d.codigo))
  const grupos = [
    { titulo: 'Cursando agora', itens: pendentes.filter((d) => motor.status(d.codigo) === 'cursando') },
    { titulo: 'Já pode cursar', itens: pendentes.filter((d) => motor.status(d.codigo) === 'liberada') },
    { titulo: 'Ainda bloqueadas', itens: pendentes.filter((d) => motor.status(d.codigo) === 'bloqueada') },
  ]
  const chPend = pendentes.filter((d) => motor.status(d.codigo) !== 'cursando').reduce((s, d) => s + d.ch, 0)

  const etiquetas = new Set(dados.curriculo.etiquetas.map((e) => e.id))
  // Critérios cobertos só por disciplinas da matriz (ex.: p1, TCC) já aparecem na lista ao lado.
  const soMatriz = (ref: string) => {
    const ds = dados.disciplinas.filter((d) => d.etiquetas.includes(ref))
    return ds.length > 0 && ds.every((d) => d.fase !== null)
  }
  const outros = dados.criterios.filter(
    (c) => c.min > 0 && !(c.equacao.length === 1 && !c.equacao[0].areas && soMatriz(c.equacao[0].ref)),
  )

  return (
    <div className="grid gap-5 lg:grid-cols-5">
      <Cartao className="lg:col-span-3">
        <Titulo sub={`${pendentes.length} disciplinas da matriz, ${fmt(chPend)} h/a sem contar o que você está cursando.`}>
          Disciplinas obrigatórias que faltam
        </Titulo>
        {pendentes.length === 0 && <Vazio>Todas as obrigatórias da matriz estão concluídas.</Vazio>}
        <div className="space-y-5">
          {grupos
            .filter((g) => g.itens.length > 0)
            .map((g) => (
              <div key={g.titulo}>
                <h3 className="text-xs font-semibold tracking-wide text-texto-2 uppercase">
                  {g.titulo} · {g.itens.length}
                </h3>
                <ul className="divide-y divide-borda">
                  {g.itens.map((d) => (
                    <LinhaDisciplina key={d.codigo} motor={motor} d={d} />
                  ))}
                </ul>
              </div>
            ))}
        </div>
      </Cartao>

      <div className="flex flex-col gap-5 lg:col-span-2">
        {outros.map((c) => {
          const hoje = motor.criterio(c.id, 'integralizada')
          const pr = motor.criterio(c.id, 'prevista')
          const tags = c.equacao.filter((t) => etiquetas.has(t.ref) || t.areas).map((t) => t.ref)
          const ehOptativa = c.equacao.some((t) => t.areas && t.ref === 'p2') || c.equacao.some((t) => t.ref === 'p2')
          const candidatos = ehOptativa
            ? []
            : dados.disciplinas.filter((d) => d.fase === null && d.etiquetas.some((e) => tags.includes(e)))
          const pendentesC = candidatos.filter((d) => !motor.estado.concluidas.has(d.codigo))
          const feitas = candidatos.filter((d) => motor.estado.concluidas.has(d.codigo))
          return (
            <Cartao key={c.id}>
              <div className="mb-2 flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold">{c.nome}</h2>
                  {c.equacaoTexto !== c.id && (
                    <p className="font-mono text-xs text-texto-3">
                      {c.id} = {c.equacaoTexto}
                    </p>
                  )}
                </div>
                {hoje.ok ? (
                  <span className="flex items-center gap-1 text-sm text-ok-texto">
                    <Icone nome="ok" className="size-4" /> OK
                  </span>
                ) : pr.ok ? (
                  <span className="flex items-center gap-1 text-sm text-acento-forte">
                    <Icone nome="relogio" className="size-4" /> Cursando
                  </span>
                ) : (
                  <span className="text-sm font-medium whitespace-nowrap">faltam {fmt(pr.resta)} h/a</span>
                )}
              </div>
              <Barra feito={hoje.ajust} previsto={pr.ajust} meta={c.min} rotulo={c.nome} />
              {pr.areas && pr.areas.restam > 0 && (
                <p className="mt-2 text-xs text-texto-2">
                  Cobre {pr.areas.cobertas.length} de {pr.areas.exigidas} áreas distintas: falta{pr.areas.restam > 1 ? 'm' : ''} {pr.areas.restam}.
                </p>
              )}
              {feitas.length > 0 && (
                <p className="mt-2 text-xs text-texto-2">
                  Feitas: {feitas.map((d) => `${d.codigo} ${d.nome}`).join(' · ')}
                </p>
              )}
              {ehOptativa && !pr.ok && (
                <button onClick={() => irPara('optativas')} className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-acento hover:underline">
                  Escolher optativas por área <Icone nome="seta" className="size-4" />
                </button>
              )}
              {!pr.ok && pendentesC.length > 0 && pendentesC.length <= 40 && (
                <details className="mt-3 group">
                  <summary className="cursor-pointer text-sm font-medium text-acento select-none">
                    Opções ({pendentesC.filter((d) => motor.status(d.codigo) !== 'bloqueada').length} liberadas de {pendentesC.length})
                  </summary>
                  <ul className="mt-1 divide-y divide-borda">
                    {[...pendentesC]
                      .sort((a, b) => ordem(motor.status(a.codigo)) - ordem(motor.status(b.codigo)))
                      .map((d) => (
                        <LinhaDisciplina key={d.codigo} motor={motor} d={d} />
                      ))}
                  </ul>
                </details>
              )}
            </Cartao>
          )
        })}
      </div>
    </div>
  )
}

const ordem = (s: string) => ({ cursando: 0, liberada: 1, bloqueada: 2 })[s] ?? 3
