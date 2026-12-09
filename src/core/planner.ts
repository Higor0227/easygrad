import { Motor, somarPeriodo, type Estado } from './engine'
import type { DadosSisacad, Disciplina } from './types'

/** Plano: lista de semestres futuros (índice 0 = semestre seguinte ao corrente), cada um com códigos. */
export interface Plano {
  semestres: string[][]
  /** Limite de horas-aula por semestre usado na sugestão automática. */
  limite: number
}

export interface ItemAvaliado {
  codigo: string
  disciplina: Disciplina | undefined
  ok: boolean
  faltando: string[]
  /** Já concluída ou repetida em outro semestre do plano. */
  duplicada: boolean
}

export interface SemestreAvaliado {
  indice: number
  periodo: string
  ch: number
  itens: ItemAvaliado[]
  alertas: { tipo: 'erro' | 'aviso'; texto: string }[]
}

export interface AvaliacaoPlano {
  semestres: SemestreAvaliado[]
  /** Motor com tudo do plano dado como concluído. */
  final: Motor
  completo: boolean
  formatura: string | null
}

function periodoDe(dados: DadosSisacad, i: number) {
  return dados.aluno.periodoCorrente ? somarPeriodo(dados.aluno.periodoCorrente, i + 1) : `Semestre ${i + 1}`
}

/** Estado no início do semestre i do plano: histórico + cursando atual + semestres anteriores do plano. */
function estadoAntes(base: Estado, plano: string[][], i: number): Estado {
  const concluidas = new Set([...base.concluidas, ...base.cursando])
  for (let k = 0; k < i; k++) plano[k].forEach((c) => concluidas.add(c))
  return { concluidas, cursando: new Set() }
}

export function avaliarPlano(dados: DadosSisacad, plano: Plano): AvaliacaoPlano {
  const base = new Motor(dados).estado
  const vistos = new Set([...base.concluidas, ...base.cursando])
  const { haMax, haMin } = dados.curriculo
  const semestres = plano.semestres.map((codigos, i): SemestreAvaliado => {
    const motor = new Motor(dados, estadoAntes(base, plano.semestres, i))
    const comEste = new Motor(dados, {
      concluidas: new Set([...motor.estado.concluidas, ...codigos]),
      cursando: new Set(),
    })
    const itens = codigos.map((codigo): ItemAvaliado => {
      const d = motor.porCodigo.get(codigo)
      const duplicada = vistos.has(codigo)
      vistos.add(codigo)
      const faltaPre = d ? motor.faltando(d.prereq) : []
      const faltaCo = d ? comEste.faltando(d.coreq) : []
      const faltando = [...faltaPre, ...faltaCo]
      return { codigo, disciplina: d, ok: !duplicada && faltando.length === 0, faltando, duplicada }
    })
    const ch = itens.reduce((s, it) => s + (it.disciplina?.ch ?? 0), 0)
    const alertas: SemestreAvaliado['alertas'] = []
    if (haMax && ch > haMax) alertas.push({ tipo: 'erro', texto: `Passa do máximo de ${haMax} h/a por semestre.` })
    else if (haMin && ch > 0 && ch < haMin) alertas.push({ tipo: 'aviso', texto: `Abaixo do mínimo de ${haMin} h/a por semestre.` })
    const bloqueadas = itens.filter((it) => !it.ok && !it.duplicada).length
    if (bloqueadas) alertas.push({ tipo: 'erro', texto: `${bloqueadas} sem pré-requisito cumprido até aqui.` })
    return { indice: i, periodo: periodoDe(dados, i), ch, itens, alertas }
  })

  const final = new Motor(dados, estadoAntes(base, plano.semestres, plano.semestres.length))
  const completo = dados.criterios.every((c) => final.criterio(c.id, 'integralizada').ok)
  let ultimo = -1
  plano.semestres.forEach((s, i) => s.length > 0 && (ultimo = i))
  return {
    semestres,
    final,
    completo,
    formatura: completo ? (ultimo >= 0 ? periodoDe(dados, ultimo) : dados.aluno.periodoCorrente || null) : null,
  }
}

/**
 * Sugestão automática: encaixa as obrigatórias pendentes (e o estágio, se for o caso)
 * semestre a semestre, respeitando pré-requisitos e o limite de carga,
 * priorizando o que destrava as cadeias mais longas.
 */
export function sugerirPlano(dados: DadosSisacad, limite: number): Plano {
  const motor = new Motor(dados)
  const cadeias = motor.cadeias()
  const feitos = new Set([...motor.estado.concluidas, ...motor.estado.cursando])
  const pendentes = new Set(motor.obrigatorias().filter((d) => !feitos.has(d.codigo)).map((d) => d.codigo))

  // Critérios de uma etiqueta só e fora da matriz (estágio, projetos): escolhe disciplinas que cubram a falta,
  // preferindo áreas em que o aluno já tem disciplinas (ex.: Projeto Nível II na área do Nível I).
  // Optativas (p2) ficam por conta do aluno.
  const areasDoAluno = new Set(dados.disciplinas.filter((d) => feitos.has(d.codigo)).flatMap((d) => d.areas))
  for (const r of motor.todosCriterios('prevista')) {
    const c = r.criterio
    if (r.ok || c.min === 0 || c.equacao.length !== 1 || c.equacao[0].areas || c.id === 'p2') continue
    const tag = c.equacao[0].ref
    const ops = dados.disciplinas
      .filter((d) => d.etiquetas.includes(tag) && d.fase === null && d.ch > 0 && !feitos.has(d.codigo) && !pendentes.has(d.codigo))
      .sort(
        (a, b) =>
          Number(b.areas.some((x) => areasDoAluno.has(x))) - Number(a.areas.some((x) => areasDoAluno.has(x))) ||
          b.ch - a.ch ||
          a.codigo.localeCompare(b.codigo),
      )
    let falta = r.resta
    for (const d of ops) {
      if (falta <= 0) break
      if (d.ch <= falta || ops.every((o) => o.ch > falta)) {
        pendentes.add(d.codigo)
        falta -= d.ch
      }
    }
  }

  const prioridade = (c: string) => [-(cadeias.get(c) ?? 1), motor.porCodigo.get(c)?.fase ?? 99, -(motor.porCodigo.get(c)?.ch ?? 0)] as const
  const ordenar = (a: string, b: string) => {
    const pa = prioridade(a)
    const pb = prioridade(b)
    return pa[0] - pb[0] || pa[1] - pb[1] || pa[2] - pb[2] || a.localeCompare(b)
  }

  const semestres: string[][] = []
  const restantes = [...pendentes]
  for (let i = 0; i < 24 && restantes.length > 0; i++) {
    const m = new Motor(dados, estadoAntes(motor.estado, semestres, i))
    const disponiveis = restantes.filter((c) => m.satisfaz(m.porCodigo.get(c)?.prereq ?? null)).sort(ordenar)
    const sem: string[] = []
    let ch = 0
    for (const c of disponiveis) {
      const h = m.porCodigo.get(c)?.ch ?? 0
      if (ch + h <= limite || sem.length === 0) {
        sem.push(c)
        ch += h
      }
    }
    semestres.push(sem)
    for (const c of sem) restantes.splice(restantes.indexOf(c), 1)
    // Evita laço infinito quando algo nunca fica liberado.
    if (sem.length === 0 && semestres.slice(-3).every((s) => s.length === 0)) break
  }
  while (semestres.length > 0 && semestres[semestres.length - 1].length === 0) semestres.pop()
  if (semestres.length === 0) semestres.push([])
  return { semestres, limite }
}

/** Motor com o estado no início do semestre i do plano (para saber o que estará liberado). */
export function motorNoSemestre(dados: DadosSisacad, plano: Plano, i: number): Motor {
  return new Motor(dados, estadoAntes(new Motor(dados).estado, plano.semestres, i))
}
