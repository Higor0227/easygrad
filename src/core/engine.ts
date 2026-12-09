import { codigosDe } from './expr'
import type { Criterio, DadosSisacad, Disciplina, Expr, Termo } from './types'

/**
 * integralizada: só o que já consta no histórico (aprovada/validada).
 * prevista: também conta o que está cursando.
 * comAtv: prevista + carga máxima de atividades complementares.
 */
export type Modo = 'integralizada' | 'prevista' | 'comAtv'

export interface Estado {
  concluidas: Set<string>
  cursando: Set<string>
}

export interface ResultadoCriterio {
  criterio: Criterio
  calc: number
  ajust: number
  resta: number
  /** Áreas distintas cobertas / exigidas (só quando a equação tem "{n}"). */
  areas?: { cobertas: string[]; exigidas: number; restam: number }
  ok: boolean
  /** Disciplinas que contaram. */
  disciplinas: string[]
}

export type StatusDisciplina = 'aprovada' | 'validada' | 'cursando' | 'liberada' | 'bloqueada'

export function estadoInicial(d: DadosSisacad): Estado {
  const concluidas = new Set<string>()
  const cursando = new Set<string>()
  for (const disc of d.disciplinas) {
    if (disc.situacao === 'aprovada' || disc.situacao === 'validada') concluidas.add(disc.codigo)
    else if (disc.situacao === 'cursando') cursando.add(disc.codigo)
  }
  for (const ex of d.extracurriculares) concluidas.add(ex.codigo)
  return { concluidas, cursando }
}

/** "2026-2" + 1 → "2027-1". */
export function somarPeriodo(periodo: string, n: number): string {
  const m = /^(\d{4})-(\d)$/.exec(periodo)
  if (!m) return periodo
  const idx = Number(m[1]) * 2 + (Number(m[2]) - 1) + n
  return `${Math.floor(idx / 2)}-${(idx % 2) + 1}`
}

/** Maior número de áreas distintas atribuíveis (emparelhamento disciplina → área). */
function areasDistintas(discs: Disciplina[], permitidas: Set<string>): string[] {
  const dono = new Map<string, number>()
  const tentar = (i: number, visit: Set<string>): boolean => {
    for (const a of discs[i].areas) {
      if (!permitidas.has(a) || visit.has(a)) continue
      visit.add(a)
      const atual = dono.get(a)
      if (atual === undefined || tentar(atual, visit)) {
        dono.set(a, i)
        return true
      }
    }
    return false
  }
  discs.forEach((_, i) => tentar(i, new Set()))
  return [...dono.keys()].sort()
}

export class Motor {
  readonly porCodigo: Map<string, Disciplina>
  private readonly criterios: Map<string, Criterio>
  private cache = new Map<string, ResultadoCriterio>()
  /** Etiqueta de atividades complementares (p4 na UFSC). */
  private readonly etiquetaAtvComp: string | null

  readonly dados: DadosSisacad
  readonly estado: Estado

  constructor(dados: DadosSisacad, estado: Estado = estadoInicial(dados)) {
    this.dados = dados
    this.estado = estado
    this.porCodigo = new Map(dados.disciplinas.map((d) => [d.codigo, d]))
    this.criterios = new Map(dados.criterios.map((c) => [c.id, c]))
    this.etiquetaAtvComp =
      dados.curriculo.etiquetas.find((e) => /atividades? complementar/i.test(e.nome))?.id ??
      dados.criterios.find((c) => /atividades? complementar/i.test(c.nome) && c.equacao.length === 1)?.id ??
      null
  }

  conta(codigo: string, modo: Modo): boolean {
    return this.estado.concluidas.has(codigo) || (modo !== 'integralizada' && this.estado.cursando.has(codigo))
  }

  /** Disciplinas com a etiqueta, que contam no modo, opcionalmente filtradas por área. */
  private disciplinasDaEtiqueta(tag: string, modo: Modo, areas?: Set<string>): Disciplina[] {
    return this.dados.disciplinas.filter(
      (d) =>
        d.etiquetas.includes(tag) &&
        this.conta(d.codigo, modo) &&
        (!areas || d.areas.some((a) => areas.has(a))),
    )
  }

  private horasEtiqueta(tag: string, modo: Modo, areas?: Set<string>): { horas: number; codigos: string[]; discs: Disciplina[] } {
    if (modo === 'comAtv' && tag === this.etiquetaAtvComp && !areas) {
      const c = this.criterios.get(tag)
      if (c && c.max > 0) return { horas: c.max, codigos: [], discs: [] }
    }
    const discs = this.disciplinasDaEtiqueta(tag, modo, areas)
    let horas = discs.reduce((s, d) => s + d.ch, 0)
    const codigos = discs.map((d) => d.codigo)
    if (!areas) {
      for (const ex of this.dados.extracurriculares) {
        if (ex.criterio === tag && this.estado.concluidas.has(ex.codigo)) {
          horas += ex.ch
          codigos.push(ex.codigo)
        }
      }
    }
    return { horas, codigos, discs }
  }

  private valorTermo(t: Termo, dono: Criterio, modo: Modo, acc: ResultadoCriterio) {
    if (t.areas) {
      const permitidas = new Set(t.areas)
      const { horas, codigos, discs } = this.horasEtiqueta(t.ref, modo, permitidas)
      acc.disciplinas.push(...codigos)
      if (t.minAreas) {
        const cobertas = areasDistintas(discs, permitidas)
        acc.areas = { cobertas, exigidas: t.minAreas, restam: Math.max(0, t.minAreas - cobertas.length) }
      }
      return horas
    }
    const outro = this.criterios.get(t.ref)
    if (outro && outro.id !== dono.id) {
      const r = this.criterio(outro.id, modo)
      acc.disciplinas.push(...r.disciplinas)
      return r.ajust
    }
    const { horas, codigos } = this.horasEtiqueta(t.ref, modo)
    acc.disciplinas.push(...codigos)
    return horas
  }

  criterio(id: string, modo: Modo): ResultadoCriterio {
    const chave = `${id}|${modo}`
    const hit = this.cache.get(chave)
    if (hit) return hit
    const c = this.criterios.get(id)
    if (!c) throw new Error(`Critério desconhecido: ${id}`)
    const r: ResultadoCriterio = { criterio: c, calc: 0, ajust: 0, resta: 0, ok: false, disciplinas: [] }
    r.calc = c.equacao.reduce((s, t) => s + this.valorTermo(t, c, modo, r), 0)
    r.ajust = c.max > 0 ? Math.min(r.calc, c.max) : r.calc
    r.resta = Math.max(0, c.min - r.ajust)
    r.ok = r.resta === 0 && (!r.areas || r.areas.restam === 0)
    r.disciplinas = [...new Set(r.disciplinas)]
    this.cache.set(chave, r)
    return r
  }

  todosCriterios(modo: Modo): ResultadoCriterio[] {
    return this.dados.criterios.map((c) => this.criterio(c.id, modo))
  }

  /** Carga total que conta para a integralização. */
  total(modo: Modo) {
    const feito = this.dados.criterios
      .filter((c) => c.participaTotal)
      .reduce((s, c) => s + this.criterio(c.id, modo).ajust, 0)
    const meta = this.dados.curriculo.chTotal || this.dados.criterios.filter((c) => c.participaTotal).reduce((s, c) => s + c.min, 0)
    return { feito, meta, resta: Math.max(0, meta - feito) }
  }

  /** Valor usado em pré-requisitos do tipo "p1>=700" / "c5>=72" (sempre o integralizado). */
  valorReferencia(ref: string, modo: Modo = 'integralizada'): number {
    if (this.criterios.has(ref)) return this.criterio(ref, modo).ajust
    return this.horasEtiqueta(ref, modo).horas
  }

  satisfaz(expr: Expr | null, modo: Modo = 'integralizada'): boolean {
    if (!expr) return true
    switch (expr.tipo) {
      case 'disc':
        return this.conta(expr.codigo, modo)
      case 'carga':
        return this.valorReferencia(expr.ref, modo) >= expr.min
      case 'e':
        return expr.itens.every((x) => this.satisfaz(x, modo))
      case 'ou':
        return expr.itens.some((x) => this.satisfaz(x, modo))
    }
  }

  /** Itens que ainda faltam numa expressão (para explicar por que está bloqueada). */
  faltando(expr: Expr | null, modo: Modo = 'integralizada'): string[] {
    if (!expr || this.satisfaz(expr, modo)) return []
    switch (expr.tipo) {
      case 'disc':
        return [expr.codigo]
      case 'carga':
        return [`${expr.ref}>=${expr.min}`]
      case 'e':
        return expr.itens.flatMap((x) => this.faltando(x, modo))
      case 'ou': {
        // Mostra a alternativa mais próxima de ser cumprida.
        const opcoes = expr.itens.map((x) => this.faltando(x, modo))
        return opcoes.sort((a, b) => a.length - b.length)[0] ?? []
      }
    }
  }

  status(codigo: string): StatusDisciplina {
    const d = this.porCodigo.get(codigo)
    if (this.estado.concluidas.has(codigo)) return d?.situacao === 'validada' ? 'validada' : 'aprovada'
    if (this.estado.cursando.has(codigo)) return 'cursando'
    if (!d) return 'bloqueada'
    return this.satisfaz(d.prereq) ? 'liberada' : 'bloqueada'
  }

  /** Disciplinas da matriz (com fase), ou seja, obrigatórias. */
  obrigatorias(): Disciplina[] {
    return this.dados.disciplinas.filter((d) => d.fase !== null)
  }

  /** Quem tem este código como pré-requisito. */
  dependentes(codigo: string): Disciplina[] {
    return this.dados.disciplinas.filter((d) => codigosDe(d.prereq).includes(codigo))
  }

  /**
   * Semestre mais cedo (a partir do próximo = 1) em que cada obrigatória pendente pode ser cursada,
   * seguindo só a cadeia de pré-requisitos entre disciplinas.
   */
  niveis(): Map<string, number> {
    const memo = new Map<string, number>()
    const nivelExpr = (e: Expr | null, pilha: Set<string>): number => {
      if (!e) return 0
      switch (e.tipo) {
        case 'disc':
          return nivelCod(e.codigo, pilha)
        case 'carga':
          return 0
        case 'e':
          return Math.max(0, ...e.itens.map((x) => nivelExpr(x, pilha)))
        case 'ou':
          return Math.min(...e.itens.map((x) => nivelExpr(x, pilha)))
      }
    }
    const nivelCod = (cod: string, pilha: Set<string>): number => {
      if (this.estado.concluidas.has(cod) || this.estado.cursando.has(cod)) return 0
      const d = this.porCodigo.get(cod)
      if (!d) return 1
      const m = memo.get(cod)
      if (m !== undefined) return m
      if (pilha.has(cod)) return 1
      pilha.add(cod)
      const n = 1 + nivelExpr(d.prereq, pilha)
      pilha.delete(cod)
      memo.set(cod, n)
      return n
    }
    for (const d of this.obrigatorias()) nivelCod(d.codigo, new Set())
    return memo
  }

  /** Comprimento da cadeia de obrigatórias pendentes que depende de cada disciplina (inclui ela). */
  cadeias(): Map<string, number> {
    const pend = this.obrigatorias().filter((d) => !this.estado.concluidas.has(d.codigo))
    const memo = new Map<string, number>()
    const cad = (cod: string, pilha: Set<string>): number => {
      const m = memo.get(cod)
      if (m !== undefined) return m
      if (pilha.has(cod)) return 1
      pilha.add(cod)
      const filhos = pend.filter((d) => d.codigo !== cod && codigosDe(d.prereq).includes(cod) && !this.estado.cursando.has(d.codigo))
      const n = 1 + Math.max(0, ...filhos.map((f) => cad(f.codigo, pilha)))
      pilha.delete(cod)
      memo.set(cod, n)
      return n
    }
    for (const d of pend) cad(d.codigo, new Set())
    return memo
  }

  /** Caminho crítico: a cadeia mais longa de obrigatórias pendentes (do que está cursando até o fim). */
  caminhoCritico(): Disciplina[] {
    const niveis = this.niveis()
    let fim: string | null = null
    for (const [cod, n] of niveis) if (fim === null || n > (niveis.get(fim) ?? 0)) fim = cod
    if (!fim) return []
    const caminho: Disciplina[] = []
    let atual: string | null = fim
    while (atual) {
      const d = this.porCodigo.get(atual)
      if (!d) break
      caminho.unshift(d)
      const nAtual = niveis.get(atual) ?? 0
      // Próximo: pré-requisito pendente/cursando com nível imediatamente anterior.
      const ant: string | undefined = codigosDe(d.prereq).find((c) => {
        if (this.estado.concluidas.has(c)) return false
        if (this.estado.cursando.has(c)) return nAtual === 1
        return niveis.get(c) === nAtual - 1
      })
      atual = ant && !caminho.some((x) => x.codigo === ant) ? ant : null
    }
    return caminho
  }

  /**
   * Estimativa de formatura: o mais cedo possível (carga máxima por semestre) e no ritmo médio.
   * Conta a partir do semestre seguinte ao corrente, supondo aprovação no que está cursando.
   */
  previsao() {
    const porCadeia = Math.max(0, ...this.niveis().values())
    const resta = this.total('prevista').resta
    const { haMax, haMedia } = this.dados.curriculo
    const porCarga = Math.ceil(resta / (haMax || 486))
    const porCargaMedia = Math.ceil(resta / (haMedia || 396))
    const minimo = Math.max(porCadeia, porCarga, resta > 0 ? 1 : 0)
    const medio = Math.max(porCadeia, porCargaMedia, resta > 0 ? 1 : 0)
    const base = this.dados.aluno.periodoCorrente
    const somar = (n: number) => (base ? somarPeriodo(base, n) : null)
    return {
      resta,
      porCadeia,
      porCarga,
      limitante: porCarga > porCadeia ? ('carga' as const) : ('cadeia' as const),
      minimo: { semestres: minimo, periodo: somar(minimo) },
      medio: { semestres: medio, periodo: somar(medio) },
      ultimoPeriodoPermitido:
        this.dados.aluno.periodosRestantes != null ? somar(this.dados.aluno.periodosRestantes - 1) : null,
    }
  }

  /** Optativas por área (carga feita e prevista). */
  areas(tagOptativa = 'p2') {
    return this.dados.curriculo.areas.map((a) => {
      const discs = this.dados.disciplinas.filter((d) => d.etiquetas.includes(tagOptativa) && d.areas.includes(a.id))
      const soma = (modo: Modo) => discs.filter((d) => this.conta(d.codigo, modo)).reduce((s, d) => s + d.ch, 0)
      return {
        area: a,
        disciplinas: discs,
        integralizada: soma('integralizada'),
        prevista: soma('prevista'),
        liberadas: discs.filter((d) => this.status(d.codigo) === 'liberada'),
      }
    })
  }
}
