import { useMemo, useState } from 'react'
import type { Motor } from '../core/engine'
import {
  aulasDa,
  aulasSemanais,
  CAMPI,
  candidatas,
  combinacoes,
  custoGrade,
  descreverHorario,
  DIAS,
  fmtHora,
  INICIOS,
  paresIncompativeis,
  semestreLegivel,
  type Escolha,
  type IndiceOferta,
  type OfertaCampus,
  type Turma,
} from '../core/turmas'
import { Cartao, ChipStatus, fmt, Icone, Titulo, Vazio } from './comum'
import { useJson, usePersistente } from './useOferta'
import { usePlano } from './usePlano'

/** Paleta categórica, sempre nesta ordem; a cor fica presa à disciplina. */
const CORES = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647']
const COR_EXTRA = '#a3a8b3'
const corDe = (i: number) => CORES[i] ?? COR_EXTRA
const tinta = (c: string) => `color-mix(in srgb, ${c} 16%, white)`

type Ordem = 'padrao' | 'dias' | 'janelas'
interface EscolhaUI extends Escolha {
  cor: number
}
interface GradeSalva {
  escolhas: EscolhaUI[]
  soComVaga: boolean
  soDoCurso: boolean
  ordem: Ordem
}
const GRADE_VAZIA: GradeSalva = { escolhas: [], soComVaga: false, soDoCurso: false, ordem: 'padrao' }

const normalizar = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()

const cancelada = (t: Turma) => /cancelad/i.test(t.status ?? '')

export function Grade({ motor }: { motor: Motor }) {
  const dados = motor.dados
  const indice = useJson<IndiceOferta>('turmas/index.json')
  const [sel, setSel] = usePersistente('easygrad:grade:sel:v1', { semestre: '', campus: 'FLO' })

  if (indice.estado === 'carregando') return <Vazio>Carregando a oferta de turmas…</Vazio>
  if (indice.estado === 'erro' || indice.dados.semestres.length === 0)
    return <Vazio>A oferta de turmas ainda não está disponível. Ela é coletada do CAGR uma vez por dia; tente mais tarde.</Vazio>

  const semestres = indice.dados.semestres
  const s = semestres.find((x) => x.semestre === sel.semestre) ?? semestres[0]
  const campus = s.campi.includes(sel.campus) ? sel.campus : s.campi.includes('FLO') ? 'FLO' : s.campi[0]

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <Titulo sub="Monte sua grade com a oferta de turmas do CAGR: escolha disciplinas, turmas e professores, e veja as combinações sem choque de horário.">
          Montar grade
        </Titulo>
        <div className="flex gap-2">
          <label className="text-xs text-texto-2">
            Semestre
            <select
              value={s.semestre}
              onChange={(e) => setSel({ ...sel, semestre: e.target.value })}
              className="mt-1 block rounded-lg border border-borda bg-superficie px-2 py-1.5 text-sm text-texto"
            >
              {semestres.map((x) => (
                <option key={x.semestre} value={x.semestre}>
                  {semestreLegivel(x.semestre)}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs text-texto-2">
            Campus
            <select
              value={campus}
              onChange={(e) => setSel({ semestre: s.semestre, campus: e.target.value })}
              className="mt-1 block rounded-lg border border-borda bg-superficie px-2 py-1.5 text-sm text-texto"
            >
              {s.campi.map((c) => (
                <option key={c} value={c}>
                  {CAMPI[c] ?? c}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>
      <GradeOferta key={`${s.semestre}/${campus}`} motor={motor} semestre={s.semestre} campus={campus} matricula={dados.aluno.matricula} />
    </div>
  )
}

function GradeOferta({ motor, semestre, campus, matricula }: { motor: Motor; semestre: string; campus: string; matricula: string }) {
  const carga = useJson<OfertaCampus>(`turmas/${semestre}/${campus}.json`)
  const [grade, setGrade] = usePersistente<GradeSalva>(`easygrad:grade:v1:${matricula || 'anon'}:${semestre}:${campus}`, GRADE_VAZIA)
  if (carga.estado === 'carregando') return <Vazio>Carregando turmas de {CAMPI[campus] ?? campus}…</Vazio>
  if (carga.estado === 'erro') return <Vazio>Não consegui carregar as turmas deste semestre e campus.</Vazio>
  return <Montador motor={motor} oferta={carga.dados} grade={grade} setGrade={setGrade} />
}

function Montador({ motor, oferta, grade, setGrade }: { motor: Motor; oferta: OfertaCampus; grade: GradeSalva; setGrade: (g: GradeSalva) => void }) {
  const dados = motor.dados
  const [plano] = usePlano(dados)
  const [indice, setIndice] = useState(0)
  const cursoAluno = Number(/\((\d+)\)\s*$/.exec(dados.aluno.curso)?.[1] ?? NaN) || null
  const filtro = { soComVaga: grade.soComVaga, soDoCurso: grade.soDoCurso ? cursoAluno : null }

  const mudar = (g: Partial<GradeSalva>) => {
    setGrade({ ...grade, ...g })
    setIndice(0)
  }
  const adicionar = (codigo: string) => {
    if (grade.escolhas.some((e) => e.codigo === codigo)) return
    const usadas = new Set(grade.escolhas.map((e) => e.cor))
    let cor = 0
    while (usadas.has(cor)) cor++
    mudar({ escolhas: [...grade.escolhas, { codigo, turmas: [], cor }] })
  }
  const remover = (codigo: string) => mudar({ escolhas: grade.escolhas.filter((e) => e.codigo !== codigo) })
  const definirTurmas = (codigo: string, turmas: string[]) => mudar({ escolhas: grade.escolhas.map((e) => (e.codigo === codigo ? { ...e, turmas } : e)) })

  const listas = useMemo(() => grade.escolhas.map((e) => candidatas(oferta, e, filtro)), [oferta, grade, filtro.soComVaga, filtro.soDoCurso]) // eslint-disable-line react-hooks/exhaustive-deps
  const comOpcao = grade.escolhas.map((e, i) => ({ e, l: listas[i] })).filter((x) => x.l.length > 0)
  const combos = useMemo(() => {
    const r = combinacoes(
      comOpcao.map((x) => x.l),
      3000,
    )
    if (grade.ordem === 'padrao') return r
    const custo = r.map((c) => custoGrade(c))
    const idx = r.map((_, i) => i)
    idx.sort((a, b) =>
      grade.ordem === 'dias'
        ? custo[a].dias - custo[b].dias || custo[a].janelas - custo[b].janelas
        : custo[a].janelas - custo[b].janelas || custo[a].dias - custo[b].dias,
    )
    return idx.map((i) => r[i])
  }, [listas, grade.ordem]) // eslint-disable-line react-hooks/exhaustive-deps
  const k = Math.min(indice, Math.max(0, combos.length - 1))
  const atual: Turma[] | null = combos[k] ?? null
  // Sem combinação possível: mostra a primeira opção de cada uma, com os choques marcados.
  const exibida = atual ?? comOpcao.map((x) => x.l[0])
  const naGrade = new Map(comOpcao.map((x, i) => [x.e.codigo, exibida[i]]))
  const incompat = atual || comOpcao.length < 2 ? [] : paresIncompativeis(comOpcao.map((x) => x.e.codigo), comOpcao.map((x) => x.l))
  const aulas = exibida.reduce((a, t) => a + aulasSemanais(t), 0)
  const { aulasMin, aulasMax } = dados.curriculo
  const atualizado = new Date(oferta.atualizadoEm).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
      <div className="space-y-4">
        <Adicionar motor={motor} oferta={oferta} plano={plano.semestres[0] ?? []} escolhidas={new Set(grade.escolhas.map((e) => e.codigo))} aoAdicionar={adicionar} />
        <Cartao className="space-y-3 !p-4">
          <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
            <label className="inline-flex items-center gap-2">
              <input type="checkbox" checked={grade.soComVaga} onChange={(e) => mudar({ soComVaga: e.target.checked })} className="accent-acento" />
              Só turmas com vaga
            </label>
            {cursoAluno && (
              <label className="inline-flex items-center gap-2">
                <input type="checkbox" checked={grade.soDoCurso} onChange={(e) => mudar({ soDoCurso: e.target.checked })} className="accent-acento" />
                Só turmas do meu curso
              </label>
            )}
          </div>
          <p className="text-xs text-texto-3">Os filtros valem para as disciplinas em que você não escolheu turmas.</p>
        </Cartao>
        {grade.escolhas.length === 0 ? (
          <Vazio>Adicione disciplinas acima para montar a grade.</Vazio>
        ) : (
          grade.escolhas.map((e, i) => (
            <CartaoDisciplina
              key={e.codigo}
              motor={motor}
              oferta={oferta}
              escolha={e}
              possiveis={listas[i]}
              naGrade={naGrade.get(e.codigo) ?? null}
              cursoAluno={cursoAluno}
              aoRemover={() => remover(e.codigo)}
              aoDefinir={(ts) => definirTurmas(e.codigo, ts)}
            />
          ))
        )}
      </div>

      <div className="space-y-3 lg:sticky lg:top-28 lg:self-start">
        <Cartao className="!p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                onClick={() => setIndice(Math.max(0, k - 1))}
                disabled={k === 0}
                className="rounded-full border border-borda p-1.5 hover:bg-fundo disabled:opacity-40"
                aria-label="Combinação anterior"
              >
                <Icone nome="seta" className="size-4 rotate-180" />
              </button>
              <p className="num text-sm font-medium" aria-live="polite">
                {combos.length ? `Combinação ${fmt(k + 1)} de ${fmt(combos.length)}${combos.length >= 3000 ? '+' : ''}` : 'Nenhuma combinação'}
              </p>
              <button
                onClick={() => setIndice(Math.min(combos.length - 1, k + 1))}
                disabled={k >= combos.length - 1}
                className="rounded-full border border-borda p-1.5 hover:bg-fundo disabled:opacity-40"
                aria-label="Próxima combinação"
              >
                <Icone nome="seta" className="size-4" />
              </button>
            </div>
            <label className="flex items-center gap-2 text-xs text-texto-2">
              Ordenar
              <select
                value={grade.ordem}
                onChange={(e) => mudar({ ordem: e.target.value as Ordem })}
                className="rounded-lg border border-borda bg-superficie px-2 py-1 text-sm text-texto"
              >
                <option value="padrao">Padrão</option>
                <option value="dias">Menos dias na universidade</option>
                <option value="janelas">Menos janelas</option>
              </select>
            </label>
          </div>
          <MedidorAulas aulas={aulas} min={aulasMin} max={aulasMax} />
          {incompat.length > 0 && (
            <p className="mt-3 flex gap-2 rounded-lg bg-critico-fundo px-3 py-2 text-sm">
              <Icone nome="alerta" className="mt-0.5 size-4 shrink-0 text-critico" />
              <span>
                Sem combinação possível: {incompat.map(([a, b]) => `${a} e ${b}`).join('; ')} sempre têm choque de horário com as turmas permitidas. Libere outras turmas ou
                remova uma delas.
              </span>
            </p>
          )}
          {!atual && comOpcao.length > 1 && incompat.length === 0 && (
            <p className="mt-3 flex gap-2 rounded-lg bg-critico-fundo px-3 py-2 text-sm">
              <Icone nome="alerta" className="mt-0.5 size-4 shrink-0 text-critico" />
              <span>Sem combinação possível com essas turmas: os choques aparecem marcados na grade. Libere outras turmas ou remova uma disciplina.</span>
            </p>
          )}
        </Cartao>
        <Cartao className="!p-2 sm:!p-4">
          <GradeSemanal turmas={exibida} cores={new Map(comOpcao.map((x, i) => [exibida[i], corDe(x.e.cor)]))} codigos={new Map(comOpcao.map((x, i) => [exibida[i], x.e.codigo]))} oferta={oferta} />
        </Cartao>
        <p className="text-xs text-texto-3">
          Oferta coletada do CAGR em {atualizado}. Vagas mudam durante a matrícula: confirme no CAGR antes de pedir as turmas.
        </p>
      </div>
    </div>
  )
}

function MedidorAulas({ aulas, min, max }: { aulas: number; min: number; max: number }) {
  if (!max) return <p className="mt-3 text-sm text-texto-2">{aulas} aulas por semana</p>
  const fora = aulas > max ? 'acima do máximo' : aulas > 0 && aulas < min ? 'abaixo do mínimo' : null
  const escala = Math.max(max, aulas) * 1.1
  return (
    <div className="mt-3">
      <div className="flex items-baseline justify-between text-sm">
        <span>
          <span className="num font-semibold">{aulas}</span> aulas por semana <span className="text-texto-2">({fmt(aulas * 18)} h/a no semestre)</span>
        </span>
        <span className="text-xs text-texto-2">
          limite do curso {min}–{max}
        </span>
      </div>
      <div className="relative mt-1.5 h-2 rounded-full bg-acento-trilho" role="meter" aria-valuemin={0} aria-valuemax={max} aria-valuenow={aulas} aria-label="Aulas por semana">
        <div className={`h-full rounded-full ${aulas > max ? 'bg-critico' : 'bg-acento'}`} style={{ width: `${Math.min(100, (aulas / escala) * 100)}%` }} />
        {[min, max].map((v) => (
          <span key={v} className="absolute top-[-3px] h-3.5 w-0.5 rounded bg-texto-2" style={{ left: `${(v / escala) * 100}%` }} aria-hidden />
        ))}
      </div>
      {fora && (
        <p className="mt-1.5 flex items-center gap-1.5 text-xs text-texto-2">
          <Icone nome="alerta" className="size-3.5 text-alerta" /> Carga {fora} permitido pelo currículo.
        </p>
      )}
    </div>
  )
}

function Adicionar({
  motor,
  oferta,
  plano,
  escolhidas,
  aoAdicionar,
}: {
  motor: Motor
  oferta: OfertaCampus
  plano: string[]
  escolhidas: Set<string>
  aoAdicionar: (c: string) => void
}) {
  const [busca, setBusca] = useState('')
  const q = normalizar(busca.trim())
  const ofertada = (codigo: string) => {
    if (oferta.disciplinas[codigo]?.turmas.some((t) => !cancelada(t))) return codigo
    const d = motor.dados.disciplinas.find((x) => x.codigo === codigo)
    return d?.equivalencias.find((e) => oferta.disciplinas[e]?.turmas.some((t) => !cancelada(t))) ?? null
  }

  const sugestoes = useMemo(() => {
    const grupos: { titulo: string; itens: { codigo: string; original: string }[] }[] = []
    const vistos = new Set<string>()
    const juntar = (titulo: string, codigos: string[]) => {
      const itens = codigos
        .map((c) => ({ codigo: ofertada(c), original: c }))
        .filter((x): x is { codigo: string; original: string } => !!x.codigo && !vistos.has(x.codigo))
      itens.forEach((x) => vistos.add(x.codigo))
      if (itens.length) grupos.push({ titulo, itens })
    }
    juntar('Do seu planejamento', plano)
    const livres = motor.dados.disciplinas.filter((d) => motor.status(d.codigo) === 'liberada')
    juntar(
      'Obrigatórias liberadas',
      livres.filter((d) => d.fase !== null).sort((a, b) => (a.fase ?? 0) - (b.fase ?? 0)).map((d) => d.codigo),
    )
    juntar(
      'Outras liberadas (optativas, projetos…)',
      livres.filter((d) => d.fase === null).map((d) => d.codigo),
    )
    return grupos
  }, [motor, oferta, plano]) // eslint-disable-line react-hooks/exhaustive-deps

  const resultados = useMemo(() => {
    if (q.length < 2) return []
    return Object.entries(oferta.disciplinas)
      .filter(([c, d]) => normalizar(`${c} ${d.nome}`).includes(q))
      .slice(0, 40)
  }, [q, oferta])

  const nomeDe = (c: string) => oferta.disciplinas[c]?.nome ?? motor.dados.disciplinas.find((d) => d.codigo === c)?.nome ?? ''

  return (
    <Cartao className="!p-4">
      <input
        value={busca}
        onChange={(e) => setBusca(e.target.value)}
        placeholder="Buscar disciplina ofertada (código ou nome)"
        className="w-full rounded-lg border border-borda bg-superficie px-3 py-2 text-sm outline-none focus:border-acento"
      />
      <div className="mt-3 max-h-80 overflow-y-auto">
        {q.length >= 2 ? (
          resultados.length === 0 ? (
            <p className="px-1 py-2 text-sm text-texto-2">Nada encontrado na oferta deste semestre.</p>
          ) : (
            resultados.map(([c, d]) => <ItemSugestao key={c} codigo={c} nome={d.nome} motor={motor} escolhida={escolhidas.has(c)} aoAdicionar={aoAdicionar} />)
          )
        ) : sugestoes.length === 0 ? (
          <p className="px-1 py-2 text-sm text-texto-2">Nenhuma disciplina liberada para você está na oferta deste semestre. Use a busca.</p>
        ) : (
          sugestoes.map((g) => (
            <div key={g.titulo} className="mb-2">
              <p className="px-1 py-1 text-[11px] font-semibold tracking-wide text-texto-2 uppercase">{g.titulo}</p>
              {g.itens.map((x) => (
                <ItemSugestao
                  key={x.codigo}
                  codigo={x.codigo}
                  nome={nomeDe(x.codigo)}
                  nota={x.codigo !== x.original ? `equivale a ${x.original}` : undefined}
                  motor={motor}
                  escolhida={escolhidas.has(x.codigo)}
                  aoAdicionar={aoAdicionar}
                />
              ))}
            </div>
          ))
        )}
      </div>
    </Cartao>
  )
}

function ItemSugestao({ codigo, nome, nota, motor, escolhida, aoAdicionar }: { codigo: string; nome: string; nota?: string; motor: Motor; escolhida: boolean; aoAdicionar: (c: string) => void }) {
  const noCurriculo = motor.dados.disciplinas.some((d) => d.codigo === codigo)
  return (
    <button
      onClick={() => aoAdicionar(codigo)}
      disabled={escolhida}
      className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-fundo disabled:opacity-50"
    >
      <span className="min-w-0">
        <span className="font-mono text-xs text-texto-2">{codigo}</span> {nome}
        {nota && <span className="text-xs text-texto-3"> · {nota}</span>}
      </span>
      <span className="flex shrink-0 items-center gap-1.5">
        {noCurriculo && <ChipStatus status={motor.status(codigo)} compacto />}
        {escolhida ? <Icone nome="ok" className="size-4 text-ok" /> : <span className="text-lg leading-none text-acento">+</span>}
      </span>
    </button>
  )
}

function CartaoDisciplina({
  motor,
  oferta,
  escolha,
  possiveis,
  naGrade,
  cursoAluno,
  aoRemover,
  aoDefinir,
}: {
  motor: Motor
  oferta: OfertaCampus
  escolha: EscolhaUI
  possiveis: Turma[]
  naGrade: Turma | null
  cursoAluno: number | null
  aoRemover: () => void
  aoDefinir: (turmas: string[]) => void
}) {
  const [aberto, setAberto] = useState(false)
  const d = oferta.disciplinas[escolha.codigo]
  const turmas = (d?.turmas ?? []).filter((t) => !cancelada(t))
  const professores = [...new Set(turmas.flatMap((t) => t.professores))].sort((a, b) => a.localeCompare(b))
  const marcadas = new Set(escolha.turmas)
  const alternar = (id: string) => aoDefinir(marcadas.has(id) ? escolha.turmas.filter((x) => x !== id) : [...escolha.turmas, id])
  const soProfessor = (p: string) => aoDefinir(turmas.filter((t) => t.professores.includes(p)).map((t) => t.id))
  const noCurriculo = motor.dados.disciplinas.some((x) => x.codigo === escolha.codigo)

  return (
    <Cartao className="!p-0">
      <div className="flex items-start gap-3 p-4">
        <span className="mt-1 size-3 shrink-0 rounded-sm" style={{ background: corDe(escolha.cor) }} aria-hidden />
        <button onClick={() => setAberto(!aberto)} className="min-w-0 flex-1 text-left" aria-expanded={aberto}>
          <p className="text-sm font-medium">
            <span className="font-mono text-xs text-texto-2">{escolha.codigo}</span> {d?.nome ?? 'Não ofertada neste semestre'}
          </p>
          <p className="mt-0.5 text-xs text-texto-2">
            {possiveis.length === 0 ? (
              <span className="inline-flex items-center gap-1">
                <Icone nome="alerta" className="size-3.5 text-alerta" /> Nenhuma turma disponível com os filtros
              </span>
            ) : escolha.turmas.length ? (
              `${escolha.turmas.length} ${escolha.turmas.length === 1 ? 'turma escolhida' : 'turmas escolhidas'}`
            ) : (
              `Qualquer turma (${possiveis.length} ${possiveis.length === 1 ? 'possível' : 'possíveis'})`
            )}
            {naGrade && ` · na grade: turma ${naGrade.id}`}
          </p>
        </button>
        {noCurriculo && <ChipStatus status={motor.status(escolha.codigo)} compacto />}
        <button onClick={aoRemover} className="rounded-full p-1 text-texto-2 hover:bg-fundo" aria-label={`Remover ${escolha.codigo}`}>
          <Icone nome="fechar" />
        </button>
      </div>
      {aberto && turmas.length > 0 && (
        <div className="border-t border-borda px-4 pt-3 pb-4">
          {professores.length > 1 && (
            <div className="mb-3 flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-texto-2">Professor:</span>
              {professores.map((p) => {
                const ativo = escolha.turmas.length > 0 && turmas.filter((t) => marcadas.has(t.id)).every((t) => t.professores.includes(p))
                return (
                  <button
                    key={p}
                    onClick={() => (ativo ? aoDefinir([]) : soProfessor(p))}
                    aria-pressed={ativo}
                    className={`rounded-full border px-2 py-0.5 text-xs ${ativo ? 'border-acento bg-acento-trilho text-acento-forte' : 'border-borda hover:bg-fundo'}`}
                  >
                    {p}
                  </button>
                )
              })}
              {escolha.turmas.length > 0 && (
                <button onClick={() => aoDefinir([])} className="text-xs text-acento hover:underline">
                  Qualquer turma
                </button>
              )}
            </div>
          )}
          <ul className="space-y-1.5">
            {turmas.map((t) => {
              const lotada = t.saldo <= 0
              const doCurso = cursoAluno != null && t.curso === cursoAluno
              const emUso = naGrade?.id === t.id
              return (
                <li key={t.id}>
                  <label
                    className={`flex cursor-pointer gap-2.5 rounded-lg border px-2.5 py-2 text-sm ${emUso ? 'border-acento bg-acento-trilho/50' : 'border-borda hover:bg-fundo'}`}
                  >
                    <input type="checkbox" checked={marcadas.has(t.id)} onChange={() => alternar(t.id)} className="mt-0.5 accent-acento" />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="font-mono text-xs font-medium">{t.id}</span>
                        {doCurso ? (
                          <span className="rounded-full bg-ok-fundo px-1.5 py-px text-[11px] font-medium text-ok-texto">Seu curso</span>
                        ) : (
                          <span className="truncate text-[11px] text-texto-3" title={oferta.cursos[t.curso]}>
                            {oferta.cursos[t.curso] ?? `curso ${t.curso}`}
                          </span>
                        )}
                        {t.status && <span className="text-[11px] text-texto-2">{t.status}</span>}
                        {emUso && <span className="text-[11px] font-medium text-acento-forte">na grade</span>}
                      </span>
                      <span className="mt-0.5 block text-texto">{t.professores.join(', ') || 'Professor a definir'}</span>
                      <span className="block text-xs text-texto-2">{t.horarios.length ? t.horarios.map(descreverHorario).join(' · ') : 'Sem horário definido'}</span>
                    </span>
                    <span className="num shrink-0 text-right text-xs">
                      {lotada ? (
                        <span className="font-medium text-critico">Lotada</span>
                      ) : (
                        <span>
                          <span className="font-medium">{t.saldo}</span>
                          <span className="text-texto-2"> de {t.vagas} vagas</span>
                        </span>
                      )}
                      {t.pedidosSemVaga > 0 && <span className="block text-texto-2">{t.pedidosSemVaga} pedidos sem vaga</span>}
                    </span>
                  </label>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </Cartao>
  )
}

/** Grade semanal Seg–Sáb × horários da UFSC; aulas seguidas da mesma turma viram um bloco. */
function GradeSemanal({ turmas, cores, codigos, oferta }: { turmas: Turma[]; cores: Map<Turma, string>; codigos: Map<Turma, string>; oferta: OfertaCampus }) {
  const ocup = new Map<string, { t: Turma; sala: string }[]>()
  for (const t of turmas)
    for (const a of aulasDa(t)) {
      const k = `${a.dia}.${a.slot}`
      ocup.set(k, [...(ocup.get(k) ?? []), { t, sala: a.sala }])
    }
  const usaSabado = [...ocup.keys()].some((k) => k.startsWith('5.'))
  const dias = DIAS.slice(0, usaSabado ? 6 : 5)
  // Mostra só do primeiro ao último horário usado (manhã inteira no mínimo).
  const usados = [...ocup.keys()].map((k) => Number(k.split('.')[1]))
  const ate = Math.max(4, ...usados)
  const de = Math.min(0, ...usados)
  const slots = INICIOS.map((_, i) => i).filter((i) => i >= de && i <= ate)
  const choques = [...ocup.values()].filter((v) => v.length > 1).length

  const chaveCel = (d: number, s: number) =>
    (ocup.get(`${d}.${s}`) ?? [])
      .map((x) => x.t.id + codigos.get(x.t))
      .join('|')
  // rowSpan: junta aulas seguidas com exatamente a mesma ocupação (uma turma só).
  const span = new Map<string, number>()
  const coberta = new Set<string>()
  for (let d = 0; d < dias.length; d++)
    for (const s of slots) {
      if (coberta.has(`${d}.${s}`)) continue
      const c = chaveCel(d, s)
      let n = 1
      if (c && !c.includes('|')) while (slots.includes(s + n) && chaveCel(d, s + n) === c && !(s + n === 5 || s + n === 10)) n++
      span.set(`${d}.${s}`, n)
      for (let j = 1; j < n; j++) coberta.add(`${d}.${s + j}`)
    }

  if (turmas.length === 0) return <p className="py-8 text-center text-sm text-texto-2">A grade aparece aqui.</p>

  return (
    <div>
      {choques > 0 && (
        <p className="mb-2 flex items-center gap-1.5 text-sm text-critico">
          <Icone nome="alerta" className="size-4" /> {choques} {choques === 1 ? 'horário com choque' : 'horários com choque'}
        </p>
      )}
      <table className="w-full table-fixed border-separate border-spacing-0.5 text-xs">
        <thead>
          <tr>
            <th className="w-11 sm:w-14" />
            {dias.map((d) => (
              <th key={d} className="pb-1 font-medium text-texto-2">
                {d}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {slots.map((s) => (
            <tr key={s} className={s === 5 || s === 10 ? '[&>*]:border-t-8 [&>*]:border-t-transparent' : ''}>
              <th className="num pr-1 text-right align-top font-normal text-texto-3">{fmtHora(INICIOS[s])}</th>
              {dias.map((_, d) => {
                const k = `${d}.${s}`
                if (coberta.has(k)) return null
                const v = ocup.get(k) ?? []
                const n = span.get(k) ?? 1
                if (v.length === 0) return <td key={d} className="h-7 rounded bg-fundo" />
                if (v.length > 1)
                  return (
                    <td key={d} rowSpan={n} className="rounded bg-critico-fundo p-1 align-top ring-2 ring-critico ring-inset">
                      <span className="flex items-center gap-1 font-medium text-critico">
                        <Icone nome="alerta" className="size-3 shrink-0" /> Choque
                      </span>
                      {v.map((x) => (
                        <span key={x.t.id + codigos.get(x.t)} className="block truncate font-mono text-[10px]">
                          {codigos.get(x.t)}
                        </span>
                      ))}
                    </td>
                  )
                const { t, sala } = v[0]
                const cor = cores.get(t) ?? COR_EXTRA
                const cod = codigos.get(t) ?? ''
                return (
                  <td
                    key={d}
                    rowSpan={n}
                    className="overflow-hidden rounded border-l-[3px] p-1 align-top"
                    style={{ background: tinta(cor), borderLeftColor: cor }}
                    title={`${cod} – ${oferta.disciplinas[cod]?.nome ?? ''}\nTurma ${t.id}\n${t.professores.join(', ')}\n${sala}`}
                  >
                    <span className="block truncate font-mono text-[10px] font-medium sm:text-[11px]">{cod}</span>
                    {n > 1 && <span className="hidden truncate text-[10px] text-texto-2 sm:block">{sala}</span>}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
