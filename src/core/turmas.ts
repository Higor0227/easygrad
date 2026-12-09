// Oferta de turmas (dados coletados do CAGR) e montagem de grade.

/** Turma como publicada em public/turmas/<semestre>/<campus>.json. */
export interface Turma {
  /** Código da turma, ex.: "05202". */
  id: string
  ch: number
  vagas: number
  ocupadas: number
  especiais: number
  /** 0 quando o CAGR mostra "LOTADA". */
  saldo: number
  pedidosSemVaga: number
  /** Formato UFSC: "2.1010-2 / CTC-CTC107". */
  horarios: string[]
  professores: string[]
  /** Curso ofertante (id do CAGR). */
  curso: number
  /** "Cancelada", "Reservada Curso"... ou null. */
  status: string | null
}

export interface DisciplinaOfertada {
  nome: string
  turmas: Turma[]
}

export interface OfertaCampus {
  semestre: string
  campus: string
  atualizadoEm: string
  cursos: Record<string, string>
  disciplinas: Record<string, DisciplinaOfertada>
}

export interface IndiceOferta {
  atualizadoEm: string
  semestres: { semestre: string; campi: string[] }[]
}

export const CAMPI: Record<string, string> = {
  FLO: 'Florianópolis',
  JOI: 'Joinville',
  CBS: 'Curitibanos',
  ARA: 'Araranguá',
  BLN: 'Blumenau',
}

/** Início de cada aula na UFSC (50 min cada). */
export const INICIOS = ['0730', '0820', '0910', '1010', '1100', '1330', '1420', '1510', '1620', '1710', '1830', '1920', '2020', '2110']
export const DIAS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']

export interface Aula {
  /** 0 = segunda … 5 = sábado. */
  dia: number
  /** Índice em INICIOS. */
  slot: number
  sala: string
}

export interface Bloco {
  dia: number
  inicio: string
  aulas: number
  sala: string
}

const RE_HORARIO = /^([2-7])\.(\d{4})-(\d+)\s*\/\s*(.*)$/

export function lerHorario(h: string): Bloco | null {
  const m = RE_HORARIO.exec(h.trim())
  if (!m) return null
  return { dia: Number(m[1]) - 2, inicio: m[2], aulas: Number(m[3]), sala: m[4].trim() }
}

/** Aulas (dia × slot) ocupadas por uma turma. */
export function aulasDa(t: Turma): Aula[] {
  const r: Aula[] = []
  for (const h of t.horarios) {
    const b = lerHorario(h)
    if (!b) continue
    const i = INICIOS.indexOf(b.inicio)
    if (i < 0) continue
    for (let k = 0; k < b.aulas && i + k < INICIOS.length; k++) r.push({ dia: b.dia, slot: i + k, sala: b.sala })
  }
  return r
}

export const fmtHora = (hhmm: string) => `${hhmm.slice(0, 2)}:${hhmm.slice(2)}`

/** "Seg 10:10 (2 aulas) · CTC-CTC107" */
export function descreverHorario(h: string): string {
  const b = lerHorario(h)
  if (!b) return h
  return `${DIAS[b.dia]} ${fmtHora(b.inicio)} (${b.aulas} ${b.aulas === 1 ? 'aula' : 'aulas'})${b.sala ? ` · ${b.sala}` : ''}`
}

/** Aulas semanais de uma turma (quantidade de horários). */
export const aulasSemanais = (t: Turma) => aulasDa(t).length

export function choque(a: Turma, b: Turma): boolean {
  const ocup = new Set(aulasDa(a).map((x) => `${x.dia}.${x.slot}`))
  return aulasDa(b).some((x) => ocup.has(`${x.dia}.${x.slot}`))
}

export interface Escolha {
  codigo: string
  /** Turmas aceitas; vazio = qualquer turma que passe nos filtros. */
  turmas: string[]
}

export interface FiltroTurmas {
  soComVaga: boolean
  soDoCurso: number | null
}

/** Turmas candidatas de uma disciplina, conforme a escolha e os filtros. */
export function candidatas(oferta: OfertaCampus, e: Escolha, f: FiltroTurmas): Turma[] {
  const d = oferta.disciplinas[e.codigo]
  if (!d) return []
  if (e.turmas.length) return d.turmas.filter((t) => e.turmas.includes(t.id))
  return d.turmas.filter(
    (t) =>
      !/cancelad/i.test(t.status ?? '') &&
      t.horarios.length > 0 &&
      (!f.soComVaga || t.saldo > 0) &&
      (f.soDoCurso == null || t.curso === f.soDoCurso),
  )
}

/**
 * Todas as combinações sem choque (uma turma por disciplina), até `limite`.
 * Busca em profundidade com poda: para ao encontrar choque.
 */
export function combinacoes(listas: Turma[][], limite = 2000): Turma[][] {
  const r: Turma[][] = []
  const ocupado = new Map<string, number>()
  // Disciplinas com menos opções primeiro: poda mais cedo.
  const ordem = listas.map((_, i) => i).sort((a, b) => listas[a].length - listas[b].length)
  const escolhidas: Turma[] = Array.from({ length: listas.length })
  const passo = (k: number) => {
    if (r.length >= limite) return
    if (k === ordem.length) {
      r.push([...escolhidas])
      return
    }
    for (const t of listas[ordem[k]]) {
      const aulas = aulasDa(t).map((a) => `${a.dia}.${a.slot}`)
      if (aulas.some((a) => ocupado.has(a))) continue
      aulas.forEach((a) => ocupado.set(a, k))
      escolhidas[ordem[k]] = t
      passo(k + 1)
      aulas.forEach((a) => ocupado.delete(a))
    }
  }
  if (listas.length > 0 && listas.every((l) => l.length > 0)) passo(0)
  return r
}

/** Pares de disciplinas que nunca cabem juntas (para explicar quando não há combinação). */
export function paresIncompativeis(codigos: string[], listas: Turma[][]): [string, string][] {
  const r: [string, string][] = []
  for (let i = 0; i < listas.length; i++)
    for (let j = i + 1; j < listas.length; j++)
      if (listas[i].length && listas[j].length && listas[i].every((a) => listas[j].every((b) => choque(a, b)))) r.push([codigos[i], codigos[j]])
  return r
}

/** Dias com aula e "janelas" (aulas vagas entre duas aulas no mesmo turno). */
export function custoGrade(ts: Turma[]): { dias: number; janelas: number } {
  const porDia = new Map<number, number[]>()
  for (const t of ts) for (const a of aulasDa(t)) porDia.set(a.dia, [...(porDia.get(a.dia) ?? []), a.slot])
  let janelas = 0
  const turno = (s: number) => (s < 5 ? 0 : s < 10 ? 1 : 2)
  for (const slots of porDia.values()) {
    slots.sort((a, b) => a - b)
    for (let i = 1; i < slots.length; i++) if (turno(slots[i]) === turno(slots[i - 1])) janelas += slots[i] - slots[i - 1] - 1
  }
  return { dias: porDia.size, janelas }
}

/** "20271" → "2027-1" */
export const semestreLegivel = (s: string) => (/^\d{5}$/.test(s) ? `${s.slice(0, 4)}-${s.slice(4)}` : s)
