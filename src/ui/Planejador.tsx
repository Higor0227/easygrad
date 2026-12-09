import { useMemo, useState } from 'react'
import type { Motor } from '../core/engine'
import { avaliarPlano, motorNoSemestre, sugerirPlano, type Plano, type SemestreAvaliado } from '../core/planner'
import type { Disciplina } from '../core/types'
import { Cartao, fmt, Icone, pct } from './comum'
import { usePlano } from './usePlano'

const LIMITES = [270, 324, 360, 396, 432, 486]

function tipoDe(d: Disciplina) {
  if (d.fase !== null) return 'Obrigatórias'
  if (d.etiquetas.includes('p2')) return 'Optativas'
  if (d.etiquetas.some((e) => e === 'e3' || e === 'e4')) return 'Projetos'
  if (d.etiquetas.includes('p6')) return 'Estágio'
  return 'Outras'
}

function Seletor({ motor, plano, indice, aoEscolher, aoFechar }: { motor: Motor; plano: Plano; indice: number; aoEscolher: (c: string) => void; aoFechar: () => void }) {
  const [busca, setBusca] = useState('')
  const m = useMemo(() => motorNoSemestre(motor.dados, plano, indice), [motor, plano, indice])
  const noPlano = new Set(plano.semestres.flat())
  const q = busca
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
  const opcoes = motor.dados.disciplinas
    .filter((d) => d.ch > 0 && !noPlano.has(d.codigo) && !motor.estado.concluidas.has(d.codigo) && !motor.estado.cursando.has(d.codigo))
    .filter((d) => !q || `${d.codigo} ${d.nome}`.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().includes(q))
    .map((d) => ({ d, livre: m.satisfaz(d.prereq) }))
    .sort((a, b) => Number(b.livre) - Number(a.livre) || (a.d.fase ?? 99) - (b.d.fase ?? 99) || a.d.codigo.localeCompare(b.d.codigo))
  const grupos = ['Obrigatórias', 'Projetos', 'Estágio', 'Optativas', 'Outras']
  return (
    <div className="mt-2 rounded-xl border border-borda bg-fundo p-2">
      <div className="flex items-center gap-2">
        <input
          autoFocus
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar por código ou nome"
          className="w-full rounded-lg border border-borda bg-superficie px-3 py-1.5 text-sm outline-none focus:border-acento"
        />
        <button onClick={aoFechar} className="rounded-full p-1.5 text-texto-2 hover:bg-borda/60" aria-label="Fechar">
          <Icone nome="fechar" />
        </button>
      </div>
      <div className="mt-2 max-h-72 overflow-y-auto">
        {grupos.map((g) => {
          const itens = opcoes.filter((o) => tipoDe(o.d) === g)
          if (itens.length === 0) return null
          return (
            <div key={g} className="mb-2">
              <p className="px-1 py-1 text-[11px] font-semibold tracking-wide text-texto-2 uppercase">{g}</p>
              {itens.slice(0, 60).map(({ d, livre }) => (
                <button
                  key={d.codigo}
                  onClick={() => aoEscolher(d.codigo)}
                  className="flex w-full items-start justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-superficie"
                >
                  <span className={livre ? '' : 'text-texto-2'}>
                    <span className="font-mono text-xs text-texto-2">{d.codigo}</span> {d.nome}
                  </span>
                  <span className="flex shrink-0 items-center gap-1 text-xs text-texto-2">
                    {d.ch} h/a
                    <Icone nome={livre ? 'livre' : 'cadeado'} className="size-3.5" />
                  </span>
                </button>
              ))}
            </div>
          )
        })}
        {opcoes.length === 0 && <p className="p-2 text-sm text-texto-2">Nada encontrado.</p>}
      </div>
    </div>
  )
}

function ColunaSemestre({
  motor,
  plano,
  s,
  total,
  mover,
  remover,
  adicionar,
  removerSemestre,
}: {
  motor: Motor
  plano: Plano
  s: SemestreAvaliado
  total: number
  mover: (codigo: string, de: number, para: number) => void
  remover: (codigo: string, de: number) => void
  adicionar: (codigo: string, em: number) => void
  removerSemestre: (i: number) => void
}) {
  const [escolhendo, setEscolhendo] = useState(false)
  const [sobre, setSobre] = useState(false)
  const { haMax } = motor.dados.curriculo
  const excesso = haMax > 0 && s.ch > haMax
  return (
    <div
      onDragOver={(e) => {
        e.preventDefault()
        setSobre(true)
      }}
      onDragLeave={() => setSobre(false)}
      onDrop={(e) => {
        e.preventDefault()
        setSobre(false)
        const [codigo, de] = e.dataTransfer.getData('text/plain').split('|')
        if (codigo) mover(codigo, Number(de), s.indice)
      }}
      className={`flex flex-col rounded-2xl border bg-superficie p-4 transition ${sobre ? 'border-acento ring-2 ring-acento-trilho' : 'border-borda'}`}
    >
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="font-semibold">{s.periodo}</h3>
        <span className={`num text-sm ${excesso ? 'font-medium text-critico' : 'text-texto-2'}`}>
          {fmt(s.ch)} / {fmt(haMax || plano.limite)} h/a
        </span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-acento-trilho" title={`${s.ch} h/a (${Math.round(s.ch / 18)} aulas semanais)`}>
        <div className={`h-full rounded-full ${excesso ? 'bg-critico' : 'bg-acento'}`} style={{ width: `${pct(s.ch, haMax || plano.limite)}%` }} />
      </div>
      {s.alertas.map((a) => (
        <p key={a.texto} className={`mt-2 flex items-start gap-1.5 text-xs ${a.tipo === 'erro' ? 'text-critico' : 'text-alerta-texto'}`}>
          <Icone nome="alerta" className="mt-0.5 size-3.5 shrink-0" />
          {a.texto}
        </p>
      ))}
      <ul className="mt-3 flex flex-col gap-2">
        {s.itens.map((it) => (
          <li
            key={it.codigo}
            draggable
            onDragStart={(e) => e.dataTransfer.setData('text/plain', `${it.codigo}|${s.indice}`)}
            className={`group cursor-grab rounded-xl border p-2.5 active:cursor-grabbing ${it.ok ? 'border-borda bg-superficie' : 'border-critico/40 bg-critico-fundo'}`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm">
                  <span className="font-mono text-xs text-texto-2">{it.codigo}</span>{' '}
                  <span className="font-medium">{it.disciplina?.nome ?? 'Disciplina fora do currículo'}</span>
                </p>
                <p className="mt-0.5 text-xs text-texto-2">
                  {it.disciplina?.ch ?? 0} h/a
                  {it.disciplina && it.disciplina.fase === null && ` · ${tipoDe(it.disciplina).replace(/s$/, '').toLowerCase()}`}
                </p>
                {it.duplicada && <p className="mt-0.5 text-xs text-critico">Já concluída, cursando ou repetida no plano.</p>}
                {!it.duplicada && it.faltando.length > 0 && <p className="mt-0.5 text-xs text-critico">Precisa antes: {it.faltando.join(', ')}</p>}
              </div>
              <div className="flex shrink-0 items-center gap-0.5 text-texto-2">
                <button
                  disabled={s.indice === 0}
                  onClick={() => mover(it.codigo, s.indice, s.indice - 1)}
                  className="rounded p-1 hover:bg-fundo disabled:opacity-30"
                  aria-label={`Mover ${it.codigo} para o semestre anterior`}
                  title="Semestre anterior"
                >
                  <Icone nome="seta" className="size-3.5 rotate-180" />
                </button>
                <button
                  onClick={() => mover(it.codigo, s.indice, s.indice + 1)}
                  className="rounded p-1 hover:bg-fundo"
                  aria-label={`Mover ${it.codigo} para o próximo semestre`}
                  title="Próximo semestre"
                >
                  <Icone nome="seta" className="size-3.5" />
                </button>
                <button onClick={() => remover(it.codigo, s.indice)} className="rounded p-1 hover:bg-fundo" aria-label={`Tirar ${it.codigo} do plano`} title="Tirar do plano">
                  <Icone nome="fechar" className="size-3.5" />
                </button>
              </div>
            </div>
          </li>
        ))}
        {s.itens.length === 0 && <li className="rounded-xl border border-dashed border-borda px-3 py-4 text-center text-xs text-texto-2">Arraste disciplinas para cá</li>}
      </ul>
      {escolhendo ? (
        <Seletor
          motor={motor}
          plano={plano}
          indice={s.indice}
          aoEscolher={(c) => {
            adicionar(c, s.indice)
            setEscolhendo(false)
          }}
          aoFechar={() => setEscolhendo(false)}
        />
      ) : (
        <div className="mt-3 flex items-center justify-between">
          <button onClick={() => setEscolhendo(true)} className="text-sm font-medium text-acento hover:underline">
            + Adicionar disciplina
          </button>
          {s.itens.length === 0 && s.indice === total - 1 && total > 1 && (
            <button onClick={() => removerSemestre(s.indice)} className="text-xs text-texto-2 hover:underline">
              Remover semestre
            </button>
          )}
        </div>
      )}
    </div>
  )
}

export function Planejador({ motor }: { motor: Motor }) {
  const { dados } = motor
  const [plano, salvar] = usePlano(dados)
  const av = useMemo(() => avaliarPlano(dados, plano), [dados, plano])

  const mudar = (fn: (s: string[][]) => void) => {
    const semestres = plano.semestres.map((s) => [...s])
    fn(semestres)
    salvar({ ...plano, semestres })
  }
  const mover = (codigo: string, de: number, para: number) =>
    mudar((s) => {
      if (de === para) return
      s[de] = s[de].filter((c) => c !== codigo)
      while (s.length <= para) s.push([])
      s[para].push(codigo)
    })
  const remover = (codigo: string, de: number) => mudar((s) => (s[de] = s[de].filter((c) => c !== codigo)))
  const adicionar = (codigo: string, em: number) => mudar((s) => s[em].push(codigo))
  const pendentes = av.final.todosCriterios('integralizada').filter((r) => !r.ok && r.criterio.min > 0)
  const nomeArea = (id: string) => dados.curriculo.areas.find((a) => a.id === id)?.nome ?? id
  const comErro = av.semestres.some((s) => s.alertas.some((a) => a.tipo === 'erro'))

  return (
    <div className="space-y-5">
      <Cartao>
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-sm text-texto-2">Formatura por este plano</p>
            {av.completo ? (
              <p className="mt-1 text-2xl font-semibold">
                {av.formatura}
                {comErro && <span className="ml-2 align-middle text-sm font-normal text-critico">(o plano tem problemas)</span>}
              </p>
            ) : (
              <p className="mt-1 text-2xl font-semibold">
                Incompleto <span className="text-base font-normal text-texto-2">· ainda faltam requisitos abaixo</span>
              </p>
            )}
            <p className="mt-1 text-sm text-texto-2">
              Arraste disciplinas entre semestres ou use as setas. A validação considera pré-requisitos e o limite de {fmt(dados.curriculo.haMax)} h/a (
              {dados.curriculo.aulasMax} aulas) por semestre.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2 text-sm text-texto-2">
              Carga na sugestão
              <select
                value={plano.limite}
                onChange={(e) => salvar({ ...plano, limite: Number(e.target.value) })}
                className="rounded-lg border border-borda bg-superficie px-2 py-1.5 text-sm text-texto"
              >
                {LIMITES.filter((l) => !dados.curriculo.haMax || l <= dados.curriculo.haMax).map((l) => (
                  <option key={l} value={l}>
                    {l} h/a ({l / 18} aulas)
                  </option>
                ))}
              </select>
            </label>
            <button
              onClick={() => {
                if (confirm('Refazer o plano com a sugestão automática? As mudanças atuais serão perdidas.')) salvar(sugerirPlano(dados, plano.limite))
              }}
              className="rounded-full bg-acento px-4 py-1.5 text-sm font-medium text-white hover:bg-acento-forte"
            >
              Refazer sugestão
            </button>
            <button onClick={() => mudar((s) => s.push([]))} className="rounded-full border border-borda px-4 py-1.5 text-sm hover:bg-fundo">
              + Semestre
            </button>
          </div>
        </div>
        {pendentes.length > 0 && (
          <div className="mt-4 rounded-xl bg-alerta-fundo px-4 py-3 text-sm">
            <p className="font-medium text-alerta-texto">Ao fim do plano ainda faltaria:</p>
            <ul className="mt-1 list-inside list-disc text-texto">
              {pendentes.map((r) => (
                <li key={r.criterio.id}>
                  {r.criterio.nome}: {r.resta > 0 && `${fmt(r.resta)} h/a`}
                  {r.areas && r.areas.restam > 0 && `${r.resta > 0 ? ', ' : ''}mais ${r.areas.restam} área(s)${r.areas.cobertas.length ? ` além de ${r.areas.cobertas.map(nomeArea).join(', ')}` : ''}`}
                </li>
              ))}
            </ul>
            <p className="mt-1 text-xs text-texto-2">Use “+ Adicionar disciplina” para incluir optativas (veja a aba Optativas para escolher por área).</p>
          </div>
        )}
      </Cartao>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {av.semestres.map((s) => (
          <ColunaSemestre
            key={s.indice}
            motor={motor}
            plano={plano}
            s={s}
            total={av.semestres.length}
            mover={mover}
            remover={remover}
            adicionar={adicionar}
            removerSemestre={(i) => mudar((x) => x.splice(i, 1))}
          />
        ))}
      </div>
      <p className="text-center text-xs text-texto-2">
        Choques de horário não são verificados. Cursando agora: {[...motor.estado.cursando].join(', ') || 'nada'}, considerado aprovado no plano.
      </p>
    </div>
  )
}
