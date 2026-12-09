// Modelo de dados genérico, independente de curso.
// Tudo vem da página "Controle Curricular" do SisAcad (UFSC).

export type Situacao = 'aprovada' | 'validada' | 'cursando' | 'pendente'

/** Expressão de pré-requisito: "EEL7055 e LLV7801 e c5>=72", "(FSC5114) ou (FSC5002 e FSC5122)". */
export type Expr =
  | { tipo: 'disc'; codigo: string }
  | { tipo: 'carga'; ref: string; min: number }
  | { tipo: 'e'; itens: Expr[] }
  | { tipo: 'ou'; itens: Expr[] }

/** Equação de critério: "p1", "p2+c1", "a1,2,3,4,5,6{4}#p2". */
export interface Termo {
  ref: string
  /** Restringe às disciplinas destas áreas (ex.: a1..a6). */
  areas?: string[]
  /** Nº mínimo de áreas distintas (o "{4}"). */
  minAreas?: number
}
export type Equacao = Termo[]

export interface Disciplina {
  codigo: string
  nome: string
  ch: number
  chPcc: number
  equivalencias: string[]
  prereqTexto: string
  prereq: Expr | null
  coreqTexto: string
  coreq: Expr | null
  /** "ok"/"não" conforme o próprio SisAcad (null se sem pré-requisito). */
  prereqOkSisacad: boolean | null
  areas: string[]
  etiquetas: string[]
  /** Fase sugerida (null para "Outras disciplinas"). */
  fase: number | null
  situacao: Situacao
  /** Período da aprovação/validação/matrícula, ex.: "2026-2". */
  periodo: string | null
  observacao: string
}

export interface ValoresCH {
  calc: number | null
  ajust: number | null
  resta: number | null
}

export interface Criterio {
  id: string
  nome: string
  equacaoTexto: string
  equacao: Equacao
  min: number
  /** 0 = sem máximo. */
  max: number
  participaTotal: boolean
  participaIpc: boolean
  /** Valores exibidos pelo SisAcad, usados para conferência. */
  sisacad?: {
    integralizada: ValoresCH
    prevista: ValoresCH
    comAtv: ValoresCH
    hoje: string[]
    prevista_situacao: string[]
  }
}

export interface Rotulo {
  id: string
  nome: string
}

export interface Curriculo {
  curso: string
  versao: string
  chTotal: number
  chEfetiva: number
  periodosMin: number
  periodosEsperado: number
  periodosMax: number
  aulasMin: number
  aulasMedia: number
  aulasMax: number
  /** Horas-aula por período (aulas semanais × 18). */
  haMin: number
  haMedia: number
  haMax: number
  areas: Rotulo[]
  etiquetas: Rotulo[]
}

export interface Aluno {
  matricula: string
  nome: string
  curso: string
  situacao: string
  ingresso: string
  periodoCorrente: string
  iaa: number | null
  ipc: number | null
  periodosCursados: number | null
  periodosMax: number | null
  periodosRestantes: number | null
  previsaoFormatura: string | null
  aprovacoes: number | null
  reprovacoes: number | null
  /** Todos os campos da tabela "Aluno", como texto. */
  campos: Record<string, string>
}

export interface Extracurricular {
  codigo: string
  nome: string
  ch: number
  periodo: string | null
  criterio: string | null
}

export interface SugestaoPeriodo {
  ordem: number
  disciplinas: { codigo: string; nome: string; ch: number; fase: number | null; niveis: number | null }[]
}

export interface DadosSisacad {
  aluno: Aluno
  curriculo: Curriculo
  criterios: Criterio[]
  disciplinas: Disciplina[]
  extracurriculares: Extracurricular[]
  sugestao: SugestaoPeriodo[]
  importadoEm: string
}
