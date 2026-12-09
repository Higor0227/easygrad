import { useState } from 'react'
import type { Motor } from '../core/engine'
import type { Disciplina } from '../core/types'
import { Barra, Cartao, ChipStatus, fmt, Icone, Legenda } from './comum'

const ehTopico = (d: Disciplina) => /t[óo]picos?\s+(especia|avan)/i.test(d.nome)

export function Optativas({ motor }: { motor: Motor }) {
  const [mostrarBloqueadas, setMostrarBloqueadas] = useState(false)
  const { dados } = motor
  // Critério com seleção de áreas sobre optativas (ex.: c2 = a1..6{4}#p2) e critério da optativa simples (p2).
  const critAreas = dados.criterios.find((c) => c.equacao.some((t) => t.areas && t.ref === 'p2'))
  const critOpt = dados.criterios.find((c) => c.id === 'p2')
  const areasCrit = new Set(critAreas?.equacao.find((t) => t.areas)?.areas ?? [])
  const rc = critAreas ? motor.criterio(critAreas.id, 'prevista') : null
  const cobertas = new Set(rc?.areas?.cobertas ?? [])
  const areas = motor.areas().filter((a) => a.disciplinas.length > 0)
  const feitasOpt = dados.disciplinas.filter((d) => d.etiquetas.includes('p2') && (motor.estado.concluidas.has(d.codigo) || motor.estado.cursando.has(d.codigo)))

  return (
    <div className="space-y-5">
      <Cartao>
        <div className="grid gap-6 md:grid-cols-2">
          {critOpt && (
            <div>
              <p className="text-sm text-texto-2">{critOpt.nome}</p>
              <p className="mt-1 text-2xl font-semibold">
                {fmt(motor.criterio('p2', 'integralizada').ajust)}{' '}
                <span className="text-base font-normal text-texto-2">
                  de {fmt(critOpt.min)}
                  {critOpt.max > critOpt.min ? ` a ${fmt(critOpt.max)}` : ''} h/a
                </span>
              </p>
              <div className="mt-2">
                <Barra feito={motor.criterio('p2', 'integralizada').ajust} previsto={motor.criterio('p2', 'prevista').ajust} meta={critOpt.min} rotulo={critOpt.nome} />
              </div>
              <div className="mt-2">
                <Legenda />
              </div>
            </div>
          )}
          {critAreas && rc?.areas && (
            <div>
              <p className="text-sm text-texto-2">{critAreas.nome}</p>
              <p className="mt-1 text-2xl font-semibold">
                {rc.areas.cobertas.length} <span className="text-base font-normal text-texto-2">de {rc.areas.exigidas} áreas</span>
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {dados.curriculo.areas
                  .filter((a) => areasCrit.has(a.id))
                  .map((a) => (
                    <span
                      key={a.id}
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs ${cobertas.has(a.id) ? 'bg-ok-fundo text-ok-texto' : 'bg-fundo text-texto-2 ring-1 ring-borda ring-inset'}`}
                    >
                      {cobertas.has(a.id) && <Icone nome="ok" className="size-3" />}
                      {a.nome}
                    </span>
                  ))}
              </div>
              <p className="mt-2 text-xs text-texto-2">
                Uma disciplina que pertence a várias áreas (ex.: Energia Elétrica e Sustentabilidade) conta para só uma delas.
              </p>
            </div>
          )}
        </div>
        {feitasOpt.length > 0 && (
          <p className="mt-4 border-t border-borda pt-3 text-sm text-texto-2">
            Suas optativas: {feitasOpt.map((d) => `${d.codigo} ${d.nome}${motor.estado.cursando.has(d.codigo) ? ' (cursando)' : ''}`).join(' · ')}
          </p>
        )}
      </Cartao>

      <div className="flex justify-end">
        <label className="flex items-center gap-2 text-sm text-texto-2">
          <input type="checkbox" checked={mostrarBloqueadas} onChange={(e) => setMostrarBloqueadas(e.target.checked)} className="accent-acento" />
          Mostrar também as bloqueadas
        </label>
      </div>

      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {areas.map(({ area, disciplinas, integralizada, prevista }) => {
          const regulares = disciplinas.filter((d) => !ehTopico(d))
          const topicos = disciplinas.filter(ehTopico)
          const visiveis = regulares
            .filter((d) => mostrarBloqueadas || motor.status(d.codigo) !== 'bloqueada')
            .sort((a, b) => peso(motor.status(a.codigo)) - peso(motor.status(b.codigo)))
          const bloqueadas = regulares.filter((d) => motor.status(d.codigo) === 'bloqueada').length
          return (
            <Cartao key={area.id}>
              <div className="flex items-start justify-between gap-3">
                <h2 className="font-semibold">{area.nome}</h2>
                {cobertas.has(area.id) ? (
                  <span className="flex items-center gap-1 text-xs whitespace-nowrap text-ok-texto">
                    <Icone nome="ok" className="size-3.5" /> Área coberta
                  </span>
                ) : (
                  <span className="text-xs whitespace-nowrap text-texto-2">
                    {fmt(integralizada)}
                    {prevista > integralizada ? ` (+${fmt(prevista - integralizada)})` : ''} h/a
                  </span>
                )}
              </div>
              <ul className="mt-3 divide-y divide-borda">
                {visiveis.map((d) => (
                  <li key={d.codigo} className="flex items-start justify-between gap-3 py-2">
                    <span className="min-w-0 text-sm">
                      <span className="font-mono text-xs text-texto-2">{d.codigo}</span> {d.nome}
                      <span className="ml-1 text-xs whitespace-nowrap text-texto-3">{d.ch} h/a</span>
                      {motor.status(d.codigo) === 'bloqueada' && (
                        <span className="block text-xs text-texto-2">Precisa de: {motor.faltando(d.prereq).join(', ')}</span>
                      )}
                    </span>
                    <ChipStatus status={motor.status(d.codigo)} compacto />
                  </li>
                ))}
                {visiveis.length === 0 && <li className="py-2 text-sm text-texto-2">Nenhuma liberada ainda.</li>}
              </ul>
              <p className="mt-2 text-xs text-texto-2">
                {!mostrarBloqueadas && bloqueadas > 0 && `${bloqueadas} bloqueadas ocultas. `}
                {topicos.length > 0 && `${topicos.length} tópicos especiais/avançados (só quando ofertados).`}
              </p>
            </Cartao>
          )
        })}
      </div>
    </div>
  )
}

const peso = (s: string) => ({ aprovada: 0, validada: 0, cursando: 1, liberada: 2, bloqueada: 3 })[s] ?? 4
