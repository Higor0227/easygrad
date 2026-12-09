// Histórico escolar do CAGR (PDF "Histórico Síntese de Graduação").
// Só as linhas de semestres e disciplinas são lidas; dados pessoais (CPF, RG, nascimento...) são ignorados.

export type SituacaoHistorico = 'aprovada' | 'reprovada' | 'reprovada-fi' | 'validada' | 'outra'

export interface DisciplinaHistorico {
  codigo: string
  nome: string
  notaTexto: string
  nota: number | null
  ch: number
  frequencia: string
  tipo: string
  situacao: SituacaoHistorico
}

export interface SemestreHistorico {
  periodo: string
  disciplinas: DisciplinaHistorico[]
  ia: number | null
  iaa: number | null
  iap: number | null
  haTotal: number | null
  haAprovadas: number | null
}

export interface Historico {
  semestres: SemestreHistorico[]
  provavelFormatura: string | null
  importadoEm: string
}

export interface ItemTexto {
  x: number
  y: number
  texto: string
}

const num = (s: string | undefined) => (s == null ? null : Number(s.replace(',', '.')))

/** Agrupa itens de texto em linhas, coluna por coluna (o histórico é diagramado em duas colunas). */
export function itensParaLinhas(paginas: { largura: number; itens: ItemTexto[] }[]): string[] {
  const linhas: string[] = []
  for (const { largura, itens } of paginas) {
    const meio = largura / 2
    for (const col of [0, 1]) {
      const daColuna = itens.filter((it) => it.texto.trim() && (col === 0 ? it.x < meio : it.x >= meio))
      daColuna.sort((a, b) => b.y - a.y || a.x - b.x)
      let atual: ItemTexto[] = []
      const fechar = () => {
        if (atual.length) linhas.push(atual.sort((a, b) => a.x - b.x).map((i) => i.texto.trim()).join(' '))
        atual = []
      }
      for (const it of daColuna) {
        if (atual.length && Math.abs(atual[0].y - it.y) > 2) fechar()
        atual.push(it)
      }
      fechar()
    }
  }
  return linhas
}

const RE_SEMESTRE = /^Semestre\s+(\d{4})\/(\d)\b/
const RE_DISC = /^([A-Z]{3}\d{4})\s+(.+?)\s+(\S+)\s+(\d+)\s+(FS|FI)\s+([A-Z][a-z])\b/
const RE_INDICES = /IA\s*-\s*([\d,.]+)\s+IAA\s*-\s*([\d,.]+)\s+IAP\s*-\s*([\d,.]+).*?total\s*=\s*(\d+).*?aprov\s*=\s*(\d+)/

function situacao(notaTexto: string, nota: number | null, freq: string): SituacaoHistorico {
  if (/^V/i.test(notaTexto) || /^\(?R\)?$/i.test(notaTexto)) return 'validada'
  if (freq === 'FI') return 'reprovada-fi'
  if (nota === null) return 'outra'
  return nota >= 6 ? 'aprovada' : 'reprovada'
}

export function parseHistoricoLinhas(linhas: string[]): Omit<Historico, 'importadoEm'> {
  const semestres: SemestreHistorico[] = []
  let provavelFormatura: string | null = null
  for (const bruta of linhas) {
    const l = bruta.replace(/\s+/g, ' ').trim()
    const pf = /Provável semestre de formatura:\s*(\d{4})\/(\d)/i.exec(l)
    if (pf) provavelFormatura = `${pf[1]}-${pf[2]}`
    const s = RE_SEMESTRE.exec(l)
    if (s) {
      // O PDF às vezes repete o cabeçalho de um semestre na quebra de coluna: junta no mesmo.
      const periodo = `${s[1]}-${s[2]}`
      const existente = semestres.find((x) => x.periodo === periodo)
      if (existente) {
        semestres.splice(semestres.indexOf(existente), 1)
        semestres.push(existente)
        continue
      }
      semestres.push({ periodo: `${s[1]}-${s[2]}`, disciplinas: [], ia: null, iaa: null, iap: null, haTotal: null, haAprovadas: null })
      continue
    }
    const atual = semestres[semestres.length - 1]
    if (!atual) continue
    const d = RE_DISC.exec(l)
    if (d && !atual.disciplinas.some((x) => x.codigo === d[1] && x.notaTexto === d[3])) {
      const nota = /^\d+(?:[.,]\d+)?$/.test(d[3]) ? num(d[3]) : null
      atual.disciplinas.push({
        codigo: d[1],
        nome: d[2],
        notaTexto: d[3],
        nota,
        ch: Number(d[4]),
        frequencia: d[5],
        tipo: d[6],
        situacao: situacao(d[3], nota, d[5]),
      })
      continue
    }
    if (d) continue
    const ind = RE_INDICES.exec(l)
    if (ind) {
      atual.ia = num(ind[1])
      atual.iaa = num(ind[2])
      atual.iap = num(ind[3])
      atual.haTotal = Number(ind[4])
      atual.haAprovadas = Number(ind[5])
    }
  }
  semestres.sort((a, b) => a.periodo.localeCompare(b.periodo))
  if (semestres.length === 0) throw new Error('Não encontrei semestres neste PDF. É o "Histórico Síntese" do CAGR?')
  return { semestres, provavelFormatura }
}

/** Disciplinas cursadas mais de uma vez, com o histórico de tentativas. */
export function tentativas(h: Historico) {
  const mapa = new Map<string, { codigo: string; nome: string; vezes: { periodo: string; nota: string; situacao: SituacaoHistorico }[] }>()
  for (const s of h.semestres) {
    for (const d of s.disciplinas) {
      const e = mapa.get(d.codigo) ?? { codigo: d.codigo, nome: d.nome, vezes: [] }
      e.vezes.push({ periodo: s.periodo, nota: d.notaTexto, situacao: d.situacao })
      mapa.set(d.codigo, e)
    }
  }
  return [...mapa.values()]
}
